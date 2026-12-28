import type { Geometry3DSpec, Primitive3DNode } from './library-types';

export const REVIT_MIN_CURVE_MM = 0.85; // Безопасный порог выше внутреннего лимита Revit ~0.79375 мм (1/32")

export interface RevitSanitizationReport {
  minCurveToleranceMm: number;
  originalNodesCount: number;
  revitNodesCount: number;
  simplifiedLoopsCount: number;
  mergedShortVerticesCount: number;
  droppedMicroHolesCount: number;
  clampedDimensionsCount: number;
  droppedMicroNodesCount: number;
  notes: string[];
}

type Vec2 = [number, number];

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function signedArea2D(pts: Vec2[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    a += x0 * y1 - x1 * y0;
  }
  return a / 2;
}

function dist2D(a: Vec2, b: Vec2): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

/**
 * Упрощает замкнутый или открытый контур так, чтобы КАЖДЫЙ сегмент имел длину >= minLenMm (по умолчанию 0.85 мм).
 * При слиянии короткого ребра приоритетно сохраняется точка, лежащая на габарите или формирующая более острый угол.
 */
export function simplifyPointsForRevit(
  rawPoints: [number, number][],
  closed: boolean,
  minLenMm = REVIT_MIN_CURVE_MM
): {
  points: [number, number][];
  mergedCount: number;
  usedFallbackBox: boolean;
} {
  if (!Array.isArray(rawPoints) || rawPoints.length < (closed ? 3 : 2)) {
    return { points: [], mergedCount: 0, usedFallbackBox: false };
  }

  const pts: Vec2[] = rawPoints.map(([u, v]) => [u, v]);
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (const [u, v] of pts) {
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }

  const isExtreme = (p: Vec2) =>
    Math.abs(p[0] - minU) < 0.05 ||
    Math.abs(p[0] - maxU) < 0.05 ||
    Math.abs(p[1] - minV) < 0.05 ||
    Math.abs(p[1] - maxV) < 0.05;

  let mergedCount = 0;

  if (closed && pts.length > 3 && dist2D(pts[0], pts[pts.length - 1]) < 0.02) {
    pts.pop();
  }

  const minVerts = closed ? 3 : 2;
  while (pts.length > minVerts) {
    const edgeCount = closed ? pts.length : pts.length - 1;
    let shortestIdx = -1;
    let shortestLen = minLenMm;

    for (let i = 0; i < edgeCount; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const d = dist2D(a, b);
      if (d < shortestLen) {
        shortestLen = d;
        shortestIdx = i;
      }
    }

    if (shortestIdx === -1) break;

    const iA = shortestIdx;
    const iB = (shortestIdx + 1) % pts.length;
    const pA = pts[iA];
    const pB = pts[iB];

    let kept: Vec2;
    if (isExtreme(pA) && !isExtreme(pB)) kept = pA;
    else if (isExtreme(pB) && !isExtreme(pA)) kept = pB;
    else kept = [(pA[0] + pB[0]) / 2, (pA[1] + pB[1]) / 2];

    pts[iA] = kept;
    pts.splice(iB, 1);
    mergedCount++;
  }

  if (closed) {
    let validEdges = pts.length >= 3;
    if (validEdges) {
      for (let i = 0; i < pts.length; i++) {
        if (dist2D(pts[i], pts[(i + 1) % pts.length]) < minLenMm) {
          validEdges = false;
          break;
        }
      }
    }
    const area = Math.abs(signedArea2D(pts));
    const spanU = maxU - minU;
    const spanV = maxV - minV;

    if (!validEdges || area < minLenMm * minLenMm * 0.8) {
      if (spanU >= minLenMm && spanV >= minLenMm) {
        return {
          points: [
            [round2(minU), round2(minV)],
            [round2(maxU), round2(minV)],
            [round2(maxU), round2(maxV)],
            [round2(minU), round2(maxV)],
          ],
          mergedCount: mergedCount + 1,
          usedFallbackBox: true,
        };
      }
      return { points: [], mergedCount, usedFallbackBox: false };
    }
  } else {
    if (pts.length === 2 && dist2D(pts[0], pts[1]) < minLenMm) {
      return { points: [], mergedCount: mergedCount + 1, usedFallbackBox: false };
    }
  }

  return {
    points: pts.map(([u, v]) => [round2(u), round2(v)]),
    mergedCount,
    usedFallbackBox: false,
  };
}

