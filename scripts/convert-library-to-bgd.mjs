import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const LIBRARY_DIR = path.join(ROOT, 'library');
const OUT_DIR = path.join(ROOT, 'catalog', 'legacy');
const OUT_INDEX = path.join(ROOT, 'catalog', 'legacy-index.json');

fs.mkdirSync(OUT_DIR, { recursive: true });

const SAFE_SVG_PATH_RE = /^[MmLlHhVvCcSsQqTtAaZz0-9eE.,+\-\s]+$/;

function round(n, digits = 3) {
  if (!Number.isFinite(n)) return 0;
  const f = 10 ** digits;
  const v = Math.round(n * f) / f;
  return Object.is(v, -0) ? 0 : v;
}

function normalizeHexColor(raw, fallback = '#94a3b8') {
  if (typeof raw !== 'string') return fallback;
  const s = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toLowerCase();
  }
  return fallback;
}

function sanitizeId(raw, fallback = 'node') {
  const cleaned = String(raw || fallback)
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^[^a-zA-Z0-9]+/, '')
    .replace(/_+/g, '_')
    .slice(0, 80);
  return cleaned || fallback;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseAttrs(attrString) {
  const attrs = {};
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = re.exec(attrString)) !== null) {
    attrs[m[1]] = m[2] !== undefined ? m[2] : (m[3] ?? '');
  }
  return attrs;
}

function parseNum(raw, fallback = 0) {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const cleaned = String(raw).trim().replace(/(px|mm|pt)$/i, '');
  const v = Number(cleaned);
  return Number.isFinite(v) ? v : fallback;
}

