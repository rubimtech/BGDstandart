import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = process.cwd();
const CATALOG_DIR = path.join(ROOT, 'catalog');
const CATEGORIES_DIR = path.join(CATALOG_DIR, 'categories');
const ROOT_INDEX_PATH = path.join(CATALOG_DIR, 'root.index.json');
const SEARCH_INDEX_PATH = path.join(CATALOG_DIR, 'search.index.json');

function sha256(str) {
  return crypto.createHash('sha256').update(str, 'utf8').digest('hex');
}

function readJson(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function collectOps(doc) {
  const ops = new Set();
  for (const n of doc.geometry?.nodes || []) {
    if (n.op) ops.add(n.op);
  }
  return Array.from(ops).sort();
}

function buildSummary(doc, relPath, raw, meta = {}) {
  const contentHash = sha256(raw);
  const revision = doc.object?.revision || meta.revision || 'r1';
  const kind = doc.object?.kind || (doc.assembly?.instances?.length ? 'assembly' : 'part');
  const parametricMode =
    doc.object?.parametricMode ||
    (Object.keys(doc.parameters || {}).length > 0 ? 'procedural-parametric' : 'static');
  const hasBehavior = Boolean(doc.behavior);
  const hasDisplays = (doc.displays?.length || 0) > 0;
  const hasFlows = (doc.flows?.length || 0) > 0;
  const hasKinematics = (doc.kinematics?.length || 0) > 0;
  const hasAssembly = (doc.assembly?.instances?.length || 0) > 0;

  return {
    id: doc.object.id,
    name: doc.object.name,
    categoryId: meta.categoryId || doc.object.category || 'general',
    subcategory: meta.subcategory || 'Общие',
    path: relPath.replace(/\\/g, '/'),
    schemaVersion: doc.schemaVersion,
    kind,
    parametricMode,
    stage: meta.stage || (doc.schemaVersion === '0.5.0' ? '02.6' : doc.schemaVersion === '0.4.0' ? '02.5' : doc.schemaVersion === '0.2.0' ? '02' : '01'),
    source: meta.source || 'synthetic',
    status: 'supported',
    revision,
    contentHash,
    hasTypes: (doc.types?.length || 0) > 0,
    hasAnimation: Boolean(hasKinematics && doc.kinematics.some((j) => j.autoAnimate)) || hasFlows || Boolean(doc.behavior?.telemetryTick),
    hasBehavior,
    hasDisplays,
    hasFlows,
    hasConfigurationUI: Boolean(doc.configurationUI),
    hasAssembly,
    operations: collectOps(doc),
    ...(meta.legacySourceCode ? { legacySourceCode: meta.legacySourceCode } : {}),
    ...(doc.provenance?.parityStatus ? { parityStatus: doc.provenance.parityStatus } : {}),
  };
}

function writeManifestIfPackage(absDocPath, summary, doc) {
  const base = path.basename(absDocPath);
  if (base !== 'object.bgd.json' && base !== 'assembly.bgd.json') return;
  const manifestPath = path.join(path.dirname(absDocPath), 'manifest.json');
  const manifest = {
    manifestVersion: '1.0.0',
    id: summary.id,
    name: summary.name,
    kind: summary.kind,
    revision: summary.revision,
    contentHash: summary.contentHash,
    schemaVersion: summary.schemaVersion,
    documentPath: summary.path,
    dependencies: (doc.assembly?.instances || []).map((i) => ({
      id: i.definition.id,
      revision: i.definition.revision,
      ...(i.definition.sha256 ? { sha256: i.definition.sha256 } : {}),
    })),
    assets: (doc.assets || []).map((a) => ({
      id: a.id,
      uri: a.uri,
      sha256: a.sha256,
      mime: a.mime,
      sizeBytes: a.sizeBytes,
    })),
  };
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
}

const categoriesMap = new Map();
const allSummaries = [];
const seenIds = new Set();

function registerCategory(id, name, order) {
  if (!categoriesMap.has(id)) {
    categoriesMap.set(id, { id, name, order, items: [] });
  }
}

// 1. Existing 18 synthetic objects (catalog/index.json)
const synthIndexPath = path.join(CATALOG_DIR, 'index.json');
if (fs.existsSync(synthIndexPath)) {
  const synth = readJson(synthIndexPath);
  for (const c of synth.categories || []) {
    registerCategory(c.id, c.name, c.order);
  }
  for (const item of synth.items || []) {
    const abs = path.join(CATALOG_DIR, item.path);
    if (!fs.existsSync(abs)) continue;
    const raw = fs.readFileSync(abs, 'utf8');
    const doc = JSON.parse(raw);
    if (seenIds.has(doc.object.id)) {
      throw new Error(`Duplicate object ID detected: ${doc.object.id}`);
    }
    seenIds.add(doc.object.id);
    const summary = buildSummary(doc, item.path, raw, {
      categoryId: item.categoryId,
      subcategory: item.subcategory,
      stage: item.stage,
      source: 'synthetic',
    });
    allSummaries.push(summary);
    categoriesMap.get(summary.categoryId)?.items.push(summary);
  }
}

// 2. Upgraded 44 RuBIM legacy objects (catalog/legacy-index.json)
const legacyIndexPath = path.join(CATALOG_DIR, 'legacy-index.json');
if (fs.existsSync(legacyIndexPath)) {
  const legacy = readJson(legacyIndexPath);
  for (const c of legacy.categories || []) {
    registerCategory(c.id, c.name, c.order);
  }
  for (const item of legacy.items || []) {
    const abs = path.join(CATALOG_DIR, item.path);
    if (!fs.existsSync(abs)) continue;
    const raw = fs.readFileSync(abs, 'utf8');
    const doc = JSON.parse(raw);
    if (seenIds.has(doc.object.id)) {
      throw new Error(`Duplicate object ID detected: ${doc.object.id}`);
    }
    seenIds.add(doc.object.id);
    const summary = buildSummary(doc, item.path, raw, {
      categoryId: item.categoryId,
      subcategory: item.subcategory,
      stage: doc.schemaVersion === '0.6.0' ? '02.7' : '02.5',
      source: 'rubim-legacy',
      legacySourceCode: item.legacyMeta?.sourceCode,
    });
    allSummaries.push(summary);
    registerCategory(summary.categoryId, summary.categoryId, 90);
    categoriesMap.get(summary.categoryId).items.push(summary);
  }
}

// 3. New Stage 02.5 mechanical precision objects & referenced assemblies
registerCategory('mechanical-precision', 'Машиностроение и сборки (0.4.0)', 1);

const packageDirs = [
  { dir: path.join(CATALOG_DIR, 'objects'), docFile: 'object.bgd.json', subcategory: 'Точные детали (допуски и резьба)' },
  { dir: path.join(CATALOG_DIR, 'assemblies'), docFile: 'assembly.bgd.json', subcategory: 'Ссылочные сборки' },
];

for (const group of packageDirs) {
  if (!fs.existsSync(group.dir)) continue;
  for (const ent of fs.readdirSync(group.dir, { withFileTypes: true })) {
    if (!ent.isDirectory()) continue;
    const abs = path.join(group.dir, ent.name, group.docFile);
    if (!fs.existsSync(abs)) continue;
    const rel = path.relative(CATALOG_DIR, abs);
    const raw = fs.readFileSync(abs, 'utf8');
    const doc = JSON.parse(raw);
    if (seenIds.has(doc.object.id)) {
      throw new Error(`Duplicate object ID detected: ${doc.object.id}`);
    }
    seenIds.add(doc.object.id);
    const summary = buildSummary(doc, rel, raw, {
      categoryId: 'mechanical-precision',
      subcategory: group.subcategory,
      stage: doc.schemaVersion === '0.5.0' ? '02.6' : '02.5',
      source: 'mechanical-fixture',
    });
    writeManifestIfPackage(abs, summary, doc);
    allSummaries.push(summary);
    categoriesMap.get('mechanical-precision').items.push(summary);
  }
}

// Verify all assembly dependency references resolve cleanly
const idSet = new Set(allSummaries.map((s) => s.id));
for (const s of allSummaries) {
  if (!s.hasAssembly) continue;
  const doc = readJson(path.join(CATALOG_DIR, s.path));
  for (const inst of doc.assembly?.instances || []) {
    if (!idSet.has(inst.definition.id)) {
      throw new Error(`Broken assembly reference in ${s.id}: missing ${inst.definition.id}`);
    }
  }
}

// Write derived branch indexes
fs.mkdirSync(CATEGORIES_DIR, { recursive: true });
const sortedCategories = Array.from(categoriesMap.values()).sort((a, b) => a.order - b.order);
const rootCategories = [];

for (const cat of sortedCategories) {
  cat.items.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  const subSet = new Set(cat.items.map((i) => i.subcategory));
  const branchIndex = {
    indexVersion: '1.0.0',
    categoryId: cat.id,
    categoryName: cat.name,
    total: cat.items.length,
    offset: 0,
    limit: cat.items.length,
    items: cat.items,
  };
  fs.writeFileSync(
    path.join(CATEGORIES_DIR, `${cat.id}.index.json`),
    `${JSON.stringify(branchIndex, null, 2)}\n`,
    'utf8'
  );
  rootCategories.push({
    id: cat.id,
    name: cat.name,
    order: cat.order,
    objectCount: cat.items.length,
    subcategories: Array.from(subSet).sort((a, b) => a.localeCompare(b, 'ru')),
  });
}

// Write tiny root.index.json
const rootIndex = {
  indexVersion: '1.0.0',
  totalObjects: allSummaries.length,
  categories: rootCategories,
};
fs.writeFileSync(ROOT_INDEX_PATH, `${JSON.stringify(rootIndex, null, 2)}\n`, 'utf8');

// Write compact search.index.json (metadata tokens only, zero geometry)
const searchEntries = allSummaries
  .sort((a, b) => a.id.localeCompare(b.id))
  .map((s) => ({
    id: s.id,
    name: s.name,
    categoryId: s.categoryId,
    subcategory: s.subcategory,
    kind: s.kind,
    source: s.source,
    schemaVersion: s.schemaVersion,
    ...(s.legacySourceCode ? { legacySourceCode: s.legacySourceCode } : {}),
    tokens: [s.id, s.name, s.subcategory, s.legacySourceCode || '', ...s.operations]
      .join(' ')
      .toLowerCase(),
  }));
fs.writeFileSync(SEARCH_INDEX_PATH, `${JSON.stringify(searchEntries, null, 2)}\n`, 'utf8');

console.log(`Generated JSON-first catalog indexes: ${allSummaries.length} objects across ${rootCategories.length} categories.`);
console.log(`root.index.json bytes: ${fs.statSync(ROOT_INDEX_PATH).size}`);
console.log(`search.index.json bytes: ${fs.statSync(SEARCH_INDEX_PATH).size}`);
