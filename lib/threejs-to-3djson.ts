import * as THREE from 'three';
import type {
  ComponentMeta,
  DimensionsMm,
  Geometry3DSpec,
  Material3DDef,
  NodeParamBinding,
  ParametricGeometrySchema,
  Primitive3DNode,
} from './library-types';
import { REVIT_MIN_CURVE_MM, simplifyPointsForRevit } from './revit-geometry-sanitizer';

export interface ThreeJsConvertOptions {
  code: string;
  meta?: ComponentMeta;
  minCurveMm?: number;
}

export interface ThreeJsConvertResult {
  spec: Geometry3DSpec;
  stats: {
    sourceMeshes: number;
    outputNodes: number;
    droppedMicroMeshes: number;
    droppedOccludedMeshes: number;
    mergedConcentricCylinders: number;
    clampedThinParts: number;
  };
}

interface RecordedCanvas {
  width: number;
  height: number;
  bgHex: string | null;
  texts: string[];
  accentHex: string | null;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function clampColorHex(input: unknown, fallback = '#f1f5f9'): string {
  if (typeof input === 'string') {
    const s = input.trim();
    if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase();
    if (/^#[0-9a-f]{3}$/i.test(s)) {
      return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toLowerCase();
    }
    const rgb = s.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (rgb) {
      const toHex = (v: string) => Math.max(0, Math.min(255, Number(v))).toString(16).padStart(2, '0');
      return `#${toHex(rgb[1])}${toHex(rgb[2])}${toHex(rgb[3])}`;
    }
  }
  return fallback;
}

function hexBrightness(hex: string): number {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return (r * 299 + g * 587 + b * 114) / 1000;
}

function hexSaturation(hex: string): number {
  const clean = hex.replace('#', '');
  const r = (parseInt(clean.slice(0, 2), 16) || 0) / 255;
  const g = (parseInt(clean.slice(2, 4), 16) || 0) / 255;
  const b = (parseInt(clean.slice(4, 6), 16) || 0) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max - min;
}

function createCanvasStub(registry: WeakMap<object, RecordedCanvas>) {
  return () => {
    const rec: RecordedCanvas = {
      width: 256,
      height: 256,
      bgHex: null,
      texts: [],
      accentHex: null,
    };
    let fillStyle: unknown = '#f4f6f8';
    let strokeStyle: unknown = '#334155';

    const ctx = {
      get fillStyle() {
        return fillStyle;
      },
      set fillStyle(val: unknown) {
        fillStyle = val;
      },
      get strokeStyle() {
        return strokeStyle;
      },
      set strokeStyle(val: unknown) {
        strokeStyle = val;
      },
      lineWidth: 1,
      font: '16px Arial',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      fillRect(x: number, y: number, w: number, h: number) {
        const hex = clampColorHex(fillStyle, '');
        if (!hex) return;
        const area = Math.abs(w * h);
        const fullArea = Math.max(1, canvas.width * canvas.height);
        if (!rec.bgHex && x <= 2 && y <= 2 && area >= fullArea * 0.65) {
          rec.bgHex = hex;
        } else if (!rec.accentHex && hexSaturation(hex) > 0.35) {
          rec.accentHex = hex;
        }
      },
      strokeRect() {},
      clearRect() {},
      beginPath() {},
      closePath() {},
      moveTo() {},
      lineTo() {},
      arc() {},
      quadraticCurveTo() {},
      bezierCurveTo() {},
      roundRect() {},
      rect() {},
      fill() {
        const hex = clampColorHex(fillStyle, '');
        if (!rec.accentHex && hex && hexSaturation(hex) > 0.35) {
          rec.accentHex = hex;
        }
      },
      stroke() {},
      clip() {},
      save() {},
      restore() {},
      transform() {},
      setTransform() {},
      translate() {},
      rotate() {},
      scale() {},
      setLineDash() {},
      drawImage() {},
      fillText(text: unknown) {
        const s = String(text ?? '').trim();
        if (s && !rec.texts.includes(s) && rec.texts.length < 24) {
          rec.texts.push(s);
        }
      },
      strokeText() {},
      measureText(text: unknown) {
        return { width: String(text ?? '').length * 10 };
      },
      createLinearGradient() {
        return { addColorStop() {} };
      },
      createRadialGradient() {
        return { addColorStop() {} };
      },
    };

    const canvas = {
      get width() {
        return rec.width;
      },
      set width(v: number) {
        rec.width = Number(v) || 256;
      },
      get height() {
        return rec.height;
      },
      set height(v: number) {
        rec.height = Number(v) || 256;
      },
      getContext() {
        return ctx;
      },
    };

    registry.set(canvas, rec);
    return canvas;
  };
}

function sampleShapeLoop2D(curvePath: THREE.CurvePath<THREE.Vector2>): [number, number][] {
  const pts: [number, number][] = [];
  for (const curve of curvePath.curves) {
    const isLine = curve.type === 'LineCurve' || curve instanceof THREE.LineCurve;
    const sampled = isLine ? [curve.getPoint(0), curve.getPoint(1)] : curve.getPoints(6);
    for (const p of sampled) {
      const prev = pts[pts.length - 1];
      if (!prev || Math.hypot(p.x - prev[0], p.y - prev[1]) > 1e-4) {
        pts.push([p.x, p.y]);
      }
    }
  }
  if (pts.length > 2) {
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-4) {
      pts.pop();
    }
  }
  return pts;
}

type CapturedGeoMeta =
  | {
      kind: 'extrude';
      outerPts: [number, number][];
      holesPts: [number, number][][];
      depth: number;
    }
  | {
      kind: 'box';
      w: number;
      h: number;
      d: number;
    }
  | {
      kind: 'cylinder';
      rt: number;
      rb: number;
      h: number;
      segs: number;
    }
  | {
      kind: 'plane';
      w: number;
      h: number;
    };

