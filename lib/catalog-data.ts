import fs from 'node:fs';
import path from 'node:path';
import type { BgdDocument } from '@bgd/core';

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
  schemaVersion: '0.1.0' | '0.2.0' | '0.3.0' | '0.4.0' | '0.5.0';
  stage: '01' | '02' | '03' | '02.5' | '02.6';
  source: 'synthetic' | 'rubim-legacy' | 'mechanical-fixture';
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
      schemaVersion: document.schemaVersion,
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
      items: [...synthetic.manifest.items, ...legacyItems.map((i) => ({
        id: i.id,
        name: i.name,
        categoryId: i.categoryId,
        subcategory: i.subcategory,
        path: i.path,
        schemaVersion: i.schemaVersion,
        stage: i.stage,
        source: i.source,
        status: i.status,
        operations: i.operations,
        legacyMeta: i.legacyMeta,
      }))],
    },
    items: [...synthetic.items, ...legacyItems],
  };
}

/**
 * JSON-first authoritative catalog loaders (Stage 02.5).
 * SQLite (library.db / lib/bgd-db.ts) is retained strictly as legacy read-only backup
 * and is NOT required to run Viewer, Playground, Embed, or tests.
 */
export function loadBgdCatalog(): LoadedCatalog {
  return loadSyntheticFromDisk();
}

export function loadFullBgdCatalog(): LoadedCatalog {
  return loadFullFromDisk();
}

export function loadCatalogItemById(id: string): LoadedCatalogItem | null {
  const catalog = loadFullFromDisk();
  const found = catalog.items.find((item) => item.id === id);
  if (found) return found;

  // Also check new Stage 02.5 package objects & assemblies via root/branch index
  const rootPath = path.join(CATALOG_ROOT, 'root.index.json');
  if (!fs.existsSync(rootPath)) return null;
  const root = JSON.parse(fs.readFileSync(rootPath, 'utf-8')) as {
    categories: Array<{ id: string }>;
  };
  for (const cat of root.categories) {
    const branchPath = path.join(CATALOG_ROOT, 'categories', `${cat.id}.index.json`);
    if (!fs.existsSync(branchPath)) continue;
    const branch = JSON.parse(fs.readFileSync(branchPath, 'utf-8')) as {
      items: CatalogItemEntry[];
    };
    const hit = branch.items.find((x) => x.id === id);
    if (hit) {
      const filePath = resolveSafeCatalogPath(hit.path);
      const rawJson = fs.readFileSync(filePath, 'utf-8');
      const document = JSON.parse(rawJson) as BgdDocument;
      return { ...hit, schemaVersion: document.schemaVersion, document, rawJson };
    }
  }
  return null;
}
