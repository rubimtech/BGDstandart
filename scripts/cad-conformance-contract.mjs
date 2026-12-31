import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const fixturesPath = 'tests/fixtures/freecad-conformance-fixtures.json';
const fixtures = JSON.parse(await fs.readFile(fixturesPath, 'utf8')).fixtures;
const exactFixtures = fixtures.filter((entry) => entry.exactReference);
const python = process.env.BGD_FREECAD_PYTHON || 'python';
const baseline = spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', windowsHide: true });
const report = {
  taskId: 'BGD-027-04',
  baselineSha: baseline.status === 0 ? baseline.stdout.trim() : null,
  target: 'FreeCAD Part / OCCT exact reference',
  runtime: null,
  fixturesPath,
  fixtures: [],
  overallStatus: 'blocked',
  nativeBrepStatus: 'blocked',
  cases: [],
  pendingFixtures: fixtures.filter((entry) => !entry.exactReference).map((entry) => entry.id),
};

function prepareRevolution(ir, revolve, expected) {
  const { typeId, outerDiameterMm, shoulderDiameterMm, boreDiameterMm, flangeHeightMm, heightMm } = expected;
  if (revolve?.op !== 'revolve' || revolve.angleDeg !== 360
    || revolve.axisOrigin.some((value) => value !== 0) || revolve.axisDirection.join(',') !== '0,0,1') {
    throw new Error(`${typeId}: reference is limited to one full revolution about the Z axis at the origin`);
  }
  const profile = ir.profiles[revolve.profileId];
  const segments = profile.analyticSegments;
  if (!segments?.length || profile.holes.length || segments.some((segment) => segment.kind !== 'line')) {
    throw new Error(`${typeId}: reference requires a closed analytic line contour with no separate holes`);
  }
  const contour = [segments[0].from, ...segments.map((segment) => segment.to)];
  const sectionArea = (diameter) => Math.PI * (diameter ** 2 - boreDiameterMm ** 2) / 4;
  return {
    kernelInput: { operation: 'revolve', contour, heightMm },
    boundsMm: [outerDiameterMm, outerDiameterMm, heightMm],
    volumeMm3: sectionArea(outerDiameterMm) * flangeHeightMm + sectionArea(shoulderDiameterMm) * (heightMm - flangeHeightMm),
  };
}

function prepareLoft(ir, loft, expected) {
  const { typeId, inletDiameterMm, outletDiameterMm, wallThicknessMm, heightMm } = expected;
  if (loft?.op !== 'loft' || !loft.closed || !loft.ruled || loft.sections.length !== 2) {
    throw new Error(`${typeId}: reference requires a closed ruled loft between two sections`);
  }
  const sections = loft.sections.map(({ profileId, origin, normal, rotationDeg }) => {
    const profile = ir.profiles[profileId];
    const bore = profile.holes[0];
    if (profile.kind !== 'circle' || !profile.analytic?.radius || profile.holes.length !== 1
      || bore.kind !== 'circle' || !bore.radius || bore.center.join(',') !== '0,0'
      || origin[0] !== 0 || origin[1] !== 0 || normal.join(',') !== '0,0,1' || rotationDeg !== 0) {
      throw new Error(`${typeId}: reference requires concentric circular sections normal to Z`);
    }
    return { z: origin[2], outerRadius: profile.analytic.radius, innerRadius: bore.radius };
  });
  const frustumVolume = (r1, r2) => Math.PI * heightMm * (r1 ** 2 + r1 * r2 + r2 ** 2) / 3;
  const inletR = inletDiameterMm / 2;
  const outletR = outletDiameterMm / 2;
  const diameter = Math.max(inletDiameterMm, outletDiameterMm);
  return {
    kernelInput: { operation: 'loft', sections, heightMm },
    boundsMm: [diameter, diameter, heightMm],
    volumeMm3: frustumVolume(inletR, outletR) - frustumVolume(inletR - wallThicknessMm, outletR - wallThicknessMm),
  };
}

function prepareFlange(ir, cut, expected) {
  const { typeId, outerDiameterMm, boreDiameterMm, heightMm, boltHoleDiameterMm, boltCount, pitchRadiusMm } = expected;
  const disc = ir.nodeMap[cut?.target];
  const pattern = ir.nodeMap[cut?.tool];
  const placedHole = ir.nodeMap[pattern?.source];
  const hole = ir.nodeMap[placedHole?.source];
  if (cut?.op !== 'subtract' || disc?.op !== 'extrude' || pattern?.op !== 'circularPattern'
    || pattern.totalAngleDeg !== 360 || pattern.includeEnd
    || pattern.axisOrigin.join(',') !== '0,0,0' || pattern.axisDirection.join(',') !== '0,0,1'
    || placedHole?.op !== 'translate' || hole?.op !== 'cylinder') {
    throw new Error(`${typeId}: reference requires an extruded ring cut by a full circular pattern of translated cylinders`);
  }
  const profile = ir.profiles[disc.profileId];
  const bore = profile.holes[0];
  if (profile.kind !== 'circle' || !profile.analytic?.radius || profile.holes.length !== 1
    || bore.kind !== 'circle' || !bore.radius || bore.center.join(',') !== '0,0') {
    throw new Error(`${typeId}: reference requires one concentric circular bore`);
  }
  const expectedBoltAxes = Array.from({ length: boltCount }, (_, index) => {
    const angle = 2 * Math.PI * index / boltCount;
    return [pitchRadiusMm * Math.cos(angle), pitchRadiusMm * Math.sin(angle)];
  });
  return {
    kernelInput: {
      operation: 'flange', heightMm,
      disc: { radius: profile.analytic.radius, boreRadius: bore.radius, height: disc.height },
      boltHole: { offset: placedHole.offset, radius: hole.radius, height: hole.height, count: pattern.count },
      expectedBoltAxes,
    },
    boundsMm: [outerDiameterMm, outerDiameterMm, heightMm],
    volumeMm3: Math.PI / 4 * (outerDiameterMm ** 2 - boreDiameterMm ** 2 - boltCount * boltHoleDiameterMm ** 2) * heightMm,
  };
}

