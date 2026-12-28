import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const ROOT = process.cwd();
const DB_PATH = path.join(ROOT, 'library.db');
const CATALOG_ROOT = path.join(ROOT, 'catalog');

function resolveSafeCatalogPath(relPath) {
  if (relPath.includes('\0') || path.isAbsolute(relPath)) {
    throw new Error(`Unsafe catalog path: ${relPath}`);
  }
  const resolved = path.resolve(CATALOG_ROOT, relPath);
  const rel = path.relative(CATALOG_ROOT, resolved);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`Path traversal rejected: ${relPath}`);
  }
  return resolved;
}

function readManifest(name) {
  const full = resolveSafeCatalogPath(name);
  if (!fs.existsSync(full)) return null;
  return JSON.parse(fs.readFileSync(full, 'utf8'));
}

function computeFingerprint(allItems) {
  const hash = crypto.createHash('sha256');
  for (const mName of ['index.json', 'legacy-index.json']) {
    const p = path.join(CATALOG_ROOT, mName);
    if (fs.existsSync(p)) {
      const s = fs.statSync(p);
      hash.update(`${mName}:${s.size}:${Math.floor(s.mtimeMs)}|`);
    }
  }
  for (const it of allItems) {
    const p = path.join(CATALOG_ROOT, it.path);
    if (fs.existsSync(p)) {
      const s = fs.statSync(p);
      hash.update(`${it.path}:${s.size}:${Math.floor(s.mtimeMs)}|`);
    }
  }
  return hash.digest('hex').slice(0, 24);
}

const syn = readManifest('index.json');
const leg = readManifest('legacy-index.json');
if (!syn) throw new Error('catalog/index.json not found');

const catMap = new Map();
for (const c of syn.categories || []) catMap.set(c.id, c);
for (const c of leg?.categories || []) {
  if (!catMap.has(c.id)) catMap.set(c.id, c);
}
const categories = Array.from(catMap.values()).sort((a, b) => a.order - b.order);
const items = [...(syn.items || []), ...(leg?.items || [])];

const walPath = `${DB_PATH}-wal`;
const beforeDbBytes = fs.existsSync(DB_PATH) ? fs.statSync(DB_PATH).size : 0;
const beforeWalBytes = fs.existsSync(walPath) ? fs.statSync(walPath).size : 0;

const db = new DatabaseSync(DB_PATH);
db.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA temp_store = MEMORY;
  PRAGMA cache_size = -16000;

  CREATE TABLE IF NOT EXISTS bgd_categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS bgd_objects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category_id TEXT NOT NULL REFERENCES bgd_categories(id),
    subcategory TEXT NOT NULL,
    schema_version TEXT NOT NULL,
    stage TEXT NOT NULL,
    source TEXT NOT NULL,
    status TEXT NOT NULL,
    operations_json TEXT NOT NULL,
    document_json TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    source_code TEXT,
    has_2d_svg INTEGER NOT NULL DEFAULT 0,
    has_ugo_svg INTEGER NOT NULL DEFAULT 0,
    has_legacy_js INTEGER NOT NULL DEFAULT 0,
    animation_kind TEXT,
    width_mm REAL,
    depth_mm REAL,
    height_mm REAL,
    node_count INTEGER NOT NULL DEFAULT 0,
    connector_count INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS bgd_object_connectors (
    pk INTEGER PRIMARY KEY AUTOINCREMENT,
    object_id TEXT NOT NULL REFERENCES bgd_objects(id) ON DELETE CASCADE,
    connector_id TEXT NOT NULL,
    label TEXT NOT NULL,
    domain TEXT NOT NULL,
    shape TEXT NOT NULL,
    diameter_mm REAL,
    width_mm REAL,
    height_mm REAL,
    inward_offset_mm REAL,
    ox REAL NOT NULL,
    oy REAL NOT NULL,
    oz REAL NOT NULL,
    dx REAL NOT NULL,
    dy REAL NOT NULL,
    dz REAL NOT NULL,
    UNIQUE(object_id, connector_id)
  );

  CREATE INDEX IF NOT EXISTS idx_bgd_objects_category ON bgd_objects(category_id);
  CREATE INDEX IF NOT EXISTS idx_bgd_objects_source ON bgd_objects(source);
  CREATE INDEX IF NOT EXISTS idx_bgd_objects_stage ON bgd_objects(stage);
  CREATE INDEX IF NOT EXISTS idx_bgd_objects_source_code ON bgd_objects(source_code);
  CREATE INDEX IF NOT EXISTS idx_bgd_connectors_object ON bgd_object_connectors(object_id);