function sanitizeColorAttr(raw, gradMap) {
  if (!raw) return undefined;
  const s = raw.trim();
  if (!s) return undefined;
  if (s === 'none' || s === 'transparent') return 'none';
  if (s === 'currentColor') return '#0f172a';
  const urlMatch = s.match(/^url\(\s*#([^)\s]+)\s*\)$/i);
  if (urlMatch) {
    return gradMap.get(urlMatch[1]) || '#cbd5e1';
  }
  if (/url\(/i.test(s)) return undefined;
  if (s.length > 40) return undefined;
  return s;
}

function parseStyleString(styleStr) {
  const out = {};
  if (!styleStr) return out;
  for (const part of styleStr.split(';')) {
    const idx = part.indexOf(':');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim().toLowerCase();
    const val = part.slice(idx + 1).trim();
    if (key && val) out[key] = val;
  }
  return out;
}

function extractGradientMap(svgText) {
  const map = new Map();
  const gradRe = /<(linearGradient|radialGradient)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
  let m;
  while ((m = gradRe.exec(svgText)) !== null) {
    const attrs = parseAttrs(m[2]);
    if (!attrs.id) continue;
    const body = m[3];
    const stopRe = /<stop\b([^>]*?)\/?>/gi;
    const colors = [];
    let sm;
    while ((sm = stopRe.exec(body)) !== null) {
      const sAttrs = parseAttrs(sm[1]);
      const st = parseStyleString(sAttrs.style);
      const col = sAttrs['stop-color'] || st['stop-color'];
      if (col && /^#[0-9a-fA-F]{3,6}$/.test(col.trim())) {
        colors.push(normalizeHexColor(col, '#cbd5e1'));
      }
    }
    if (colors.length > 0) {
      const mid = colors[Math.floor(colors.length / 2)];
      map.set(attrs.id, mid);
    }
  }
  return map;
}

function parseSvgToBgdVector(svgRaw, options = {}) {
  const maxPrimitives = options.maxPrimitives ?? 1400;
  const fallbackW = options.fallbackW ?? 100;
  const fallbackH = options.fallbackH ?? 100;

  // Strip comments and disallowed executable/foreign containers before tokenizing
  const cleaned = String(svgRaw || '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|foreignObject|filter|clipPath|mask)\b[^>]*>[\s\S]*?<\/\1>/gi, '');

  const rootMatch = cleaned.match(/<svg\b([^>]*)>/i);
  const rootAttrs = rootMatch ? parseAttrs(rootMatch[1]) : {};

  let viewBox = [0, 0, fallbackW, fallbackH];
  if (rootAttrs.viewBox) {
    const nums = rootAttrs.viewBox.trim().split(/[\s,]+/).map(Number);
    if (nums.length === 4 && nums.every(Number.isFinite) && nums[2] > 0 && nums[3] > 0) {
      viewBox = nums.map((n) => round(n, 3));
    }
  }
  const widthMm = round(Math.max(1, parseNum(rootAttrs.width, viewBox[2] || fallbackW)), 2);
  const heightMm = round(Math.max(1, parseNum(rootAttrs.height, viewBox[3] || fallbackH)), 2);

  const gradMap = extractGradientMap(cleaned);

  // Strip <defs>...</defs> after extracting gradients so template shapes aren't rendered directly
  const body = cleaned.replace(/<defs\b[^>]*>[\s\S]*?<\/defs>/gi, '');

  const primitives = [];
  const stack = [{}];

  const mergeStyle = (attrs) => {
    const parent = stack[stack.length - 1] || {};
    const inline = parseStyleString(attrs.style);
    const get = (k) => attrs[k] ?? inline[k];

    const stroke = get('stroke') !== undefined ? sanitizeColorAttr(get('stroke'), gradMap) : parent.stroke;
    const fill = get('fill') !== undefined ? sanitizeColorAttr(get('fill'), gradMap) : parent.fill;
    const swRaw = get('stroke-width');
    const strokeWidth = swRaw !== undefined ? round(clamp(parseNum(swRaw, 0.5), 0, 50), 3) : parent.strokeWidth;
    const dashRaw = get('stroke-dasharray');
    const strokeDasharray =
      dashRaw && dashRaw !== 'none' ? String(dashRaw).slice(0, 64) : parent.strokeDasharray;
    const capRaw = get('stroke-linecap');
    const strokeLinecap =
      capRaw === 'butt' || capRaw === 'round' || capRaw === 'square' ? capRaw : parent.strokeLinecap;
    const joinRaw = get('stroke-linejoin');
    const strokeLinejoin =
      joinRaw === 'miter' || joinRaw === 'round' || joinRaw === 'bevel' ? joinRaw : parent.strokeLinejoin;
    const opRaw = get('opacity');
    const opacity = opRaw !== undefined ? round(clamp(parseNum(opRaw, 1), 0, 1), 3) : parent.opacity;
    const localTransform = attrs.transform ? attrs.transform.trim() : '';
    const mergedTransform = [parent.transform, localTransform].filter(Boolean).join(' ').slice(0, 160);

    const out = {};
    if (stroke !== undefined) out.stroke = stroke;
    if (fill !== undefined) out.fill = fill;
    if (strokeWidth !== undefined) out.strokeWidth = strokeWidth;
    if (strokeDasharray !== undefined) out.strokeDasharray = strokeDasharray;
    if (strokeLinecap !== undefined) out.strokeLinecap = strokeLinecap;
    if (strokeLinejoin !== undefined) out.strokeLinejoin = strokeLinejoin;
    if (opacity !== undefined) out.opacity = opacity;
    if (mergedTransform) out.transform = mergedTransform;
    return out;
  };

  // Tokenize opening/self-closing/closing tags + text content
  const tokenRe = /<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)([^>]*?)(\/?)>/g;
  let match;
  let skipDepth = 0;

  while ((match = tokenRe.exec(body)) !== null) {
    const isClose = match[1] === '/';
    const tag = match[2].toLowerCase();
    const attrStr = match[3] || '';
    const isSelfClose = match[4] === '/';

    if (tag === 'g') {
      if (isClose) {
        if (stack.length > 1) stack.pop();
        if (skipDepth > 0) skipDepth -= 1;
      } else {
        const attrs = parseAttrs(attrStr);
        const hidden = attrs.display === 'none' || attrs.visibility === 'hidden' || skipDepth > 0;
        if (!isSelfClose) {
          stack.push(mergeStyle(attrs));
          if (hidden) skipDepth += 1;
        }
      }
      continue;
    }

    if (isClose || skipDepth > 0 || primitives.length >= maxPrimitives) {
      continue;
    }

    if (tag === 'text') {
      const attrs = parseAttrs(attrStr);
      let textContent = '';
      if (!isSelfClose) {
        const closeIdx = body.indexOf('</text>', tokenRe.lastIndex);
        if (closeIdx !== -1) {
          const inner = body.slice(tokenRe.lastIndex, closeIdx).replace(/<[^>]+>/g, '');
          textContent = decodeXmlEntities(inner).slice(0, 240);
          tokenRe.lastIndex = closeIdx + 7;
        }
      }
      if (!textContent) continue;
      const st = mergeStyle(attrs);
      const inline = parseStyleString(attrs.style);
      const fontSizeRaw = attrs['font-size'] ?? inline['font-size'];
      const fontSize = fontSizeRaw ? round(clamp(parseNum(fontSizeRaw, 3.5), 0.5, 120), 2) : 3.5;
      const taRaw = attrs['text-anchor'] ?? inline['text-anchor'];
      const textAnchor = taRaw === 'middle' || taRaw === 'end' || taRaw === 'start' ? taRaw : undefined;
      const dbRaw = attrs['dominant-baseline'] ?? inline['dominant-baseline'];
      const dominantBaseline =
        dbRaw === 'middle' || dbRaw === 'central' || dbRaw === 'hanging' || dbRaw === 'alphabetic' || dbRaw === 'auto'
          ? dbRaw
          : undefined;
      const fwRaw = attrs['font-weight'] ?? inline['font-weight'];
      const fontWeight = fwRaw ? String(fwRaw).slice(0, 16) : undefined;
      const ffRaw = attrs['font-family'] ?? inline['font-family'];
      const fontFamily = ffRaw ? String(ffRaw).slice(0, 80) : undefined;

      primitives.push({
        kind: 'text',
        x: round(parseNum(attrs.x, 0), 3),
        y: round(parseNum(attrs.y, 0), 3),
        text: textContent,
        fontSize,
        ...(textAnchor ? { textAnchor } : {}),
        ...(dominantBaseline ? { dominantBaseline } : {}),
        ...(fontWeight ? { fontWeight } : {}),
        ...(fontFamily ? { fontFamily } : {}),
        ...st,
      });
      continue;
    }

    const attrs = parseAttrs(attrStr);
    if (attrs.display === 'none' || attrs.visibility === 'hidden') continue;
    const st = mergeStyle(attrs);

    if (tag === 'line') {
      primitives.push({
        kind: 'line',
        x1: round(parseNum(attrs.x1, 0), 3),
        y1: round(parseNum(attrs.y1, 0), 3),
        x2: round(parseNum(attrs.x2, 0), 3),
        y2: round(parseNum(attrs.y2, 0), 3),
        ...st,
      });
    } else if (tag === 'rect') {
      const w = round(parseNum(attrs.width, 0), 3);
      const h = round(parseNum(attrs.height, 0), 3);
      if (w <= 0 || h <= 0) continue;
      const rx = attrs.rx !== undefined ? round(Math.max(0, parseNum(attrs.rx, 0)), 3) : undefined;
      const ry = attrs.ry !== undefined ? round(Math.max(0, parseNum(attrs.ry, 0)), 3) : undefined;
      primitives.push({
        kind: 'rect',
        x: round(parseNum(attrs.x, 0), 3),
        y: round(parseNum(attrs.y, 0), 3),
        width: w,
        height: h,
        ...(rx !== undefined ? { rx } : {}),
        ...(ry !== undefined ? { ry } : {}),
        ...st,
      });
    } else if (tag === 'circle') {
      const r = round(parseNum(attrs.r, 0), 3);
      if (r <= 0) continue;
      primitives.push({
        kind: 'circle',
        cx: round(parseNum(attrs.cx, 0), 3),
        cy: round(parseNum(attrs.cy, 0), 3),
        r,
        ...st,
      });
    } else if (tag === 'ellipse') {
      const rx = round(parseNum(attrs.rx, 0), 3);
      const ry = round(parseNum(attrs.ry, 0), 3);
      if (rx <= 0 || ry <= 0) continue;
      primitives.push({
        kind: 'ellipse',
        cx: round(parseNum(attrs.cx, 0), 3),
        cy: round(parseNum(attrs.cy, 0), 3),
        rx,
        ry,
        ...st,
      });
    } else if (tag === 'polygon' || tag === 'polyline') {
      const nums = String(attrs.points || '')
        .trim()
        .split(/[\s,]+/)
        .map(Number)
        .filter(Number.isFinite);
      const pts = [];
      for (let i = 0; i + 1 < nums.length && pts.length < 256; i += 2) {
        pts.push([round(nums[i], 3), round(nums[i + 1], 3)]);
      }
      if (pts.length >= 2) {
        primitives.push({
          kind: tag,
          points: pts,
          ...st,
        });
      }
    } else if (tag === 'path') {
      const d = String(attrs.d || '').trim();
      if (!d || d.length > 4096 || !SAFE_SVG_PATH_RE.test(d)) continue;
      primitives.push({
        kind: 'path',
        d,
        ...st,
      });
    }
  }

  return { widthMm, heightMm, viewBox, primitives };
}

function signedArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    a += x1 * y2 - x2 * y1;
  }
  return a * 0.5;
}

function cleanPolygon(pts) {
  const out = [];
  for (const p of pts || []) {
    if (!Array.isArray(p) || p.length < 2) continue;
    const x = round(Number(p[0]), 3);
    const y = round(Number(p[1]), 3);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const prev = out[out.length - 1];
    if (!prev || Math.hypot(x - prev[0], y - prev[1]) >= 0.01) {
      out.push([x, y]);
    }
  }
  if (out.length > 2) {
    const first = out[0];
    const last = out[out.length - 1];
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 0.01) out.pop();
  }
  return out;
}

