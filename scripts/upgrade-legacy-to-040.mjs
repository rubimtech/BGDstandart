import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { enrichEkfMrva63a } from './bgd-04-pilots.mjs';
import {
  buildEuiFrame050,
  buildFloorBox050,
  buildHeatingManifold050,
  buildLightLedProfile050,
  buildLightTrack050,
  buildSlotDiffuser050,
  buildStoutSvb0008,
  buildStoutSvm0003,
  buildWaterOutletBar050,
} from './bgd-05-procedural-builders.mjs';
import { buildDeviceSpecificDisplay } from './bgd-05-vector-displays.mjs';

const ROOT = process.cwd();
const LEGACY_DIR = path.join(ROOT, 'catalog', 'legacy');
const INVENTORY_PATH = path.join(ROOT, 'catalog', 'legacy-inventory.manifest.json');
const PARITY_REPORT_PATH = path.join(ROOT, 'catalog', 'parity-report.json');

const inventory = JSON.parse(fs.readFileSync(INVENTORY_PATH, 'utf8'));

function findNodeIdByHint(doc, re) {
  const nodes = doc.geometry?.outputs || [];
  for (const id of nodes) {
    if (re.test(id)) return id;
  }
  return null;
}

function approxFaceDisplayPos(doc) {
  const d = doc.object?.bimProperties?.properties?.depthMm || doc.parameters?.D?.default || 67.5;
  return Number(d) + 0.5;
}

function buildBreaker040(doc, entry) {
  const leverId = findNodeIdByHint(doc, /lever|toggle|handle|switch/i);
  const w = entry.dimensionsMm?.width ?? 36;
  const h = entry.dimensionsMm?.height ?? 85;
  const d = entry.dimensionsMm?.depth ?? 67.5;
  const hasLever = Boolean(leverId);

  return {
    ...doc,
    schemaVersion: '0.4.0',
    object: {
      ...doc.object,
      kind: 'device',
      parametricMode: 'static',
      revision: 'r2',
    },
    parameters: {},
    signals: {
      switchOn: {
        type: 'boolean',
        default: true,
        label: { ru: 'Включено (ON)', en: 'Switch ON' },
        provenance: 'source-derived',
        demo: true,
      },
    },
    behavior: {
      demo: true,
      initialState: 'on',
      states: {
        on: {
          label: { ru: 'ВКЛ (I)', en: 'ON (I)' },
          signalOverrides: { switchOn: true },
          ...(hasLever && doc.kinematics?.[0] ? { jointTargets: { [doc.kinematics[0].id]: 22 } } : {}),
        },
        off: {
          label: { ru: 'ВЫКЛ (O)', en: 'OFF (O)' },
          signalOverrides: { switchOn: false },
          ...(hasLever && doc.kinematics?.[0] ? { jointTargets: { [doc.kinematics[0].id]: -22 } } : {}),
        },
      },
      transitions: [
        { from: 'on', event: 'toggleSwitch', to: 'off' },
        { from: 'off', event: 'toggleSwitch', to: 'on' },
        { from: '*', event: 'turnOn', to: 'on' },
        { from: '*', event: 'turnOff', to: 'off' },
        { from: '*', event: 'reset', to: 'on' },
      ],
      controls: [
        { id: 'ctrl-switch', kind: 'button', label: { ru: 'Переключить (I / O)', en: 'Toggle (I / O)' }, event: 'toggleSwitch' },
      ],
      scenarios: [
        { id: 'on', label: { ru: 'ВКЛ (I)', en: 'ON' }, state: 'on' },
        { id: 'off', label: { ru: 'ВЫКЛ (O)', en: 'OFF' }, state: 'off' },
      ],
    },
    displays: [
      {
        id: 'state-indicator',
        label: { ru: 'Индикатор положения I/O', en: 'I/O State Indicator' },
        role: 'display',
        position: [0, Math.round(h * 0.12), Math.min(d, approxFaceDisplayPos(doc)) + 0.2],
        normal: [0, 0, 1],
        up: [0, 1, 0],
        widthMm: Math.max(12, Math.min(28, w * 0.45)),
        heightMm: 8,
        resolutionPx: [160, 64],
        backgroundColor: '#1e293b',
        offBackgroundColor: '#1e293b',
        emissiveIntensity: 0.45,
        updateHz: 2,
        elements: [
          { id: 'bg-on', kind: 'rect', x: 4, y: 4, width: 152, height: 56, rx: 6, fill: '#dc2626', visibleWhen: 'switchOn == true' },
          { id: 'txt-on', kind: 'text', x: 80, y: 36, text: 'I · ON', fontSize: 28, fontWeight: '800', align: 'center', baseline: 'middle', color: '#ffffff', visibleWhen: 'switchOn == true' },
          { id: 'bg-off', kind: 'rect', x: 4, y: 4, width: 152, height: 56, rx: 6, fill: '#16a34a', visibleWhen: 'switchOn == false' },
          { id: 'txt-off', kind: 'text', x: 80, y: 36, text: 'O · OFF', fontSize: 26, fontWeight: '800', align: 'center', baseline: 'middle', color: '#ffffff', visibleWhen: 'switchOn == false' },
        ],
      },
    ],
    configurationUI: {
      title: { ru: entry.title, en: entry.sourceCode },
      sections: [
        {
          id: 'sec-switch',
          label: { ru: 'Коммутация (Demo)', en: 'Switch State (Demo)' },
          kind: 'runtime',
          fields: [
            { id: 'f-toggle', bind: { action: 'toggleSwitch' }, control: 'button', label: { ru: 'Переключить I / O', en: 'Toggle I / O' } },
            { id: 'f-state', bind: { signal: 'switchOn' }, control: 'readOnly', label: { ru: 'Состояние', en: 'State' } },
          ],
        },
      ],
    },
    provenance: {
      sourceKind: 'rubim-legacy',
      sourceCode: entry.sourceCode,
      sourceVersion: '0.3.0-legacy',
      sourceHashes: entry.sourceHashes,
      importMethod: 'Automated BGD 0.4.0 upgrade from legacy library + breaker behavior template',
      parityStatus: entry.jsPatterns?.hasCanvasTextures ? 'partial-parity' : 'full-parity',
      knownLosses: entry.jsPatterns?.hasCanvasTextures
        ? ['Fine faceplate typography simplified relative to CanvasTexture in legacy 3d.js.']
        : [],
    },
  };
}

