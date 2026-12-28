/**
 * Device-specific declarative vector faceplate/display definitions extracted
 * directly from legacy library/<category>/<CODE>/3d.js files.
 * Zero invented manufacturer specs — only real labels, indicators, and buttons from source.
 */

export function buildDeviceSpecificDisplay(sourceCode, entry) {
  const w = entry.dimensionsMm?.width ?? 70;
  const d = entry.dimensionsMm?.depth ?? 60;
  const zFace = Math.min(d, 70) + 0.5;

  switch (sourceCode) {
    case 'BAXI_LUNA_PLATINUM_PLUS_24_33_GA':
      return {
        displays: [
          {
            id: 'baxi-panel',
            label: { ru: 'Панель управления BAXI LUNA PLATINUM+', en: 'BAXI Control Panel' },
            role: 'display',
            position: [0, -140, Math.min(d, 345) + 0.6],
            normal: [0, 0, 1],
            up: [0, 1, 0],
            widthMm: 165,
            heightMm: 110,
            resolutionPx: [512, 340],
            backgroundColor: '#0f172a',
            offBackgroundColor: '#1e293b',
            powerSignal: 'powered',
            emissiveIntensity: 0.55,
            updateHz: 2,
            elements: [
              { id: 'brand', kind: 'text', x: 256, y: 42, text: 'BAXI  PLATINUM+', fontSize: 32, fontWeight: '800', align: 'center', color: '#e2e8f0' },
              { id: 'lcd-bg', kind: 'rect', x: 36, y: 74, width: 440, height: 190, rx: 10, fill: '#1e3a5f', stroke: '#64748b', strokeWidth: 3 },
              { id: 'status-ok', kind: 'text', x: 60, y: 120, text: 'AUTO  OK', fontSize: 28, fontWeight: '700', color: '#4ade80', visibleWhen: 'faultActive == false' },
              { id: 'status-err', kind: 'text', x: 60, y: 120, text: 'ERR E119', fontSize: 30, fontWeight: '800', color: '#ef4444', visibleWhen: 'faultActive == true' },
              { id: 'temp-ok', kind: 'text', x: 60, y: 185, text: '58 °C', fontSize: 48, fontWeight: '800', color: '#ffffff', visibleWhen: 'faultActive == false' },
              { id: 'press-err', kind: 'text', x: 60, y: 185, text: '0.4 bar', fontSize: 48, fontWeight: '800', color: '#fca5a5', visibleWhen: 'faultActive == true' },
              { id: 'dhw', kind: 'text', x: 60, y: 238, text: 'ГВС: 45 °C   1.5 bar', fontSize: 24, fontWeight: '600', color: '#bae6fd' },
              { id: 'led-err', kind: 'indicator', x: 420, y: 120, radius: 14, color: '#22c55e', activeColor: '#ef4444', activeWhen: 'faultActive == true', label: 'ERR' },
              { id: 'demo', kind: 'text', x: 472, y: 312, text: 'DEMO', fontSize: 18, fontWeight: '700', align: 'right', color: '#94a3b8' },
            ],
          },
        ],
        knownLosses: ['Legacy boiler casing graphic texture converted to declarative vector LCD panel.'],
      };

    case 'GIDROLOCK_STD_RADIO_WIFI':
      return {
        displays: [
          {
            id: 'gidrolock-face',
            label: { ru: 'Панель Gidrolock Standard Radio Wi-Fi', en: 'Gidrolock Front Panel' },
            role: 'display',
            position: [0, 0, Math.min(d, 58) + 0.5],
            normal: [0, 0, 1],
            up: [0, 1, 0],
            widthMm: Math.max(40, w * 0.72),
            heightMm: 62,
            resolutionPx: [512, 360],
            backgroundColor: '#f8fafc',
            offBackgroundColor: '#e2e8f0',
            powerSignal: 'powered',
            emissiveIntensity: 0.25,
            updateHz: 2,
            elements: [
              { id: 'brand', kind: 'text', x: 32, y: 78, text: 'Gidrolock', fontSize: 44, fontWeight: '800', color: '#0f172a' },
              { id: 'sub', kind: 'text', x: 32, y: 132, text: 'Standard Radio Wi-Fi', fontSize: 24, fontWeight: '600', color: '#475569' },
              { id: 'led-pwr', kind: 'indicator', x: 324, y: 92, radius: 14, color: '#22c55e', label: 'PWR' },
              { id: 'lbl-pwr', kind: 'text', x: 324, y: 136, text: 'питание', fontSize: 16, align: 'center', color: '#334155' },
              { id: 'led-err', kind: 'indicator', x: 384, y: 92, radius: 14, color: '#334155', activeColor: '#ef4444', activeWhen: 'faultActive == true', label: 'ERR' },
              { id: 'lbl-err', kind: 'text', x: 384, y: 136, text: 'авария', fontSize: 16, align: 'center', color: '#334155' },
              { id: 'led-wifi', kind: 'indicator', x: 444, y: 92, radius: 14, color: '#3b82f6', label: 'WiFi' },
              { id: 'lbl-wifi', kind: 'text', x: 444, y: 136, text: 'wi-fi', fontSize: 16, align: 'center', color: '#334155' },
              { id: 'spec1', kind: 'text', x: 32, y: 235, text: '• До 100 проводных датчиков', fontSize: 20, color: '#334155' },
              { id: 'spec2', kind: 'text', x: 32, y: 278, text: '• До 21 беспроводных радиодатчиков', fontSize: 20, color: '#334155' },
            ],
          },
        ],
        knownLosses: [],
      };

    case 'EKF_SHRB_160':
      return {
        displays: [
          {
            id: 'shrb-label',
            label: { ru: 'Маркировка EKF ШРБ-160', en: 'EKF SHRB-160 Label' },
            role: 'label',
            position: [0, 0, Math.min(d, 55) + 0.5],
            normal: [0, 0, 1],
            up: [0, 1, 0],
            widthMm: Math.max(40, w * 0.85),
            heightMm: 22,
            resolutionPx: [1024, 200],
            backgroundColor: '#f8fafc',
            offBackgroundColor: '#f8fafc',
            emissiveIntensity: 0,
            updateHz: 1,
            elements: [
              { id: 'ekf-sq', kind: 'rect', x: 36, y: 26, width: 48, height: 48, fill: '#dc2626' },
              { id: 'ekf-e', kind: 'text', x: 60, y: 62, text: 'E', fontSize: 34, fontWeight: '900', align: 'center', color: '#ffffff' },
              { id: 'ekf-txt', kind: 'text', x: 96, y: 64, text: 'EKF', fontSize: 36, fontWeight: '900', color: '#1e293b' },
              { id: 'spec', kind: 'text', x: 240, y: 62, text: '160А · Ipk 20кА · Ui 690В', fontSize: 30, fontWeight: '700', color: '#334155' },
              { id: 'title', kind: 'text', x: 512, y: 128, text: 'ШИННЫЙ РАСПРЕДЕЛИТЕЛЬНЫЙ БЛОК ШРБ-160 EKF PROxima', fontSize: 26, fontWeight: '700', align: 'center', color: '#0f172a' },
              { id: 'cap', kind: 'text', x: 512, y: 170, text: '4 × (1 × 16-35 мм² + 10 × 2,5-16 мм²)', fontSize: 22, align: 'center', color: '#475569' },
            ],
          },
        ],
        knownLosses: [],
      };

    case 'MORNSUN_LI60_20BxxPR2':
      return {
        displays: [
          {
            id: 'mornsun-face',
            label: { ru: 'Этикетка MORNSUN LI60-20B24PR2', en: 'MORNSUN Label' },
            role: 'label',
            position: [0, 0, zFace],
            normal: [0, 0, 1],
            up: [0, 1, 0],
            widthMm: Math.max(24, w * 0.8),
            heightMm: 48,
            resolutionPx: [512, 420],
            backgroundColor: '#f1f5f9',
            offBackgroundColor: '#e2e8f0',
            powerSignal: 'powered',
            emissiveIntensity: 0.15,
            updateHz: 1,
            elements: [
              { id: 'brand', kind: 'text', x: 256, y: 68, text: 'MORNSUN®', fontSize: 40, fontWeight: '800', align: 'center', color: '#0f172a' },
              { id: 'model', kind: 'text', x: 256, y: 122, text: 'LI60-20B24PR2', fontSize: 30, fontWeight: '700', align: 'center', color: '#1d4ed8' },
              { id: 'in', kind: 'text', x: 256, y: 176, text: 'IN: 100-240V~ 1.2A 50/60Hz', fontSize: 22, align: 'center', color: '#334155' },
              { id: 'in2', kind: 'text', x: 256, y: 208, text: '(85-264VAC / 120-370VDC)', fontSize: 18, align: 'center', color: '#475569' },
              { id: 'out', kind: 'text', x: 256, y: 262, text: 'OUT: 24V ⎓ / 2.5A (60W)', fontSize: 26, fontWeight: '700', align: 'center', color: '#0f172a' },
              { id: 'led-dc', kind: 'indicator', x: 256, y: 312, radius: 12, color: '#22c55e', label: 'DC OK' },
              { id: 'cert', kind: 'text', x: 256, y: 356, text: 'CE   UK CA   RoHS', fontSize: 22, fontWeight: '700', align: 'center', color: '#334155' },
              { id: 'awg', kind: 'text', x: 256, y: 394, text: '24-12 AWG | Max 0.4 N·m', fontSize: 18, align: 'center', color: '#475569' },
            ],
          },
        ],
        knownLosses: [],
      };

    case 'WB_MAP12E':
      return {
        displays: [
          {
            id: 'wbmap-face',
            label: { ru: 'Лицевая панель WB-MAP12E', en: 'WB-MAP12E Faceplate' },
            role: 'display',
            position: [0, 0, zFace],
            normal: [0, 0, 1],
            up: [0, 1, 0],
            widthMm: Math.max(24, w * 0.8),
            heightMm: 52,
            resolutionPx: [512, 420],
            backgroundColor: '#f8fafc',
            offBackgroundColor: '#e2e8f0',
            powerSignal: 'powered',
            emissiveIntensity: 0.2,
            updateHz: 2,
            elements: [
              { id: 'wb', kind: 'text', x: 48, y: 68, text: 'wb', fontSize: 38, fontWeight: '900', color: '#16a34a' },
              { id: 't1', kind: 'text', x: 140, y: 66, text: 'Multi-Channel', fontSize: 28, fontWeight: '700', color: '#0f172a' },
              { id: 't2', kind: 'text', x: 140, y: 102, text: 'Energy Meter', fontSize: 28, fontWeight: '700', color: '#0f172a' },
              { id: 'model', kind: 'text', x: 140, y: 162, text: 'WB-MAP12E', fontSize: 38, fontWeight: '900', color: '#0f172a' },
              { id: 'bus', kind: 'text', x: 140, y: 214, text: 'RS-485 Modbus RTU', fontSize: 22, color: '#334155' },
              { id: 'ch', kind: 'text', x: 140, y: 248, text: '4 Three Phase Circuits', fontSize: 20, color: '#475569' },
              { id: 'volt', kind: 'text', x: 140, y: 294, text: '3x230/400V · 1-50(62,5) A', fontSize: 20, fontWeight: '600', color: '#334155' },
              { id: 'cls', kind: 'text', x: 140, y: 338, text: 'kW, kWh, PH · CL. 0,5S', fontSize: 20, color: '#475569' },
              { id: 'led-pwr', kind: 'indicator', x: 64, y: 185, radius: 12, color: '#22c55e', label: 'PWR' },
              { id: 'led-tx', kind: 'indicator', x: 64, y: 250, radius: 12, color: '#f59e0b', label: 'TX' },
            ],
          },
        ],
        knownLosses: [],
      };

    case 'WIREN_BOARD_8':
      return {
        displays: [
          {
            id: 'wb8-face',
            label: { ru: 'Панель Wiren Board 8', en: 'Wiren Board 8 Panel' },
            role: 'display',
            position: [0, 0, zFace],
            normal: [0, 0, 1],
            up: [0, 1, 0],
            widthMm: Math.max(40, w * 0.72),
            heightMm: 46,
            resolutionPx: [512, 340],
            backgroundColor: '#1e293b',
            offBackgroundColor: '#0f172a',
            powerSignal: 'powered',
            emissiveIntensity: 0.25,
            updateHz: 2,
            elements: [
              { id: 'brand', kind: 'text', x: 260, y: 112, text: 'Wiren Board 8', fontSize: 40, fontWeight: '800', align: 'center', color: '#f8fafc' },
              { id: 'sub', kind: 'text', x: 260, y: 162, text: 'Programmable Automation Controller', fontSize: 20, align: 'center', color: '#94a3b8' },
              { id: 'sim1', kind: 'rect', x: 56, y: 196, width: 110, height: 48, rx: 4, fill: '#334155', stroke: '#64748b', strokeWidth: 2 },
              { id: 'sim1-t', kind: 'text', x: 111, y: 226, text: 'nano SIM 1', fontSize: 16, align: 'center', color: '#e2e8f0' },
              { id: 'sim2', kind: 'rect', x: 184, y: 196, width: 110, height: 48, rx: 4, fill: '#334155', stroke: '#64748b', strokeWidth: 2 },
              { id: 'sim2-t', kind: 'text', x: 239, y: 226, text: 'nano SIM 2', fontSize: 16, align: 'center', color: '#e2e8f0' },
              { id: 'led-st', kind: 'indicator', x: 370, y: 220, radius: 14, color: '#22c55e', activeColor: '#ef4444', activeWhen: 'faultActive == true', label: 'STAT' },
              { id: 'note', kind: 'text', x: 56, y: 294, text: '0,5 sec · open cover', fontSize: 18, color: '#94a3b8' },
            ],
          },
        ],
        knownLosses: [],
      };

    case 'ZENTEC_M303':
      return {
        displays: [
          {
            id: 'zentec-face',
            label: { ru: 'Экран и кнопки ZENTEC M303', en: 'ZENTEC M303 Panel' },
            role: 'display',
            position: [0, 0, zFace],
            normal: [0, 0, 1],
            up: [0, 1, 0],
            widthMm: Math.max(40, w * 0.72),
            heightMm: 52,
            resolutionPx: [512, 340],
            backgroundColor: '#e2e8f0',
            offBackgroundColor: '#cbd5e1',
            powerSignal: 'powered',
            emissiveIntensity: 0.35,
            updateHz: 2,
            elements: [
              { id: 'sub', kind: 'text', x: 256, y: 34, text: 'Programmable logic controller', fontSize: 18, align: 'center', color: '#475569' },
              { id: 'lcd', kind: 'rect', x: 108, y: 58, width: 296, height: 196, rx: 8, fill: '#0f172a', stroke: '#475569', strokeWidth: 3 },
              { id: 'lcd-t', kind: 'text', x: 126, y: 98, text: 'ZENTEC M303', fontSize: 22, fontWeight: '700', color: '#e2e8f0' },
              { id: 'lcd-run', kind: 'text', x: 386, y: 98, text: 'RUN 18:30', fontSize: 20, fontWeight: '700', align: 'right', color: '#4ade80', visibleWhen: 'faultActive == false' },
              { id: 'lcd-err', kind: 'text', x: 386, y: 98, text: 'ERR!', fontSize: 22, fontWeight: '800', align: 'right', color: '#ef4444', visibleWhen: 'faultActive == true' },
              { id: 'btn-l1', kind: 'button', x: 22, y: 66, width: 70, height: 48, rx: 6, label: '<<', fill: '#334155', textColor: '#ffffff', fontSize: 22, event: 'cycleDisplayMode' },
              { id: 'btn-l2', kind: 'button', x: 22, y: 128, width: 70, height: 48, rx: 6, label: '>>', fill: '#334155', textColor: '#ffffff', fontSize: 22, event: 'cycleDisplayMode' },
              { id: 'btn-esc', kind: 'button', x: 22, y: 190, width: 70, height: 48, rx: 6, label: 'ESC', fill: '#475569', textColor: '#ffffff', fontSize: 20, event: 'reset' },
              { id: 'btn-r1', kind: 'button', x: 420, y: 66, width: 70, height: 48, rx: 6, label: '>>', fill: '#334155', textColor: '#ffffff', fontSize: 22, event: 'cycleDisplayMode' },
              { id: 'btn-r2', kind: 'button', x: 420, y: 128, width: 70, height: 48, rx: 6, label: '<<', fill: '#334155', textColor: '#ffffff', fontSize: 22, event: 'triggerFault' },
              { id: 'btn-ent', kind: 'button', x: 420, y: 190, width: 70, height: 48, rx: 6, label: 'ENT', fill: '#1d4ed8', textColor: '#ffffff', fontSize: 20, event: 'togglePower' },
              { id: 'brand', kind: 'text', x: 108, y: 298, text: 'Zentec', fontSize: 28, fontWeight: '800', color: '#0f172a' },
              { id: 'model', kind: 'text', x: 404, y: 298, text: 'M303', fontSize: 28, fontWeight: '800', align: 'right', color: '#1d4ed8' },
            ],
          },
        ],
        knownLosses: [],
      };

    default:
      return null;
  }
}