function orient(a, b, c) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}
function onSeg(a, b, p) {
  const eps = 1e-6;
  return (
    Math.min(a[0], b[0]) - eps <= p[0] &&
    p[0] <= Math.max(a[0], b[0]) + eps &&
    Math.min(a[1], b[1]) - eps <= p[1] &&
    p[1] <= Math.max(a[1], b[1]) + eps
  );
}
function segHit(a1, a2, b1, b2) {
  const eps = 1e-6;
  const o1 = orient(a1, a2, b1);
  const o2 = orient(a1, a2, b2);
  const o3 = orient(b1, b2, a1);
  const o4 = orient(b1, b2, a2);
  if (o1 * o2 < -eps && o3 * o4 < -eps) return true;
  if (Math.abs(o1) <= eps && onSeg(a1, a2, b1)) return true;
  if (Math.abs(o2) <= eps && onSeg(a1, a2, b2)) return true;
  if (Math.abs(o3) <= eps && onSeg(b1, b2, a1)) return true;
  if (Math.abs(o4) <= eps && onSeg(b1, b2, a2)) return true;
  return false;
}
function hasSelfIntersection(pts) {
  const n = pts.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i += 1) {
    const a1 = pts[i];
    const a2 = pts[(i + 1) % n];
    for (let j = i + 2; j < n; j += 1) {
      if (i === 0 && j === n - 1) continue;
      if (segHit(a1, a2, pts[j], pts[(j + 1) % n])) return true;
    }
  }
  return false;
}

function eulerXYZDegToAxisAngle(rxDeg, ryDeg, rzDeg) {
  const rx = (rxDeg * Math.PI) / 180;
  const ry = (ryDeg * Math.PI) / 180;
  const rz = (rzDeg * Math.PI) / 180;

  const cx = Math.cos(rx / 2), sx = Math.sin(rx / 2);
  const cy = Math.cos(ry / 2), sy = Math.sin(ry / 2);
  const cz = Math.cos(rz / 2), sz = Math.sin(rz / 2);

  const w = cx * cy * cz - sx * sy * sz;
  const x = sx * cy * cz + cx * sy * sz;
  const y = cx * sy * cz - sx * cy * sz;
  const z = cx * cy * sz + sx * sy * cz;

  const sinHalf = Math.hypot(x, y, z);
  if (sinHalf < 1e-6) return null;
  let angle = (2 * Math.atan2(sinHalf, w) * 180) / Math.PI;
  if (angle > 180) angle -= 360;
  if (Math.abs(angle) < 0.05) return null;

  return {
    axis: [round(x / sinHalf, 5), round(-y / sinHalf, 5), round(-z / sinHalf, 5)],
    angle: round(angle, 3),
  };
}

function rubimToBgdPoint(p, halfH) {
  return [round(p[0], 3), round(-p[1], 3), round(halfH - p[2], 3)];
}

function rubimToBgdVec(v) {
  const len = Math.hypot(v[0], v[1], v[2]);
  if (len < 1e-9) return [0, -1, 0];
  return [round(v[0] / len, 4), round(-v[1] / len, 4), round(-v[2] / len, 4)];
}

