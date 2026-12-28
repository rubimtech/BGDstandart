import type {
  ComponentDomain,
  DimensionsMm,
  NodeParamBinding,
  ParametricGeometrySchema,
  ParametricParameterDef,
  Primitive3DNode,
} from './library-types';
import type { CadAnchorCandidate } from './cad-converter';

export interface ExtractableMeshPart {
  name: string;
  colorHex: string;
  materialKey: string;
  positionsMm: number[];
  indices: number[];
  bounds: {
    min: [number, number, number];
    max: [number, number, number];
  };
}

export interface FeatureExtractionSummary {
  boxes: number;
  cylinders: number;
  cones: number;
  hexPrisms: number;
  extrusions: number;
  holesExtracted: number;
  parametersGenerated: number;
}

export interface FeatureExtractionOutput {
  nodes: Primitive3DNode[];
  parametricSchema: ParametricGeometrySchema;
  anchorCandidates: CadAnchorCandidate[];
  summary: FeatureExtractionSummary;
}

type AxisIdx = 0 | 1 | 2;
type AxisName = 'x' | 'y' | 'z';
type Vec3 = [number, number, number];
type Vec2 = [number, number];

interface WeldedMesh {
  verts: Vec3[];
  tris: [number, number, number][];
  triNormals: Vec3[];
  triAreas: number[];
  totalArea: number;
  signedVolume: number;
  min: Vec3;
  max: Vec3;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function sanitizeIdent(raw: string, fallback: string): string {
  const s = raw
    .trim()
    .replace(/[^a-zA-Z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return s || fallback;
}

function weldMesh(positionsMm: number[], indices: number[]): WeldedMesh {
  const keyToIdx = new Map<string, number>();
  const rawToWelded = new Int32Array(Math.floor(positionsMm.length / 3));
  const verts: Vec3[] = [];
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];

  const vertCount = Math.floor(positionsMm.length / 3);
  for (let i = 0; i < vertCount; i++) {
    const x = positionsMm[i * 3];
    const y = positionsMm[i * 3 + 1];
    const z = positionsMm[i * 3 + 2];
    if (x < min[0]) min[0] = x;
    if (x > max[0]) max[0] = x;
    if (y < min[1]) min[1] = y;
    if (y > max[1]) max[1] = y;
    if (z < min[2]) min[2] = z;
    if (z > max[2]) max[2] = z;

    // Сварка вершин в сетке 0.04 мм
    const key = `${Math.round(x * 25)},${Math.round(y * 25)},${Math.round(z * 25)}`;
    let idx = keyToIdx.get(key);
    if (idx === undefined) {
      idx = verts.length;
      keyToIdx.set(key, idx);
      verts.push([x, y, z]);
    }
    rawToWelded[i] = idx;
  }

  const tris: [number, number, number][] = [];
  const triNormals: Vec3[] = [];
  const triAreas: number[] = [];
  let totalArea = 0;
  let signedVolume = 0;

  const triCount = Math.floor(indices.length / 3);
  for (let t = 0; t < triCount; t++) {
    const i0 = rawToWelded[indices[t * 3]];
    const i1 = rawToWelded[indices[t * 3 + 1]];
    const i2 = rawToWelded[indices[t * 3 + 2]];
    if (i0 === undefined || i1 === undefined || i2 === undefined) continue;
    if (i0 === i1 || i1 === i2 || i2 === i0) continue;

    const a = verts[i0];
    const b = verts[i1];
    const c = verts[i2];
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];

    const cx = uy * vz - uz * vy;
    const cy = uz * vx - ux * vz;
    const cz = ux * vy - uy * vx;
    const len = Math.hypot(cx, cy, cz);
    if (len < 1e-8) continue;

    const area = 0.5 * len;
    tris.push([i0, i1, i2]);
    triNormals.push([cx / len, cy / len, cz / len]);
    triAreas.push(area);
    totalArea += area;

    // Объём со знаком через тетраэдр относительно (0,0,0)
    signedVolume +=
      (a[0] * (b[1] * c[2] - b[2] * c[1]) -
        a[1] * (b[0] * c[2] - b[2] * c[0]) +
        a[2] * (b[0] * c[1] - b[1] * c[0])) /
      6;
  }

  return {
    verts,
    tris,
    triNormals,
    triAreas,
    totalArea,
    signedVolume: Math.abs(signedVolume),
    min,
    max,
  };
}

function computeLockedPlanes(
  bMin: Vec3,
  bMax: Vec3,
  rootDims: DimensionsMm
): NonNullable<NodeParamBinding['lockedPlanes']> {
  const tol = 0.45;
  const hw = rootDims.width / 2;
  const hh = rootDims.height / 2;
  const d = rootDims.depth;
  const planes: NonNullable<NodeParamBinding['lockedPlanes']> = [];

  if (Math.abs(bMin[0] + hw) <= tol) planes.push('left');
  if (Math.abs(bMax[0] - hw) <= tol) planes.push('right');
  if (Math.abs((bMin[0] + bMax[0]) / 2) <= tol) planes.push('centerX');

  if (Math.abs(bMin[1]) <= tol) planes.push('back');
  if (Math.abs(bMax[1] - d) <= tol) planes.push('front');

  if (Math.abs(bMin[2] + hh) <= tol) planes.push('top');
  if (Math.abs(bMax[2] - hh) <= tol) planes.push('bottom');
  if (Math.abs((bMin[2] + bMax[2]) / 2) <= tol) planes.push('centerZ');

  return planes;
}

function buildExpr(valueMm: number, rootValueMm: number, rootParamName: string, partParamName: string): string {
  if (rootValueMm > 0.5 && Math.abs(valueMm - rootValueMm) <= 0.45) {
    return rootParamName;
  }
  const ratio = rootValueMm > 0.5 ? round3(valueMm / rootValueMm) : 1;
  if (ratio >= 0.08 && ratio <= 0.98) {
    return `${partParamName} /* или ${rootParamName} * ${ratio} */`;
  }
  return partParamName;
}

function buildNormalizedCenter(bMin: Vec3, bMax: Vec3, dims: DimensionsMm): [number, number, number] {
  const cx = (bMin[0] + bMax[0]) / 2;
  const cy = (bMin[1] + bMax[1]) / 2;
  const cz = (bMin[2] + bMax[2]) / 2;
  return [
    round3((cx + dims.width / 2) / Math.max(0.1, dims.width)),
    round3(cy / Math.max(0.1, dims.depth)),
    round3((cz + dims.height / 2) / Math.max(0.1, dims.height)),
  ];
}

function tryExtractBox(
  wm: WeldedMesh,
  part: ExtractableMeshPart,
  dims: DimensionsMm,
  partParamPrefix: string
): Primitive3DNode | null {
  const sx = wm.max[0] - wm.min[0];
  const sy = wm.max[1] - wm.min[1];
  const sz = wm.max[2] - wm.min[2];
  const boxVol = sx * sy * sz;
  if (boxVol <= 0.1 || wm.totalArea <= 0) return null;

  let axisAlignedArea = 0;
  for (let i = 0; i < wm.triNormals.length; i++) {
    const n = wm.triNormals[i];
    if (Math.max(Math.abs(n[0]), Math.abs(n[1]), Math.abs(n[2])) > 0.985) {
      axisAlignedArea += wm.triAreas[i];
    }
  }

  const alignedRatio = axisAlignedArea / wm.totalArea;
  const fillRatio = wm.signedVolume / boxVol;

  if (alignedRatio >= 0.93 && fillRatio >= 0.91) {
    const rx = Math.max(0.2, round2(sx));
    const ry = Math.max(0.2, round2(sy));
    const rz = Math.max(0.2, round2(sz));
    const cx = round2((wm.min[0] + wm.max[0]) / 2);
    const cy = round2((wm.min[1] + wm.max[1]) / 2);
    const cz = round2((wm.min[2] + wm.max[2]) / 2);

    return {
      type: 'box',
      name: part.name,
      material: part.materialKey,
      sizeMm: [rx, ry, rz],
      positionMm: [cx, cy, cz],
      paramBinding: {
        detectedKind: 'box',
        confidence: round2(Math.min(1, (alignedRatio + fillRatio) / 2)),
        lockedPlanes: computeLockedPlanes(wm.min, wm.max, dims),
        widthExpr: buildExpr(rx, dims.width, 'RuBIM_Width_mm', `${partParamPrefix}_W`),
        depthExpr: buildExpr(ry, dims.depth, 'RuBIM_Depth_mm', `${partParamPrefix}_D`),
        heightExpr: buildExpr(rz, dims.height, 'RuBIM_Height_mm', `${partParamPrefix}_H`),
        normalizedCenter: buildNormalizedCenter(wm.min, wm.max, dims),
      },
    };
  }
  return null;
}

function tryExtractCylinderOrHex(
  wm: WeldedMesh,
  part: ExtractableMeshPart,
  dims: DimensionsMm,
  partParamPrefix: string
): { node: Primitive3DNode; axis: AxisIdx; radiusMm: number; heightMm: number } | null {
  if (wm.verts.length < 6 || wm.totalArea <= 0) return null;

  const candidates: AxisIdx[] = [0, 1, 2];
  let best: {
    axis: AxisIdx;
    score: number;
    rTop: number;
    rBot: number;
    radialSegments: number;
    kind: 'cylinder' | 'cone' | 'hex_prism';
    heightMm: number;
    cu: number;
    cv: number;
    cAxis: number;
  } | null = null;

  for (const axis of candidates) {
    const uIdx: AxisIdx = axis === 0 ? 1 : 0;
    const vIdx: AxisIdx = axis === 2 ? 1 : 2;
    const minA = wm.min[axis];
    const maxA = wm.max[axis];
    const heightMm = maxA - minA;
    if (heightMm < 0.4) continue;

    const spanU = wm.max[uIdx] - wm.min[uIdx];
    const spanV = wm.max[vIdx] - wm.min[vIdx];
    const maxSpan = Math.max(spanU, spanV);
    const minSpan = Math.min(spanU, spanV);
    if (maxSpan < 0.6 || minSpan / maxSpan < 0.8) continue;

    const cu = (wm.min[uIdx] + wm.max[uIdx]) / 2;
    const cv = (wm.min[vIdx] + wm.max[vIdx]) / 2;

    // Проверяем нормали треугольников: торцы должны быть +-axis, стенки — перпендикулярны или конусные
    let capArea = 0;
    let sideArea = 0;
    const sideNormalBins = new Float64Array(72); // 5° бины для проверки 6-гранника
    const sideVertIndices = new Set<number>();

    for (let t = 0; t < wm.tris.length; t++) {
      const n = wm.triNormals[t];
      const area = wm.triAreas[t];
      const absNa = Math.abs(n[axis]);
      if (absNa > 0.92) {
        capArea += area;
      } else if (absNa < 0.68) {
        sideArea += area;
        const [i0, i1, i2] = wm.tris[t];
        sideVertIndices.add(i0);
        sideVertIndices.add(i1);
        sideVertIndices.add(i2);
        if (absNa < 0.22) {
          const ang = ((Math.atan2(n[vIdx], n[uIdx]) * 180) / Math.PI + 360) % 360;
          const bin = Math.floor(ang / 5) % 72;
          sideNormalBins[bin] += area;
        }
      }
    }

    if ((capArea + sideArea) / wm.totalArea < 0.82 || sideArea < 0.1 * wm.totalArea) continue;

    // Проверка углового охвата (не менее 6 из 8 секторов) и радиуса
    const octants = new Uint8Array(8);
    const samples: Array<{ a: number; r: number }> = [];
    for (const vi of sideVertIndices) {
      const p = wm.verts[vi];
      const du = p[uIdx] - cu;
      const dv = p[vIdx] - cv;
      const r = Math.hypot(du, dv);
      if (r < 0.15) continue;
      const ang = ((Math.atan2(dv, du) * 180) / Math.PI + 360) % 360;
      octants[Math.floor(ang / 45) % 8] = 1;
      samples.push({ a: p[axis], r });
    }
    if (samples.length < 6) continue;
    const coveredOctants = octants.reduce((s, v) => s + v, 0);
    if (coveredOctants < 6) continue;

    // Проверка на шестигранник (штуцер под ключ): 6 пиков нормалей через 60°
    let peakCount = 0;
    let peakArea = 0;
    const peakAngles: number[] = [];
    for (let b = 0; b < 72; b++) {
      if (sideNormalBins[b] > sideArea * 0.09) {
        // объединяем соседние бины
        const prev = (b + 71) % 72;
        if (sideNormalBins[prev] > sideNormalBins[b]) continue;
        const clusterArea =
          sideNormalBins[b] +
          (sideNormalBins[(b + 1) % 72] > sideArea * 0.04 ? sideNormalBins[(b + 1) % 72] : 0);
        peakCount++;
        peakArea += clusterArea;
        peakAngles.push(b * 5);
      }
    }

    let isHex = false;
    if (peakCount === 6 && peakArea >= sideArea * 0.85) {
      let spacingOk = true;
      for (let i = 0; i < 6; i++) {
        const diff = (peakAngles[(i + 1) % 6] - peakAngles[i] + 360) % 360;
        if (Math.abs(diff - 60) > 15) {
          spacingOk = false;
          break;
        }
      }
      isHex = spacingOk;
    }

    // Линейная аппроксимация радиуса вдоль оси r(a) = rBot + slope * (a - minA)
    const lowerR: number[] = [];
    const upperR: number[] = [];
    const allR: number[] = [];
    for (const s of samples) {
      allR.push(s.r);
      if (s.a <= minA + heightMm * 0.28) lowerR.push(s.r);
      if (s.a >= maxA - heightMm * 0.28) upperR.push(s.r);
    }

    const avg = (arr: number[]) => (arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
    const meanAll = avg(allR);
    if (meanAll < 0.4) continue;

    let rBot = lowerR.length >= 3 ? avg(lowerR) : meanAll;
    let rTop = upperR.length >= 3 ? avg(upperR) : meanAll;

    // Если это не шестигранник, проверяем отклонение от идеального линейного цилиндра/конуса
    let rmsErr = 0;
    for (const s of samples) {
      const t = (s.a - minA) / heightMm;
      const expectedR = rBot + (rTop - rBot) * t;
      rmsErr += (s.r - expectedR) ** 2;
    }
    rmsErr = Math.sqrt(rmsErr / samples.length);
    const relErr = rmsErr / meanAll;

    const maxAllowedErr = isHex ? 0.1 : 0.065;
    if (relErr > maxAllowedErr) continue;

    if (isHex) {
      const maxHexR = Math.max(...allR);
      rBot = maxHexR;
      rTop = maxHexR;
    } else if (Math.abs(rTop - rBot) / Math.max(rTop, rBot) < 0.07) {
      rTop = meanAll;
      rBot = meanAll;
    }

    const score = (capArea + sideArea) / wm.totalArea - relErr;
    const kind: 'cylinder' | 'cone' | 'hex_prism' = isHex
      ? 'hex_prism'
      : Math.abs(rTop - rBot) > 0.2
      ? 'cone'
      : 'cylinder';

    if (!best || score > best.score) {
      best = {
        axis,
        score,
        rTop: round2(rTop),
        rBot: round2(rBot),
        radialSegments: isHex ? 6 : 24,
        kind,
        heightMm: round2(heightMm),
        cu: round2(cu),
        cv: round2(cv),
        cAxis: round2((minA + maxA) / 2),
      };
    }
  }

  if (!best) return null;

  const positionMm: Vec3 =
    best.axis === 0
      ? [best.cAxis, best.cu, best.cv]
      : best.axis === 1
      ? [best.cu, best.cAxis, best.cv]
      : [best.cu, best.cv, best.cAxis];

  const rotationDeg: Vec3 | undefined =
    best.axis === 0 ? [0, 0, -90] : best.axis === 2 ? [90, 0, 0] : undefined;

  const avgR = round2((best.rTop + best.rBot) / 2);

  return {
    axis: best.axis,
    radiusMm: avgR,
    heightMm: best.heightMm,
    node: {
      type: 'cylinder',
      name: part.name,
      material: part.materialKey,
      radiusTopMm: best.rTop,
      radiusBottomMm: best.rBot,
      heightMm: best.heightMm,
      radialSegments: best.radialSegments,
      positionMm,
      rotationDeg,
      paramBinding: {
        detectedKind: best.kind,
        confidence: round2(Math.min(1, Math.max(0.5, best.score))),
        lockedPlanes: computeLockedPlanes(wm.min, wm.max, dims),
        radiusExpr: `${partParamPrefix}_R`,
        heightExpr:
          best.axis === 0
            ? buildExpr(best.heightMm, dims.width, 'RuBIM_Width_mm', `${partParamPrefix}_L`)
            : best.axis === 1
            ? buildExpr(best.heightMm, dims.depth, 'RuBIM_Depth_mm', `${partParamPrefix}_L`)
            : buildExpr(best.heightMm, dims.height, 'RuBIM_Height_mm', `${partParamPrefix}_L`),
        normalizedCenter: buildNormalizedCenter(wm.min, wm.max, dims),
      },
    },
  };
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

function pointInPolygon2D(pt: Vec2, poly: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    const intersect = yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function rdpOpen(pts: Vec2[], eps: number): Vec2[] {
  if (pts.length <= 2) return pts;
  const [x1, y1] = pts[0];
  const [x2, y2] = pts[pts.length - 1];
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);

  let maxDist = 0;
  let maxIdx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i];
    const dist =
      len < 1e-9 ? Math.hypot(px - x1, py - y1) : Math.abs(dy * px - dx * py + x2 * y1 - y2 * x1) / len;
    if (dist > maxDist) {
      maxDist = dist;
      maxIdx = i;
    }
  }

  if (maxDist > eps) {
    const left = rdpOpen(pts.slice(0, maxIdx + 1), eps);
    const right = rdpOpen(pts.slice(maxIdx), eps);
    return [...left.slice(0, -1), ...right];
  }
  return [pts[0], pts[pts.length - 1]];
}

function simplifyClosedLoop(pts: Vec2[], eps: number, maxVerts = 64): Vec2[] {
  if (pts.length <= 4) return pts.map(([u, v]) => [round2(u), round2(v)]);
  // Начинаем с самой удалённой от первой точки вершины, чтобы корректно разорвать цикл для RDP
  let farIdx = 1;
  let farDist = -1;
  for (let i = 1; i < pts.length; i++) {
    const d = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2;
    if (d > farDist) {
      farDist = d;
      farIdx = i;
    }
  }

  const h1 = rdpOpen([...pts.slice(0, farIdx + 1)], eps);
  const h2 = rdpOpen([...pts.slice(farIdx), pts[0]], eps);
  let merged = [...h1.slice(0, -1), ...h2.slice(0, -1)];

  // Если вершин всё ещё много, увеличиваем допуск
  let curEps = eps;
  while (merged.length > maxVerts && curEps < 2.0) {
    curEps *= 1.5;
    const p1 = rdpOpen(merged.slice(0, Math.floor(merged.length / 2) + 1), curEps);
    const p2 = rdpOpen([...merged.slice(Math.floor(merged.length / 2)), merged[0]], curEps);
    merged = [...p1.slice(0, -1), ...p2.slice(0, -1)];
  }

  return merged.map(([u, v]) => [round2(u), round2(v)]);
}

function sliceMeshAtPlane(
  wm: WeldedMesh,
  axis: AxisIdx,
  uIdx: AxisIdx,
  vIdx: AxisIdx,
  aPlaneRaw: number
): Array<{ outer: Vec2[]; holes: Vec2[][] }> {
  // Сдвигаем плоскость на микрошаг, если она попадает точно в вершину
  let aPlane = aPlaneRaw;
  for (let attempt = 0; attempt < 4; attempt++) {
    let hitVertex = false;
    for (const v of wm.verts) {
      if (Math.abs(v[axis] - aPlane) < 1e-4) {
        hitVertex = true;
        break;
      }
    }
    if (!hitVertex) break;
    aPlane += 1.7e-4 * (attempt + 1);
  }

  interface Seg2D {
    p1: Vec2;
    p2: Vec2;
    k1: string;
    k2: string;
  }

  const snapKey = (u: number, v: number) => `${Math.round(u * 20)},${Math.round(v * 20)}`;
  const segs: Seg2D[] = [];

  for (const [i0, i1, i2] of wm.tris) {
    const triVerts = [wm.verts[i0], wm.verts[i1], wm.verts[i2]];
    const d = [triVerts[0][axis] - aPlane, triVerts[1][axis] - aPlane, triVerts[2][axis] - aPlane];

    const crossings: Vec2[] = [];
    for (let e = 0; e < 3; e++) {
      const a = triVerts[e];
      const b = triVerts[(e + 1) % 3];
      const da = d[e];
      const db = d[(e + 1) % 3];
      if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
        const t = da / (da - db);
        crossings.push([a[uIdx] + (b[uIdx] - a[uIdx]) * t, a[vIdx] + (b[vIdx] - a[vIdx]) * t]);
      }
    }

    if (crossings.length === 2) {
      const [p1, p2] = crossings;
      if (Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) < 0.02) continue;
      const k1 = snapKey(p1[0], p1[1]);
      const k2 = snapKey(p2[0], p2[1]);
      if (k1 !== k2) {
        segs.push({ p1, p2, k1, k2 });
      }
    }
  }

  if (segs.length < 3) return [];

  // Граф смежности сегментов для сборки замкнутых контуров
  const adj = new Map<string, Array<{ segIdx: number; nextKey: string; pt: Vec2 }>>();
  const addAdj = (fromKey: string, toKey: string, segIdx: number, pt: Vec2) => {
    let arr = adj.get(fromKey);
    if (!arr) {
      arr = [];
      adj.set(fromKey, arr);
    }
    arr.push({ segIdx, nextKey: toKey, pt });
  };

  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    addAdj(s.k1, s.k2, i, s.p2);
    addAdj(s.k2, s.k1, i, s.p1);
  }

  const usedSeg = new Uint8Array(segs.length);
  const rawLoops: Vec2[][] = [];

  for (let i = 0; i < segs.length; i++) {
    if (usedSeg[i]) continue;
    usedSeg[i] = 1;
    const startKey = segs[i].k1;
    let curKey = segs[i].k2;
    const loop: Vec2[] = [segs[i].p1, segs[i].p2];

    let guard = 0;
    while (curKey !== startKey && guard < segs.length + 2) {
      guard++;
      const neighbors = adj.get(curKey);
      if (!neighbors) break;
      const next = neighbors.find((n) => !usedSeg[n.segIdx]);
      if (!next) break;
      usedSeg[next.segIdx] = 1;
      curKey = next.nextKey;
      if (curKey !== startKey) {
        loop.push(next.pt);
      }
    }

    if (curKey === startKey && loop.length >= 3) {
      const simplified = simplifyClosedLoop(loop, 0.14);
      if (simplified.length >= 3 && Math.abs(signedArea2D(simplified)) >= 0.4) {
        rawLoops.push(simplified);
      }
    }
  }

  if (rawLoops.length === 0) return [];

  // Сортируем от самого большого контура к меньшим и распределяем отверстия (holes)
  const sorted = rawLoops
    .map((pts) => ({ pts, area: Math.abs(signedArea2D(pts)) }))
    .sort((a, b) => b.area - a.area);

  const grouped: Array<{ outer: Vec2[]; outerArea: number; holes: Vec2[][] }> = [];
  for (const item of sorted) {
    // Проверяем, лежит ли центр/первая точка внутри уже добавленного внешнего контура
    const probe = item.pts[0];
    const parent = grouped.find(
      (g) => item.area < g.outerArea * 0.92 && pointInPolygon2D(probe, g.outer)
    );
    if (parent) {
      if (item.area >= 0.35) {
        parent.holes.push(item.pts);
      }
    } else {
      grouped.push({ outer: item.pts, outerArea: item.area, holes: [] });
    }
  }

  return grouped.map((g) => ({ outer: g.outer, holes: g.holes }));
}

