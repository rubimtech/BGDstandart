import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createServer } from 'vite';

const root = process.cwd();
const reportPath = 'catalog/parity-report.json';
const matrixPath = 'docs/legacy-loss-matrix.md';
const checkOnly = process.argv.includes('--check');

async function readJson(relativePath) {
  try {
    const bytes = await fs.readFile(path.join(root, relativePath));
    return { data: JSON.parse(bytes.toString('utf8')), sha256: createHash('sha256').update(bytes).digest('hex') };
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw new Error(`Cannot read JSON reference ${relativePath}`, { cause: error });
  }
}

const inventory = await readJson('catalog/legacy-inventory.manifest.json');
if (!inventory) throw new Error('Missing legacy inventory manifest');

const vite = await createServer({
  configFile: false,
  resolve: { tsconfigPaths: true },
  server: { middlewareMode: true, watch: null, ws: false },
});

let measurements;
let items;
try {
  measurements = await vite.ssrLoadModule('/scripts/legacy-parity-measurements.ts');
  items = [];
  for (const entry of inventory.data.items) {
    items.push(await evaluate(entry));
  }
} finally {
  await vite.close();
}

async function evaluate(entry) {
  const { sourceCode, bgdId, sourceHashes } = entry;
  const documentPath = `catalog/legacy/${bgdId}.bgd.json`;
  const sourceGeometryPath = `library/${entry.categoryPath}/3d.json`;
  const sourcePortsPath = `library/${entry.categoryPath}/connectors.json`;
  const [document, sourceGeometry, sourcePorts] = await Promise.all([
    readJson(documentPath), readJson(sourceGeometryPath), readJson(sourcePortsPath),
  ]);
  const doc = document?.data;
  const parametricMode = doc?.object?.parametricMode ?? 'static';
  const comparable = entry.honestParametricMode === 'static' && parametricMode === 'static';
  const target = doc ? measurements.measureBgdSnapshot(doc, comparable && Boolean(sourceGeometry)) : null;
  const sourceSize = comparable && sourceGeometry ? measurements.measureLegacySnapshotBounds(sourceGeometry.data) : null;
  const bounds = measurements.compareSnapshotBounds(sourceSize, target?.boundsMm ?? null);
  const sourceConnectors = Array.isArray(sourcePorts?.data) ? sourcePorts.data : sourcePorts?.data?.connectors;
  const legacyCount = comparable && Array.isArray(sourceConnectors) ? sourceConnectors.length : null;
  const targetCount = target?.connectorCount ?? null;
  const countDelta = legacyCount !== null && targetCount !== null ? targetCount - legacyCount : null;
  const countStatus = countDelta === null ? 'unverified' : countDelta === 0 ? 'equivalent' : 'partial';
  const knownLosses = doc?.provenance?.knownLosses ?? [];
  const boundsDeltaMm = bounds.deltaMm ? { dx: bounds.deltaMm[0], dy: bounds.deltaMm[1], dz: bounds.deltaMm[2] } : null;
  const limitations = [];
  if (!doc) limitations.push('BGD document is missing.');
  if (target && !target.irHash) limitations.push('BGD document failed compilation.');
  if (!comparable) limitations.push('No matched source/BGD configuration has been established.');
  if (comparable && !sourceSize) limitations.push('Source snapshot has no measurable supported geometry.');
  if (comparable && legacyCount === null) limitations.push('Source snapshot has no usable connector list.');
  if (comparable && !bounds.actualMm) limitations.push('Target snapshot has no measured geometry.');

  // Matching extents and counts are only individual checks. The remaining subsystem criteria need evidence.
  const subsystems = {
    geometry: bounds.status === 'partial' ? 'partial' : 'unverified',
    parametrics: 'unverified',
    ports: countStatus === 'partial' ? 'partial' : 'unverified',
    views2dUgo: 'unverified',
    behaviorDisplaysFlows: 'unverified',
    visualFidelity: 'unverified',
    ui: 'unverified',
  };
  let parityStatus = 'unverified';
  if (!target?.irHash) parityStatus = 'blocked';
  else if (knownLosses.length || Object.values(subsystems).includes('partial')) parityStatus = 'partial-parity';

  return {
    sourceCode,
    bgdId,
    sourceHashes,
    schemaVersion: doc?.schemaVersion ?? null,
    revision: doc?.object?.revision ?? null,
    parametricMode,
    parityStatus,
    hasBehavior: Boolean(doc?.behavior),
    hasDisplays: Boolean(doc?.displays?.length),
    hasFlows: Boolean(doc?.flows?.length),
    hasKinematics: Boolean(doc?.kinematics?.length),
    hasConfigurationUI: Boolean(doc?.configurationUI),
    typesCount: doc?.types?.length ?? 0,
    connectorCount: { legacy: legacyCount, bgd: targetCount, delta: countDelta },
    dimensionsMm: entry.dimensionsMm ?? null,
    boundsDeltaMm,
    subsystems,
    knownLosses,
    acceptedCosmeticDeltas: [],
    sha256: document?.sha256 ?? null,
    evidence: {
      targetPath: documentPath,
      irVersion: target?.irVersion ?? null,
      irHash: target?.irHash ?? null,
      sourceGeometry: { path: sourceGeometryPath, sha256: sourceGeometry?.sha256 ?? null },
      sourcePorts: { path: sourcePortsPath, sha256: sourcePorts?.sha256 ?? null },
      snapshotBounds: bounds,
      activeConnectorCountStatus: countStatus,
      diagnostics: target?.diagnostics ?? [],
      limitations,
    },
  };
}

