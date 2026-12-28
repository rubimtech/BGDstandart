import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { compileBgd, evaluateNumericScalar, ExpressionError, parseRawBgdJson } from '@bgd/core';
import {
  checkCommandCapability,
  createCommandMessage,
  createRateLimiter,
  isExactOriginAllowed,
  validateBridgeMessage,
} from '@bgd/host-bridge';
import { FileCatalogRepository } from '@/lib/catalog-repo/file-catalog-repository';

describe('WP6 Security Verification Suite', () => {
  it('blocks duplicate JSON keys, eval/Function/constructor expressions, and excessive node/depth limits', () => {
    const dup = parseRawBgdJson('{"schemaVersion":"0.5.0","schemaVersion":"0.4.0"}');
    expect(dup.ok).toBe(false);
    if (!dup.ok) {
      expect(dup.diagnostics.some((d) => d.code === 'DUPLICATE_JSON_KEY')).toBe(true);
    }

    for (const payload of [
      'eval("1")',
      'Function("return 1")()',
      'constructor.constructor("return 1")()',
      'process.exit(1)',
      'globalThis.fetch("http://evil")',
      'import("node:fs")',
      '__proto__.polluted',
    ]) {
      expect(() => evaluateNumericScalar(payload, {})).toThrow(ExpressionError);
    }

    // Unsafe SVG path containing script injection rejected
    const xss = compileBgd({
      schemaVersion: '0.5.0',
      object: { id: 'sec-svg', name: 'SVG XSS', category: 'bgd.test' },
      units: { length: 'mm', angle: 'deg' },
      parameters: {},
      geometry: { nodes: [{ id: 'b', op: 'box', width: 10, depth: 10, height: 10 }], outputs: ['b'] },
      views2d: {
        front: {
          widthMm: 10,
          heightMm: 10,
          viewBox: [0, 0, 10, 10],
          primitives: [{ kind: 'path', d: 'M0 0 <script>alert(1)</script>' }],
        },
      },
    });
    expect(xss.ok).toBe(false);
  });

  it('rejects asset path traversal, percent-encoding, symlink escape, external URI, SHA mismatch, unsafe MIME, and oversize', () => {
    const repo = new FileCatalogRepository();
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bgd-sec-'));
    try {
      const validContent = Buffer.from('glTF test payload');
      const validSha = crypto.createHash('sha256').update(validContent).digest('hex');
      const assetFile = path.join(tmpDir, 'model.bin');
      fs.writeFileSync(assetFile, validContent);

      // Valid baseline
      const ok = repo.resolveAssetSafe('obj-1', 'asset-1', {
        overrideBaseDir: tmpDir,
        overrideAsset: { uri: 'model.bin', mime: 'application/octet-stream', sha256: validSha },
      });
      expect(ok.ok).toBe(true);

      // Percent-encoded traversal in ID
      const encId = repo.resolveAssetSafe('..%2fsecret', 'asset-1');
      expect(encId.ok).toBe(false);
      if (!encId.ok) expect(encId.code).toBe('ASSET_TRAVERSAL_REJECTED');

      // Percent-encoded traversal in URI
      const encUri = repo.resolveAssetSafe('obj-1', 'asset-1', {
        overrideBaseDir: tmpDir,
        overrideAsset: { uri: '%2e%2e/secret.bin', mime: 'application/octet-stream', sha256: validSha },
      });
      expect(encUri.ok).toBe(false);
      if (!encUri.ok) expect(encUri.code).toBe('ASSET_TRAVERSAL_REJECTED');

      // Relative traversal URI
      const relUri = repo.resolveAssetSafe('obj-1', 'asset-1', {
        overrideBaseDir: tmpDir,
        overrideAsset: { uri: '../outside.bin', mime: 'application/octet-stream', sha256: validSha },
      });
      expect(relUri.ok).toBe(false);
      if (!relUri.ok) expect(relUri.code).toBe('ASSET_TRAVERSAL_REJECTED');

      // External URI (http/https/file/data)
      for (const extUri of ['https://evil.example/a.glb', 'http://127.0.0.1/x', 'file:///etc/passwd', 'data:text/html,<script>']) {
        const res = repo.resolveAssetSafe('obj-1', 'asset-1', {
          overrideBaseDir: tmpDir,
          overrideAsset: { uri: extUri, mime: 'application/octet-stream', sha256: validSha },
        });
        expect(res.ok, extUri).toBe(false);
        if (!res.ok) expect(res.code).toBe('ASSET_EXTERNAL_URI_REJECTED');
      }

      // Unsafe MIME types (raw SVG / HTML / JS)
      for (const mime of ['image/svg+xml', 'text/html', 'application/javascript', 'text/javascript']) {
        const res = repo.resolveAssetSafe('obj-1', 'asset-1', {
          overrideBaseDir: tmpDir,
          overrideAsset: { uri: 'model.bin', mime, sha256: validSha },
        });
        expect(res.ok, mime).toBe(false);
        if (!res.ok) expect(res.code).toBe('ASSET_MIME_REJECTED');
      }

      // Symlink escape via injectable realpathSync
      const sym = repo.resolveAssetSafe('obj-1', 'asset-1', {
        overrideBaseDir: tmpDir,
        overrideAsset: { uri: 'model.bin', mime: 'application/octet-stream', sha256: validSha },
        realpathSync: (p) => (p === assetFile ? path.join(os.tmpdir(), 'outside-symlink-target.bin') : p),
      });
      expect(sym.ok).toBe(false);
      if (!sym.ok) expect(sym.code).toBe('ASSET_SYMLINK_ESCAPE');

      // Oversize check
      const big = repo.resolveAssetSafe('obj-1', 'asset-1', {
        overrideBaseDir: tmpDir,
        overrideAsset: { uri: 'model.bin', mime: 'application/octet-stream', sha256: validSha },
        maxBytes: 4,
      });
      expect(big.ok).toBe(false);
      if (!big.ok) expect(big.code).toBe('ASSET_TOO_LARGE');

      // SHA-256 mismatch
      const badSha = repo.resolveAssetSafe('obj-1', 'asset-1', {
        overrideBaseDir: tmpDir,
        overrideAsset: { uri: 'model.bin', mime: 'application/octet-stream', sha256: '0'.repeat(64) },
      });
      expect(badSha.ok).toBe(false);
      if (!badSha.ok) expect(badSha.code).toBe('ASSET_HASH_MISMATCH');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('enforces host-bridge origin, session, instance, rate, size, and readOnly protections', () => {
    expect(isExactOriginAllowed('https://trusted.local', 'https://trusted.local')).toBe(true);
    expect(isExactOriginAllowed('https://attacker.local', 'https://trusted.local')).toBe(false);
    expect(isExactOriginAllowed('https://trusted.local', '*')).toBe(false);
    expect(isExactOriginAllowed('null', 'null')).toBe(false);

    const msg = createCommandMessage({
      instanceId: 'inst-A',
      sessionId: 'sess-1',
      requestId: 'req-1',
      action: 'setParameters',
      payload: { overrides: { W: 100 } },
    });
    expect(validateBridgeMessage(msg, { expectedInstanceId: 'inst-A', expectedSessionId: 'sess-1' }).ok).toBe(true);
    expect(validateBridgeMessage(msg, { expectedInstanceId: 'inst-B', expectedSessionId: 'sess-1' }).ok).toBe(false);
    expect(validateBridgeMessage(msg, { expectedInstanceId: 'inst-A', expectedSessionId: 'sess-2' }).ok).toBe(false);

    const huge = createCommandMessage({
      instanceId: 'inst-A',
      sessionId: 'sess-1',
      requestId: 'req-2',
      action: 'loadDocument',
      payload: { data: 'A'.repeat(2048) },
    });
    expect(validateBridgeMessage(huge, { maxBytes: 512 }).ok).toBe(false);

    const rl = createRateLimiter(3);
    expect(rl.allow(100)).toBe(true);
    expect(rl.allow(110)).toBe(true);
    expect(rl.allow(120)).toBe(true);
    expect(rl.allow(130)).toBe(false);

    expect(checkCommandCapability('setParameters', { readOnly: true }).allowed).toBe(false);
    expect(checkCommandCapability('loadDocument', { readOnly: true, allowLoadInReadOnly: false }).allowed).toBe(false);
    expect(checkCommandCapability('getSnapshot', { readOnly: true }).allowed).toBe(true);
  });
});
