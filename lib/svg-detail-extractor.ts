import { REVIT_MIN_CURVE_MM, simplifyPointsForRevit } from './revit-geometry-sanitizer';

export interface RevitDetail2DCurvesSpec {
  version: 1;
  units: 'mm';
  minCurveToleranceMm: number;
  viewBox: { width: number; height: number };
  polylines: Array<{
    points: [number, number][];
    closed: boolean;
    stroke?: string;
    fill?: string;
  }>;
  circles: Array<{
    cx: number;
    cy: number;
    r: number;
    stroke?: string;
    fill?: string;
  }>;
  texts: Array<{
    text: string;
    x: number;
    y: number;
  }>;
}

type Vec2 = [number, number];

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function getSvgAttr(attrs: string, name: string): string | undefined {
  const m = attrs.match(new RegExp(`\\b${name}=["']([^"']*)["']`, 'i'));
  return m?.[1];
}

function parseSvgPathToPolylines(dAttr: string): Array<{ points: Vec2[]; closed: boolean }> {
  const tokens = dAttr.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g) || [];
  const results: Array<{ points: Vec2[]; closed: boolean }> = [];
  let cur: Vec2[] = [];
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let cmd = '';
  let i = 0;

  const flush = (closed: boolean) => {
    if (cur.length >= 2) {
      results.push({ points: cur, closed });
    }
    cur = [];
  };

  const num = () => {
    const v = parseFloat(tokens[i] || '0');
    i++;
    return Number.isFinite(v) ? v : 0;
  };

  while (i < tokens.length) {
    const tok = tokens[i];
    if (/^[a-zA-Z]$/.test(tok)) {
      cmd = tok;
      i++;
      if (cmd === 'Z' || cmd === 'z') {
        flush(true);
        cx = sx;
        cy = sy;
      }
      continue;
    }

    if (cmd === 'M' || cmd === 'm') {
      flush(false);
      const nx = cmd === 'm' ? cx + num() : num();
      const ny = cmd === 'm' ? cy + num() : num();
      cx = nx;
      cy = ny;
      sx = nx;
      sy = ny;
      cur.push([cx, cy]);
      cmd = cmd === 'm' ? 'l' : 'L';
    } else if (cmd === 'L' || cmd === 'l') {
      cx = cmd === 'l' ? cx + num() : num();
      cy = cmd === 'l' ? cy + num() : num();
      cur.push([cx, cy]);
    } else if (cmd === 'H' || cmd === 'h') {
      cx = cmd === 'h' ? cx + num() : num();
      cur.push([cx, cy]);
    } else if (cmd === 'V' || cmd === 'v') {
      cy = cmd === 'v' ? cy + num() : num();
      cur.push([cx, cy]);
    } else if (cmd === 'C' || cmd === 'c') {
      const isRel = cmd === 'c';
      const x1 = (isRel ? cx : 0) + num();
      const y1 = (isRel ? cy : 0) + num();
      const x2 = (isRel ? cx : 0) + num();
      const y2 = (isRel ? cy : 0) + num();
      const x = (isRel ? cx : 0) + num();
      const y = (isRel ? cy : 0) + num();
      const p0: Vec2 = [cx, cy];
      for (let s = 1; s <= 6; s++) {
        const t = s / 6;
        const mt = 1 - t;
        const px = mt ** 3 * p0[0] + 3 * mt ** 2 * t * x1 + 3 * mt * t ** 2 * x2 + t ** 3 * x;
        const py = mt ** 3 * p0[1] + 3 * mt ** 2 * t * y1 + 3 * mt * t ** 2 * y2 + t ** 3 * y;
        cur.push([px, py]);
      }
      cx = x;
      cy = y;
    } else if (cmd === 'Q' || cmd === 'q') {
      const isRel = cmd === 'q';
      const x1 = (isRel ? cx : 0) + num();
      const y1 = (isRel ? cy : 0) + num();
      const x = (isRel ? cx : 0) + num();
      const y = (isRel ? cy : 0) + num();
      const p0: Vec2 = [cx, cy];
      for (let s = 1; s <= 4; s++) {
        const t = s / 4;
        const mt = 1 - t;
        cur.push([
          mt ** 2 * p0[0] + 2 * mt * t * x1 + t ** 2 * x,
          mt ** 2 * p0[1] + 2 * mt * t * y1 + t ** 2 * y,
        ]);
      }
      cx = x;
      cy = y;
    } else if (cmd === 'A' || cmd === 'a') {
      num();
      num();
      num();
      num();
      num();
      const isRel = cmd === 'a';
      cx = (isRel ? cx : 0) + num();
      cy = (isRel ? cy : 0) + num();
      cur.push([cx, cy]);
    } else {
      i++;
    }
  }
  flush(false);
  return results;
}

