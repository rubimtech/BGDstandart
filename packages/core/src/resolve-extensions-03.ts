import { evaluateNumericScalar, ExpressionError, type ExprValue } from './expression';
import { normalizeNumber } from './hash';
import type {
  Bgd2DPrimitive,
  BgdDiagnostic,
  BgdDocument,
  BgdPin2DDef,
  BgdVectorStyleProps,
  BgdView2DName,
  Ir2DPrimitive,
  IrDecal,
  IrFlowSpec,
  IrKinematicJoint,
  IrPin2D,
  IrSymbol,
  IrView2D,
  ScalarExpr,
  Vec2,
  Vec3,
} from './types';

const SAFE_SVG_PATH_RE = /^[MmLlHhVvCcSsQqTtAaZz0-9eE.,+\-\s]+$/;

function evalNum(
  expr: ScalarExpr,
  env: Record<string, ExprValue>,
  path: string,
  diagnostics: BgdDiagnostic[]
): number | null {
  try {
    const val = normalizeNumber(evaluateNumericScalar(expr, env));
    if (!Number.isFinite(val)) {
      diagnostics.push({
        code: 'NON_FINITE_VALUE',
        severity: 'error',
        category: 'expression',
        path,
        message: `Expression evaluated to non-finite value at ${path}`,
      });
      return null;
    }
    return val;
  } catch (err) {
    const e = err instanceof ExpressionError ? err : new ExpressionError('EXPR_ERROR', String(err));
    diagnostics.push({
      code: e.code,
      severity: 'error',
      category: 'expression',
      path,
      message: e.message,
    });
    return null;
  }
}

function evalVec3(
  raw: [ScalarExpr, ScalarExpr, ScalarExpr],
  env: Record<string, ExprValue>,
  path: string,
  diagnostics: BgdDiagnostic[]
): Vec3 | null {
  const x = evalNum(raw[0], env, `${path}/0`, diagnostics);
  const y = evalNum(raw[1], env, `${path}/1`, diagnostics);
  const z = evalNum(raw[2], env, `${path}/2`, diagnostics);
  if (x === null || y === null || z === null) return null;
  return [x, y, z];
}

function normalizeVec3(v: Vec3): { normalized: Vec3; length: number } {
  const len = Math.hypot(v[0], v[1], v[2]);
  if (len < 1e-9) return { normalized: [0, 0, 1], length: 0 };
  return {
    normalized: [
      normalizeNumber(v[0] / len),
      normalizeNumber(v[1] / len),
      normalizeNumber(v[2] / len),
    ],
    length: len,
  };
}

function pickStyleProps(p: BgdVectorStyleProps): BgdVectorStyleProps {
  const out: BgdVectorStyleProps = {};
  if (p.stroke !== undefined) out.stroke = p.stroke;
  if (p.strokeWidth !== undefined) out.strokeWidth = p.strokeWidth;
  if (p.strokeDasharray !== undefined) out.strokeDasharray = p.strokeDasharray;
  if (p.strokeLinecap !== undefined) out.strokeLinecap = p.strokeLinecap;
  if (p.strokeLinejoin !== undefined) out.strokeLinejoin = p.strokeLinejoin;
  if (p.fill !== undefined) out.fill = p.fill;
  if (p.opacity !== undefined) out.opacity = p.opacity;
  if (p.layer !== undefined) out.layer = p.layer;
  if (p.transform !== undefined) out.transform = p.transform;
  return out;
}

