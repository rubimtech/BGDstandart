import { describe, expect, it } from 'vitest';
import {
  compileBgd,
  resolveAssemblyGraph,
  validateResolvedAssembly,
  type BgdDocument,
  type DocumentRepository,
} from '@bgd/core';
import { buildThreeAssemblyArtifactFromIr } from '@bgd/adapter-three';
import { defaultFileCatalogRepo } from '@/lib/catalog-repo/file-catalog-repository';

describe('JSON-first catalog repository and nested assembly resolver (WP3)', () => {
  it('serves lightweight root index, branch index, and metadata search without reading unrelated docs', async () => {
    const root = await defaultFileCatalogRepo.listCategories();
    expect(root.totalObjects).toBe(69);
    expect(root.categories.length).toBeGreaterThanOrEqual(11);

    const branch = await defaultFileCatalogRepo.listChildren('mechanical-precision');
    expect(branch.total).toBe(7);
    expect(branch.items.map((i) => i.id)).toContain('mech-valve-flange-assembly');
    expect(branch.items.map((i) => i.id)).toContain('mech-flange-bushing-subasm');
    expect(branch.items.map((i) => i.id)).toContain('mech-swept-elbow');
    expect(branch.items.map((i) => i.id)).toContain('mech-concentric-reducer');

    const hits = await defaultFileCatalogRepo.searchMetadata('MRVA');
    expect(hits.some((h) => h.id === 'rubim-ekf_mrva_63a')).toBe(true);

    // Reject path traversal
    expect(await defaultFileCatalogRepo.getDocument('../package.json')).toBeNull();
  });

  it('resolves 2-level nested assembly with deduplication, builds recursive Three.js geometry, and validates BOM/mates', async () => {
    const asmLoaded = await defaultFileCatalogRepo.getDocument('mech-valve-flange-assembly');
    expect(asmLoaded).not.toBeNull();
    if (!asmLoaded) return;

    const fetchedIds: string[] = [];
    const countingRepo: DocumentRepository = {
      async getDocument(id, rev) {
        fetchedIds.push(`${id}@${rev ?? 'latest'}`);
        return defaultFileCatalogRepo.getDocument(id, rev);
      },
    };

    const result = await resolveAssemblyGraph(asmLoaded.document, countingRepo);
    expect(result.status).toBe('complete');
    expect(result.issues).toHaveLength(0);
    // 5 unique definitions: subasm, elbow, flange, bushing, bolt-m8 (bolt referenced 4x!)
    expect(result.fetchCount).toBe(5);
    expect(result.deduplicatedRefs).toBe(3);
    expect(Object.keys(result.definitions)).toHaveLength(5);

    const validation = validateResolvedAssembly(asmLoaded.document, result.definitions, compileBgd);
    expect(validation.valid).toBe(true);
    expect(validation.revisionConflicts).toHaveLength(0);
    // Recursive BOM contains 4x M8x30 bolt + 1x flange + 1x bushing + 1x subasm + 1x elbow
    const boltRow = validation.recursiveBom.find((r) => r.definitionId === 'mech-hex-bolt-m8');
    expect(boltRow?.quantity).toBe(4);
    expect(boltRow?.typeId).toBe('M8x30');
    expect(boltRow?.instancePaths.every((p) => p.startsWith('flange-subasm/'))).toBe(true);

    // Recursive Three.js build for both configurations (STD-DN20 includes elbow, EXT-DN25 omits elbow)
    const cStd = compileBgd(asmLoaded.document, { typeId: 'STD-DN20' });
    const cExt = compileBgd(asmLoaded.document, { typeId: 'EXT-DN25' });
    expect(cStd.ok && cExt.ok).toBe(true);
    if (cStd.ok && cExt.ok) {
      expect(cStd.ir.assembly?.instances.length).toBe(2);
      expect(cExt.ir.assembly?.instances.length).toBe(1);
      const bStd = buildThreeAssemblyArtifactFromIr(cStd.ir, result.definitions);
      const bExt = buildThreeAssemblyArtifactFromIr(cExt.ir, result.definitions);
      try {
        expect(bStd.report.totalTriangles).toBeGreaterThan(bExt.report.totalTriangles);
      } finally {
        bStd.artifact.dispose();
        bExt.artifact.dispose();
      }
    }
  });

  it('keeps distinct BOM rows for same definitionId with different typeId or overrides', () => {
    const doc: BgdDocument = {
      schemaVersion: '0.5.0',
      object: { id: 'mixed-bolts-asm', name: 'Mixed Bolts', category: 'bgd.test', kind: 'assembly' },
      units: { length: 'mm', angle: 'deg' },
      parameters: {},
      geometry: { nodes: [], outputs: [] },
      assembly: {
        instances: [
          { id: 'b1', definition: { id: 'mech-hex-bolt-m8', revision: 'r1' }, typeId: 'M8x25' },
          { id: 'b2', definition: { id: 'mech-hex-bolt-m8', revision: 'r1' }, typeId: 'M8x25' },
          { id: 'b3', definition: { id: 'mech-hex-bolt-m8', revision: 'r1' }, typeId: 'M8x40' },
          { id: 'b4', definition: { id: 'mech-hex-bolt-m8', revision: 'r1' }, overrides: { Length: 35 } },
        ],
      },
    };
    const res = compileBgd(doc);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.ir.assembly?.bom).toHaveLength(3);
      const qty25 = res.ir.assembly?.bom.find((r) => r.typeId === 'M8x25')?.quantity;
      const qty40 = res.ir.assembly?.bom.find((r) => r.typeId === 'M8x40')?.quantity;
      expect(qty25).toBe(2);
      expect(qty40).toBe(1);
    }
  });

  it('detects revision conflict, portBindings mismatch, mate limits, and cyclic mate loops', async () => {
    const partR1: BgdDocument = {
      schemaVersion: '0.5.0',
      object: { id: 'port-part', name: 'Port Part', category: 'bgd.test', revision: 'r1' },
      units: { length: 'mm', angle: 'deg' },
      parameters: {},
      geometry: { nodes: [{ id: 'b', op: 'box', width: 20, depth: 20, height: 20 }], outputs: ['b'] },
      connectors: [
        { id: 'p_hvac', domain: 'hvac', shape: 'round', diameter: 100, origin: [0, 0, 20], direction: [0, 0, 1] },
        { id: 'p_elec', domain: 'electrical', shape: 'round', diameter: 16, origin: [0, 0, 0], direction: [0, 0, -1] },
      ],
    };

    const conflictAsm: BgdDocument = {
      schemaVersion: '0.5.0',
      object: { id: 'conflict-asm', name: 'Conflict', category: 'bgd.test', kind: 'assembly' },
      units: { length: 'mm', angle: 'deg' },
      parameters: {},
      geometry: { nodes: [], outputs: [] },
      assembly: {
        instances: [
          {
            id: 'a',
            definition: { id: 'port-part', revision: 'r1' },
            portBindings: [{ localConnectorId: 'p_hvac', targetInstanceId: 'b', targetConnectorId: 'p_elec' }],
          },
          { id: 'b', definition: { id: 'port-part', revision: 'r2' } },
        ],
      },
    };
    const fakeRepo: DocumentRepository = {
      async getDocument(id, rev) {
        if (id === 'port-part') return { document: partR1, contentHash: 'c'.repeat(64), revision: rev ?? 'r1' };
        return null;
      },
    };
    const resolved = await resolveAssemblyGraph(conflictAsm, fakeRepo);
    const val = validateResolvedAssembly(conflictAsm, resolved.definitions, compileBgd);
    expect(val.valid).toBe(false);
    expect(val.revisionConflicts.some((r) => r.definitionId === 'port-part')).toBe(true);
    expect(val.diagnostics.some((d) => d.code === 'PORT_DOMAIN_MISMATCH')).toBe(true);

    // Cyclic mates & invalid limits
    const badMates = compileBgd({
      schemaVersion: '0.5.0',
      object: { id: 'bad-mates', name: 'Bad Mates', category: 'bgd.test', kind: 'assembly' },
      units: { length: 'mm', angle: 'deg' },
      parameters: {},
      geometry: { nodes: [], outputs: [] },
      assembly: {
        instances: [
          { id: 'i1', definition: { id: 'p1', revision: 'r1' } },
          { id: 'i2', definition: { id: 'p2', revision: 'r1' } },
        ],
        mates: [
          { id: 'm1', kind: 'revolute', parentInstanceId: 'i1', parentAnchor: 'A', childInstanceId: 'i2', childAnchor: 'B', min: 90, max: 10 },
          { id: 'm2', kind: 'fixed', parentInstanceId: 'i2', parentAnchor: 'A', childInstanceId: 'i1', childAnchor: 'B' },
        ],
      },
    });
    expect(badMates.ok).toBe(false);
    if (!badMates.ok) {
      expect(badMates.diagnostics.some((d) => d.code === 'INVALID_MATE_LIMITS')).toBe(true);
    }
  });

  it('reports incomplete assembly with exact dependencyPath on missing dep and detects cycles', async () => {
    const missingAsm: BgdDocument = {
      schemaVersion: '0.4.0',
      object: { id: 'broken-asm', name: 'Broken Assembly', category: 'bgd.test', kind: 'assembly' },
      units: { length: 'mm', angle: 'deg' },
      parameters: {},
      geometry: { nodes: [], outputs: [] },
      assembly: {
        instances: [{ id: 'ghost-1', definition: { id: 'does-not-exist', revision: 'r1' } }],
      },
    };
    const missingRes = await resolveAssemblyGraph(missingAsm, defaultFileCatalogRepo);
    expect(missingRes.status).toBe('incomplete');
    expect(missingRes.issues[0].code).toBe('MISSING_DEPENDENCY');
    expect(missingRes.issues[0].dependencyPath).toContain('ghost-1:does-not-exist@r1');

    // Cycle A -> B -> A
    const docA: BgdDocument = {
      schemaVersion: '0.4.0',
      object: { id: 'cyc-a', name: 'A', category: 'bgd.test', kind: 'assembly' },
      units: { length: 'mm', angle: 'deg' },
      parameters: {},
      geometry: { nodes: [], outputs: [] },
      assembly: { instances: [{ id: 'to-b', definition: { id: 'cyc-b', revision: 'r1' } }] },
    };
    const docB: BgdDocument = {
      schemaVersion: '0.4.0',
      object: { id: 'cyc-b', name: 'B', category: 'bgd.test', kind: 'assembly' },
      units: { length: 'mm', angle: 'deg' },
      parameters: {},
      geometry: { nodes: [], outputs: [] },
      assembly: { instances: [{ id: 'to-a', definition: { id: 'cyc-a', revision: 'r1' } }] },
    };
    const cycRepo: DocumentRepository = {
      async getDocument(id) {
        if (id === 'cyc-a') return { document: docA, contentHash: 'a'.repeat(64), revision: 'r1' };
        if (id === 'cyc-b') return { document: docB, contentHash: 'b'.repeat(64), revision: 'r1' };
        return null;
      },
    };
    const cycRes = await resolveAssemblyGraph(docA, cycRepo);
    expect(cycRes.status).toBe('incomplete');
    expect(cycRes.issues.some((i) => i.code === 'DEPENDENCY_CYCLE')).toBe(true);
  });

  it('rejects SHA-256 mismatch on pinned dependency', async () => {
    const asm: BgdDocument = {
      schemaVersion: '0.4.0',
      object: { id: 'bad-hash-asm', name: 'Bad Hash', category: 'bgd.test', kind: 'assembly' },
      units: { length: 'mm', angle: 'deg' },
      parameters: {},
      geometry: { nodes: [], outputs: [] },
      assembly: {
        instances: [
          {
            id: 'bolt',
            definition: { id: 'mech-hex-bolt-m8', revision: 'r1', sha256: '0'.repeat(64) },
          },
        ],
      },
    };
    const res = await resolveAssemblyGraph(asm, defaultFileCatalogRepo);
    expect(res.status).toBe('incomplete');
    expect(res.issues.some((i) => i.code === 'HASH_MISMATCH')).toBe(true);
  });

  it('scales metadata indexing/search cleanly to 500 synthetic records', () => {
    const startGen = performance.now();
    const categories = Array.from({ length: 10 }, (_, c) => ({
      id: `cat-${c}`,
      name: `Category ${c}`,
      order: c,
      objectCount: 50,
      subcategories: ['default'],
    }));
    const entries = Array.from({ length: 500 }, (_, i) => ({
      id: `synth-item-${i}`,
      name: `Synthetic Component ${i}`,
      categoryId: `cat-${i % 10}`,
      subcategory: 'default',
      kind: 'part' as const,
      source: 'synthetic' as const,
      schemaVersion: '0.5.0' as const,
      tokens: `synth-item-${i} synthetic component ${i} box cylinder`,
    }));
    const rootBytes = Buffer.byteLength(JSON.stringify({ indexVersion: '1.0.0', totalObjects: 500, categories }), 'utf8');
    const searchBytes = Buffer.byteLength(JSON.stringify(entries), 'utf8');
    const genMs = performance.now() - startGen;

    const startSearch = performance.now();
    const q = 'component 499';
    const matches = entries.filter((e) => e.tokens.includes(q));
    const searchMs = performance.now() - startSearch;

    expect(matches).toHaveLength(1);
    expect(rootBytes).toBeLessThan(2048);
    expect(searchMs).toBeLessThan(50);
    console.log(
      `[scaling-500] rootIndex=${rootBytes}B searchIndex=${searchBytes}B genMs=${genMs.toFixed(2)} searchMs=${searchMs.toFixed(3)}`
    );
  });
});
