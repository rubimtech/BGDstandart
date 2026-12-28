import { evaluateBooleanExpression, evaluateNumericScalar, ExpressionError, type ExprValue } from './expression';
import { canonicalJsonStringify, normalizeNumber, sha256Hex } from './hash';
import { BGD_LIMITS } from './limits';
import { normalizeLocalizedText } from './resolve-behavior-04';
import type {
  BgdAssemblyBomItemDef,
  BgdAssetRefDef,
  BgdDiagnostic,
  BgdDocument,
  BgdPrecisionDef,
  BgdProvenanceDef,
  IrAnchor,
  IrAssembly,
  IrAssemblyInstance,
  IrAssemblyMate,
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
  // Reject percent-encoded traversal sequences
  let decoded = uri;
  try {
    decoded = decodeURIComponent(uri);
  } catch {
    return false;
  }
  if (decoded.includes('\0') || decoded.includes('\\')) return false;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(decoded) || decoded.startsWith('/')) return false;
  const parts = decoded.split('/');
  if (parts.some((p) => p === '' || p === '.' || p === '..')) return false;
  return true;
}

export function computeConfigAwareBom(instances: IrAssemblyInstance[]): BgdAssemblyBomItemDef[] {
  const groups = new Map<string, BgdAssemblyBomItemDef>();
  for (const inst of instances) {
    const ovHash = sha256Hex(canonicalJsonStringify(inst.overrides ?? {})).slice(0, 12);
    const key = `${inst.definition.id}@${inst.definition.revision}|type=${inst.typeId ?? ''}|ov=${ovHash}`;
    const existing = groups.get(key);
    if (existing) {
      existing.quantity += 1;
      existing.instanceIds = [...(existing.instanceIds ?? []), inst.id];
    } else {
      groups.set(key, {
        definitionId: inst.definition.id,
        revision: inst.definition.revision,
        ...(inst.typeId ? { typeId: inst.typeId } : {}),
        overridesHash: ovHash,
        quantity: 1,
        instanceIds: [inst.id],
      });
    }
  }
  return Array.from(groups.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, item]) => item);
}