function resolvePrimitives(
  rawList: Bgd2DPrimitive[],
  env: Record<string, ExprValue>,
  basePath: string,
  diagnostics: BgdDiagnostic[]
): Ir2DPrimitive[] {
  const out: Ir2DPrimitive[] = [];
  for (let i = 0; i < rawList.length; i += 1) {
    const p = rawList[i];
    const pPath = `${basePath}/${i}`;
    const style = pickStyleProps(p);

    if (p.kind === 'line') {
      const x1 = evalNum(p.x1, env, `${pPath}/x1`, diagnostics);
      const y1 = evalNum(p.y1, env, `${pPath}/y1`, diagnostics);
      const x2 = evalNum(p.x2, env, `${pPath}/x2`, diagnostics);
      const y2 = evalNum(p.y2, env, `${pPath}/y2`, diagnostics);
      if (x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
        out.push({ kind: 'line', x1, y1, x2, y2, ...style });
      }
    } else if (p.kind === 'rect') {
      const x = evalNum(p.x, env, `${pPath}/x`, diagnostics);
      const y = evalNum(p.y, env, `${pPath}/y`, diagnostics);
      const width = evalNum(p.width, env, `${pPath}/width`, diagnostics);
      const height = evalNum(p.height, env, `${pPath}/height`, diagnostics);
      const rx = p.rx !== undefined ? evalNum(p.rx, env, `${pPath}/rx`, diagnostics) ?? undefined : undefined;
      const ry = p.ry !== undefined ? evalNum(p.ry, env, `${pPath}/ry`, diagnostics) ?? undefined : undefined;
      if (x !== null && y !== null && width !== null && height !== null) {
        out.push({ kind: 'rect', x, y, width, height, ...(rx !== undefined ? { rx } : {}), ...(ry !== undefined ? { ry } : {}), ...style });
      }
    } else if (p.kind === 'circle') {
      const cx = evalNum(p.cx, env, `${pPath}/cx`, diagnostics);
      const cy = evalNum(p.cy, env, `${pPath}/cy`, diagnostics);
      const r = evalNum(p.r, env, `${pPath}/r`, diagnostics);
      if (cx !== null && cy !== null && r !== null && r >= 0) {
        out.push({ kind: 'circle', cx, cy, r, ...style });
      }
    } else if (p.kind === 'ellipse') {
      const cx = evalNum(p.cx, env, `${pPath}/cx`, diagnostics);
      const cy = evalNum(p.cy, env, `${pPath}/cy`, diagnostics);
      const rx = evalNum(p.rx, env, `${pPath}/rx`, diagnostics);
      const ry = evalNum(p.ry, env, `${pPath}/ry`, diagnostics);
      if (cx !== null && cy !== null && rx !== null && ry !== null) {
        out.push({ kind: 'ellipse', cx, cy, rx, ry, ...style });
      }
    } else if (p.kind === 'polygon' || p.kind === 'polyline') {
      const pts: Vec2[] = [];
      let valid = true;
      for (let j = 0; j < p.points.length; j += 1) {
        const px = evalNum(p.points[j][0], env, `${pPath}/points/${j}/0`, diagnostics);
        const py = evalNum(p.points[j][1], env, `${pPath}/points/${j}/1`, diagnostics);
        if (px === null || py === null) {
          valid = false;
          break;
        }
        pts.push([px, py]);
      }
      if (valid && pts.length >= 2) {
        out.push({ kind: p.kind, points: pts, ...style });
      }
    } else if (p.kind === 'path') {
      if (!SAFE_SVG_PATH_RE.test(p.d)) {
        diagnostics.push({
          code: 'UNSAFE_SVG_PATH',
          severity: 'error',
          category: 'semantic',
          path: `${pPath}/d`,
          message: `SVG path at ${pPath}/d contains disallowed characters`,
        });
      } else {
        out.push({ kind: 'path', d: p.d, ...style });
      }
    } else if (p.kind === 'text') {
      const x = evalNum(p.x, env, `${pPath}/x`, diagnostics);
      const y = evalNum(p.y, env, `${pPath}/y`, diagnostics);
      if (x !== null && y !== null) {
        out.push({
          kind: 'text',
          x,
          y,
          text: p.text,
          ...(p.fontSize !== undefined ? { fontSize: p.fontSize } : {}),
          ...(p.textAnchor !== undefined ? { textAnchor: p.textAnchor } : {}),
          ...(p.dominantBaseline !== undefined ? { dominantBaseline: p.dominantBaseline } : {}),
          ...(p.fontWeight !== undefined ? { fontWeight: p.fontWeight } : {}),
          ...(p.fontFamily !== undefined ? { fontFamily: p.fontFamily } : {}),
          ...(p.rotationDeg !== undefined ? { rotationDeg: p.rotationDeg } : {}),
          ...style,
        });
      }
    }
  }
  return out;
}