function buildAvr040(doc, entry) {
  const h = entry.dimensionsMm?.height ?? 90;
  const d = entry.dimensionsMm?.depth ?? 68;
  return {
    ...doc,
    schemaVersion: '0.4.0',
    object: { ...doc.object, kind: 'device', parametricMode: 'static', revision: 'r2' },
    parameters: {},
    signals: {
      avrSource: {
        type: 'enum',
        default: 'input1',
        options: [
          { value: 'input1', label: { ru: 'Ввод 1 (осн.)', en: 'Input 1 (Main)' } },
          { value: 'input2', label: { ru: 'Ввод 2 (рез.)', en: 'Input 2 (Backup)' } },
          { value: 'fault', label: { ru: 'Авария', en: 'Fault' } },
        ],
        label: { ru: 'Активный ввод', en: 'Active Source' },
        demo: true,
      },
    },
    behavior: {
      demo: true,
      initialState: 'input1',
      states: {
        input1: { label: { ru: 'Ввод 1', en: 'Input 1' }, signalOverrides: { avrSource: 'input1' } },
        input2: { label: { ru: 'Ввод 2', en: 'Input 2' }, signalOverrides: { avrSource: 'input2' } },
        fault: { label: { ru: 'Авария', en: 'Fault' }, signalOverrides: { avrSource: 'fault' } },
      },
      transitions: [
        { from: '*', event: 'selectInput1', to: 'input1' },
        { from: '*', event: 'selectInput2', to: 'input2' },
        { from: '*', event: 'triggerFault', to: 'fault' },
        { from: '*', event: 'reset', to: 'input1' },
      ],
      controls: [
        { id: 'c-in1', kind: 'button', label: { ru: 'Ввод 1', en: 'Input 1' }, event: 'selectInput1' },
        { id: 'c-in2', kind: 'button', label: { ru: 'Ввод 2', en: 'Input 2' }, event: 'selectInput2' },
        { id: 'c-flt', kind: 'button', label: { ru: 'Авария', en: 'Fault' }, event: 'triggerFault' },
      ],
      scenarios: [
        { id: 'input1', label: { ru: 'Ввод 1', en: 'Input 1' }, state: 'input1' },
        { id: 'input2', label: { ru: 'Ввод 2', en: 'Input 2' }, state: 'input2' },
        { id: 'fault', label: { ru: 'Авария', en: 'Fault' }, state: 'fault' },
      ],
    },
    displays: [
      {
        id: 'avr-leds',
        label: { ru: 'Индикаторы вводов АВР', en: 'ATS Source LEDs' },
        role: 'display',
        position: [0, 0, Math.min(d, 68) + 0.4],
        normal: [0, 0, 1],
        up: [0, 1, 0],
        widthMm: 46,
        heightMm: 18,
        resolutionPx: [320, 128],
        backgroundColor: '#1e293b',
        offBackgroundColor: '#1e293b',
        emissiveIntensity: 0.55,
        updateHz: 2,
        elements: [
          { id: 'led-1', kind: 'indicator', x: 32, y: 64, radius: 14, color: '#334155', activeColor: '#22c55e', activeWhen: "avrSource == 'input1'", label: 'L1' },
          { id: 'led-2', kind: 'indicator', x: 132, y: 64, radius: 14, color: '#334155', activeColor: '#3b82f6', activeWhen: "avrSource == 'input2'", label: 'L2' },
          { id: 'led-f', kind: 'indicator', x: 232, y: 64, radius: 14, color: '#334155', activeColor: '#ef4444', activeWhen: "avrSource == 'fault'", label: 'ERR' },
        ],
      },
    ],
    configurationUI: {
      title: { ru: entry.title, en: entry.sourceCode },
      sections: [
        {
          id: 'sec-avr',
          label: { ru: 'Режим АВР (Demo)', en: 'ATS Source (Demo)' },
          kind: 'runtime',
          columns: 3,
          fields: [
            { id: 'f-in1', bind: { action: 'selectInput1' }, control: 'button', label: { ru: 'Ввод 1', en: 'In 1' } },
            { id: 'f-in2', bind: { action: 'selectInput2' }, control: 'button', label: { ru: 'Ввод 2', en: 'In 2' } },
            { id: 'f-flt', bind: { action: 'triggerFault' }, control: 'button', label: { ru: 'Авария', en: 'Fault' } },
          ],
        },
      ],
    },
    provenance: {
      sourceKind: 'rubim-legacy',
      sourceCode: entry.sourceCode,
      sourceVersion: '0.3.0-legacy',
      sourceHashes: entry.sourceHashes,
      importMethod: 'Automated BGD 0.4.0 upgrade with ATS source FSM + LED display',
      parityStatus: 'full-parity',
      knownLosses: h > 0 ? [] : [],
    },
  };
}