function collectComponentDirs(dir, relParts = [], out = []) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const hasMeta = entries.some((e) => e.isFile() && e.name === 'meta.json');
  const has3dJson = entries.some((e) => e.isFile() && e.name === '3d.json');
  if (hasMeta && has3dJson) {
    out.push({
      absDir: dir,
      relParts,
      code: path.basename(dir),
      files: entries.filter((e) => e.isFile()).map((e) => e.name),
    });
    return out;
  }
  for (const e of entries) {
    if (e.isDirectory()) collectComponentDirs(path.join(dir, e.name), [...relParts, e.name], out);
  }
  return out;
}

const CATEGORY_MAP = new Map([
  ['Автоматические выключатели', { id: 'legacy-breakers', name: 'Автоматика и защита', order: 10 }],
  ['УЗО и дифавтоматы', { id: 'legacy-breakers', name: 'Автоматика и защита', order: 10 }],
  ['Реле контроля и защиты', { id: 'legacy-breakers', name: 'Автоматика и защита', order: 10 }],
  ['Коммутационное оборудование', { id: 'legacy-breakers', name: 'Автоматика и защита', order: 10 }],
  ['Источники питания', { id: 'legacy-automation', name: 'Контроллеры и щит', order: 11 }],
  ['Клеммы и шины', { id: 'legacy-automation', name: 'Контроллеры и щит', order: 11 }],
  ['Контроллеры и автоматика', { id: 'legacy-automation', name: 'Контроллеры и щит', order: 11 }],
  ['Счётчики и измерение', { id: 'legacy-automation', name: 'Контроллеры и щит', order: 11 }],
  ['Трубопроводная арматура', { id: 'legacy-hvac-plumbing', name: 'ОВК и арматура (RuBIM)', order: 12 }],
  ['Отопительное оборудование', { id: 'legacy-hvac-plumbing', name: 'ОВК и арматура (RuBIM)', order: 12 }],
  ['Вентиляция', { id: 'legacy-hvac-plumbing', name: 'ОВК и арматура (RuBIM)', order: 12 }],
  ['Электрика', { id: 'legacy-electrics', name: 'Электрика и свет (RuBIM)', order: 13 }],
]);

function detectAnimationKind(meta, code, hasLegacyJs) {
  if (meta.parametricSlotDiffuserSpec || code.includes('VENT_SLOT')) return 'vent_cfd';
  if (code === 'RUBIM_POPUP_FLOOR_BOX') return 'popup_lid';
  if (code === 'STOUT_SVB_0008' || code === 'STOUT_SVM_0003') return 'valve_handle';
  if (Array.isArray(meta.interactiveFeatures) && meta.interactiveFeatures.includes('switchToggle')) return 'switch_toggle';
  if (hasLegacyJs) return 'interactive_3djs';
  return null;
}

