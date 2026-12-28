import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = process.cwd();
const LIBRARY_DIR = path.join(ROOT, 'library');
const CATALOG_LEGACY_DIR = path.join(ROOT, 'catalog', 'legacy');
const OUT_MANIFEST = path.join(ROOT, 'catalog', 'legacy-inventory.manifest.json');
const OUT_MD = path.join(ROOT, 'docs', 'legacy-loss-matrix.md');

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function walkComponents(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (!ent.isDirectory()) continue;
    if (fs.existsSync(path.join(full, 'meta.json'))) {
      out.push(full);
    } else {
      walkComponents(full, out);
    }
  }
  return out;
}

function extractGeometryOps(json3d) {
  if (!json3d || typeof json3d !== 'object') return [];
  const ops = new Set();
  const list = Array.isArray(json3d.nodes)
    ? json3d.nodes
    : Array.isArray(json3d.parts)
      ? json3d.parts
      : [];
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (typeof n.type === 'string') ops.add(n.type);
    if (typeof n.op === 'string') ops.add(n.op);
    if (typeof n.kind === 'string') ops.add(n.kind);
    if (Array.isArray(n.children)) n.children.forEach(walk);
  };
  list.forEach(walk);
  return Array.from(ops).sort();
}

function extractParametricMode(meta, code3d, json3d) {
  const paramKeys = Object.keys(meta).filter((k) => /parametric/i.test(k));
  if (paramKeys.includes('parametricSlotDiffuserSpec') || paramKeys.includes('parametricManifoldSpec') || paramKeys.includes('parametricFloorBoxSpec') || paramKeys.includes('parametricFrameSpec') || paramKeys.includes('parametricWaterOutletSpec') || paramKeys.includes('parametricLightingSpec')) {
    return 'procedural-parametric';
  }
  if (paramKeys.includes('parametricSpec')) {
    return 'configured-type-catalog';
  }
  if (/\bdnSelector\b|\bmixScale\b|\bportType\b/.test((meta.interactiveFeatures || []).join(','))) {
    return 'configured-type-catalog';
  }
  if (code3d && /flex|scale/i.test(code3d) && json3d?.dimensionsMm) {
    return 'static';
  }
  return 'static';
}

