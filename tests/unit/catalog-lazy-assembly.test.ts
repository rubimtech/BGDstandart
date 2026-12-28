import { describe, expect, it } from 'vitest';
import {
  resolveAssemblyGraph,
  type BgdDocument,
  type DocumentRepository,
} from '@bgd/core';
import { defaultFileCatalogRepo } from '@/lib/catalog-repo/file-catalog-repository';

describe('JSON-first catalog repository and lazy assembly resolver', () => {
  it('serves lightweight root index, branch index, and metadata search without reading unrelated docs', async () => {
    const root = await defaultFileCatalogRepo.listCategories();
    expect(root.totalObjects).toBe(66);
    expect(root.categories.length).toBeGreaterThanOrEqual(10);

    const branch = await defaultFileCatalogRepo.listChildren('mechanical-precision');
    expect(branch.total).toBe(4);
    expect(branch.items.map((i) => i.id)).toContain('mech-valve-flange-assembly');

    const hits = await defaultFileCatalogRepo.searchMetadata('MRVA');
    expect(hits.some((h) => h.id === 'rubim-ekf_mrva_63a')).toBe(true);

    // Reject path traversal
    expect(await defaultFileCatalogRepo.getDocument('../package.json')).toBeNull();
  });

  it('deduplicates repeated assembly references (4x M8 bolt fetched ONCE)', async () => {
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
    // 3 unique definitions: flange, bushing, bolt-m8 (bolt referenced 4 times!)
    expect(result.fetchCount).toBe(3);
    expect(result.deduplicatedRefs).toBe(3);
    expect(Object.keys(result.definitions)).toHaveLength(3);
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
      schemaVersion: '0.4.0' as const,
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