function convertComponent(entry) {
  const meta = JSON.parse(fs.readFileSync(path.join(entry.absDir, 'meta.json'), 'utf8'));
  const spec = JSON.parse(fs.readFileSync(path.join(entry.absDir, '3d.json'), 'utf8'));
  const connPath = path.join(entry.absDir, 'connectors.json');
  const rawConnectors = fs.existsSync(connPath) ? JSON.parse(fs.readFileSync(connPath, 'utf8')) : [];
  const connList = Array.isArray(rawConnectors) ? rawConnectors : (rawConnectors.connectors || []);

  const has2dSvg = entry.files.includes('2d.svg');
  const hasUgoSvg = entry.files.includes('ugo.svg');
  const hasLegacyJs = entry.files.includes('3d.js');
  const animationKind = detectAnimationKind(meta, entry.code, hasLegacyJs);

  const dims = spec.dimensionsMm || meta.dimensionsMm || { width: 100, height: 100, depth: 50 };
  const W = Math.max(1, round(Number(dims.width) || 100, 2));
  const H = Math.max(1, round(Number(dims.height) || 100, 2));
  const D = Math.max(1, round(Number(dims.depth) || 50, 2));
  const halfH = H / 2;

  const materials = {
    default_rubim: { label: 'По умолчанию', baseColor: '#cbd5e1', roughness: 0.42, metallic: 0.1 },
  };
  const matIdMap = new Map();
  for (const [rawKey, def] of Object.entries(spec.materials || {})) {
    const safeKey = sanitizeId(rawKey, 'mat');
    let finalKey = safeKey;
    let i = 2;
    while (materials[finalKey] && !matIdMap.has(rawKey)) {
      finalKey = `${safeKey}_${i++}`;
    }
    matIdMap.set(rawKey, finalKey);
    materials[finalKey] = {
      label: rawKey.slice(0, 80),
      baseColor: normalizeHexColor(def.color),
      roughness: round(clamp(Number(def.roughness ?? 0.4), 0, 1), 3),
      metallic: round(clamp(Number(def.metalness ?? 0.1), 0, 1), 3),
    };
  }

  const profiles = {};
  const nodes = [];
  const outputs = [];
  const outputInfo = []; // track original name + bgdPos for kinematics binding
  const usedIds = new Set();
  const allocId = (prefix) => {
    const base = sanitizeId(prefix, 'n');
    let id = base;
    let k = 2;
    while (usedIds.has(id)) id = `${base}_${k++}`;
    usedIds.add(id);
    return id;
  };

  const resolveMat = (key) => (key && matIdMap.get(key)) || 'default_rubim';

  // Separate faceLabel nodes for declarative BGD 0.3.0 decals
  const faceLabelNodes = (spec.nodes || []).filter((n) => n.type === 'faceLabel');
  const rawNodes = (spec.nodes || []).filter((n) => n.type !== 'faceLabel');
  let skippedCount = 0;

  for (let i = 0; i < rawNodes.length; i += 1) {
    if (nodes.length > 435) {
      skippedCount += 1;
      continue;
    }
    const n = rawNodes[i];
    const mat = resolveMat(n.material);
    const baseName = n.name ? sanitizeId(n.name, `part_${i}`) : `${n.type}_${i}`;

    if (n.type === 'box') {
      const sx = Math.max(0.2, round(Number(n.sizeMm?.[0]) || 1, 3));
      const sy = Math.max(0.2, round(Number(n.sizeMm?.[1]) || 1, 3));
      const sz = Math.max(0.2, round(Number(n.sizeMm?.[2]) || 1, 3));
      const pos = Array.isArray(n.positionMm) ? n.positionMm : [0, 0, 0];
      const rot = Array.isArray(n.rotationDeg) ? n.rotationDeg : [0, 0, 0];

      const boxId = allocId(`${baseName}_box`);
      nodes.push({ id: boxId, op: 'box', width: sx, depth: sy, height: sz, material: mat });
      let currentId = boxId;

      const centerId = allocId(`${baseName}_c`);
      nodes.push({ id: centerId, op: 'translate', source: currentId, offset: [0, 0, round(-sz / 2, 3)] });
      currentId = centerId;

      const aa = eulerXYZDegToAxisAngle(Number(rot[0]) || 0, Number(rot[1]) || 0, Number(rot[2]) || 0);
      if (aa) {
        const rotId = allocId(`${baseName}_rot`);
        nodes.push({ id: rotId, op: 'rotate', source: currentId, axis: aa.axis, angle: aa.angle });
        currentId = rotId;
      }

      const bgdPos = rubimToBgdPoint(pos, halfH);
      const outId = allocId(baseName);
      nodes.push({ id: outId, op: 'translate', source: currentId, offset: bgdPos, material: mat });
      outputs.push(outId);
      outputInfo.push({ id: outId, rawName: n.name || '', bgdPos, sizeMm: [sx, sy, sz] });
    } else if (n.type === 'cylinder') {
      const rTop = Math.max(0.15, Number(n.radiusTopMm) || 1);
      const rBot = Math.max(0.15, Number(n.radiusBottomMm) || rTop);
      const r = round((rTop + rBot) / 2, 3);
      const h = Math.max(0.2, round(Number(n.heightMm) || 1, 3));
      const seg = clamp(Math.round(Number(n.radialSegments) || 20), 8, 48);
      const pos = Array.isArray(n.positionMm) ? n.positionMm : [0, 0, 0];
      const rot = Array.isArray(n.rotationDeg) ? n.rotationDeg : [0, 0, 0];

      const cylId = allocId(`${baseName}_cyl`);
      nodes.push({ id: cylId, op: 'cylinder', radius: r, height: h, radialSegments: seg, material: mat });
      let currentId = cylId;

      const cId = allocId(`${baseName}_c`);
      nodes.push({ id: cId, op: 'translate', source: currentId, offset: [0, 0, round(-h / 2, 3)] });
      currentId = cId;

      const alignId = allocId(`${baseName}_align`);
      nodes.push({ id: alignId, op: 'rotate', source: currentId, axis: [1, 0, 0], angle: 90 });
      currentId = alignId;

      const aa = eulerXYZDegToAxisAngle(Number(rot[0]) || 0, Number(rot[1]) || 0, Number(rot[2]) || 0);
      if (aa) {
        const rotId = allocId(`${baseName}_rot`);
        nodes.push({ id: rotId, op: 'rotate', source: currentId, axis: aa.axis, angle: aa.angle });
        currentId = rotId;
      }

      const bgdPos = rubimToBgdPoint(pos, halfH);
      const outId = allocId(baseName);
      nodes.push({ id: outId, op: 'translate', source: currentId, offset: bgdPos, material: mat });
      outputs.push(outId);
      outputInfo.push({ id: outId, rawName: n.name || '', bgdPos, sizeMm: [r * 2, h, r * 2] });
    } else if (n.type === 'extrudeProfile') {
      const axis = n.extrudeAxis;
      const rawPts = cleanPolygon(n.points);
      if (rawPts.length < 3 || Math.abs(signedArea(rawPts)) < 0.01 || hasSelfIntersection(rawPts)) {
        skippedCount += 1;
        continue;
      }

      let pts = rawPts.map(([u, v]) => {
        if (axis === 'x') return [round(-u, 3), v];
        if (axis === 'y') return [u, round(-v, 3)];
        return [u, v];
      });
      if (signedArea(pts) < 0) {
        pts = pts.slice().reverse();
      }

      const rawHoles = Array.isArray(n.holes) ? n.holes : [];
      const holes = [];
      for (const hRaw of rawHoles) {
        const cleanedHole = cleanPolygon(hRaw);
        if (cleanedHole.length < 3 || Math.abs(signedArea(cleanedHole)) < 0.01 || hasSelfIntersection(cleanedHole)) {
          continue;
        }
        let hPts = cleanedHole.map(([u, v]) => {
          if (axis === 'x') return [round(-u, 3), v];
          if (axis === 'y') return [u, round(-v, 3)];
          return [u, v];
        });
        if (signedArea(hPts) > 0) {
          hPts = hPts.slice().reverse();
        }
        holes.push(hPts);
      }

      const profId = allocId(`prof_${baseName}`);
      const height = Math.max(0.2, round(Number(n.widthMm) || 10, 3));
      const pos = Array.isArray(n.positionMm) ? n.positionMm : [0, 0, 0];

      profiles[profId] = {
        kind: 'polygon',
        points: pts,
        ...(holes.length > 0 ? { holes } : {}),
      };
      const extId = allocId(`${baseName}_ext`);
      nodes.push({ id: extId, op: 'extrude', profile: profId, height, curveSegments: 16, material: mat });

      let currentId = allocId(`${baseName}_c`);
      nodes.push({ id: currentId, op: 'translate', source: extId, offset: [0, 0, round(-height / 2, 3)] });

      if (axis === 'y') {
        const r1 = allocId(`${baseName}_rx`);
        nodes.push({ id: r1, op: 'rotate', source: currentId, axis: [1, 0, 0], angle: 90 });
        currentId = r1;
      } else if (axis === 'z') {
        const r1 = allocId(`${baseName}_rx180`);
        nodes.push({ id: r1, op: 'rotate', source: currentId, axis: [1, 0, 0], angle: 180 });
        currentId = r1;
      } else {
        const r1 = allocId(`${baseName}_ry`);
        nodes.push({ id: r1, op: 'rotate', source: currentId, axis: [0, 1, 0], angle: 90 });
        currentId = r1;
        const r2 = allocId(`${baseName}_rx180`);
        nodes.push({ id: r2, op: 'rotate', source: currentId, axis: [1, 0, 0], angle: 180 });
        currentId = r2;
      }

      const bgdPos = rubimToBgdPoint(pos, halfH);
      const outId = allocId(baseName);
      nodes.push({ id: outId, op: 'translate', source: currentId, offset: bgdPos, material: mat });
      outputs.push(outId);
      outputInfo.push({ id: outId, rawName: n.name || '', bgdPos, sizeMm: [height, height, height] });
    }
  }

  if (outputs.length === 0) {
    nodes.push({ id: 'fallback_body', op: 'box', width: W, depth: D, height: H, material: 'default_rubim' });
    outputs.push('fallback_body');
  }

  // Convert connectors
  const connUsed = new Set();
  const connectors = [];
  const pins2d = [];
  for (let i = 0; i < Math.min(connList.length, 60); i += 1) {
    const c = connList[i];
    if (!c || !c.pos3d) continue;
    const rawId = sanitizeId(c.id || `conn_${i}`, `conn_${i}`);
    let cid = rawId;
    let k = 2;
    while (connUsed.has(cid)) cid = `${rawId}_${k++}`;
    connUsed.add(cid);

    const isPipe = c.connectorKind === 'pipe' || String(c.role || '').startsWith('pipe_');
    const domain = isPipe ? 'plumbing' : 'electrical';
    const diameter = isPipe
      ? Math.max(8, Number(c.pipeDiameterDn) || 20)
      : Math.max(2, Number(c.wireSectionMaxMm2) ? Math.sqrt(Number(c.wireSectionMaxMm2)) * 2.5 : 6);
    const origin = rubimToBgdPoint([Number(c.pos3d.x) || 0, Number(c.pos3d.y) || 0, Number(c.pos3d.z) || 0], halfH);
    const dir = rubimToBgdVec([
      Number(c.pos3d.direction?.dx) || 0,
      Number(c.pos3d.direction?.dy) || 0,
      Number(c.pos3d.direction?.dz) || -1,
    ]);

    connectors.push({
      id: cid,
      label: String(c.label || cid).slice(0, 80),
      domain,
      shape: 'round',
      diameter: round(diameter, 2),
      origin,
      direction: dir,
      ...(Number(c.inwardOffsetMm) > 0 ? { inwardOffset: round(Number(c.inwardOffsetMm), 2) } : {}),
    });

    if (c.pos2d && Number.isFinite(Number(c.pos2d.x)) && Number.isFinite(Number(c.pos2d.y))) {
      const side = ['top', 'bottom', 'left', 'right', 'center'].includes(c.pos2d.side)
        ? c.pos2d.side
        : undefined;
      pins2d.push({
        id: cid,
        label: String(c.label || cid).slice(0, 80),
        x: round(Number(c.pos2d.x), 3),
        y: round(Number(c.pos2d.y), 3),
        ...(side ? { side } : {}),
        connectorId: cid,
      });
    }
  }

  // Convert faceLabel nodes -> declarative BGD 0.3.0 decals
  const decals = [];
  for (let i = 0; i < Math.min(faceLabelNodes.length, 32); i += 1) {
    const fl = faceLabelNodes[i];
    const dw = Math.max(1, round(Number(fl.sizeMm?.[0]) || 20, 2));
    const dh = Math.max(1, round(Number(fl.sizeMm?.[1]) || 20, 2));
    const pos = Array.isArray(fl.positionMm) ? fl.positionMm : [0, D, 0];
    const bgdPos = rubimToBgdPoint(pos, halfH);
    const decalId = sanitizeId(fl.name || `decal_${i}`, `decal_${i}`);
    decals.push({
      id: decalId,
      label: String(fl.title || fl.name || decalId).slice(0, 120),
      position: bgdPos,
      normal: [0, -1, 0],
      up: [0, 0, 1],
      width: dw,
      height: dh,
      bgColor: normalizeHexColor(fl.bgColor, '#f4f6f8'),
      accentColor: normalizeHexColor(fl.accentColor, '#1d4ed8'),
      textColor: normalizeHexColor(fl.textColor, '#0f172a'),
      ...(fl.title ? { title: String(fl.title).slice(0, 120) } : {}),
      ...(fl.subtitle ? { subtitle: String(fl.subtitle).slice(0, 120) } : {}),
      ...(fl.badge ? { badge: String(fl.badge).slice(0, 64) } : {}),
      ...(fl.footerText ? { footerText: String(fl.footerText).slice(0, 120) } : {}),
    });
  }

  // Parse 2d.svg -> declarative BGD 0.3.0 views2d.front
  let views2d;
  if (has2dSvg) {
    const raw2d = fs.readFileSync(path.join(entry.absDir, '2d.svg'), 'utf8');
    const parsed2d = parseSvgToBgdVector(raw2d, { maxPrimitives: 1400, fallbackW: W, fallbackH: H });
    if (parsed2d.primitives.length > 0) {
      views2d = {
        front: {
          widthMm: parsed2d.widthMm,
          heightMm: parsed2d.heightMm,
          viewBox: parsed2d.viewBox,
          primitives: parsed2d.primitives,
          ...(pins2d.length > 0 ? { pins: pins2d.slice(0, 120) } : {}),
        },
      };
    }
  }

  // Parse ugo.svg -> declarative BGD 0.3.0 symbols.gost
  let symbols;
  if (hasUgoSvg) {
    const rawUgo = fs.readFileSync(path.join(entry.absDir, 'ugo.svg'), 'utf8');
    const parsedUgo = parseSvgToBgdVector(rawUgo, { maxPrimitives: 750, fallbackW: 60, fallbackH: 60 });
    if (parsedUgo.primitives.length > 0) {
      symbols = {
        gost: {
          standard: 'gost',
          label: `УГО ГОСТ · ${String(meta.title || entry.code).slice(0, 80)}`,
          widthMm: parsedUgo.widthMm,
          heightMm: parsedUgo.heightMm,
          viewBox: parsedUgo.viewBox,
          insertionPoint: [round(parsedUgo.widthMm / 2, 2), round(parsedUgo.heightMm / 2, 2)],
          primitives: parsedUgo.primitives,
        },
      };
    }
  }

  // Declarative BGD 0.3.0 kinematics bindings
  const kinematics = [];
  if (entry.code === 'STOUT_SVM_0003') {
    const knobIds = outputInfo
      .filter((o) => /rotary_knob|knob_collar|center_screw/i.test(o.rawName))
      .map((o) => o.id);
    if (knobIds.length > 0) {
      const ref = outputInfo.find((o) => /rotary_knob/i.test(o.rawName)) || outputInfo[0];
      kinematics.push({
        id: 'valve_dial',
        label: 'Поворотная рукоятка 0..10',
        kind: 'revolute',
        nodeIds: knobIds,
        pivot: [ref.bgdPos[0], ref.bgdPos[1], ref.bgdPos[2]],
        axis: [0, 1, 0],
        minDeg: 0,
        maxDeg: 180,
        defaultDeg: 45,
        autoAnimate: true,
        periodSec: 5.5,
        easing: 'sine',
      });
    }
  } else if (entry.code === 'STOUT_SVB_0008') {
    const wingIds = outputInfo
      .filter((o) => /butterfly_|handle_top_nut/i.test(o.rawName))
      .map((o) => o.id);
    if (wingIds.length > 0) {
      const hub = outputInfo.find((o) => /butterfly_hub/i.test(o.rawName)) || outputInfo[0];
      kinematics.push({
        id: 'ball_handle',
        label: 'Рукоятка шарового крана',
        kind: 'revolute',
        nodeIds: wingIds,
        pivot: [hub.bgdPos[0], hub.bgdPos[1], hub.bgdPos[2]],
        axis: [0, 1, 0],
        minDeg: 0,
        maxDeg: 90,
        defaultDeg: 0,
        autoAnimate: true,
        periodSec: 4.5,
        easing: 'sine',
      });
    }
  } else if (entry.code === 'RUBIM_POPUP_FLOOR_BOX') {
    const lid1 = outputInfo.find((o) => /Popup_Lid_Bay_1/i.test(o.rawName));
    const lid2 = outputInfo.find((o) => /Popup_Lid_Bay_2/i.test(o.rawName));
    if (lid1) {
      kinematics.push({
        id: 'lid_bay_1',
        label: 'Крышка лючка 1',
        kind: 'revolute',
        nodeIds: [lid1.id],
        pivot: [lid1.bgdPos[0] - (lid1.sizeMm[0] || 100) / 2, lid1.bgdPos[1], lid1.bgdPos[2]],
        axis: [0, 1, 0],
        minDeg: 0,
        maxDeg: 80,
        defaultDeg: 25,
        autoAnimate: true,
        periodSec: 5.0,
        easing: 'sine',
      });
    }
    if (lid2) {
      kinematics.push({
        id: 'lid_bay_2',
        label: 'Крышка лючка 2',
        kind: 'revolute',
        nodeIds: [lid2.id],
        pivot: [lid2.bgdPos[0] + (lid2.sizeMm[0] || 100) / 2, lid2.bgdPos[1], lid2.bgdPos[2]],
        axis: [0, 1, 0],
        minDeg: -80,
        maxDeg: 0,
        defaultDeg: -25,
        autoAnimate: true,
        periodSec: 5.0,
        easing: 'sine',
      });
    }
  } else if (animationKind === 'switch_toggle') {
    const leverNodes = outputInfo.filter((o) => /lever|toggle/i.test(o.rawName));
    if (leverNodes.length > 0) {
      const ref = leverNodes[0];
      kinematics.push({
        id: 'toggle_lever',
        label: 'Рычаг переключения Вкл/Выкл',
        kind: 'revolute',
        nodeIds: leverNodes.map((o) => o.id),
        pivot: [ref.bgdPos[0], round(ref.bgdPos[1] + 4, 2), ref.bgdPos[2]],
        axis: [1, 0, 0],
        minDeg: -22,
        maxDeg: 22,
        defaultDeg: -12,
        autoAnimate: true,
        periodSec: 3.8,
        easing: 'sine',
      });
    }
  }

  // Declarative BGD 0.3.0 flows / CFD emitters
  const flows = [];
  if (entry.code === 'RUBIM_VENT_SLOT_DIFFUSER_KSD' || entry.code === 'RUBIM_VENT_SLOT_SHADOW_KSD') {
    const isShadow = entry.code.includes('SHADOW');
    flows.push({
      id: 'slot_supply_jet',
      label: 'Приточная струя (Коанда)',
      kind: 'jet',
      origin: [0, round(-D / 2, 2), 0],
      direction: [0, 0, -1],
      slotLengthMm: round(Math.max(300, W - 40), 1),
      slotWidthMm: isShadow ? 22 : 34,
      velocityMs: 2.4,
      airflowM3h: 180,
      jetMode: 'coanda',
      color: '#0284c7',
    });
  }

  // Build coarse fallback = bounding box representation
  const coarseId = allocId('coarse_envelope');
  nodes.push({ id: coarseId, op: 'box', width: W, depth: D, height: H, material: 'default_rubim' });
  const envShiftId = allocId('coarse_env_pos');
  nodes.push({ id: envShiftId, op: 'translate', source: coarseId, offset: [0, round(-D / 2, 3), 0], material: 'default_rubim' });

  const id = `rubim-${sanitizeId(entry.code, 'item').toLowerCase()}`;
  const relCategory = entry.relParts.slice(0, -1);
  const topCatName = relCategory[0] || 'Электрика';
  const catMeta = CATEGORY_MAP.get(topCatName) || { id: 'legacy-other', name: topCatName, order: 19 };
  const subcategory = relCategory.length > 1 ? relCategory.slice(1).join(' / ') : topCatName;

  const doc = {
    schemaVersion: '0.3.0',
    object: {
      id,
      name: String(meta.title || entry.code).slice(0, 180),
      category: `rubim.${sanitizeId(catMeta.id, 'other')}`,
      description: String(meta.description || `Конвертировано из библиотеки RuBIM (${entry.code}).`).slice(0, 950),
      bimProperties: {
        category: topCatName,
        ...(meta.manufacturer ? { manufacturer: String(meta.manufacturer).slice(0, 180) } : {}),
        ...(meta.article ? { article: String(meta.article).slice(0, 100) } : {}),
        synthetic: false,
      },
    },
    units: { length: 'mm', angle: 'deg' },
    parameters: {
      W: { type: 'length', default: W, min: 1, max: 10000, label: 'Ширина (из RuBIM)', group: 'Габариты', order: 1, displayUnit: 'mm' },
      D: { type: 'length', default: D, min: 1, max: 10000, label: 'Глубина (из RuBIM)', group: 'Габариты', order: 2, displayUnit: 'mm' },
      H: { type: 'length', default: H, min: 1, max: 10000, label: 'Высота (из RuBIM)', group: 'Габариты', order: 3, displayUnit: 'mm' },
    },
    ...(Object.keys(profiles).length > 0 ? { profiles } : {}),
    materials,
    geometry: {
      nodes,
      outputs,
      representations: {
        coarse: [envShiftId],
        detailed: outputs,
      },
    },
    ...(connectors.length > 0 ? { connectors } : {}),
    ...(views2d ? { views2d } : {}),
    ...(symbols ? { symbols } : {}),
    ...(kinematics.length > 0 ? { kinematics } : {}),
    ...(flows.length > 0 ? { flows } : {}),
    ...(decals.length > 0 ? { decals } : {}),
    extensions: {
      'rubim.legacy': {
        sourceCode: entry.code,
        libraryPath: `library/${entry.relParts.join('/')}`,
        has2dSvg,
        hasUgoSvg,
        hasLegacyJs,
        animationKind,
        skippedNodes: skippedCount,
        originalDomain: meta.domain || 'electrical',
      },
    },
  };

  const outFile = `legacy/${id}.bgd.json`;
  fs.writeFileSync(path.join(OUT_DIR, `${id}.bgd.json`), JSON.stringify(doc, null, 2), 'utf8');

  const ops = Array.from(new Set(nodes.map((x) => x.op)));
  return {
    categoryMeta: catMeta,
    stats: {
      hasView2d: Boolean(views2d),
      hasSymbol: Boolean(symbols),
      kinematicsCount: kinematics.length,
      flowsCount: flows.length,
      decalsCount: decals.length,
    },
    item: {
      id,
      name: doc.object.name,
      categoryId: catMeta.id,
      subcategory,
      path: outFile,
      schemaVersion: '0.3.0',
      stage: '03',
      source: 'rubim-legacy',
      status: 'supported',
      operations: ops,
      legacyMeta: {
        sourceCode: entry.code,
        has2dSvg,
        hasUgoSvg,
        hasLegacyJs,
        animationKind,
      },
    },
  };
}

