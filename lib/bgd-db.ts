import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { BgdDocument } from '@bgd/core';
import { DB_PATH, getDb } from './library-db';
import type {
  CatalogCategory,
  CatalogItemEntry,
  CatalogManifest,
  LegacyCatalogMeta,
  LoadedCatalog,
  LoadedCatalogItem,
} from './catalog-data';

const CATALOG_ROOT = path.resolve(process.cwd(), 'catalog');

interface RawBgdCategoryRow {
  id: string;
  name: string;
  sort_order: number;
}

interface RawBgdObjectRow {
  id: string;
  name: string;
  category_id: string;
  subcategory: string;
  schema_version: '0.1.0' | '0.2.0' | '0.3.0';
  stage: '01' | '02' | '03';
  source: 'synthetic' | 'rubim-legacy';
  status: 'supported' | 'planned';
  operations_json: string;
  document_json: string;
  content_hash: string;
  source_code: string | null;
  has_2d_svg: number;
  has_ugo_svg: number;
  has_legacy_js: number;
  animation_kind: string | null;
  width_mm: number | null;
  depth_mm: number | null;
  height_mm: number | null;
  node_count: number;
  connector_count: number;
  updated_at: string;
}

export interface BgdDbStats {
  dbSizeBytes: number;
  walSizeBytes: number;
  categoriesCount: number;
  objectsCount: number;
  syntheticCount: number;
  legacyCount: number;
  connectorsCount: number;
  freelistCount: number;
}

