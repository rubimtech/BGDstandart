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
const MAX_ASSET_BYTES = 10 * 1024 * 1024; // 10 MiB hard cap
const EXTERNAL_URI_RE = /^(?:[a-zA-Z][a-zA-Z0-9+.-]*:|\/\/)/;
const ENCODED_TRAVERSAL_RE = /%2e|%2f|%5c|%00/i;
const ALLOWED_ASSET_MIME_RE = /^(?:model\/gltf\+json|model\/gltf-binary|application\/step|application\/sla|application\/octet-stream|image\/png|image\/jpeg|image\/webp|application\/json)$/;
const FORBIDDEN_ASSET_MIME_RE = /^(?:text\/html|text\/javascript|application\/javascript|image\/svg\+xml|application\/xhtml\+xml)$/i;

export type AssetResolutionErrorCode =
  | 'INVALID_ASSET_ID'
  | 'ASSET_TRAVERSAL_REJECTED'
  | 'ASSET_EXTERNAL_URI_REJECTED'
  | 'ASSET_SYMLINK_ESCAPE'
  | 'ASSET_NOT_FOUND'
  | 'ASSET_TOO_LARGE'
  | 'ASSET_MIME_REJECTED'
  | 'ASSET_HASH_MISMATCH';

export type AssetResolutionResult =
  | { ok: true; absPath: string; mime: string; sha256: string; sizeBytes: number }
  | { ok: false; code: AssetResolutionErrorCode; message: string; status: 400 | 403 | 404 | 422 };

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

  public resolveAssetSafe(
    objectId: string,
    assetId: string,
    opts?: {
      realpathSync?: (p: string) => string;
      maxBytes?: number;
      skipDiskCheckForTest?: boolean;
      overrideAsset?: { uri: string; mime: string; sha256: string };
      overrideBaseDir?: string;
    }
  ): AssetResolutionResult {
    if (
      ENCODED_TRAVERSAL_RE.test(objectId) ||
      ENCODED_TRAVERSAL_RE.test(assetId)
    ) {
      return { ok: false, code: 'ASSET_TRAVERSAL_REJECTED', message: 'Percent-encoded traversal rejected', status: 400 };
    }
    if (!SAFE_ID_RE.test(objectId) || !SAFE_ID_RE.test(assetId)) {
      return { ok: false, code: 'INVALID_ASSET_ID', message: 'Invalid object or asset identifier', status: 400 };
    }

    let baseDir: string;
    let asset: { uri: string; mime: string; sha256: string } | undefined;
    if (opts?.overrideAsset && opts.overrideBaseDir) {
      baseDir = path.resolve(opts.overrideBaseDir);
      asset = opts.overrideAsset;
    } else {
      const summary = this.getSummaryByIdSync(objectId);
      if (!summary) {
        return { ok: false, code: 'ASSET_NOT_FOUND', message: 'Object not found', status: 404 };
      }
      const docPath = resolveSafeCatalogPath(summary.path);
      const doc = readJsonFile<BgdDocument>(docPath);
      asset = (doc.assets ?? []).find((a) => a.id === assetId);
      baseDir = path.dirname(docPath);
    }

    if (!asset) {
      return { ok: false, code: 'ASSET_NOT_FOUND', message: 'Asset declaration not found', status: 404 };
    }
    if (!asset.uri || asset.uri.includes('\0') || ENCODED_TRAVERSAL_RE.test(asset.uri)) {
      return { ok: false, code: 'ASSET_TRAVERSAL_REJECTED', message: 'Unsafe asset URI rejected', status: 403 };
    }
    if (EXTERNAL_URI_RE.test(asset.uri)) {
      return { ok: false, code: 'ASSET_EXTERNAL_URI_REJECTED', message: 'External asset URI rejected', status: 403 };
    }
    if (path.isAbsolute(asset.uri)) {
      return { ok: false, code: 'ASSET_TRAVERSAL_REJECTED', message: 'Absolute asset URI rejected', status: 403 };
    }
    const cleanMime = (asset.mime ?? '').split(';')[0].trim().toLowerCase();
    if (FORBIDDEN_ASSET_MIME_RE.test(cleanMime) || !ALLOWED_ASSET_MIME_RE.test(cleanMime)) {
      return { ok: false, code: 'ASSET_MIME_REJECTED', message: `Rejected asset MIME type: ${cleanMime}`, status: 422 };
    }

    const target = path.resolve(baseDir, asset.uri);
    const rel = path.relative(baseDir, target);
    if (rel.startsWith('..') || path.isAbsolute(rel)) {
      return { ok: false, code: 'ASSET_TRAVERSAL_REJECTED', message: 'Asset escapes package directory', status: 403 };
    }

    if (!fs.existsSync(target)) {
      return { ok: false, code: 'ASSET_NOT_FOUND', message: 'Asset file missing on disk', status: 404 };
    }

    // Symlink escape defense using realpath (supports injectable realpathSync for deterministic tests)
    const rp = opts?.realpathSync ?? fs.realpathSync;
    const realBase = rp(baseDir);
    const realTarget = rp(target);
    const realRel = path.relative(realBase, realTarget);
    if (realRel.startsWith('..') || path.isAbsolute(realRel)) {
      return { ok: false, code: 'ASSET_SYMLINK_ESCAPE', message: 'Asset symlink escapes package directory', status: 403 };
    }

    const stat = fs.statSync(realTarget);
    const limit = opts?.maxBytes ?? MAX_ASSET_BYTES;
    if (stat.size > limit) {
      return { ok: false, code: 'ASSET_TOO_LARGE', message: `Asset exceeds ${limit} bytes`, status: 422 };
    }

    const bytes = fs.readFileSync(realTarget);
    const actualSha = crypto.createHash('sha256').update(bytes).digest('hex');
    if (asset.sha256 && actualSha.toLowerCase() !== asset.sha256.toLowerCase()) {
      return { ok: false, code: 'ASSET_HASH_MISMATCH', message: 'Asset SHA-256 checksum mismatch', status: 422 };
    }

    return { ok: true, absPath: realTarget, mime: cleanMime, sha256: actualSha, sizeBytes: stat.size };
  }

  public resolveAssetPathSync(objectId: string, assetId: string): { absPath: string; mime: string; sha256: string } | null {
    const res = this.resolveAssetSafe(objectId, assetId);
    if (!res.ok) return null;
    return { absPath: res.absPath, mime: res.mime, sha256: res.sha256 };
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