function resolvePins(
  rawPins: BgdPin2DDef[] | undefined,
  env: Record<string, ExprValue>,
  basePath: string,
  connectorIds: Set<string>,
  diagnostics: BgdDiagnostic[]
): IrPin2D[] {
  if (!rawPins || rawPins.length === 0) return [];
  const out: IrPin2D[] = [];
  for (let i = 0; i < rawPins.length; i += 1) {
    const pin = rawPins[i];
    const pPath = `${basePath}/${i}`;
    if (pin.connectorId && !connectorIds.has(pin.connectorId)) {
      diagnostics.push({
        code: 'UNKNOWN_PIN_CONNECTOR',
        severity: 'warning',
        category: 'semantic',
        path: `${pPath}/connectorId`,
        message: `Pin '${pin.id}' references unknown connector '${pin.connectorId}'`,
      });
    }
    const x = evalNum(pin.x, env, `${pPath}/x`, diagnostics);
    const y = evalNum(pin.y, env, `${pPath}/y`, diagnostics);
    if (x !== null && y !== null) {
      out.push({
        id: pin.id,
        ...(pin.label ? { label: pin.label } : {}),
        x,
        y,
        ...(pin.side ? { side: pin.side } : {}),
        ...(pin.connectorId ? { connectorId: pin.connectorId } : {}),
      });
    }
  }
  return out;
}

