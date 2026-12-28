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
  schemaVersion: '0.1.0' | '0.2.0' | '0.3.0' | '0.4.0' | '0.5.0';
  kind: 'part' | 'assembly' | 'device';
  parametricMode: ParametricMode;
  stage: '01' | '02' | '03' | '02.5' | '02.6';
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
  schemaVersion: '0.1.0' | '0.2.0' | '0.3.0' | '0.4.0' | '0.5.0';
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

export interface ValidatedPortConnection {
  sourceInstanceId: string;
  sourceConnectorId: string;
  targetInstanceId: string;
  targetConnectorId: string;
  domain: string;
  shape: string;
  sizeDeltaMm: number;
  directionDot: number;
  gapMm: number;
  valid: boolean;
  diagnostics: BgdDiagnostic[];
}

export interface RecursiveBomEntry {
  definitionId: string;
  revision: string;
  typeId?: string;
  overridesHash: string;
  quantity: number;
  instancePaths: string[];
}

export interface ResolvedAssemblyValidationResult {
  valid: boolean;
  connections: ValidatedPortConnection[];
  recursiveBom: RecursiveBomEntry[];
  revisionConflicts: Array<{ definitionId: string; revisions: string[] }>;
  diagnostics: BgdDiagnostic[];
}

function rotatePointDegXYZ(p: [number, number, number], rotDeg: [number, number, number]): [number, number, number] {
  const rx = (rotDeg[0] * Math.PI) / 180;
  const ry = (rotDeg[1] * Math.PI) / 180;
  const rz = (rotDeg[2] * Math.PI) / 180;
  let [x, y, z] = p;
  // X
  let y1 = y * Math.cos(rx) - z * Math.sin(rx);
  let z1 = y * Math.sin(rx) + z * Math.cos(rx);
  y = y1;
  z = z1;
  // Y
  let x1 = x * Math.cos(ry) + z * Math.sin(ry);
  z1 = -x * Math.sin(ry) + z * Math.cos(ry);
  x = x1;
  z = z1;
  // Z
  x1 = x * Math.cos(rz) - y * Math.sin(rz);
  y1 = x * Math.sin(rz) + y * Math.cos(rz);
  return [x1, y1, z1];
}

function transformVec3(
  p: [number, number, number],
  t: [number, number, number],
  r: [number, number, number]
): [number, number, number] {
  const rp = rotatePointDegXYZ(p, r);
  return [rp[0] + t[0], rp[1] + t[1], rp[2] + t[2]];
}

/**
 * Pure post-resolution validator for nested referenced assemblies:
 * - computes recursive configuration-aware BOM across all nesting levels
 * - detects revision conflicts (same definitionId pinned to multiple revisions)
 * - validates portBindings compatibility (domain, shape, size, opposing directions, global frame gap)
 */
