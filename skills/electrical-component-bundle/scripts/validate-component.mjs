#!/usr/bin/env node
/**
 * Валидатор комплекта компонента электрооборудования (папка /library/... или *_bundle.json).
 *
 * Примеры запуска:
 *   node skills/electrical-component-bundle/scripts/validate-component.mjs "library/Реле контроля и защиты/EKF_MRVA_63A" --strict
 *   node skills/electrical-component-bundle/scripts/validate-component.mjs "library/Реле контроля и защиты/EKF_MRVA_63A" --emit-bundle out/EKF_MRVA_63A_bundle.json
 *   node skills/electrical-component-bundle/scripts/validate-component.mjs path/to/CODE_bundle.json --strict
 */

import fs from 'node:fs';
import path from 'node:path';

const ALLOWED_SVG_DATA_ATTRS = new Set([
  'data-role',
  'data-terminal',
  'data-point-id',
  'data-label',
  'data-position',
  'data-type',
  'data-normal',
  'data-x',
  'data-y',
  'data-group',
  'data-terminal-id',
  'data-polarity',
  'data-max-section',
  'data-max-current',
  'data-interface-role',
  'data-attachment',
  'data-tooth',
  'data-connector-kind',
  'data-pipe-dn',
  'data-pipe-thread',
  'data-flow-dir',
  'data-medium',
  'data-inward-offset',
]);

const CATALOG_SVG_EXTRA_DATA_ATTRS = new Set([
  'data-units',
  'data-connectors-count',
  'data-connector-id',
  'data-terminal-group',
  'data-clamp',
  'data-wire-min',
  'data-wire-max',
  'data-torque',
  'data-wire-color',
  'data-side',
  'data-dir-x',
  'data-dir-y',
  'data-3d-x',
  'data-3d-y',
  'data-3d-z',
  'data-3d-side',
  'data-3d-dir-x',
  'data-3d-dir-y',
  'data-3d-dir-z',
]);

const CATALOG_ROLES = new Set([
  'power_in',
  'power_out',
  'neutral',
  'pe',
  'control',
  'universal',
  'pipe_hot_in',
  'pipe_cold_in',
  'pipe_mix_out',
  'pipe_supply',
  'pipe_return',
  'pipe_drain',
]);

const BUNDLE_ROLES = new Set([
  ...CATALOG_ROLES,
  'control_in',
  'control_out',
  'aux_no',
  'aux_nc',
  'signal',
]);

const VALID_CLAMPS = new Set([
  'screw',
  'spring',
  'busbar',
  'lug',
  'thread_female',
  'thread_male',
  'flange',
  'press_fit',
  'compression',
]);
const VALID_SIDES_2D = new Set(['top', 'bottom', 'left', 'right']);
const VALID_SIDES_3D = new Set(['top', 'bottom', 'left', 'right', 'front', 'back']);

function parseArgs(argv) {
  const args = argv.slice(2);
  let target = null;
  let strict = false;
  let iq220 = false;
  let emitBundle = null;

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--strict') strict = true;
    else if (a === '--iq220') iq220 = true;
    else if (a === '--emit-bundle') emitBundle = args[++i] || null;
    else if (!a.startsWith('--') && !target) target = a;
  }
  return { target, strict, iq220, emitBundle };
}

function approxEqual(a, b, eps = 0.1) {
  return typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= eps;
}