export function sanitizeGeometry3DForRevit(
  rawSpec: Geometry3DSpec,
  minLenMm = REVIT_MIN_CURVE_MM
): { spec: Geometry3DSpec; report: RevitSanitizationReport } {
  const report: RevitSanitizationReport = {
    minCurveToleranceMm: minLenMm,
    originalNodesCount: rawSpec.nodes?.length ?? 0,
    revitNodesCount: 0,
    simplifiedLoopsCount: 0,
    mergedShortVerticesCount: 0,
    droppedMicroHolesCount: 0,
    clampedDimensionsCount: 0,
    droppedMicroNodesCount: 0,
    notes: [],
  };

  const outNodes: Primitive3DNode[] = [];

  for (const node of rawSpec.nodes ?? []) {
    if (node.type === 'faceLabel') {
      outNodes.push({ ...node });
      continue;
    }

    if (node.type === 'box') {
      const [sx, sy, sz] = node.sizeMm;
      if (sx < 0.35 && sy < 0.35 && sz < 0.35) {
        report.droppedMicroNodesCount++;
        continue;
      }
      let clamped = false;
      const nx = sx < minLenMm ? ((clamped = true), round2(Math.max(0.9, minLenMm))) : round2(sx);
      const ny = sy < minLenMm ? ((clamped = true), round2(Math.max(0.9, minLenMm))) : round2(sy);
      const nz = sz < minLenMm ? ((clamped = true), round2(Math.max(0.9, minLenMm))) : round2(sz);
      if (clamped) report.clampedDimensionsCount++;

      outNodes.push({
        ...node,
        sizeMm: [nx, ny, nz],
      });
      continue;
    }

    if (node.type === 'cylinder') {
      const isHex = (node.radialSegments ?? 20) === 6;
      const minRadius = isHex ? 0.9 : 0.85;
      if (node.heightMm < 0.35 && node.radiusTopMm < 0.35 && node.radiusBottomMm < 0.35) {
        report.droppedMicroNodesCount++;
        continue;
      }

      let clamped = false;
      const h =
        node.heightMm < minLenMm
          ? ((clamped = true), round2(Math.max(0.9, minLenMm)))
          : round2(node.heightMm);
      let rTop =
        node.radiusTopMm < minRadius
          ? ((clamped = true), round2(minRadius))
          : round2(node.radiusTopMm);
      let rBot =
        node.radiusBottomMm < minRadius
          ? ((clamped = true), round2(minRadius))
          : round2(node.radiusBottomMm);

      if (Math.abs(rTop - rBot) > 0 && Math.abs(rTop - rBot) < 0.25) {
        const avg = round2((rTop + rBot) / 2);
        rTop = avg;
        rBot = avg;
        clamped = true;
      }

      if (clamped) report.clampedDimensionsCount++;

      outNodes.push({
        ...node,
        radiusTopMm: rTop,
        radiusBottomMm: rBot,
        heightMm: h,
      });
      continue;
    }

    if (node.type === 'extrudeProfile') {
      if (node.widthMm < 0.35) {
        report.droppedMicroNodesCount++;
        continue;
      }
      let widthMm = round2(node.widthMm);
      if (widthMm < minLenMm) {
        widthMm = round2(Math.max(0.9, minLenMm));
        report.clampedDimensionsCount++;
      }

      const outer = simplifyPointsForRevit(node.points, true, minLenMm);
      if (outer.mergedCount > 0 || outer.usedFallbackBox) {
        report.simplifiedLoopsCount++;
        report.mergedShortVerticesCount += outer.mergedCount;
      }
      if (outer.points.length < 3) {
        report.droppedMicroNodesCount++;
        continue;
      }

      const cleanHoles: [number, number][][] = [];
      for (const hPts of node.holes ?? []) {
        const hole = simplifyPointsForRevit(hPts, true, minLenMm);
        if (hole.points.length >= 3 && !hole.usedFallbackBox) {
          cleanHoles.push(hole.points);
          if (hole.mergedCount > 0) {
            report.simplifiedLoopsCount++;
            report.mergedShortVerticesCount += hole.mergedCount;
          }
        } else {
          report.droppedMicroHolesCount++;
        }
      }

      outNodes.push({
        ...node,
        points: outer.points,
        ...(cleanHoles.length > 0 ? { holes: cleanHoles } : { holes: undefined }),
        widthMm,
        bevelMm: 0,
      });
    }
  }

  report.revitNodesCount = outNodes.length;

  if (report.simplifiedLoopsCount > 0) {
    report.notes.push(
      `Упрощено 2D-контуров для Revit (>= ${minLenMm} мм): ${report.simplifiedLoopsCount}, объединено коротких вершин: ${report.mergedShortVerticesCount}.`
    );
  }
  if (report.clampedDimensionsCount > 0) {
    report.notes.push(
      `Увеличены до минимума ${minLenMm} мм тонкие элементы (${report.clampedDimensionsCount} шт.), чтобы исключить ShortCurveTolerance в Revit.`
    );
  }
  if (report.droppedMicroHolesCount > 0 || report.droppedMicroNodesCount > 0) {
    report.notes.push(
      `Отброшены микро-отверстия (${report.droppedMicroHolesCount}) и микро-детали (${report.droppedMicroNodesCount}) меньше порога Revit.`
    );
  }
  if (report.notes.length === 0) {
    report.notes.push(`Все кривые и толщины уже соответствуют ограничению Revit (>= ${minLenMm} мм).`);
  }

  return {
    spec: {
      ...rawSpec,
      nodes: outNodes,
    },
    report,
  };
}

