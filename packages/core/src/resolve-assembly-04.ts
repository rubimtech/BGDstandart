import { evaluateNumericScalar, ExpressionError, type ExprValue } from './expression';
import { normalizeNumber } from './hash';
import { BGD_LIMITS } from './limits';
import { normalizeLocalizedText } from './resolve-behavior-04';
import type {
  BgdAssetRefDef,
  BgdDiagnostic,
  BgdDocument,
  BgdPrecisionDef,
  BgdProvenanceDef,
  IrAssembly,
  IrAssemblyInstance,
  ScalarExpr,
  Vec3,
} from './types';

function evalNum(
  expr: ScalarExpr,
  env: Record<string, ExprValue>,
  path: string,
  diagnostics: BgdDiagnostic[]
): number | null {
  try {
    return normalizeNumber(evaluateNumericScalar(expr, env));
  } catch (err) {
    const e = err instanceof ExpressionError ? err : new ExpressionError('EXPR_ERROR', String(err));
    diagnostics.push({ code: e.code, severity: 'error', category: 'expression', path, message: e.message });
    return null;
  }
}

function evalVec3(
  raw: [ScalarExpr, ScalarExpr, ScalarExpr] | undefined,
  env: Record<string, ExprValue>,
  path: string,
  diagnostics: BgdDiagnostic[]
): Vec3 {
  if (!raw) return [0, 0, 0];
  const x = evalNum(raw[0], env, `${path}/0`, diagnostics) ?? 0;
  const y = evalNum(raw[1], env, `${path}/1`, diagnostics) ?? 0;
  const z = evalNum(raw[2], env, `${path}/2`, diagnostics) ?? 0;
  return [x, y, z];
}

export function isSafePackageAssetUri(uri: string): boolean {
  if (!uri || uri.length > 300) return false;
  if (uri.includes('\0') || uri.includes('\\')) return false;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(uri)) return false; // reject http:, https:, file:, javascript:, data:
  if (uri.startsWith('/') || uri.startsWith('//')) return false;
  const parts = uri.split('/');
  if (parts.some((p) => p === '' || p === '.' || p === '..')) return false;
  return true;
}

