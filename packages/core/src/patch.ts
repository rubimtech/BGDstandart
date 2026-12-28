import { compileBgd } from './compile';
import type { BgdDiagnostic, BgdDocument } from './types';

export type BgdPatchOp =
  | { op: 'set'; path: string; value: unknown }
  | { op: 'remove'; path: string };

export interface BgdPatchRequest {
  expectedRevision: number;
  operations: BgdPatchOp[];
  reason?: string;
}

export type BgdPatchResult =
  | { ok: true; document: BgdDocument; revision: number; irHash: string; diagnostics: BgdDiagnostic[] }
  | { ok: false; code: string; message: string; diagnostics: BgdDiagnostic[] };

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function parsePointer(pointer: string): string[] | null {
  if (!pointer || !pointer.startsWith('/')) return null;
  const parts = pointer
    .slice(1)
    .split('/')
    .map((seg) => seg.replace(/~1/g, '/').replace(/~0/g, '~'));
  if (parts.some((p) => FORBIDDEN_KEYS.has(p))) return null;
  return parts;
}

function setAtPointer(target: Record<string, unknown>, parts: string[], value: unknown): boolean {
  let cursor: unknown = target;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const seg = parts[i];
    if (cursor === null || typeof cursor !== 'object') return false;
    if (Array.isArray(cursor)) {
      const idx = Number(seg);
      if (!Number.isInteger(idx) || idx < 0 || idx >= cursor.length) return false;
      cursor = cursor[idx];
    } else {
      const rec = cursor as Record<string, unknown>;
      if (!(seg in rec) || rec[seg] === null || typeof rec[seg] !== 'object') {
        rec[seg] = {};
      }
      cursor = rec[seg];
    }
  }
  const last = parts[parts.length - 1];
  if (cursor === null || typeof cursor !== 'object') return false;
  if (Array.isArray(cursor)) {
    const idx = Number(last);
    if (last === '-') {
      cursor.push(value);
      return true;
    }
    if (!Number.isInteger(idx) || idx < 0 || idx > cursor.length) return false;
    cursor[idx] = value;
    return true;
  }
  (cursor as Record<string, unknown>)[last] = value;
  return true;
}

function removeAtPointer(target: Record<string, unknown>, parts: string[]): boolean {
  let cursor: unknown = target;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const seg = parts[i];
    if (cursor === null || typeof cursor !== 'object') return false;
    if (Array.isArray(cursor)) {
      const idx = Number(seg);
      if (!Number.isInteger(idx) || idx < 0 || idx >= cursor.length) return false;
      cursor = cursor[idx];
    } else {
      cursor = (cursor as Record<string, unknown>)[seg];
    }
  }
  const last = parts[parts.length - 1];
  if (cursor === null || typeof cursor !== 'object') return false;
  if (Array.isArray(cursor)) {
    const idx = Number(last);
    if (!Number.isInteger(idx) || idx < 0 || idx >= cursor.length) return false;
    cursor.splice(idx, 1);
    return true;
  }
  delete (cursor as Record<string, unknown>)[last];
  return true;
}

/**
 * Atomic, revision-guarded patch application for AI agents and external hosts.
 * Rejects stale expectedRevision, prototype pollution keys, and any patch that fails BGD compilation.
 */
export function applyBgdPatch(
  doc: BgdDocument,
  currentRevision: number,
  request: BgdPatchRequest
): BgdPatchResult {
  if (request.expectedRevision !== currentRevision) {
    return {
      ok: false,
      code: 'REVISION_MISMATCH',
      message: `Expected revision ${request.expectedRevision}, but current revision is ${currentRevision}`,
      diagnostics: [
        {
          code: 'REVISION_MISMATCH',
          severity: 'error',
          category: 'semantic',
          path: '/',
          message: `Stale expectedRevision (${request.expectedRevision} != ${currentRevision})`,
        },
      ],
    };
  }

  if (!Array.isArray(request.operations) || request.operations.length === 0) {
    return {
      ok: false,
      code: 'EMPTY_PATCH',
      message: 'Patch must contain at least one operation',
      diagnostics: [],
    };
  }

  if (request.operations.length > 64) {
    return {
      ok: false,
      code: 'PATCH_TOO_LARGE',
      message: 'Patch exceeds maximum of 64 operations',
      diagnostics: [],
    };
  }

  const candidate = JSON.parse(JSON.stringify(doc)) as Record<string, unknown>;
  for (let i = 0; i < request.operations.length; i += 1) {
    const op = request.operations[i];
    const parts = parsePointer(op.path);
    if (!parts) {
      return {
        ok: false,
        code: 'INVALID_PATCH_PATH',
        message: `Invalid or forbidden patch path '${op.path}'`,
        diagnostics: [
          {
            code: 'INVALID_PATCH_PATH',
            severity: 'error',
            category: 'semantic',
            path: op.path,
            message: `Forbidden or malformed JSON pointer '${op.path}'`,
          },
        ],
      };
    }

    const ok =
      op.op === 'set'
        ? setAtPointer(candidate, parts, JSON.parse(JSON.stringify(op.value)))
        : removeAtPointer(candidate, parts);
    if (!ok) {
      return {
        ok: false,
        code: 'PATCH_APPLY_FAILED',
        message: `Failed to apply ${op.op} at '${op.path}'`,
        diagnostics: [],
      };
    }
  }

  const compiled = compileBgd(candidate);
  if (!compiled.ok) {
    return {
      ok: false,
      code: 'PATCH_VALIDATION_FAILED',
      message: compiled.diagnostics[0]?.message ?? 'Patched document failed validation',
      diagnostics: compiled.diagnostics,
    };
  }

  return {
    ok: true,
    document: compiled.document,
    revision: currentRevision + 1,
    irHash: compiled.ir.hash,
    diagnostics: compiled.diagnostics,
  };
}