export function extractRevitDetail2DFromSvg(
  svgRaw: string | null,
  fallbackW = 54,
  fallbackH = 85,
  minLenMm = REVIT_MIN_CURVE_MM
): RevitDetail2DCurvesSpec | null {
  if (!svgRaw || !svgRaw.trim()) return null;

  // Удаляем слой коннекторов, так как в Revit/Archicad их создают через системные объекты из connectors.json
  const cleaned = svgRaw
    .replace(/<g[^>]*id=["']rubim-connectors-layer["'][\s\S]*?<\/g>/gi, '')
    .replace(/<g[^>]*id=["']layer_connectors["'][\s\S]*?<\/g>/gi, '')
    .replace(/<defs[\s\S]*?<\/defs>/gi, '')
    .replace(/<metadata[\s\S]*?<\/metadata>/gi, '');

  const vbMatch = cleaned.match(
    /viewBox=["']\s*([-\d.]+)[,\s]+([-\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)\s*["']/i
  );
  const vw = vbMatch ? parseFloat(vbMatch[3]) : fallbackW;
  const vh = vbMatch ? parseFloat(vbMatch[4]) : fallbackH;

  const polylines: RevitDetail2DCurvesSpec['polylines'] = [];
  const circles: RevitDetail2DCurvesSpec['circles'] = [];
  const texts: RevitDetail2DCurvesSpec['texts'] = [];

  const pushPoly = (pts: Vec2[], closed: boolean, stroke?: string, fill?: string) => {
    const simplified = simplifyPointsForRevit(pts, closed, minLenMm);
    if (simplified.points.length >= (closed ? 3 : 2)) {
      polylines.push({
        points: simplified.points,
        closed,
        ...(stroke ? { stroke } : {}),
        ...(fill ? { fill } : {}),
      });
    }
  };

  for (const m of cleaned.matchAll(/<rect\b([^>]*)\/?>/gi)) {
    const attrs = m[1];
    const x = parseFloat(getSvgAttr(attrs, 'x') || '0');
    const y = parseFloat(getSvgAttr(attrs, 'y') || '0');
    const w = parseFloat(getSvgAttr(attrs, 'width') || '0');
    const h = parseFloat(getSvgAttr(attrs, 'height') || '0');
    if (w >= minLenMm && h >= minLenMm) {
      pushPoly(
        [
          [x, y],
          [x + w, y],
          [x + w, y + h],
          [x, y + h],
        ],
        true,
        getSvgAttr(attrs, 'stroke'),
        getSvgAttr(attrs, 'fill')
      );
    }
  }

  for (const m of cleaned.matchAll(/<line\b([^>]*)\/?>/gi)) {
    const attrs = m[1];
    const x1 = parseFloat(getSvgAttr(attrs, 'x1') || '0');
    const y1 = parseFloat(getSvgAttr(attrs, 'y1') || '0');
    const x2 = parseFloat(getSvgAttr(attrs, 'x2') || '0');
    const y2 = parseFloat(getSvgAttr(attrs, 'y2') || '0');
    pushPoly(
      [
        [x1, y1],
        [x2, y2],
      ],
      false,
      getSvgAttr(attrs, 'stroke')
    );
  }

  for (const m of cleaned.matchAll(/<(polygon|polyline)\b([^>]*)\/?>/gi)) {
    const isPoly = m[1].toLowerCase() === 'polygon';
    const attrs = m[2];
    const ptsRaw = getSvgAttr(attrs, 'points') || '';
    const nums = ptsRaw.trim().split(/[\s,]+/).map(Number).filter(Number.isFinite);
    const pts: Vec2[] = [];
    for (let i = 0; i + 1 < nums.length; i += 2) {
      pts.push([nums[i], nums[i + 1]]);
    }
    pushPoly(pts, isPoly, getSvgAttr(attrs, 'stroke'), getSvgAttr(attrs, 'fill'));
  }

  for (const m of cleaned.matchAll(/<path\b([^>]*)\/?>/gi)) {
    const attrs = m[1];
    const d = getSvgAttr(attrs, 'd');
    if (!d) continue;
    const stroke = getSvgAttr(attrs, 'stroke');
    const fill = getSvgAttr(attrs, 'fill');
    for (const sub of parseSvgPathToPolylines(d)) {
      pushPoly(sub.points, sub.closed, stroke, fill);
    }
  }

  for (const m of cleaned.matchAll(/<circle\b([^>]*)\/?>/gi)) {
    const attrs = m[1];
    const cx = parseFloat(getSvgAttr(attrs, 'cx') || '0');
    const cy = parseFloat(getSvgAttr(attrs, 'cy') || '0');
    const r = parseFloat(getSvgAttr(attrs, 'r') || '0');
    if (r >= 0.45) {
      circles.push({
        cx: round2(cx),
        cy: round2(cy),
        r: round2(r),
        ...(getSvgAttr(attrs, 'stroke') ? { stroke: getSvgAttr(attrs, 'stroke') } : {}),
        ...(getSvgAttr(attrs, 'fill') ? { fill: getSvgAttr(attrs, 'fill') } : {}),
      });
    }
  }

  for (const m of cleaned.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/gi)) {
    const attrs = m[1];
    const txt = m[2].replace(/<[^>]+>/g, '').trim();
    if (!txt) continue;
    const x = parseFloat(getSvgAttr(attrs, 'x') || '0');
    const y = parseFloat(getSvgAttr(attrs, 'y') || '0');
    texts.push({ text: txt, x: round2(x), y: round2(y) });
  }

  return {
    version: 1,
    units: 'mm',
    minCurveToleranceMm: minLenMm,
    viewBox: { width: round2(vw), height: round2(vh) },
    polylines,
    circles,
    texts,
  };
}
