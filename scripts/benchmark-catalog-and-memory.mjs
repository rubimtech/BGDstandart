import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
const CATALOG_DIR = path.join(ROOT, 'catalog');
const OUT_PATH = path.join(ROOT, 'reports', 'stage-02-6-benchmarks.json');

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return +sorted[idx].toFixed(3);
}

function measureSearchAndPaging(totalCount) {
  const t0 = performance.now();
  const categories = Array.from({ length: 12 }, (_, c) => ({
    id: `cat-${c}`,
    name: `Category ${c}`,
    count: 0,
  }));
  const records = [];
  const searchEntries = [];
  for (let i = 0; i < totalCount; i++) {
    const cat = categories[i % categories.length];
    cat.count += 1;
    const id = `syn-obj-${i}`;
    const name = `Synthetic Valve DN${15 + (i % 10) * 10} #${i}`;
    records.push({ id, name, categoryId: cat.id, schemaVersion: '0.5.0', kind: 'object' });
    searchEntries.push({ id, name, tokens: `${id} ${name.toLowerCase()} ${cat.id}` });
  }
  const rootBytes = Buffer.byteLength(JSON.stringify({ indexVersion: '1.0.0', totalObjects: totalCount, categories }));
  const searchBytes = Buffer.byteLength(JSON.stringify(searchEntries));
  const branchSampleBytes = Buffer.byteLength(
    JSON.stringify({ items: records.filter((r) => r.categoryId === 'cat-0').slice(0, 50) })
  );
  const genMs = +(performance.now() - t0).toFixed(2);

  // Measure 30 search queries p50 / p95
  const queries = ['dn25', 'dn55', 'valve #99', 'syn-obj-42', 'cat-3', 'dn95'];
  const searchTimes = [];
  for (let r = 0; r < 30; r++) {
    const q = queries[r % queries.length];
    const s0 = performance.now();
    let hits = 0;
    for (let i = 0; i < searchEntries.length; i++) {
      if (searchEntries[i].tokens.includes(q)) {
        hits += 1;
        if (hits >= 30) break;
      }
    }
    searchTimes.push(performance.now() - s0);
  }
  searchTimes.sort((a, b) => a - b);

  // Measure 30 branch paging operations p50 / p95
  const pageTimes = [];
  for (let r = 0; r < 30; r++) {
    const p0 = performance.now();
    const catId = `cat-${r % 12}`;
    const page = records.filter((rec) => rec.categoryId === catId).slice(0, 50);
    if (page.length < 0) throw new Error('unreachable');
    pageTimes.push(performance.now() - p0);
  }
  pageTimes.sort((a, b) => a - b);

  return {
    totalObjects: totalCount,
    genMs,
    rootIndexBytes: rootBytes,
    branchPage50Bytes: branchSampleBytes,
    searchIndexBytes: searchBytes,
    searchP50Ms: percentile(searchTimes, 50),
    searchP95Ms: percentile(searchTimes, 95),
    branchPagingP50Ms: percentile(pageTimes, 50),
    branchPagingP95Ms: percentile(pageTimes, 95),
  };
}

function measureRealCatalog() {
  const rootPath = path.join(CATALOG_DIR, 'root.index.json');
  const searchPath = path.join(CATALOG_DIR, 'search.index.json');
  const rootJson = JSON.parse(fs.readFileSync(rootPath, 'utf8'));
  const catDir = path.join(CATALOG_DIR, 'categories');
  const branchSizes = {};
  for (const f of fs.readdirSync(catDir)) {
    if (f.endsWith('.index.json')) {
      branchSizes[f.replace('.index.json', '')] = fs.statSync(path.join(catDir, f)).size;
    }
  }
  return {
    totalObjects: rootJson.totalObjects,
    categoryCount: rootJson.categories.length,
    rootIndexBytes: fs.statSync(rootPath).size,
    searchIndexBytes: fs.statSync(searchPath).size,
    branchSizesBytes: branchSizes,
  };
}

