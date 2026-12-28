import DxfParser, { type DxfEntity, type DxfVertex } from 'dxf-parser';
import { createDefault3DJsonFromDimensions } from './geometry3d-builder';
import {
  extractParametricSpecFromMeshes,
  type ExtractableMeshPart,
  type FeatureExtractionSummary,
} from './cad-feature-extractor';
import type {
  ComponentConnector,
  ComponentDomain,
  ComponentMeta,
  DimensionsMm,
  Geometry3DSpec,
} from './library-types';
import {
  CATEGORY_PROFILES,
  isNonDinElectricalSubcategory,
  parseCategoryPath,
} from './category-profiles';

export type CadInputFormat =
  | 'auto'
  | 'dxf'
  | 'svg'
  | 'step'
  | 'iges'
  | 'brep'
  | 'obj'
  | 'stl'
  | 'glb'
  | 'gltf';

export type CadAxisPreset =
  | 'auto'
  | 'cad_z_up_to_rubim_vertical'
  | 'cad_z_up_front_plus_y'
  | 'cad_y_up_to_rubim_vertical'
  | 'cad_z_up_to_rubim_pipe_plan'
  | 'identity';

export interface CadConvertOptions {
  filename?: string;
  format?: CadInputFormat;
  code?: string;
  title?: string;
  manufacturer?: string;
  category?: string;
  domain?: ComponentDomain;
  axisPreset?: CadAxisPreset;
  /** Явный множитель пересчёта исходных координат в миллиметры (например, 1000 если исходник в метрах) */
  unitScale?: number;
  /** Глубина корпуса (мм) при конвертации чисто 2D DXF/SVG чертежа */
  defaultDepthMm?: number;
  /** Базовый заход внутрь (мм) для автодетектированных коннекторов */
  defaultInwardOffsetMm?: number;
}

export interface CadDiagnosticPart {
  partIndex?: number;
  name: string;
  kind: 'mesh' | 'dxf_layer' | 'svg_group';
  colorHex: string;
  boundsMm: {
    min: [number, number, number];
    max: [number, number, number];
    size: [number, number, number];
    center: [number, number, number];
  };
  triangleCount?: number;
  entityCount?: number;
  suggestedRole?: string;
}

export interface CadAnchorCandidate {
  id: string;
  reason: string;
  side: 'top' | 'bottom' | 'left' | 'right';
  suggestedConnectorKind: 'electrical' | 'pipe';
  pos2d: { x: number; y: number; side: 'top' | 'bottom' | 'left' | 'right'; direction: { dx: number; dy: number } };
  pos3d: { x: number; y: number; z: number; side: 'top' | 'bottom' | 'left' | 'right'; direction: { dx: number; dy: number; dz: number } };
  inwardOffsetMm: number;
  radiusOrDnHintMm?: number;
}

export interface CadConversionDiagnostics {
  detectedFormat: Exclude<CadInputFormat, 'auto'>;
  detectedSourceUnit: string;
  appliedUnitScaleToMm: number;
  appliedAxisPreset: Exclude<CadAxisPreset, 'auto'>;
  axisTransformFormula: string;
  rawBoundsSourceUnits: {
    min: [number, number, number];
    max: [number, number, number];
    size: [number, number, number];
  };
  normalizedDimensionsMm: DimensionsMm;
  normalizedBoundsRuBimMm: {
    min: [number, number, number];
    max: [number, number, number];
  };
  partsCount: number;
  trianglesTotal: number;
  entitiesTotal: number;
  parts: CadDiagnosticPart[];
  anchorCandidates: CadAnchorCandidate[];
  parametricExtraction?: FeatureExtractionSummary;
  warnings: string[];
  checks: {
    has2d: boolean;
    hasUgo: boolean;
    has3dJson: boolean;
    has3dJs: boolean;
    coordinateSystemValid: boolean;
    scaleLooksReasonableMm: boolean;
    viewBoxMatchesMeta: boolean;
  };
}

export interface CadConversionResult {
  ok: boolean;
  componentCode: string;
  category: string;
  domain: ComponentDomain;
  diagnostics: CadConversionDiagnostics;
  rubimComponent: {
    id: string;
    code: string;
    categoryPath: string[];
    meta: ComponentMeta;
    geometry3dJson: Geometry3DSpec;
    code3dJs: string | null;
    svg2d: string;
    svgUgo: string | null;
    connectors: ComponentConnector[];
  };
}

export interface CachedCadMeshPart extends ExtractableMeshPart {
  partIndex: number;
  colorHex: string;
  triangleCount: number;
}

export interface CachedCadMeshBundle {
  fmt: Exclude<CadInputFormat, 'auto'>;
  sourceUnitNote: string;
  unitScale: number;
  preset: Exclude<CadAxisPreset, 'auto'>;
  rawBoundsSourceUnits: {
    min: [number, number, number];
    max: [number, number, number];
    size: [number, number, number];
  };
  baseWarnings: string[];
  options: CadConvertOptions;
  meshes: CachedCadMeshPart[];
}