function extractJsPatterns(js) {
  if (!js) {
    return {
      hasUpdateState: false,
      hasTick: false,
      hasCanvasTextures: false,
      hasSevenSegment: false,
      hasFlowVisualization: false,
      hasDimsGroup: false,
      hasLedOrIndicator: false,
      hasToggleOrLever: false,
      hasButtons: false,
      hasTerminalMarking: false,
      hasLabelText: false,
      hasPopupOrLid: false,
      hasValveHandle: false,
      usesMathRandom: false,
      usesAdvancedThreeOps: [],
    };
  }
  const advanced = [];
  if (/LatheGeometry/.test(js)) advanced.push('revolve/LatheGeometry');
  if (/TubeGeometry/.test(js)) advanced.push('sweep/TubeGeometry');
  if (/ExtrudeGeometry/.test(js)) advanced.push('extrude/ExtrudeGeometry');
  if (/TorusGeometry/.test(js)) advanced.push('torus/TorusGeometry');
  if (/SphereGeometry/.test(js)) advanced.push('sphere/SphereGeometry');
  if (/ConeGeometry/.test(js)) advanced.push('cone/ConeGeometry');
  if (/CatmullRomCurve3/.test(js)) advanced.push('curve/CatmullRomCurve3');

  return {
    hasUpdateState: /updateState\s*\(/.test(js),
    hasTick: /tick\s*\(/.test(js),
    hasCanvasTextures: /createElement\(\s*['"]canvas['"]\s*\)/.test(js),
    hasSevenSegment: /sevenSegment|segMap|drawSevenSegmentDigit/i.test(js),
    hasFlowVisualization: /PointsMaterial|ventilation-cfd|StreamParticle|coanda/i.test(js),
    hasDimsGroup: /dimensionsGroup/.test(js),
    hasLedOrIndicator: /led|indicator|emissiveIntensity|glow/i.test(js),
    hasToggleOrLever: /lever|toggle|handle.*rotation/i.test(js),
    hasButtons: /btnSymbols|btnGroup|button/i.test(js),
    hasTerminalMarking: /TerminalMarking|L1 OUT|L1 IN/i.test(js),
    hasLabelText: /fillText\s*\(/.test(js),
    hasPopupOrLid: /lid|popup|cover/i.test(js),
    hasValveHandle: /handleAngle|butterfly|ball|valve/i.test(js),
    usesMathRandom: /Math\.random\s*\(/.test(js),
    usesAdvancedThreeOps: advanced,
  };
}

function classifyLossesAndTargets(entry) {
  const bgd03Losses = [];
  const bgd04Targets = new Set();

  if (entry.jsPatterns.hasSevenSegment) {
    bgd03Losses.push('7-segment LCD display flattened to static dark box');
    bgd04Targets.add('displays');
    bgd04Targets.add('signals');
  } else if (entry.jsPatterns.hasCanvasTextures) {
    bgd03Losses.push('Procedural CanvasTexture faceplate/label/indicators flattened or approximated as decal');
    bgd04Targets.add('displays');
  }

  if (entry.interactiveFeatures.length > 0 || entry.jsPatterns.hasUpdateState) {
    bgd03Losses.push(`Interactive runtime state lost (${entry.interactiveFeatures.join(', ') || 'updateState'})`);
    bgd04Targets.add('signals');
    bgd04Targets.add('behavior');
  }

  if (entry.jsPatterns.hasTick) {
    bgd03Losses.push('Continuous animation tick() lost or simplified');
    bgd04Targets.add('kinematics');
    bgd04Targets.add('behavior');
  }

  if (entry.parametricSpecKeys.includes('parametricSlotDiffuserSpec')) {
    bgd03Losses.push('Coanda/angled/vertical/exhaust multi-slice velocity plume ribbons, mounting context (ceiling/wall cutout), legend & aerodynamic metrics replaced by simple particle cloud');
    bgd04Targets.add('flows');
    bgd04Targets.add('signals');
    bgd04Targets.add('behavior');
    bgd04Targets.add('parametric-bindings');
    bgd04Targets.add('configurationUI');
  } else if (entry.parametricSpecKeys.length > 0) {
    bgd03Losses.push(`Parametric builder logic disconnected (${entry.parametricSpecKeys.join(', ')}); W/D/H not wired to geometry`);
    bgd04Targets.add('parametric-bindings');
    bgd04Targets.add('configurationUI');
  }

  if (entry.honestParametricMode === 'static') {
    bgd03Losses.push('Legacy BGD 0.3 exposed disconnected editable W/D/H parameters');
  }

  if (entry.interactiveFeatures.includes('switchToggle')) {
    bgd04Targets.add('kinematics');
    bgd04Targets.add('behavior');
  }
  if (entry.interactiveFeatures.includes('xrayCut')) {
    bgd04Targets.add('signals');
  }
  if (entry.interactiveFeatures.includes('dnSelector') || entry.interactiveFeatures.includes('portType')) {
    bgd04Targets.add('types');
    bgd04Targets.add('configurationUI');
  }
  if (entry.jsPatterns.usesAdvancedThreeOps.includes('revolve/LatheGeometry') || entry.jsPatterns.usesAdvancedThreeOps.includes('sweep/TubeGeometry')) {
    bgd03Losses.push(`Exact ${entry.jsPatterns.usesAdvancedThreeOps.filter((x) => x.startsWith('revolve/') || x.startsWith('sweep/')).join(', ')} approximated via primitives/extrude`);
  }

  if (bgd03Losses.length === 0) {
    bgd03Losses.push('Static geometry/2D/UGO imported; check minor visual details and material parity');
  }

  return {
    bgd03Losses,
    bgd04TargetCapabilities: Array.from(bgd04Targets).sort(),
    parityReadiness:
      entry.jsPatterns.hasSevenSegment || entry.parametricSpecKeys.includes('parametricSlotDiffuserSpec')
        ? 'pilot-required'
        : entry.interactiveFeatures.length > 0 || entry.parametricSpecKeys.length > 0
          ? 'requires-040-modules'
          : 'geometry-and-2d-only',
  };
}

const componentDirs = walkComponents(LIBRARY_DIR).sort((a, b) =>
  path.basename(a).localeCompare(path.basename(b))
);

const items = [];
const patternCounts = {};

for (const dir of componentDirs) {
  const code = path.basename(dir);
  const relPath = path.relative(LIBRARY_DIR, dir).replace(/\\/g, '/');
  const files = fs.readdirSync(dir).sort();
  const sourceHashes = {};
  for (const f of files) {
    const fPath = path.join(dir, f);
    if (fs.statSync(fPath).isFile()) {
      sourceHashes[f] = sha256(fs.readFileSync(fPath));
    }
  }

  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
  const json3d = files.includes('3d.json')
    ? JSON.parse(fs.readFileSync(path.join(dir, '3d.json'), 'utf8'))
    : null;
  const code3d = files.includes('3d.js') ? fs.readFileSync(path.join(dir, '3d.js'), 'utf8') : '';
  const connectorsRaw = files.includes('connectors.json')
    ? JSON.parse(fs.readFileSync(path.join(dir, 'connectors.json'), 'utf8'))
    : [];
  const connectors = Array.isArray(connectorsRaw)
    ? connectorsRaw
    : Array.isArray(connectorsRaw?.connectors)
      ? connectorsRaw.connectors
      : [];

  const bgdFile = path.join(CATALOG_LEGACY_DIR, `rubim-${code.toLowerCase()}.bgd.json`);
  let existingBgdVersion = null;
  let existingBgdHash = null;
  let existingBgdStats = null;
  if (fs.existsSync(bgdFile)) {
    const buf = fs.readFileSync(bgdFile);
    existingBgdHash = sha256(buf);
    const bgd = JSON.parse(buf.toString('utf8'));
    existingBgdVersion = bgd.schemaVersion || null;
    existingBgdStats = {
      nodes: bgd.geometry?.nodes?.length || 0,
      connectors: bgd.connectors?.length || 0,
      views2d: Object.keys(bgd.views2d || {}),
      symbols: Object.keys(bgd.symbols || {}),
      decals: bgd.decals?.length || 0,
      kinematics: bgd.kinematics?.length || 0,
      flows: bgd.flows?.length || 0,
      displays: bgd.displays?.length || 0,
      signals: Object.keys(bgd.signals || {}).length,
      hasBehavior: Boolean(bgd.behavior),
    };
  }

  const interactiveFeatures = Array.isArray(meta.interactiveFeatures) ? meta.interactiveFeatures : [];
  const parametricSpecKeys = Object.keys(meta).filter((k) => /parametric/i.test(k));
  const jsPatterns = extractJsPatterns(code3d);
  const honestParametricMode = extractParametricMode(meta, code3d, json3d);

  const base = {
    sourceCode: code,
    bgdId: `rubim-${code.toLowerCase()}`,
    title: meta.title || code,
    categoryPath: relPath,
    manufacturer: meta.manufacturer || null,
    article: meta.article || null,
    files,
    sourceHashes,
    hasLegacyJs: files.includes('3d.js'),
    legacyJsBytes: Buffer.byteLength(code3d, 'utf8'),
    has2dSvg: files.includes('2d.svg'),
    hasUgoSvg: files.includes('ugo.svg'),
    geometry3dNodeCount: Array.isArray(json3d?.nodes)
      ? json3d.nodes.length
      : Array.isArray(json3d?.parts)
        ? json3d.parts.length
        : 0,
    geometryOps: extractGeometryOps(json3d),
    materialCount: json3d?.materials ? Object.keys(json3d.materials).length : 0,
    connectorCount: connectors.length,
    dimensionsMm: meta.dimensionsMm || json3d?.dimensionsMm || null,
    interactiveFeatures,
    parametricSpecKeys,
    jsPatterns,
    honestParametricMode,
    existingBgdVersion,
    existingBgdHash,
    existingBgdStats,
  };

  const classification = classifyLossesAndTargets(base);
  const record = { ...base, ...classification };
  items.push(record);

  for (const cap of record.bgd04TargetCapabilities) {
    patternCounts[cap] = (patternCounts[cap] || 0) + 1;
  }
}

const summary = {
  totalComponents: items.length,
  withLegacyJs: items.filter((i) => i.hasLegacyJs).length,
  withUpdateState: items.filter((i) => i.jsPatterns.hasUpdateState).length,
  withTick: items.filter((i) => i.jsPatterns.hasTick).length,
  withCanvasTextures: items.filter((i) => i.jsPatterns.hasCanvasTextures).length,
  withSevenSegment: items.filter((i) => i.jsPatterns.hasSevenSegment).length,
  withInteractiveFeatures: items.filter((i) => i.interactiveFeatures.length > 0).length,
  withParametricSpecs: items.filter((i) => i.parametricSpecKeys.length > 0).length,
  with2dSvg: items.filter((i) => i.has2dSvg).length,
  withUgoSvg: items.filter((i) => i.hasUgoSvg).length,
  parametricModes: {
    static: items.filter((i) => i.honestParametricMode === 'static').length,
    'procedural-parametric': items.filter((i) => i.honestParametricMode === 'procedural-parametric').length,
    'configured-type-catalog': items.filter((i) => i.honestParametricMode === 'configured-type-catalog').length,
  },
  targetCapabilityDemand: patternCounts,
  byReadiness: {
    'pilot-required': items.filter((i) => i.parityReadiness === 'pilot-required').map((i) => i.sourceCode),
    'requires-040-modules': items.filter((i) => i.parityReadiness === 'requires-040-modules').map((i) => i.sourceCode),
    'geometry-and-2d-only': items.filter((i) => i.parityReadiness === 'geometry-and-2d-only').map((i) => i.sourceCode),
  },
};

const manifest = {
  manifestVersion: '1.0.0',
  sourceDirectory: 'library/',
  baselineSchemaVersion: '0.3.0',
  targetSchemaVersion: '0.4.0',
  summary,
  items,
};

fs.mkdirSync(path.dirname(OUT_MANIFEST), { recursive: true });
fs.writeFileSync(OUT_MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

// Markdown loss matrix
const mdLines = [
  '# Legacy RuBIM Inventory & Loss Matrix (BGD 0.3.0 -> 0.4.0)',
  '',
  'Сгенерировано детерминированно скриптом `scripts/audit-legacy-inventory.mjs` из исходных файлов в `library/`.',
  '',
  '## Сводка по 44 legacy-компонентам',
  '',
  '| Метрика | Количество |',
  '|---|---:|',
  `| Всего компонентов | ${summary.totalComponents} |`,
  `| С исходным \`3d.js\` | ${summary.withLegacyJs} |`,
  `| С \`updateState()\` | ${summary.withUpdateState} |`,
  `| С \`tick()\` (анимация) | ${summary.withTick} |`,
  `| С процедурным \`CanvasTexture\` | ${summary.withCanvasTextures} |`,
  `| С 7-сегментным дисплеем | ${summary.withSevenSegment} |`,
  `| С \`interactiveFeatures\` в \`meta.json\` | ${summary.withInteractiveFeatures} |`,
  `| С \`parametric*Spec\` | ${summary.withParametricSpecs} |`,
  `| С \`2d.svg\` | ${summary.with2dSvg} |`,
  `| С \`ugo.svg\` | ${summary.withUgoSvg} |`,
  `| Режим параметрики: \`static\` | ${summary.parametricModes.static} |`,
  `| Режим параметрики: \`procedural-parametric\` | ${summary.parametricModes['procedural-parametric']} |`,
  `| Режим параметрики: \`configured-type-catalog\` | ${summary.parametricModes['configured-type-catalog']} |`,
  '',
  '## Потребность в общих декларативных примитивах BGD 0.4.0',
  '',
  '| Модуль / возможность | Компонентов |',
  '|---|---:|',
  ...Object.entries(patternCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([cap, cnt]) => `| \`${cap}\` | ${cnt} |`),
  '',
  '## Пообъектная таблица потерь и целевых возможностей',
  '',
  '| Компонент | Категория | 3d.js | Конн. | Режим параметрики | Интерактив / Спек | Статус BGD 0.3 → 0.4 | Потери BGD 0.3 | Целевые модули 0.4 |',
  '|---|---|---:|---:|---|---|---|---|---|',
];

for (const it of items) {
  const feats = [...it.interactiveFeatures, ...it.parametricSpecKeys].join(', ') || '—';
  const losses = it.bgd03Losses.join('; ');
  const targets = it.bgd04TargetCapabilities.map((c) => `\`${c}\``).join(', ') || '`geometry`';
  mdLines.push(
    `| \`${it.sourceCode}\` | ${it.categoryPath.split('/')[0]} | ${it.hasLegacyJs ? `${Math.round(it.legacyJsBytes / 1024)}K` : '—'} | ${it.connectorCount} | \`${it.honestParametricMode}\` | ${feats} | \`${it.parityReadiness}\` | ${losses} | ${targets} |`
  );
}

fs.mkdirSync(path.dirname(OUT_MD), { recursive: true });
fs.writeFileSync(OUT_MD, `${mdLines.join('\n')}\n`, 'utf8');

console.log(`Audited ${items.length} legacy components.`);
console.log(`Manifest: ${path.relative(ROOT, OUT_MANIFEST)}`);
console.log(`Matrix:   ${path.relative(ROOT, OUT_MD)}`);
console.log('Summary:', JSON.stringify(summary.parametricModes), 'Demand:', JSON.stringify(patternCounts));
