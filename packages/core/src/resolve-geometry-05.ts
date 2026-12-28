import { evaluateNumericScalar, ExpressionError, type ExprValue } from './expression';
import { normalizeNumber } from './hash';
import { BGD_LIMITS } from './limits';
import type {
  BgdAnchorDef,
  BgdAssetRefDef,
  BgdContourSegmentDef,
  BgdDiagnostic,
  BgdSketchConstraintDef,
  BgdSweepPathSegmentDef,
  IrAnalyticContourSegment,
  IrAnchor,
  IrProfileLoop,
  IrSketchConstraintResult,
  ScalarExpr,
  Vec2,
  Vec3,
  Vec3Expr,
} from './types';

function evalNum(
  expr: ScalarExpr,
  env: Record<string, ExprValue>,
  path: string,
  diagnostics: BgdDiagnostic[],
  nodeId?: string
): number | null {
  try {
    return normalizeNumber(evaluateNumericScalar(expr, env));
  } catch (err) {
    const e = err instanceof ExpressionError ? err : new ExpressionError('EXPR_ERROR', String(err));
    diagnostics.push({ code: e.code, severity: 'error', category: 'expression', path, message: e.message, nodeId });
    return null;
  }
}

function evalVec3Local(
  expr: Vec3Expr,
  env: Record<string, ExprValue>,
  path: string,
  diagnostics: BgdDiagnostic[],
  nodeId?: string
): Vec3 | null {
  const x = evalNum(expr[0], env, `${path}/0`, diagnostics, nodeId);
  const y = evalNum(expr[1], env, `${path}/1`, diagnostics, nodeId);
  const z = evalNum(expr[2], env, `${path}/2`, diagnostics, nodeId);
  if (x === null || y === null || z === null) return null;
  return [x, y, z];
}

function normVec3(v: Vec3): { normalized: Vec3; length: number } {
  const len = Math.hypot(v[0], v[1], v[2]);
  if (!Number.isFinite(len) || len < 1e-9) return { normalized: [0, 0, 0], length: 0 };
  return {
    normalized: [normalizeNumber(v[0] / len), normalizeNumber(v[1] / len), normalizeNumber(v[2] / len)],
    length: len,
  };
}

