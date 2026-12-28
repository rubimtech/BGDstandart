import fs from 'node:fs';
import path from 'node:path';
import type { BgdDocument } from '@bgd/core';
import {
  isBgdDbFresh,
  readBgdCatalogFromDb,
  readBgdObjectByIdFromDb,
  syncBgdCatalogToDb,
} from './bgd-db';

export interface CatalogCategory {
  id: string;
  name: string;
  order: number;
}

export interface LegacyCatalogMeta {
  sourceCode: string;
  has2dSvg: boolean;
  hasUgoSvg: boolean;
  hasLegacyJs: boolean;
  animationKind: string | null;
}

export interface CatalogItemEntry {
  id: string;
  name: string;
  categoryId: string;
  subcategory: string;
  path: string;
  schemaVersion: '0.1.0' | '0.2.0' | '0.3.0';
  stage: '01' | '02' | '03';
  source: 'synthetic' | 'rubim-legacy';
  status: 'supported' | 'planned';
  operations: string[];
  legacyMeta?: LegacyCatalogMeta;
}

export interface CatalogManifest {
  manifestVersion: string;
  title: string;
  description: string;
  categories: CatalogCategory[];
  items: CatalogItemEntry[];
}

export interface LoadedCatalogItem extends CatalogItemEntry {
  document: BgdDocument;
  rawJson: string;
}

export interface LoadedCatalog {
  manifest: CatalogManifest;
  items: LoadedCatalogItem[];
}

const CATALOG_ROOT = path.resolve(process.cwd(), 'catalog');

function resolveSafeCatalogPath(relativePath: string): string {
  if (relativePath.includes('\0') || path.isAbsolute(relativePath)) {
    throw new Error(`Unsafe catalog path rejected: ${relativePath}`);
  }
  const resolved = path.resolve(CATALOG_ROOT, relativePath);
  const rel = path.relative(CATALOG_ROOT, resolved);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`Path traversal rejected: ${relativePath}`);
  }
  return resolved;
}

function loadManifestItems(manifest: { items: CatalogItemEntry[] }): LoadedCatalogItem[] {
  return manifest.items.map((entry) => {
    const filePath = resolveSafeCatalogPath(entry.path);
    const rawJson = fs.readFileSync(filePath, 'utf-8');
    const document = JSON.parse(rawJson) as BgdDocument;
    return {
      ...entry,
      document,
      rawJson,
    };
  });
}

function loadSyntheticFromDisk(): LoadedCatalog {
  const manifestPath = resolveSafeCatalogPath('index.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as CatalogManifest;
  return { manifest, items: loadManifestItems(manifest) };
}

function loadFullFromDisk(): LoadedCatalog {
  const synthetic = loadSyntheticFromDisk();
  const legacyManifestPath = resolveSafeCatalogPath('legacy-index.json');
  if (!fs.existsSync(legacyManifestPath)) {
    return synthetic;
  }

  const legacyManifest = JSON.parse(
    fs.readFileSync(legacyManifestPath, 'utf-8')
  ) as Pick<CatalogManifest, 'categories' | 'items'>;

  const categoryMap = new Map<string, CatalogCategory>();
  for (const cat of synthetic.manifest.categories) {
    categoryMap.set(cat.id, cat);
  }
  for (const cat of legacyManifest.categories) {
    if (!categoryMap.has(cat.id)) {
      categoryMap.set(cat.id, cat);
    }
  }

  const legacyItems = loadManifestItems(legacyManifest);

  return {
    manifest: {
      ...synthetic.manifest,
      categories: Array.from(categoryMap.values()).sort((a, b) => a.order - b.order),
      items: [...synthetic.manifest.items, ...legacyManifest.items],
    },
    items: [...synthetic.items, ...legacyItems],
  };
}

function ensureSyncedCatalogInDb(): boolean {
  try {
    if (isBgdDbFresh()) return true;
    const disk = loadFullFromDisk();
    syncBgdCatalogToDb(disk);
    return true;
  } catch {
    return false;
  }
}

export function loadBgdCatalog(): LoadedCatalog {
  if (ensureSyncedCatalogInDb()) {
    const dbCatalog = readBgdCatalogFromDb({ source: 'synthetic' });
    if (dbCatalog && dbCatalog.items.length > 0) return dbCatalog;
  }
  return loadSyntheticFromDisk();
}

export function loadFullBgdCatalog(): LoadedCatalog {
  if (ensureSyncedCatalogInDb()) {
    const dbCatalog = readBgdCatalogFromDb();
    if (dbCatalog && dbCatalog.items.length > 0) return dbCatalog;
  }
  return loadFullFromDisk();
}

export function loadCatalogItemById(id: string): LoadedCatalogItem | null {
  if (ensureSyncedCatalogInDb()) {
    const dbItem = readBgdObjectByIdFromDb(id);
    if (dbItem) return dbItem;
  }
  const catalog = loadFullFromDisk();
  return catalog.items.find((item) => item.id === id) ?? null;
}
