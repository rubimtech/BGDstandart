import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  BgdDocument,
  CatalogCategoryIndex,
  CatalogCategoryMeta,
  CatalogObjectSummary,
  CatalogRepository,
  CatalogRootIndex,
  CatalogSearchEntry,
  DocumentRepository,
  ObjectManifest,
} from '@bgd/core';

const CATALOG_ROOT = path.resolve(process.cwd(), 'catalog');
const ROOT_INDEX_PATH = path.join(CATALOG_ROOT, 'root.index.json');
const SEARCH_INDEX_PATH = path.join(CATALOG_ROOT, 'search.index.json');
const CATEGORIES_DIR = path.join(CATALOG_ROOT, 'categories');

const SAFE_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,120}$/;

function resolveSafeCatalogPath(relativePath: string): string {
  if (!relativePath || relativePath.includes('\0') || path.isAbsolute(relativePath)) {
    throw new Error(`Unsafe catalog path rejected: ${relativePath}`);
  }
  const resolved = path.resolve(CATALOG_ROOT, relativePath);
  const rel = path.relative(CATALOG_ROOT, resolved);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`Path traversal rejected: ${relativePath}`);
  }
  return resolved;
}

function sha256(str: string): string {
  return crypto.createHash('sha256').update(str, 'utf8').digest('hex');
}

function readJsonFile<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

/**
 * Git JSON-first server repository.
 * ZERO SQLite dependency — Viewer, Playground, Embed, and API routes work purely from versioned JSON files.
 */
export class FileCatalogRepository implements CatalogRepository, DocumentRepository {
  private summaryMapCache: Map<string, CatalogObjectSummary> | null = null;

  private getAllSummariesMap(): Map<string, CatalogObjectSummary> {
    if (this.summaryMapCache) return this.summaryMapCache;
    const map = new Map<string, CatalogObjectSummary>();
    const root = this.readRootIndexSync();
    for (const cat of root.categories) {
      const catIndex = this.readCategoryIndexSync(cat.id);
      if (!catIndex) continue;
      for (const item of catIndex.items) {
        map.set(item.id, item);
      }
    }
    this.summaryMapCache = map;
    return map;
  }

  public invalidateCache(): void {
    this.summaryMapCache = null;
  }

  public readRootIndexSync(): CatalogRootIndex {
    if (!fs.existsSync(ROOT_INDEX_PATH)) {
      return { indexVersion: '1.0.0', totalObjects: 0, categories: [] };
    }
    return readJsonFile<CatalogRootIndex>(ROOT_INDEX_PATH);
  }

  public readCategoryIndexSync(categoryId: string): CatalogCategoryIndex | null {
    if (!SAFE_ID_RE.test(categoryId)) return null;
    const catPath = resolveSafeCatalogPath(`categories/${categoryId}.index.json`);
    if (!fs.existsSync(catPath)) return null;
    return readJsonFile<CatalogCategoryIndex>(catPath);
  }

  public async listCategories(): Promise<CatalogRootIndex> {
    return this.readRootIndexSync();
  }

  public async listChildren(
    categoryId: string,
    options?: { offset?: number; limit?: number }
  ): Promise<CatalogCategoryIndex> {
    const full = this.readCategoryIndexSync(categoryId);
    if (!full) {
      return {
        indexVersion: '1.0.0',
        categoryId,
        categoryName: categoryId,
        total: 0,
        offset: 0,
        limit: 0,
        items: [],
      };
    }
    const offset = Math.max(0, options?.offset ?? 0);
    const limit = Math.max(1, Math.min(500, options?.limit ?? full.items.length));
    const sliced = full.items.slice(offset, offset + limit);
    return {
      ...full,
      offset,
      limit,
      total: full.items.length,
      items: sliced,
    };
  }

  public async searchMetadata(
    query: string,
    options?: { limit?: number }
  ): Promise<CatalogObjectSummary[]> {
    const q = query.trim().toLowerCase();
    const limit = Math.max(1, Math.min(100, options?.limit ?? 30));
    if (!q || !fs.existsSync(SEARCH_INDEX_PATH)) return [];

    const entries = readJsonFile<CatalogSearchEntry[]>(SEARCH_INDEX_PATH);
    const matchedIds: string[] = [];
    for (const e of entries) {
      if (e.tokens.includes(q) || e.id.toLowerCase().includes(q) || e.name.toLowerCase().includes(q)) {
        matchedIds.push(e.id);
        if (matchedIds.length >= limit) break;
      }
    }
    const map = this.getAllSummariesMap();
    return matchedIds
      .map((id) => map.get(id))
      .filter((x): x is CatalogObjectSummary => Boolean(x));
  }

  public getSummaryByIdSync(id: string): CatalogObjectSummary | null {
    if (!SAFE_ID_RE.test(id)) return null;
    return this.getAllSummariesMap().get(id) ?? null;
  }

  public async getDocument(
    id: string,
    revision?: string
  ): Promise<{ document: BgdDocument; contentHash: string; revision: string } | null> {
    if (!SAFE_ID_RE.test(id)) return null;
    const summary = this.getSummaryByIdSync(id);
    if (!summary) return null;
    if (revision && summary.revision && revision !== summary.revision) {
      // Allow pinned revision match only; never silently substitute wrong revision
      return null;
    }
    const filePath = resolveSafeCatalogPath(summary.path);
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    const document = JSON.parse(raw) as BgdDocument;
    return {
      document,
      contentHash: sha256(raw),
      revision: summary.revision,
    };
  }

  public async getManifest(id: string, revision?: string): Promise<ObjectManifest | null> {
    const summary = this.getSummaryByIdSync(id);
    if (!summary) return null;
    if (revision && summary.revision && revision !== summary.revision) return null;
    const dir = path.dirname(resolveSafeCatalogPath(summary.path));
    const manifestPath = path.join(dir, 'manifest.json');
    if (fs.existsSync(manifestPath)) {
      return readJsonFile<ObjectManifest>(manifestPath);
    }
    return {
      manifestVersion: '1.0.0',
      id: summary.id,
      name: summary.name,
      kind: summary.kind,
      revision: summary.revision,
      contentHash: summary.contentHash,
      schemaVersion: summary.schemaVersion,
      documentPath: summary.path,
      dependencies: [],
      assets: [],
    };
  }

  public resolveAssetPathSync(objectId: string, assetId: string): { absPath: string; mime: string; sha256: string } | null {
    if (!SAFE_ID_RE.test(objectId) || !SAFE_ID_RE.test(assetId)) return null;
    const summary = this.getSummaryByIdSync(objectId);
    if (!summary) return null;
    const docPath = resolveSafeCatalogPath(summary.path);
    const doc = readJsonFile<BgdDocument>(docPath);
    const asset = (doc.assets ?? []).find((a) => a.id === assetId);
    if (!asset) return null;
    const baseDir = path.dirname(docPath);
    const target = path.resolve(baseDir, asset.uri);
    const rel = path.relative(baseDir, target);
    if (rel.startsWith('..') || path.isAbsolute(rel) || !fs.existsSync(target)) return null;
    return { absPath: target, mime: asset.mime, sha256: asset.sha256 };
  }
}

export const defaultFileCatalogRepo = new FileCatalogRepository();

export function readRootCategoryMetaSync(): CatalogRootIndex {
  return defaultFileCatalogRepo.readRootIndexSync();
}

export function listCategoryIdsSync(): CatalogCategoryMeta[] {
  return defaultFileCatalogRepo.readRootIndexSync().categories;
}

export { CATEGORIES_DIR, ROOT_INDEX_PATH, SEARCH_INDEX_PATH };
