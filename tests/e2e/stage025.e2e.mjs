import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';

const ROOT = process.cwd();
const SCREENSHOT_DIR = path.join(ROOT, 'reports', 'screenshots');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const PORT = 3011;
const BASE_URL = `http://127.0.0.1:${PORT}`;

function findBrowserExecutable() {
  const candidates = [
    path.join(process.env.LOCALAPPDATA || '', 'ms-playwright', 'chromium-1255', 'chrome-win64', 'chrome.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'ms-playwright', 'chromium-1248', 'chrome-win64', 'chrome.exe'),
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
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
  if (!cond) {
    throw new Error(`E2E ASSERTION FAILED: ${msg}`);
  }
}

async function main() {
  const exe = findBrowserExecutable();
  if (!exe) {
    throw new Error('No local Chrome/Chromium executable found for Playwright E2E.');
  }
  console.log('Using browser:', exe);

  const server = spawn(process.execPath, [path.join(ROOT, 'node_modules', 'next', 'dist', 'bin', 'next'), 'start', '-p', String(PORT), '-H', '127.0.0.1'], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, NODE_ENV: 'production' },
  });

  server.stderr.on('data', (d) => process.stderr.write(`[next stderr] ${d}`));

  let browser;
  const results = [];

  try {
    await waitForServer(`${BASE_URL}/api/catalog/root`);
    console.log('Production server ready at', BASE_URL);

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

    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    const requests = [];
    const pageErrors = [];
    const consoleErrors = [];

    page.on('request', (req) => requests.push(req.url()));
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // 1. Cold start on /
    requests.length = 0;
    const coldRes = await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    assert(coldRes && coldRes.status() === 200, 'Cold start / returned HTTP 200');
    const html = await page.content();
    const htmlBytes = Buffer.byteLength(html, 'utf8');
    assert(!html.includes('prof_housing_1'), 'Cold start HTML must NOT embed full BGD geometry');
    const coldObjReqs = requests.filter((u) => u.includes('/api/catalog/objects/'));
    assert(coldObjReqs.length === 0, `Cold start fetched full object(s): ${coldObjReqs.join(', ')}`);
    const rootIdxRes = await fetch(`${BASE_URL}/api/catalog/root`);
    const rootIdxBytes = Buffer.byteLength(await rootIdxRes.text(), 'utf8');
    results.push({
      step: '1. Cold start lazy check',
      status: 'passed',
      detail: `html=${htmlBytes}B, rootIndex=${rootIdxBytes}B, object fetches=0, total reqs=${requests.length}`,
    });

    // 2. Category expand fetches ONLY branch metadata
    requests.length = 0;
    await page.click('[data-catalog-category="mechanical-precision"]');
    await page.waitForSelector('[data-catalog-item="mech-valve-flange-assembly"]');
    const branchReqs = requests.filter((u) => u.includes('/api/catalog/categories/'));
    const branchObjReqs = requests.filter((u) => u.includes('/api/catalog/objects/'));
    assert(branchReqs.length === 1 && branchObjReqs.length === 0, 'Expand category must fetch branch index only');
    results.push({ step: '2. Category expand lazy check', status: 'passed', detail: `branch fetches=${branchReqs.length}, object fetches=0` });

    // 3. Metadata search
    requests.length = 0;
    await page.fill('input[type="search"]', 'MRVA');
    await page.waitForSelector('[data-catalog-item="rubim-ekf_mrva_63a"]');
    const searchReqs = requests.filter((u) => u.includes('/api/catalog/search'));
    assert(searchReqs.length >= 1, 'Search must query compact metadata search endpoint');
    results.push({ step: '3. Metadata search', status: 'passed', detail: `search reqs=${searchReqs.length}` });

    // 4. Select EKF_MRVA_63A -> verify display, FSM & controls
    requests.length = 0;
    await page.click('[data-catalog-item="rubim-ekf_mrva_63a"]');
    await page.waitForSelector('[data-bgd-behavior-bar]', { timeout: 15000 });
    await page.waitForSelector('canvas', { timeout: 15000 });
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'ekf-mrva-normal.png') });

    await page.click('[data-bgd-scenario="overvoltage_fault"]');
    await page.waitForTimeout(400);
    const faultState = await page.getAttribute('[data-bgd-behavior-state]', 'data-bgd-behavior-state');
    assert(faultState === 'fault_overvoltage', `Expected fault_overvoltage, got ${faultState}`);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'ekf-mrva-fault.png') });

    await page.click('[data-bgd-scenario="power_off"]');
    await page.waitForTimeout(300);
    const offState = await page.getAttribute('[data-bgd-behavior-state]', 'data-bgd-behavior-state');
    assert(offState === 'off', `Expected off, got ${offState}`);

    await page.click('[data-bgd-scenario="normal_operation"]');
    results.push({ step: '4. EKF_MRVA_63A display + FSM', status: 'passed', detail: `normal -> fault_overvoltage -> off -> normal` });

    // 5. Select RUBIM_VENT_SLOT_DIFFUSER_KSD -> verify legend & flow metrics
    await page.fill('input[type="search"]', 'Щелевая вентиляционная');
    await page.waitForSelector('[data-catalog-item="rubim-rubim_vent_slot_diffuser_ksd"]');
    await page.click('[data-catalog-item="rubim-rubim_vent_slot_diffuser_ksd"]');
    await page.waitForSelector('[data-bgd-flow-legend]', { timeout: 15000 });
    await page.waitForSelector('[data-bgd-metric="l02"]');
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'slot-diffuser-coanda.png') });

    await page.click('[data-bgd-scenario="exhaust"]');
    await page.waitForTimeout(400);
    const l02Count = await page.locator('[data-bgd-metric="l02"]').count();
    assert(l02Count === 0, 'L0.2 metric must hide in exhaust mode');
    results.push({ step: '5. Slot diffuser 4-layer flow + legend', status: 'passed', detail: 'Coanda supply -> exhaust hides L0.2' });

    // 6. Select referenced assembly -> verify deduplicated fetches (4x M8 bolt fetched ONCE)
    requests.length = 0;
    await page.fill('input[type="search"]', '');
    await page.waitForSelector('[data-catalog-item="mech-valve-flange-assembly"]');
    await page.click('[data-catalog-item="mech-valve-flange-assembly"]');
    await page.waitForTimeout(1500);
    const asmObjReqs = requests.filter((u) => u.includes('/api/catalog/objects/'));
    const boltReqs = asmObjReqs.filter((u) => u.includes('mech-hex-bolt-m8'));
    assert(boltReqs.length === 1, `Expected mech-hex-bolt-m8 fetched ONCE, got ${boltReqs.length} (${asmObjReqs.join(', ')})`);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'mech-assembly.png') });
    results.push({ step: '6. Assembly lazy graph deduplication', status: 'passed', detail: `object reqs=${asmObjReqs.length}, bolt reqs=${boltReqs.length}` });

    // 6b. Rapid switching race guard (4 items back-to-back, final must win)
    await page.click('[data-catalog-item="mech-concentric-bushing"]');
    await page.click('[data-catalog-item="mech-bolted-flange"]');
    await page.click('[data-catalog-item="mech-hex-bolt-m8"]');
    await page.click('[data-catalog-item="mech-valve-flange-assembly"]');
    await page.waitForTimeout(900);
    assert(page.url().includes('id=mech-valve-flange-assembly'), `Rapid switch ended on wrong URL: ${page.url()}`);
    results.push({ step: '6b. Rapid switching race guard', status: 'passed', detail: 'final URL=mech-valve-flange-assembly' });

    // 7. Playground & Form Designer
    await page.goto(`${BASE_URL}/playground?id=rubim-rubim_vent_slot_diffuser_ksd`, { waitUntil: 'networkidle' });
    await page.click('button:has-text("Form Designer")');
    await page.waitForSelector('[data-bgd-form-designer]', { timeout: 15000 });
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'form-designer.png') });
    results.push({ step: '7. Playground + Form Designer', status: 'passed', detail: 'Lazy loadedForm Designer rendered' });

    // 8. Embed compact check (no Form Designer loaded)
    requests.length = 0;
    await page.goto(`${BASE_URL}/embed?id=duct-damper-body`, { waitUntil: 'networkidle' });
    await page.waitForSelector('canvas', { timeout: 15000 });
    const designerReqs = requests.filter((u) => u.toLowerCase().includes('formdesigner'));
    assert(designerReqs.length === 0, 'Compact /embed must NOT load Form Designer');
    results.push({ step: '8. Compact /embed isolation', status: 'passed', detail: 'canvas ok, no FormDesigner chunk' });

    // 9. Integration Host Demo check
    const demoRes = await page.goto(`${BASE_URL}/integration-demo`, { waitUntil: 'networkidle' });
    assert(demoRes && demoRes.status() === 200, '/integration-demo returned HTTP 200');
    results.push({ step: '9. Host integration demo route', status: 'passed', detail: 'HTTP 200' });

    assert(pageErrors.length === 0, `Uncaught page errors: ${pageErrors.join(' | ')}`);
    console.log('E2E console errors count:', consoleErrors.length);
    console.log(JSON.stringify({ ok: true, results, pageErrors, consoleErrors }, null, 2));
  } finally {
    await browser?.close().catch(() => {});
    server.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