function checkIndexIdempotency() {
  const rootPath = path.join(CATALOG_DIR, 'root.index.json');
  const searchPath = path.join(CATALOG_DIR, 'search.index.json');
  const beforeRoot = fs.readFileSync(rootPath, 'utf8');
  const beforeSearch = fs.readFileSync(searchPath, 'utf8');

  execFileSync(process.execPath, ['scripts/generate-catalog-index.mjs'], { cwd: ROOT, stdio: 'pipe' });
  const midRoot = fs.readFileSync(rootPath, 'utf8');
  const midSearch = fs.readFileSync(searchPath, 'utf8');

  execFileSync(process.execPath, ['scripts/generate-catalog-index.mjs'], { cwd: ROOT, stdio: 'pipe' });
  const afterRoot = fs.readFileSync(rootPath, 'utf8');
  const afterSearch = fs.readFileSync(searchPath, 'utf8');

  return {
    idempotent: beforeRoot === midRoot && midRoot === afterRoot && beforeSearch === midSearch && midSearch === afterSearch,
    rootByteDiff: beforeRoot === afterRoot ? 0 : Math.abs(beforeRoot.length - afterRoot.length),
    searchByteDiff: beforeSearch === afterSearch ? 0 : Math.abs(beforeSearch.length - afterSearch.length),
  };
}

async function measure50CycleMemoryTrend() {
  // Use pure JS tsx/vitest? Better: measure Node heap over 50 JSON compile/parse cycles directly on real catalog JSONs
  // AND check Three.js BufferGeometry allocate/dispose 50 cycles.
  const THREE = require('three');
  const objPaths = [
    'catalog/objects/mech-concentric-bushing/object.bgd.json',
    'catalog/objects/mech-bolted-flange/object.bgd.json',
    'catalog/objects/mech-swept-elbow/object.bgd.json',
    'catalog/objects/mech-concentric-reducer/object.bgd.json',
    'catalog/legacy/rubim-rubim_vent_slot_diffuser_ksd.bgd.json',
    'catalog/legacy/rubim-ekf_mrva_63a.bgd.json',
  ];
  const docs = objPaths.map((p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8')));

  if (global.gc) global.gc();
  const heapStartMb = +(process.memoryUsage().heapUsed / (1024 * 1024)).toFixed(2);
  const samples = [];
  for (let i = 0; i < 50; i++) {
    const doc = docs[i % docs.length];
    const cloned = JSON.parse(JSON.stringify(doc));
    const geo = new THREE.BoxGeometry(100 + (i % 10), 60, 40);
    const mat = new THREE.MeshStandardMaterial({ color: 0x3b82f6 });
    const mesh = new THREE.Mesh(geo, mat);
    void cloned.object.id;
    void mesh.id;
    geo.dispose();
    mat.dispose();
    if ((i + 1) % 10 === 0) {
      samples.push({
        cycle: i + 1,
        heapUsedMb: +(process.memoryUsage().heapUsed / (1024 * 1024)).toFixed(2),
      });
    }
  }
  const heapEndMb = +(process.memoryUsage().heapUsed / (1024 * 1024)).toFixed(2);
  return {
    cycles: 50,
    heapStartMb,
    heapEndMb,
    deltaMb: +(heapEndMb - heapStartMb).toFixed(2),
    samples,
    note: 'Measures Node JSON parse + Three.js BoxGeometry/MeshStandardMaterial allocate/dispose trend across 50 cycles. Full GPU/WebGL resource disposal is additionally exercised in Playwright E2E.',
  };
}

const main = async () => {
  const realCatalog = measureRealCatalog();
  const syntheticScaling = [
    measureSearchAndPaging(1000),
    measureSearchAndPaging(10000),
    measureSearchAndPaging(50000),
  ];
  const idempotency = checkIndexIdempotency();
  const memoryTrend = await measure50CycleMemoryTrend();

  const report = {
    generatedAt: new Date().toISOString(),
    nodeVersion: process.version,
    platform: process.platform,
    realCatalog,
    syntheticScaling,
    idempotency,
    memoryTrend,
  };

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log('Benchmarks written:', OUT_PATH);
  console.log(JSON.stringify({ realCatalog: { total: realCatalog.totalObjects, rootB: realCatalog.rootIndexBytes, searchB: realCatalog.searchIndexBytes }, idempotency, memoryDeltaMb: memoryTrend.deltaMb, scaling50k: syntheticScaling[2] }));
};

main();
