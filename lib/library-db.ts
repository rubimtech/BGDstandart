import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  CategoryNode,
  ComponentConnector,
  ComponentMeta,
  Geometry3DSpec,
  LibraryComponent,
  LibraryScanResult,
  LibraryStorageInfo,
} from './library-types';
import type { SchemeEdge, SchemeKind, SchemeNode, SchemeRecord } from './scheme-types';
import { SEED_SCHEMES } from './scheme-presets';
import { syncConnectorsLayerInSvg } from './connectors-utils';
import { FRAME_SERIES_CATALOG } from './frame-catalog';
import { generateSeriesDeviceMatrixRows } from './parametric-frame';

export const DB_FILENAME = 'library.db';
export const DB_PATH = path.join(process.cwd(), DB_FILENAME);
const LIBRARY_ROOT = path.join(process.cwd(), 'library');

export interface DiskComponentRecord {
  component: LibraryComponent;
  diskHash: string;
}

let dbInstance: DatabaseSync | null = null;

function ensureSchema(db: DatabaseSync) {
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS library_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS components (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      category_path TEXT NOT NULL,
      relative_path TEXT NOT NULL,
      files_json TEXT NOT NULL,
      svg_2d TEXT,
      svg_ugo TEXT,
      code_3d_js TEXT,
      geometry_3d_json TEXT,
      connectors_json TEXT,
      meta_json TEXT,
      width_mm REAL,
      height_mm REAL,
      depth_mm REAL,
      modules INTEGER,
      disk_hash TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS connectors (
      pk INTEGER PRIMARY KEY AUTOINCREMENT,
      component_id TEXT NOT NULL REFERENCES components(id) ON DELETE CASCADE,
      connector_id TEXT NOT NULL,
      label TEXT NOT NULL,
      terminal_group TEXT,
      role TEXT NOT NULL,
      clamp_type TEXT,
      wire_min_mm2 REAL,
      wire_max_mm2 REAL,
      torque_nm REAL,
      default_wire_color TEXT,
      x_2d REAL NOT NULL,
      y_2d REAL NOT NULL,
      side_2d TEXT NOT NULL,
      dx_2d REAL NOT NULL,
      dy_2d REAL NOT NULL,
      x_3d REAL NOT NULL,
      y_3d REAL NOT NULL,
      z_3d REAL NOT NULL,
      side_3d TEXT NOT NULL,
      dx_3d REAL NOT NULL,
      dy_3d REAL NOT NULL,
      dz_3d REAL NOT NULL,
      UNIQUE(component_id, connector_id)
    );

    CREATE TABLE IF NOT EXISTS schemes (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      title TEXT NOT NULL,
      scheme_type TEXT NOT NULL,
      standard TEXT NOT NULL,
      voltage_system TEXT NOT NULL,
      sheet_number TEXT NOT NULL,
      designer TEXT NOT NULL,
      description TEXT,
      nodes_json TEXT NOT NULL,
      edges_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS revit_sync_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      component_id TEXT NOT NULL,
      component_code TEXT NOT NULL,
      action TEXT NOT NULL,
      geometry_mode TEXT NOT NULL,
      source_family_name TEXT,
      revit_version TEXT,
      changes_json TEXT NOT NULL,
      synced_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS frame_series (
      id TEXT PRIMARY KEY,
      manufacturer_id TEXT NOT NULL,
      manufacturer_name TEXT NOT NULL,
      name TEXT NOT NULL,
      system_kind TEXT NOT NULL,
      system_label TEXT NOT NULL,
      mounting_mode TEXT NOT NULL,
      mounting_label TEXT NOT NULL,
      min_posts INTEGER NOT NULL,
      max_posts INTEGER NOT NULL,
      is_modular_units INTEGER NOT NULL DEFAULT 0,
      ip_rating TEXT,
      note TEXT
    );

    CREATE TABLE IF NOT EXISTS series_device_types (
      series_id TEXT NOT NULL,
      manufacturer_id TEXT NOT NULL,
      manufacturer_name TEXT NOT NULL,
      series_name TEXT NOT NULL,
      system_label TEXT NOT NULL,
      mounting_label TEXT NOT NULL,
      device_code TEXT NOT NULL,
      device_name TEXT NOT NULL,
      device_group TEXT NOT NULL,
      availability TEXT NOT NULL,
      article TEXT,
      has_sprite INTEGER NOT NULL DEFAULT 1,
      has_ugo INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY(series_id, device_code)
    );

    CREATE INDEX IF NOT EXISTS idx_components_code ON components(code);
    CREATE INDEX IF NOT EXISTS idx_connectors_component ON connectors(component_id);
    CREATE INDEX IF NOT EXISTS idx_schemes_type ON schemes(scheme_type);
    CREATE INDEX IF NOT EXISTS idx_revit_sync_at ON revit_sync_log(synced_at DESC);
    CREATE INDEX IF NOT EXISTS idx_series_device_mfg ON series_device_types(manufacturer_id, series_id);
    CREATE INDEX IF NOT EXISTS idx_series_device_code ON series_device_types(device_code);
  `);

  // Безопасная миграция дополнительных полей трубных коннекторов
  const existingCols = new Set(
    (
      db.prepare('PRAGMA table_info(connectors)').all() as Array<{ name: string }>
    ).map((r) => r.name)
  );
  const extraConnectorCols: Array<[string, string]> = [
    ['connector_kind', 'TEXT'],
    ['pipe_dn', 'INTEGER'],
    ['pipe_thread', 'TEXT'],
    ['flow_direction', 'TEXT'],
    ['medium', 'TEXT'],
    ['inward_offset_mm', 'REAL'],
  ];
  for (const [col, colType] of extraConnectorCols) {
    if (!existingCols.has(col)) {
      db.exec(`ALTER TABLE connectors ADD COLUMN ${col} ${colType};`);
    }
  }

  // Первичное наполнение типовых схем (однолинейные щиты + слаботочная структурная)
  const seeded = db
    .prepare("SELECT value FROM library_meta WHERE key = 'seed_schemes_v1'")
    .get() as { value: string } | undefined;
  const schemeCount = db.prepare('SELECT COUNT(*) AS cnt FROM schemes').get() as { cnt: number };
  if (!seeded && (schemeCount?.cnt ?? 0) === 0) {
    const stmt = db.prepare(`
      INSERT OR IGNORE INTO schemes (
        id, code, title, scheme_type, standard, voltage_system,
        sheet_number, designer, description, nodes_json, edges_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const s of SEED_SCHEMES) {
      stmt.run(
        s.id,
        s.code,
        s.title,
        s.schemeType,
        s.standard,
        s.voltageSystem,
        s.sheetNumber,
        s.designer,
        s.description ?? null,
        JSON.stringify(s.nodes),
        JSON.stringify(s.edges),
        s.updatedAt
      );
    }
    db.prepare(
      "INSERT INTO library_meta (key, value) VALUES ('seed_schemes_v1', '1') ON CONFLICT(key) DO UPDATE SET value = '1'"
    ).run();
  }

  // Наполнение матрицы «производитель × серия × тип» (frame_series + series_device_types)
  const matrixSeeded = db
    .prepare("SELECT value FROM library_meta WHERE key = 'series_device_matrix_v2'")
    .get() as { value: string } | undefined;
  const matrixCount = db
    .prepare('SELECT COUNT(*) AS cnt FROM series_device_types')
    .get() as { cnt: number };
  if (!matrixSeeded || (matrixCount?.cnt ?? 0) === 0) {
    const matrixRows = generateSeriesDeviceMatrixRows();
    db.exec('BEGIN;');
    try {
      db.exec('DELETE FROM series_device_types; DELETE FROM frame_series;');
      const seriesStmt = db.prepare(`
        INSERT OR REPLACE INTO frame_series (
          id, manufacturer_id, manufacturer_name, name, system_kind, system_label,
          mounting_mode, mounting_label, min_posts, max_posts, is_modular_units, ip_rating, note
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const s of FRAME_SERIES_CATALOG) {
        seriesStmt.run(
          s.id,
          s.manufacturerId,
          s.manufacturerName,
          s.name,
          s.systemKind,
          s.systemLabel,
          s.mountingMode,
          s.mountingLabel,
          s.minPosts,
          s.maxPosts,
          s.isModularUnits ? 1 : 0,
          s.ipRating ?? null,
          s.note
        );
      }

      const devStmt = db.prepare(`
        INSERT OR REPLACE INTO series_device_types (
          series_id, manufacturer_id, manufacturer_name, series_name,
          system_label, mounting_label, device_code, device_name, device_group,
          availability, article, has_sprite, has_ugo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const r of matrixRows) {
        devStmt.run(
          r.seriesId,
          r.manufacturerId,
          r.manufacturerName,
          r.seriesName,
          r.systemLabel,
          r.mountingLabel,
          r.deviceCode,
          r.deviceName,
          r.deviceGroup,
          r.availability,
          r.article,
          r.hasSprite ? 1 : 0,
          r.hasUgo ? 1 : 0
        );
      }
      db.prepare(
        "INSERT INTO library_meta (key, value) VALUES ('series_device_matrix_v2', '1') ON CONFLICT(key) DO UPDATE SET value = '1'"
      ).run();
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  }
}

export function getDb(): DatabaseSync {
  if (!dbInstance) {
    dbInstance = new DatabaseSync(DB_PATH);
    ensureSchema(dbInstance);
  }
  return dbInstance;
}

export function closeDb() {
  if (dbInstance) {
    try {
      dbInstance.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    } catch {
      // ignore checkpoint error on close
    }
    try {
      dbInstance.close();
    } catch {
      // ignore close error
    }
    dbInstance = null;
  }
}

function getMetaValue(db: DatabaseSync, key: string): string | null {
  const row = db.prepare('SELECT value FROM library_meta WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row ? row.value : null;
}

function setMetaValue(db: DatabaseSync, key: string, value: string) {
  db.prepare(
    'INSERT INTO library_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, value);
}

function getSeenDiskHashes(db: DatabaseSync): Record<string, string> {
  const raw = getMetaValue(db, 'seen_disk_hashes');
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveSeenDiskHashes(db: DatabaseSync, hashes: Record<string, string>) {
  setMetaValue(db, 'seen_disk_hashes', JSON.stringify(hashes));
}

export function safeParseGeometry3D(raw: string | null): Geometry3DSpec | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.nodes)) {
      return parsed as Geometry3DSpec;
    }
    return null;
  } catch {
    return null;
  }
}

function buildFilesList(c: {
  svg2d: string | null;
  svgUgo: string | null;
  code3dJs: string | null;
  geometry3dJson: string | null;
  connectors: ComponentConnector[];
  metaRaw: string | null;
  existingFiles?: string[];
}): string[] {
  const set = new Set<string>(c.existingFiles ?? []);
  if (c.svg2d) set.add('2d.svg');
  if (c.svgUgo) set.add('ugo.svg');
  if (c.code3dJs) set.add('3d.js');
  if (c.geometry3dJson) set.add('3d.json');
  if (c.connectors.length > 0) set.add('connectors.json');
  if (c.metaRaw) set.add('meta.json');
  return Array.from(set).sort();
}

function replaceConnectorsInTable(
  db: DatabaseSync,
  componentId: string,
  connectors: ComponentConnector[]
) {
  db.prepare('DELETE FROM connectors WHERE component_id = ?').run(componentId);
  const insertStmt = db.prepare(`
    INSERT INTO connectors (
      component_id, connector_id, connector_kind, label, terminal_group, role, clamp_type,
      wire_min_mm2, wire_max_mm2, torque_nm, default_wire_color,
      pipe_dn, pipe_thread, flow_direction, medium, inward_offset_mm,
      x_2d, y_2d, side_2d, dx_2d, dy_2d,
      x_3d, y_3d, z_3d, side_3d, dx_3d, dy_3d, dz_3d
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const conn of connectors) {
    const kind =
      conn.connectorKind ?? (conn.role.startsWith('pipe_') ? 'pipe' : 'electrical');
    insertStmt.run(
      componentId,
      conn.id,
      kind,
      conn.label,
      conn.terminalGroup ?? null,
      conn.role,
      conn.clampType ?? (kind === 'pipe' ? 'thread_female' : 'screw'),
      conn.wireSectionMinMm2 ?? null,
      conn.wireSectionMaxMm2 ?? null,
      conn.torqueNm ?? null,
      conn.defaultWireColor ?? null,
      conn.pipeDiameterDn ?? null,
      conn.pipeThread ?? null,
      conn.flowDirection ?? null,
      conn.medium ?? null,
      conn.inwardOffsetMm ?? null,
      conn.pos2d.x,
      conn.pos2d.y,
      conn.pos2d.side,
      conn.pos2d.direction?.dx ?? 0,
      conn.pos2d.direction?.dy ?? -1,
      conn.pos3d.x,
      conn.pos3d.y,
      conn.pos3d.z,
      conn.pos3d.side,
      conn.pos3d.direction?.dx ?? 0,
      conn.pos3d.direction?.dy ?? 0,
      conn.pos3d.direction?.dz ?? -1
    );
  }
}

export function upsertComponentRow(
  db: DatabaseSync,
  comp: LibraryComponent,
  diskHash?: string | null
) {
  const now = new Date().toISOString();
  const connectorsPayload = JSON.stringify(
    {
      version: 1,
      units: 'mm',
      componentCode: comp.code,
      connectors: comp.connectors ?? [],
    },
    null,
    2
  );
  const metaRaw = JSON.stringify(comp.meta ?? {}, null, 2);
  const geometry3dRaw =
    comp.geometry3dContent ??
    (comp.geometry3dJson ? JSON.stringify(comp.geometry3dJson, null, 2) : null);

  const files = buildFilesList({
    svg2d: comp.svgContent,
    svgUgo: comp.ugoSvgContent,
    code3dJs: comp.code3dContent,
    geometry3dJson: geometry3dRaw,
    connectors: comp.connectors ?? [],
    metaRaw,
    existingFiles: comp.files,
  });

  const dims = comp.meta?.dimensionsMm;
  db.prepare(`
    INSERT INTO components (
      id, code, category_path, relative_path, files_json,
      svg_2d, svg_ugo, code_3d_js, geometry_3d_json, connectors_json, meta_json,
      width_mm, height_mm, depth_mm, modules, disk_hash, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      code = excluded.code,
      category_path = excluded.category_path,
      relative_path = excluded.relative_path,
      files_json = excluded.files_json,
      svg_2d = excluded.svg_2d,
      svg_ugo = excluded.svg_ugo,
      code_3d_js = excluded.code_3d_js,
      geometry_3d_json = excluded.geometry_3d_json,
      connectors_json = excluded.connectors_json,
      meta_json = excluded.meta_json,
      width_mm = excluded.width_mm,
      height_mm = excluded.height_mm,
      depth_mm = excluded.depth_mm,
      modules = excluded.modules,
      disk_hash = COALESCE(excluded.disk_hash, components.disk_hash),
      updated_at = excluded.updated_at
  `).run(
    comp.id,
    comp.code,
    JSON.stringify(comp.categoryPath),
    comp.relativePath,
    JSON.stringify(files),
    comp.svgContent ?? null,
    comp.ugoSvgContent ?? null,
    comp.code3dContent ?? null,
    geometry3dRaw,
    connectorsPayload,
    metaRaw,
    dims?.width ?? null,
    dims?.height ?? null,
    dims?.depth ?? null,
    comp.meta?.modules ?? null,
    diskHash ?? null,
    now
  );

  replaceConnectorsInTable(db, comp.id, comp.connectors ?? []);
}

export function syncDiskComponentsToDb(diskRecords: DiskComponentRecord[]) {
  const db = getDb();
  const seenHashes = getSeenDiskHashes(db);
  let hashesChanged = false;

  const existingIdsRows = db.prepare('SELECT id FROM components').all() as Array<{ id: string }>;
  const existingIds = new Set(existingIdsRows.map((r) => r.id));

  db.exec('BEGIN;');
  try {
    for (const rec of diskRecords) {
      const prevSeen = seenHashes[rec.component.id];
      const needsInsertOrUpdate =
        (!prevSeen && !existingIds.has(rec.component.id)) ||
        (prevSeen !== undefined && prevSeen !== rec.diskHash) ||
        (prevSeen === undefined && existingIds.size === 0);

      if (needsInsertOrUpdate) {
        upsertComponentRow(db, rec.component, rec.diskHash);
        seenHashes[rec.component.id] = rec.diskHash;
        hashesChanged = true;
      } else if (prevSeen === undefined) {
        // Уже существует в импортированной БД, просто фиксируем текущий хэш диска
        seenHashes[rec.component.id] = rec.diskHash;
        hashesChanged = true;
      }
    }

    if (hashesChanged) {
      saveSeenDiskHashes(db, seenHashes);
    }
    setMetaValue(db, 'last_synced_at', new Date().toISOString());
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

interface RawComponentRow {
  id: string;
  code: string;
  category_path: string;
  relative_path: string;
  files_json: string;
  svg_2d: string | null;
  svg_ugo: string | null;
  code_3d_js: string | null;
  geometry_3d_json: string | null;
  connectors_json: string | null;
  meta_json: string | null;
  updated_at: string;
}

function rowToLibraryComponent(row: RawComponentRow): LibraryComponent {
  let categoryPath: string[] = ['Без категории'];
  try {
    const parsed = JSON.parse(row.category_path);
    if (Array.isArray(parsed) && parsed.length > 0) categoryPath = parsed;
  } catch {
    // fallback
  }

  let files: string[] = [];
  try {
    const parsed = JSON.parse(row.files_json);
    if (Array.isArray(parsed)) files = parsed;
  } catch {
    files = [];
  }

  let meta: ComponentMeta = {};
  if (row.meta_json) {
    try {
      meta = JSON.parse(row.meta_json) as ComponentMeta;
    } catch {
      meta = {};
    }
  }

  let connectors: ComponentConnector[] = [];
  if (row.connectors_json) {
    try {
      const parsed = JSON.parse(row.connectors_json);
      if (Array.isArray(parsed)) connectors = parsed;
      else if (parsed && Array.isArray(parsed.connectors)) connectors = parsed.connectors;
    } catch {
      connectors = [];
    }
  }

  const geometry3dJson = safeParseGeometry3D(row.geometry_3d_json);

  return {
    id: row.id,
    code: row.code,
    categoryPath,
    relativePath: row.relative_path || `library.db://${row.id}`,
    files,
    has2d: Boolean(row.svg_2d),
    hasUgo: Boolean(row.svg_ugo),
    has3d: Boolean(row.code_3d_js || geometry3dJson || row.svg_2d),
    has3dJson: Boolean(geometry3dJson),
    hasConnectors: connectors.length > 0,
    svgContent: row.svg_2d,
    ugoSvgContent: row.svg_ugo,
    code3dContent: row.code_3d_js,
    geometry3dContent: row.geometry_3d_json,
    geometry3dJson,
    connectors,
    meta,
    updatedAt: row.updated_at,
  };
}

function buildCategoryTree(components: LibraryComponent[]): CategoryNode[] {
  const rootMap = new Map<string, CategoryNode>();

  const ensureNode = (
    map: Map<string, CategoryNode>,
    pathParts: string[]
  ): CategoryNode => {
    const id = pathParts.join('/');
    let existing = map.get(id);
    if (!existing) {
      existing = {
        id,
        name: pathParts[pathParts.length - 1],
        path: [...pathParts],
        children: [],
        components: [],
        totalCount: 0,
      };
      map.set(id, existing);
    }
    return existing;
  };

  for (const comp of components) {
    const catPath = comp.categoryPath.length > 0 ? comp.categoryPath : ['Без категории'];
    let currentMap = rootMap;
    let currentNode: CategoryNode | null = null;

    for (let i = 0; i < catPath.length; i++) {
      const subPath = catPath.slice(0, i + 1);
      const node = ensureNode(currentMap, subPath);
      if (currentNode && !currentNode.children.some((ch) => ch.id === node.id)) {
        currentNode.children.push(node);
      }
      currentNode = node;
      // Для вложенных уровней используем временную карту через children
      const nextMap = new Map<string, CategoryNode>();
      for (const ch of node.children) {
        nextMap.set(ch.id, ch);
      }
      currentMap = nextMap;
    }

    if (currentNode) {
      currentNode.components.push(comp);
    }
  }

  const sortAndCount = (nodes: CategoryNode[]): CategoryNode[] => {
    nodes.sort((a, b) => {
      if (a.name === 'Без категории') return 1;
      if (b.name === 'Без категории') return -1;
      return a.name.localeCompare(b.name, 'ru');
    });
    for (const node of nodes) {
      node.children = sortAndCount(node.children);
      node.components.sort((a, b) => a.code.localeCompare(b.code, 'ru'));
      const childSum = node.children.reduce((acc, ch) => acc + ch.totalCount, 0);
      node.totalCount = node.components.length + childSum;
    }
    return nodes;
  };

  return sortAndCount(Array.from(rootMap.values()));
}

export function readLibraryFromDb(): LibraryScanResult {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM components ORDER BY code COLLATE NOCASE ASC')
    .all() as unknown as RawComponentRow[];

  const components = rows.map(rowToLibraryComponent);
  const categories = buildCategoryTree(components);

  const fpTokens = rows.map((r) => `${r.id}:${r.updated_at}:${(r.geometry_3d_json || '').length}:${(r.connectors_json || '').length}`);
  const fingerprint = crypto
    .createHash('sha1')
    .update(fpTokens.join('|'))
    .digest('hex')
    .slice(0, 16);

  const connCountRow = db.prepare('SELECT COUNT(*) AS cnt FROM connectors').get() as { cnt: number };
  const schemeCountRow = db.prepare('SELECT COUNT(*) AS cnt FROM schemes').get() as { cnt: number };
  let dbSizeBytes = 0;
  try {
    dbSizeBytes = fs.statSync(DB_PATH).size;
  } catch {
    dbSizeBytes = 0;
  }

  const storageInfo: LibraryStorageInfo = {
    dbFile: DB_FILENAME,
    dbSizeBytes,
    totalComponents: components.length,
    totalConnectors: connCountRow?.cnt ?? 0,
    totalSchemes: schemeCountRow?.cnt ?? 0,
    with3dJsonCount: components.filter((c) => c.has3dJson).length,
    with3dJsCount: components.filter((c) => Boolean(c.code3dContent)).length,
    lastSyncedAt: getMetaValue(db, 'last_synced_at') || new Date().toISOString(),
  };

  return {
    rootName: 'library.db',
    fingerprint,
    totalComponents: components.length,
    categories,
    components,
    storageInfo,
  };
}

export function readComponentByCodeFromDb(code: string): LibraryComponent | null {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM components WHERE code = ? LIMIT 1')
    .get(code) as unknown as RawComponentRow | undefined;
  return row ? rowToLibraryComponent(row) : null;
}

export async function persistComponentToDiskFolder(comp: LibraryComponent): Promise<string | null> {
  try {
    const safeCat = comp.categoryPath.length > 0 ? comp.categoryPath : ['Новые компоненты'];
    const componentDir = path.join(LIBRARY_ROOT, ...safeCat, comp.code);
    const resolved = path.resolve(componentDir);
    if (!resolved.startsWith(path.resolve(LIBRARY_ROOT))) return null;

    await fsp.mkdir(resolved, { recursive: true });
    const hashParts: string[] = [];

    if (comp.svgContent) {
      await fsp.writeFile(path.join(resolved, '2d.svg'), comp.svgContent, 'utf-8');
      hashParts.push(`2d:${comp.svgContent}`);
    }
    if (comp.ugoSvgContent) {
      await fsp.writeFile(path.join(resolved, 'ugo.svg'), comp.ugoSvgContent, 'utf-8');
      hashParts.push(`ugo:${comp.ugoSvgContent}`);
    }
    if (comp.code3dContent) {
      await fsp.writeFile(path.join(resolved, '3d.js'), comp.code3dContent, 'utf-8');
      hashParts.push(`3djs:${comp.code3dContent}`);
    }
    const geoJsonStr =
      comp.geometry3dContent ??
      (comp.geometry3dJson ? JSON.stringify(comp.geometry3dJson, null, 2) : null);
    if (geoJsonStr) {
      await fsp.writeFile(path.join(resolved, '3d.json'), geoJsonStr, 'utf-8');
      hashParts.push(`3djson:${geoJsonStr}`);
    }

    const connectorsStr = JSON.stringify(
      {
        version: 1,
        units: 'mm',
        componentCode: comp.code,
        connectors: comp.connectors ?? [],
      },
      null,
      2
    );
    await fsp.writeFile(path.join(resolved, 'connectors.json'), connectorsStr, 'utf-8');
    hashParts.push(`conn:${connectorsStr}`);

    const metaStr = JSON.stringify(comp.meta ?? {}, null, 2);
    await fsp.writeFile(path.join(resolved, 'meta.json'), metaStr, 'utf-8');
    hashParts.push(`meta:${metaStr}`);

    const diskHash = crypto.createHash('sha1').update(hashParts.join('\n')).digest('hex');
    const db = getDb();
    const seen = getSeenDiskHashes(db);
    seen[comp.id] = diskHash;
    saveSeenDiskHashes(db, seen);
    db.prepare('UPDATE components SET disk_hash = ? WHERE id = ?').run(diskHash, comp.id);
    return diskHash;
  } catch {
    return null;
  }
}

export async function updateConnectorsInDbAndDisk(
  componentId: string,
  connectors: ComponentConnector[]
): Promise<LibraryScanResult | null> {
  const db = getDb();
  const row = db.prepare('SELECT * FROM components WHERE id = ?').get(componentId) as
    | RawComponentRow
    | undefined;
  if (!row) return null;

  const comp = rowToLibraryComponent(row);
  comp.connectors = connectors;
  if (comp.svgContent) {
    comp.svgContent = syncConnectorsLayerInSvg(comp.svgContent, connectors);
  }

  upsertComponentRow(db, comp, null);

  // Синхронизируем с папкой /library, если она есть или может быть создана
  const resolved = path.resolve(process.cwd(), comp.relativePath);
  if (resolved.startsWith(path.resolve(LIBRARY_ROOT))) {
    await persistComponentToDiskFolder(comp);
  }

  return readLibraryFromDb();
}

export async function updateComponentFilesInDbAndDisk(
  componentId: string,
  patch: {
    svgContent?: string | null;
    ugoSvgContent?: string | null;
    code3dContent?: string | null;
    geometry3dContent?: string | null;
    meta?: ComponentMeta;
    connectors?: ComponentConnector[];
    writeToDisk?: boolean;
  }
): Promise<LibraryScanResult | null> {
  const db = getDb();
  const row = db.prepare('SELECT * FROM components WHERE id = ?').get(componentId) as
    | RawComponentRow
    | undefined;
  if (!row) return null;

  const comp = rowToLibraryComponent(row);
  if (patch.svgContent !== undefined) comp.svgContent = patch.svgContent;
  if (patch.ugoSvgContent !== undefined) comp.ugoSvgContent = patch.ugoSvgContent;
  if (patch.code3dContent !== undefined) comp.code3dContent = patch.code3dContent;
  if (patch.geometry3dContent !== undefined) {
    comp.geometry3dContent = patch.geometry3dContent;
    comp.geometry3dJson = safeParseGeometry3D(patch.geometry3dContent);
  }
  if (patch.meta !== undefined) comp.meta = patch.meta;
  if (patch.connectors !== undefined) comp.connectors = patch.connectors;

  upsertComponentRow(db, comp, null);
  if (patch.writeToDisk !== false) {
    await persistComponentToDiskFolder(comp);
  }

  return readLibraryFromDb();
}

export function deleteComponentFromDb(componentId: string): LibraryScanResult {
  const db = getDb();
  db.prepare('DELETE FROM components WHERE id = ?').run(componentId);
  return readLibraryFromDb();
}

export function exportDatabaseBuffer(): Buffer {
  const db = getDb();
  db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  return fs.readFileSync(DB_PATH);
}

export function exportLibraryAsJson() {
  const lib = readLibraryFromDb();
  const schemes = readSchemesFromDb();
  return {
    format: 'electro-library-sqlite-export',
    version: 2,
    exportedAt: new Date().toISOString(),
    totalComponents: lib.totalComponents,
    totalSchemes: schemes.length,
    storageInfo: lib.storageInfo,
    components: lib.components.map((c) => ({
      id: c.id,
      code: c.code,
      categoryPath: c.categoryPath,
      meta: c.meta,
      svg2d: c.svgContent,
      svgUgo: c.ugoSvgContent,
      code3dJs: c.code3dContent,
      geometry3dJson: c.geometry3dJson ?? safeParseGeometry3D(c.geometry3dContent),
      connectors: c.connectors,
    })),
    schemes,
  };
}

export function exportSingleComponentAsJson(componentId: string) {
  const lib = readLibraryFromDb();
  const c = lib.components.find((item) => item.id === componentId);
  if (!c) return null;
  return {
    format: 'electro-library-component',
    version: 1,
    exportedAt: new Date().toISOString(),
    id: c.id,
    code: c.code,
    categoryPath: c.categoryPath,
    meta: c.meta,
    svg2d: c.svgContent,
    svgUgo: c.ugoSvgContent,
    code3dJs: c.code3dContent,
    geometry3dJson: c.geometry3dJson ?? safeParseGeometry3D(c.geometry3dContent),
    connectors: c.connectors,
  };
}

interface ImportedComponentShape {
  id?: string;
  code: string;
  categoryPath?: string[];
  category?: string;
  meta?: ComponentMeta;
  svg2d?: string | null;
  svgContent?: string | null;
  svgUgo?: string | null;
  ugoSvgContent?: string | null;
  code3dJs?: string | null;
  code3dContent?: string | null;
  geometry3dJson?: Geometry3DSpec | string | null;
  geometry3dContent?: string | null;
  connectors?: ComponentConnector[];
}

export function importJsonBundleToDb(
  payload: unknown,
  mode: 'merge' | 'replace' = 'merge'
): { importedCount: number; library: LibraryScanResult } {
  const obj = payload as Record<string, unknown>;
  let items: ImportedComponentShape[] = [];

  if (Array.isArray(obj)) {
    items = obj as ImportedComponentShape[];
  } else if (obj && Array.isArray(obj.components)) {
    items = obj.components as ImportedComponentShape[];
  } else if (obj && typeof obj.code === 'string') {
    items = [obj as unknown as ImportedComponentShape];
  } else {
    throw new Error('Неверный формат JSON. Ожидается массив components или объект компонента с полем code.');
  }

  const db = getDb();
  db.exec('BEGIN;');
  try {
    if (mode === 'replace') {
      db.exec('DELETE FROM connectors; DELETE FROM components;');
    }

    let importedCount = 0;
    for (const raw of items) {
      if (!raw || !raw.code) continue;
      const code = String(raw.code).trim();
      const catPath =
        Array.isArray(raw.categoryPath) && raw.categoryPath.length > 0
          ? raw.categoryPath.map(String)
          : raw.category
          ? [String(raw.category)]
          : ['Импортированные'];
      const id = raw.id || [...catPath, code].join('/');

      let geoStr: string | null = null;
      let geoObj: Geometry3DSpec | null = null;
      if (typeof raw.geometry3dContent === 'string') {
        geoStr = raw.geometry3dContent;
        geoObj = safeParseGeometry3D(geoStr);
      } else if (typeof raw.geometry3dJson === 'string') {
        geoStr = raw.geometry3dJson;
        geoObj = safeParseGeometry3D(geoStr);
      } else if (raw.geometry3dJson && typeof raw.geometry3dJson === 'object') {
        geoObj = raw.geometry3dJson as Geometry3DSpec;
        geoStr = JSON.stringify(geoObj, null, 2);
      }

      const svg2d = raw.svg2d ?? raw.svgContent ?? null;
      const svgUgo = raw.svgUgo ?? raw.ugoSvgContent ?? null;
      const code3dJs = raw.code3dJs ?? raw.code3dContent ?? null;
      const connectors = Array.isArray(raw.connectors) ? raw.connectors : [];

      const comp: LibraryComponent = {
        id,
        code,
        categoryPath: catPath,
        relativePath: `library/${catPath.join('/')}/${code}`,
        files: [],
        has2d: Boolean(svg2d),
        hasUgo: Boolean(svgUgo),
        has3d: Boolean(code3dJs || geoObj || svg2d),
        has3dJson: Boolean(geoObj),
        hasConnectors: connectors.length > 0,
        svgContent: svg2d,
        ugoSvgContent: svgUgo,
        code3dContent: code3dJs,
        geometry3dContent: geoStr,
        geometry3dJson: geoObj,
        connectors,
        meta: raw.meta ?? { title: code },
      };

      upsertComponentRow(db, comp, null);
      importedCount++;
    }

    if (obj && Array.isArray(obj.schemes)) {
      if (mode === 'replace') {
        db.exec('DELETE FROM schemes;');
      }
      const schemeStmt = db.prepare(`
        INSERT INTO schemes (
          id, code, title, scheme_type, standard, voltage_system,
          sheet_number, designer, description, nodes_json, edges_json, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          code = excluded.code,
          title = excluded.title,
          scheme_type = excluded.scheme_type,
          standard = excluded.standard,
          voltage_system = excluded.voltage_system,
          sheet_number = excluded.sheet_number,
          designer = excluded.designer,
          description = excluded.description,
          nodes_json = excluded.nodes_json,
          edges_json = excluded.edges_json,
          updated_at = excluded.updated_at
      `);
      for (const s of obj.schemes as SchemeRecord[]) {
        if (!s || !s.code) continue;
        schemeStmt.run(
          s.id || `SCH_${Date.now()}`,
          s.code,
          s.title || s.code,
          s.schemeType === 'weak_current_structural'
            ? 'weak_current_structural'
            : 'single_line_power',
          s.standard || 'ГОСТ 2.702 (цветная)',
          s.voltageSystem || '3~ 400/230 В',
          s.sheetNumber || 'Лист 1',
          s.designer || 'Инженер',
          s.description ?? null,
          JSON.stringify(Array.isArray(s.nodes) ? s.nodes : []),
          JSON.stringify(Array.isArray(s.edges) ? s.edges : []),
          new Date().toISOString()
        );
      }
    }

    setMetaValue(db, 'last_synced_at', new Date().toISOString());
    db.exec('COMMIT;');
    return { importedCount, library: readLibraryFromDb() };
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export async function importDatabaseBufferToDb(
  buffer: Buffer,
  currentDiskRecords: DiskComponentRecord[]
): Promise<LibraryScanResult> {
  if (buffer.length < 100 || buffer.subarray(0, 15).toString('ascii') !== 'SQLite format 3') {
    throw new Error('Файл не является корректной базой данных SQLite 3.');
  }

  const tmpPath = `${DB_PATH}.upload.${Date.now()}.tmp`;
  await fsp.writeFile(tmpPath, buffer);

  // Проверяем структуру загруженного файла
  let checkDb: DatabaseSync | null = null;
  try {
    checkDb = new DatabaseSync(tmpPath);
    const tbl = checkDb
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='components'")
      .get() as { name: string } | undefined;
    if (!tbl) {
      throw new Error('В загруженной базе SQLite отсутствует таблица components.');
    }
    const cnt = checkDb.prepare('SELECT COUNT(*) AS c FROM components').get() as { c: number };
    if (typeof cnt?.c !== 'number') {
      throw new Error('Таблица components повреждена.');
    }
    checkDb.close();
    checkDb = null;
  } catch (err) {
    try {
      checkDb?.close();
    } catch {
      // ignore
    }
    await fsp.unlink(tmpPath).catch(() => {});
    throw err;
  }

  // Закрываем текущую БД и подменяем файл
  closeDb();
  await fsp.unlink(`${DB_PATH}-wal`).catch(() => {});
  await fsp.unlink(`${DB_PATH}-shm`).catch(() => {});
  await fsp.rename(tmpPath, DB_PATH);

  const db = getDb();
  // Фиксируем текущие хэши каталога /library, чтобы следующий опрос не перезаписал импортированную БД
  const seen: Record<string, string> = {};
  for (const rec of currentDiskRecords) {
    seen[rec.component.id] = rec.diskHash;
  }
  saveSeenDiskHashes(db, seen);
  setMetaValue(db, 'last_synced_at', new Date().toISOString());

  return readLibraryFromDb();
}

interface RawSchemeRow {
  id: string;
  code: string;
  title: string;
  scheme_type: string;
  standard: string;
  voltage_system: string;
  sheet_number: string;
  designer: string;
  description: string | null;
  nodes_json: string;
  edges_json: string;
  updated_at: string;
}

export function readSchemesFromDb(): SchemeRecord[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM schemes ORDER BY scheme_type ASC, updated_at DESC')
    .all() as unknown as RawSchemeRow[];

  return rows.map((r) => {
    let nodes: SchemeNode[] = [];
    let edges: SchemeEdge[] = [];
    try {
      const n = JSON.parse(r.nodes_json);
      if (Array.isArray(n)) nodes = n;
    } catch {
      nodes = [];
    }
    try {
      const e = JSON.parse(r.edges_json);
      if (Array.isArray(e)) edges = e;
    } catch {
      edges = [];
    }
    return {
      id: r.id,
      code: r.code,
      title: r.title,
      schemeType: (r.scheme_type === 'weak_current_structural'
        ? 'weak_current_structural'
        : 'single_line_power') as SchemeKind,
      standard: r.standard,
      voltageSystem: r.voltage_system,
      sheetNumber: r.sheet_number,
      designer: r.designer,
      description: r.description ?? undefined,
      nodes,
      edges,
      updatedAt: r.updated_at,
    };
  });
}

export function upsertSchemeInDb(scheme: SchemeRecord): SchemeRecord[] {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO schemes (
      id, code, title, scheme_type, standard, voltage_system,
      sheet_number, designer, description, nodes_json, edges_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      code = excluded.code,
      title = excluded.title,
      scheme_type = excluded.scheme_type,
      standard = excluded.standard,
      voltage_system = excluded.voltage_system,
      sheet_number = excluded.sheet_number,
      designer = excluded.designer,
      description = excluded.description,
      nodes_json = excluded.nodes_json,
      edges_json = excluded.edges_json,
      updated_at = excluded.updated_at
  `).run(
    scheme.id,
    scheme.code,
    scheme.title,
    scheme.schemeType,
    scheme.standard,
    scheme.voltageSystem,
    scheme.sheetNumber,
    scheme.designer,
    scheme.description ?? null,
    JSON.stringify(scheme.nodes ?? []),
    JSON.stringify(scheme.edges ?? []),
    now
  );
  return readSchemesFromDb();
}

export function deleteSchemeFromDb(id: string): SchemeRecord[] {
  const db = getDb();
  db.prepare('DELETE FROM schemes WHERE id = ?').run(id);
  return readSchemesFromDb();
}

export interface RevitSyncLogEntry {
  id: number;
  componentId: string;
  componentCode: string;
  action: 'created' | 'updated';
  geometryMode: string;
  sourceFamilyName?: string;
  revitVersion?: string;
  changes: string[];
  syncedAt: string;
}

export function appendRevitSyncLog(entry: Omit<RevitSyncLogEntry, 'id' | 'syncedAt'>): RevitSyncLogEntry {
  const db = getDb();
  const syncedAt = new Date().toISOString();
  const res = db
    .prepare(
      `INSERT INTO revit_sync_log (
        component_id, component_code, action, geometry_mode,
        source_family_name, revit_version, changes_json, synced_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      entry.componentId,
      entry.componentCode,
      entry.action,
      entry.geometryMode,
      entry.sourceFamilyName ?? null,
      entry.revitVersion ?? null,
      JSON.stringify(entry.changes ?? []),
      syncedAt
    );

  return {
    id: Number(res.lastInsertRowid ?? 0),
    ...entry,
    syncedAt,
  };
}

export function getRevitSyncLogs(limit = 20): RevitSyncLogEntry[] {
  const db = getDb();
  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
  const rows = db
    .prepare(
      `SELECT id, component_id, component_code, action, geometry_mode,
              source_family_name, revit_version, changes_json, synced_at
       FROM revit_sync_log
       ORDER BY id DESC
       LIMIT ?`
    )
    .all(safeLimit) as Array<{
    id: number;
    component_id: string;
    component_code: string;
    action: string;
    geometry_mode: string;
    source_family_name: string | null;
    revit_version: string | null;
    changes_json: string;
    synced_at: string;
  }>;

  return rows.map((r) => {
    let changes: string[] = [];
    try {
      const parsed = JSON.parse(r.changes_json);
      if (Array.isArray(parsed)) changes = parsed.map(String);
    } catch {
      changes = [];
    }
    return {
      id: r.id,
      componentId: r.component_id,
      componentCode: r.component_code,
      action: r.action === 'created' ? 'created' : 'updated',
      geometryMode: r.geometry_mode,
      sourceFamilyName: r.source_family_name ?? undefined,
      revitVersion: r.revit_version ?? undefined,
      changes,
      syncedAt: r.synced_at,
    };
  });
}

export interface SeriesDeviceTypeDbRow {
  series_id: string;
  manufacturer_id: string;
  manufacturer_name: string;
  series_name: string;
  system_label: string;
  mounting_label: string;
  device_code: string;
  device_name: string;
  device_group: string;
  availability: string;
  article: string | null;
  has_sprite: number;
  has_ugo: number;
}

export function readSeriesDeviceMatrix(seriesId?: string): SeriesDeviceTypeDbRow[] {
  const db = getDb();
  if (seriesId) {
    return db
      .prepare('SELECT * FROM series_device_types WHERE series_id = ? ORDER BY device_group, device_code')
      .all(seriesId) as unknown as SeriesDeviceTypeDbRow[];
  }
  return db
    .prepare('SELECT * FROM series_device_types ORDER BY manufacturer_name, series_name, device_group, device_code')
    .all() as unknown as SeriesDeviceTypeDbRow[];
}