const builders = {
  'mech-concentric-bushing': { prepare: prepareRevolution, perturb: { BoreD: 22 } },
  'mech-bolted-flange': { prepare: prepareFlange, perturb: { BoltHoleD: 10 } },
  'mech-concentric-reducer': { prepare: prepareLoft, perturb: { WallThickness: 2.5 } },
};

function prepareCase(compileBgd, document, builder, fixture, expected, overrides = {}) {
  const { typeId } = expected;
  const compiled = compileBgd(document, { typeId, overrides });
  if (!compiled.ok) throw new Error(`${typeId} compilation failed: ${JSON.stringify(compiled.diagnostics)}`);
  const { ir } = compiled;
  if (ir.outputs.length !== 1) throw new Error(`${typeId}: reference requires a single output`);
  return {
    fixtureId: fixture.id,
    typeId,
    overrides,
    expectMismatch: Object.keys(overrides).length > 0,
    irVersion: ir.irVersion,
    irHash: ir.hash,
    ...builder.prepare(ir, ir.nodeMap[ir.outputs[0]], expected),
  };
}

const vite = await createServer({ configFile: false, resolve: { tsconfigPaths: true }, server: { middlewareMode: true, watch: null, ws: false } });
const inputs = [];
try {
  const { compileBgd } = await vite.ssrLoadModule('/packages/core/src/index.ts');
  for (const fixture of exactFixtures) {
    const { cases, lengthToleranceMm, relativeVolumeTolerance } = fixture.exactReference;
    const sourceBytes = await fs.readFile(fixture.catalogPath);
    const document = JSON.parse(sourceBytes.toString('utf8'));
    const builder = builders[fixture.id];
    if (!builder) throw new Error(`Missing exact reference mapping for ${fixture.id}`);
    report.fixtures.push({
      id: fixture.id,
      catalogPath: fixture.catalogPath,
      sourceSha256: createHash('sha256').update(sourceBytes).digest('hex'),
      schemaVersion: document.schemaVersion,
      tolerances: { lengthToleranceMm, relativeVolumeTolerance },
    });
    for (const entry of cases) inputs.push(prepareCase(compileBgd, document, builder, fixture, entry));
    inputs.push(prepareCase(compileBgd, document, builder, fixture, cases[0], builder.perturb));
  }
} finally {
  await vite.close();
}

const runner = fileURLToPath(new URL('./cad-reference-freecad.py', import.meta.url));
const run = spawnSync(python, ['-B', runner], {
  input: JSON.stringify(inputs.map(({ kernelInput }) => kernelInput)),
  encoding: 'utf8',
  timeout: 30_000,
  maxBuffer: 1024 * 1024,
  windowsHide: true,
});

if (run.error?.code === 'ENOENT') {
  report.blocker = 'Python executable unavailable. Set BGD_FREECAD_PYTHON to the interpreter that can import FreeCAD and Part.';
} else if (run.error || run.status !== 0) {
  throw new Error(`FreeCAD reference execution failed: ${run.error?.message ?? run.stderr}`);
} else {
  const result = JSON.parse(run.stdout);
  if (result.blocker) {
    report.blocker = result.blocker;
  } else {
    if (result.measurements.length !== inputs.length) throw new Error('FreeCAD returned an incomplete measurement set');
    report.runtime = { ...result.runtime, platform: process.platform, architecture: process.arch, node: process.version };
    report.cases = inputs.map(({ kernelInput, ...input }, index) => {
      const { lengthToleranceMm, relativeVolumeTolerance } = report.fixtures.find((fixture) => fixture.id === input.fixtureId).tolerances;
      const actual = result.measurements[index];
      const boundsDeltaMm = actual.boundsMm.map((value, axis) => value - input.boundsMm[axis]);
      const volumeDeltaMm3 = actual.volumeMm3 - input.volumeMm3;
      const checks = {
        validSolid: actual.valid && actual.solids === 1,
        bounds: boundsDeltaMm.every((value) => Math.abs(value) <= lengthToleranceMm),
        volume: Math.abs(volumeDeltaMm3) / input.volumeMm3 <= relativeVolumeTolerance,
        openBore: actual.axisIntersectionLengthMm <= lengthToleranceMm,
        ...(kernelInput.expectedBoltAxes ? {
          openBoltHoles: actual.boltAxisIntersectionLengthsMm.length === kernelInput.expectedBoltAxes.length
            && actual.boltAxisIntersectionLengthsMm.every((length) => length <= lengthToleranceMm),
        } : {}),
      };
      const passed = checks.validSolid && checks.bounds && checks.openBore && checks.openBoltHoles !== false
        && checks.volume === !input.expectMismatch;
      return { ...input, actual, boundsDeltaMm, volumeDeltaMm3, checks, status: passed ? 'pass' : 'fail' };
    });
    report.nativeBrepStatus = report.cases.every((entry) => entry.status === 'pass') ? 'pass' : 'fail';
    report.overallStatus = report.nativeBrepStatus === 'pass' && report.pendingFixtures.length > 0
      ? 'partial'
      : report.nativeBrepStatus;
  }
}

const output = `${JSON.stringify(report, null, 2)}\n`;
if (process.argv[2]) await fs.writeFile(process.argv[2], output, 'utf8');
process.stdout.write(output);
process.exitCode = report.nativeBrepStatus === 'blocked' ? 2 : report.nativeBrepStatus === 'fail' ? 1 : 0;