function buildPowerDevice040(doc, entry) {
  const hasFault =
    entry.interactiveFeatures.includes('faultSim') ||
    entry.sourceCode === 'WIREN_BOARD_8' ||
    entry.sourceCode === 'ZENTEC_M303';
  const hasMode =
    entry.interactiveFeatures.includes('displayMode') ||
    entry.sourceCode === 'ZENTEC_M303';
  const w = entry.dimensionsMm?.width ?? 70;
  const d = entry.dimensionsMm?.depth ?? 60;

  const states = {
    on: { label: { ru: 'Питание вкл', en: 'Powered ON' }, signalOverrides: { powered: true, ...(hasFault ? { faultActive: false } : {}) } },
    off: { label: { ru: 'Выключено', en: 'Power OFF' }, signalOverrides: { powered: false, ...(hasFault ? { faultActive: false } : {}) } },
  };
  const transitions = [
    { from: 'on', event: 'togglePower', to: 'off' },
    { from: 'off', event: 'togglePower', to: 'on' },
    { from: '*', event: 'reset', to: 'on' },
  ];
  const controls = [
    { id: 'c-pwr', kind: 'button', label: { ru: 'Питание', en: 'Power' }, event: 'togglePower' },
  ];
  const fields = [
    { id: 'f-pwr', bind: { action: 'togglePower' }, control: 'button', label: { ru: 'Питание вкл/выкл', en: 'Toggle Power' } },
  ];

  if (hasFault) {
    states.fault = { label: { ru: 'Авария', en: 'Fault' }, signalOverrides: { powered: true, faultActive: true } };
    transitions.push({ from: 'on', event: 'triggerFault', to: 'fault' });
    transitions.push({ from: 'fault', event: 'togglePower', to: 'off' });
    controls.push({ id: 'c-flt', kind: 'button', label: { ru: 'Тест аварии', en: 'Fault Test' }, event: 'triggerFault' });
    fields.push({ id: 'f-flt', bind: { action: 'triggerFault' }, control: 'button', label: { ru: 'Авария', en: 'Fault' } });
  }
  if (hasMode) {
    states.alt = { label: { ru: 'Режим меню', en: 'Menu Mode' }, signalOverrides: { powered: true, displayMode: 'menu' } };
    transitions.push({ from: 'on', event: 'cycleDisplayMode', to: 'alt' });
    transitions.push({ from: 'alt', event: 'cycleDisplayMode', to: 'on' });
    controls.push({ id: 'c-mode', kind: 'button', label: { ru: 'Режим экрана', en: 'Display Mode' }, event: 'cycleDisplayMode' });
    fields.push({ id: 'f-mode', bind: { action: 'cycleDisplayMode' }, control: 'button', label: { ru: 'Экран', en: 'Mode' } });
  }
  fields.push({ id: 'f-rst', bind: { action: 'reset' }, control: 'button', label: { ru: 'Сброс', en: 'Reset' } });

  return {
    ...doc,
    schemaVersion: '0.4.0',
    object: { ...doc.object, kind: 'device', parametricMode: 'static', revision: 'r2' },
    parameters: {},
    signals: {
      powered: { type: 'boolean', default: true, label: { ru: 'Питание', en: 'Power' }, demo: true },
      ...(hasFault ? { faultActive: { type: 'boolean', default: false, label: { ru: 'Авария', en: 'Fault' }, demo: true } } : {}),
      ...(hasMode
        ? {
            displayMode: {
              type: 'enum',
              default: 'normal',
              options: [
                { value: 'normal', label: { ru: 'Основной', en: 'Normal' } },
                { value: 'menu', label: { ru: 'Меню', en: 'Menu' } },
              ],
              label: { ru: 'Режим дисплея', en: 'Display Mode' },
              demo: true,
            },
          }
        : {}),
    },
    behavior: {
      demo: true,
      initialState: 'on',
      states,
      transitions,
      controls,
      scenarios: [
        { id: 'on', label: { ru: 'Работа', en: 'Normal' }, state: 'on' },
        ...(hasFault ? [{ id: 'fault', label: { ru: 'Авария', en: 'Fault' }, state: 'fault' }] : []),
        { id: 'off', label: { ru: 'Выкл', en: 'Off' }, state: 'off' },
      ],
    },
    displays: [
      {
        id: 'status-panel',
        label: { ru: 'Статусный дисплей / LED', en: 'Status Display / LED' },
        role: 'display',
        position: [0, 0, Math.min(d, 70) + 0.5],
        normal: [0, 0, 1],
        up: [0, 1, 0],
        widthMm: Math.max(24, Math.min(56, w * 0.5)),
        heightMm: 14,
        resolutionPx: [320, 96],
        backgroundColor: '#0f172a',
        offBackgroundColor: '#1e293b',
        powerSignal: 'powered',
        emissiveIntensity: 0.5,
        updateHz: 2,
        elements: [
          {
            id: 'led-pwr',
            kind: 'indicator',
            x: 36,
            y: 48,
            radius: 14,
            color: '#22c55e',
            ...(hasFault ? { activeColor: '#ef4444', activeWhen: 'faultActive == true' } : {}),
            label: hasFault ? 'OK/ERR' : 'PWR',
          },
          {
            id: 'txt-state',
            kind: 'text',
            x: 296,
            y: 52,
            text: hasMode ? 'RUN' : 'ON',
            fontSize: 28,
            fontWeight: '700',
            align: 'right',
            baseline: 'middle',
            color: '#e2e8f0',
            ...(hasFault ? { activeColor: '#ef4444', activeWhen: 'faultActive == true' } : {}),
          },
        ],
      },
    ],
    configurationUI: {
      title: { ru: entry.title, en: entry.sourceCode },
      sections: [
        { id: 'sec-ctrl', label: { ru: 'Состояние прибора (Demo)', en: 'Device State (Demo)' }, kind: 'runtime', columns: 2, fields },
      ],
    },
    provenance: {
      sourceKind: 'rubim-legacy',
      sourceCode: entry.sourceCode,
      sourceVersion: '0.3.0-legacy',
      sourceHashes: entry.sourceHashes,
      importMethod: 'Automated BGD 0.4.0 upgrade with power/fault/display status template',
      parityStatus: 'partial-parity',
      knownLosses: ['Device-specific CanvasTexture graphics approximated by standardized status LED/display panel.'],
    },
  };
}