`);

const now = new Date().toISOString();
const upsertCat = db.prepare(`
  INSERT INTO bgd_categories (id, name, sort_order) VALUES (?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET name = excluded.name, sort_order = excluded.sort_order
`);
const upsertObj = db.prepare(`
  INSERT INTO bgd_objects (
    id, name, category_id, subcategory, schema_version, stage, source, status,
    operations_json, document_json, content_hash, source_code,
    has_2d_svg, has_ugo_svg, has_legacy_js, animation_kind,
    width_mm, depth_mm, height_mm, node_count, connector_count, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    name = excluded.name,
    category_id = excluded.category_id,
    subcategory = excluded.subcategory,
    schema_version = excluded.schema_version,
    stage = excluded.stage,
    source = excluded.source,
    status = excluded.status,
    operations_json = excluded.operations_json,
    document_json = excluded.document_json,
    content_hash = excluded.content_hash,
    source_code = excluded.source_code,
    has_2d_svg = excluded.has_2d_svg,
    has_ugo_svg = excluded.has_ugo_svg,
    has_legacy_js = excluded.has_legacy_js,
    animation_kind = excluded.animation_kind,
    width_mm = excluded.width_mm,
    depth_mm = excluded.depth_mm,
    height_mm = excluded.height_mm,
    node_count = excluded.node_count,
    connector_count = excluded.connector_count,
    updated_at = excluded.updated_at
`);
const deleteConns = db.prepare('DELETE FROM bgd_object_connectors WHERE object_id = ?');
const insertConn = db.prepare(`
  INSERT INTO bgd_object_connectors (
    object_id, connector_id, label, domain, shape,
    diameter_mm, width_mm, height_mm, inward_offset_mm,
    ox, oy, oz, dx, dy, dz
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const existingIds = new Set(db.prepare('SELECT id FROM bgd_objects').all().map((r) => r.id));
const incomingIds = new Set(items.map((it) => it.id));

let bgdConnsTotal = 0;
let minifiedCompRows = 0;
let savedJsonBytes = 0;

const tryMinify = (raw) => {
  if (!raw) return { value: raw, saved: 0 };
  try {
    const compact = JSON.stringify(JSON.parse(raw));
    if (compact.length < raw.length) return { value: compact, saved: raw.length - compact.length };
  } catch {
    // leave intact
  }
  return { value: raw, saved: 0 };
};

db.exec('BEGIN;');
try {
  for (const c of categories) {
    upsertCat.run(c.id, c.name, c.order);
  }

  for (const entry of items) {
    const doc = JSON.parse(fs.readFileSync(resolveSafeCatalogPath(entry.path), 'utf8'));
    const minifiedDoc = JSON.stringify(doc);
    const opsJson = JSON.stringify(entry.operations || []);
    const hash = crypto
      .createHash('sha256')
      .update(`${minifiedDoc}|${opsJson}|${entry.categoryId}|${entry.subcategory}|${entry.name}`)
      .digest('hex');

    const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
    const params = doc.parameters || {};
    const conns = doc.connectors || [];
    bgdConnsTotal += conns.length;

    upsertObj.run(
      entry.id,
      entry.name,
      entry.categoryId,
      entry.subcategory,
      entry.schemaVersion,
      entry.stage,
      entry.source,
      entry.status,
      opsJson,
      minifiedDoc,
      hash,
      entry.legacyMeta?.sourceCode ?? null,
      entry.legacyMeta?.has2dSvg ? 1 : 0,
      entry.legacyMeta?.hasUgoSvg ? 1 : 0,
      entry.legacyMeta?.hasLegacyJs ? 1 : 0,
      entry.legacyMeta?.animationKind ?? null,
      num(params.W?.default),
      num(params.D?.default),
      num(params.H?.default),
      doc.geometry?.nodes?.length ?? 0,
      conns.length,
      now
    );

    deleteConns.run(entry.id);
    for (const c of conns) {
      const origin = c.origin || [0, 0, 0];
      const dir = c.direction || [0, 0, 1];
      insertConn.run(
        entry.id,
        c.id,
        c.label || c.id,
        c.domain,
        c.shape,
        c.shape === 'round' ? num(c.diameter) : null,
        c.shape === 'rect' ? num(c.width) : null,
        c.shape === 'rect' ? num(c.height) : null,
        num(c.inwardOffset),
        num(origin[0]) ?? 0,
        num(origin[1]) ?? 0,
        num(origin[2]) ?? 0,
        num(dir[0]) ?? 0,
        num(dir[1]) ?? 0,
        num(dir[2]) ?? 1
      );
    }
  }

  for (const oldId of existingIds) {
    if (!incomingIds.has(oldId)) {
      db.prepare('DELETE FROM bgd_objects WHERE id = ?').run(oldId);
    }
  }

  // Minify existing pretty-printed JSON columns in components table without data loss
  const compRows = db.prepare('SELECT id, geometry_3d_json, connectors_json, meta_json FROM components').all();
  const updComp = db.prepare('UPDATE components SET geometry_3d_json = ?, connectors_json = ?, meta_json = ? WHERE id = ?');
  for (const row of compRows) {
    const g = tryMinify(row.geometry_3d_json);
    const c = tryMinify(row.connectors_json);
    const m = tryMinify(row.meta_json);
    const s = g.saved + c.saved + m.saved;
    if (s > 0) {
      updComp.run(g.value, c.value, m.value, row.id);
      minifiedCompRows += 1;
      savedJsonBytes += s;
    }
  }

  const fp = computeFingerprint(items);
  db.prepare(
    "INSERT INTO library_meta (key, value) VALUES ('bgd_catalog_fp_v1', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).run(fp);
  db.prepare(
    "INSERT INTO library_meta (key, value) VALUES ('bgd_catalog_synced_at', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).run(now);

  db.exec('COMMIT;');
} catch (err) {
  db.exec('ROLLBACK;');
  throw err;
}

db.exec('PRAGMA optimize;');
db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
db.exec('VACUUM;');
db.close();

const afterDbBytes = fs.existsSync(DB_PATH) ? fs.statSync(DB_PATH).size : 0;
const afterWalBytes = fs.existsSync(walPath) ? fs.statSync(walPath).size : 0;

console.log(
  JSON.stringify(
    {
      categories: categories.length,
      bgdObjects: items.length,
      bgdConnectors: bgdConnsTotal,
      minifiedCompRows,
      savedJsonBytes,
      beforeTotalBytes: beforeDbBytes + beforeWalBytes,
      afterTotalBytes: afterDbBytes + afterWalBytes,
      beforeDbBytes,
      afterDbBytes,
      beforeWalBytes,
      afterWalBytes,
    },
    null,
    2
  )
);