interface GeoWrapper {
  __rubimMeta?: CapturedGeoMeta;
  __geoMatrix?: THREE.Matrix4;
}

function createTrackedThree(canvasRegistry: WeakMap<object, RecordedCanvas>) {
  const attachTransformTrackers = <T extends THREE.BufferGeometry & GeoWrapper>(
    geo: T,
    meta: CapturedGeoMeta
  ): T => {
    const m = new THREE.Matrix4();
    geo.__rubimMeta = meta;
    geo.__geoMatrix = m;

    let guardDepth = 0;
    const origApply = geo.applyMatrix4.bind(geo);
    const origRotateX = geo.rotateX.bind(geo);
    const origRotateY = geo.rotateY.bind(geo);
    const origRotateZ = geo.rotateZ.bind(geo);
    const origTranslate = geo.translate.bind(geo);
    const origScale = geo.scale.bind(geo);

    const wrap = <Args extends unknown[]>(
      matBuilder: (...args: Args) => THREE.Matrix4,
      origFn: (...args: Args) => T
    ) => {
      return (...args: Args): T => {
        if (guardDepth === 0) {
          m.premultiply(matBuilder(...args));
        }
        guardDepth++;
        try {
          return origFn(...args);
        } finally {
          guardDepth--;
        }
      };
    };

    geo.applyMatrix4 = wrap((mat: THREE.Matrix4) => mat, origApply as (mat: THREE.Matrix4) => T);
    geo.rotateX = wrap((a: number) => new THREE.Matrix4().makeRotationX(a), origRotateX as (a: number) => T);
    geo.rotateY = wrap((a: number) => new THREE.Matrix4().makeRotationY(a), origRotateY as (a: number) => T);
    geo.rotateZ = wrap((a: number) => new THREE.Matrix4().makeRotationZ(a), origRotateZ as (a: number) => T);
    geo.translate = wrap(
      (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z),
      origTranslate as (x: number, y: number, z: number) => T
    );
    geo.scale = wrap(
      (x: number, y: number, z: number) => new THREE.Matrix4().makeScale(x, y, z),
      origScale as (x: number, y: number, z: number) => T
    );

    return geo;
  };

  class TrackedExtrudeGeometry extends THREE.ExtrudeGeometry {
    constructor(shapes?: THREE.Shape | THREE.Shape[], options?: THREE.ExtrudeGeometryOptions) {
      super(shapes, options);
      const firstShape = Array.isArray(shapes) ? shapes[0] : shapes;
      const outerPts = firstShape ? sampleShapeLoop2D(firstShape) : [];
      const holesPts = firstShape?.holes?.map((h) => sampleShapeLoop2D(h)) ?? [];
      attachTransformTrackers(this as unknown as THREE.BufferGeometry & GeoWrapper, {
        kind: 'extrude',
        outerPts,
        holesPts,
        depth: options?.depth ?? 1,
      });
    }
  }

  class TrackedBoxGeometry extends THREE.BoxGeometry {
    constructor(w = 1, h = 1, d = 1, ws?: number, hs?: number, ds?: number) {
      super(w, h, d, ws, hs, ds);
      attachTransformTrackers(this as unknown as THREE.BufferGeometry & GeoWrapper, {
        kind: 'box',
        w,
        h,
        d,
      });
    }
  }

  class TrackedCylinderGeometry extends THREE.CylinderGeometry {
    constructor(rt = 1, rb = 1, h = 1, radialSegments = 32, heightSegments?: number, openEnded?: boolean) {
      super(rt, rb, h, radialSegments, heightSegments, openEnded);
      attachTransformTrackers(this as unknown as THREE.BufferGeometry & GeoWrapper, {
        kind: 'cylinder',
        rt,
        rb,
        h,
        segs: radialSegments,
      });
    }
  }

  class TrackedPlaneGeometry extends THREE.PlaneGeometry {
    constructor(w = 1, h = 1, ws?: number, hs?: number) {
      super(w, h, ws, hs);
      attachTransformTrackers(this as unknown as THREE.BufferGeometry & GeoWrapper, {
        kind: 'plane',
        w,
        h,
      });
    }
  }

  class TrackedCanvasTexture extends THREE.Texture {
    __canvasRec?: RecordedCanvas;
    constructor(canvas?: object) {
      super();
      if (canvas) {
        this.__canvasRec = canvasRegistry.get(canvas);
      }
    }
  }

  return {
    ...THREE,
    ExtrudeGeometry: TrackedExtrudeGeometry,
    BoxGeometry: TrackedBoxGeometry,
    CylinderGeometry: TrackedCylinderGeometry,
    PlaneGeometry: TrackedPlaneGeometry,
    CanvasTexture: TrackedCanvasTexture,
  };
}