function buildStaticOrPartial040(doc, entry) {
  const isParametric = entry.honestParametricMode !== 'static';
  const hasAdvancedLoss = entry.jsPatterns?.usesAdvancedThreeOps?.some(
    (x) => x.startsWith('revolve/') || x.startsWith('sweep/')
  );
  const knownLosses = [];
  if (isParametric) {
    knownLosses.push(
      `Source parametric builder (${entry.parametricSpecKeys.join(', ')}) preserved as reference; full dynamic DAG wiring pending Stage 02.6.`
    );
  }
  if (hasAdvancedLoss) {
    knownLosses.push(
      `Legacy Three.js geometry (${entry.jsPatterns.usesAdvancedThreeOps.join(', ')}) approximated with supported BGD primitives/extrusions.`
    );
  }
  if (entry.jsPatterns?.hasCanvasTextures) {
    knownLosses.push('Legacy procedural CanvasTexture converted to declarative decals where applicable.');
  }

  return {
    ...doc,
    schemaVersion: '0.4.0',
    object: {
      ...doc.object,
      kind: 'device',
      parametricMode: 'static', // Honest mode: geometry nodes are fixed unless rewritten into parametric expressions
      revision: 'r2',
    },
    parameters: {}, // Honest parametrics: remove disconnected W/D/H sliders
    provenance: {
      sourceKind: 'rubim-legacy',
      sourceCode: entry.sourceCode,
      sourceVersion: '0.3.0-legacy',
      sourceHashes: entry.sourceHashes,
      importMethod: 'Automated BGD 0.4.0 upgrade (honest static parameters + preserved 2D/UGO/connectors)',
      parityStatus: knownLosses.length > 0 ? 'partial-parity' : 'full-parity',
      knownLosses,
    },
  };
}