export function validateResolvedAssembly(
  rootDoc: BgdDocument,
  resolvedDefinitions: Record<string, ResolvedAssemblyEntry>,
  compileFn: (
    doc: BgdDocument,
    opts?: { typeId?: string; overrides?: Record<string, number | boolean | string> }
  ) =>
    | {
        ok: true;
        ir: {
          connectors: Array<{
            id: string;
            domain: string;
            shape: 'round' | 'rect';
            diameter?: number;
            width?: number;
            height?: number;
            origin: [number, number, number];
            direction: [number, number, number];
          }>;
          assembly: {
            instances: Array<{
              id: string;
              definition: { id: string; revision: string };
              translationMm: [number, number, number];
              rotationDeg: [number, number, number];
              typeId?: string;
              overrides: Record<string, number | boolean | string>;
              portBindings: Array<{
                localConnectorId: string;
                targetInstanceId: string;
                targetConnectorId: string;
              }>;
            }>;
          } | null;
        };
      }
    | { ok: false; diagnostics: BgdDiagnostic[] }
): ResolvedAssemblyValidationResult {
  const diagnostics: BgdDiagnostic[] = [];
  const connections: ValidatedPortConnection[] = [];
  const bomMap = new Map<string, RecursiveBomEntry>();
  const revisionsByDef = new Map<string, Set<string>>();

  const recordDefRev = (defId: string, rev: string): void => {
    let set = revisionsByDef.get(defId);
    if (!set) {
      set = new Set();
      revisionsByDef.set(defId, set);
    }
    set.add(rev);
  };

  const walkLevel = (doc: BgdDocument, prefix: string, depth: number): void => {
    if (depth > BGD_LIMITS.maxAssemblyDepth) return;
    const compiled = compileFn(doc);
    if (!compiled.ok || !compiled.ir.assembly) return;

    const instances = compiled.ir.assembly.instances;
    const instIrMap = new Map<string, { connectors: Array<{ id: string; domain: string; shape: 'round' | 'rect'; diameter?: number; width?: number; height?: number; origin: [number, number, number]; direction: [number, number, number] }>; translationMm: [number, number, number]; rotationDeg: [number, number, number] }>();

    for (const inst of instances) {
      const fullPath = prefix ? `${prefix}/${inst.id}` : inst.id;
      recordDefRev(inst.definition.id, inst.definition.revision);

      const ovSorted = Object.keys(inst.overrides ?? {})
        .sort()
        .reduce<Record<string, number | boolean | string>>((acc, k) => {
          acc[k] = inst.overrides[k];
          return acc;
        }, {});
      const ovHash = sha256Hex(JSON.stringify(ovSorted)).slice(0, 12);
      const bomKey = `${inst.definition.id}@${inst.definition.revision}|type=${inst.typeId ?? ''}|ov=${ovHash}`;
      const existing = bomMap.get(bomKey);
      if (existing) {
        existing.quantity += 1;
        existing.instancePaths.push(fullPath);
      } else {
        bomMap.set(bomKey, {
          definitionId: inst.definition.id,
          revision: inst.definition.revision,
          ...(inst.typeId ? { typeId: inst.typeId } : {}),
          overridesHash: ovHash,
          quantity: 1,
          instancePaths: [fullPath],
        });
      }

      const entry = resolvedDefinitions[makeDefinitionKey(inst.definition.id, inst.definition.revision)];
      if (!entry) continue;
      const childRes = compileFn(entry.document, {
        typeId: inst.typeId,
        overrides: inst.overrides,
      });
      if (!childRes.ok) continue;
      instIrMap.set(inst.id, {
        connectors: childRes.ir.connectors,
        translationMm: inst.translationMm,
        rotationDeg: inst.rotationDeg,
      });
      if (childRes.ir.assembly?.instances?.length) {
        walkLevel(entry.document, fullPath, depth + 1);
      }
    }

    // Validate portBindings at this assembly level
    for (const inst of instances) {
      const srcInfo = instIrMap.get(inst.id);
      if (!srcInfo) continue;
      for (const pb of inst.portBindings ?? []) {
        const tgtInfo = instIrMap.get(pb.targetInstanceId);
        const srcConn = srcInfo.connectors.find((c) => c.id === pb.localConnectorId);
        const tgtConn = tgtInfo?.connectors.find((c) => c.id === pb.targetConnectorId);
        const pbDiags: BgdDiagnostic[] = [];

        if (!tgtInfo || !srcConn || !tgtConn) {
          pbDiags.push({
            code: 'PORT_BINDING_MISSING_CONNECTOR',
            severity: 'error',
            category: 'semantic',
            path: `/assembly/instances/${inst.id}/portBindings`,
            message: `Port binding '${inst.id}.${pb.localConnectorId} -> ${pb.targetInstanceId}.${pb.targetConnectorId}' references missing connector or instance.`,
          });
          diagnostics.push(...pbDiags);
          connections.push({
            sourceInstanceId: prefix ? `${prefix}/${inst.id}` : inst.id,
            sourceConnectorId: pb.localConnectorId,
            targetInstanceId: prefix ? `${prefix}/${pb.targetInstanceId}` : pb.targetInstanceId,
            targetConnectorId: pb.targetConnectorId,
            domain: srcConn?.domain ?? 'unknown',
            shape: srcConn?.shape ?? 'unknown',
            sizeDeltaMm: Infinity,
            directionDot: 0,
            gapMm: Infinity,
            valid: false,
            diagnostics: pbDiags,
          });
          continue;
        }

        if (srcConn.domain !== tgtConn.domain) {
          pbDiags.push({
            code: 'PORT_DOMAIN_MISMATCH',
            severity: 'error',
            category: 'semantic',
            path: `/assembly/instances/${inst.id}/portBindings`,
            message: `Port domain mismatch: '${srcConn.domain}' vs '${tgtConn.domain}' (${inst.id}.${pb.localConnectorId} -> ${pb.targetInstanceId}.${pb.targetConnectorId}).`,
          });
        }
        if (srcConn.shape !== tgtConn.shape) {
          pbDiags.push({
            code: 'PORT_SHAPE_MISMATCH',
            severity: 'error',
            category: 'semantic',
            path: `/assembly/instances/${inst.id}/portBindings`,
            message: `Port shape mismatch: '${srcConn.shape}' vs '${tgtConn.shape}'.`,
          });
        }

        let sizeDeltaMm = 0;
        if (srcConn.shape === 'round' && tgtConn.shape === 'round') {
          sizeDeltaMm = Math.abs((srcConn.diameter ?? 0) - (tgtConn.diameter ?? 0));
          if (sizeDeltaMm > 0.5) {
            pbDiags.push({
              code: 'PORT_SIZE_MISMATCH',
              severity: 'warning',
              category: 'semantic',
              path: `/assembly/instances/${inst.id}/portBindings`,
              message: `Round port diameter mismatch: ${srcConn.diameter} mm vs ${tgtConn.diameter} mm.`,
            });
          }
        } else if (srcConn.shape === 'rect' && tgtConn.shape === 'rect') {
          sizeDeltaMm = Math.max(
            Math.abs((srcConn.width ?? 0) - (tgtConn.width ?? 0)),
            Math.abs((srcConn.height ?? 0) - (tgtConn.height ?? 0))
          );
          if (sizeDeltaMm > 0.5) {
            pbDiags.push({
              code: 'PORT_SIZE_MISMATCH',
              severity: 'warning',
              category: 'semantic',
              path: `/assembly/instances/${inst.id}/portBindings`,
              message: `Rect port size mismatch: ${srcConn.width}x${srcConn.height} vs ${tgtConn.width}x${tgtConn.height} mm.`,
            });
          }
        }

        const p1 = transformVec3(srcConn.origin, srcInfo.translationMm, srcInfo.rotationDeg);
        const p2 = transformVec3(tgtConn.origin, tgtInfo.translationMm, tgtInfo.rotationDeg);
        const gapMm = Math.hypot(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]);

        const d1 = rotatePointDegXYZ(srcConn.direction, srcInfo.rotationDeg);
        const d2 = rotatePointDegXYZ(tgtConn.direction, tgtInfo.rotationDeg);
        const directionDot = d1[0] * d2[0] + d1[1] * d2[1] + d1[2] * d2[2];
        if (directionDot > -0.85) {
          pbDiags.push({
            code: 'PORT_DIRECTION_MISMATCH',
            severity: 'warning',
            category: 'semantic',
            path: `/assembly/instances/${inst.id}/portBindings`,
            message: `Bound port directions are not opposing (dot=${directionDot.toFixed(3)}, expected <= -0.85).`,
          });
        }

        diagnostics.push(...pbDiags);
        connections.push({
          sourceInstanceId: prefix ? `${prefix}/${inst.id}` : inst.id,
          sourceConnectorId: pb.localConnectorId,
          targetInstanceId: prefix ? `${prefix}/${pb.targetInstanceId}` : pb.targetInstanceId,
          targetConnectorId: pb.targetConnectorId,
          domain: srcConn.domain,
          shape: srcConn.shape,
          sizeDeltaMm: Math.round(sizeDeltaMm * 1000) / 1000,
          directionDot: Math.round(directionDot * 1000) / 1000,
          gapMm: Math.round(gapMm * 1000) / 1000,
          valid: !pbDiags.some((d) => d.severity === 'error'),
          diagnostics: pbDiags,
        });
      }
    }
  };

  walkLevel(rootDoc, '', 0);

  const revisionConflicts: Array<{ definitionId: string; revisions: string[] }> = [];
  for (const [defId, revs] of revisionsByDef.entries()) {
    if (revs.size > 1) {
      const revList = Array.from(revs).sort();
      revisionConflicts.push({ definitionId: defId, revisions: revList });
      diagnostics.push({
        code: 'REVISION_CONFLICT',
        severity: 'error',
        category: 'semantic',
        path: '/assembly',
        message: `Revision conflict for '${defId}': multiple revisions pinned [${revList.join(', ')}] in same assembly graph.`,
      });
    }
  }

  return {
    valid: !diagnostics.some((d) => d.severity === 'error'),
    connections,
    recursiveBom: Array.from(bomMap.values()).sort((a, b) =>
      `${a.definitionId}@${a.revision}:${a.typeId ?? ''}:${a.overridesHash}`.localeCompare(
        `${b.definitionId}@${b.revision}:${b.typeId ?? ''}:${b.overridesHash}`
      )
    ),
    revisionConflicts,
    diagnostics,
  };
}