export function resolveAssemblyPrecisionAssets(
  doc: BgdDocument,
  paramEnv: Record<string, ExprValue>,
  validNodeIds: Set<string>,
  validJointIds: Set<string>,
  diagnostics: BgdDiagnostic[]
): {
  assembly: IrAssembly | null;
  precision: BgdPrecisionDef | null;
  assets: BgdAssetRefDef[];
  provenance: BgdProvenanceDef | null;
} {
  // 1. Assembly instances
  let assembly: IrAssembly | null = null;
  if (doc.assembly) {
    const rawInstances = doc.assembly.instances;
    if (rawInstances.length > BGD_LIMITS.maxAssemblyInstances) {
      diagnostics.push({
        code: 'LIMIT_EXCEEDED',
        severity: 'error',
        category: 'semantic',
        path: '/assembly/instances',
        message: `Too many assembly instances (${rawInstances.length} > ${BGD_LIMITS.maxAssemblyInstances})`,
      });
    }
    const seenInst = new Set<string>();
    const instances: IrAssemblyInstance[] = [];
    for (let i = 0; i < rawInstances.length; i += 1) {
      const inst = rawInstances[i];
      const iPath = `/assembly/instances/${i}`;
      if (seenInst.has(inst.id)) {
        diagnostics.push({
          code: 'DUPLICATE_INSTANCE_ID',
          severity: 'error',
          category: 'semantic',
          path: `${iPath}/id`,
          message: `Duplicate assembly instance ID '${inst.id}'`,
        });
        continue;
      }
      seenInst.add(inst.id);
      if (inst.definition.id === doc.object.id) {
        diagnostics.push({
          code: 'ASSEMBLY_SELF_REFERENCE',
          severity: 'error',
          category: 'semantic',
          path: `${iPath}/definition/id`,
          message: `Assembly '${doc.object.id}' cannot reference itself directly`,
        });
        continue;
      }
      if (inst.jointId && !validJointIds.has(inst.jointId)) {
        diagnostics.push({
          code: 'UNKNOWN_ASSEMBLY_JOINT',
          severity: 'warning',
          category: 'semantic',
          path: `${iPath}/jointId`,
          message: `Assembly instance '${inst.id}' references unknown joint '${inst.jointId}'`,
        });
      }
      const translationMm = evalVec3(inst.translationMm, paramEnv, `${iPath}/translationMm`, diagnostics);
      const rotationDeg = evalVec3(inst.rotationDeg, paramEnv, `${iPath}/rotationDeg`, diagnostics);
      instances.push({
        id: inst.id,
        ...(inst.label ? { label: normalizeLocalizedText(inst.label, inst.id) } : {}),
        definition: {
          id: inst.definition.id,
          revision: inst.definition.revision,
          ...(inst.definition.sha256 ? { sha256: inst.definition.sha256 } : {}),
        },
        role: inst.role ?? 'physical',
        translationMm,
        rotationDeg,
        ...(inst.typeId ? { typeId: inst.typeId } : {}),
        overrides: { ...(inst.overrides ?? {}) },
        ...(inst.jointId ? { jointId: inst.jointId } : {}),
        portBindings: (inst.portBindings ?? []).map((pb) => ({ ...pb })),
      });
    }

    // Validate portBinding target instances exist
    for (let i = 0; i < instances.length; i += 1) {
      const inst = instances[i];
      for (let j = 0; j < inst.portBindings.length; j += 1) {
        const pb = inst.portBindings[j];
        if (!seenInst.has(pb.targetInstanceId)) {
          diagnostics.push({
            code: 'UNKNOWN_ASSEMBLY_INSTANCE',
            severity: 'error',
            category: 'semantic',
            path: `/assembly/instances/${i}/portBindings/${j}/targetInstanceId`,
            message: `Port binding references unknown target instance '${pb.targetInstanceId}'`,
          });
        }
      }
    }

    // Compute BOM automatically if omitted
    let bom = doc.assembly.bom ? doc.assembly.bom.map((b) => ({ ...b })) : [];
    if (bom.length === 0) {
      const counts = new Map<string, number>();
      for (const inst of instances) {
        counts.set(inst.definition.id, (counts.get(inst.definition.id) ?? 0) + 1);
      }
      bom = Array.from(counts.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([definitionId, quantity]) => ({ definitionId, quantity }));
    }

    assembly = { instances, bom };
  }

  // 2. Precision / tolerances / threads
  let precision: BgdPrecisionDef | null = null;
  if (doc.precision) {
    const tolCount = (doc.precision.tolerances?.length ?? 0) + (doc.precision.threads?.length ?? 0);
    if (tolCount > BGD_LIMITS.maxPrecisionEntries) {
      diagnostics.push({
        code: 'LIMIT_EXCEEDED',
        severity: 'error',
        category: 'semantic',
        path: '/precision',
        message: `Too many precision entries (${tolCount} > ${BGD_LIMITS.maxPrecisionEntries})`,
      });
    }
    for (let i = 0; i < (doc.precision.threads ?? []).length; i += 1) {
      const th = doc.precision.threads![i];
      if (!validNodeIds.has(th.nodeId)) {
        diagnostics.push({
          code: 'UNKNOWN_THREAD_NODE',
          severity: 'warning',
          category: 'semantic',
          path: `/precision/threads/${i}/nodeId`,
          message: `Thread '${th.id}' references unknown geometry node '${th.nodeId}'`,
        });
      }
    }
    precision = JSON.parse(JSON.stringify(doc.precision)) as BgdPrecisionDef;
  }

  // 3. Controlled package assets (strict path-traversal validation)
  const assets: BgdAssetRefDef[] = [];
  const rawAssets = doc.assets ?? [];
  if (rawAssets.length > BGD_LIMITS.maxAssets) {
    diagnostics.push({
      code: 'LIMIT_EXCEEDED',
      severity: 'error',
      category: 'semantic',
      path: '/assets',
      message: `Too many assets (${rawAssets.length} > ${BGD_LIMITS.maxAssets})`,
    });
  }
  const seenAssets = new Set<string>();
  for (let i = 0; i < rawAssets.length; i += 1) {
    const a = rawAssets[i];
    const aPath = `/assets/${i}`;
    if (seenAssets.has(a.id)) {
      diagnostics.push({
        code: 'DUPLICATE_ASSET_ID',
        severity: 'error',
        category: 'semantic',
        path: `${aPath}/id`,
        message: `Duplicate asset ID '${a.id}'`,
      });
      continue;
    }
    seenAssets.add(a.id);
    if (!isSafePackageAssetUri(a.uri)) {
      diagnostics.push({
        code: 'UNSAFE_ASSET_URI',
        severity: 'error',
        category: 'semantic',
        path: `${aPath}/uri`,
        message: `Asset '${a.id}' URI '${a.uri}' must be a safe relative package path without traversal or scheme`,
      });
      continue;
    }
    assets.push({ ...a });
  }

  // 4. Provenance
  const provenance: BgdProvenanceDef | null = doc.provenance
    ? (JSON.parse(JSON.stringify(doc.provenance)) as BgdProvenanceDef)
    : null;

  return { assembly, precision, assets, provenance };
}