export function resolveAssemblyPrecisionAssets(
  doc: BgdDocument,
  paramEnv: Record<string, ExprValue>,
  validNodeIds: Set<string>,
  validJointIds: Set<string>,
  anchors: Record<string, IrAnchor>,
  diagnostics: BgdDiagnostic[]
): {
  assembly: IrAssembly | null;
  precision: BgdPrecisionDef | null;
  assets: BgdAssetRefDef[];
  provenance: BgdProvenanceDef | null;
} {
  // 1. Assembly instances + mates + configuration-aware BOM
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
      if (inst.when) {
        try {
          if (!evaluateBooleanExpression(inst.when, paramEnv)) continue;
        } catch (err) {
          const e = err instanceof ExpressionError ? err : new ExpressionError('EXPR_ERROR', String(err));
          diagnostics.push({ code: e.code, severity: 'error', category: 'expression', path: `${iPath}/when`, message: e.message });
          continue;
        }
      }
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

      // Evaluate override values when numeric expressions are referenced via paramEnv? Keep literal overrides clean.
      const overrides: Record<string, number | boolean | string> = { ...(inst.overrides ?? {}) };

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
        overrides,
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

    // Validate declarative mates
    const mates: IrAssemblyMate[] = [];
    const rawMates = doc.assembly.mates ?? [];
    if (rawMates.length > BGD_LIMITS.maxMates) {
      diagnostics.push({
        code: 'LIMIT_EXCEEDED',
        severity: 'error',
        category: 'semantic',
        path: '/assembly/mates',
        message: `Too many assembly mates (${rawMates.length} > ${BGD_LIMITS.maxMates})`,
      });
    }
    const seenMateIds = new Set<string>();
    const childParentMap = new Map<string, string>();
    for (let i = 0; i < rawMates.length; i += 1) {
      const m = rawMates[i];
      const mPath = `/assembly/mates/${i}`;
      if (seenMateIds.has(m.id)) {
        diagnostics.push({
          code: 'DUPLICATE_MATE_ID',
          severity: 'error',
          category: 'semantic',
          path: `${mPath}/id`,
          message: `Duplicate assembly mate ID '${m.id}'`,
        });
        continue;
      }
      seenMateIds.add(m.id);

      const parentOk = m.parentInstanceId === 'root' || seenInst.has(m.parentInstanceId);
      const childOk = seenInst.has(m.childInstanceId);
      if (!parentOk) {
        diagnostics.push({
          code: 'UNKNOWN_ASSEMBLY_INSTANCE',
          severity: 'error',
          category: 'semantic',
          path: `${mPath}/parentInstanceId`,
          message: `Mate '${m.id}' references unknown parent instance '${m.parentInstanceId}'`,
        });
        continue;
      }
      if (!childOk) {
        diagnostics.push({
          code: 'UNKNOWN_ASSEMBLY_INSTANCE',
          severity: 'error',
          category: 'semantic',
          path: `${mPath}/childInstanceId`,
          message: `Mate '${m.id}' references unknown child instance '${m.childInstanceId}'`,
        });
        continue;
      }
      if (m.parentInstanceId === 'root' && Object.keys(anchors).length > 0 && !anchors[m.parentAnchor]) {
        diagnostics.push({
          code: 'UNKNOWN_MATE_ANCHOR',
          severity: 'warning',
          category: 'semantic',
          path: `${mPath}/parentAnchor`,
          message: `Mate '${m.id}' parent anchor '${m.parentAnchor}' not declared in root anchors`,
        });
      }

      // Detect cyclic/coupled mate chains honestly
      if (childParentMap.has(m.childInstanceId)) {
        diagnostics.push({
          code: 'UNSUPPORTED_CONSTRAINT_SOLVER',
          severity: 'error',
          category: 'semantic',
          path: mPath,
          message: `Mate '${m.id}' creates coupled/multi-parent constraint on '${m.childInstanceId}'; closed-loop mate solving is unsupported.`,
        });
        continue;
      }
      childParentMap.set(m.childInstanceId, m.parentInstanceId);

      // Walk parent chain for cycle
      let cur: string | undefined = m.parentInstanceId;
      const visited = new Set<string>([m.childInstanceId]);
      let cycleFound = false;
      while (cur && cur !== 'root') {
        if (visited.has(cur)) {
          cycleFound = true;
          break;
        }
        visited.add(cur);
        cur = childParentMap.get(cur);
      }
      if (cycleFound) {
        diagnostics.push({
          code: 'UNSUPPORTED_CONSTRAINT_SOLVER',
          severity: 'error',
          category: 'semantic',
          path: mPath,
          message: `Mate '${m.id}' forms a cyclic mate loop; closed-loop constraint solving is unsupported.`,
        });
        continue;
      }

      const rawAxis = m.axis ? evalVec3(m.axis, paramEnv, `${mPath}/axis`, diagnostics) : ([0, 0, 1] as Vec3);
      const axLen = Math.hypot(rawAxis[0], rawAxis[1], rawAxis[2]);
      const axis: Vec3 = axLen >= 1e-9
        ? [normalizeNumber(rawAxis[0] / axLen), normalizeNumber(rawAxis[1] / axLen), normalizeNumber(rawAxis[2] / axLen)]
        : [0, 0, 1];

      if (m.min !== undefined && m.max !== undefined && m.min > m.max) {
        diagnostics.push({
          code: 'INVALID_MATE_LIMITS',
          severity: 'error',
          category: 'semantic',
          path: mPath,
          message: `Mate '${m.id}' min (${m.min}) exceeds max (${m.max})`,
        });
        continue;
      }

      let value = m.initialValue ?? 0;
      if (m.parameter && Object.prototype.hasOwnProperty.call(paramEnv, m.parameter)) {
        const pv = paramEnv[m.parameter];
        if (typeof pv === 'number' && Number.isFinite(pv)) value = pv;
      }
      if ((m.min !== undefined && value < m.min - 1e-6) || (m.max !== undefined && value > m.max + 1e-6)) {
        diagnostics.push({
          code: 'MATE_VALUE_OUT_OF_RANGE',
          severity: 'error',
          category: 'semantic',
          path: mPath,
          message: `Mate '${m.id}' value (${value}) is outside [${m.min ?? '-inf'}, ${m.max ?? '+inf'}]`,
        });
      }

      mates.push({
        id: m.id,
        kind: m.kind,
        parentInstanceId: m.parentInstanceId,
        parentAnchor: m.parentAnchor,
        childInstanceId: m.childInstanceId,
        childAnchor: m.childAnchor,
        axis,
        ...(m.min !== undefined ? { min: m.min } : {}),
        ...(m.max !== undefined ? { max: m.max } : {}),
        value: normalizeNumber(value),
        ...(m.parameter ? { parameter: m.parameter } : {}),
      });
    }

    // Configuration-aware BOM: NEVER merge distinct revisions, typeIds, or overrides under one definitionId
    const bom: BgdAssemblyBomItemDef[] = doc.assembly.bom && doc.assembly.bom.length > 0
      ? doc.assembly.bom.map((b) => ({ ...b }))
      : computeConfigAwareBom(instances);

    assembly = { instances, mates, bom };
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
