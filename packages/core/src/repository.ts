import { BGD_LIMITS } from './limits';
import { sha256Hex } from './hash';
import type { BgdDiagnostic, BgdDocument, ParametricMode } from './types';

export interface CatalogCategoryMeta {
  id: string;
  name: string;
  order: number;
  objectCount: number;
  subcategories: string[];
}

export interface CatalogObjectSummary {
  id: string;
  name: string;
  categoryId: string;
  subcategory: string;
  path: string;
  schemaVersion: '0.1.0' | '0.2.0' | '0.3.0' | '0.4.0';
  kind: 'part' | 'assembly' | 'device';
  parametricMode: ParametricMode;
  stage: '01' | '02' | '03' | '02.5';
  source: 'synthetic' | 'rubim-legacy' | 'mechanical-fixture';
  status: 'supported' | 'planned';
  revision: string;
  contentHash: string;
  hasTypes: boolean;
  hasAnimation: boolean;
  hasBehavior: boolean;
  hasDisplays: boolean;
  hasFlows: boolean;
  hasConfigurationUI: boolean;
  hasAssembly: boolean;
  operations: string[];
  legacySourceCode?: string;
  parityStatus?: string;
  thumbnailUri?: string;
}

export interface CatalogRootIndex {
  indexVersion: '1.0.0';
  totalObjects: number;
  categories: CatalogCategoryMeta[];
}

export interface CatalogCategoryIndex {
  indexVersion: '1.0.0';
  categoryId: string;
  categoryName: string;
  total: number;
  offset: number;
  limit: number;
  items: CatalogObjectSummary[];
}

export interface CatalogSearchEntry {
  id: string;
  name: string;
  categoryId: string;
  subcategory: string;
  kind: 'part' | 'assembly' | 'device';
  source: 'synthetic' | 'rubim-legacy' | 'mechanical-fixture';
  schemaVersion: '0.1.0' | '0.2.0' | '0.3.0' | '0.4.0';
  legacySourceCode?: string;
  tokens: string;
}

export interface ObjectManifest {
  manifestVersion: '1.0.0';
  id: string;
  name: string;
  kind: 'part' | 'assembly' | 'device';
  revision: string;
  contentHash: string;
  schemaVersion: string;
  documentPath: string;
  dependencies: Array<{ id: string; revision: string; sha256?: string }>;
  assets: Array<{ id: string; uri: string; sha256: string; mime: string; sizeBytes: number }>;
}

/** Storage-agnostic metadata repository contract (Git JSON now, PostgreSQL later). */
export interface CatalogRepository {
  listCategories(): Promise<CatalogRootIndex>;
  listChildren(
    categoryId: string,
    options?: { offset?: number; limit?: number }
  ): Promise<CatalogCategoryIndex>;
  searchMetadata(query: string, options?: { limit?: number }): Promise<CatalogObjectSummary[]>;
}

/** Storage-agnostic document repository contract. */
export interface DocumentRepository {
  getDocument(id: string, revision?: string): Promise<{ document: BgdDocument; contentHash: string; revision: string } | null>;
  getManifest?(id: string, revision?: string): Promise<ObjectManifest | null>;
}

/** Storage-agnostic package asset resolver contract. */
export interface AssetResolver {
  getAsset(objectId: string, assetId: string): Promise<{ bytes: Uint8Array; mime: string; sha256: string } | null>;
}

export interface ResolvedAssemblyEntry {
  definitionId: string;
  revision: string;
  document: BgdDocument;
  contentHash: string;
  depth: number;
}

export interface AssemblyResolutionIssue {
  code:
    | 'MISSING_DEPENDENCY'
    | 'DEPENDENCY_CYCLE'
    | 'DEPTH_LIMIT_EXCEEDED'
    | 'INSTANCE_LIMIT_EXCEEDED'
    | 'HASH_MISMATCH';
  dependencyPath: string[];
  message: string;
}

export interface AssemblyResolutionResult {
  status: 'complete' | 'incomplete';
  rootId: string;
  definitions: Record<string, ResolvedAssemblyEntry>; // keyed by `${id}@${revision}`
  issues: AssemblyResolutionIssue[];
  diagnostics: BgdDiagnostic[];
  fetchCount: number;
  deduplicatedRefs: number;
}

export function makeDefinitionKey(id: string, revision: string): string {
  return `${id}@${revision}`;
}

/**
 * Pure async DAG assembly dependency resolver:
 * - deduplicates repeated references (id@revision fetched once)
 * - bounded concurrency
 * - detects cycles and enforces depth/instance limits
 * - verifies SHA-256 when pinned
 * - marks assembly `incomplete` with exact dependencyPath on missing dependencies
 */