const parityEntries = [];

for (const entry of inventory.items) {
  const filePath = path.join(LEGACY_DIR, `${entry.bgdId}.bgd.json`);
  if (!fs.existsSync(filePath)) {
    parityEntries.push({ sourceCode: entry.sourceCode, bgdId: entry.bgdId, status: 'blocked', reason: 'Missing legacy BGD file' });
    continue;
  }
  const rawDoc = fs.readFileSync(filePath, 'utf8');
  const baseDoc = JSON.parse(rawDoc);
  let upgraded;

  if (baseDoc.schemaVersion === '0.6.0' || (baseDoc.schemaVersion === '0.5.0' && baseDoc.object.parametricMode === 'static')) {
    upgraded = baseDoc;
  } else if (entry.sourceCode === 'EKF_MRVA_63A') {
    upgraded = enrichEkfMrva63a(baseDoc, entry.sourceHashes);
  } else if (entry.sourceCode === 'RUBIM_VENT_SLOT_DIFFUSER_KSD') {
    upgraded = buildSlotDiffuser050(baseDoc, false, entry.sourceHashes);
  } else if (entry.sourceCode === 'RUBIM_VENT_SLOT_SHADOW_KSD') {
    upgraded = buildSlotDiffuser050(baseDoc, true, entry.sourceHashes);
  } else if (entry.sourceCode === 'STOUT_SVM_0003') {
    upgraded = buildStoutSvm0003(baseDoc, entry.sourceHashes);
  } else if (entry.sourceCode === 'STOUT_SVB_0008') {
    upgraded = buildStoutSvb0008(baseDoc, entry.sourceHashes);
  } else if (entry.sourceCode === 'RUBIM_HEATING_MANIFOLD') {
    upgraded = buildHeatingManifold050(baseDoc, entry.sourceHashes);
  } else if (entry.sourceCode === 'RUBIM_WATER_OUTLET_BAR') {
    upgraded = buildWaterOutletBar050(baseDoc, entry.sourceHashes);
  } else if (entry.sourceCode === 'RUBIM_POPUP_FLOOR_BOX') {
    upgraded = buildFloorBox050(baseDoc, entry.sourceHashes);
  } else if (entry.sourceCode === 'RUBIM_EUI_FRAME_1_5P') {
    upgraded = buildEuiFrame050(baseDoc, entry.sourceHashes);
  } else if (entry.sourceCode === 'RUBIM_LIGHT_LED_PROFILE') {
    upgraded = buildLightLedProfile050(baseDoc, entry.sourceHashes);
  } else if (entry.sourceCode === 'RUBIM_LIGHT_TRACK') {
    upgraded = buildLightTrack050(baseDoc, entry.sourceHashes);
  } else if (entry.interactiveFeatures.includes('switchToggle')) {
    upgraded = buildBreaker040(baseDoc, entry);
  } else if (entry.interactiveFeatures.includes('avrSource')) {
    upgraded = buildAvr040(baseDoc, entry);
  } else if (entry.interactiveFeatures.includes('power')) {
    upgraded = buildPowerDevice040(baseDoc, entry);
    const customDisp = buildDeviceSpecificDisplay(entry.sourceCode, entry);
    if (customDisp) {
      upgraded.displays = customDisp.displays;
      upgraded.provenance.knownLosses = customDisp.knownLosses;
      upgraded.provenance.parityStatus = customDisp.knownLosses.length > 0 ? 'partial-parity' : 'full-parity';
      upgraded.provenance.importMethod = 'BGD 0.4.0 upgrade with extracted device-specific vector faceplate/display';
    }
  } else {
    upgraded = buildStaticOrPartial040(baseDoc, entry);
    const customDisp = buildDeviceSpecificDisplay(entry.sourceCode, entry);
    if (customDisp) {
      upgraded.displays = customDisp.displays;
      upgraded.provenance.knownLosses = customDisp.knownLosses;
      upgraded.provenance.parityStatus = customDisp.knownLosses.length > 0 ? 'partial-parity' : 'full-parity';
      upgraded.provenance.importMethod = 'BGD 0.4.0 upgrade with extracted device-specific vector label';
    }
  }

  const outJson = upgraded === baseDoc ? rawDoc : `${JSON.stringify(upgraded, null, 2)}\n`;
  if (outJson !== rawDoc) fs.writeFileSync(filePath, outJson, 'utf8');
  const sha = crypto.createHash('sha256').update(outJson).digest('hex');

  parityEntries.push({
    sourceCode: entry.sourceCode,
    bgdId: entry.bgdId,
    schemaVersion: upgraded.schemaVersion,
    parametricMode: upgraded.object.parametricMode,
    parityStatus: upgraded.provenance?.parityStatus ?? 'partial-parity',
    hasBehavior: Boolean(upgraded.behavior),
    hasDisplays: (upgraded.displays?.length ?? 0) > 0,
    hasFlows: (upgraded.flows?.length ?? 0) > 0,
    hasKinematics: (upgraded.kinematics?.length ?? 0) > 0,
    hasConfigurationUI: Boolean(upgraded.configurationUI),
    knownLosses: upgraded.provenance?.knownLosses ?? [],
    sha256: sha,
  });
}

const summary = {
  total: parityEntries.length,
  fullParity: parityEntries.filter((p) => p.parityStatus === 'full-parity').length,
  partialParity: parityEntries.filter((p) => p.parityStatus === 'partial-parity').length,
  blocked: parityEntries.filter((p) => p.parityStatus === 'blocked').length,
  withBehavior: parityEntries.filter((p) => p.hasBehavior).length,
  withDisplays: parityEntries.filter((p) => p.hasDisplays).length,
  withFlows: parityEntries.filter((p) => p.hasFlows).length,
  withConfigurationUI: parityEntries.filter((p) => p.hasConfigurationUI).length,
  proceduralParametric: parityEntries.filter((p) => p.parametricMode === 'procedural-parametric').length,
};

fs.writeFileSync(
  PARITY_REPORT_PATH,
  `${JSON.stringify({ reportVersion: '1.0.0', targetSchemaVersion: '0.4.0', summary, items: parityEntries }, null, 2)}\n`,
  'utf8'
);

console.log('Upgraded legacy library to BGD 0.4.0:', JSON.stringify(summary));
