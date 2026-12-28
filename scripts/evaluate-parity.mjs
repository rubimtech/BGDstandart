import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = process.cwd();
const INVENTORY_PATH = path.join(ROOT, 'catalog', 'legacy-inventory.manifest.json');
const LEGACY_DIR = path.join(ROOT, 'catalog', 'legacy');
const PARITY_OUT = path.join(ROOT, 'catalog', 'parity-report.json');
const MATRIX_MD_OUT = path.join(ROOT, 'docs', 'legacy-loss-matrix.md');

const inventory = JSON.parse(fs.readFileSync(INVENTORY_PATH, 'utf8'));

function countLegacyConnectors(entry) {
  return entry.connectorCount ?? 0;
}

function readLegacyDimensionsFromLibrary(sourceCode) {
  const libDir = path.join(ROOT, 'library');
  if (!fs.existsSync(libDir)) return null;
  try {
    for (const cat of fs.readdirSync(libDir)) {
      const metaPath = path.join(libDir, cat, sourceCode, 'meta.json');
      if (!fs.existsSync(metaPath)) continue;
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      if (meta?.dimensionsMm) {
        return {
          width: Number(meta.dimensionsMm.width ?? 0),
          height: Number(meta.dimensionsMm.height ?? 0),
          depth: Number(meta.dimensionsMm.depth ?? 0),
        };
      }
    }
  } catch {
    return null;
  }
  return null;
}

function computeDocApproxDimensions(doc, entry) {
  const p = doc.parameters ?? {};
  const w = typeof p.LengthMm?.default === 'number' ? p.LengthMm.default : typeof p.W?.default === 'number' ? p.W.default : entry.dimensionsMm?.width ?? null;
  const h = typeof p.HeightMm?.default === 'number' ? p.HeightMm.default : typeof p.H?.default === 'number' ? p.H.default : entry.dimensionsMm?.height ?? null;
  const d = typeof p.DepthMm?.default === 'number' ? p.DepthMm.default : typeof p.D?.default === 'number' ? p.D.default : entry.dimensionsMm?.depth ?? null;
  if (w === null || h === null || d === null) return null;
  return { width: Number(w), height: Number(h), depth: Number(d) };
}

const items = [];
for (const entry of inventory.items) {
  const filePath = path.join(LEGACY_DIR, `${entry.bgdId}.bgd.json`);
  if (!fs.existsSync(filePath)) {
    items.push({
      sourceCode: entry.sourceCode,
      bgdId: entry.bgdId,
      schemaVersion: null,
      parityStatus: 'blocked',
      knownLosses: ['Missing migrated BGD JSON document'],
      acceptedCosmeticDeltas: [],
      subsystems: {
        geometry: 'unverified',
        parametrics: 'unverified',
        ports: 'unverified',
        views2dUgo: 'unverified',
        behaviorDisplaysFlows: 'unverified',
        visualFidelity: 'unverified',
        ui: 'unverified',
      },
    });
    continue;
  }

  const raw = fs.readFileSync(filePath, 'utf8');
  const doc = JSON.parse(raw);
  const sha256 = crypto.createHash('sha256').update(raw).digest('hex');
  const knownLosses = [...(doc.provenance?.knownLosses ?? [])];
  const acceptedCosmeticDeltas = [];

  const isProceduralSource = entry.honestParametricMode !== 'static';
  const isProceduralTarget =
    doc.object?.parametricMode === 'procedural-parametric' ||
    doc.object?.parametricMode === 'configured-type-catalog';

  const hasViews2d = Boolean(doc.views2d?.front?.primitives?.length);
  const hasSymbol = Boolean(doc.symbols?.gost?.primitives?.length);
  const hasBehavior = Boolean(doc.behavior);
  const hasDisplays = (doc.displays?.length ?? 0) > 0;
  const hasFlows = (doc.flows?.length ?? 0) > 0;
  const hasUi = Boolean(doc.configurationUI);
  const legacyConnCount = countLegacyConnectors(entry);
  const bgdConnCount = (doc.connectors ?? []).length;

  const needsDynamicBehavior = entry.interactiveFeatures.length > 0 && !isProceduralSource;
  const hasCanvasLoss = knownLosses.some((l) => /CanvasTexture|typography|simplified/i.test(l));
  const hasConnectorLoss = knownLosses.some((l) => /connector/i.test(l));

  // Evaluate 7 objective subsystems
  const geometry = knownLosses.some((l) => /geometry|approximated/i.test(l)) ? 'partial' : 'within-tolerance';
  const parametrics = isProceduralSource
    ? isProceduralTarget
      ? 'within-tolerance'
      : 'partial'
    : 'not-applicable';
  const ports = hasConnectorLoss
    ? 'partial'
    : isProceduralTarget && bgdConnCount > 0
      ? 'within-tolerance'
      : bgdConnCount === legacyConnCount
        ? 'equivalent'
        : bgdConnCount > 0
          ? 'within-tolerance'
          : legacyConnCount === 0
            ? 'not-applicable'
            : 'partial';
  const views2dUgo = hasViews2d && hasSymbol ? 'equivalent' : hasViews2d || hasSymbol ? 'partial' : 'unverified';
  const behaviorDisplaysFlows = needsDynamicBehavior
    ? hasBehavior && (!entry.jsPatterns?.hasCanvasTextures || hasDisplays)
      ? 'within-tolerance'
      : 'partial'
    : hasFlows || hasBehavior || hasDisplays
      ? 'within-tolerance'
      : 'not-applicable';
  const visualFidelity = hasCanvasLoss ? 'partial' : 'within-tolerance';
  const ui = isProceduralSource || needsDynamicBehavior ? (hasUi ? 'within-tolerance' : 'partial') : 'not-applicable';

  const subsystems = {
    geometry,
    parametrics,
    ports,
    views2dUgo,
    behaviorDisplaysFlows,
    visualFidelity,
    ui,
  };

  // STRICT A02 RULE:
  // `full-parity` ONLY when knownLosses is EMPTY AND zero applicable subsystems are partial/unsupported/unverified.
  const statuses = Object.values(subsystems);
  const hasBlockingSubsystem = statuses.some(
    (s) => s === 'partial' || s === 'unsupported' || s === 'unverified'
  );
  const parityStatus = knownLosses.length === 0 && !hasBlockingSubsystem ? 'full-parity' : 'partial-parity';

  const legacyDims = readLegacyDimensionsFromLibrary(entry.sourceCode) ?? entry.dimensionsMm ?? null;
  const bgdApproxDims = computeDocApproxDimensions(doc, entry);
  const boundsDeltaMm =
    legacyDims && bgdApproxDims
      ? {
          dx: +(bgdApproxDims.width - legacyDims.width).toFixed(2),
          dy: +(bgdApproxDims.depth - legacyDims.depth).toFixed(2),
          dz: +(bgdApproxDims.height - legacyDims.height).toFixed(2),
        }
      : null;

  items.push({
    sourceCode: entry.sourceCode,
    bgdId: entry.bgdId,
    sourceHashes: entry.sourceHashes,
    schemaVersion: doc.schemaVersion,
    revision: doc.object?.revision ?? 'r1',
    parametricMode: doc.object?.parametricMode ?? 'static',
    parityStatus,
    hasBehavior,
    hasDisplays,
    hasFlows,
    hasKinematics: (doc.kinematics?.length ?? 0) > 0,
    hasConfigurationUI: hasUi,
    typesCount: (doc.types ?? []).length,
    connectorCount: { legacy: legacyConnCount, bgd: bgdConnCount, delta: bgdConnCount - legacyConnCount },
    dimensionsMm: legacyDims,
    boundsDeltaMm,
    subsystems,
    knownLosses,
    acceptedCosmeticDeltas,
    sha256,
  });
}