function extractSvgViewBox(svgText) {
  const vbMatch = svgText.match(/viewBox=["']\s*([-\d.]+)\s+([-\d.]+)\s+([\d.]+)\s+([\d.]+)\s*["']/i);
  if (!vbMatch) return null;
  return {
    minX: parseFloat(vbMatch[1]),
    minY: parseFloat(vbMatch[2]),
    width: parseFloat(vbMatch[3]),
    height: parseFloat(vbMatch[4]),
  };
}

function extractDataAttrs(svgText) {
  const found = new Set();
  const re = /\b(data-[a-z0-9-]+)\s*=/gi;
  let m;
  while ((m = re.exec(svgText)) !== null) {
    found.add(m[1].toLowerCase());
  }
  return [...found];
}

function extractPointIds(svgText, allowLegacyAttr = false) {
  const ids = new Set();
  const re = /\bdata-point-id=["']([^"']+)["']/gi;
  let m;
  while ((m = re.exec(svgText)) !== null) {
    ids.add(m[1]);
  }
  if (allowLegacyAttr) {
    const reLegacy = /\bdata-connector-id=["']([^"']+)["']/gi;
    while ((m = reLegacy.exec(svgText)) !== null) {
      ids.add(m[1]);
    }
  }
  return ids;
}

function sanitizeSvgForIq220(svgText) {
  // Преобразуем data-connector-id -> data-point-id и убираем неразрешённые data-*
  let out = svgText.replace(/\bdata-connector-id=/gi, 'data-point-id=');
  out = out.replace(/\s+(data-[a-z0-9-]+)=["'][^"']*["']/gi, (full, attrName) => {
    return ALLOWED_SVG_DATA_ATTRS.has(attrName.toLowerCase()) ? full : '';
  });
  return out;
}

function loadTarget(targetPath) {
  const abs = path.resolve(process.cwd(), targetPath);
  if (!fs.existsSync(abs)) {
    throw new Error(`Путь не найден: ${targetPath}`);
  }
  const stat = fs.statSync(abs);

  if (stat.isFile()) {
    const raw = JSON.parse(fs.readFileSync(abs, 'utf8'));
    return {
      mode: 'bundle',
      code: raw?.meta?.componentCode || raw?.geometry3d?.componentCode || path.basename(abs, '.json'),
      meta: raw.meta || null,
      geometry3d: raw.geometry3d || null,
      connectorsSpec: raw.connectorsSpec || null,
      svg2dBase: raw.svg2dBase || null,
      svgGost: raw.svgGost || null,
      has3dJs: false,
    };
  }

  const readJson = (file) => {
    const p = path.join(abs, file);
    if (!fs.existsSync(p)) return null;
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  };
  const readText = (file) => {
    const p = path.join(abs, file);
    if (!fs.existsSync(p)) return null;
    return fs.readFileSync(p, 'utf8');
  };

  const folderCode = path.basename(abs);
  const meta = readJson('meta.json');
  const geometry3d = readJson('3d.json');
  const connectorsRaw = readJson('connectors.json');
  const connectorsSpec = Array.isArray(connectorsRaw)
    ? { version: 1, units: 'mm', componentCode: folderCode, connectors: connectorsRaw }
    : connectorsRaw;

  return {
    mode: 'folder',
    code: meta?.componentCode || geometry3d?.componentCode || connectorsSpec?.componentCode || folderCode,
    meta,
    geometry3d,
    connectorsSpec,
    svg2dBase: readText('2d.svg'),
    svgGost: readText('ugo.svg'),
    has3dJs: fs.existsSync(path.join(abs, '3d.js')),
  };
}

function validateComponent(pkg, opts = { iq220: false }) {
  const errors = [];
  const warnings = [];
  const enforceIq220 = Boolean(opts.iq220 || pkg.mode === 'bundle');

  if (!pkg.meta) errors.push('Отсутствует meta (meta.json)');
  if (!pkg.geometry3d) errors.push('Отсутствует 3D-геометрия (3d.json)');
  if (!pkg.connectorsSpec) errors.push('Отсутствует спецификация клемм (connectors.json / connectorsSpec)');
  if (!pkg.svg2dBase) errors.push('Отсутствует 2D-чертёж (2d.svg / svg2dBase)');
  if (!pkg.svgGost) errors.push('Отсутствует УГО ГОСТ (ugo.svg / svgGost)');

  const dims = pkg.meta?.dimensionsMm;
  if (!dims || !dims.width || !dims.height || !dims.depth) {
    errors.push('В meta.json не заданы корректные габариты dimensionsMm { width, height, depth }');
  }

  // Проверка 3d.json
  if (pkg.geometry3d) {
    const g = pkg.geometry3d;
    if (g.version !== 1) errors.push(`geometry3d.version должен быть 1 (сейчас ${g.version})`);
    if (g.units !== 'mm') errors.push(`geometry3d.units должен быть "mm" (сейчас ${g.units})`);
    if (g.coordinateSystem !== 'din_center_x_back_y_center_z') {
      errors.push(`geometry3d.coordinateSystem должен быть "din_center_x_back_y_center_z"`);
    }
    if (dims && g.dimensionsMm) {
      if (
        !approxEqual(dims.width, g.dimensionsMm.width, 0.1) ||
        !approxEqual(dims.height, g.dimensionsMm.height, 0.1) ||
        !approxEqual(dims.depth, g.dimensionsMm.depth, 0.1)
      ) {
        errors.push(
          `Габариты meta.dimensionsMm (${dims.width}×${dims.height}×${dims.depth}) не совпадают с geometry3d.dimensionsMm (${g.dimensionsMm.width}×${g.dimensionsMm.height}×${g.dimensionsMm.depth})`
        );
      }
    }
    const materials = g.materials || {};
    if (!Array.isArray(g.nodes) || g.nodes.length === 0) {
      errors.push('geometry3d.nodes пуст или не является массивом');
    } else {
      for (const [idx, node] of g.nodes.entries()) {
        if (node.type !== 'faceLabel' && node.material && !materials[node.material]) {
          errors.push(`Узел nodes[${idx}] (${node.name || node.type}) ссылается на необъявленный материал "${node.material}"`);
        }
        if (node.type === 'faceLabel' && dims && Array.isArray(node.positionMm)) {
          if (Math.abs(node.positionMm[1] - dims.depth) < 0.05) {
            warnings.push(`faceLabel "${node.name || idx}" стоит ровно на глубине корпуса Y=${node.positionMm[1]} — возможен Z-fighting (рекомендуется depth + 0.25 мм)`);
          }
        }
      }
    }
  }

  // Проверка 2d.svg и рамки координат
  let frameW = dims?.width ?? 0;
  let frameH = dims?.height ?? 0;

  if (pkg.meta?.library?.componentWidthMm && pkg.meta?.library?.componentHeightMm) {
    frameW = pkg.meta.library.componentWidthMm;
    frameH = pkg.meta.library.componentHeightMm;
    if (pkg.meta.dinRail !== false && pkg.meta.modules) {
      if (!approxEqual(frameW, pkg.meta.modules * 18, 0.1)) {
        errors.push(`meta.library.componentWidthMm (${frameW}) != modules × 18 (${pkg.meta.modules * 18})`);
      }
      if (!approxEqual(frameH, 90, 0.1)) {
        warnings.push(`Для DIN-рамки обычно componentHeightMm = 90 мм (сейчас ${frameH})`);
      }
    }
  }

  if (pkg.svg2dBase) {
    const vb = extractSvgViewBox(pkg.svg2dBase);
    if (!vb) {
      errors.push('В 2d.svg отсутствует корректный viewBox');
    } else {
      if (pkg.meta?.library?.componentWidthMm) {
        if (!approxEqual(vb.width, frameW, 0.1) || !approxEqual(vb.height, frameH, 0.1)) {
          errors.push(`viewBox 2d.svg (${vb.width}×${vb.height}) не равен рамке meta.library (${frameW}×${frameH})`);
        }
      } else if (dims) {
        const matchesPassport = approxEqual(vb.width, dims.width, 0.1) && approxEqual(vb.height, dims.height, 0.1);
        const matchesDin = pkg.meta?.modules && approxEqual(vb.width, pkg.meta.modules * 18, 0.1) && approxEqual(vb.height, 90, 0.1);
        if (!matchesPassport && !matchesDin) {
          errors.push(`viewBox 2d.svg (${vb.width}×${vb.height}) не совпадает ни с паспортом (${dims.width}×${dims.height}), ни с DIN-рамкой`);
        }
        frameW = vb.width;
        frameH = vb.height;
      }
    }

    if (/<script\b|<style\b|\bon[a-z]+\s*=/i.test(pkg.svg2dBase)) {
      errors.push('2d.svg содержит запрещённые теги <script>/<style> или обработчики on*');
    }

    const attrs = extractDataAttrs(pkg.svg2dBase);
    for (const attr of attrs) {
      if (ALLOWED_SVG_DATA_ATTRS.has(attr)) continue;
      if (!enforceIq220 && CATALOG_SVG_EXTRA_DATA_ATTRS.has(attr)) continue;
      const msg = `2d.svg содержит неразрешённый для IQ220 атрибут "${attr}"`;
      if (enforceIq220) errors.push(msg);
      else warnings.push(msg);
    }
  }

  // Проверка ugo.svg
  if (pkg.svgGost) {
    const vbUgo = extractSvgViewBox(pkg.svgGost);
    if (!vbUgo) errors.push('В ugo.svg отсутствует корректный viewBox');
    if (/<script\b|<style\b|\bon[a-z]+\s*=/i.test(pkg.svgGost)) {
      errors.push('ugo.svg содержит запрещённые теги <script>/<style> или обработчики on*');
    }
  }

  // Проверка коннекторов
  const connectors = pkg.connectorsSpec?.connectors;
  if (!Array.isArray(connectors) || connectors.length === 0) {
    errors.push('Массив connectors пуст');
  } else {
    const seenIds = new Set();
    const pointIdsInSvg = pkg.svg2dBase
      ? extractPointIds(pkg.svg2dBase, !enforceIq220)
      : new Set();
    const screwXs = (pkg.geometry3d?.nodes || [])
      .filter((n) => n.type === 'cylinder' && n.material === 'steel' && Array.isArray(n.positionMm))
      .map((n) => n.positionMm[0]);

    for (const [idx, c] of connectors.entries()) {
      const tag = `connectors[${idx}] (${c.id || 'без id'})`;
      if (!c.id || !/^[a-zA-Z0-9_.-]+$/.test(c.id)) {
        errors.push(`${tag}: некорректный id (допустимы латиница, цифры, _, ., -)`);
      } else if (seenIds.has(c.id)) {
        errors.push(`${tag}: дублирующийся id "${c.id}"`);
      } else {
        seenIds.add(c.id);
      }

      if (!c.label) warnings.push(`${tag}: не задан label`);
      if (!BUNDLE_ROLES.has(c.role)) {
        errors.push(`${tag}: неизвестная роль "${c.role}"`);
      } else if (pkg.mode === 'folder' && !CATALOG_ROLES.has(c.role)) {
        warnings.push(`${tag}: роль "${c.role}" специфична для IQ220, для каталога рекомендуется одна из ${[...CATALOG_ROLES].join(', ')}`);
      }
      if (c.clampType && !VALID_CLAMPS.has(c.clampType)) {
        errors.push(`${tag}: недопустимый clampType "${c.clampType}"`);
      }
      if (
        c.inwardOffsetMm !== undefined &&
        (typeof c.inwardOffsetMm !== 'number' || Number.isNaN(c.inwardOffsetMm) || c.inwardOffsetMm < 0)
      ) {
        errors.push(`${tag}: некорректное смещение внутрь inwardOffsetMm="${c.inwardOffsetMm}"`);
      }

      if (!c.pos2d || !c.pos3d) {
        errors.push(`${tag}: отсутствуют pos2d или pos3d`);
        continue;
      }

      if (!VALID_SIDES_2D.has(c.pos2d.side)) errors.push(`${tag}: некорректный pos2d.side "${c.pos2d.side}"`);
      if (!VALID_SIDES_3D.has(c.pos3d.side)) errors.push(`${tag}: некорректный pos3d.side "${c.pos3d.side}"`);
      if (c.pos2d.side !== c.pos3d.side) {
        errors.push(`${tag}: pos2d.side (${c.pos2d.side}) != pos3d.side (${c.pos3d.side})`);
      }

      const d2 = c.pos2d.direction;
      const d3 = c.pos3d.direction;
      if (!d2 || Math.abs(Math.hypot(d2.dx, d2.dy) - 1) > 0.05) {
        errors.push(`${tag}: pos2d.direction не является единичным вектором`);
      }
      if (!d3 || Math.abs(Math.hypot(d3.dx, d3.dy, d3.dz) - 1) > 0.05) {
        errors.push(`${tag}: pos3d.direction не является единичным вектором`);
      }

      if (frameW > 0 && frameH > 0) {
        if (c.pos2d.x < -0.1 || c.pos2d.x > frameW + 0.1 || c.pos2d.y < -0.1 || c.pos2d.y > frameH + 0.1) {
          errors.push(`${tag}: pos2d (${c.pos2d.x}, ${c.pos2d.y}) выходит за рамку ${frameW}×${frameH}`);
        }
        const expected3dx = c.pos2d.x - frameW / 2;
        const expected3dz = c.pos2d.y - frameH / 2;
        if (Math.abs(c.pos3d.x - expected3dx) > 0.1) {
          errors.push(`${tag}: pos3d.x=${c.pos3d.x} не сходится с pos2d.x - frameW/2 = ${expected3dx.toFixed(3)}`);
        }
        if (Math.abs(c.pos3d.z - expected3dz) > 0.1) {
          errors.push(`${tag}: pos3d.z=${c.pos3d.z} не сходится с pos2d.y - frameH/2 = ${expected3dz.toFixed(3)}`);
        }
      }

      if (dims && (c.pos3d.y < -0.1 || c.pos3d.y > dims.depth + 0.1)) {
        errors.push(`${tag}: pos3d.y=${c.pos3d.y} выходит за глубину корпуса 0..${dims.depth}`);
      }

      if (pkg.svg2dBase && !pointIdsInSvg.has(c.id)) {
        warnings.push(`${tag}: в 2d.svg не найден элемент с data-point-id="${c.id}"`);
      }

      if (screwXs.length > 0) {
        const hasScrewAligned = screwXs.some((sx) => Math.abs(sx - c.pos3d.x) <= 0.5);
        if (!hasScrewAligned) {
          warnings.push(`${tag}: в 3d.json не найден стальной винт с X ≈ ${c.pos3d.x}`);
        }
      }
    }
  }

  return { errors, warnings };
}

function main() {
  const { target, strict, iq220, emitBundle } = parseArgs(process.argv);
  if (!target) {
    console.error('Использование: node validate-component.mjs <папка_компонента_или_bundle.json> [--strict] [--iq220] [--emit-bundle out.json]');
    process.exit(1);
  }

  const pkg = loadTarget(target);
  const { errors, warnings } = validateComponent(pkg, { iq220 });

  console.log(`=== Проверка компонента: ${pkg.code} (${pkg.mode}${iq220 ? ', IQ220' : ''}) ===`);
  if (warnings.length > 0) {
    console.log(`Предупреждения (${warnings.length}):`);
    for (const w of warnings) console.log(`  [WARN] ${w}`);
  }
  if (errors.length > 0) {
    console.log(`Ошибки (${errors.length}):`);
    for (const e of errors) console.log(`  [ERR]  ${e}`);
  }

  const failed = errors.length > 0 || (strict && warnings.length > 0);
  if (failed) {
    console.log(`Итог: ПРОВАЛ (ошибок: ${errors.length}, предупреждений: ${warnings.length}${strict ? ', режим --strict' : ''})`);
    process.exit(1);
  }

  if (emitBundle) {
    const outAbs = path.resolve(process.cwd(), emitBundle);
    fs.mkdirSync(path.dirname(outAbs), { recursive: true });
    const bundleObj = {
      meta: {
        componentCode: pkg.code,
        ...pkg.meta,
      },
      geometry3d: pkg.geometry3d,
      connectorsSpec: pkg.connectorsSpec,
      svg2dBase: pkg.svg2dBase ? sanitizeSvgForIq220(pkg.svg2dBase) : null,
      svgGost: pkg.svgGost,
    };
    fs.writeFileSync(outAbs, JSON.stringify(bundleObj, null, 2), 'utf8');
    console.log(`Bundle JSON записан (с нормализацией data-point-id): ${emitBundle}`);
  }

  console.log(`[OK] Компонент ${pkg.code} прошёл проверку.`);
}

main();
