import type { BgdDiagnostic, Vec2 } from './types';

export function signedPolygonArea(points: Vec2[]): number {
  let area = 0;
  const n = points.length;
  for (let i = 0; i < n; i += 1) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % n];
    area += x1 * y2 - x2 * y1;
  }
  return area * 0.5;
}

export function ensureWinding(points: Vec2[], ccw: boolean): Vec2[] {
  const area = signedPolygonArea(points);
  if ((ccw && area < 0) || (!ccw && area > 0)) {
    return [...points].reverse();
  }
  return [...points];
}

export function removeClosingDuplicate(points: Vec2[]): Vec2[] {
  if (points.length < 2) return points;
  const first = points[0];
  const last = points[points.length - 1];
  if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-9) {
    return points.slice(0, -1);
  }
  return points;
}

function orientation(a: Vec2, b: Vec2, c: Vec2): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function onSegment(a: Vec2, b: Vec2, p: Vec2, eps = 1e-9): boolean {
  return (
    Math.min(a[0], b[0]) - eps <= p[0] &&
    p[0] <= Math.max(a[0], b[0]) + eps &&
    Math.min(a[1], b[1]) - eps <= p[1] &&
    p[1] <= Math.max(a[1], b[1]) + eps
  );
}

export function segmentsIntersect(a1: Vec2, a2: Vec2, b1: Vec2, b2: Vec2, eps = 1e-9): boolean {
  const o1 = orientation(a1, a2, b1);
  const o2 = orientation(a1, a2, b2);
  const o3 = orientation(b1, b2, a1);
  const o4 = orientation(b1, b2, a2);

  if (o1 * o2 < -eps && o3 * o4 < -eps) return true;
  if (Math.abs(o1) <= eps && onSegment(a1, a2, b1, eps)) return true;
  if (Math.abs(o2) <= eps && onSegment(a1, a2, b2, eps)) return true;
  if (Math.abs(o3) <= eps && onSegment(b1, b2, a1, eps)) return true;
  if (Math.abs(o4) <= eps && onSegment(b1, b2, a2, eps)) return true;
  return false;
}

export function hasSelfIntersection(points: Vec2[]): boolean {
  const n = points.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i += 1) {
    const a1 = points[i];
    const a2 = points[(i + 1) % n];
    for (let j = i + 2; j < n; j += 1) {
      // Skip adjacent edges (including closing edge)
      if (i === 0 && j === n - 1) continue;
      const b1 = points[j];
      const b2 = points[(j + 1) % n];
      if (segmentsIntersect(a1, a2, b1, b2)) return true;
    }
  }
  return false;
}

export function pointInPolygon(point: Vec2, polygon: Vec2[]): boolean {
  let inside = false;
  const [px, py] = point;
  const n = polygon.length;
  for (let i = 0, j = n - 1; i < n; j = i, i += 1) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    const intersects = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-18) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

export function computeBounds2d(points: Vec2[]): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}

export function buildCirclePoints(radius: number, segments: number, cx = 0, cy = 0): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i < segments; i += 1) {
    const theta = (i / segments) * Math.PI * 2;
    pts.push([cx + Math.cos(theta) * radius, cy + Math.sin(theta) * radius]);
  }
  return pts;
}

export function buildRectPoints(width: number, height: number, cx = 0, cy = 0): Vec2[] {
  const hw = width / 2;
  const hh = height / 2;
  return [
    [cx - hw, cy - hh],
    [cx + hw, cy - hh],
    [cx + hw, cy + hh],
    [cx - hw, cy + hh],
  ];
}

export function validateSimplePolygon(
  points: Vec2[],
  path: string,
  label: string,
  diagnostics: BgdDiagnostic[]
): boolean {
  if (points.length < 3) {
    diagnostics.push({
      code: 'PROFILE_TOO_FEW_POINTS',
      severity: 'error',
      category: 'semantic',
      path,
      message: `${label} must have at least 3 distinct vertices`,
    });
    return false;
  }

  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-6) {
      diagnostics.push({
        code: 'PROFILE_DEGENERATE_EDGE',
        severity: 'error',
        category: 'semantic',
        path: `${path}[${i}]`,
        message: `${label} contains a zero-length degenerate segment at vertex ${i}`,
      });
      return false;
    }
  }

  if (hasSelfIntersection(points)) {
    diagnostics.push({
      code: 'PROFILE_SELF_INTERSECTION',
      severity: 'error',
      category: 'semantic',
      path,
      message: `${label} self-intersects; closed profiles must be simple polygons`,
    });
    return false;
  }

  const area = Math.abs(signedPolygonArea(points));
  if (area < 1e-4) {
    diagnostics.push({
      code: 'PROFILE_ZERO_AREA',
      severity: 'error',
      category: 'semantic',
      path,
      message: `${label} has zero or degenerate area (${area.toFixed(6)} mm²)`,
    });
    return false;
  }

  return true;
}

export function validateHoleInsideOuter(
  hole: Vec2[],
  outer: Vec2[],
  path: string,
  diagnostics: BgdDiagnostic[]
): boolean {
  for (let i = 0; i < hole.length; i += 1) {
    if (!pointInPolygon(hole[i], outer)) {
      diagnostics.push({
        code: 'PROFILE_HOLE_OUTSIDE',
        severity: 'error',
        category: 'semantic',
        path: `${path}[${i}]`,
        message: `Profile hole vertex ${i} lies outside or on the outer contour`,
      });
      return false;
    }
  }
  for (let i = 0; i < hole.length; i += 1) {
    const h1 = hole[i];
    const h2 = hole[(i + 1) % hole.length];
    for (let j = 0; j < outer.length; j += 1) {
      const o1 = outer[j];
      const o2 = outer[(j + 1) % outer.length];
      if (segmentsIntersect(h1, h2, o1, o2)) {
        diagnostics.push({
          code: 'PROFILE_HOLE_INTERSECTS_OUTER',
          severity: 'error',
          category: 'semantic',
          path,
          message: 'Profile hole intersects the outer boundary',
        });
        return false;
      }
    }
  }
  return true;
}