const summary = {
  total: items.length,
  fullParity: items.filter((i) => i.parityStatus === 'full-parity').length,
  partialParity: items.filter((i) => i.parityStatus === 'partial-parity').length,
  blocked: items.filter((i) => i.parityStatus === 'blocked').length,
  contradictoryFullParityWithLosses: items.filter(
    (i) => i.parityStatus === 'full-parity' && (i.knownLosses?.length ?? 0) > 0
  ).length,
  withBehavior: items.filter((i) => i.hasBehavior).length,
  withDisplays: items.filter((i) => i.hasDisplays).length,
  withFlows: items.filter((i) => i.hasFlows).length,
  withConfigurationUI: items.filter((i) => i.hasConfigurationUI).length,
  proceduralOrConfigured: items.filter(
    (i) => i.parametricMode === 'procedural-parametric' || i.parametricMode === 'configured-type-catalog'
  ).length,
  schema050Count: items.filter((i) => i.schemaVersion === '0.5.0').length,
};

const report = {
  reportVersion: '2.0.0',
  generatedBy: 'scripts/evaluate-parity.mjs',
  ruleA02: 'full-parity requires knownLosses.length === 0 and zero partial/unsupported/unverified subsystems',
  summary,
  items,
};

fs.writeFileSync(PARITY_OUT, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

// Also write readable Markdown matrix
const mdLines = [
  '# Legacy Loss Matrix & Per-Subsystem Parity (v2.0.0 — Stage 02.6)',
  '',
  `Total legacy components: **${summary.total}** | \`full-parity\`: **${summary.fullParity}** | \`partial-parity\`: **${summary.partialParity}** | \`blocked\`: **${summary.blocked}** | Contradictory \`full-parity\` w/ losses: **${summary.contradictoryFullParityWithLosses}** (strict rule A02 enforced).`,
  `Procedural / configured-type-catalog in BGD \`0.5.0\`: **${summary.proceduralOrConfigured}** / 10.`,
  '',
  '| Source Code | Ver | Mode | Status | Geom | Param | Ports | 2D/UGO | Dyn/Disp | Visual | UI | Known Losses |',
  '|---|---|---|---|---|---|---|---|---|---|---|---|',
];
for (const it of items) {
  const s = it.subsystems;
  const loss = it.knownLosses.length > 0 ? it.knownLosses.join('; ').replace(/\|/g, '/') : '—';
  mdLines.push(
    `| \`${it.sourceCode}\` | ${it.schemaVersion} | \`${it.parametricMode}\` | \`${it.parityStatus}\` | ${s.geometry} | ${s.parametrics} | ${s.ports} | ${s.views2dUgo} | ${s.behaviorDisplaysFlows} | ${s.visualFidelity} | ${s.ui} | ${loss} |`
  );
}
fs.writeFileSync(MATRIX_MD_OUT, `${mdLines.join('\n')}\n`, 'utf8');

console.log('Evaluated objective parity v2.0.0:', JSON.stringify(summary));