function cross3(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function dot3(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/**
 * Computes an arc center from start, end, radius, largeArc, ccw (SVG arc parameterization).
 */
function computeArcCenterFromRadius(
  p1: Vec2,
  p2: Vec2,
  radius: number,
  largeArc: boolean,
  ccw: boolean
): Vec2 | null {
  const dx = p2[0] - p1[0];
  const dy = p2[1] - p1[1];
  const chord = Math.hypot(dx, dy);
  if (chord < 1e-9 || radius <= 0) return null;
  const halfChord = chord / 2;
  if (radius < halfChord - 1e-6) return null;
  const rEff = Math.max(radius, halfChord);
  const h = Math.sqrt(Math.max(0, rEff * rEff - halfChord * halfChord));
  const mx = (p1[0] + p2[0]) / 2;
  const my = (p1[1] + p2[1]) / 2;
  const ux = -dy / chord;
  const uy = dx / chord;
  const sign = largeArc === ccw ? -1 : 1;
  return [mx + sign * h * ux, my + sign * h * uy];
}

/**
 * Deterministically evaluates a BGD 0.5.0 `contour` profile (ordered lines + arcs)
 * preserving both exact analytical segments and discretized polygon vertices.
 */
export function evaluateContourProfile(
  startExpr: [ScalarExpr, ScalarExpr],
  segments: BgdContourSegmentDef[],
  env: Record<string, ExprValue>,
  pPath: string,
  diagnostics: BgdDiagnostic[]
): { points: Vec2[]; analyticSegments: IrAnalyticContourSegment[] } | null {
  if (segments.length > BGD_LIMITS.maxContourSegments) {
    diagnostics.push({
      code: 'LIMIT_EXCEEDED',
      severity: 'error',
      category: 'semantic',
      path: `${pPath}/segments`,
      message: `Contour has ${segments.length} segments (limit ${BGD_LIMITS.maxContourSegments})`,
    });
    return null;
  }

  const sx = evalNum(startExpr[0], env, `${pPath}/start/0`, diagnostics);
  const sy = evalNum(startExpr[1], env, `${pPath}/start/1`, diagnostics);
  if (sx === null || sy === null) return null;

  const start: Vec2 = [sx, sy];
  let curr: Vec2 = [sx, sy];
  const points: Vec2[] = [[sx, sy]];
  const analyticSegments: IrAnalyticContourSegment[] = [];

  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    const sPath = `${pPath}/segments/${i}`;
    const tx = evalNum(seg.to[0], env, `${sPath}/to/0`, diagnostics);
    const ty = evalNum(seg.to[1], env, `${sPath}/to/1`, diagnostics);
    if (tx === null || ty === null) return null;
    const to: Vec2 = [tx, ty];

    if (seg.kind === 'line') {
      const len = Math.hypot(to[0] - curr[0], to[1] - curr[1]);
      if (len < 1e-6) {
        diagnostics.push({
          code: 'PROFILE_DEGENERATE_EDGE',
          severity: 'error',
          category: 'semantic',
          path: sPath,
          message: `Contour line segment ${i} has zero length`,
        });
        return null;
      }
      analyticSegments.push({ kind: 'line', from: curr, to });
      points.push(to);
      curr = to;
    } else {
      const ccw = seg.ccw ?? true;
      let center: Vec2 | null = null;
      let radius = 0;

      if (seg.center) {
        const cx = evalNum(seg.center[0], env, `${sPath}/center/0`, diagnostics);
        const cy = evalNum(seg.center[1], env, `${sPath}/center/1`, diagnostics);
        if (cx === null || cy === null) return null;
        center = [cx, cy];
        radius = Math.hypot(curr[0] - cx, curr[1] - cy);
        const rEnd = Math.hypot(to[0] - cx, to[1] - cy);
        if (radius < 1e-6 || Math.abs(radius - rEnd) > Math.max(0.05, radius * 0.01)) {
          diagnostics.push({
            code: 'INVALID_ARC_RADIUS',
            severity: 'error',
            category: 'semantic',
            path: sPath,
            message: `Contour arc segment ${i} endpoints do not lie on circle (r1=${radius.toFixed(3)}, r2=${rEnd.toFixed(3)})`,
          });
          return null;
        }
      } else if (seg.radius !== undefined) {
        const rVal = evalNum(seg.radius, env, `${sPath}/radius`, diagnostics);
        if (rVal === null) return null;
        if (rVal <= 0) {
          diagnostics.push({
            code: 'INVALID_ARC_RADIUS',
            severity: 'error',
            category: 'semantic',
            path: `${sPath}/radius`,
            message: `Contour arc segment ${i} radius must be positive (got ${rVal})`,
          });
          return null;
        }
        center = computeArcCenterFromRadius(curr, to, rVal, Boolean(seg.largeArc), ccw);
        if (!center) {
          diagnostics.push({
            code: 'INVALID_ARC_RADIUS',
            severity: 'error',
            category: 'semantic',
            path: sPath,
            message: `Contour arc segment ${i} radius ${rVal} is too small to span chord`,
          });
          return null;
        }
        radius = rVal;
      } else {
        diagnostics.push({
          code: 'INVALID_ARC_DEF',
          severity: 'error',
          category: 'semantic',
          path: sPath,
          message: `Contour arc segment ${i} requires either 'center' or 'radius'`,
        });
        return null;
      }

      const startAngle = Math.atan2(curr[1] - center[1], curr[0] - center[0]);
      const endAngle = Math.atan2(to[1] - center[1], to[0] - center[0]);
      let sweep = endAngle - startAngle;
      if (ccw && sweep <= 0) sweep += Math.PI * 2;
      if (!ccw && sweep >= 0) sweep -= Math.PI * 2;
      if (seg.largeArc && Math.abs(sweep) < Math.PI) {
        sweep += sweep > 0 ? Math.PI * 2 : -Math.PI * 2;
      }

      const segCountRaw =
        seg.segments !== undefined
          ? evalNum(seg.segments, env, `${sPath}/segments`, diagnostics)
          : Math.max(8, Math.ceil((Math.abs(sweep) / (Math.PI * 2)) * 48));
      if (segCountRaw === null) return null;
      const arcSegs = Math.max(4, Math.min(64, Math.round(segCountRaw)));

      for (let k = 1; k <= arcSegs; k += 1) {
        const t = k / arcSegs;
        const ang = startAngle + sweep * t;
        points.push([
          normalizeNumber(center[0] + Math.cos(ang) * radius),
          normalizeNumber(center[1] + Math.sin(ang) * radius),
        ]);
      }

      analyticSegments.push({
        kind: 'arc',
        from: curr,
        to,
        center,
        radius: normalizeNumber(radius),
        ccw,
        startAngleRad: normalizeNumber(startAngle),
        endAngleRad: normalizeNumber(startAngle + sweep),
      });
      curr = to;
    }
  }

  // Require closed contour
  const closingDist = Math.hypot(curr[0] - start[0], curr[1] - start[1]);
  if (closingDist > 0.05) {
    diagnostics.push({
      code: 'CONTOUR_NOT_CLOSED',
      severity: 'error',
      category: 'semantic',
      path: pPath,
      message: `Contour profile must be closed (end-to-start gap is ${closingDist.toFixed(3)} mm)`,
    });
    return null;
  }

  return { points, analyticSegments };
}

/**
 * Evaluates a 3D sweep path from either `start` + `pathSegments` (line/arc) or raw `points`.
 * Also detects tight-bend self-intersection risk against profile radius.
 */
export function evaluateSweepPath(
  startExpr: Vec3Expr | undefined,
  pathSegments: BgdSweepPathSegmentDef[] | undefined,
  pointsExpr: Vec3Expr[] | undefined,
  profile: IrProfileLoop,
  segmentsPerArcDefault: number,
  env: Record<string, ExprValue>,
  nPath: string,
  nodeId: string,
  diagnostics: BgdDiagnostic[]
): { points: Vec3[]; selfIntersectionRisk: boolean } | null {
  let profileMaxR = 0;
  for (const [px, py] of profile.outerPoints) {
    profileMaxR = Math.max(profileMaxR, Math.hypot(px, py));
  }

  let selfIntersectionRisk = false;

  if (pathSegments && pathSegments.length > 0) {
    if (pathSegments.length > BGD_LIMITS.maxPathSegments) {
      diagnostics.push({
        code: 'LIMIT_EXCEEDED',
        severity: 'error',
        category: 'semantic',
        path: `${nPath}/pathSegments`,
        message: `Sweep '${nodeId}' path has ${pathSegments.length} segments (limit ${BGD_LIMITS.maxPathSegments})`,
        nodeId,
      });
      return null;
    }

    const startPt: Vec3 = startExpr
      ? (evalVec3Local(startExpr, env, `${nPath}/start`, diagnostics, nodeId) ?? [0, 0, 0])
      : [0, 0, 0];
    const pts: Vec3[] = [startPt];
    let curr: Vec3 = startPt;

    for (let i = 0; i < pathSegments.length; i += 1) {
      const seg = pathSegments[i];
      const sPath = `${nPath}/pathSegments/${i}`;
      const to = evalVec3Local(seg.to, env, `${sPath}/to`, diagnostics, nodeId);
      if (!to) return null;

      if (seg.kind === 'line') {
        const len = Math.hypot(to[0] - curr[0], to[1] - curr[1], to[2] - curr[2]);
        if (len < 1e-6) {
          diagnostics.push({
            code: 'SWEEP_DEGENERATE_PATH',
            severity: 'error',
            category: 'semantic',
            path: sPath,
            message: `Sweep '${nodeId}' line segment ${i} has zero length`,
            nodeId,
          });
          return null;
        }
        pts.push(to);
        curr = to;
      } else {
        const center = evalVec3Local(seg.center, env, `${sPath}/center`, diagnostics, nodeId);
        const rawNorm = evalVec3Local(seg.normal, env, `${sPath}/normal`, diagnostics, nodeId);
        if (!center || !rawNorm) return null;
        const { normalized: normal, length: nLen } = normVec3(rawNorm);
        if (nLen < 1e-9) {
          diagnostics.push({
            code: 'SWEEP_DEGENERATE_PATH',
            severity: 'error',
            category: 'semantic',
            path: `${sPath}/normal`,
            message: `Sweep '${nodeId}' arc normal cannot be zero`,
            nodeId,
          });
          return null;
        }

        const r1Vec: Vec3 = [curr[0] - center[0], curr[1] - center[1], curr[2] - center[2]];
        const r2Vec: Vec3 = [to[0] - center[0], to[1] - center[1], to[2] - center[2]];
        const r1 = Math.hypot(r1Vec[0], r1Vec[1], r1Vec[2]);
        const r2 = Math.hypot(r2Vec[0], r2Vec[1], r2Vec[2]);
        if (r1 < 1e-4 || Math.abs(r1 - r2) > Math.max(0.1, r1 * 0.02)) {
          diagnostics.push({
            code: 'INVALID_ARC_RADIUS',
            severity: 'error',
            category: 'semantic',
            path: sPath,
            message: `Sweep '${nodeId}' arc segment ${i} endpoints do not share radius (r1=${r1.toFixed(2)}, r2=${r2.toFixed(2)})`,
            nodeId,
          });
          return null;
        }

        if (r1 < profileMaxR - 1e-4) {
          selfIntersectionRisk = true;
          diagnostics.push({
            code: 'SWEEP_SELF_INTERSECTION',
            severity: 'error',
            category: 'semantic',
            path: sPath,
            message: `Sweep '${nodeId}' bend radius (${r1.toFixed(2)} mm) is smaller than profile outer radius (${profileMaxR.toFixed(2)} mm), causing self-intersection`,
            nodeId,
          });
          return null;
        }

        const u: Vec3 = [r1Vec[0] / r1, r1Vec[1] / r1, r1Vec[2] / r1];
        const v = cross3(normal, u);
        const endCos = dot3(r2Vec, u) / r1;
        const endSin = dot3(r2Vec, v) / r1;
        let angle = Math.atan2(endSin, endCos);
        const ccw = seg.ccw ?? true;
        if (ccw && angle <= 0) angle += Math.PI * 2;
        if (!ccw && angle >= 0) angle -= Math.PI * 2;

        const arcSegRaw =
          seg.segments !== undefined
            ? evalNum(seg.segments, env, `${sPath}/segments`, diagnostics, nodeId)
            : segmentsPerArcDefault;
        if (arcSegRaw === null) return null;
        const arcSegs = Math.max(4, Math.min(64, Math.round(arcSegRaw)));

        for (let k = 1; k <= arcSegs; k += 1) {
          const theta = angle * (k / arcSegs);
          const ct = Math.cos(theta);
          const st = Math.sin(theta);
          pts.push([
            normalizeNumber(center[0] + r1 * (ct * u[0] + st * v[0])),
            normalizeNumber(center[1] + r1 * (ct * u[1] + st * v[1])),
            normalizeNumber(center[2] + r1 * (ct * u[2] + st * v[2])),
          ]);
        }
        curr = pts[pts.length - 1];
      }
    }

    return { points: pts, selfIntersectionRisk };
  }

  if (pointsExpr && pointsExpr.length >= 2) {
    const pts: Vec3[] = [];
    for (let i = 0; i < pointsExpr.length; i += 1) {
      const p = evalVec3Local(pointsExpr[i], env, `${nPath}/points/${i}`, diagnostics, nodeId);
      if (!p) return null;
      if (pts.length > 0) {
        const prev = pts[pts.length - 1];
        if (Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]) < 1e-6) continue;
      }
      pts.push(p);
    }
    if (pts.length < 2) {
      diagnostics.push({
        code: 'SWEEP_DEGENERATE_PATH',
        severity: 'error',
        category: 'semantic',
        path: `${nPath}/points`,
        message: `Sweep '${nodeId}' path must contain at least 2 distinct points`,
        nodeId,
      });
      return null;
    }
    return { points: pts, selfIntersectionRisk };
  }

  diagnostics.push({
    code: 'SWEEP_MISSING_PATH',
    severity: 'error',
    category: 'semantic',
    path: nPath,
    message: `Sweep '${nodeId}' requires either 'pathSegments' or 'points'`,
    nodeId,
  });
  return null;
}