interface InternalMesh {
  name: string;
  colorHex: string;
  /** Flat XYZ vertices in source coordinates */
  positions: number[];
  /** Triangle indices (triplets). If empty, positions are non-indexed triangle soup */
  indices: number[];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function sanitizeCode(raw: string, fallback = 'CAD_COMPONENT'): string {
  const cleaned = raw
    .replace(/\.[^.]+$/, '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

function rgbArrayToHex(rgb?: [number, number, number] | null): string {
  if (!rgb || rgb.length < 3) return '#94a3b8';
  const toByte = (v: number) => {
    const scaled = v <= 1.001 ? Math.round(Math.max(0, Math.min(1, v)) * 255) : Math.round(Math.max(0, Math.min(255, v)));
    return scaled.toString(16).padStart(2, '0');
  };
  return `#${toByte(rgb[0])}${toByte(rgb[1])}${toByte(rgb[2])}`;
}

function aciColorToHex(aci?: number): string {
  switch (aci) {
    case 1:
      return '#dc2626';
    case 2:
      return '#ca8a04';
    case 3:
      return '#16a34a';
    case 4:
      return '#0891b2';
    case 5:
      return '#2563eb';
    case 6:
      return '#9333ea';
    case 7:
      return '#0f172a';
    case 8:
    case 9:
      return '#64748b';
    default:
      return '#0f172a';
  }
}

export function detectCadFormat(filename?: string, contentText?: string, buffer?: Buffer): Exclude<CadInputFormat, 'auto'> {
  const lower = (filename || '').toLowerCase();
  if (lower.endsWith('.dxf')) return 'dxf';
  if (lower.endsWith('.svg')) return 'svg';
  if (lower.endsWith('.step') || lower.endsWith('.stp')) return 'step';
  if (lower.endsWith('.iges') || lower.endsWith('.igs')) return 'iges';
  if (lower.endsWith('.brep')) return 'brep';
  if (lower.endsWith('.obj')) return 'obj';
  if (lower.endsWith('.stl')) return 'stl';
  if (lower.endsWith('.glb')) return 'glb';
  if (lower.endsWith('.gltf')) return 'gltf';

  if (buffer && buffer.length >= 4 && buffer.toString('ascii', 0, 4) === 'glTF') {
    return 'glb';
  }
  const head = (contentText ?? buffer?.toString('utf8', 0, Math.min(buffer.length, 2048)) ?? '').trim();
  if (head.includes('ISO-10303-21')) return 'step';
  if (head.startsWith('<svg') || head.includes('<svg')) return 'svg';
  if (/^\s*0\s*[\r\n]+\s*SECTION/m.test(head) || head.includes('ENTITIES')) return 'dxf';
  if (head.startsWith('{') && head.includes('"asset"')) return 'gltf';
  if (/^solid\s+/i.test(head) && head.includes('facet normal')) return 'stl';
  if (buffer && buffer.length >= 84) {
    const triCount = buffer.readUInt32LE(80);
    if (84 + triCount * 50 === buffer.length) return 'stl';
  }
  if (/^(v|vn|vt|o|g)\s+/m.test(head)) return 'obj';

  throw new Error('Не удалось определить формат файла. Укажите format явно (dxf, svg, step, iges, obj, stl, glb, gltf).');
}

function getSvgHeaderDimensionsMm(svgText: string): { width: number; height: number; unitNote: string } {
  const vbMatch = svgText.match(/viewBox=["']\s*([-\d.]+)[,\s]+([-\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)\s*["']/i);
  const wAttr = svgText.match(/\bwidth=["']\s*([\d.]+)\s*(mm|cm|in|pt|px)?\s*["']/i);
  const hAttr = svgText.match(/\bheight=["']\s*([\d.]+)\s*(mm|cm|in|pt|px)?\s*["']/i);

  const convertToMm = (val: number, unit?: string) => {
    switch ((unit || '').toLowerCase()) {
      case 'cm':
        return val * 10;
      case 'in':
        return val * 25.4;
      case 'pt':
        return (val * 25.4) / 72;
      case 'px':
        return (val * 25.4) / 96;
      default:
        return val;
    }
  };

  if (wAttr && hAttr && (wAttr[2]?.toLowerCase() === 'mm' || !vbMatch)) {
    return {
      width: round2(convertToMm(parseFloat(wAttr[1]), wAttr[2])),
      height: round2(convertToMm(parseFloat(hAttr[1]), hAttr[2])),
      unitNote: wAttr[2] || 'px/unitless',
    };
  }
  if (vbMatch) {
    return {
      width: round2(parseFloat(vbMatch[3])),
      height: round2(parseFloat(vbMatch[4])),
      unitNote: wAttr?.[2] || 'viewBox units (assumed mm)',
    };
  }
  return { width: 54, height: 85, unitNote: 'fallback default (missing viewBox)' };
}

function sanitizeAndNormalizeSvg(
  svgRaw: string,
  code: string
): { svg2d: string; width: number; height: number; unitNote: string; warnings: string[]; groupNames: string[] } {
  const warnings: string[] = [];
  const { width, height, unitNote } = getSvgHeaderDimensionsMm(svgRaw);

  let cleaned = svgRaw
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  if (/<script|<style|\bon[a-z]+=/i.test(svgRaw)) {
    warnings.push('Из исходного SVG удалены небезопасные теги <script>/<style> или on* обработчики.');
  }

  // Извлекаем или подгоняем корневой <svg>
  const vbMatch = cleaned.match(/viewBox=["']\s*([-\d.]+)[,\s]+([-\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)\s*["']/i);
  if (!vbMatch) {
    cleaned = cleaned.replace(/<svg\b/i, `<svg viewBox="0 0 ${width} ${height}"`);
    warnings.push(`В исходном SVG отсутствовал viewBox — выставлен viewBox="0 0 ${width} ${height}".`);
  }

  cleaned = cleaned
    .replace(/<svg\b([^>]*)>/i, (_, attrs: string) => {
      let next = attrs
        .replace(/\bwidth\s*=\s*["'][^"']*["']/gi, '')
        .replace(/\bheight\s*=\s*["'][^"']*["']/gi, '')
        .replace(/\bid\s*=\s*["'][^"']*["']/gi, '');
      next = ` xmlns="http://www.w3.org/2000/svg" id="${code}_Front" width="${width}mm" height="${height}mm" ${next.trim()}`;
      return `<svg ${next.replace(/\s+/g, ' ').trim()}>`;
    });

  // Изоляция id внутри <defs> префиксом code_
  const idMap = new Map<string, string>();
  const defsMatch = cleaned.match(/<defs[\s\S]*?<\/defs>/i);
  if (defsMatch) {
    let defsBlock = defsMatch[0];
    defsBlock = defsBlock.replace(/\bid=["']([^"']+)["']/gi, (_, origId: string) => {
      const nextId = origId.startsWith(`${code}_`) ? origId : `${code}_${origId}`;
      idMap.set(origId, nextId);
      return `id="${nextId}"`;
    });
    cleaned = cleaned.replace(defsMatch[0], defsBlock);
    for (const [origId, nextId] of idMap.entries()) {
      cleaned = cleaned
        .replace(new RegExp(`url\\(#${origId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\)`, 'g'), `url(#${nextId})`)
        .replace(new RegExp(`href=["']#${origId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`, 'g'), `href="#${nextId}"`);
    }
  }

  const groupNames: string[] = [];
  const gMatches = cleaned.matchAll(/<g[^>]*\bid=["']([^"']+)["']/gi);
  for (const m of gMatches) {
    groupNames.push(m[1]);
  }

  return { svg2d: cleaned, width, height, unitNote, warnings, groupNames };
}

export function createDraftUgoSvg(
  code: string,
  title: string,
  domain: ComponentDomain,
  connectors: ComponentConnector[]
): string | null {
  const profile = CATEGORY_PROFILES[domain] ?? CATEGORY_PROFILES.generic;
  if (!profile.supportsUgo) return null;
  const label = domain === 'hydraulic' ? 'V' : 'A';
  if (domain === 'hydraulic') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="32mm" height="28mm" viewBox="0 0 32 28" id="${code}_UGO">
  <g stroke="#0f172a" stroke-width="0.55" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <line x1="2" y1="16" x2="7" y2="16" />
    <line x1="25" y1="16" x2="30" y2="16" />
    <line x1="16" y1="2" x2="16" y2="7" />
    <polygon points="7,12 7,20 14,16" />
    <polygon points="25,12 25,20 18,16" />
    <polygon points="12,7 20,7 16,14" />
    <circle cx="16" cy="16" r="2.2" fill="#ffffff" />
  </g>
  <text x="27" y="9" font-family="Arial, sans-serif" font-size="3.2" font-weight="bold" fill="#0f172a">${code.slice(0, 10)}</text>
</svg>`;
  }

  const topCount = Math.max(1, connectors.filter((c) => c.pos2d.side === 'top').length);
  const w = Math.max(24, topCount * 8 + 8);
  const h = 34;
  const cx = w / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}" id="${code}_UGO">
  <g stroke="#0f172a" stroke-width="0.55" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <rect x="4" y="7" width="${w - 8}" height="20" />
    <line x1="${cx}" y1="2" x2="${cx}" y2="7" />
    <line x1="${cx}" y1="27" x2="${cx}" y2="32" />
  </g>
  <text x="${cx}" y="18" text-anchor="middle" font-family="Arial, sans-serif" font-size="4.2" font-weight="bold" fill="#0f172a">${label}</text>
  <text x="${cx}" y="23.5" text-anchor="middle" font-family="Arial, sans-serif" font-size="2.3" fill="#334155">${(title || code).slice(0, 14)}</text>
</svg>`;
}

interface Transform2D {
  tx: number;
  ty: number;
  sx: number;
  sy: number;
  rotRad: number;
}

function applyTransform2D(pt: { x: number; y: number }, tr: Transform2D): { x: number; y: number } {
  const x = pt.x * tr.sx;
  const y = pt.y * tr.sy;
  const c = Math.cos(tr.rotRad);
  const s = Math.sin(tr.rotRad);
  return {
    x: x * c - y * s + tr.tx,
    y: x * s + y * c + tr.ty,
  };
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function convertDxfToRuBim(
  dxfText: string,
  options: CadConvertOptions
): CadConversionResult {
  const parser = new DxfParser();
  const parsed = parser.parseSync(dxfText);
  if (!parsed || !Array.isArray(parsed.entities)) {
    throw new Error('Не удалось распарсить DXF: пустой файл или отсутствуют сущности ENTITIES.');
  }

  const warnings: string[] = [];
  const insUnitsRaw = Number((parsed.header as Record<string, unknown> | undefined)?.$INSUNITS ?? 0);
  let autoUnitScale = 1;
  let unitLabel = 'millimeters (assumed / $INSUNITS=4)';

  switch (insUnitsRaw) {
    case 1:
      autoUnitScale = 25.4;
      unitLabel = 'inches ($INSUNITS=1 → ×25.4 мм)';
      break;
    case 2:
      autoUnitScale = 304.8;
      unitLabel = 'feet ($INSUNITS=2 → ×304.8 мм)';
      break;
    case 4:
      autoUnitScale = 1;
      unitLabel = 'millimeters ($INSUNITS=4)';
      break;
    case 5:
      autoUnitScale = 10;
      unitLabel = 'centimeters ($INSUNITS=5 → ×10 мм)';
      break;
    case 6:
      autoUnitScale = 1000;
      unitLabel = 'meters ($INSUNITS=6 → ×1000 мм)';
      break;
    default:
      unitLabel = 'unitless ($INSUNITS=0, принято 1 ед. = 1 мм)';
      break;
  }

  const unitScale = options.unitScale && options.unitScale > 0 ? options.unitScale : autoUnitScale;
  if (options.unitScale) {
    unitLabel = `override scale ×${options.unitScale} (DXF header: ${insUnitsRaw})`;
  }

  interface FlatPrimitive {
    layer: string;
    colorHex: string;
    kind: 'line' | 'polyline' | 'circle' | 'arc' | 'text';
    points?: Array<{ x: number; y: number; bulge?: number }>;
    closed?: boolean;
    cx?: number;
    cy?: number;
    r?: number;
    startAngleDeg?: number;
    endAngleDeg?: number;
    text?: string;
    textHeight?: number;
  }

  const primitives: FlatPrimitive[] = [];
  const blocks = parsed.blocks || {};

  const collectEntity = (ent: DxfEntity, tr: Transform2D, depth = 0) => {
    if (depth > 5) return;
    const layer = ent.layer || '0';
    const colorHex = aciColorToHex(ent.colorIndex);

    if (ent.type === 'INSERT' && ent.name && blocks[ent.name]?.entities) {
      const b = blocks[ent.name];
      const pos = ent.position || { x: 0, y: 0 };
      const bOrigin = b.position || { x: 0, y: 0 };
      const subTr: Transform2D = {
        tx: tr.tx + (pos.x - bOrigin.x) * tr.sx,
        ty: tr.ty + (pos.y - bOrigin.y) * tr.sy,
        sx: tr.sx * (ent.xScale ?? 1),
        sy: tr.sy * (ent.yScale ?? 1),
        rotRad: tr.rotRad + ((ent.rotation ?? 0) * Math.PI) / 180,
      };
      for (const child of b.entities || []) {
        collectEntity(child, subTr, depth + 1);
      }
      return;
    }

    if (ent.type === 'LINE' && ent.vertices && ent.vertices.length >= 2) {
      const p0 = applyTransform2D(ent.vertices[0], tr);
      const p1 = applyTransform2D(ent.vertices[1], tr);
      primitives.push({ layer, colorHex, kind: 'line', points: [p0, p1] });
    } else if ((ent.type === 'LWPOLYLINE' || ent.type === 'POLYLINE') && ent.vertices && ent.vertices.length >= 2) {
      const pts = ent.vertices.map((v: DxfVertex) => {
        const p = applyTransform2D(v, tr);
        return { x: p.x, y: p.y, bulge: v.bulge };
      });
      primitives.push({ layer, colorHex, kind: 'polyline', points: pts, closed: Boolean(ent.shape) });
    } else if (ent.type === 'CIRCLE' && ent.center && ent.radius) {
      const c = applyTransform2D(ent.center, tr);
      const r = Math.abs(ent.radius * Math.max(Math.abs(tr.sx), Math.abs(tr.sy)));
      primitives.push({ layer, colorHex, kind: 'circle', cx: c.x, cy: c.y, r });
    } else if (ent.type === 'ARC' && ent.center && ent.radius !== undefined) {
      const c = applyTransform2D(ent.center, tr);
      const r = Math.abs(ent.radius * Math.max(Math.abs(tr.sx), Math.abs(tr.sy)));
      const rotDeg = (tr.rotRad * 180) / Math.PI;
      primitives.push({
        layer,
        colorHex,
        kind: 'arc',
        cx: c.x,
        cy: c.y,
        r,
        startAngleDeg: (ent.startAngle ?? 0) + rotDeg,
        endAngleDeg: (ent.endAngle ?? 90) + rotDeg,
      });
    } else if (ent.type === 'ELLIPSE' && ent.center && ent.majorAxisEndPoint) {
      const c = applyTransform2D(ent.center, tr);
      const rx = Math.hypot(ent.majorAxisEndPoint.x, ent.majorAxisEndPoint.y) * Math.abs(tr.sx);
      const ry = rx * (ent.axisRatio ?? 1);
      const pts: Array<{ x: number; y: number }> = [];
      const baseAngle = Math.atan2(ent.majorAxisEndPoint.y, ent.majorAxisEndPoint.x);
      for (let i = 0; i < 24; i++) {
        const t = (i / 24) * Math.PI * 2;
        const lx = rx * Math.cos(t);
        const ly = ry * Math.sin(t);
        pts.push({
          x: c.x + lx * Math.cos(baseAngle) - ly * Math.sin(baseAngle),
          y: c.y + lx * Math.sin(baseAngle) + ly * Math.cos(baseAngle),
        });
      }
      primitives.push({ layer, colorHex, kind: 'polyline', points: pts, closed: true });
    } else if (ent.type === 'SPLINE') {
      const srcPts = ent.fitPoints?.length ? ent.fitPoints : ent.controlPoints;
      if (srcPts && srcPts.length >= 2) {
        primitives.push({
          layer,
          colorHex,
          kind: 'polyline',
          points: srcPts.map((p) => applyTransform2D(p, tr)),
          closed: false,
        });
      }
    } else if ((ent.type === 'TEXT' || ent.type === 'MTEXT') && ent.text) {
      const basePt = ent.startPoint || ent.position;
      if (basePt) {
        const p = applyTransform2D(basePt, tr);
        const cleanTxt = ent.text.replace(/\\[A-Za-z][^;]*;/g, '').replace(/[{}]/g, '').trim();
        if (cleanTxt) {
          primitives.push({
            layer,
            colorHex,
            kind: 'text',
            cx: p.x,
            cy: p.y,
            text: cleanTxt,
            textHeight: (ent.textHeight || ent.height || 2.5) * Math.abs(tr.sy),
          });
        }
      }
    }
  };

  for (const ent of parsed.entities) {
    collectEntity(ent, { tx: 0, ty: 0, sx: 1, sy: 1, rotRad: 0 });
  }

  if (primitives.length === 0) {
    throw new Error('В DXF не найдено поддерживаемых геометрических примитивов (LINE, LWPOLYLINE, CIRCLE, ARC, TEXT).');
  }

  // Считаем сырой BoundingBox в единицах DXF
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const expandPoint = (x: number, y: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  };

  for (const p of primitives) {
    if (p.points) {
      for (const pt of p.points) expandPoint(pt.x, pt.y);
    } else if (p.kind === 'circle' && p.cx !== undefined && p.cy !== undefined && p.r !== undefined) {
      expandPoint(p.cx - p.r, p.cy - p.r);
      expandPoint(p.cx + p.r, p.cy + p.r);
    } else if (p.kind === 'arc' && p.cx !== undefined && p.cy !== undefined && p.r !== undefined) {
      const a0 = ((p.startAngleDeg ?? 0) * Math.PI) / 180;
      const a1 = ((p.endAngleDeg ?? 0) * Math.PI) / 180;
      expandPoint(p.cx + p.r * Math.cos(a0), p.cy + p.r * Math.sin(a0));
      expandPoint(p.cx + p.r * Math.cos(a1), p.cy + p.r * Math.sin(a1));
      for (const deg of [0, 90, 180, 270]) {
        const start = ((p.startAngleDeg ?? 0) % 360 + 360) % 360;
        const end = ((p.endAngleDeg ?? 0) % 360 + 360) % 360;
        const inArc = start <= end ? deg >= start && deg <= end : deg >= start || deg <= end;
        if (inArc) {
          const rad = (deg * Math.PI) / 180;
          expandPoint(p.cx + p.r * Math.cos(rad), p.cy + p.r * Math.sin(rad));
        }
      }
    } else if (p.kind === 'text' && p.cx !== undefined && p.cy !== undefined) {
      expandPoint(p.cx, p.cy);
    }
  }

  const rawW = Math.max(0.001, maxX - minX);
  const rawH = Math.max(0.001, maxY - minY);
  const widthMm = round2(rawW * unitScale);
  const heightMm = round2(rawH * unitScale);
  const depthMm = round2(options.defaultDepthMm && options.defaultDepthMm > 0 ? options.defaultDepthMm : 67.5);

  if (widthMm < 3 || heightMm < 3) {
    warnings.push(
      `Полученный габарит (${widthMm} × ${heightMm} мм) слишком мал — возможно, DXF сохранён в метрах или сантиметрах. Передайте unitScale=1000 или 10.`
    );
  } else if (widthMm > 2500 || heightMm > 2500) {
    warnings.push(
      `Полученный габарит (${widthMm} × ${heightMm} мм) очень велик — проверьте $INSUNITS или обрезку рамки/основной надписи чертежа в DXF.`
    );
  }

  // DXF Y вверх -> SVG Y вниз
  const toSvgX = (dx: number) => round2((dx - minX) * unitScale);
  const toSvgY = (dy: number) => round2((maxY - dy) * unitScale);

  const code = sanitizeCode(options.code || options.filename || 'DXF_COMPONENT');
  const domain: ComponentDomain = options.domain || 'electrical';
  const layerBuckets = new Map<string, { elements: string[]; count: number; minX: number; minY: number; maxX: number; maxY: number; color: string }>();

  const anchorCandidates: CadAnchorCandidate[] = [];
  const defaultInward = options.defaultInwardOffsetMm ?? (domain === 'hydraulic' ? 13.5 : 10);

  for (const p of primitives) {
    if (!layerBuckets.has(p.layer)) {
      layerBuckets.set(p.layer, {
        elements: [],
        count: 0,
        minX: Infinity,
        minY: Infinity,
        maxX: -Infinity,
        maxY: -Infinity,
        color: p.colorHex,
      });
    }
    const bucket = layerBuckets.get(p.layer)!;
    bucket.count += 1;

    const strokeW = Math.max(0.18, Math.min(0.45, Math.min(widthMm, heightMm) * 0.004)).toFixed(2);

    if (p.kind === 'line' && p.points?.length === 2) {
      const x1 = toSvgX(p.points[0].x);
      const y1 = toSvgY(p.points[0].y);
      const x2 = toSvgX(p.points[1].x);
      const y2 = toSvgY(p.points[1].y);
      bucket.elements.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${p.colorHex}" stroke-width="${strokeW}" />`);
      bucket.minX = Math.min(bucket.minX, x1, x2);
      bucket.maxX = Math.max(bucket.maxX, x1, x2);
      bucket.minY = Math.min(bucket.minY, y1, y2);
      bucket.maxY = Math.max(bucket.maxY, y1, y2);
    } else if (p.kind === 'polyline' && p.points && p.points.length >= 2) {
      let d = `M ${toSvgX(p.points[0].x)} ${toSvgY(p.points[0].y)}`;
      for (let i = 0; i < p.points.length; i++) {
        const cur = p.points[i];
        const nextIdx = i + 1;
        if (nextIdx >= p.points.length && !p.closed) break;
        const nxt = p.points[nextIdx % p.points.length];
        const x1 = toSvgX(cur.x);
        const y1 = toSvgY(cur.y);
        const x2 = toSvgX(nxt.x);
        const y2 = toSvgY(nxt.y);
        bucket.minX = Math.min(bucket.minX, x1, x2);
        bucket.maxX = Math.max(bucket.maxX, x1, x2);
        bucket.minY = Math.min(bucket.minY, y1, y2);
        bucket.maxY = Math.max(bucket.maxY, y1, y2);
        if (cur.bulge && Math.abs(cur.bulge) > 1e-4) {
          const chord = Math.hypot(x2 - x1, y2 - y1);
          const theta = 4 * Math.atan(Math.abs(cur.bulge));
          const rad = round2(chord / (2 * Math.sin(theta / 2)));
          const largeArc = Math.abs(cur.bulge) > 1 ? 1 : 0;
          const sweep = cur.bulge > 0 ? 0 : 1;
          d += ` A ${rad} ${rad} 0 ${largeArc} ${sweep} ${x2} ${y2}`;
        } else {
          d += ` L ${x2} ${y2}`;
        }
      }
      if (p.closed) d += ' Z';
      bucket.elements.push(`<path d="${d}" fill="none" stroke="${p.colorHex}" stroke-width="${strokeW}" />`);
    } else if (p.kind === 'circle' && p.cx !== undefined && p.cy !== undefined && p.r !== undefined) {
      const cx = toSvgX(p.cx);
      const cy = toSvgY(p.cy);
      const r = round2(p.r * unitScale);
      bucket.elements.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${p.colorHex}" stroke-width="${strokeW}" />`);
      bucket.minX = Math.min(bucket.minX, cx - r);
      bucket.maxX = Math.max(bucket.maxX, cx + r);
      bucket.minY = Math.min(bucket.minY, cy - r);
      bucket.maxY = Math.max(bucket.maxY, cy + r);

      // Эвристика для поиска потенциальных клеммных винтов (диаметр 2..11 мм)
      if (r >= 1.0 && r <= 5.5 && anchorCandidates.length < 24) {
        const isTopHalf = cy < heightMm * 0.35;
        const isBottomHalf = cy > heightMm * 0.65;
        const side: 'top' | 'bottom' | 'left' | 'right' = isTopHalf
          ? 'top'
          : isBottomHalf
          ? 'bottom'
          : cx < widthMm * 0.5
          ? 'left'
          : 'right';
        const dir2d =
          side === 'top'
            ? { dx: 0, dy: -1 }
            : side === 'bottom'
            ? { dx: 0, dy: 1 }
            : side === 'left'
            ? { dx: -1, dy: 0 }
            : { dx: 1, dy: 0 };
        const dir3d = { dx: dir2d.dx, dy: 0, dz: dir2d.dy };
        const px2d = side === 'left' ? 0 : side === 'right' ? widthMm : cx;
        const py2d = side === 'top' ? 0 : side === 'bottom' ? heightMm : cy;
        anchorCandidates.push({
          id: `TERM_${anchorCandidates.length + 1}`,
          reason: `Окружность R=${r} мм на слое "${p.layer}"`,
          side,
          suggestedConnectorKind: domain === 'hydraulic' ? 'pipe' : 'electrical',
          pos2d: { x: round2(px2d), y: round2(py2d), side, direction: dir2d },
          pos3d: {
            x: round2(px2d - widthMm / 2),
            y: round2(depthMm * 0.42),
            z: round2(py2d - heightMm / 2),
            side,
            direction: dir3d,
          },
          inwardOffsetMm: defaultInward,
          radiusOrDnHintMm: r,
        });
      }
    } else if (p.kind === 'arc' && p.cx !== undefined && p.cy !== undefined && p.r !== undefined) {
      const cx = toSvgX(p.cx);
      const cy = toSvgY(p.cy);
      const r = round2(p.r * unitScale);
      const a0 = ((p.startAngleDeg ?? 0) * Math.PI) / 180;
      const a1 = ((p.endAngleDeg ?? 90) * Math.PI) / 180;
      const x1 = round2(cx + r * Math.cos(a0));
      const y1 = round2(cy - r * Math.sin(a0));
      const x2 = round2(cx + r * Math.cos(a1));
      const y2 = round2(cy - r * Math.sin(a1));
      let sweepAngle = (p.endAngleDeg ?? 90) - (p.startAngleDeg ?? 0);
      while (sweepAngle <= 0) sweepAngle += 360;
      const largeArc = sweepAngle > 180 ? 1 : 0;
      bucket.elements.push(`<path d="M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 0 ${x2} ${y2}" fill="none" stroke="${p.colorHex}" stroke-width="${strokeW}" />`);
      bucket.minX = Math.min(bucket.minX, x1, x2);
      bucket.maxX = Math.max(bucket.maxX, x1, x2);
      bucket.minY = Math.min(bucket.minY, y1, y2);
      bucket.maxY = Math.max(bucket.maxY, y1, y2);
    } else if (p.kind === 'text' && p.cx !== undefined && p.cy !== undefined && p.text) {
      const tx = toSvgX(p.cx);
      const ty = toSvgY(p.cy);
      const fs = round2(Math.max(1.5, Math.min(12, p.textHeight || 2.5)));
      bucket.elements.push(
        `<text x="${tx}" y="${ty}" font-family="Arial, sans-serif" font-size="${fs}" fill="${p.colorHex}">${escapeXml(p.text)}</text>`
      );
      bucket.minX = Math.min(bucket.minX, tx);
      bucket.maxX = Math.max(bucket.maxX, tx);
      bucket.minY = Math.min(bucket.minY, ty);
      bucket.maxY = Math.max(bucket.maxY, ty);
    }
  }

  const layerGroups: string[] = [];
  const parts: CadDiagnosticPart[] = [];

  for (const [layerName, b] of layerBuckets.entries()) {
    layerGroups.push(`  <g id="${code}_layer_${sanitizeCode(layerName, '0')}" data-dxf-layer="${escapeXml(layerName)}">\n    ${b.elements.join('\n    ')}\n  </g>`);
    if (Number.isFinite(b.minX)) {
      const min3x = round2(b.minX - widthMm / 2);
      const max3x = round2(b.maxX - widthMm / 2);
      const min3z = round2(b.minY - heightMm / 2);
      const max3z = round2(b.maxY - heightMm / 2);
      parts.push({
        name: layerName,
        kind: 'dxf_layer',
        colorHex: b.color,
        entityCount: b.count,
        boundsMm: {
          min: [min3x, 0, min3z],
          max: [max3x, depthMm, max3z],
          size: [round2(b.maxX - b.minX), depthMm, round2(b.maxY - b.minY)],
          center: [round2((min3x + max3x) / 2), round2(depthMm / 2), round2((min3z + max3z) / 2)],
        },
      });
    }
  }

  const svg2d = `<svg xmlns="http://www.w3.org/2000/svg" width="${widthMm}mm" height="${heightMm}mm" viewBox="0 0 ${widthMm} ${heightMm}" id="${code}_Front">
  <rect x="0" y="0" width="${widthMm}" height="${heightMm}" fill="#f8fafc" stroke="#cbd5e1" stroke-width="0.2" />
${layerGroups.join('\n')}
</svg>`;

  const connectors: ComponentConnector[] = anchorCandidates.slice(0, 12).map((a, idx) => ({
    id: a.id,
    connectorKind: a.suggestedConnectorKind,
    label: String(idx + 1),
    role: a.suggestedConnectorKind === 'pipe' ? 'pipe_supply' : idx % 2 === 0 ? 'power_in' : 'power_out',
    clampType: a.suggestedConnectorKind === 'pipe' ? 'thread_female' : 'screw',
    inwardOffsetMm: a.inwardOffsetMm,
    defaultWireColor: a.suggestedConnectorKind === 'pipe' ? '#0284c7' : '#2563eb',
    pos2d: a.pos2d,
    pos3d: a.pos3d,
  }));

  const dims: DimensionsMm = { width: widthMm, height: heightMm, depth: depthMm };
  const title = options.title || code;
  const categoryPath = parseCategoryPath(
    options.category,
    domain === 'hydraulic'
      ? 'Трубопроводная арматура'
      : domain === 'furniture'
      ? 'Мебель'
      : domain === 'architecture'
      ? 'Архитектура'
      : 'Импортированные из CAD'
  );
  const category = categoryPath.join('/');
  const profile = CATEGORY_PROFILES[domain] ?? CATEGORY_PROFILES.generic;
  const supportsDin = domain === 'electrical' && !isNonDinElectricalSubcategory(categoryPath);
  const finalConnectors = profile.supportsConnectors ? connectors : [];
  const finalAnchors = profile.supportsConnectors ? anchorCandidates : [];

  const meta: ComponentMeta = {
    title,
    domain,
    dinRail: supportsDin,
    manufacturer: options.manufacturer || 'Imported DXF',
    article: code,
    modules: supportsDin ? Math.max(1, Math.round(widthMm / 18)) : undefined,
    dimensionsMm: dims,
    mounting: supportsDin ? 'DIN-рейка 35 мм (импорт из DXF)' : profile.defaultMounting,
    description: `Сконвертировано из DXF (${unitLabel}). Габарит ${widthMm}×${heightMm}×${depthMm} мм, слоёв: ${parts.length}.`,
  };

  const geometry3dJson = createDefault3DJsonFromDimensions(code, dims, title, meta.manufacturer);
  const svgUgo = createDraftUgoSvg(code, title, domain, finalConnectors);

  return {
    ok: true,
    componentCode: code,
    category,
    domain,
    diagnostics: {
      detectedFormat: 'dxf',
      detectedSourceUnit: unitLabel,
      appliedUnitScaleToMm: unitScale,
      appliedAxisPreset: 'identity',
      axisTransformFormula: 'X_rubim = (X_dxf - minX)*scale - W/2; Z_rubim = (maxY - Y_dxf)*scale - H/2',
      rawBoundsSourceUnits: {
        min: [round2(minX), round2(minY), 0],
        max: [round2(maxX), round2(maxY), 0],
        size: [round2(rawW), round2(rawH), 0],
      },
      normalizedDimensionsMm: dims,
      normalizedBoundsRuBimMm: {
        min: [round2(-widthMm / 2), 0, round2(-heightMm / 2)],
        max: [round2(widthMm / 2), depthMm, round2(heightMm / 2)],
      },
      partsCount: parts.length,
      trianglesTotal: 0,
      entitiesTotal: primitives.length,
      parts,
      anchorCandidates: finalAnchors,
      warnings,
      checks: {
        has2d: true,
        hasUgo: Boolean(svgUgo),
        has3dJson: true,
        has3dJs: false,
        coordinateSystemValid: true,
        scaleLooksReasonableMm: widthMm >= 3 && widthMm <= 2500 && heightMm >= 3 && heightMm <= 2500,
        viewBoxMatchesMeta: true,
      },
    },
    rubimComponent: {
      id: `${category}/${code}`,
      code,
      categoryPath,
      meta,
      geometry3dJson,
      code3dJs: null,
      svg2d,
      svgUgo,
      connectors: finalConnectors,
    },
  };
}

function parseObjMeshes(objText: string): InternalMesh[] {
  const globalVertices: Array<[number, number, number]> = [];
  const buckets = new Map<string, InternalMesh>();
  let currentName = 'OBJ_Body';

  const getBucket = (name: string) => {
    if (!buckets.has(name)) {
      buckets.set(name, { name, colorHex: '#94a3b8', positions: [], indices: [] });
    }
    return buckets.get(name)!;
  };

  for (const rawLine of objText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/\s+/);
    const cmd = parts[0];

    if (cmd === 'v' && parts.length >= 4) {
      globalVertices.push([parseFloat(parts[1]), parseFloat(parts[2]), parseFloat(parts[3])]);
    } else if ((cmd === 'o' || cmd === 'g') && parts.length >= 2) {
      currentName = parts.slice(1).join('_');
    } else if (cmd === 'f' && parts.length >= 4) {
      const mesh = getBucket(currentName);
      const faceVerts: number[] = [];
      for (let i = 1; i < parts.length; i++) {
        const idxStr = parts[i].split('/')[0];
        let vIdx = parseInt(idxStr, 10);
        if (Number.isNaN(vIdx)) continue;
        if (vIdx < 0) vIdx = globalVertices.length + vIdx;
        else vIdx -= 1;
        if (vIdx >= 0 && vIdx < globalVertices.length) {
          faceVerts.push(vIdx);
        }
      }
      // Веерная триангуляция полигона
      for (let i = 1; i + 1 < faceVerts.length; i++) {
        const i0 = faceVerts[0];
        const i1 = faceVerts[i];
        const i2 = faceVerts[i + 1];
        const v0 = globalVertices[i0];
        const v1 = globalVertices[i1];
        const v2 = globalVertices[i2];
        const base = mesh.positions.length / 3;
        mesh.positions.push(v0[0], v0[1], v0[2], v1[0], v1[1], v1[2], v2[0], v2[1], v2[2]);
        mesh.indices.push(base, base + 1, base + 2);
      }
    }
  }

  return [...buckets.values()].filter((m) => m.positions.length > 0);
}

function parseStlMeshes(buf: Buffer): InternalMesh[] {
  const head = buf.toString('utf8', 0, Math.min(buf.length, 512));
  const positions: number[] = [];
  const indices: number[] = [];

  if (/^\s*solid\b/i.test(head) && head.includes('facet normal')) {
    const text = buf.toString('utf8');
    const re = /vertex\s+([-+\deE.]+)\s+([-+\deE.]+)\s+([-+\deE.]+)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      positions.push(parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3]));
    }
    for (let i = 0; i + 2 < positions.length / 3; i += 3) {
      indices.push(i, i + 1, i + 2);
    }
  } else if (buf.length >= 84) {
    const triCount = buf.readUInt32LE(80);
    const maxTris = Math.min(triCount, Math.floor((buf.length - 84) / 50));
    let offset = 84;
    for (let t = 0; t < maxTris; t++) {
      // skip normal (12 bytes)
      for (let v = 0; v < 3; v++) {
        const vOff = offset + 12 + v * 12;
        positions.push(
          buf.readFloatLE(vOff),
          buf.readFloatLE(vOff + 4),
          buf.readFloatLE(vOff + 8)
        );
      }
      const b = t * 3;
      indices.push(b, b + 1, b + 2);
      offset += 50;
    }
  }

  if (positions.length === 0) {
    throw new Error('STL файл не содержит вершин треугольников.');
  }
  return [{ name: 'STL_Solid', colorHex: '#94a3b8', positions, indices }];
}

function parseGltfOrGlbMeshes(buf: Buffer, isGlb: boolean): InternalMesh[] {
  interface GltfJson {
    buffers?: Array<{ uri?: string; byteLength: number }>;
    bufferViews?: Array<{ buffer: number; byteOffset?: number; byteLength: number; byteStride?: number }>;
    accessors?: Array<{ bufferView?: number; byteOffset?: number; componentType: number; count: number; type: string }>;
    materials?: Array<{ pbrMetallicRoughness?: { baseColorFactor?: [number, number, number, number] } }>;
    meshes?: Array<{
      name?: string;
      primitives: Array<{ attributes: { POSITION?: number }; indices?: number; material?: number }>;
    }>;
  }

  let json: GltfJson;
  let binChunk: Buffer | null = null;

  if (isGlb) {
    if (buf.length < 20 || buf.toString('ascii', 0, 4) !== 'glTF') {
      throw new Error('Некорректный заголовок GLB файла.');
    }
    let offset = 12;
    let jsonText = '';
    while (offset + 8 <= buf.length) {
      const chunkLen = buf.readUInt32LE(offset);
      const chunkType = buf.readUInt32LE(offset + 4);
      const chunkData = buf.subarray(offset + 8, offset + 8 + chunkLen);
      if (chunkType === 0x4e4f534a) {
        jsonText = chunkData.toString('utf8');
      } else if (chunkType === 0x004e4942) {
        binChunk = chunkData;
      }
      offset += 8 + chunkLen;
    }
    json = JSON.parse(jsonText) as GltfJson;
  } else {
    json = JSON.parse(buf.toString('utf8')) as GltfJson;
    const uri = json.buffers?.[0]?.uri;
    if (uri && uri.startsWith('data:')) {
      const base64Part = uri.split(',')[1] || '';
      binChunk = Buffer.from(base64Part, 'base64');
    }
  }

  if (!binChunk) {
    throw new Error('В glTF не найден встроенный BIN-буфер. Используйте .glb или glTF со встроенным base64-буфером.');
  }

  const readAccessorNumbers = (accIdx: number): number[] => {
    const acc = json.accessors?.[accIdx];
    if (!acc || acc.bufferView === undefined) return [];
    const view = json.bufferViews?.[acc.bufferView];
    if (!view) return [];
    const compCount = acc.type === 'VEC3' ? 3 : acc.type === 'VEC2' ? 2 : 1;
    const baseOff = (view.byteOffset ?? 0) + (acc.byteOffset ?? 0);
    const bytesPerComp =
      acc.componentType === 5126 || acc.componentType === 5125 ? 4 : acc.componentType === 5123 ? 2 : 1;
    const stride = view.byteStride && view.byteStride > 0 ? view.byteStride : compCount * bytesPerComp;
    const out: number[] = [];

    for (let i = 0; i < acc.count; i++) {
      const itemOff = baseOff + i * stride;
      for (let c = 0; c < compCount; c++) {
        const off = itemOff + c * bytesPerComp;
        if (off + bytesPerComp > binChunk!.length) break;
        if (acc.componentType === 5126) out.push(binChunk!.readFloatLE(off));
        else if (acc.componentType === 5125) out.push(binChunk!.readUInt32LE(off));
        else if (acc.componentType === 5123) out.push(binChunk!.readUInt16LE(off));
        else out.push(binChunk!.readUInt8(off));
      }
    }
    return out;
  };

  const outMeshes: InternalMesh[] = [];
  for (const [mIdx, meshDef] of (json.meshes || []).entries()) {
    for (const [pIdx, prim] of meshDef.primitives.entries()) {
      if (prim.attributes.POSITION === undefined) continue;
      const positions = readAccessorNumbers(prim.attributes.POSITION);
      const indices =
        prim.indices !== undefined
          ? readAccessorNumbers(prim.indices)
          : Array.from({ length: Math.floor(positions.length / 3) }, (_, i) => i);
      const colorFactor =
        prim.material !== undefined
          ? json.materials?.[prim.material]?.pbrMetallicRoughness?.baseColorFactor
          : undefined;
      const colorHex = colorFactor
        ? rgbArrayToHex([colorFactor[0], colorFactor[1], colorFactor[2]])
        : '#94a3b8';
      outMeshes.push({
        name: meshDef.name || `glTF_Part_${mIdx}_${pIdx}`,
        colorHex,
        positions,
        indices,
      });
    }
  }
  return outMeshes;
}

async function parseOcctMeshes(
  buf: Buffer,
  fmt: 'step' | 'iges' | 'brep'
): Promise<{
  meshes: InternalMesh[];
  linearDeflection: number;
  angularDeflection: number;
}> {
  const { spawn } = await import('node:child_process');
  const fs = await import('node:fs/promises');
  const os = await import('node:os');
  const path = await import('node:path');

  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'rubim-occt-'));
  const inPath = path.join(workDir, `input.${fmt}`);
  const outPath = path.join(workDir, 'output.json');
  const workerScript = path.join(process.cwd(), 'scripts', 'occt-parse-worker.mjs');

  try {
    await fs.writeFile(inPath, buf);

    await new Promise<void>((resolve, reject) => {
      const child = spawn(
        process.execPath,
        ['--max-old-space-size=1536', workerScript, inPath, fmt, outPath],
        { stdio: ['ignore', 'pipe', 'pipe'] }
      );
      let stderr = '';
      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString('utf8');
        if (stderr.length > 4000) stderr = stderr.slice(-4000);
      });
      const timer = setTimeout(() => {
        child.kill('SIGKILL');
        reject(
          new Error(
            `Превышен лимит времени серверного разбора ${fmt.toUpperCase()} (${(buf.length / (1024 * 1024)).toFixed(1)} МБ). Используйте локальный разбор в браузере (вкладка «Вьювер CAD / STEP»).`
          )
        );
      }, 50000);

      child.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });

      child.on('close', (code, signal) => {
        clearTimeout(timer);
        if (code === 0) {
          resolve();
        } else {
          const mb = (buf.length / (1024 * 1024)).toFixed(1);
          const isOom = signal === 'SIGKILL' || /memory|oom|heap|out of bounds|enlarge/i.test(stderr);
          reject(
            new Error(
              isOom
                ? `Сборка ${fmt.toUpperCase()} (${mb} МБ) превысила память серверного контейнера. Откройте файл во вкладке «Вьювер CAD / STEP» (разбор выполнится локально в браузере) или упростите сборку в САПР.`
                : stderr.trim() || `Ошибка серверного разбора ${fmt.toUpperCase()} (код ${code ?? signal}).`
            )
          );
        }
      });
    });

    const parsedJson = JSON.parse(await fs.readFile(outPath, 'utf8')) as {
      meshes: InternalMesh[];
      linearDeflection: number;
      angularDeflection: number;
    };
    return parsedJson;
  } finally {
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

function mapAxisPoint(
  x: number,
  y: number,
  z: number,
  preset: Exclude<CadAxisPreset, 'auto'>
): [number, number, number] {
  switch (preset) {
    case 'cad_z_up_to_rubim_vertical':
      // CAD Z-up -> RuBIM: X=X, Y=-Y (depth forward), Z=-Z (top=-H/2)
      return [x, -y, -z];
    case 'cad_z_up_front_plus_y':
      return [x, y, -z];
    case 'cad_y_up_to_rubim_vertical':
      // glTF/Three Y-up -> RuBIM: X=X, Y=Z, Z=-Y
      return [x, z, -y];
    case 'cad_z_up_to_rubim_pipe_plan':
      // Pipe accessory lying on XY plan with stem +Z -> RuBIM: X=X, Y=Z (stem forward), Z=-Y
      return [x, z, -y];
    case 'identity':
    default:
      return [x, y, z];
  }
}

function getAxisFormulaLabel(preset: Exclude<CadAxisPreset, 'auto'>): string {
  switch (preset) {
    case 'cad_z_up_to_rubim_vertical':
      return 'X_rubim = X_src; Y_rubim = -Y_src; Z_rubim = -Z_src';
    case 'cad_z_up_front_plus_y':
      return 'X_rubim = X_src; Y_rubim = Y_src; Z_rubim = -Z_src';
    case 'cad_y_up_to_rubim_vertical':
      return 'X_rubim = X_src; Y_rubim = Z_src; Z_rubim = -Y_src';
    case 'cad_z_up_to_rubim_pipe_plan':
      return 'X_rubim = X_src; Y_rubim = Z_src; Z_rubim = -Y_src';
    case 'identity':
      return 'X_rubim = X_src; Y_rubim = Y_src; Z_rubim = Z_src';
  }
}

function compactStridedMesh(
  positionsMm: number[],
  indices: number[],
  maxTris: number
): { posMm: number[]; idx: number[]; originalTris: number; keptTris: number } {
  const originalTris = Math.floor(indices.length / 3);
  if (originalTris <= maxTris || maxTris <= 0) {
    return {
      posMm: positionsMm.map((v) => round2(v)),
      idx: indices,
      originalTris,
      keptTris: originalTris,
    };
  }

  const step = Math.ceil(originalTris / maxTris);
  const remap = new Map<number, number>();
  const posMm: number[] = [];
  const idx: number[] = [];

  for (let t = 0; t < originalTris; t += step) {
    for (let k = 0; k < 3; k++) {
      const oldVert = indices[t * 3 + k];
      let newVert = remap.get(oldVert);
      if (newVert === undefined) {
        newVert = posMm.length / 3;
        remap.set(oldVert, newVert);
        const base = oldVert * 3;
        posMm.push(
          round2(positionsMm[base] ?? 0),
          round2(positionsMm[base + 1] ?? 0),
          round2(positionsMm[base + 2] ?? 0)
        );
      }
      idx.push(newVert);
    }
  }

  return {
    posMm,
    idx,
    originalTris,
    keptTris: Math.floor(idx.length / 3),
  };
}

export function buildMesh3dJs(
  code: string,
  meshes: Array<{
    partIndex?: number;
    name: string;
    colorHex: string;
    positionsMm: number[];
    indices: number[];
  }>
): { code3dJs: string; decimatedFromTris: number; decimatedToTris: number } {
  const maxTotalTris = 45000;
  const totalOrigTris = meshes.reduce((acc, m) => acc + Math.floor(m.indices.length / 3), 0);
  const minPerMesh = Math.min(24, Math.max(4, Math.floor(maxTotalTris / Math.max(1, meshes.length))));

  let keptTotalTris = 0;
  // Квантуем координаты в мм до 2 знаков, при избытке полигонов пропорционально прореживаем с переиндексацией вершин
  const compactParts = meshes.map((m, idx) => {
    const origTris = Math.floor(m.indices.length / 3);
    const budget =
      totalOrigTris > maxTotalTris
        ? Math.max(minPerMesh, Math.floor((origTris / Math.max(1, totalOrigTris)) * maxTotalTris))
        : origTris;
    const compacted = compactStridedMesh(m.positionsMm, m.indices, budget);
    keptTotalTris += compacted.keptTris;
    return {
      partIndex: m.partIndex ?? idx,
      name: m.name,
      color: m.colorHex,
      posMm: compacted.posMm,
      idx: compacted.idx,
    };
  });

  const code3dJs = `// Auto-generated by RuBIM CAD Converter for ${code} (1 Three.js unit = 10 mm)
export default function createModel(THREE) {
  const group = new THREE.Group();
  group.name = ${JSON.stringify(code)};

  const parts = ${JSON.stringify(compactParts)};

  for (let pIdx = 0; pIdx < parts.length; pIdx++) {
    const part = parts[pIdx];
    const posArr = new Float32Array(part.posMm.length);
    for (let i = 0; i < part.posMm.length; i++) {
      posArr[i] = part.posMm[i] / 10;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    if (Array.isArray(part.idx) && part.idx.length > 0) {
      geo.setIndex(part.idx);
    }
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: part.color || '#94a3b8',
      roughness: 0.36,
      metalness: 0.25,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = part.name;
    mesh.userData.partIndex = typeof part.partIndex === 'number' ? part.partIndex : pIdx;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  return { group };
}
`;

  return {
    code3dJs,
    decimatedFromTris: totalOrigTris,
    decimatedToTris: keptTotalTris,
  };
}

export function projectMeshesToSvg2d(
  code: string,
  dims: DimensionsMm,
  meshes: Array<{
    partIndex?: number;
    name: string;
    colorHex: string;
    positionsMm: number[];
    indices: number[];
    bounds: { min: [number, number, number]; max: [number, number, number] };
  }>
): string {
  const w = dims.width;
  const h = dims.height;

  // Сортируем детали сзади вперёд по среднему Y
  const sorted = meshes
    .map((m, idx) => ({ m, partIndex: m.partIndex ?? idx }))
    .sort(
      (a, b) =>
        (a.m.bounds.min[1] + a.m.bounds.max[1]) / 2 - (b.m.bounds.min[1] + b.m.bounds.max[1]) / 2
    );

  // Глобальный бюджет полигонов для 2D SVG, чтобы крупные STEP-сборки не раздували SVG
  const globalPolyBudget = 2500;
  const perPartCap = Math.max(8, Math.floor(globalPolyBudget / Math.max(1, sorted.length)));
  const layersSvg: string[] = [];

  for (const { m, partIndex } of sorted) {
    const triCount = Math.floor(m.indices.length / 3);
    const step = triCount > perPartCap ? Math.ceil(triCount / perPartCap) : 1;
    const polys: string[] = [];

    // Проекция ограничивающего прямоугольника детали + видимые рёбра сетки
    const bx = round2(m.bounds.min[0] + w / 2);
    const by = round2(m.bounds.min[2] + h / 2);
    const bw = round2(m.bounds.max[0] - m.bounds.min[0]);
    const bh = round2(m.bounds.max[2] - m.bounds.min[2]);

    for (let t = 0; t < triCount; t += step) {
      const i0 = m.indices[t * 3] * 3;
      const i1 = m.indices[t * 3 + 1] * 3;
      const i2 = m.indices[t * 3 + 2] * 3;
      const x0 = round1(m.positionsMm[i0] + w / 2);
      const y0 = round1(m.positionsMm[i0 + 2] + h / 2);
      const x1 = round1(m.positionsMm[i1] + w / 2);
      const y1 = round1(m.positionsMm[i1 + 2] + h / 2);
      const x2 = round1(m.positionsMm[i2] + w / 2);
      const y2 = round1(m.positionsMm[i2 + 2] + h / 2);

      // Отбрасываем вырожденные по фронтальной проекции треугольники
      const area2 = Math.abs((x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0));
      if (area2 < 0.08) continue;
      polys.push(`<polygon points="${x0},${y0} ${x1},${y1} ${x2},${y2}" />`);
    }

    layersSvg.push(
      `  <g id="${code}_${sanitizeCode(m.name, 'part')}_${partIndex}" data-part-index="${partIndex}" data-cad-part="${escapeXml(m.name)}" fill="${m.colorHex}" fill-opacity="0.72" stroke="#1e293b" stroke-width="0.12" stroke-linejoin="round">
    <rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="none" stroke="#94a3b8" stroke-dasharray="1.2 1.2" stroke-width="0.15" />
    ${polys.join('\n    ')}
  </g>`
    );
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}" id="${code}_Front">
  <rect x="0" y="0" width="${w}" height="${h}" fill="#f8fafc" fill-opacity="0.25" stroke="#cbd5e1" stroke-width="0.2" />
${layersSvg.join('\n')}
</svg>`;
}

function build3dResultFromMeshes(params: {
  meshes: CachedCadMeshPart[];
  fmt: Exclude<CadInputFormat, 'auto'>;
  sourceUnitNote: string;
  unitScale: number;
  preset: Exclude<CadAxisPreset, 'auto'>;
  rawBoundsSourceUnits: {
    min: [number, number, number];
    max: [number, number, number];
    size: [number, number, number];
  };
  baseWarnings: string[];
  options: CadConvertOptions;
  excludedCount?: number;
}): CadConversionResult {
  const {
    meshes,
    fmt,
    sourceUnitNote,
    unitScale,
    preset,
    rawBoundsSourceUnits,
    baseWarnings,
    options: opts,
    excludedCount = 0,
  } = params;

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (const m of meshes) {
    if (m.bounds.min[0] < minX) minX = m.bounds.min[0];
    if (m.bounds.min[1] < minY) minY = m.bounds.min[1];
    if (m.bounds.min[2] < minZ) minZ = m.bounds.min[2];
    if (m.bounds.max[0] > maxX) maxX = m.bounds.max[0];
    if (m.bounds.max[1] > maxY) maxY = m.bounds.max[1];
    if (m.bounds.max[2] > maxZ) maxZ = m.bounds.max[2];
  }

  const widthMm = Math.max(0.2, round2(maxX - minX));
  const depthMm = Math.max(0.2, round2(maxY - minY));
  const heightMm = Math.max(0.2, round2(maxZ - minZ));
  const warnings = [...baseWarnings];

  if (excludedCount > 0) {
    warnings.unshift(`Исключено скрытых деталей сборки перед сохранением: ${excludedCount} шт.`);
  }
  if (widthMm < 3 || heightMm < 3 || depthMm < 3) {
    warnings.push(
      `Один из габаритов слишком мал (${widthMm}×${heightMm}×${depthMm} мм). Проверьте unitScale и axisPreset.`
    );
  } else if (widthMm > 2500 || heightMm > 2500 || depthMm > 2500) {
    warnings.push(
      `Модель слишком велика (${widthMm}×${heightMm}×${depthMm} мм). Проверьте единицы исходника (unitScale).`
    );
  }

  const materials: Record<string, { color: string; roughness: number; metalness: number }> = {};
  const parts: CadDiagnosticPart[] = [];
  let trianglesTotal = 0;

  for (const m of meshes) {
    materials[m.materialKey] = { color: m.colorHex, roughness: 0.36, metalness: 0.25 };
    trianglesTotal += m.triangleCount;
    const sx = Math.max(0.2, round2(m.bounds.max[0] - m.bounds.min[0]));
    const sy = Math.max(0.2, round2(m.bounds.max[1] - m.bounds.min[1]));
    const sz = Math.max(0.2, round2(m.bounds.max[2] - m.bounds.min[2]));
    parts.push({
      partIndex: m.partIndex,
      name: m.name,
      kind: 'mesh',
      colorHex: m.colorHex,
      triangleCount: m.triangleCount,
      boundsMm: {
        min: m.bounds.min,
        max: m.bounds.max,
        size: [sx, sy, sz],
        center: [
          round2((m.bounds.min[0] + m.bounds.max[0]) / 2),
          round2((m.bounds.min[1] + m.bounds.max[1]) / 2),
          round2((m.bounds.min[2] + m.bounds.max[2]) / 2),
        ],
      },
    });
  }

  const domain: ComponentDomain = opts.domain || 'electrical';
  const code = sanitizeCode(opts.code || opts.filename || 'CAD_3D_COMPONENT');
  const title = opts.title || code;
  const dims: DimensionsMm = { width: widthMm, height: heightMm, depth: depthMm };
  const categoryPath = parseCategoryPath(
    opts.category,
    domain === 'hydraulic'
      ? 'Трубопроводная арматура'
      : domain === 'furniture'
      ? 'Мебель'
      : domain === 'architecture'
      ? 'Архитектура'
      : 'Импортированные из CAD'
  );
  const category = categoryPath.join('/');
  const profile = CATEGORY_PROFILES[domain] ?? CATEGORY_PROFILES.generic;
  const supportsDin = domain === 'electrical' && !isNonDinElectricalSubcategory(categoryPath);
  const defaultInward = opts.defaultInwardOffsetMm ?? (domain === 'hydraulic' ? 13.5 : 10);

  const extracted = extractParametricSpecFromMeshes(meshes, dims, domain, defaultInward);
  const anchorCandidates = profile.supportsConnectors ? extracted.anchorCandidates : [];

  const meta: ComponentMeta = {
    title,
    domain,
    dinRail: supportsDin,
    manufacturer: opts.manufacturer || `Imported ${fmt.toUpperCase()}`,
    article: code,
    modules: supportsDin ? Math.max(1, Math.round(widthMm / 18)) : undefined,
    dimensionsMm: dims,
    mounting: supportsDin ? 'DIN-рейка 35 мм (импорт из 3D)' : profile.defaultMounting,
    description: `Сконвертировано из ${fmt.toUpperCase()} (${sourceUnitNote}). Габарит ${widthMm}×${heightMm}×${depthMm} мм, тел: ${parts.length}, параметрических узлов: ${extracted.nodes.length}.`,
  };

  const geometry3dJson: Geometry3DSpec = {
    version: 1,
    units: 'mm',
    coordinateSystem: 'din_center_x_back_y_center_z',
    componentCode: code,
    dimensionsMm: dims,
    materials,
    nodes: extracted.nodes,
    parametricSchema: extracted.parametricSchema,
  };

  const meshBuild = buildMesh3dJs(code, meshes);
  if (meshBuild.decimatedToTris < meshBuild.decimatedFromTris) {
    warnings.push(
      `Сетка 3d.js оптимизирована для веб-просмотрщика: ${meshBuild.decimatedFromTris} → ${meshBuild.decimatedToTris} треугольников (габариты и bounds деталей сохранены точно).`
    );
  }
  const code3dJs = meshBuild.code3dJs;
  const svg2d = projectMeshesToSvg2d(code, dims, meshes);
  const svgUgo = createDraftUgoSvg(code, title, domain, []);

  return {
    ok: true,
    componentCode: code,
    category,
    domain,
    diagnostics: {
      detectedFormat: fmt,
      detectedSourceUnit: sourceUnitNote,
      appliedUnitScaleToMm: unitScale,
      appliedAxisPreset: preset,
      axisTransformFormula: getAxisFormulaLabel(preset),
      rawBoundsSourceUnits,
      normalizedDimensionsMm: dims,
      normalizedBoundsRuBimMm: {
        min: [round2(-widthMm / 2), 0, round2(-heightMm / 2)],
        max: [round2(widthMm / 2), depthMm, round2(heightMm / 2)],
      },
      partsCount: parts.length,
      trianglesTotal,
      entitiesTotal: parts.length,
      parts,
      anchorCandidates,
      parametricExtraction: extracted.summary,
      warnings,
      checks: {
        has2d: true,
        hasUgo: Boolean(svgUgo),
        has3dJson: true,
        has3dJs: true,
        coordinateSystemValid: true,
        scaleLooksReasonableMm: widthMm >= 3 && widthMm <= 2500 && heightMm >= 3 && heightMm <= 2500,
        viewBoxMatchesMeta: true,
      },
    },
    rubimComponent: {
      id: `${category}/${code}`,
      code,
      categoryPath,
      meta,
      geometry3dJson,
      code3dJs,
      svg2d,
      svgUgo,
      connectors: [],
    },
  };
}

export function rebuildCadResultFromMeshBundle(
  bundle: CachedCadMeshBundle,
  params: {
    excludedPartIndices?: number[];
    recenterOnVisible?: boolean;
    optionsOverride?: Partial<CadConvertOptions>;
  }
): { result: CadConversionResult; recenterShiftMm: [number, number, number] } {
  const excludedSet = new Set(params.excludedPartIndices ?? []);
  const kept = bundle.meshes.filter((m) => !excludedSet.has(m.partIndex));
  if (kept.length === 0) {
    throw new Error('Все детали сборки скрыты. Оставьте видимой хотя бы одну деталь перед сохранением.');
  }

  let shiftX = 0;
  let shiftY = 0;
  let shiftZ = 0;
  const shouldRecenter = params.recenterOnVisible !== false;

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (const m of kept) {
    for (let i = 0; i + 2 < m.positionsMm.length; i += 3) {
      const vx = m.positionsMm[i];
      const vy = m.positionsMm[i + 1];
      const vz = m.positionsMm[i + 2];
      if (vx < minX) minX = vx;
      if (vx > maxX) maxX = vx;
      if (vy < minY) minY = vy;
      if (vy > maxY) maxY = vy;
      if (vz < minZ) minZ = vz;
      if (vz > maxZ) maxZ = vz;
    }
  }

  if (shouldRecenter && Number.isFinite(minX)) {
    shiftX = -((minX + maxX) / 2);
    shiftY = -minY;
    shiftZ = -((minZ + maxZ) / 2);
  }

  const shiftedMeshes: CachedCadMeshPart[] = kept.map((m, newIdx) => {
    const pos = m.positionsMm.slice();
    let pMinX = Infinity;
    let pMinY = Infinity;
    let pMinZ = Infinity;
    let pMaxX = -Infinity;
    let pMaxY = -Infinity;
    let pMaxZ = -Infinity;

    for (let i = 0; i + 2 < pos.length; i += 3) {
      const nx = pos[i] + shiftX;
      const ny = pos[i + 1] + shiftY;
      const nz = pos[i + 2] + shiftZ;
      pos[i] = nx;
      pos[i + 1] = ny;
      pos[i + 2] = nz;
      if (nx < pMinX) pMinX = nx;
      if (nx > pMaxX) pMaxX = nx;
      if (ny < pMinY) pMinY = ny;
      if (ny > pMaxY) pMaxY = ny;
      if (nz < pMinZ) pMinZ = nz;
      if (nz > pMaxZ) pMaxZ = nz;
    }

    return {
      ...m,
      partIndex: newIdx,
      materialKey: `part_mat_${newIdx}`,
      positionsMm: pos,
      bounds: {
        min: [round2(pMinX), round2(pMinY), round2(pMinZ)],
        max: [round2(pMaxX), round2(pMaxY), round2(pMaxZ)],
      },
    };
  });

  const mergedOptions: CadConvertOptions = {
    ...bundle.options,
    ...params.optionsOverride,
  };

  const result = build3dResultFromMeshes({
    meshes: shiftedMeshes,
    fmt: bundle.fmt,
    sourceUnitNote: bundle.sourceUnitNote,
    unitScale: bundle.unitScale,
    preset: bundle.preset,
    rawBoundsSourceUnits: bundle.rawBoundsSourceUnits,
    baseWarnings: bundle.baseWarnings,
    options: mergedOptions,
    excludedCount: bundle.meshes.length - kept.length,
  });

  return {
    result,
    recenterShiftMm: [round2(shiftX), round2(shiftY), round2(shiftZ)],
  };
}

export interface CompactClientMeshInput {
  name: string;
  colorHex: string;
  positionsMm: number[];
  indices: number[];
  originalTriangleCount?: number;
}

export function build3dResultFromClientMeshes(params: {
  meshes: CompactClientMeshInput[];
  fmt: Exclude<CadInputFormat, 'auto'>;
  sourceUnitNote: string;
  unitScale: number;
  preset: Exclude<CadAxisPreset, 'auto'>;
  rawBoundsSourceUnits: {
    min: [number, number, number];
    max: [number, number, number];
    size: [number, number, number];
  };
  baseWarnings: string[];
  options: CadConvertOptions;
  excludedCount?: number;
}): CadConversionResult {
  const cachedMeshes: CachedCadMeshPart[] = params.meshes.map((m, idx) => {
    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i + 2 < m.positionsMm.length; i += 3) {
      const vx = m.positionsMm[i];
      const vy = m.positionsMm[i + 1];
      const vz = m.positionsMm[i + 2];
      if (vx < minX) minX = vx;
      if (vx > maxX) maxX = vx;
      if (vy < minY) minY = vy;
      if (vy > maxY) maxY = vy;
      if (vz < minZ) minZ = vz;
      if (vz > maxZ) maxZ = vz;
    }
    if (!Number.isFinite(minX)) {
      minX = minY = minZ = 0;
      maxX = maxY = maxZ = 0;
    }
    const triCount =
      typeof m.originalTriangleCount === 'number' && m.originalTriangleCount > 0
        ? m.originalTriangleCount
        : Math.floor((m.indices.length > 0 ? m.indices.length : m.positionsMm.length / 3) / 3);
    return {
      partIndex: idx,
      name: m.name,
      colorHex: m.colorHex || '#94a3b8',
      materialKey: `part_mat_${idx}`,
      triangleCount: triCount,
      positionsMm: m.positionsMm,
      indices: m.indices,
      bounds: {
        min: [round2(minX), round2(minY), round2(minZ)],
        max: [round2(maxX), round2(maxY), round2(maxZ)],
      },
    };
  });

  return build3dResultFromMeshes({
    meshes: cachedMeshes,
    fmt: params.fmt,
    sourceUnitNote: params.sourceUnitNote,
    unitScale: params.unitScale,
    preset: params.preset,
    rawBoundsSourceUnits: params.rawBoundsSourceUnits,
    baseWarnings: params.baseWarnings,
    options: params.options,
    excludedCount: params.excludedCount,
  });
}

export async function convertCadBufferToRuBim(
  input: {
    buffer?: Buffer;
    contentText?: string;
    options?: CadConvertOptions;
  }
): Promise<CadConversionResult> {
  const { result } = await convertCadBufferWithMeshBundle(input);
  return result;
}

export async function convertCadBufferWithMeshBundle(
  input: {
    buffer?: Buffer;
    contentText?: string;
    options?: CadConvertOptions;
  }
): Promise<{ result: CadConversionResult; meshBundle: CachedCadMeshBundle | null }> {
  const opts = input.options || {};
  const buf = input.buffer ?? Buffer.from(input.contentText || '', 'utf8');
  if (buf.length === 0) {
    throw new Error('Передан пустой файл или пустое содержимое.');
  }

  const fmt =
    opts.format && opts.format !== 'auto'
      ? opts.format
      : detectCadFormat(opts.filename, input.contentText, buf);

  // 1. 2D формат DXF
  if (fmt === 'dxf') {
    return { result: convertDxfToRuBim(buf.toString('utf8'), opts), meshBundle: null };
  }

  // 2. 2D формат SVG
  if (fmt === 'svg') {
    const code = sanitizeCode(opts.code || opts.filename || 'SVG_COMPONENT');
    const domain: ComponentDomain = opts.domain || 'electrical';
    const norm = sanitizeAndNormalizeSvg(buf.toString('utf8'), code);
    const depthMm = round2(opts.defaultDepthMm && opts.defaultDepthMm > 0 ? opts.defaultDepthMm : 67.5);
    const dims: DimensionsMm = { width: norm.width, height: norm.height, depth: depthMm };
    const title = opts.title || code;
    const categoryPath = parseCategoryPath(
      opts.category,
      domain === 'hydraulic'
        ? 'Трубопроводная арматура'
        : domain === 'furniture'
        ? 'Мебель'
        : domain === 'architecture'
        ? 'Архитектура'
        : 'Импортированные из CAD'
    );
    const category = categoryPath.join('/');
    const profile = CATEGORY_PROFILES[domain] ?? CATEGORY_PROFILES.generic;
    const supportsDin = domain === 'electrical' && !isNonDinElectricalSubcategory(categoryPath);

    const meta: ComponentMeta = {
      title,
      domain,
      dinRail: supportsDin,
      manufacturer: opts.manufacturer || 'Imported SVG',
      article: code,
      modules: supportsDin ? Math.max(1, Math.round(dims.width / 18)) : undefined,
      dimensionsMm: dims,
      mounting: supportsDin ? 'DIN-рейка 35 мм' : profile.defaultMounting,
      description: `Нормализовано из SVG (${norm.unitNote}). Габарит ${dims.width}×${dims.height}×${dims.depth} мм.`,
    };

    const parts: CadDiagnosticPart[] = norm.groupNames.map((g, gIdx) => ({
      partIndex: gIdx,
      name: g,
      kind: 'svg_group',
      colorHex: '#64748b',
      boundsMm: {
        min: [-dims.width / 2, 0, -dims.height / 2],
        max: [dims.width / 2, dims.depth, dims.height / 2],
        size: [dims.width, dims.depth, dims.height],
        center: [0, dims.depth / 2, 0],
      },
    }));

    const svgUgo = createDraftUgoSvg(code, title, domain, []);

    return {
      meshBundle: null,
      result: {
        ok: true,
        componentCode: code,
        category,
        domain,
        diagnostics: {
          detectedFormat: 'svg',
          detectedSourceUnit: norm.unitNote,
          appliedUnitScaleToMm: 1,
          appliedAxisPreset: 'identity',
          axisTransformFormula: 'viewBox SVG (0..W, 0..H) -> RuBIM (X - W/2, Z - H/2)',
          rawBoundsSourceUnits: {
            min: [0, 0, 0],
            max: [norm.width, norm.height, 0],
            size: [norm.width, norm.height, 0],
          },
          normalizedDimensionsMm: dims,
          normalizedBoundsRuBimMm: {
            min: [round2(-dims.width / 2), 0, round2(-dims.height / 2)],
            max: [round2(dims.width / 2), dims.depth, round2(dims.height / 2)],
          },
          partsCount: parts.length,
          trianglesTotal: 0,
          entitiesTotal: parts.length,
          parts,
          anchorCandidates: [],
          warnings: norm.warnings,
          checks: {
            has2d: true,
            hasUgo: Boolean(svgUgo),
            has3dJson: true,
            has3dJs: false,
            coordinateSystemValid: true,
            scaleLooksReasonableMm: dims.width >= 3 && dims.width <= 2500,
            viewBoxMatchesMeta: true,
          },
        },
        rubimComponent: {
          id: `${category}/${code}`,
          code,
          categoryPath,
          meta,
          geometry3dJson: createDefault3DJsonFromDimensions(code, dims, title, meta.manufacturer),
          code3dJs: null,
          svg2d: norm.svg2d,
          svgUgo,
          connectors: [],
        },
      },
    };
  }

  // 3. 3D форматы (STEP, IGES, BREP, OBJ, STL, GLB, glTF)
  let rawMeshes: InternalMesh[] = [];
  let sourceUnitNote = 'millimeters (assumed)';
  let occtAdaptiveNote: string | null = null;

  if (fmt === 'step' || fmt === 'iges' || fmt === 'brep') {
    const occtParsed = await parseOcctMeshes(buf, fmt);
    rawMeshes = occtParsed.meshes;
    sourceUnitNote = `millimeters (OpenCASCADE linearDeflection=${occtParsed.linearDeflection})`;
    if (occtParsed.linearDeflection > 0.0025) {
      occtAdaptiveNote = `Для крупного ${fmt.toUpperCase()}-файла (${round1(buf.length / (1024 * 1024))} МБ) применена адаптивная триангуляция (linearDeflection=${occtParsed.linearDeflection}, angularDeflection=${occtParsed.angularDeflection}).`;
    }
  } else if (fmt === 'obj') {
    rawMeshes = parseObjMeshes(buf.toString('utf8'));
    sourceUnitNote = 'OBJ unitless (assumed mm unless unitScale specified)';
  } else if (fmt === 'stl') {
    rawMeshes = parseStlMeshes(buf);
    sourceUnitNote = 'STL unitless (assumed mm unless unitScale specified)';
  } else if (fmt === 'glb' || fmt === 'gltf') {
    rawMeshes = parseGltfOrGlbMeshes(buf, fmt === 'glb');
    sourceUnitNote = 'glTF standard (meters → автопроверка или unitScale=1000)';
  }

  if (rawMeshes.length === 0) {
    throw new Error('В 3D-модели не найдено ни одного полигонального тела.');
  }

  const domain: ComponentDomain = opts.domain || 'electrical';
  const preset: Exclude<CadAxisPreset, 'auto'> =
    opts.axisPreset && opts.axisPreset !== 'auto'
      ? opts.axisPreset
      : domain === 'hydraulic'
      ? 'cad_z_up_to_rubim_pipe_plan'
      : fmt === 'glb' || fmt === 'gltf'
      ? 'cad_y_up_to_rubim_vertical'
      : 'cad_z_up_to_rubim_vertical';

  // Вычисляем сырой bbox в исходных единицах до масштаба и центровки
  let rawMinX = Infinity;
  let rawMinY = Infinity;
  let rawMinZ = Infinity;
  let rawMaxX = -Infinity;
  let rawMaxY = -Infinity;
  let rawMaxZ = -Infinity;

  let rotMinX = Infinity;
  let rotMinY = Infinity;
  let rotMinZ = Infinity;
  let rotMaxX = -Infinity;
  let rotMaxY = -Infinity;
  let rotMaxZ = -Infinity;

  for (const m of rawMeshes) {
    for (let i = 0; i + 2 < m.positions.length; i += 3) {
      const x = m.positions[i];
      const y = m.positions[i + 1];
      const z = m.positions[i + 2];
      if (x < rawMinX) rawMinX = x;
      if (x > rawMaxX) rawMaxX = x;
      if (y < rawMinY) rawMinY = y;
      if (y > rawMaxY) rawMaxY = y;
      if (z < rawMinZ) rawMinZ = z;
      if (z > rawMaxZ) rawMaxZ = z;

      const [rx, ry, rz] = mapAxisPoint(x, y, z, preset);
      if (rx < rotMinX) rotMinX = rx;
      if (rx > rotMaxX) rotMaxX = rx;
      if (ry < rotMinY) rotMinY = ry;
      if (ry > rotMaxY) rotMaxY = ry;
      if (rz < rotMinZ) rotMinZ = rz;
      if (rz > rotMaxZ) rotMaxZ = rz;
    }
  }

  const rawMaxExtent = Math.max(rawMaxX - rawMinX, rawMaxY - rawMinY, rawMaxZ - rawMinZ);
  let unitScale = opts.unitScale && opts.unitScale > 0 ? opts.unitScale : 1;
  const rawBoundsSourceUnits: CachedCadMeshBundle['rawBoundsSourceUnits'] = {
    min: [round2(rawMinX), round2(rawMinY), round2(rawMinZ)],
    max: [round2(rawMaxX), round2(rawMaxY), round2(rawMaxZ)],
    size: [round2(rawMaxX - rawMinX), round2(rawMaxY - rawMinY), round2(rawMaxZ - rawMinZ)],
  };

  const baseWarnings: string[] = [];
  if (occtAdaptiveNote) {
    baseWarnings.push(occtAdaptiveNote);
  }
  if (!opts.unitScale && (fmt === 'glb' || fmt === 'gltf') && rawMaxExtent > 0 && rawMaxExtent < 2.5) {
    unitScale = 1000;
    sourceUnitNote = 'glTF meters auto-detected (extent < 2.5 → ×1000 мм)';
  } else if (!opts.unitScale && rawMaxExtent > 0 && rawMaxExtent < 2.0) {
    baseWarnings.push(
      `Максимальный габарит модели в исходных единицах равен ${round2(rawMaxExtent)} (< 2). Возможно, файл сохранён в метрах — при необходимости передайте unitScale=1000.`
    );
  }

  const centerX = ((rotMinX + rotMaxX) / 2) * unitScale;
  const backY = rotMinY * unitScale;
  const centerZ = ((rotMinZ + rotMaxZ) / 2) * unitScale;

  const transformedMeshes: CachedCadMeshPart[] = [];

  for (const [idx, m] of rawMeshes.entries()) {
    const posMm: number[] = new Array(m.positions.length);
    let pMinX = Infinity;
    let pMinY = Infinity;
    let pMinZ = Infinity;
    let pMaxX = -Infinity;
    let pMaxY = -Infinity;
    let pMaxZ = -Infinity;

    for (let i = 0; i + 2 < m.positions.length; i += 3) {
      const [rx, ry, rz] = mapAxisPoint(m.positions[i], m.positions[i + 1], m.positions[i + 2], preset);
      const nx = rx * unitScale - centerX;
      const ny = ry * unitScale - backY;
      const nz = rz * unitScale - centerZ;
      posMm[i] = nx;
      posMm[i + 1] = ny;
      posMm[i + 2] = nz;
      if (nx < pMinX) pMinX = nx;
      if (nx > pMaxX) pMaxX = nx;
      if (ny < pMinY) pMinY = ny;
      if (ny > pMaxY) pMaxY = ny;
      if (nz < pMinZ) pMinZ = nz;
      if (nz > pMaxZ) pMaxZ = nz;
    }

    const triCount = Math.floor((m.indices.length > 0 ? m.indices.length : posMm.length / 3) / 3);
    const matKey = `part_mat_${idx}`;

    transformedMeshes.push({
      partIndex: idx,
      name: m.name,
      colorHex: m.colorHex,
      materialKey: matKey,
      triangleCount: triCount,
      positionsMm: posMm,
      indices: m.indices.length > 0 ? m.indices : Array.from({ length: posMm.length / 3 }, (_, k) => k),
      bounds: {
        min: [round2(pMinX), round2(pMinY), round2(pMinZ)],
        max: [round2(pMaxX), round2(pMaxY), round2(pMaxZ)],
      },
    });
  }

  const meshBundle: CachedCadMeshBundle = {
    fmt,
    sourceUnitNote,
    unitScale,
    preset,
    rawBoundsSourceUnits,
    baseWarnings,
    options: opts,
    meshes: transformedMeshes,
  };

  const result = build3dResultFromMeshes({
    meshes: transformedMeshes,
    fmt,
    sourceUnitNote,
    unitScale,
    preset,
    rawBoundsSourceUnits,
    baseWarnings,
    options: opts,
  });

  return { result, meshBundle };
}