export interface RevitDiffEdgeOverlay {
  nodeName: string;
  p1Mm: [number, number, number];
  p2Mm: [number, number, number];
  lengthMm: number;
  isHole?: boolean;
}

export interface RevitDiffBoxOverlay {
  nodeName: string;
  severity: 'dropped' | 'clamped';
  centerMm: [number, number, number];
  sizeMm: [number, number, number];
  rotationDeg?: [number, number, number];
  reason: string;
}

export interface RevitDiffOverlayData {
  minCurveToleranceMm: number;
  shortEdges: RevitDiffEdgeOverlay[];
  boxMarkers: RevitDiffBoxOverlay[];
  totalIssues: number;
}

function mapExtrudeUvTo3dMm(
  uMm: number,
  vMm: number,
  extrudeOffsetMm: number,
  extrudeAxis?: 'x' | 'y' | 'z',
  posMm?: [number, number, number]
): [number, number, number] {
  const ox = posMm?.[0] ?? 0;
  const oy = posMm?.[1] ?? 0;
  const oz = posMm?.[2] ?? 0;
  if (extrudeAxis === 'y') {
    return [uMm + ox, extrudeOffsetMm + oy, vMm + oz];
  }
  if (extrudeAxis === 'z') {
    return [uMm + ox, vMm + oy, extrudeOffsetMm + oz];
  }
  if (extrudeAxis === 'x') {
    return [extrudeOffsetMm + ox, vMm + oy, uMm + oz];
  }
  // Default (DIN profile without extrudeAxis)
  return [extrudeOffsetMm + ox, vMm + oy, -uMm + oz];
}

/**
 * Вычисляет точные 3D-координаты проблемных рёбер (< minLenMm) и сжимаемых/отбрасываемых узлов
 * для наглядной подсветки диффа Revit ShortCurveTolerance поверх 3D-модели.
 */