const summary = {
  total: items.length,
  fullParity: items.filter((item) => item.parityStatus === 'full-parity').length,
  partialParity: items.filter((item) => item.parityStatus === 'partial-parity').length,
  unverified: items.filter((item) => item.parityStatus === 'unverified').length,
  blocked: items.filter((item) => item.parityStatus === 'blocked').length,
  contradictoryFullParityWithLosses: items.filter((item) => item.parityStatus === 'full-parity' && item.knownLosses.length).length,
  boundsCompared: items.filter((item) => item.boundsDeltaMm !== null).length,
  boundsOutsideTolerance: items.filter((item) => item.evidence.snapshotBounds.status === 'partial').length,
  activeConnectorCountsCompared: items.filter((item) => item.connectorCount.delta !== null).length,
  activeConnectorCountsMismatched: items.filter((item) => item.evidence.activeConnectorCountStatus === 'partial').length,
  withBehavior: items.filter((item) => item.hasBehavior).length,
  withDisplays: items.filter((item) => item.hasDisplays).length,
  withFlows: items.filter((item) => item.hasFlows).length,
  withConfigurationUI: items.filter((item) => item.hasConfigurationUI).length,
  proceduralOrConfigured: items.filter((item) => item.parametricMode !== 'static').length,
  schema050Count: items.filter((item) => item.schemaVersion === '0.5.0').length,
  schema060Count: items.filter((item) => item.schemaVersion === '0.6.0').length,
};

const report = {
  reportVersion: '2.0.0',
  generatedBy: 'scripts/evaluate-parity.mjs',
  ruleA02: 'full-parity requires independently verified applicable subsystems and no known losses',
  evidencePolicy: {
    taskId: 'BGD-027-02',
    scenario: 'Static 3d.json and connectors.json snapshot, BGD default configuration without overrides',
    bounds: { units: 'mm', toleranceMm: measurements.SNAPSHOT_BOUNDS_TOLERANCE_MM, toleranceRule: 'Stage 02.6 legacy mesh extent tolerance per axis', coordinateMapping: 'RuBIM extent order X, depth, height → BGD X, Y, Z' },
    ports: 'Count only, exact equality, source connector records vs active compiled BGD IR connectors',
    runtime: measurements.SNAPSHOT_RUNTIME,
  },
  summary,
  items,
};

const matrix = [
  '# Legacy Parity Evidence — Stage 02.7',
  '',
  `**${summary.total} objects**. Full parity: **${summary.fullParity}**. Partial: **${summary.partialParity}**. Unverified: **${summary.unverified}**. Blocked: **${summary.blocked}**.`,
  '',
  `Static snapshots: **${summary.boundsCompared}** extent comparisons (${summary.boundsOutsideTolerance} outside the ${measurements.SNAPSHOT_BOUNDS_TOLERANCE_MM} mm per-axis tolerance) and **${summary.activeConnectorCountsCompared}** active connector count comparisons (${summary.activeConnectorCountsMismatched} mismatches).`,
  '',
  'Extents come from meshes built by the RuBIM JSON renderer and the BGD Three adapter. Matching extents leave topology and placement open. Matching counts leave connector identities, poses and interfaces open. Parametric defaults need an explicitly matched reference configuration. Other subsystems require their own measurements.',
  '',
  'Run `node scripts/evaluate-parity.mjs` to regenerate the matrix and `catalog/parity-report.json`. The `--check` option verifies both artifacts against current inputs.',
  '',
  '| Source | Schema | Overall | Extent check | Connector count check | Known losses |',
  '|---|---|---|---|---|---|',
  ...items.map((item) => {
    const losses = item.knownLosses.map((loss) => loss.replaceAll('|', '\\|')).join(', ') || '—';
    return `| \`${item.sourceCode}\` | ${item.schemaVersion ?? '—'} | ${item.parityStatus} | ${item.evidence.snapshotBounds.status} | ${item.evidence.activeConnectorCountStatus} | ${losses} |`;
  }),
  '',
].join('\n');

for (const [file, contents] of [[reportPath, `${JSON.stringify(report, null, 2)}\n`], [matrixPath, matrix]]) {
  if (checkOnly) {
    if (await fs.readFile(file, 'utf8') !== contents) {
      console.error(`${file} is stale. Run node scripts/evaluate-parity.mjs.`);
      process.exitCode = 1;
    }
  } else {
    await fs.writeFile(file, contents, 'utf8');
  }
}
console.log(JSON.stringify(summary));