function convexHull2D(pts: Vec2[]): Vec2[] {
  if (pts.length <= 3) return pts;
  const sorted = [...pts].sort((a, b) => (a[0] === b[0] ? a[1] - b[1] : a[0] - b[0]));
  const cross = (o: Vec2, a: Vec2, b: Vec2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

  const lower: Vec2[] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: Vec2[] = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return [...lower, ...upper];
}

function loopsEquivalent(a: Vec2[], b: Vec2[]): boolean {
  if (Math.abs(a.length - b.length) > 3) return false;
  const areaA = Math.abs(signedArea2D(a));
  const areaB = Math.abs(signedArea2D(b));
  if (Math.max(areaA, areaB) <= 0) return false;
  if (Math.abs(areaA - areaB) / Math.max(areaA, areaB) > 0.06) return false;

  const bbox = (pts: Vec2[]) => {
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
    return [minU, maxU, minV, maxV];
  };
  const ba = bbox(a);
  const bb = bbox(b);
  return (
    Math.abs(ba[0] - bb[0]) < 0.6 &&
    Math.abs(ba[1] - bb[1]) < 0.6 &&
    Math.abs(ba[2] - bb[2]) < 0.6 &&
    Math.abs(ba[3] - bb[3]) < 0.6
  );
}

function extractExtrusionsForPart(
  wm: WeldedMesh,
  part: ExtractableMeshPart,
  dims: DimensionsMm,
  domain: ComponentDomain,
  partParamPrefix: string
): { nodes: Primitive3DNode[]; holesCount: number } {
  const axes: AxisIdx[] = domain === 'electrical' ? [0, 1, 2] : [2, 1, 0];

  // Выбираем оптимальную ось выдавливания по сумме площадей торцевых и боковых граней
  let bestAxis: AxisIdx = axes[0];
  let bestScore = -1;
  let bestPlanarCapRatio = 0;

  for (const axis of axes) {
    let capArea = 0;
    let wallArea = 0;
    for (let t = 0; t < wm.triNormals.length; t++) {
      const absNa = Math.abs(wm.triNormals[t][axis]);
      if (absNa > 0.93) capArea += wm.triAreas[t];
      else if (absNa < 0.22) wallArea += wm.triAreas[t];
    }
    const score = (capArea + wallArea) / Math.max(1e-6, wm.totalArea);
    if (score > bestScore + 0.02) {
      bestScore = score;
      bestAxis = axis;
      bestPlanarCapRatio = capArea / Math.max(1e-6, wm.totalArea);
    }
  }

  // Для extrudeAxis ('x' | 'y' | 'z') задаём строго согласованную пару осей сечения:
  // 'x' -> [z, y], 'y' -> [x, z], 'z' -> [x, y]
  const axisName: AxisName = bestAxis === 0 ? 'x' : bestAxis === 1 ? 'y' : 'z';
  const uIdx: AxisIdx = bestAxis === 0 ? 2 : 0;
  const vIdx: AxisIdx = bestAxis === 1 ? 2 : 1;

  const aMin = wm.min[bestAxis];
  const aMax = wm.max[bestAxis];
  const totalSpan = aMax - aMin;
  if (totalSpan < 0.2) return { nodes: [], holesCount: 0 };

  // Находим плоские ступеньки вдоль оси выдавливания
  const capBins = new Map<number, number>();
  for (let t = 0; t < wm.tris.length; t++) {
    if (Math.abs(wm.triNormals[t][bestAxis]) > 0.93) {
      const aVal = wm.verts[wm.tris[t][0]][bestAxis];
      const key = Math.round(aVal * 4) / 4; // 0.25 мм
      capBins.set(key, (capBins.get(key) ?? 0) + wm.triAreas[t]);
    }
  }

  const significantLevels = [...capBins.entries()]
    .filter(([, area]) => area >= wm.totalArea * 0.015)
    .map(([val]) => val)
    .sort((a, b) => a - b);

  const mergedLevels: number[] = [aMin];
  for (const lvl of significantLevels) {
    if (lvl - mergedLevels[mergedLevels.length - 1] >= 0.45 && aMax - lvl >= 0.45) {
      mergedLevels.push(lvl);
    }
  }
  mergedLevels.push(aMax);

  // Ограничиваем число ступеней (до 4), чтобы не дробить скругления/фаски на десятки мелких слоёв
  let intervals: Array<{ a0: number; a1: number }> = [];
  if (mergedLevels.length - 1 > 4) {
    const stepCount = 3;
    for (let s = 0; s < stepCount; s++) {
      intervals.push({
        a0: aMin + (totalSpan * s) / stepCount,
        a1: aMin + (totalSpan * (s + 1)) / stepCount,
      });
    }
  } else {
    for (let i = 0; i + 1 < mergedLevels.length; i++) {
      intervals.push({ a0: mergedLevels[i], a1: mergedLevels[i + 1] });
    }
  }

  interface ExtractedSlab {
    a0: number;
    a1: number;
    outer: Vec2[];
    holes: Vec2[][];
    isExactSlice: boolean;
  }

  const rawSlabs: ExtractedSlab[] = [];
  for (const iv of intervals) {
    const aMid = (iv.a0 + iv.a1) / 2;
    const loops = sliceMeshAtPlane(wm, bestAxis, uIdx, vIdx, aMid);
    if (loops.length > 0) {
      for (const lp of loops) {
        rawSlabs.push({
          a0: iv.a0,
          a1: iv.a1,
          outer: lp.outer,
          holes: lp.holes,
          isExactSlice: true,
        });
      }
    } else {
      // Fallback: проекция вершин интервала в выпуклую оболочку 2D
      const pts2d: Vec2[] = [];
      for (const v of wm.verts) {
        if (v[bestAxis] >= iv.a0 - 0.1 && v[bestAxis] <= iv.a1 + 0.1) {
          pts2d.push([v[uIdx], v[vIdx]]);
        }
      }
      const hull = simplifyClosedLoop(convexHull2D(pts2d), 0.2);
      if (hull.length >= 3) {
        rawSlabs.push({
          a0: iv.a0,
          a1: iv.a1,
          outer: hull,
          holes: [],
          isExactSlice: false,
        });
      }
    }
  }

  // Объединяем соседние интервалы с одинаковым профилем (например, если плоская ступенька была внутренней перегородкой)
  const mergedSlabs: ExtractedSlab[] = [];
  for (const s of rawSlabs) {
    const prev = mergedSlabs[mergedSlabs.length - 1];
    if (
      prev &&
      Math.abs(prev.a1 - s.a0) < 0.1 &&
      prev.holes.length === s.holes.length &&
      loopsEquivalent(prev.outer, s.outer)
    ) {
      prev.a1 = s.a1;
    } else {
      mergedSlabs.push({ ...s });
    }
  }

  const nodes: Primitive3DNode[] = [];
  let holesCount = 0;

  for (let idx = 0; idx < mergedSlabs.length; idx++) {
    const slab = mergedSlabs[idx];
    const span = Math.max(0.2, round2(slab.a1 - slab.a0));
    const cAxis = round2((slab.a0 + slab.a1) / 2);

    // Центрируем 2D-эскиз вокруг (cu, cv) и задаём positionMm, чтобы при масштабировании в Revit профиль оставался привязан к центру
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (const [u, v] of slab.outer) {
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
    const cu = round2((minU + maxU) / 2);
    const cv = round2((minV + maxV) / 2);

    const localOuter: [number, number][] = slab.outer.map(([u, v]) => [round2(u - cu), round2(v - cv)]);
    const localHoles: [number, number][][] = slab.holes.map((h) =>
      h.map(([u, v]) => [round2(u - cu), round2(v - cv)])
    );
    holesCount += localHoles.length;

    const positionMm: Vec3 =
      bestAxis === 0 ? [cAxis, cv, cu] : bestAxis === 1 ? [cu, cAxis, cv] : [cu, cv, cAxis];

    const slabMin: Vec3 =
      bestAxis === 0
        ? [slab.a0, minV, minU]
        : bestAxis === 1
        ? [minU, slab.a0, minV]
        : [minU, minV, slab.a0];
    const slabMax: Vec3 =
      bestAxis === 0
        ? [slab.a1, maxV, maxU]
        : bestAxis === 1
        ? [maxU, slab.a1, maxV]
        : [maxU, maxV, slab.a1];

    const spanU = round2(maxU - minU);
    const spanV = round2(maxV - minV);

    const kind: NodeParamBinding['detectedKind'] = !slab.isExactSlice
      ? 'silhouette_extrusion'
      : mergedSlabs.length > 1
      ? 'stepped_extrusion'
      : 'extrusion';

    const suffix = mergedSlabs.length > 1 ? `_step_${idx + 1}` : '';
    const subPrefix = mergedSlabs.length > 1 ? `${partParamPrefix}_S${idx + 1}` : partParamPrefix;

    nodes.push({
      type: 'extrudeProfile',
      name: `${part.name}${suffix}`,
      material: part.materialKey,
      extrudeAxis: axisName,
      points: localOuter,
      ...(localHoles.length > 0 ? { holes: localHoles } : {}),
      widthMm: span,
      bevelMm: 0,
      positionMm,
      paramBinding: {
        detectedKind: kind,
        confidence: round2(
          Math.min(1, Math.max(0.45, slab.isExactSlice ? 0.65 + bestPlanarCapRatio * 0.35 : bestScore * 0.7))
        ),
        lockedPlanes: computeLockedPlanes(slabMin, slabMax, dims),
        widthExpr:
          bestAxis === 0
            ? buildExpr(span, dims.width, 'RuBIM_Width_mm', `${subPrefix}_ExtrudeW`)
            : buildExpr(spanU, dims.width, 'RuBIM_Width_mm', `${subPrefix}_W`),
        depthExpr:
          bestAxis === 1
            ? buildExpr(span, dims.depth, 'RuBIM_Depth_mm', `${subPrefix}_ExtrudeD`)
            : bestAxis === 0
            ? buildExpr(spanV, dims.depth, 'RuBIM_Depth_mm', `${subPrefix}_D`)
            : buildExpr(spanV, dims.depth, 'RuBIM_Depth_mm', `${subPrefix}_D`),
        heightExpr:
          bestAxis === 2
            ? buildExpr(span, dims.height, 'RuBIM_Height_mm', `${subPrefix}_ExtrudeH`)
            : bestAxis === 0
            ? buildExpr(spanU, dims.height, 'RuBIM_Height_mm', `${subPrefix}_H`)
            : buildExpr(spanV, dims.height, 'RuBIM_Height_mm', `${subPrefix}_H`),
        normalizedCenter: buildNormalizedCenter(slabMin, slabMax, dims),
      },
    });
  }

  return { nodes, holesCount };
}

export function extractParametricSpecFromMeshes(
  meshes: ExtractableMeshPart[],
  dims: DimensionsMm,
  domain: ComponentDomain,
  defaultInwardOffsetMm: number
): FeatureExtractionOutput {
  const nodes: Primitive3DNode[] = [];
  const parameters: ParametricParameterDef[] = [
    {
      name: 'RuBIM_Width_mm',
      label: 'Ширина общая (X)',
      valueType: 'length_mm',
      defaultValue: dims.width,
      isInstance: false,
      role: 'overall_dimension',
    },
    {
      name: 'RuBIM_Height_mm',
      label: 'Высота общая (Z)',
      valueType: 'length_mm',
      defaultValue: dims.height,
      isInstance: false,
      role: 'overall_dimension',
    },
    {
      name: 'RuBIM_Depth_mm',
      label: 'Глубина общая (Y)',
      valueType: 'length_mm',
      defaultValue: dims.depth,
      isInstance: false,
      role: 'overall_dimension',
    },
    {
      name: 'RuBIM_InwardOffset_mm',
      label: 'Базовый заход внутрь',
      valueType: 'length_mm',
      defaultValue: defaultInwardOffsetMm,
      isInstance: true,
      role: 'connector_inward',
    },
  ];

  const summary: FeatureExtractionSummary = {
    boxes: 0,
    cylinders: 0,
    cones: 0,
    hexPrisms: 0,
    extrusions: 0,
    holesExtracted: 0,
    parametersGenerated: 0,
  };

  const detectedPorts: Array<{
    nodeIndex: number;
    side: 'left' | 'right' | 'top' | 'bottom';
    pos3d: Vec3;
    radiusMm: number;
  }> = [];

  for (let idx = 0; idx < meshes.length; idx++) {
    const part = meshes[idx];
    const partPrefix = `Part_${idx + 1}_${sanitizeIdent(part.name, 'Solid').slice(0, 14)}`;
    const wm = weldMesh(part.positionsMm, part.indices);

    // 1. Сначала проверяем цилиндр / конус / 6-гранный штуцер
    const cylMatch = tryExtractCylinderOrHex(wm, part, dims, partPrefix);
    if (cylMatch) {
      const nodeIndex = nodes.length;
      nodes.push(cylMatch.node);
      if (cylMatch.node.type === 'cylinder') {
        if (cylMatch.node.paramBinding?.detectedKind === 'hex_prism') summary.hexPrisms++;
        else if (cylMatch.node.paramBinding?.detectedKind === 'cone') summary.cones++;
        else summary.cylinders++;

        // Добавляем параметр радиуса, если это существенная деталь
        if (cylMatch.radiusMm >= 2 && parameters.length < 28) {
          parameters.push({
            name: `${partPrefix}_R`,
            label: `Радиус ${part.name}`,
            valueType: 'length_mm',
            defaultValue: cylMatch.radiusMm,
            isInstance: false,
            role: 'part_dimension',
          });
        }

        // Проверяем, не выходит ли цилиндр/штуцер на внешнюю грань (кандидат в порт/коннектор)
        const tol = 1.5;
        const [px, py, pz] = cylMatch.node.positionMm;
        if (cylMatch.axis === 0 && Math.abs(wm.min[0] + dims.width / 2) <= tol) {
          detectedPorts.push({
            nodeIndex,
            side: 'left',
            pos3d: [round2(-dims.width / 2), py, pz],
            radiusMm: cylMatch.radiusMm,
          });
        } else if (cylMatch.axis === 0 && Math.abs(wm.max[0] - dims.width / 2) <= tol) {
          detectedPorts.push({
            nodeIndex,
            side: 'right',
            pos3d: [round2(dims.width / 2), py, pz],
            radiusMm: cylMatch.radiusMm,
          });
        } else if (cylMatch.axis === 2 && Math.abs(wm.min[2] + dims.height / 2) <= tol) {
          detectedPorts.push({
            nodeIndex,
            side: 'top',
            pos3d: [px, py, round2(-dims.height / 2)],
            radiusMm: cylMatch.radiusMm,
          });
        } else if (cylMatch.axis === 2 && Math.abs(wm.max[2] - dims.height / 2) <= tol) {
          detectedPorts.push({
            nodeIndex,
            side: 'bottom',
            pos3d: [px, py, round2(dims.height / 2)],
            radiusMm: cylMatch.radiusMm,
          });
        }
      }
      continue;
    }

    // 2. Затем проверяем чистый параллелепипед
    const boxMatch = tryExtractBox(wm, part, dims, partPrefix);
    if (boxMatch) {
      nodes.push(boxMatch);
      summary.boxes++;
      continue;
    }

    // 3. Иначе извлекаем 2D-сечения выдавливания (с отверстиями) вдоль главной оси
    const extRes = extractExtrusionsForPart(wm, part, dims, domain, partPrefix);
    if (extRes.nodes.length > 0) {
      nodes.push(...extRes.nodes);
      summary.extrusions += extRes.nodes.length;
      summary.holesExtracted += extRes.holesCount;
      continue;
    }

    // 4. Резервный габаритный бокс, если сетка вырождена
    const sx = Math.max(0.2, round2(wm.max[0] - wm.min[0]));
    const sy = Math.max(0.2, round2(wm.max[1] - wm.min[1]));
    const sz = Math.max(0.2, round2(wm.max[2] - wm.min[2]));
    nodes.push({
      type: 'box',
      name: part.name,
      material: part.materialKey,
      sizeMm: [sx, sy, sz],
      positionMm: [
        round2((wm.min[0] + wm.max[0]) / 2),
        round2((wm.min[1] + wm.max[1]) / 2),
        round2((wm.min[2] + wm.max[2]) / 2),
      ],
      paramBinding: {
        detectedKind: 'box',
        confidence: 0.35,
        lockedPlanes: computeLockedPlanes(wm.min, wm.max, dims),
        normalizedCenter: buildNormalizedCenter(wm.min, wm.max, dims),
      },
    });
    summary.boxes++;
  }

  // Формируем anchorCandidates из реально обнаруженных выступающих портов (или типовые грани)
  const anchorCandidates: CadAnchorCandidate[] = [];
  const usedSides = new Set<string>();
  const isHyd = domain === 'hydraulic';

  for (const port of detectedPorts) {
    if (usedSides.has(port.side)) continue;
    usedSides.add(port.side);

    const id =
      port.side === 'left'
        ? isHyd
          ? 'PORT_LEFT'
          : 'CONN_LEFT'
        : port.side === 'right'
        ? isHyd
          ? 'PORT_RIGHT'
          : 'CONN_RIGHT'
        : port.side === 'top'
        ? isHyd
          ? 'PORT_TOP'
          : 'CONN_TOP'
        : isHyd
        ? 'PORT_BOTTOM'
        : 'CONN_BOTTOM';

    const dir3d =
      port.side === 'left'
        ? { dx: -1, dy: 0, dz: 0 }
        : port.side === 'right'
        ? { dx: 1, dy: 0, dz: 0 }
        : port.side === 'top'
        ? { dx: 0, dy: 0, dz: -1 }
        : { dx: 0, dy: 0, dz: 1 };

    const dir2d =
      port.side === 'left'
        ? { dx: -1, dy: 0 }
        : port.side === 'right'
        ? { dx: 1, dy: 0 }
        : port.side === 'top'
        ? { dx: 0, dy: -1 }
        : { dx: 0, dy: 1 };

    const x2d = round2(port.pos3d[0] + dims.width / 2);
    const y2d = round2(port.pos3d[2] + dims.height / 2);

    anchorCandidates.push({
      id,
      reason: `Распознан цилиндр/штуцер Ø${round2(port.radiusMm * 2)} мм на грани (${port.side})`,
      side: port.side,
      suggestedConnectorKind: isHyd ? 'pipe' : 'electrical',
      pos2d: { x: x2d, y: y2d, side: port.side, direction: dir2d },
      pos3d: { x: port.pos3d[0], y: port.pos3d[1], z: port.pos3d[2], side: port.side, direction: dir3d },
      inwardOffsetMm: defaultInwardOffsetMm,
      radiusOrDnHintMm: round2(port.radiusMm * 2),
    });

    // Привязываем узел к ID коннектора
    const targetNode = nodes[port.nodeIndex];
    if (targetNode && targetNode.type !== 'faceLabel' && targetNode.paramBinding) {
      targetNode.paramBinding.linkedConnectorId = id;
    }
  }

  if (anchorCandidates.length === 0) {
    const pipeAxisY = isHyd ? round2(dims.depth * 0.25) : round2(dims.depth * 0.42);
    anchorCandidates.push(
      {
        id: isHyd ? 'PORT_LEFT' : 'CONN_LEFT',
        reason: 'Крайняя левая грань (-W/2)',
        side: 'left',
        suggestedConnectorKind: isHyd ? 'pipe' : 'electrical',
        pos2d: { x: 0, y: round2(dims.height / 2), side: 'left', direction: { dx: -1, dy: 0 } },
        pos3d: { x: round2(-dims.width / 2), y: pipeAxisY, z: 0, side: 'left', direction: { dx: -1, dy: 0, dz: 0 } },
        inwardOffsetMm: defaultInwardOffsetMm,
      },
      {
        id: isHyd ? 'PORT_RIGHT' : 'CONN_RIGHT',
        reason: 'Крайняя правая грань (+W/2)',
        side: 'right',
        suggestedConnectorKind: isHyd ? 'pipe' : 'electrical',
        pos2d: { x: dims.width, y: round2(dims.height / 2), side: 'right', direction: { dx: 1, dy: 0 } },
        pos3d: { x: round2(dims.width / 2), y: pipeAxisY, z: 0, side: 'right', direction: { dx: 1, dy: 0, dz: 0 } },
        inwardOffsetMm: defaultInwardOffsetMm,
      },
      {
        id: isHyd ? 'PORT_TOP' : 'CONN_TOP',
        reason: 'Верхняя грань (-H/2)',
        side: 'top',
        suggestedConnectorKind: isHyd ? 'pipe' : 'electrical',
        pos2d: { x: round2(dims.width / 2), y: 0, side: 'top', direction: { dx: 0, dy: -1 } },
        pos3d: { x: 0, y: pipeAxisY, z: round2(-dims.height / 2), side: 'top', direction: { dx: 0, dy: 0, dz: -1 } },
        inwardOffsetMm: defaultInwardOffsetMm,
      }
    );
  }

  summary.parametersGenerated = parameters.length;

  const parametricSchema: ParametricGeometrySchema = {
    version: 1,
    referencePlanes: {
      leftX: round2(-dims.width / 2),
      centerX: 0,
      rightX: round2(dims.width / 2),
      backY: 0,
      frontY: dims.depth,
      topZ: round2(-dims.height / 2),
      centerZ: 0,
      bottomZ: round2(dims.height / 2),
    },
    parameters,
  };

  return {
    nodes,
    parametricSchema,
    anchorCandidates,
    summary,
  };
}