export function inspectRevitDiffOverlays(
  rawSpec: Geometry3DSpec,
  minLenMm = REVIT_MIN_CURVE_MM
): RevitDiffOverlayData {
  const shortEdges: RevitDiffEdgeOverlay[] = [];
  const boxMarkers: RevitDiffBoxOverlay[] = [];

  for (const node of rawSpec.nodes ?? []) {
    if (node.type === 'faceLabel') continue;

    if (node.type === 'box') {
      const [sx, sy, sz] = node.sizeMm;
      const nodeName = node.name || 'box';
      if (sx < 0.35 && sy < 0.35 && sz < 0.35) {
        boxMarkers.push({
          nodeName,
          severity: 'dropped',
          centerMm: node.positionMm,
          sizeMm: [Math.max(1.2, sx), Math.max(1.2, sy), Math.max(1.2, sz)],
          rotationDeg: node.rotationDeg,
          reason: `Микро-бокс ${round2(sx)}×${round2(sy)}×${round2(sz)} мм (< 0.35 мм) будет удалён`,
        });
      } else if (sx < minLenMm || sy < minLenMm || sz < minLenMm) {
        boxMarkers.push({
          nodeName,
          severity: 'clamped',
          centerMm: node.positionMm,
          sizeMm: [Math.max(0.8, sx), Math.max(0.8, sy), Math.max(0.8, sz)],
          rotationDeg: node.rotationDeg,
          reason: `Грань < ${minLenMm} мм (${round2(Math.min(sx, sy, sz))} мм) будет увеличена`,
        });
      }
      continue;
    }

    if (node.type === 'cylinder') {
      const isHex = (node.radialSegments ?? 20) === 6;
      const minRadius = isHex ? 0.9 : 0.85;
      const nodeName = node.name || 'cylinder';
      const maxR = Math.max(node.radiusTopMm, node.radiusBottomMm, 0.8);
      if (node.heightMm < 0.35 && node.radiusTopMm < 0.35 && node.radiusBottomMm < 0.35) {
        boxMarkers.push({
          nodeName,
          severity: 'dropped',
          centerMm: node.positionMm,
          sizeMm: [maxR * 2, Math.max(1.2, node.heightMm), maxR * 2],
          rotationDeg: node.rotationDeg,
          reason: `Микро-цилиндр < 0.35 мм будет удалён`,
        });
      } else if (
        node.heightMm < minLenMm ||
        node.radiusTopMm < minRadius ||
        node.radiusBottomMm < minRadius
      ) {
        boxMarkers.push({
          nodeName,
          severity: 'clamped',
          centerMm: node.positionMm,
          sizeMm: [maxR * 2, Math.max(0.9, node.heightMm), maxR * 2],
          rotationDeg: node.rotationDeg,
          reason: `Радиус/высота < ${minRadius} мм будет увеличена для Revit`,
        });
      }
      continue;
    }

    if (node.type === 'extrudeProfile') {
      const nodeName = node.name || 'extrudeProfile';
      const halfW = node.widthMm / 2;

      const scanLoop = (pts: [number, number][], isHole: boolean) => {
        if (!Array.isArray(pts) || pts.length < 3) return;
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % pts.length];
          const len = dist2D(a, b);
          if (len > 0.001 && len < minLenMm) {
            shortEdges.push({
              nodeName,
              p1Mm: mapExtrudeUvTo3dMm(a[0], a[1], halfW, node.extrudeAxis, node.positionMm),
              p2Mm: mapExtrudeUvTo3dMm(b[0], b[1], halfW, node.extrudeAxis, node.positionMm),
              lengthMm: round2(len),
              isHole,
            });
            shortEdges.push({
              nodeName,
              p1Mm: mapExtrudeUvTo3dMm(a[0], a[1], -halfW, node.extrudeAxis, node.positionMm),
              p2Mm: mapExtrudeUvTo3dMm(b[0], b[1], -halfW, node.extrudeAxis, node.positionMm),
              lengthMm: round2(len),
              isHole,
            });
          }
        }
      };

      scanLoop(node.points, false);
      for (const h of node.holes ?? []) {
        scanLoop(h, true);
      }

      if (node.widthMm < minLenMm && node.points.length >= 3) {
        let minU = Infinity;
        let maxU = -Infinity;
        let minV = Infinity;
        let maxV = -Infinity;
        for (const [u, v] of node.points) {
          if (u < minU) minU = u;
          if (u > maxU) maxU = u;
          if (v < minV) minV = v;
          if (v > maxV) maxV = v;
        }
        const centerPt = mapExtrudeUvTo3dMm(
          (minU + maxU) / 2,
          (minV + maxV) / 2,
          0,
          node.extrudeAxis,
          node.positionMm
        );
        const spanU = Math.max(1, maxU - minU);
        const spanV = Math.max(1, maxV - minV);
        const wSpan = Math.max(0.8, node.widthMm);
        const sizeMm: [number, number, number] =
          node.extrudeAxis === 'y'
            ? [spanU, wSpan, spanV]
            : node.extrudeAxis === 'z'
            ? [spanU, spanV, wSpan]
            : [wSpan, spanV, spanU];
        boxMarkers.push({
          nodeName,
          severity: node.widthMm < 0.35 ? 'dropped' : 'clamped',
          centerMm: centerPt,
          sizeMm,
          reason:
            node.widthMm < 0.35
              ? `Толщина выдавливания ${round2(node.widthMm)} мм (< 0.35 мм) отбросится`
              : `Толщина выдавливания ${round2(node.widthMm)} мм (< ${minLenMm} мм) будет увеличена`,
        });
      }
    }
  }

  return {
    minCurveToleranceMm: minLenMm,
    shortEdges,
    boxMarkers,
    totalIssues: Math.ceil(shortEdges.length / 2) + boxMarkers.length,
  };
}