export async function resolveAssemblyGraph(
  rootDoc: BgdDocument,
  docRepo: DocumentRepository,
  options?: { maxDepth?: number; maxInstances?: number; maxConcurrency?: number }
): Promise<AssemblyResolutionResult> {
  const maxDepth = options?.maxDepth ?? BGD_LIMITS.maxAssemblyDepth;
  const maxInstances = options?.maxInstances ?? BGD_LIMITS.maxAssemblyInstances;
  const maxConcurrency = Math.max(1, options?.maxConcurrency ?? 4);

  const definitions: Record<string, ResolvedAssemblyEntry> = {};
  const issues: AssemblyResolutionIssue[] = [];
  const inFlight = new Map<string, Promise<ResolvedAssemblyEntry | null>>();
  let fetchCount = 0;
  let deduplicatedRefs = 0;
  let totalInstancesSeen = 0;

  async function fetchDefinition(
    id: string,
    revision: string,
    expectedSha: string | undefined,
    depPath: string[]
  ): Promise<ResolvedAssemblyEntry | null> {
    const key = makeDefinitionKey(id, revision);
    if (definitions[key]) {
      deduplicatedRefs += 1;
      return definitions[key];
    }
    const existingPromise = inFlight.get(key);
    if (existingPromise) {
      deduplicatedRefs += 1;
      return existingPromise;
    }

    const promise = (async (): Promise<ResolvedAssemblyEntry | null> => {
      fetchCount += 1;
      const loaded = await docRepo.getDocument(id, revision);
      if (!loaded) {
        issues.push({
          code: 'MISSING_DEPENDENCY',
          dependencyPath: depPath,
          message: `Missing assembly dependency '${id}@${revision}' at ${depPath.join(' -> ')}`,
        });
        return null;
      }
      const computedHash = loaded.contentHash || sha256Hex(JSON.stringify(loaded.document));
      if (expectedSha && expectedSha !== computedHash) {
        issues.push({
          code: 'HASH_MISMATCH',
          dependencyPath: depPath,
          message: `SHA-256 mismatch for '${id}@${revision}': expected ${expectedSha.slice(0, 12)}, got ${computedHash.slice(0, 12)}`,
        });
        return null;
      }
      const entry: ResolvedAssemblyEntry = {
        definitionId: id,
        revision: loaded.revision,
        document: loaded.document,
        contentHash: computedHash,
        depth: depPath.length - 1,
      };
      definitions[key] = entry;
      return entry;
    })();

    inFlight.set(key, promise);
    try {
      return await promise;
    } finally {
      inFlight.delete(key);
    }
  }

  async function walk(doc: BgdDocument, activeStack: string[], depth: number): Promise<void> {
    const instances = doc.assembly?.instances ?? [];
    if (instances.length === 0) return;

    totalInstancesSeen += instances.length;
    if (totalInstancesSeen > maxInstances) {
      issues.push({
        code: 'INSTANCE_LIMIT_EXCEEDED',
        dependencyPath: activeStack,
        message: `Assembly instance count exceeds limit (${maxInstances})`,
      });
      return;
    }

    if (depth >= maxDepth) {
      issues.push({
        code: 'DEPTH_LIMIT_EXCEEDED',
        dependencyPath: activeStack,
        message: `Assembly nesting depth exceeds limit (${maxDepth})`,
      });
      return;
    }

    // Bounded concurrency batches
    for (let i = 0; i < instances.length; i += maxConcurrency) {
      const batch = instances.slice(i, i + maxConcurrency);
      await Promise.all(
        batch.map(async (inst) => {
          const ref = inst.definition;
          const nextPath = [...activeStack, `${inst.id}:${ref.id}@${ref.revision}`];
          if (activeStack.some((seg) => seg.endsWith(`:${ref.id}@${ref.revision}`) || seg === ref.id)) {
            issues.push({
              code: 'DEPENDENCY_CYCLE',
              dependencyPath: nextPath,
              message: `Dependency cycle detected: ${nextPath.join(' -> ')}`,
            });
            return;
          }
          const loaded = await fetchDefinition(ref.id, ref.revision, ref.sha256, nextPath);
          if (loaded) {
            await walk(loaded.document, nextPath, depth + 1);
          }
        })
      );
    }
  }

  await walk(rootDoc, [rootDoc.object.id], 0);

  const diagnostics: BgdDiagnostic[] = issues.map((iss) => ({
    code: iss.code,
    severity: 'error',
    category: 'semantic',
    path: `/assembly`,
    message: iss.message,
  }));

  return {
    status: issues.length === 0 ? 'complete' : 'incomplete',
    rootId: rootDoc.object.id,
    definitions,
    issues,
    diagnostics,
    fetchCount,
    deduplicatedRefs,
  };
}