function evaluate3DJsWithStub(
  code: string,
  trackedThree: ReturnType<typeof createTrackedThree>,
  canvasRegistry: WeakMap<object, RecordedCanvas>
): { group: THREE.Group; dimensionsGroup?: THREE.Object3D } {
  let transformed = code
    .replace(/export\s+default\s+function\s*([a-zA-Z0-9_$]*)/, 'const __exportedModel = function $1')
    .replace(/export\s+default\s+/, 'const __exportedModel = ');

  if (!transformed.includes('__exportedModel')) {
    const fnMatch = transformed.match(/function\s+([a-zA-Z0-9_$]+)\s*\(\s*THREE/);
    if (fnMatch) {
      transformed += `\nconst __exportedModel = ${fnMatch[1]};`;
    }
  }

  const makeCanvas = createCanvasStub(canvasRegistry);
  const mockDocument = {
    createElement(tag: string) {
      if (String(tag).toLowerCase() === 'canvas') return makeCanvas();
      return { style: {} };
    },
  };

  const factory = new Function(
    'THREE',
    'document',
    `
    "use strict";
    const module = { exports: {} };
    const exports = module.exports;
    ${transformed}
    if (typeof __exportedModel === 'function') return __exportedModel(THREE);
    if (typeof module.exports === 'function') return module.exports(THREE);
    if (typeof createModel === 'function') return createModel(THREE);
    throw new Error('В файле 3d.js не найдена функция createModel(THREE)');
    `
  );

  const result = factory(trackedThree, mockDocument);
  if (result && (result instanceof THREE.Group || result?.isObject3D)) {
    return { group: result as THREE.Group };
  }
  if (result && result.group) {
    return {
      group: result.group as THREE.Group,
      dimensionsGroup: result.dimensionsGroup as THREE.Object3D | undefined,
    };
  }
  throw new Error('3D-модель 3d.js должна возвращать THREE.Group или { group }');
}

function computeLockedPlanes(
  bMin: [number, number, number],
  bMax: [number, number, number],
  dims: DimensionsMm
): NonNullable<NodeParamBinding['lockedPlanes']> {
  const tol = 0.65;
  const hw = dims.width / 2;
  const hh = dims.height / 2;
  const d = dims.depth;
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

function computeBoxBounds(
  pos: [number, number, number],
  size: [number, number, number]
): { min: [number, number, number]; max: [number, number, number] } {
  return {
    min: [pos[0] - size[0] / 2, pos[1] - size[1] / 2, pos[2] - size[2] / 2],
    max: [pos[0] + size[0] / 2, pos[1] + size[1] / 2, pos[2] + size[2] / 2],
  };
}

function isStrictlyInside(
  inner: { min: [number, number, number]; max: [number, number, number] },
  outer: { min: [number, number, number]; max: [number, number, number] },
  eps = 0.05
): boolean {
  return (
    inner.min[0] >= outer.min[0] - eps &&
    inner.max[0] <= outer.max[0] + eps &&
    inner.min[1] >= outer.min[1] - eps &&
    inner.max[1] <= outer.max[1] + eps &&
    inner.min[2] >= outer.min[2] - eps &&
    inner.max[2] <= outer.max[2] + eps
  );
}

function pointInPolygon2D(px: number, py: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi || 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function isBoxInsideExtrude(
  bounds: { min: [number, number, number]; max: [number, number, number] },
  ext: Primitive3DNode
): boolean {
  if (ext.type !== 'extrudeProfile' || !ext.points || ext.points.length < 3) return false;
  const axis = ext.extrudeAxis ?? 'x';
  const offset = ext.positionMm ?? [0, 0, 0];
  const halfW = ext.widthMm * 0.5;
  const inset = 0.05;

  if (axis === 'x') {
    const extMinX = offset[0] - halfW;
    const extMaxX = offset[0] + halfW;
    if (bounds.min[0] < extMinX - inset || bounds.max[0] > extMaxX + inset) return false;
    const z0 = bounds.min[2] + inset;
    const z1 = bounds.max[2] - inset;
    const y0 = bounds.min[1] + inset;
    const y1 = bounds.max[1] - inset;
    if (z0 > z1 || y0 > y1) return false;
    const corners: [number, number][] = [
      [z0, y0],
      [z1, y0],
      [z1, y1],
      [z0, y1],
    ];
    return corners.every(([u, v]) => pointInPolygon2D(u, v, ext.points));
  }
  if (axis === 'y') {
    const extMinY = offset[1] - halfW;
    const extMaxY = offset[1] + halfW;
    if (bounds.min[1] < extMinY - inset || bounds.max[1] > extMaxY + inset) return false;
    const x0 = bounds.min[0] + inset;
    const x1 = bounds.max[0] - inset;
    const z0 = bounds.min[2] + inset;
    const z1 = bounds.max[2] - inset;
    if (x0 > x1 || z0 > z1) return false;
    const corners: [number, number][] = [
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
    ];
    return corners.every(([u, v]) => pointInPolygon2D(u, v, ext.points));
  }
  const extMinZ = offset[2] - halfW;
  const extMaxZ = offset[2] + halfW;
  if (bounds.min[2] < extMinZ - inset || bounds.max[2] > extMaxZ + inset) return false;
  const x0 = bounds.min[0] + inset;
  const x1 = bounds.max[0] - inset;
  const y0 = bounds.min[1] + inset;
  const y1 = bounds.max[1] - inset;
  if (x0 > x1 || y0 > y1) return false;
  const corners: [number, number][] = [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
  return corners.every(([u, v]) => pointInPolygon2D(u, v, ext.points));
}

function buildReferencePlanes(dims: DimensionsMm): ParametricGeometrySchema['referencePlanes'] {
  const hw = round2(dims.width / 2);
  const hh = round2(dims.height / 2);
  return {
    leftX: -hw,
    centerX: 0,
    rightX: hw,
    backY: 0,
    frontY: round2(dims.depth),
    topZ: -hh,
    centerZ: 0,
    bottomZ: hh,
  };
}

export function convertThreeJsModelTo3DJson(
  code3dContent: string,
  options: ThreeJsConvertOptions
): ThreeJsConvertResult {
  const minCurveMm = options.minCurveMm ?? REVIT_MIN_CURVE_MM;
  const canvasRegistry = new WeakMap<object, RecordedCanvas>();
  const trackedThree = createTrackedThree(canvasRegistry);

  const { group, dimensionsGroup } = evaluate3DJsWithStub(
    code3dContent,
    trackedThree,
    canvasRegistry
  );
  group.updateMatrixWorld(true);

  const materials: Record<string, Material3DDef> = {};
  const materialSignatureToKey = new Map<string, string>();
  let customMatIdx = 1;

  const registerMaterial = (
    matInput: THREE.Material | THREE.Material[] | undefined,
    hintName?: string
  ): string => {
    const rawMat = Array.isArray(matInput) ? matInput[0] : matInput;
    const std = rawMat as
      | (THREE.MeshStandardMaterial & {
          map?: { __canvasRec?: RecordedCanvas };
          emissiveMap?: unknown;
        })
      | undefined;

    let colorHex = '#f1f5f9';
    if (std?.map?.__canvasRec?.bgHex) {
      colorHex = std.map.__canvasRec.bgHex;
    } else if (std?.color) {
      colorHex = `#${std.color.getHexString()}`.toLowerCase();
    }
    const roughness = round2(typeof std?.roughness === 'number' ? std.roughness : 0.38);
    const metalness = round2(typeof std?.metalness === 'number' ? std.metalness : 0.05);
    // Если в оригинале emissive шёл через emissiveMap (подсветка цифр на LCD),
    // без текстуры сплошной emissive="#ffffff" заливает весь экран светло-серым — отключаем его.
    const hasEmissiveMap = Boolean(std?.emissiveMap);
    const emissiveHex =
      !hasEmissiveMap && std?.emissive && std.emissive.getHex() !== 0 && (std.emissiveIntensity ?? 0) > 0
        ? `#${std.emissive.getHexString()}`.toLowerCase()
        : undefined;
    const emissiveIntensity =
      emissiveHex && typeof std?.emissiveIntensity === 'number'
        ? round2(Math.min(0.6, std.emissiveIntensity))
        : undefined;

    const sig = `${colorHex}|${roughness}|${metalness}|${emissiveHex ?? ''}|${emissiveIntensity ?? ''}`;
    const existing = materialSignatureToKey.get(sig);
    if (existing) return existing;

    let candidateKey = hintName || '';
    if (!candidateKey) {
      if (metalness >= 0.7 && hexBrightness(colorHex) > 150) candidateKey = 'steel';
      else if (metalness >= 0.7 && hexSaturation(colorHex) > 0.35) candidateKey = 'brass';
      else if (hexSaturation(colorHex) > 0.45 && parseInt(colorHex.slice(1, 3), 16) > 180)
        candidateKey = 'btnRed';
      else if (hexBrightness(colorHex) < 42 && (emissiveIntensity ?? 0) > 0) candidateKey = 'screen';
      else if (hexBrightness(colorHex) < 55) candidateKey = 'dark';
      else if (hexBrightness(colorHex) < 205) candidateKey = 'seam';
      else candidateKey = 'body';
    }

    let finalKey = candidateKey;
    while (materials[finalKey]) {
      finalKey = `${candidateKey}_${++customMatIdx}`;
    }

    materials[finalKey] = {
      color: colorHex,
      roughness,
      metalness,
      ...(emissiveHex ? { emissive: emissiveHex, emissiveIntensity } : {}),
    };
    materialSignatureToKey.set(sig, finalKey);
    return finalKey;
  };

  interface ExtractedPlaneCandidate {
    wMm: number;
    hMm: number;
    posMm: [number, number, number];
    normal: THREE.Vector3;
    canvasRec?: RecordedCanvas;
    isEmissive: boolean;
    colorHex: string;
    matKey: string;
  }

  interface ExtractedBoxCandidate {
    name: string;
    matKey: string;
    sizeMm: [number, number, number];
    posMm: [number, number, number];
    rotDeg?: [number, number, number];
    isMicro: boolean;
    thinAxisCount: number;
  }

  interface ExtractedCylinderCandidate {
    name: string;
    matKey: string;
    rTopMm: number;
    rBotMm: number;
    hMm: number;
    segs: number;
    posMm: [number, number, number];
    rotDeg?: [number, number, number];
  }

  const extrudes: Extract<Primitive3DNode, { type: 'extrudeProfile' }>[] = [];
  const rawBoxes: ExtractedBoxCandidate[] = [];
  const rawCylinders: ExtractedCylinderCandidate[] = [];
  const rawPlanes: ExtractedPlaneCandidate[] = [];

  let sourceMeshes = 0;
  let droppedMicroMeshes = 0;
  let droppedOccludedMeshes = 0;
  let mergedConcentricCylinders = 0;
  let clampedThinParts = 0;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  const includeBounds = (bx0: number, by0: number, bz0: number, bx1: number, by1: number, bz1: number) => {
    if (bx0 < minX) minX = bx0;
    if (bx1 > maxX) maxX = bx1;
    if (by0 < minY) minY = by0;
    if (by1 > maxY) maxY = by1;
    if (bz0 < minZ) minZ = bz0;
    if (bz1 > maxZ) maxZ = bz1;
  };

  const posVec = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scaleVec = new THREE.Vector3();
  const euler = new THREE.Euler();

  group.traverse((obj) => {
    if (dimensionsGroup && obj === dimensionsGroup) return;
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    if (!mesh.visible) return;

    const geo = mesh.geometry as THREE.BufferGeometry & GeoWrapper;
    const metaGeo = geo?.__rubimMeta;
    if (!metaGeo) return;

    sourceMeshes++;
    const matMatrix = new THREE.Matrix4().copy(mesh.matrixWorld);
    if (geo.__geoMatrix) {
      matMatrix.multiply(geo.__geoMatrix);
    }
    matMatrix.decompose(posVec, quat, scaleVec);

    if (metaGeo.kind === 'extrude') {
      const matKey = registerMaterial(mesh.material, 'body');
      const localZ = new THREE.Vector3(0, 0, 1).transformDirection(matMatrix);
      const ax = Math.abs(localZ.x);
      const ay = Math.abs(localZ.y);
      const az = Math.abs(localZ.z);
      const extrudeAxis: 'x' | 'y' | 'z' =
        ax >= ay && ax >= az ? 'x' : ay >= ax && ay >= az ? 'y' : 'z';

      const depthScale =
        extrudeAxis === 'x'
          ? Math.abs(scaleVec.z)
          : extrudeAxis === 'y'
          ? Math.abs(scaleVec.z)
          : Math.abs(scaleVec.z);
      const rawDirVec = new THREE.Vector3(0, 0, metaGeo.depth).applyMatrix4(
        new THREE.Matrix4().extractRotation(matMatrix).scale(scaleVec)
      );
      const widthMm = round2(Math.max(minCurveMm, rawDirVec.length() * 10 || metaGeo.depth * depthScale * 10));

      const midLocal = new THREE.Vector3(0, 0, metaGeo.depth / 2).applyMatrix4(matMatrix);
      const centerPosMm: [number, number, number] = [
        round2(midLocal.x * 10),
        round2(midLocal.y * 10),
        round2(midLocal.z * 10),
      ];

      const mapPoint2D = ([sx, sy]: [number, number]): [number, number] => {
        const w = new THREE.Vector3(sx, sy, metaGeo.depth / 2).applyMatrix4(matMatrix);
        if (extrudeAxis === 'x') return [round2(w.z * 10), round2(w.y * 10)];
        if (extrudeAxis === 'y') return [round2(w.x * 10), round2(w.z * 10)];
        return [round2(w.x * 10), round2(w.y * 10)];
      };

      const mappedOuter = metaGeo.outerPts.map(mapPoint2D);
      const simplifiedOuter = simplifyPointsForRevit(mappedOuter, true, minCurveMm);
      if (simplifiedOuter.points.length < 3) return;

      const mappedHoles = metaGeo.holesPts
        .map((h) => simplifyPointsForRevit(h.map(mapPoint2D), true, minCurveMm))
        .filter((h) => h.points.length >= 3 && !h.usedFallbackBox)
        .map((h) => h.points);

      for (const [u, v] of simplifiedOuter.points) {
        if (extrudeAxis === 'x') {
          includeBounds(
            centerPosMm[0] - widthMm / 2,
            v,
            u,
            centerPosMm[0] + widthMm / 2,
            v,
            u
          );
        } else if (extrudeAxis === 'y') {
          includeBounds(
            u,
            centerPosMm[1] - widthMm / 2,
            v,
            u,
            centerPosMm[1] + widthMm / 2,
            v
          );
        } else {
          includeBounds(
            u,
            v,
            centerPosMm[2] - widthMm / 2,
            u,
            v,
            centerPosMm[2] + widthMm / 2
          );
        }
      }

      const posOffsetMm: [number, number, number] | undefined =
        extrudeAxis === 'x' && Math.abs(centerPosMm[0]) > 0.05
          ? [centerPosMm[0], 0, 0]
          : extrudeAxis === 'y' && Math.abs(centerPosMm[1]) > 0.05
          ? [0, centerPosMm[1], 0]
          : extrudeAxis === 'z' && Math.abs(centerPosMm[2]) > 0.05
          ? [0, 0, centerPosMm[2]]
          : undefined;

      extrudes.push({
        type: 'extrudeProfile',
        name: mesh.name || `housing_${extrudes.length + 1}`,
        material: matKey,
        extrudeAxis,
        points: simplifiedOuter.points,
        ...(mappedHoles.length > 0 ? { holes: mappedHoles } : {}),
        widthMm,
        bevelMm: 0,
        ...(posOffsetMm ? { positionMm: posOffsetMm } : {}),
      });
      return;
    }

    if (metaGeo.kind === 'box') {
      const sx = round2(metaGeo.w * Math.abs(scaleVec.x) * 10);
      const sy = round2(metaGeo.h * Math.abs(scaleVec.y) * 10);
      const sz = round2(metaGeo.d * Math.abs(scaleVec.z) * 10);
      const px = round2(posVec.x * 10);
      const py = round2(posVec.y * 10);
      const pz = round2(posVec.z * 10);

      euler.setFromQuaternion(quat, 'XYZ');
      const rx = round2((euler.x * 180) / Math.PI);
      const ry = round2((euler.y * 180) / Math.PI);
      const rz = round2((euler.z * 180) / Math.PI);
      const hasRot = Math.abs(rx) > 0.5 || Math.abs(ry) > 0.5 || Math.abs(rz) > 0.5;

      const dimsArr = [sx, sy, sz];
      const thinCount = dimsArr.filter((d) => d < minCurveMm).length;
      const maxDim = Math.max(sx, sy, sz);

      // Микро-элементы: 2+ измерения меньше 0.85 мм, либо перекрестия шлицов винтов
      const isMicro =
        thinCount >= 2 ||
        maxDim < minCurveMm * 2 ||
        (hasRot && maxDim <= 6.0 && Math.min(sx, sy, sz) < 1.2);

      if (isMicro) {
        droppedMicroMeshes++;
        return;
      }

      const matKey = registerMaterial(mesh.material);
      rawBoxes.push({
        name: mesh.name || `box_${rawBoxes.length + 1}`,
        matKey,
        sizeMm: [sx, sy, sz],
        posMm: [px, py, pz],
        ...(hasRot ? { rotDeg: [rx, ry, rz] } : {}),
        isMicro: false,
        thinAxisCount: thinCount,
      });
      return;
    }

    if (metaGeo.kind === 'cylinder') {
      const rScale = (Math.abs(scaleVec.x) + Math.abs(scaleVec.z)) * 0.5;
      const hScale = Math.abs(scaleVec.y);
      const rTop = round2(metaGeo.rt * rScale * 10);
      const rBot = round2(metaGeo.rb * rScale * 10);
      const hMm = round2(metaGeo.h * hScale * 10);
      if (Math.max(rTop, rBot) < 0.35 && hMm < 0.35) {
        droppedMicroMeshes++;
        return;
      }
      const px = round2(posVec.x * 10);
      const py = round2(posVec.y * 10);
      const pz = round2(posVec.z * 10);

      euler.setFromQuaternion(quat, 'XYZ');
      const rx = round2((euler.x * 180) / Math.PI);
      const ry = round2((euler.y * 180) / Math.PI);
      const rz = round2((euler.z * 180) / Math.PI);
      // Поворот вокруг оси самого цилиндра Y (ry) для круглого цилиндра не влияет на форму
      const segs = metaGeo.segs === 6 ? 6 : Math.min(24, Math.max(12, metaGeo.segs));
      const hasRot =
        segs === 6
          ? Math.abs(rx) > 0.5 || Math.abs(ry) > 0.5 || Math.abs(rz) > 0.5
          : Math.abs(rx) > 0.5 || Math.abs(rz) > 0.5;

      const matKey = registerMaterial(mesh.material);
      rawCylinders.push({
        name: mesh.name || `cylinder_${rawCylinders.length + 1}`,
        matKey,
        rTopMm: rTop,
        rBotMm: rBot,
        hMm,
        segs,
        posMm: [px, py, pz],
        ...(hasRot ? { rotDeg: [rx, ry, rz] } : {}),
      });
      return;
    }

    if (metaGeo.kind === 'plane') {
      const localX = new THREE.Vector3(1, 0, 0).applyQuaternion(quat).multiply(scaleVec);
      const localY = new THREE.Vector3(0, 1, 0).applyQuaternion(quat).multiply(scaleVec);
      const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(quat).normalize();

      const wMm = round2(metaGeo.w * localX.length() * 10);
      const hMm = round2(metaGeo.h * localY.length() * 10);
      const px = round2(posVec.x * 10);
      const py = round2(posVec.y * 10);
      const pz = round2(posVec.z * 10);

      const rawMat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as
        | (THREE.MeshStandardMaterial & { map?: { __canvasRec?: RecordedCanvas } })
        | undefined;
      const canvasRec = rawMat?.map?.__canvasRec;
      const colorHex = canvasRec?.bgHex
        ? canvasRec.bgHex
        : rawMat?.color
        ? `#${rawMat.color.getHexString()}`.toLowerCase()
        : '#f4f6f8';
      const isEmissive = Boolean(
        rawMat?.emissive && rawMat.emissive.getHex() !== 0 && (rawMat.emissiveIntensity ?? 0) > 0
      );

      const matKey = registerMaterial(
        mesh.material,
        isEmissive || hexBrightness(colorHex) < 55 ? 'screen' : 'plate'
      );

      rawPlanes.push({
        wMm,
        hMm,
        posMm: [px, py, pz],
        normal,
        canvasRec,
        isEmissive,
        colorHex,
        matKey,
      });
    }
  });

  // Определяем базовые габариты из экструзий и паспорта
  const metaDims = options.meta?.dimensionsMm;
  const housingMaxY =
    Number.isFinite(maxY) && maxY > 1 ? round2(maxY) : metaDims?.depth ?? 67.5;
  const housingWidth =
    Number.isFinite(minX) && Number.isFinite(maxX) && maxX > minX
      ? round2(maxX - minX)
      : metaDims?.width ?? 89;
  const housingHeight =
    Number.isFinite(minZ) && Number.isFinite(maxZ) && maxZ > minZ
      ? round2(maxZ - minZ)
      : metaDims?.height ?? 85;

  const dims: DimensionsMm = {
    width: round2(metaDims?.width ?? housingWidth),
    height: round2(metaDims?.height ?? housingHeight),
    depth: round2(metaDims?.depth ?? housingMaxY),
  };

  // Сливаем концентрические цилиндры (напр., колодец + головка винта в одной точке)
  const mergedCylinders: ExtractedCylinderCandidate[] = [];
  for (const cyl of rawCylinders) {
    const match = mergedCylinders.find(
      (other) =>
        !cyl.rotDeg &&
        !other.rotDeg &&
        Math.abs(other.posMm[0] - cyl.posMm[0]) < 0.4 &&
        Math.abs(other.posMm[2] - cyl.posMm[2]) < 0.4 &&
        Math.abs(other.posMm[1] - cyl.posMm[1]) < 1.5
    );
    if (match) {
      mergedConcentricCylinders++;
      // Предпочитаем стальную головку винта с чуть большей высотой
      const isSteelNew = materials[cyl.matKey]?.metalness && (materials[cyl.matKey].metalness ?? 0) > 0.6;
      const isSteelOld = materials[match.matKey]?.metalness && (materials[match.matKey].metalness ?? 0) > 0.6;
      if (isSteelNew && !isSteelOld) {
        match.matKey = cyl.matKey;
        match.rTopMm = cyl.rTopMm;
        match.rBotMm = cyl.rBotMm;
      }
      match.hMm = round2(Math.max(match.hMm, cyl.hMm, 1.2));
      match.posMm[1] = round2((match.posMm[1] + cyl.posMm[1]) / 2);
      continue;
    }
    mergedCylinders.push({ ...cyl });
  }

  // Классифицируем лицевые PlaneGeometry: главный пластрон (faceLabel), дисплей (box), наклейки (упрощаем)
  const frontPlanes = rawPlanes
    .filter((p) => p.normal.y > 0.85)
    .sort((a, b) => b.wMm * b.hMm - a.wMm * a.hMm);

  let faceLabelNode: Primitive3DNode | null = null;
  const screenBoxNodes: Primitive3DNode[] = [];

  if (frontPlanes.length > 0) {
    // Самая большая светлая плоскость возле фасада — это пластрон (faceLabel)
    const mainPlate =
      frontPlanes.find(
        (p) =>
          !p.isEmissive &&
          hexBrightness(p.colorHex) > 120 &&
          Math.abs(p.posMm[1] - dims.depth) <= 2.5
      ) ?? null;

    if (mainPlate) {
      const rec = mainPlate.canvasRec;
      const texts = rec?.texts ?? [];
      const cleanBrand =
        texts[0] || options.meta?.manufacturer || options.code.split('_')[0] || options.code;
      const cleanFooter =
        texts.length > 1
          ? texts[texts.length - 1]
          : options.meta?.article || options.code;

      faceLabelNode = {
        type: 'faceLabel',
        name: 'front_plate',
        sizeMm: [mainPlate.wMm, mainPlate.hMm],
        positionMm: [mainPlate.posMm[0], round2(dims.depth + 0.25), mainPlate.posMm[2]],
        bgColor: rec?.bgHex || mainPlate.colorHex || '#f4f6f8',
        accentColor: rec?.accentHex || '#dc2626',
        title: cleanBrand,
        ...(cleanFooter && cleanFooter !== cleanBrand ? { footerText: cleanFooter } : {}),
      };
    }

    for (const p of frontPlanes) {
      if (p === mainPlate) continue;
      // Врезанный тёмный/светящийся экран -> объёмный box поверх лицевой панели
      if (p.isEmissive || hexBrightness(p.colorHex) < 75) {
        const thick = 1.0;
        const baseY =
          Math.abs(p.posMm[1] - dims.depth) <= 0.75
            ? dims.depth
            : Math.max(dims.depth, round2(p.posMm[1] - 0.3));
        screenBoxNodes.push({
          type: 'box',
          name: `lcd_display${screenBoxNodes.length > 0 ? `_${screenBoxNodes.length + 1}` : ''}`,
          material: p.matKey,
          sizeMm: [p.wMm, thick, p.hMm],
          positionMm: [p.posMm[0], round2(baseY + thick * 0.5), p.posMm[2]],
        });
      }
      // Плоские наклейки маркировки клемм (topMarkPlane/botMarkPlane) на уступах в упрощённой BIM-геометрии не выдавливаем
    }
  }

  // Фильтруем и зажимаем под допуск Revit (>= 0.85 мм) box-элементы, удаляя полностью скрытые внутри других
  const cleanBoxes: Array<ExtractedBoxCandidate & { clamped: boolean }> = [];
  for (const b of rawBoxes) {
    let clamped = false;
    const nx = b.sizeMm[0] < minCurveMm ? ((clamped = true), round2(Math.max(0.9, minCurveMm))) : b.sizeMm[0];
    const ny = b.sizeMm[1] < minCurveMm ? ((clamped = true), round2(Math.max(0.9, minCurveMm))) : b.sizeMm[1];
    const nz = b.sizeMm[2] < minCurveMm ? ((clamped = true), round2(Math.max(0.9, minCurveMm))) : b.sizeMm[2];
    if (clamped) clampedThinParts++;

    const adjustedPos: [number, number, number] = [...b.posMm];
    // Если тонкая рамка кнопок лежит прямо на фасаде, выдвигаем её центр так, чтобы она не тонула в faceLabel
    if (clamped && Math.abs(b.posMm[1] - dims.depth) <= 1.2 && b.sizeMm[1] < minCurveMm) {
      adjustedPos[1] = round2(dims.depth + ny * 0.5);
    }

    cleanBoxes.push({
      ...b,
      sizeMm: [nx, ny, nz],
      posMm: adjustedPos,
      clamped,
    });
  }

  const visibleBoxes = cleanBoxes.filter((candidate, idx) => {
    if (candidate.rotDeg) return true;
    const inner = computeBoxBounds(candidate.posMm, candidate.sizeMm);
    const occludedByBox = cleanBoxes.some((other, oIdx) => {
      if (oIdx === idx || other.rotDeg) return false;
      const volC = candidate.sizeMm[0] * candidate.sizeMm[1] * candidate.sizeMm[2];
      const volO = other.sizeMm[0] * other.sizeMm[1] * other.sizeMm[2];
      if (volO <= volC * 1.05) return false;
      const outer = computeBoxBounds(other.posMm, other.sizeMm);
      return isStrictlyInside(inner, outer, 0.05);
    });
    const occludedByHousing = extrudes.some((ext) => isBoxInsideExtrude(inner, ext));
    if (occludedByBox || occludedByHousing) {
      droppedOccludedMeshes++;
      return false;
    }
    return true;
  });

  // Если кнопки лежат поверх рамки (btn_frame), следим чтобы кнопки заметно выступали над рамкой
  for (const box of visibleBoxes) {
    if (box.rotDeg) continue;
    const isNearFront = box.posMm[1] >= dims.depth + 0.35 && box.sizeMm[0] < 20 && box.sizeMm[2] < 20;
    if (isNearFront) {
      const targetMinY = dims.depth + 0.3;
      const curMinY = box.posMm[1] - box.sizeMm[1] * 0.5;
      if (curMinY < targetMinY) {
        box.posMm[1] = round2(targetMinY + box.sizeMm[1] * 0.5);
      }
    }
  }

  // Назначаем осмысленные имена и paramBinding.lockedPlanes
  const finalNodes: Primitive3DNode[] = [];

  for (const ext of extrudes) {
    finalNodes.push({
      ...ext,
      paramBinding: {
        detectedKind: 'stepped_extrusion',
        confidence: 1,
        lockedPlanes: ['left', 'right', 'back', 'front', 'top', 'bottom'],
        widthExpr:
          ext.extrudeAxis === 'x'
            ? 'RuBIM_Width'
            : ext.extrudeAxis === 'y'
            ? 'RuBIM_Depth'
            : 'RuBIM_Height',
      },
    });
  }

  if (faceLabelNode) {
    finalNodes.push(faceLabelNode);
  }

  for (const sb of screenBoxNodes) {
    if (sb.type !== 'box') continue;
    finalNodes.push({
      ...sb,
      paramBinding: {
        detectedKind: 'box',
        confidence: 0.96,
        lockedPlanes: ['front'],
      },
    });
  }

  let sepIdx = 0;
  let latchIdx = 0;
  let btnIdx = 0;
  let portIdx = 0;
  let otherBoxIdx = 0;

  for (const b of visibleBoxes) {
    const bounds = computeBoxBounds(b.posMm, b.sizeMm);
    let locked = computeLockedPlanes(bounds.min, bounds.max, dims);
    let name = b.name;

    if (/^box_\d+$/.test(name)) {
      if (b.posMm[1] >= dims.depth - 0.1 && b.sizeMm[0] <= 12 && b.sizeMm[2] <= 10) {
        name = `btn_${++btnIdx}`;
        if (!locked.includes('front')) locked = ['front'];
      } else if (b.posMm[1] >= dims.depth - 0.1 && b.sizeMm[2] >= 20) {
        name = 'btn_frame';
        if (!locked.includes('front')) locked = ['front'];
      } else if (b.posMm[1] <= 4 && b.posMm[2] >= dims.height * 0.4) {
        name = `din_latch_${++latchIdx}`;
        locked = ['back', 'bottom'];
      } else if (b.sizeMm[0] <= 1.5 && b.sizeMm[2] >= 12) {
        name = `terminal_sep_${++sepIdx}`;
        locked = b.posMm[2] < 0 ? ['top'] : ['bottom'];
      } else if (Math.abs(Math.abs(b.posMm[2]) - dims.height * 0.5) <= 2.5) {
        name = `port_recess_${++portIdx}`;
        locked = b.posMm[2] < 0 ? ['top'] : ['bottom'];
      } else {
        name = `part_${++otherBoxIdx}`;
      }
    }

    finalNodes.push({
      type: 'box',
      name,
      material: b.matKey,
      sizeMm: b.sizeMm,
      positionMm: b.posMm,
      ...(b.rotDeg ? { rotationDeg: b.rotDeg } : {}),
      ...(locked.length > 0
        ? {
            paramBinding: {
              detectedKind: 'box',
              confidence: 0.94,
              lockedPlanes: locked,
            },
          }
        : {}),
    });
  }

  let screwIdx = 0;
  for (const c of mergedCylinders) {
    let clamped = false;
    const rTop =
      c.rTopMm < minCurveMm
        ? ((clamped = true), round2(Math.max(0.85, minCurveMm)))
        : c.rTopMm;
    const rBot =
      c.rBotMm < minCurveMm
        ? ((clamped = true), round2(Math.max(0.85, minCurveMm)))
        : c.rBotMm;
    const hMm =
      c.hMm < minCurveMm
        ? ((clamped = true), round2(Math.max(0.9, minCurveMm)))
        : c.hMm;
    if (clamped) clampedThinParts++;

    const isSteel = (materials[c.matKey]?.metalness ?? 0) >= 0.6;
    const name = /^cylinder_\d+$/.test(c.name)
      ? isSteel
        ? `screw_${++screwIdx}`
        : `cyl_${++screwIdx}`
      : c.name;

    const locked: NonNullable<NodeParamBinding['lockedPlanes']> =
      c.posMm[2] < -dims.height * 0.25
        ? ['top']
        : c.posMm[2] > dims.height * 0.25
        ? ['bottom']
        : [];

    finalNodes.push({
      type: 'cylinder',
      name,
      material: c.matKey,
      radiusTopMm: rTop,
      radiusBottomMm: rBot,
      heightMm: hMm,
      radialSegments: c.segs,
      positionMm: c.posMm,
      ...(c.rotDeg ? { rotationDeg: c.rotDeg } : {}),
      paramBinding: {
        detectedKind: c.segs === 6 ? 'hex_prism' : Math.abs(rTop - rBot) > 0.25 ? 'cone' : 'cylinder',
        confidence: 0.95,
        ...(locked.length > 0 ? { lockedPlanes: locked } : {}),
      },
    });
  }

  // Удаляем неиспользуемые материалы
  const usedMatKeys = new Set<string>();
  for (const n of finalNodes) {
    if ('material' in n && n.material) usedMatKeys.add(n.material);
  }
  for (const k of Object.keys(materials)) {
    if (!usedMatKeys.has(k)) delete materials[k];
  }

  const parametricSchema: ParametricGeometrySchema = {
    version: 1,
    referencePlanes: buildReferencePlanes(dims),
    parameters: [
      {
        name: 'RuBIM_Width',
        label: 'Ширина корпуса (X)',
        valueType: 'length_mm',
        defaultValue: dims.width,
        role: 'overall_dimension',
      },
      {
        name: 'RuBIM_Height',
        label: 'Высота корпуса (Z)',
        valueType: 'length_mm',
        defaultValue: dims.height,
        role: 'overall_dimension',
      },
      {
        name: 'RuBIM_Depth',
        label: 'Глубина от DIN-рейки (Y)',
        valueType: 'length_mm',
        defaultValue: dims.depth,
        role: 'overall_dimension',
      },
      {
        name: 'RuBIM_InwardOffset_mm',
        label: 'Глубина захода в клемму / порт (мм)',
        valueType: 'length_mm',
        defaultValue: 12,
        isInstance: true,
        role: 'connector_inward',
      },
    ],
  };

  return {
    spec: {
      version: 1,
      units: 'mm',
      coordinateSystem: 'din_center_x_back_y_center_z',
      componentCode: options.code,
      dimensionsMm: dims,
      materials,
      nodes: finalNodes,
      parametricSchema,
    },
    stats: {
      sourceMeshes,
      outputNodes: finalNodes.length,
      droppedMicroMeshes,
      droppedOccludedMeshes,
      mergedConcentricCylinders,
      clampedThinParts,
    },
  };
}