export function resolveBgd03Sections(
  doc: BgdDocument,
  env: Record<string, ExprValue>,
  validNodeIds: Set<string>,
  validConnectorIds: Set<string>,
  diagnostics: BgdDiagnostic[]
): {
  views2d: Partial<Record<BgdView2DName, IrView2D>>;
  symbols: Record<string, IrSymbol>;
  kinematics: IrKinematicJoint[];
  flows: IrFlowSpec[];
  decals: IrDecal[];
} {
  // 1. views2d
  const views2d: Partial<Record<BgdView2DName, IrView2D>> = {};
  const viewNames: BgdView2DName[] = ['front', 'top', 'side', 'plan'];
  for (const name of viewNames) {
    const raw = doc.views2d?.[name];
    if (!raw) continue;
    const widthMm = evalNum(raw.widthMm, env, `/views2d/${name}/widthMm`, diagnostics);
    const heightMm = evalNum(raw.heightMm, env, `/views2d/${name}/heightMm`, diagnostics);
    if (widthMm === null || heightMm === null || widthMm <= 0 || heightMm <= 0) {
      diagnostics.push({
        code: 'INVALID_VIEW2D_SIZE',
        severity: 'error',
        category: 'semantic',
        path: `/views2d/${name}`,
        message: `View '${name}' widthMm and heightMm must be positive`,
      });
      continue;
    }
    const primitives = resolvePrimitives(raw.primitives, env, `/views2d/${name}/primitives`, diagnostics);
    const pins = resolvePins(raw.pins, env, `/views2d/${name}/pins`, validConnectorIds, diagnostics);
    views2d[name] = {
      name,
      widthMm,
      heightMm,
      viewBox: [raw.viewBox[0], raw.viewBox[1], raw.viewBox[2], raw.viewBox[3]],
      primitives,
      pins,
    };
  }

  // 2. symbols (UGO GOST/IEC/custom)
  const symbols: Record<string, IrSymbol> = {};
  for (const [symId, raw] of Object.entries(doc.symbols ?? {})) {
    const basePath = `/symbols/${symId}`;
    const widthMm = evalNum(raw.widthMm, env, `${basePath}/widthMm`, diagnostics);
    const heightMm = evalNum(raw.heightMm, env, `${basePath}/heightMm`, diagnostics);
    if (widthMm === null || heightMm === null || widthMm <= 0 || heightMm <= 0) {
      diagnostics.push({
        code: 'INVALID_SYMBOL_SIZE',
        severity: 'error',
        category: 'semantic',
        path: basePath,
        message: `Symbol '${symId}' widthMm and heightMm must be positive`,
      });
      continue;
    }
    let insertionPoint: Vec2 = [widthMm / 2, heightMm / 2];
    if (raw.insertionPoint) {
      const ix = evalNum(raw.insertionPoint[0], env, `${basePath}/insertionPoint/0`, diagnostics);
      const iy = evalNum(raw.insertionPoint[1], env, `${basePath}/insertionPoint/1`, diagnostics);
      if (ix !== null && iy !== null) insertionPoint = [ix, iy];
    }
    const primitives = resolvePrimitives(raw.primitives, env, `${basePath}/primitives`, diagnostics);
    const pins = resolvePins(raw.pins, env, `${basePath}/pins`, validConnectorIds, diagnostics);
    symbols[symId] = {
      id: symId,
      standard: raw.standard,
      ...(raw.code ? { code: raw.code } : {}),
      ...(raw.label ? { label: raw.label } : {}),
      widthMm,
      heightMm,
      viewBox: [raw.viewBox[0], raw.viewBox[1], raw.viewBox[2], raw.viewBox[3]],
      insertionPoint,
      primitives,
      pins,
    };
  }

  // 3. kinematics (revolute & prismatic joints)
  const kinematics: IrKinematicJoint[] = [];
  const seenJointIds = new Set<string>();
  for (let i = 0; i < (doc.kinematics ?? []).length; i += 1) {
    const j = doc.kinematics![i];
    const jPath = `/kinematics/${i}`;
    if (seenJointIds.has(j.id)) {
      diagnostics.push({
        code: 'DUPLICATE_KINEMATIC_ID',
        severity: 'error',
        category: 'semantic',
        path: `${jPath}/id`,
        message: `Duplicate kinematic joint ID '${j.id}'`,
      });
      continue;
    }
    seenJointIds.add(j.id);

    const validTargets = j.nodeIds.filter((nid) => validNodeIds.has(nid));
    if (validTargets.length === 0) {
      diagnostics.push({
        code: 'UNKNOWN_KINEMATIC_NODE',
        severity: 'error',
        category: 'semantic',
        path: `${jPath}/nodeIds`,
        message: `Kinematic joint '${j.id}' does not reference any existing geometry node`,
      });
      continue;
    }
    for (const nid of j.nodeIds) {
      if (!validNodeIds.has(nid)) {
        diagnostics.push({
          code: 'UNKNOWN_KINEMATIC_NODE',
          severity: 'warning',
          category: 'semantic',
          path: `${jPath}/nodeIds`,
          message: `Kinematic joint '${j.id}' references unknown node '${nid}'`,
        });
      }
    }

    const rawAxis = evalVec3(j.axis, env, `${jPath}/axis`, diagnostics);
    if (!rawAxis) continue;
    const axisNorm = normalizeVec3(rawAxis);
    if (axisNorm.length < 1e-9) {
      diagnostics.push({
        code: 'ZERO_KINEMATIC_AXIS',
        severity: 'error',
        category: 'semantic',
        path: `${jPath}/axis`,
        message: `Kinematic joint '${j.id}' axis cannot be zero vector`,
      });
      continue;
    }

    if (j.kind === 'revolute') {
      if (j.minDeg > j.maxDeg) {
        diagnostics.push({
          code: 'INVALID_KINEMATIC_BOUNDS',
          severity: 'error',
          category: 'semantic',
          path: jPath,
          message: `Kinematic joint '${j.id}' minDeg (${j.minDeg}) exceeds maxDeg (${j.maxDeg})`,
        });
        continue;
      }
      const pivot = evalVec3(j.pivot, env, `${jPath}/pivot`, diagnostics);
      if (!pivot) continue;
      let valueDeg = j.defaultDeg;
      if (j.parameter && typeof env[j.parameter] === 'number') {
        valueDeg = env[j.parameter] as number;
      } else if (j.parameter && typeof env[j.parameter] === 'boolean') {
        valueDeg = env[j.parameter] ? j.maxDeg : j.minDeg;
      }
      valueDeg = Math.max(j.minDeg, Math.min(j.maxDeg, valueDeg));
      kinematics.push({
        id: j.id,
        ...(j.label ? { label: j.label } : {}),
        kind: 'revolute',
        nodeIds: validTargets,
        pivot,
        axis: axisNorm.normalized,
        minDeg: j.minDeg,
        maxDeg: j.maxDeg,
        defaultDeg: j.defaultDeg,
        valueDeg,
        ...(j.parameter ? { parameter: j.parameter } : {}),
        autoAnimate: Boolean(j.autoAnimate),
        periodSec: j.periodSec ?? 3.5,
        easing: j.easing ?? 'sine',
      });
    } else {
      if (j.minMm > j.maxMm) {
        diagnostics.push({
          code: 'INVALID_KINEMATIC_BOUNDS',
          severity: 'error',
          category: 'semantic',
          path: jPath,
          message: `Kinematic joint '${j.id}' minMm (${j.minMm}) exceeds maxMm (${j.maxMm})`,
        });
        continue;
      }
      let valueMm = j.defaultMm;
      if (j.parameter && typeof env[j.parameter] === 'number') {
        valueMm = env[j.parameter] as number;
      } else if (j.parameter && typeof env[j.parameter] === 'boolean') {
        valueMm = env[j.parameter] ? j.maxMm : j.minMm;
      }
      valueMm = Math.max(j.minMm, Math.min(j.maxMm, valueMm));
      kinematics.push({
        id: j.id,
        ...(j.label ? { label: j.label } : {}),
        kind: 'prismatic',
        nodeIds: validTargets,
        axis: axisNorm.normalized,
        minMm: j.minMm,
        maxMm: j.maxMm,
        defaultMm: j.defaultMm,
        valueMm,
        ...(j.parameter ? { parameter: j.parameter } : {}),
        autoAnimate: Boolean(j.autoAnimate),
        periodSec: j.periodSec ?? 3.5,
        easing: j.easing ?? 'sine',
      });
    }
  }

  // 4. flows (declarative CFD / fluid previews)
  const flows: IrFlowSpec[] = [];
  for (let i = 0; i < (doc.flows ?? []).length; i += 1) {
    const f = doc.flows![i];
    const fPath = `/flows/${i}`;
    const origin = evalVec3(f.origin, env, `${fPath}/origin`, diagnostics);
    const rawDir = evalVec3(f.direction, env, `${fPath}/direction`, diagnostics);
    if (!origin || !rawDir) continue;
    const dirNorm = normalizeVec3(rawDir);
    if (dirNorm.length < 1e-9) {
      diagnostics.push({
        code: 'ZERO_FLOW_DIRECTION',
        severity: 'error',
        category: 'semantic',
        path: `${fPath}/direction`,
        message: `Flow '${f.id}' direction cannot be zero vector`,
      });
      continue;
    }
    const airflowM3h = f.airflowM3h !== undefined ? evalNum(f.airflowM3h, env, `${fPath}/airflowM3h`, diagnostics) ?? undefined : undefined;
    const velocityMs = f.velocityMs !== undefined ? evalNum(f.velocityMs, env, `${fPath}/velocityMs`, diagnostics) ?? undefined : undefined;
    const slotLengthMm = f.slotLengthMm !== undefined ? evalNum(f.slotLengthMm, env, `${fPath}/slotLengthMm`, diagnostics) ?? undefined : undefined;
    const slotWidthMm = f.slotWidthMm !== undefined ? evalNum(f.slotWidthMm, env, `${fPath}/slotWidthMm`, diagnostics) ?? undefined : undefined;
    flows.push({
      id: f.id,
      ...(f.label ? { label: f.label } : {}),
      kind: f.kind,
      origin,
      direction: dirNorm.normalized,
      ...(airflowM3h !== undefined ? { airflowM3h } : {}),
      ...(velocityMs !== undefined ? { velocityMs } : {}),
      ...(slotLengthMm !== undefined ? { slotLengthMm } : {}),
      ...(slotWidthMm !== undefined ? { slotWidthMm } : {}),
      jetMode: f.jetMode ?? 'coanda',
      color: f.color ?? (f.kind === 'intake' ? '#0d9488' : '#0284c7'),
      ...(f.connectorId ? { connectorId: f.connectorId } : {}),
    });
  }

  // 5. decals (declarative flat labels / displays)
  const decals: IrDecal[] = [];
  for (let i = 0; i < (doc.decals ?? []).length; i += 1) {
    const d = doc.decals![i];
    const dPath = `/decals/${i}`;
    const position = evalVec3(d.position, env, `${dPath}/position`, diagnostics);
    const rawNormal = evalVec3(d.normal, env, `${dPath}/normal`, diagnostics);
    const rawUp = evalVec3(d.up, env, `${dPath}/up`, diagnostics);
    const width = evalNum(d.width, env, `${dPath}/width`, diagnostics);
    const height = evalNum(d.height, env, `${dPath}/height`, diagnostics);
    if (!position || !rawNormal || !rawUp || width === null || height === null || width <= 0 || height <= 0) {
      continue;
    }
    const normal = normalizeVec3(rawNormal).normalized;
    const up = normalizeVec3(rawUp).normalized;
    decals.push({
      id: d.id,
      ...(d.label ? { label: d.label } : {}),
      position,
      normal,
      up,
      width,
      height,
      bgColor: d.bgColor ?? '#f8fafc',
      accentColor: d.accentColor ?? '#1d4ed8',
      textColor: d.textColor ?? '#0f172a',
      ...(d.title ? { title: d.title } : {}),
      ...(d.subtitle ? { subtitle: d.subtitle } : {}),
      ...(d.badge ? { badge: d.badge } : {}),
      ...(d.footerText ? { footerText: d.footerText } : {}),
    });
  }

  return { views2d, symbols, kinematics, flows, decals };
}