const found = collectComponentDirs(LIBRARY_DIR);
const catMap = new Map();
const items = [];
let view2dTotal = 0;
let symbolTotal = 0;
let kinTotal = 0;
let flowTotal = 0;
let decalTotal = 0;

for (const entry of found) {
  const { categoryMeta, item, stats } = convertComponent(entry);
  catMap.set(categoryMeta.id, categoryMeta);
  items.push(item);
  if (stats.hasView2d) view2dTotal += 1;
  if (stats.hasSymbol) symbolTotal += 1;
  kinTotal += stats.kinematicsCount;
  flowTotal += stats.flowsCount;
  decalTotal += stats.decalsCount;
}

items.sort((a, b) => a.name.localeCompare(b.name, 'ru'));

const manifest = {
  manifestVersion: '1.0.0',
  title: 'RuBIM Models converted to unified BGD 0.3.0',
  categories: Array.from(catMap.values()).sort((a, b) => a.order - b.order),
  items,
};

fs.writeFileSync(OUT_INDEX, JSON.stringify(manifest, null, 2), 'utf8');
console.log(`Converted ${items.length} RuBIM components into unified BGD 0.3.0 in ${OUT_DIR}`);
console.log(
  `BGD 0.3.0 sections: views2d=${view2dTotal}, symbols=${symbolTotal}, kinematics=${kinTotal}, flows=${flowTotal}, decals=${decalTotal}`
);
