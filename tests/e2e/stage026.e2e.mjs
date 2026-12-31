import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';

const ROOT = process.cwd();
const SCREENSHOT_DIR = path.join(ROOT, 'reports', 'screenshots', 'stage-02-6');
const TRACE_PATH = path.join(ROOT, 'reports', 'stage-02-6-e2e-trace.zip');
const REPORT_OUT = path.join(ROOT, 'reports', 'stage-02-6-e2e.json');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 3026;
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

function findBrowserExecutable() {
  const envExe = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  if (envExe && fs.existsSync(envExe)) return envExe;

  try {
    const pwExe = chromium.executablePath();
    if (pwExe && fs.existsSync(pwExe)) return pwExe;
  } catch {
    // ignore if Playwright browser not installed yet
  }

  const localAppData = process.env.LOCALAPPDATA || '';
  const candidates = [
    path.join(localAppData, 'ms-playwright', 'chromium-1255', 'chrome-win64', 'chrome.exe'),
    path.join(localAppData, 'ms-playwright', 'chromium-1248', 'chrome-win64', 'chrome.exe'),
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ];
  return candidates.find((p) => p && fs.existsSync(p)) || null;
}

async function waitForServer(url, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok || res.status === 404) return;
    } catch {
      // keep polling
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out waiting for server at ${url}`);
}

function assert(cond, msg) {
  if (!cond) throw new Error(`E2E ASSERTION FAILED: ${msg}`);
}

async function main() {
  const exe = findBrowserExecutable();
  if (!exe) {
    throw new Error('No Chromium/Chrome executable found. Set PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH or run playwright-core install chromium.');
  }

  const port = await getFreePort();
  const BASE_URL = `http://127.0.0.1:${port}`;
  console.log('Using browser:', exe, 'port:', port);

  const server = spawn(
    process.execPath,
    [path.join(ROOT, 'node_modules', 'next', 'dist', 'bin', 'next'), 'start', '-p', String(port), '-H', '127.0.0.1'],
    {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, NODE_ENV: 'production' },
    }
  );
  server.stderr.on('data', (d) => process.stderr.write(`[next stderr] ${d}`));

  let browser;
  let context;
  let failed = false;
  const results = [];
  const pageErrors = [];
  const consoleErrors = [];
  const requests = [];

  try {
    await waitForServer(`${BASE_URL}/api/catalog/root`);
    browser = await chromium.launch({
      executablePath: exe,
      headless: true,
      args: [
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-webgl',
        '--ignore-gpu-blocklist',
        '--no-sandbox',
        '--disable-dev-shm-usage',
      ],
    });

    context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.tracing.start({ screenshots: true, snapshots: true });
    const page = await context.newPage();

    page.on('request', (req) => requests.push(req.url()));
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // 1. Cold start lazy catalog check
    requests.length = 0;
    const coldRes = await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    assert(coldRes && coldRes.status() === 200, 'Cold start / HTTP 200');
    const html = await page.content();
    assert(!html.includes('prof_housing_1'), 'Cold start HTML must not embed full geometry');
    assert(requests.filter((u) => u.includes('/api/catalog/objects/')).length === 0, 'Cold start must fetch zero objects');
    results.push({ step: '1. Cold start lazy check', status: 'passed', reqCount: requests.length });

    // 2. Category expand fetches branch index only
    requests.length = 0;
    await page.click('[data-catalog-category="mechanical-precision"]');
    await page.waitForSelector('[data-catalog-item="mech-valve-flange-assembly"]');
    assert(requests.filter((u) => u.includes('/api/catalog/categories/')).length === 1, 'Expand category fetches 1 branch');
    assert(requests.filter((u) => u.includes('/api/catalog/objects/')).length === 0, 'Expand category fetches 0 objects');
    results.push({ step: '2. Category expand lazy check', status: 'passed' });

    // 3. Metadata search
    requests.length = 0;
    await page.fill('input[type="search"]', 'MRVA');
    await page.waitForSelector('[data-catalog-item="rubim-ekf_mrva_63a"]');
    assert(requests.some((u) => u.includes('/api/catalog/search')), 'Search queries metadata endpoint');
    results.push({ step: '3. Metadata search', status: 'passed' });

    // 4. EKF MRVA 63A scenarios + 2D tab authored-2d + runtimeState sync
    await page.click('[data-catalog-item="rubim-ekf_mrva_63a"]');
    await page.waitForSelector('[data-bgd-behavior-bar]', { timeout: 15000 });
    await page.waitForSelector('canvas', { timeout: 15000 });
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'mrva-normal.png') });

    await page.click('[data-bgd-scenario="overvoltage_fault"]');
    await page.waitForTimeout(350);
    const faultState = await page.getAttribute('[data-bgd-behavior-state]', 'data-bgd-behavior-state');
    assert(faultState === 'fault_overvoltage', `Expected fault_overvoltage, got ${faultState}`);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'mrva-fault.png') });

    // Switch to 2D tab and confirm authored-2d provenance badge & synced runtimeState
    await page.click('button[role="tab"]:has-text("2D")');
    await page.waitForSelector('[data-bgd-vector-source="authored-2d"]');
    const vecState = await page.getAttribute('[data-bgd-vector-state]', 'data-bgd-vector-state');
    assert(vecState === 'fault_overvoltage', `2D tab runtime state out of sync: ${vecState}`);
    await page.click('button[role="tab"]:has-text("3D")');

    await page.click('[data-bgd-scenario="power_off"]');
    await page.waitForTimeout(250);
    assert((await page.getAttribute('[data-bgd-behavior-state]', 'data-bgd-behavior-state')) === 'off', 'Expected off state');
    await page.click('[data-bgd-scenario="normal_operation"]');
    results.push({ step: '4. EKF MRVA 63A FSM + 2D runtimeState sync', status: 'passed' });

    // 5. KSD Slot Diffuser parametric + flow legend
    await page.fill('input[type="search"]', 'Щелевая вентиляционная');
    await page.waitForSelector('[data-catalog-item="rubim-rubim_vent_slot_diffuser_ksd"]');
    await page.click('[data-catalog-item="rubim-rubim_vent_slot_diffuser_ksd"]');
    await page.waitForSelector('[data-bgd-flow-legend]', { timeout: 15000 });
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'ksd-diffuser.png') });
    await page.click('[data-bgd-scenario="exhaust"]');
    await page.waitForTimeout(300);
    assert((await page.locator('[data-bgd-metric="l02"]').count()) === 0, 'L0.2 hidden in exhaust mode');
    results.push({ step: '5. KSD slot diffuser parametric + flows', status: 'passed' });

    // 6. 2-level nested assembly deduplication + rapid switch
    requests.length = 0;
    await page.fill('input[type="search"]', '');
    await page.waitForTimeout(200);
    if ((await page.locator('[data-catalog-item="mech-valve-flange-assembly"]').count()) === 0) {
      await page.click('[data-catalog-category="mechanical-precision"]');
    }
    await page.waitForSelector('[data-catalog-item="mech-valve-flange-assembly"]');
    await page.click('[data-catalog-item="mech-valve-flange-assembly"]');
    await page.waitForTimeout(1400);
    const asmReqs = requests.filter((u) => u.includes('/api/catalog/objects/'));
    const boltReqs = asmReqs.filter((u) => u.includes('mech-hex-bolt-m8'));
    assert(boltReqs.length === 1, `Expected mech-hex-bolt-m8 fetched once, got ${boltReqs.length}`);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'nested-assembly.png') });

    // Check swept elbow & concentric reducer render cleanly
    await page.click('[data-catalog-item="mech-swept-elbow"]');
    await page.waitForTimeout(500);
    await page.click('[data-catalog-item="mech-concentric-reducer"]');
    await page.waitForTimeout(500);
    await page.click('[data-catalog-item="mech-valve-flange-assembly"]');
    await page.waitForTimeout(700);
    assert(page.url().includes('id=mech-valve-flange-assembly'), `Rapid switch ended on ${page.url()}`);
    results.push({ step: '6. 2-level nested assembly dedup + elbow/reducer + rapid switch', status: 'passed', boltReqs: boltReqs.length });

    // 7. Playground Form Designer (edit, reorder, projection drawer incl. renga/object, undo)
    await page.goto(`${BASE_URL}/playground?id=rubim-rubim_vent_slot_diffuser_ksd`, { waitUntil: 'networkidle' });
    await page.click('button:has-text("Form Designer")');
    await page.waitForSelector('[data-bgd-form-designer]', { timeout: 15000 });
    await page.click('[data-designer-toggle-projection]');
    await page.waitForSelector('[data-designer-projection-drawer]');
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'form-designer.png') });
    await page.click('[data-designer-add-tab]');
    await page.waitForTimeout(300);
    // Undo works cleanly
    await page.click('button[title="Отменить (Ctrl+Z)"]');
    await page.waitForTimeout(250);
    results.push({ step: '7. Playground Form Designer + projection drawer + undo', status: 'passed' });

    // 8. /compare synchronized viewports + t=0/1/5s + 2D tab + clock badge
    await page.goto(`${BASE_URL}/compare?id=rubim-ekf_mrva_63a`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-bgd-compare-root]', { timeout: 15000 });
    await page.waitForSelector('[data-compare-footer]', { timeout: 15000 });
    const parity = await page.getAttribute('[data-compare-parity-status]', 'data-compare-parity-status');
    const parityReport = JSON.parse(fs.readFileSync(path.join(ROOT, 'catalog', 'parity-report.json'), 'utf8'));
    const parityEntry = parityReport.items.find((item) => item.bgdId === 'rubim-ekf_mrva_63a');
    assert(parityEntry && parity === parityEntry.parityStatus, `Expected snapshot parity status from the report, got ${parity}`);
    await page.waitForTimeout(900);
    await page.click('[data-compare-time="1"]');
    await page.waitForTimeout(300);
    await page.click('[data-compare-time="5"]');
    await page.waitForTimeout(300);
    const clockMode = await page.getAttribute('[data-compare-legacy-clock]', 'data-compare-legacy-clock');
    assert(clockMode && clockMode !== 'pending', `Expected resolved legacy clock mode, got ${clockMode}`);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'compare-3d.png') });
    await page.click('[data-compare-tab="2d"]');
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'compare-2d.png') });
    results.push({ step: '8. /compare synced t=0/1/5s + 2D + clock badge', status: 'passed', legacyClockMode: clockMode, parity });

    // 9. /embed isolation (no FormDesigner chunk)
    requests.length = 0;
    await page.goto(`${BASE_URL}/embed?id=duct-damper-body`, { waitUntil: 'networkidle' });
    await page.waitForSelector('canvas', { timeout: 15000 });
    assert(requests.filter((u) => u.toLowerCase().includes('formdesigner')).length === 0, '/embed loaded FormDesigner chunk');
    results.push({ step: '9. /embed chunk isolation', status: 'passed' });

    // 10. /integration-demo host bridge
    const demoRes = await page.goto(`${BASE_URL}/integration-demo`, { waitUntil: 'networkidle' });
    assert(demoRes && demoRes.status() === 200, '/integration-demo HTTP 200');
    results.push({ step: '10. /integration-demo host bridge', status: 'passed' });

    await page.goto(`${BASE_URL}/compare?id=rubim-rubim_heating_manifold`, { waitUntil: 'networkidle' });
    const typePicker = page.getByLabel('Типоразмер BGD');
    const footer = page.locator('[data-compare-footer]');
    await footer.getByText(/^14\s*\//).waitFor();
    await typePicker.selectOption('COL-4-UF-L');
    await footer.getByText(/^10\s*\//).waitFor();
    await typePicker.selectOption('COL-8-RAD-R');
    await footer.getByText(/^18\s*\//).waitFor();
    await typePicker.selectOption('');
    await footer.getByText(/^14\s*\//).waitFor();
    results.push({ step: '11. Manifold active connectors rebuild with type selection', status: 'passed' });

    assert(pageErrors.length === 0, `Uncaught page errors: ${pageErrors.join(' | ')}`);
    assert(consoleErrors.length === 0, `Console errors: ${consoleErrors.join(' | ')}`);

    const summary = {
      ok: true,
      generatedAt: new Date().toISOString(),
      browserExecutable: exe,
      nodeVersion: process.version,
      platform: process.platform,
      results,
      pageErrors,
      consoleErrors,
    };
    fs.writeFileSync(REPORT_OUT, `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
    console.log(JSON.stringify(summary, null, 2));
  } catch (err) {
    failed = true;
    const summary = {
      ok: false,
      generatedAt: new Date().toISOString(),
      error: err instanceof Error ? err.message : String(err),
      results,
      pageErrors,
      consoleErrors,
    };
    fs.writeFileSync(REPORT_OUT, `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
    throw err;
  } finally {
    if (context) {
      if (failed) {
        await context.tracing.stop({ path: TRACE_PATH }).catch(() => {});
      } else {
        await context.tracing.stop().catch(() => {});
      }
    }
    await browser?.close().catch(() => {});
    server.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
