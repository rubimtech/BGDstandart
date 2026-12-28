import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const FIXTURES_PATH = path.join(ROOT, 'tests', 'fixtures', 'freecad-conformance-fixtures.json');
const OUT_PATH = path.join(ROOT, 'reports', 'cad-conformance-status.json');

function probeBinary(cmd, args = ['--version']) {
  try {
    const out = execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], timeout: 4000 }).toString('utf8').trim();
    return { available: true, version: out.split('\n')[0] };
  } catch {
    return { available: false, version: null };
  }
}

const freecad = probeBinary('freecadcmd', ['--version']);
const python = probeBinary('python', ['--version']).available
  ? probeBinary('python', ['--version'])
  : probeBinary('python3', ['--version']);

const fixturesPack = JSON.parse(fs.readFileSync(FIXTURES_PATH, 'utf8'));

const report = {
  generatedAt: new Date().toISOString(),
  contractVersion: '1.0.0',
  targetStage: 'Stage 04',
  environment: {
    freecadcmd: freecad,
    python,
    cadQuery: { available: false, note: 'Not probed without Python' },
    build123d: { available: false, note: 'Not probed without Python' },
  },
  overallStatus: freecad.available ? 'ready-for-stage04-runner' : 'blocked',
  blockerReason: freecad.available
    ? null
    : 'FreeCAD / Python / CadQuery / build123d are not installed in this environment. No native BRep/STEP execution was performed or claimed.',
  fixturesCount: fixturesPack.fixtures.length,
  fixtures: fixturesPack.fixtures.map((f) => ({
    id: f.id,
    operation: f.operation,
    catalogPath: f.catalogPath,
    webMeshVerified: 'see tests/conformance/geometry.test.ts',
    nativeBrepStatus: freecad.available ? 'pending-execution' : 'blocked',
  })),
};

fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
fs.writeFileSync(OUT_PATH, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(`CAD conformance contract report written: ${OUT_PATH} (status=${report.overallStatus})`);