function ensureBgdSchema(db: DatabaseSync): void {
  db.exec(`
    PRAGMA foreign_keys = ON;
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
}

function resolveNumeric(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

function computeCatalogFingerprint(items: Array<{ path: string }>): string {
  const hash = crypto.createHash('sha256');
  for (const manifestName of ['index.json', 'legacy-index.json']) {
    const p = path.join(CATALOG_ROOT, manifestName);
    if (fs.existsSync(p)) {
      const stat = fs.statSync(p);
      hash.update(`${manifestName}:${stat.size}:${Math.floor(stat.mtimeMs)}|`);
    }
  }
  for (const item of items) {
    const full = path.join(CATALOG_ROOT, item.path);
    if (fs.existsSync(full)) {
      const stat = fs.statSync(full);
      hash.update(`${item.path}:${stat.size}:${Math.floor(stat.mtimeMs)}|`);
    }
  }
  return hash.digest('hex').slice(0, 24);
}

function rawRowToLoadedItem(row: RawBgdObjectRow): LoadedCatalogItem {
  const document = JSON.parse(row.document_json) as BgdDocument;
  const operations = JSON.parse(row.operations_json) as string[];
  const legacyMeta: LegacyCatalogMeta | undefined = row.source_code
    ? {
        sourceCode: row.source_code,
        has2dSvg: row.has_2d_svg === 1,
        hasUgoSvg: row.has_ugo_svg === 1,
        hasLegacyJs: row.has_legacy_js === 1,
        animationKind: row.animation_kind,
      }
    : undefined;

  return {
    id: row.id,
    name: row.name,
    categoryId: row.category_id,
    subcategory: row.subcategory,
    path: row.source === 'rubim-legacy' ? `legacy/${row.id}.bgd.json` : `${row.id}.bgd.json`,
    schemaVersion: row.schema_version,
    stage: row.stage,
    source: row.source,
    status: row.status,
    operations,
    ...(legacyMeta ? { legacyMeta } : {}),
    document,
    rawJson: row.document_json,
  };
}

function getMeta(db: DatabaseSync, key: string): string | null {
  const row = db.prepare('SELECT value FROM library_meta WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row?.value ?? null;
}

function setMeta(db: DatabaseSync, key: string, value: string): void {
  db.prepare(
    'INSERT INTO library_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, value);
}

export function syncBgdCatalogToDb(
  catalog: LoadedCatalog,
  options?: { force?: boolean; fingerprint?: string }
): { upserted: number; skipped: number; deleted: number } {
  const db = getDb();
  ensureBgdSchema(db);

  const fingerprint =
    options?.fingerprint ?? computeCatalogFingerprint(catalog.manifest.items);
  const existingCount = (
    db.prepare('SELECT COUNT(*) AS cnt FROM bgd_objects').get() as { cnt: number }
  ).cnt;

  if (
    !options?.force &&
    existingCount === catalog.items.length &&
    getMeta(db, 'bgd_catalog_fp_v1') === fingerprint
  ) {
    return { upserted: 0, skipped: catalog.items.length, deleted: 0 };
  }

  const now = new Date().toISOString();
  let upserted = 0;
  let skipped = 0;
  let deleted = 0;

  const existingHashes = new Map<string, string>();
  for (const row of db.prepare('SELECT id, content_hash FROM bgd_objects').all() as Array<{
    id: string;
    content_hash: string;
  }>) {
    existingHashes.set(row.id, row.content_hash);
  }

  const incomingIds = new Set(catalog.items.map((item) => item.id));

  const upsertCat = db.prepare(`
    INSERT INTO bgd_categories (id, name, sort_order)
    VALUES (?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      sort_order = excluded.sort_order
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

  const deleteObj = db.prepare('DELETE FROM bgd_objects WHERE id = ?');

  db.exec('BEGIN;');
  try {
    for (const cat of catalog.manifest.categories) {
      upsertCat.run(cat.id, cat.name, cat.order);
    }

    for (const item of catalog.items) {
      const minifiedDoc = JSON.stringify(item.document);
      const operationsJson = JSON.stringify(item.operations);
      const contentHash = crypto
        .createHash('sha256')
        .update(`${minifiedDoc}|${operationsJson}|${item.categoryId}|${item.subcategory}|${item.name}`)
        .digest('hex');

      if (!options?.force && existingHashes.get(item.id) === contentHash) {
        skipped += 1;
        continue;
      }

      const params = item.document.parameters ?? {};
      const widthMm = resolveNumeric(params.W?.default);
      const depthMm = resolveNumeric(params.D?.default);
      const heightMm = resolveNumeric(params.H?.default);
      const connectors = item.document.connectors ?? [];

      upsertObj.run(
        item.id,
        item.name,
        item.categoryId,
        item.subcategory,
        item.schemaVersion,
        item.stage,
        item.source,
        item.status,
        operationsJson,
        minifiedDoc,
        contentHash,
        item.legacyMeta?.sourceCode ?? null,
        item.legacyMeta?.has2dSvg ? 1 : 0,
        item.legacyMeta?.hasUgoSvg ? 1 : 0,
        item.legacyMeta?.hasLegacyJs ? 1 : 0,
        item.legacyMeta?.animationKind ?? null,
        widthMm,
        depthMm,
        heightMm,
        item.document.geometry?.nodes?.length ?? 0,
        connectors.length,
        now
      );

      deleteConns.run(item.id);
      for (const c of connectors) {
        const origin = c.origin ?? [0, 0, 0];
        const dir = c.direction ?? [0, 0, 1];
        insertConn.run(
          item.id,
          c.id,
          c.label ?? c.id,
          c.domain,
          c.shape,
          c.shape === 'round' ? resolveNumeric(c.diameter) : null,
          c.shape === 'rect' ? resolveNumeric(c.width) : null,
          c.shape === 'rect' ? resolveNumeric(c.height) : null,
          resolveNumeric(c.inwardOffset),
          resolveNumeric(origin[0]) ?? 0,
          resolveNumeric(origin[1]) ?? 0,
          resolveNumeric(origin[2]) ?? 0,
          resolveNumeric(dir[0]) ?? 0,
          resolveNumeric(dir[1]) ?? 0,
          resolveNumeric(dir[2]) ?? 1
        );
      }

      upserted += 1;
    }

    for (const existingId of existingHashes.keys()) {
      if (!incomingIds.has(existingId)) {
        deleteObj.run(existingId);
        deleted += 1;
      }
    }

    setMeta(db, 'bgd_catalog_fp_v1', fingerprint);
    setMeta(db, 'bgd_catalog_synced_at', now);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  return { upserted, skipped, deleted };
}

export function readBgdCatalogFromDb(options?: {
  source?: 'synthetic' | 'rubim-legacy';
}): LoadedCatalog | null {
  const db = getDb();
  ensureBgdSchema(db);

  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM bgd_objects').get() as { cnt: number };
  if ((countRow?.cnt ?? 0) === 0) return null;

  const catRows = db
    .prepare('SELECT id, name, sort_order FROM bgd_categories ORDER BY sort_order ASC, name ASC')
    .all() as unknown as RawBgdCategoryRow[];

  const objRows = options?.source
    ? (db
        .prepare('SELECT * FROM bgd_objects WHERE source = ? ORDER BY name COLLATE NOCASE ASC')
        .all(options.source) as unknown as RawBgdObjectRow[])
    : (db
        .prepare('SELECT * FROM bgd_objects ORDER BY source ASC, name COLLATE NOCASE ASC')
        .all() as unknown as RawBgdObjectRow[]);

  const items = objRows.map(rawRowToLoadedItem);
  const usedCatIds = new Set(items.map((i) => i.categoryId));
  const categories: CatalogCategory[] = catRows
    .filter((c) => !options?.source || usedCatIds.has(c.id))
    .map((c) => ({ id: c.id, name: c.name, order: c.sort_order }));

  const manifestItems: CatalogItemEntry[] = items.map(
    ({ document: _doc, rawJson: _raw, ...entry }) => entry
  );

  const manifest: CatalogManifest = {
    manifestVersion: '1.0.0',
    title: 'BGD Catalog (SQLite library.db)',
    description: 'Синтетические и конвертированные модели BGD, хранящиеся в SQLite library.db',
    categories,
    items: manifestItems,
  };

  return { manifest, items };
}

export function readBgdObjectByIdFromDb(id: string): LoadedCatalogItem | null {
  const db = getDb();
  ensureBgdSchema(db);
  const row = db
    .prepare('SELECT * FROM bgd_objects WHERE id = ? LIMIT 1')
    .get(id) as unknown as RawBgdObjectRow | undefined;
  return row ? rawRowToLoadedItem(row) : null;
}

export function getBgdDbStats(): BgdDbStats {
  const db = getDb();
  ensureBgdSchema(db);

  const catCount = (db.prepare('SELECT COUNT(*) AS cnt FROM bgd_categories').get() as { cnt: number }).cnt;
  const objCount = (db.prepare('SELECT COUNT(*) AS cnt FROM bgd_objects').get() as { cnt: number }).cnt;
  const synCount = (
    db.prepare("SELECT COUNT(*) AS cnt FROM bgd_objects WHERE source = 'synthetic'").get() as { cnt: number }
  ).cnt;
  const legCount = (
    db.prepare("SELECT COUNT(*) AS cnt FROM bgd_objects WHERE source = 'rubim-legacy'").get() as { cnt: number }
  ).cnt;
  const connCount = (db.prepare('SELECT COUNT(*) AS cnt FROM bgd_object_connectors').get() as { cnt: number }).cnt;
  const freelist = (db.prepare('PRAGMA freelist_count').get() as { freelist_count: number }).freelist_count;

  const dbSizeBytes = fs.existsSync(DB_PATH) ? fs.statSync(DB_PATH).size : 0;
  const walPath = `${DB_PATH}-wal`;
  const walSizeBytes = fs.existsSync(walPath) ? fs.statSync(walPath).size : 0;

  return {
    dbSizeBytes,
    walSizeBytes,
    categoriesCount: catCount,
    objectsCount: objCount,
    syntheticCount: synCount,
    legacyCount: legCount,
    connectorsCount: connCount,
    freelistCount: freelist,
  };
}

export function getCatalogDiskFingerprint(): string {
  const itemPaths: Array<{ path: string }> = [];
  for (const manifestName of ['index.json', 'legacy-index.json']) {
    const p = path.join(CATALOG_ROOT, manifestName);
    if (!fs.existsSync(p)) continue;
    try {
      const m = JSON.parse(fs.readFileSync(p, 'utf-8')) as { items?: Array<{ path: string }> };
      for (const it of m.items ?? []) {
        if (it?.path) itemPaths.push({ path: it.path });
      }
    } catch {
      // Ignore unreadable manifest during fingerprint check
    }
  }
  return computeCatalogFingerprint(itemPaths);
}

export function isBgdDbFresh(): boolean {
  const db = getDb();
  ensureBgdSchema(db);
  const stored = getMeta(db, 'bgd_catalog_fp_v1');
  if (!stored) return false;
  const count = (db.prepare('SELECT COUNT(*) AS cnt FROM bgd_objects').get() as { cnt: number }).cnt;
  if (count === 0) return false;
  return stored === getCatalogDiskFingerprint();
}

export function optimizeLibraryDatabase(): {
  minifiedRows: number;
  bytesSavedInJson: number;
  before: BgdDbStats;
  after: BgdDbStats;
} {
  const db = getDb();
  ensureBgdSchema(db);
  const before = getBgdDbStats();

  let minifiedRows = 0;
  let bytesSavedInJson = 0;

  const compRows = db
    .prepare('SELECT id, geometry_3d_json, connectors_json, meta_json FROM components')
    .all() as Array<{
    id: string;
    geometry_3d_json: string | null;
    connectors_json: string | null;
    meta_json: string | null;
  }>;

  const updateCompJson = db.prepare(
    'UPDATE components SET geometry_3d_json = ?, connectors_json = ?, meta_json = ? WHERE id = ?'
  );

  const tryMinify = (raw: string | null): { value: string | null; saved: number } => {
    if (!raw) return { value: raw, saved: 0 };
    try {
      const compact = JSON.stringify(JSON.parse(raw));
      if (compact.length < raw.length) {
        return { value: compact, saved: raw.length - compact.length };
      }
    } catch {
      // Keep original text untouched if not valid JSON
    }
    return { value: raw, saved: 0 };
  };

  db.exec('BEGIN;');
  try {
    for (const row of compRows) {
      const g = tryMinify(row.geometry_3d_json);
      const c = tryMinify(row.connectors_json);
      const m = tryMinify(row.meta_json);
      const saved = g.saved + c.saved + m.saved;
      if (saved > 0) {
        updateCompJson.run(g.value, c.value, m.value, row.id);
        minifiedRows += 1;
        bytesSavedInJson += saved;
      }
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  db.exec('PRAGMA optimize;');
  db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  db.exec('VACUUM;');

  const after = getBgdDbStats();
  return { minifiedRows, bytesSavedInJson, before, after };
}