/**
 * Resolves semantic anchors (`anchors` map) independently of triangle indices.
 */
export function resolveAnchors(
  rawAnchors: Record<string, BgdAnchorDef> | undefined,
  env: Record<string, ExprValue>,
  validNodeIds: Set<string>,
  diagnostics: BgdDiagnostic[],
  evalWhen: (expr: string | undefined, path: string) => boolean
): Record<string, IrAnchor> {
  const result: Record<string, IrAnchor> = {};
  if (!rawAnchors) return result;
  const entries = Object.entries(rawAnchors);
  if (entries.length > BGD_LIMITS.maxAnchors) {
    diagnostics.push({
      code: 'LIMIT_EXCEEDED',
      severity: 'error',
      category: 'semantic',
      path: '/anchors',
      message: `Too many anchors (${entries.length} > ${BGD_LIMITS.maxAnchors})`,
    });
  }
  for (const [id, def] of entries) {
    const aPath = `/anchors/${id}`;
    if (!evalWhen(def.when, `${aPath}/when`)) continue;
    const origin = evalVec3Local(def.origin, env, `${aPath}/origin`, diagnostics);
    const rawNormal = evalVec3Local(def.normal, env, `${aPath}/normal`, diagnostics);
    if (!origin || !rawNormal) continue;
    const nNorm = normVec3(rawNormal);
    if (nNorm.length < 1e-9) {
      diagnostics.push({
        code: 'ZERO_ANCHOR_NORMAL',
        severity: 'error',
        category: 'semantic',
        path: `${aPath}/normal`,
        message: `Anchor '${id}' normal vector cannot be zero`,
      });
      continue;
    }
    let up: Vec3 = Math.abs(nNorm.normalized[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0];
    if (def.up) {
      const rawUp = evalVec3Local(def.up, env, `${aPath}/up`, diagnostics);
      if (rawUp) {
        const uNorm = normVec3(rawUp);
        if (uNorm.length >= 1e-9) up = uNorm.normalized;
      }
    }
    if (def.sourceNodeId && !validNodeIds.has(def.sourceNodeId)) {
      diagnostics.push({
        code: 'UNKNOWN_ANCHOR_SOURCE',
        severity: 'warning',
        category: 'semantic',
        path: `${aPath}/sourceNodeId`,
        message: `Anchor '${id}' references unknown or skipped node '${def.sourceNodeId}'`,
      });
    }
    result[id] = {
      id,
      origin,
      normal: nNorm.normalized,
      up,
      ...(def.sourceNodeId ? { sourceNodeId: def.sourceNodeId } : {}),
      role: def.role ?? 'reference',
    };
  }
  return result;
}

/**
 * Evaluates declarative sketchConstraints contract honestly:
 * verifies anchor/geometric invariants where analytic frames exist;
 * reports SKETCH_CONSTRAINT_UNSUPPORTED_SOLVER for variational solving requests.
 */
export function resolveSketchConstraints(
  rawConstraints: BgdSketchConstraintDef[] | undefined,
  anchors: Record<string, IrAnchor>,
  env: Record<string, ExprValue>,
  diagnostics: BgdDiagnostic[]
): IrSketchConstraintResult[] {
  const results: IrSketchConstraintResult[] = [];
  if (!rawConstraints || rawConstraints.length === 0) return results;

  if (rawConstraints.length > BGD_LIMITS.maxSketchConstraints) {
    diagnostics.push({
      code: 'LIMIT_EXCEEDED',
      severity: 'error',
      category: 'semantic',
      path: '/sketchConstraints',
      message: `Too many sketchConstraints (${rawConstraints.length} > ${BGD_LIMITS.maxSketchConstraints})`,
    });
  }

  for (let i = 0; i < rawConstraints.length; i += 1) {
    const c = rawConstraints[i];
    const cPath = `/sketchConstraints/${i}`;
    const tol = c.tolerance ?? 0.1;

    const missing = c.targets.filter((t) => !anchors[t]);
    if (missing.length > 0) {
      diagnostics.push({
        code: 'SKETCH_CONSTRAINT_UNSUPPORTED_SOLVER',
        severity: 'info',
        category: 'semantic',
        path: cPath,
        message: `Sketch constraint '${c.id}' (${c.kind}) targets non-anchor reference(s) [${missing.join(', ')}]; variational 2D solving requires a CAD kernel (Stage 04).`,
      });
      results.push({
        id: c.id,
        kind: c.kind,
        targets: c.targets,
        status: 'unsupported-solver',
        message: `Requires CAD kernel solver (non-anchor target: ${missing.join(', ')}).`,
      });
      continue;
    }

    if (c.kind === 'distance' && c.targets.length === 2 && c.value !== undefined) {
      const expected = evalNum(c.value, env, `${cPath}/value`, diagnostics);
      if (expected === null) continue;
      const a = anchors[c.targets[0]].origin;
      const b = anchors[c.targets[1]].origin;
      const actual = normalizeNumber(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
      const ok = Math.abs(actual - expected) <= tol;
      diagnostics.push({
        code: ok ? 'SKETCH_CONSTRAINT_SATISFIED' : 'SKETCH_CONSTRAINT_VIOLATED',
        severity: ok ? 'info' : 'error',
        category: 'semantic',
        path: cPath,
        message: ok
          ? `Distance constraint '${c.id}' satisfied (${actual} mm vs ${expected} mm, tol ${tol} mm)`
          : `Distance constraint '${c.id}' violated (${actual} mm vs ${expected} mm, tol ${tol} mm)`,
      });
      results.push({
        id: c.id,
        kind: c.kind,
        targets: c.targets,
        status: ok ? 'satisfied' : 'violated',
        expectedValue: expected,
        actualValue: actual,
        message: `Measured ${actual} mm (expected ${expected} ± ${tol} mm).`,
      });
    } else if (c.kind === 'coincident' && c.targets.length === 2) {
      const a = anchors[c.targets[0]].origin;
      const b = anchors[c.targets[1]].origin;
      const dist = normalizeNumber(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
      const ok = dist <= tol;
      results.push({
        id: c.id,
        kind: c.kind,
        targets: c.targets,
        status: ok ? 'satisfied' : 'violated',
        expectedValue: 0,
        actualValue: dist,
        message: `Coincident gap ${dist} mm (tol ${tol} mm).`,
      });
      if (!ok) {
        diagnostics.push({
          code: 'SKETCH_CONSTRAINT_VIOLATED',
          severity: 'error',
          category: 'semantic',
          path: cPath,
          message: `Coincident constraint '${c.id}' violated (gap ${dist} mm > ${tol} mm)`,
        });
      }
    } else if ((c.kind === 'parallel' || c.kind === 'perpendicular') && c.targets.length === 2) {
      const a = anchors[c.targets[0]].normal;
      const b = anchors[c.targets[1]].normal;
      const d = Math.abs(dot3(a, b));
      const ok = c.kind === 'parallel' ? Math.abs(d - 1) <= 0.01 : d <= 0.01;
      results.push({
        id: c.id,
        kind: c.kind,
        targets: c.targets,
        status: ok ? 'satisfied' : 'violated',
        actualValue: normalizeNumber(d),
        message: ok ? `${c.kind} satisfied (|dot|=${d.toFixed(4)})` : `${c.kind} violated (|dot|=${d.toFixed(4)})`,
      });
      if (!ok) {
        diagnostics.push({
          code: 'SKETCH_CONSTRAINT_VIOLATED',
          severity: 'error',
          category: 'semantic',
          path: cPath,
          message: `${c.kind} constraint '${c.id}' violated (|dot|=${d.toFixed(4)})`,
        });
      }
    } else if (c.kind === 'concentric' && c.targets.length === 2) {
      const a = anchors[c.targets[0]];
      const b = anchors[c.targets[1]];
      const diff: Vec3 = [b.origin[0] - a.origin[0], b.origin[1] - a.origin[1], b.origin[2] - a.origin[2]];
      const cross = cross3(diff, a.normal);
      const radialOffset = normalizeNumber(Math.hypot(cross[0], cross[1], cross[2]));
      const aligned = Math.abs(dot3(a.normal, b.normal)) >= 0.99;
      const ok = aligned && radialOffset <= tol;
      results.push({
        id: c.id,
        kind: c.kind,
        targets: c.targets,
        status: ok ? 'satisfied' : 'violated',
        expectedValue: 0,
        actualValue: radialOffset,
        message: `Concentric radial offset ${radialOffset} mm, aligned=${aligned}.`,
      });
      if (!ok) {
        diagnostics.push({
          code: 'SKETCH_CONSTRAINT_VIOLATED',
          severity: 'error',
          category: 'semantic',
          path: cPath,
          message: `Concentric constraint '${c.id}' violated (radial offset ${radialOffset} mm, aligned=${aligned})`,
        });
      }
    } else if (c.kind === 'angle' && c.targets.length === 2 && c.value !== undefined) {
      const expected = evalNum(c.value, env, `${cPath}/value`, diagnostics);
      if (expected === null) continue;
      const a = anchors[c.targets[0]].normal;
      const b = anchors[c.targets[1]].normal;
      const cosA = Math.max(-1, Math.min(1, dot3(a, b)));
      const actualDeg = normalizeNumber((Math.acos(cosA) * 180) / Math.PI);
      const angleTol = c.tolerance ?? 0.5;
      const ok = Math.abs(actualDeg - expected) <= angleTol;
      results.push({
        id: c.id,
        kind: c.kind,
        targets: c.targets,
        status: ok ? 'satisfied' : 'violated',
        expectedValue: expected,
        actualValue: actualDeg,
        message: `Angle ${actualDeg}° (expected ${expected}° ± ${angleTol}°).`,
      });
      if (!ok) {
        diagnostics.push({
          code: 'SKETCH_CONSTRAINT_VIOLATED',
          severity: 'error',
          category: 'semantic',
          path: cPath,
          message: `Angle constraint '${c.id}' violated (${actualDeg}° vs ${expected}° ± ${angleTol}°)`,
        });
      }
    } else {
      results.push({
        id: c.id,
        kind: c.kind,
        targets: c.targets,
        status: 'unsupported-solver',
        message: `Constraint '${c.kind}' requires external variational solver.`,
      });
    }
  }

  return results;
}

/**
 * Emits explicit invalidation diagnostics when overridden/non-default parameters
 * invalidate a pinned static CAD/STEP interchange fallback asset.
 */
export function checkAssetInvalidations(
  assets: BgdAssetRefDef[],
  appliedOverrides: Record<string, number | boolean | string>,
  diagnostics: BgdDiagnostic[]
): string[] {
  const invalidated: string[] = [];
  const overriddenKeys = Object.keys(appliedOverrides);
  if (overriddenKeys.length === 0) return invalidated;

  for (const asset of assets) {
    if (!asset.invalidateOnParameters || asset.invalidateOnParameters.length === 0) continue;
    const hit = asset.invalidateOnParameters.filter((p) => overriddenKeys.includes(p));
    if (hit.length > 0) {
      invalidated.push(asset.id);
      diagnostics.push({
        code: 'ASSET_INVALIDATED_BY_OVERRIDE',
        severity: 'warning',
        category: 'semantic',
        path: `/assets/${asset.id}`,
        message: `Pinned interchange asset '${asset.id}' (${asset.role}) is invalidated by parameter override(s): ${hit.join(', ')}.`,
      });
    }
  }
  return invalidated;
}
