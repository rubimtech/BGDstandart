'use client';

import type {
  BgdDocument,
  CatalogCategoryIndex,
  CatalogObjectSummary,
  CatalogRepository,
  CatalogRootIndex,
  DocumentRepository,
} from '@bgd/core';

interface CachedDoc {
  document: BgdDocument;
  contentHash: string;
  revision: string;
}

/**
 * Client-side lazy HTTP repository with bounded LRU document cache
 * and AbortController cancellation support so rapid switching never leaves stale scenes.
 */
export class HttpCatalogRepository implements CatalogRepository, DocumentRepository {
  private rootCache: CatalogRootIndex | null = null;
  private branchCache = new Map<string, CatalogCategoryIndex>();
  private docCache = new Map<string, CachedDoc>();
  private readonly maxDocCacheEntries: number;

  constructor(options?: { maxDocCacheEntries?: number }) {
    this.maxDocCacheEntries = options?.maxDocCacheEntries ?? 24;
  }

  public seedRoot(root: CatalogRootIndex): void {
    this.rootCache = root;
  }

  public async listCategories(signal?: AbortSignal): Promise<CatalogRootIndex> {
    if (this.rootCache) return this.rootCache;
    const res = await fetch('/api/catalog/root', { signal });
    if (!res.ok) throw new Error(`Failed to fetch catalog root index (HTTP ${res.status})`);
    const data = (await res.json()) as CatalogRootIndex;
    this.rootCache = data;
    return data;
  }

  public async listChildren(
    categoryId: string,
    options?: { offset?: number; limit?: number; signal?: AbortSignal }
  ): Promise<CatalogCategoryIndex> {
    const cacheKey = `${categoryId}:${options?.offset ?? 0}:${options?.limit ?? 'all'}`;
    const cached = this.branchCache.get(cacheKey);
    if (cached) return cached;
    const qs = new URLSearchParams();
    if (options?.offset !== undefined) qs.set('offset', String(options.offset));
    if (options?.limit !== undefined) qs.set('limit', String(options.limit));
    const url = `/api/catalog/categories/${encodeURIComponent(categoryId)}${qs.toString() ? `?${qs.toString()}` : ''}`;
    const res = await fetch(url, { signal: options?.signal });
    if (!res.ok) throw new Error(`Failed to fetch category '${categoryId}' (HTTP ${res.status})`);
    const data = (await res.json()) as CatalogCategoryIndex;
    this.branchCache.set(cacheKey, data);
    return data;
  }

  public async searchMetadata(
    query: string,
    options?: { limit?: number; signal?: AbortSignal }
  ): Promise<CatalogObjectSummary[]> {
    const q = query.trim();
    if (!q) return [];
    const qs = new URLSearchParams({ q });
    if (options?.limit !== undefined) qs.set('limit', String(options.limit));
    const res = await fetch(`/api/catalog/search?${qs.toString()}`, { signal: options?.signal });
    if (!res.ok) throw new Error(`Catalog search failed (HTTP ${res.status})`);
    const data = (await res.json()) as { items: CatalogObjectSummary[] };
    return data.items ?? [];
  }

  public async getDocument(
    id: string,
    revision?: string,
    signal?: AbortSignal
  ): Promise<CachedDoc | null> {
    const key = revision ? `${id}@${revision}` : id;
    const hit = this.docCache.get(key);
    if (hit) {
      // Refresh LRU position
      this.docCache.delete(key);
      this.docCache.set(key, hit);
      return hit;
    }

    const qs = revision ? `?revision=${encodeURIComponent(revision)}` : '';
    const res = await fetch(`/api/catalog/objects/${encodeURIComponent(id)}${qs}`, { signal });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Failed to fetch object '${id}' (HTTP ${res.status})`);
    const data = (await res.json()) as CachedDoc & { summary?: CatalogObjectSummary };
    const entry: CachedDoc = {
      document: data.document,
      contentHash: data.contentHash,
      revision: data.revision,
    };

    // Evict oldest when bounded cache is full
    if (this.docCache.size >= this.maxDocCacheEntries) {
      const oldestKey = this.docCache.keys().next().value;
      if (oldestKey) this.docCache.delete(oldestKey);
    }
    this.docCache.set(key, entry);
    return entry;
  }

  public getCachedCount(): number {
    return this.docCache.size;
  }

  public clearCache(): void {
    this.docCache.clear();
    this.branchCache.clear();
  }
}
