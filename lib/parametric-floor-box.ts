import type {
  ComponentConnector,
  ConnectorRole,
  DimensionsMm,
  FloorBoxFinishId,
  FloorBoxFloorType,
  FloorBoxSlotModuleType,
  Geometry3DSpec,
  LibraryComponent,
  ParametricFloorBoxSpec,
  Primitive3DNode,
} from './library-types';
import { buildSvgConnectorsLayer, directionFor2DSide, directionFor3DSide } from './connectors-utils';

export interface FloorBoxParametricState {
  baysCount: number;
  lidOpen: boolean;
  floorType: FloorBoxFloorType;
  finish: FloorBoxFinishId;
  slots: FloorBoxSlotModuleType[];
  inwardOffsetMm?: number;
}

export type FloorBoxModuleGroupId = 'keystone' | 'power' | 'blank';

export const FLOOR_BOX_MODULE_GROUPS: Array<{ id: FloorBoxModuleGroupId; label: string }> = [
  { id: 'keystone', label: 'Модули Keystone (СКС и мультимедиа 45×45)' },
  { id: 'power', label: 'Силовые розетки и зарядка USB (45×45)' },
  { id: 'blank', label: 'Резерв и заглушки' },
];

export interface FloorBoxSlotOption {
  id: FloorBoxSlotModuleType;
  group: FloorBoxModuleGroupId;
  label: string;
  shortLabel: string;
  ugoCode: string;
  isPower: boolean;
  keystoneCount: number;
  ratedSummary: string;
  accentHex: string;
}

export const FLOOR_BOX_SLOT_OPTIONS: FloorBoxSlotOption[] = [
  {
    id: 'keystone_2x_rj45',
    group: 'keystone',
    label: 'Адаптер 2×Keystone RJ-45 Cat.6 (со шторками)',
    shortLabel: '2×Keystone RJ-45',
    ugoCode: '2×LAN',
    isPower: false,
    keystoneCount: 2,
    ratedSummary: '2×RJ-45 Cat.6',
    accentHex: '#059669',
  },
  {
    id: 'keystone_1x_rj45',
    group: 'keystone',
    label: 'Адаптер 1×Keystone RJ-45 Cat.6 + заглушка',
    shortLabel: '1×Keystone RJ-45',
    ugoCode: 'LAN',
    isPower: false,
    keystoneCount: 1,
    ratedSummary: '1×RJ-45 Cat.6',
    accentHex: '#10b981',
  },
  {
    id: 'keystone_rj45_hdmi',
    group: 'keystone',
    label: 'Комби 2×Keystone: RJ-45 + HDMI 2.1',
    shortLabel: 'RJ-45 + HDMI',
    ugoCode: 'LAN+HD',
    isPower: false,
    keystoneCount: 2,
    ratedSummary: 'Cat.6 + HDMI 4K',
    accentHex: '#4f46e5',
  },
  {
    id: 'keystone_2x_hdmi',
    group: 'keystone',
    label: 'Адаптер 2×Keystone HDMI 2.1 (4K/8K)',
    shortLabel: '2×Keystone HDMI',
    ugoCode: '2×HDMI',
    isPower: false,
    keystoneCount: 2,
    ratedSummary: '2×HDMI 2.1',
    accentHex: '#475569',
  },
  {
    id: 'keystone_usbc_rj45',
    group: 'keystone',
    label: 'Комби 2×Keystone: USB-C Data + RJ-45',
    shortLabel: 'USB-C + RJ-45',
    ugoCode: 'USBC+L',
    isPower: false,
    keystoneCount: 2,
    ratedSummary: 'USB-C + Cat.6',
    accentHex: '#0284c7',
  },
  {
    id: 'keystone_audio',
    group: 'keystone',
    label: 'Адаптер 2×Keystone Audio (RCA / Jack / Speaker)',
    shortLabel: '2×Keystone Audio',
    ugoCode: 'AUD',
    isPower: false,
    keystoneCount: 2,
    ratedSummary: 'Audio L/R',
    accentHex: '#dc2626',
  },
  {
    id: 'keystone_tv_f',
    group: 'keystone',
    label: 'Адаптер Keystone TV / SAT (F-разъём 75 Ом)',
    shortLabel: 'Keystone TV/F',
    ugoCode: 'TV/F',
    isPower: false,
    keystoneCount: 1,
    ratedSummary: 'TV / SAT IEC',
    accentHex: '#0d9488',
  },
  {
    id: 'keystone_fiber_lc',
    group: 'keystone',
    label: 'Адаптер 2×Keystone Оптика LC Duplex',
    shortLabel: '2×Keystone LC',
    ugoCode: 'OPT',
    isPower: false,
    keystoneCount: 2,
    ratedSummary: '2×LC Duplex',
    accentHex: '#7c3aed',
  },
  {
    id: 'power_schuko',
    group: 'power',
    label: 'Розетка силовая 2P+PE Schuko (16 А / 250 В)',
    shortLabel: 'Розетка 2P+PE',
    ugoCode: 'XS',
    isPower: true,
    keystoneCount: 0,
    ratedSummary: '16 А / 250 В',
    accentHex: '#2563eb',
  },
  {
    id: 'power_schuko_ups',
    group: 'power',
    label: 'Розетка силовая 2P+PE ИБП (красная, 16 А)',
    shortLabel: 'Розетка ИБП',
    ugoCode: 'XS-UPS',
    isPower: true,
    keystoneCount: 0,
    ratedSummary: '16 А (ИБП)',
    accentHex: '#dc2626',
  },
  {
    id: 'power_usb_ac',
    group: 'power',
    label: 'Зарядный модуль USB Type-A + Type-C (PD 45 Вт)',
    shortLabel: 'USB A+C PD',
    ugoCode: 'USB',
    isPower: true,
    keystoneCount: 0,
    ratedSummary: '45 Вт PD',
    accentHex: '#0ea5e9',
  },
  {
    id: 'keystone_blank',
    group: 'blank',
    label: 'Заглушка 45×45 мм (резерв под Keystone)',
    shortLabel: 'Заглушка',
    ugoCode: 'BL',
    isPower: false,
    keystoneCount: 0,
    ratedSummary: '—',
    accentHex: '#64748b',
  },
];

export const FLOOR_BOX_FLOOR_OPTIONS: Array<{
  id: FloorBoxFloorType;
  label: string;
  shortLabel: string;
  mountingText: string;
}> = [
  {
    id: 'screed',
    label: 'Бетонная стяжка (встраиваемый короб)',
    shortLabel: 'Стяжка бетон',
    mountingText: 'Скрытый напольный монтаж в бетонную стяжку в стальном/ABS монтажном коробе (Ø20/25 мм под гофру)',
  },
  {
    id: 'raised_floor',
    label: 'Фальшпол (короб с прижимными лапками)',
    shortLabel: 'Фальшпол',
    mountingText: 'Напольный монтаж в плиту фальшпола (толщ. 25–45 мм) с поворотными фиксаторами-лапками',
  },
];

export const FLOOR_BOX_FINISH_OPTIONS: Array<{
  id: FloorBoxFinishId;
  label: string;
  frameHex: string;
  bevelHex: string;
  lidHex: string;
  insertHex: string;
  strokeHex: string;
  wellHex: string;
}> = [
  {
    id: 'brushed_alu',
    label: 'Шлифованный алюминий',
    frameHex: '#d4d8df',
    bevelHex: '#94a3b8',
    lidHex: '#e2e8f0',
    insertHex: '#ffffff',
    strokeHex: '#64748b',
    wellHex: '#1e293b',
  },
  {
    id: 'graphite',
    label: 'Графит / Антрацит',
    frameHex: '#475569',
    bevelHex: '#334155',
    lidHex: '#3f4b5b',
    insertHex: '#1e293b',
    strokeHex: '#0f172a',
    wellHex: '#0f172a',
  },
  {
    id: 'champagne',
    label: 'Шампань / Титан',
    frameHex: '#ddd6c7',
    bevelHex: '#b4a892',
    lidHex: '#e7e1d4',
    insertHex: '#fffdf8',
    strokeHex: '#78716c',
    wellHex: '#1e293b',
  },
  {
    id: 'matte_black',
    label: 'Матовый чёрный',
    frameHex: '#1e293b',
    bevelHex: '#0f172a',
    lidHex: '#273244',
    insertHex: '#334155',
    strokeHex: '#020617',
    wellHex: '#090d16',
  },
];

export const FLOOR_BOX_SINGLE_WIDTH_MM = 156;
export const FLOOR_BOX_BAY_PITCH_MM = 112;
export const FLOOR_BOX_DEPTH_PLAN_MM = 128; // H в 2d.svg
export const FLOOR_BOX_HEIGHT_3D_MM = 65;   // D в 3d.json (56 мм короб под полом + 9 мм рамка/механизм)

export function getFloorBoxSlotMeta(id: FloorBoxSlotModuleType): FloorBoxSlotOption {
  return FLOOR_BOX_SLOT_OPTIONS.find((m) => m.id === id) ?? FLOOR_BOX_SLOT_OPTIONS[0];
}

export function getFloorBoxFloorMeta(id: FloorBoxFloorType) {
  return FLOOR_BOX_FLOOR_OPTIONS.find((f) => f.id === id) ?? FLOOR_BOX_FLOOR_OPTIONS[0];
}

export function getFloorBoxFinishMeta(id: FloorBoxFinishId) {
  return FLOOR_BOX_FINISH_OPTIONS.find((c) => c.id === id) ?? FLOOR_BOX_FINISH_OPTIONS[0];
}

export function getDefaultFloorBoxState(spec?: ParametricFloorBoxSpec): FloorBoxParametricState {
  const defaultSlots: FloorBoxSlotModuleType[] = spec?.defaultSlots?.length
    ? [...spec.defaultSlots]
    : [
        'keystone_2x_rj45',
        'power_schuko',
        'keystone_2x_rj45',
        'power_schuko',
        'keystone_2x_rj45',
        'power_schuko',
      ];
  while (defaultSlots.length < 6) {
    defaultSlots.push(defaultSlots.length % 2 === 0 ? 'keystone_2x_rj45' : 'power_schuko');
  }
  return {
    baysCount: Math.max(1, Math.min(3, spec?.defaultBaysCount ?? 2)),
    lidOpen: spec?.defaultLidOpen ?? true,
    floorType: spec?.defaultFloorType ?? 'screed',
    finish: spec?.defaultFinish ?? 'brushed_alu',
    slots: defaultSlots.slice(0, 6),
    inwardOffsetMm: spec?.defaultInwardOffsetMm ?? 12,
  };
}

export function getFloorBoxDimensionsMm(state: FloorBoxParametricState): DimensionsMm {
  const bays = Math.max(1, Math.min(3, state.baysCount));
  return {
    width: FLOOR_BOX_SINGLE_WIDTH_MM + (bays - 1) * FLOOR_BOX_BAY_PITCH_MM,
    height: FLOOR_BOX_DEPTH_PLAN_MM,
    depth: FLOOR_BOX_HEIGHT_3D_MM,
  };
}

export interface ResolvedFloorBoxMounting {
  code: string;
  title: string;
  modulesTotal: number;
  cutoutWidthMm: number;
  cutoutHeightMm: number;
  wellDepthMm: number;
  keystonesCount: number;
  powerSocketsCount: number;
}

export function resolveFloorBoxMountingBox(state: FloorBoxParametricState): ResolvedFloorBoxMounting {
  const bays = Math.max(1, Math.min(3, state.baysCount));
  const modulesTotal = bays * 4;
  const dims = getFloorBoxDimensionsMm(state);
  const cutoutWidthMm = dims.width - 20;
  const cutoutHeightMm = dims.height - 22;
  const wellDepthMm = 56;

  let keystonesCount = 0;
  let powerSocketsCount = 0;
  for (let i = 0; i < bays * 2; i++) {
    const meta = getFloorBoxSlotMeta(state.slots[i] ?? 'keystone_blank');
    keystonesCount += meta.keystoneCount;
    if (meta.isPower) powerSocketsCount += 1;
  }

  const isRaised = state.floorType === 'raised_floor';
  return {
    code: isRaised ? `КНФ-${modulesTotal}M` : `КНП-${modulesTotal}M`,
    title: isRaised
      ? `Короб для фальшпола ${modulesTotal}M (${cutoutWidthMm}×${cutoutHeightMm}×${wellDepthMm} мм)`
      : `Короб в бетонную стяжку ${modulesTotal}M (${cutoutWidthMm}×${cutoutHeightMm}×${wellDepthMm} мм)`,
    modulesTotal,
    cutoutWidthMm,
    cutoutHeightMm,
    wellDepthMm,
    keystonesCount,
    powerSocketsCount,
  };
}

export interface ResolvedFloorBoxSlot {
  bayIndex: number;
  slotInBay: number; // 0 (левый 45×45) или 1 (правый 45×45)
  globalIndex: number;
  moduleType: FloorBoxSlotModuleType;
  meta: FloorBoxSlotOption;
  cx2d: number;
  cy2d: number;
}

export function resolveFloorBoxSlots(state: FloorBoxParametricState): ResolvedFloorBoxSlot[] {
  const bays = Math.max(1, Math.min(3, state.baysCount));
  const dims = getFloorBoxDimensionsMm(state);
  const totalBaysSpan = (bays - 1) * FLOOR_BOX_BAY_PITCH_MM;
  const firstBayCenterX = dims.width / 2 - totalBaysSpan / 2;
  const out: ResolvedFloorBoxSlot[] = [];

  for (let b = 0; b < bays; b++) {
    const bayCx = firstBayCenterX + b * FLOOR_BOX_BAY_PITCH_MM;
    for (let s = 0; s < 2; s++) {
      const idx = b * 2 + s;
      const mod = state.slots[idx] ?? (s === 0 ? 'keystone_2x_rj45' : 'power_schuko');
      out.push({
        bayIndex: b,
        slotInBay: s,
        globalIndex: idx,
        moduleType: mod,
        meta: getFloorBoxSlotMeta(mod),
        cx2d: +(bayCx + (s === 0 ? -23.5 : 23.5)).toFixed(2),
        cy2d: +(dims.height / 2 - 2).toFixed(2),
      });
    }
  }
  return out;
}

export function generateFloorBoxConnectors(state: FloorBoxParametricState): ComponentConnector[] {
  const dims = getFloorBoxDimensionsMm(state);
  const slots = resolveFloorBoxSlots(state);
  const inward = Math.max(0, +(state.inwardOffsetMm ?? 12).toFixed(1));
  const out: ComponentConnector[] = [];

  for (const slot of slots) {
    const tag = `B${slot.bayIndex + 1}S${slot.slotInBay + 1}`;
    const shortTag = `${slot.bayIndex + 1}.${slot.slotInBay + 1}`;
    const grp = `Отсек ${slot.bayIndex + 1} · Слот ${slot.slotInBay + 1} (${slot.meta.shortLabel})`;

    const addPin = (
      suffix: string,
      pinLabel: string,
      role: ConnectorRole,
      colorHex: string,
      dxMm: number,
      wireMaxMm2 = 2.5
    ) => {
      const x2d = +(slot.cx2d + dxMm).toFixed(2);
      const y2d = 0;
      const side = 'top' as const;
      out.push({
        id: `${tag}_${suffix}`,
        connectorKind: 'electrical',
        label: `${shortTag}:${pinLabel}`,
        terminalGroup: grp,
        role,
        clampType: wireMaxMm2 <= 0.75 ? 'spring' : 'screw',
        wireSectionMinMm2: wireMaxMm2 <= 0.75 ? 0.25 : 1.5,
        wireSectionMaxMm2: wireMaxMm2,
        torqueNm: wireMaxMm2 <= 0.75 ? 0.4 : 0.8,
        inwardOffsetMm: inward,
        defaultWireColor: colorHex,
        pos2d: {
          x: x2d,
          y: y2d,
          side,
          direction: directionFor2DSide(side),
        },
        pos3d: {
          x: +(x2d - dims.width / 2).toFixed(2),
          y: 22,
          z: +(y2d - dims.height / 2).toFixed(2),
          side,
          direction: directionFor3DSide(side),
        },
      });
    };

    switch (slot.moduleType) {
      case 'keystone_2x_rj45':
        addPin('LAN1', 'LAN1', 'control', '#059669', -9.5, 0.5);
        addPin('LAN2', 'LAN2', 'control', '#10b981', 9.5, 0.5);
        break;
      case 'keystone_1x_rj45':
        addPin('LAN', 'LAN', 'control', '#059669', 0, 0.5);
        break;
      case 'keystone_rj45_hdmi':
        addPin('LAN', 'LAN', 'control', '#059669', -9.5, 0.5);
        addPin('HDMI', 'HDMI', 'control', '#4f46e5', 9.5, 0.5);
        break;
      case 'keystone_2x_hdmi':
        addPin('HDMI1', 'HD1', 'control', '#475569', -9.5, 0.5);
        addPin('HDMI2', 'HD2', 'control', '#64748b', 9.5, 0.5);
        break;
      case 'keystone_usbc_rj45':
        addPin('USBC', 'USBC', 'control', '#0284c7', -9.5, 0.75);
        addPin('LAN', 'LAN', 'control', '#059669', 9.5, 0.5);
        break;
      case 'keystone_audio':
        addPin('AUD_L', 'AUD+', 'control', '#dc2626', -9.5, 1.5);
        addPin('AUD_R', 'AUD-', 'control', '#1e293b', 9.5, 1.5);
        break;
      case 'keystone_tv_f':
        addPin('COAX', 'TV', 'control', '#0d9488', 0, 0.75);
        break;
      case 'keystone_fiber_lc':
        addPin('OPT1', 'LC1', 'control', '#7c3aed', -9.5, 0.5);
        addPin('OPT2', 'LC2', 'control', '#8b5cf6', 9.5, 0.5);
        break;
      case 'power_schuko':
        addPin('L', 'L', 'power_in', '#854d0e', -11, 2.5);
        addPin('PE', 'PE', 'pe', '#84cc16', 0, 2.5);
        addPin('N', 'N', 'neutral', '#2563eb', 11, 2.5);
        break;
      case 'power_schuko_ups':
        addPin('L_UPS', 'L-UPS', 'power_in', '#dc2626', -11, 2.5);
        addPin('PE_UPS', 'PE', 'pe', '#84cc16', 0, 2.5);
        addPin('N_UPS', 'N', 'neutral', '#2563eb', 11, 2.5);
        break;
      case 'power_usb_ac':
        addPin('L', 'L', 'power_in', '#854d0e', -8, 1.5);
        addPin('N', 'N', 'neutral', '#2563eb', 8, 1.5);
        break;
      case 'keystone_blank':
        break;
    }
  }

  return out;
}

function renderFloorBoxSlot2D(
  slot: ResolvedFloorBoxSlot,
  insertHex: string,
  strokeHex: string,
  isDark: boolean
): string {
  const size = 43;
  const x0 = +(slot.cx2d - size / 2).toFixed(2);
  const y0 = +(slot.cy2d - size / 2).toFixed(2);
  const cx = slot.cx2d;
  const cy = slot.cy2d;
  const recessFill = isDark ? '#0f172a' : '#e2e8f0';
  const dimCol = isDark ? '#cbd5e1' : '#475569';
  const frameBox = `<rect x="${x0}" y="${y0}" width="${size}" height="${size}" rx="2" fill="${insertHex}" stroke="${strokeHex}" stroke-width="0.45" />`;

  switch (slot.moduleType) {
    case 'keystone_2x_rj45':
      return `${frameBox}
        <rect x="${cx - 17}" y="${cy - 10}" width="14" height="19" rx="1.2" fill="${recessFill}" stroke="${strokeHex}" stroke-width="0.35" />
        <rect x="${cx + 3}" y="${cy - 10}" width="14" height="19" rx="1.2" fill="${recessFill}" stroke="${strokeHex}" stroke-width="0.35" />
        <rect x="${cx - 14}" y="${cy - 6}" width="8" height="7" rx="0.8" fill="#0f172a" />
        <rect x="${cx + 6}" y="${cy - 6}" width="8" height="7" rx="0.8" fill="#0f172a" />
        <text x="${cx}" y="${cy + 16}" font-family="Arial, sans-serif" font-size="3.1" font-weight="700" fill="#059669" text-anchor="middle">2×KEYSTONE RJ45</text>`;

    case 'keystone_1x_rj45':
      return `${frameBox}
        <rect x="${cx - 7.5}" y="${cy - 10}" width="15" height="19" rx="1.2" fill="${recessFill}" stroke="${strokeHex}" stroke-width="0.35" />
        <rect x="${cx - 4.5}" y="${cy - 6}" width="9" height="7.5" rx="0.8" fill="#0f172a" />
        <text x="${cx}" y="${cy + 16}" font-family="Arial, sans-serif" font-size="3.1" font-weight="700" fill="#059669" text-anchor="middle">1×KEYSTONE RJ45</text>`;

    case 'keystone_rj45_hdmi':
      return `${frameBox}
        <rect x="${cx - 17}" y="${cy - 10}" width="14" height="18" rx="1.2" fill="${recessFill}" stroke="${strokeHex}" stroke-width="0.35" />
        <rect x="${cx - 14}" y="${cy - 5.5}" width="8" height="7" rx="0.6" fill="#0f172a" />
        <rect x="${cx + 3}" y="${cy - 10}" width="14" height="18" rx="1.2" fill="${recessFill}" stroke="${strokeHex}" stroke-width="0.35" />
        <rect x="${cx + 5.5}" y="${cy - 3.5}" width="9" height="3.8" rx="0.6" fill="#0f172a" stroke="#d97706" stroke-width="0.3" />
        <text x="${cx}" y="${cy + 16}" font-family="Arial, sans-serif" font-size="3.1" font-weight="700" fill="#4f46e5" text-anchor="middle">RJ45 + HDMI</text>`;

    case 'keystone_2x_hdmi':
      return `${frameBox}
        <rect x="${cx - 17}" y="${cy - 9}" width="14" height="16" rx="1.2" fill="${recessFill}" stroke="${strokeHex}" stroke-width="0.35" />
        <rect x="${cx + 3}" y="${cy - 9}" width="14" height="16" rx="1.2" fill="${recessFill}" stroke="${strokeHex}" stroke-width="0.35" />
        <rect x="${cx - 14.5}" y="${cy - 3}" width="9" height="3.6" fill="#0f172a" stroke="#d97706" stroke-width="0.25" />
        <rect x="${cx + 5.5}" y="${cy - 3}" width="9" height="3.6" fill="#0f172a" stroke="#d97706" stroke-width="0.25" />
        <text x="${cx}" y="${cy + 16}" font-family="Arial, sans-serif" font-size="3.1" font-weight="700" fill="${dimCol}" text-anchor="middle">2×KEYSTONE HDMI</text>`;

    case 'keystone_usbc_rj45':
      return `${frameBox}
        <rect x="${cx - 16}" y="${cy - 9}" width="13" height="17" rx="1.2" fill="${recessFill}" stroke="${strokeHex}" stroke-width="0.35" />
        <rect x="${cx - 13.5}" y="${cy - 2.5}" width="8" height="3.4" rx="1.5" fill="#0f172a" />
        <rect x="${cx + 3}" y="${cy - 9}" width="13" height="17" rx="1.2" fill="${recessFill}" stroke="${strokeHex}" stroke-width="0.35" />
        <rect x="${cx + 5.5}" y="${cy - 5}" width="8" height="6.5" rx="0.6" fill="#0f172a" />
        <text x="${cx}" y="${cy + 16}" font-family="Arial, sans-serif" font-size="3.0" font-weight="700" fill="#0284c7" text-anchor="middle">USB-C + RJ45</text>`;

    case 'keystone_audio':
      return `${frameBox}
        <circle cx="${cx - 8.5}" cy="${cy - 1}" r="5.2" fill="#dc2626" stroke="#7f1d1d" stroke-width="0.4" />
        <circle cx="${cx - 8.5}" cy="${cy - 1}" r="2.1" fill="#f59e0b" />
        <circle cx="${cx + 8.5}" cy="${cy - 1}" r="5.2" fill="#1e293b" stroke="#0f172a" stroke-width="0.4" />
        <circle cx="${cx + 8.5}" cy="${cy - 1}" r="2.1" fill="#f59e0b" />
        <text x="${cx}" y="${cy + 16}" font-family="Arial, sans-serif" font-size="3.1" font-weight="700" fill="#dc2626" text-anchor="middle">KEYSTONE AUDIO</text>`;

    case 'keystone_tv_f':
      return `${frameBox}
        <circle cx="${cx}" cy="${cy - 1}" r="11" fill="${recessFill}" stroke="${strokeHex}" stroke-width="0.35" />
        <circle cx="${cx}" cy="${cy - 1}" r="5" fill="#cbd5e1" stroke="#475569" stroke-width="0.4" />
        <circle cx="${cx}" cy="${cy - 1}" r="1.4" fill="#d97706" />
        <text x="${cx}" y="${cy + 16}" font-family="Arial, sans-serif" font-size="3.1" font-weight="700" fill="#0d9488" text-anchor="middle">KEYSTONE TV/F</text>`;

    case 'keystone_fiber_lc':
      return `${frameBox}
        <rect x="${cx - 16}" y="${cy - 8}" width="13" height="15" rx="1" fill="#ede9fe" stroke="#7c3aed" stroke-width="0.4" />
        <rect x="${cx + 3}" y="${cy - 8}" width="13" height="15" rx="1" fill="#ede9fe" stroke="#7c3aed" stroke-width="0.4" />
        <text x="${cx}" y="${cy + 16}" font-family="Arial, sans-serif" font-size="3.0" font-weight="700" fill="#7c3aed" text-anchor="middle">2×KEYSTONE LC</text>`;

    case 'power_schuko':
    case 'power_schuko_ups': {
      const ups = slot.moduleType === 'power_schuko_ups';
      const innerFill = ups ? '#fef2f2' : insertHex;
      const ringCol = ups ? '#dc2626' : strokeHex;
      return `${frameBox}
        <circle cx="${cx}" cy="${cy}" r="17.5" fill="${recessFill}" stroke="${ringCol}" stroke-width="0.45" />
        <circle cx="${cx}" cy="${cy}" r="14.5" fill="${innerFill}" stroke="${ringCol}" stroke-width="0.3" />
        <rect x="${cx - 1.3}" y="${cy - 17.2}" width="2.6" height="3.6" fill="#d97706" />
        <rect x="${cx - 1.3}" y="${cy + 13.6}" width="2.6" height="3.6" fill="#d97706" />
        <circle cx="${cx - 7.8}" cy="${cy}" r="2.2" fill="#0f172a" />
        <circle cx="${cx + 7.8}" cy="${cy}" r="2.2" fill="#0f172a" />
        ${ups ? `<text x="${cx}" y="${cy - 6.5}" font-family="Arial, sans-serif" font-size="3.1" font-weight="700" fill="#dc2626" text-anchor="middle">ИБП</text>` : ''}`;
    }

    case 'power_usb_ac':
      return `${frameBox}
        <rect x="${cx - 13}" y="${cy - 12}" width="26" height="24" rx="2" fill="${recessFill}" stroke="${strokeHex}" stroke-width="0.35" />
        <rect x="${cx - 7}" y="${cy - 7}" width="14" height="4.8" rx="0.8" fill="#0f172a" />
        <rect x="${cx - 5}" y="${cy + 1.5}" width="10" height="3.8" rx="1.8" fill="#0f172a" />
        <text x="${cx}" y="${cy + 16}" font-family="Arial, sans-serif" font-size="3.1" font-weight="700" fill="#0284c7" text-anchor="middle">USB A+C PD</text>`;

    case 'keystone_blank':
      return `${frameBox}
        <rect x="${x0 + 3}" y="${y0 + 3}" width="${size - 6}" height="${size - 6}" rx="1.5" fill="${insertHex}" stroke="${strokeHex}" stroke-width="0.3" stroke-dasharray="2 1.2" />
        <text x="${cx}" y="${cy + 1.2}" font-family="Arial, sans-serif" font-size="3.2" font-weight="700" fill="${dimCol}" text-anchor="middle">РЕЗЕРВ</text>`;
  }
}

export function generateFloorBox2DSvg(state: FloorBoxParametricState): string {
  const dims = getFloorBoxDimensionsMm(state);
  const W = dims.width;
  const H = dims.height;
  const bays = Math.max(1, Math.min(3, state.baysCount));
  const finishMeta = getFloorBoxFinishMeta(state.finish);
  const mounting = resolveFloorBoxMountingBox(state);
  const slots = resolveFloorBoxSlots(state);
  const connectors = generateFloorBoxConnectors(state);
  const connectorsLayer = buildSvgConnectorsLayer(connectors);
  const isDark = state.finish === 'graphite' || state.finish === 'matte_black';

  const totalBaysSpan = (bays - 1) * FLOOR_BOX_BAY_PITCH_MM;
  const firstBayCenterX = W / 2 - totalBaysSpan / 2;

  const bayFrames = Array.from({ length: bays }, (_, b) => {
    const bayCx = firstBayCenterX + b * FLOOR_BOX_BAY_PITCH_MM;
    const bx0 = +(bayCx - 48).toFixed(2);
    const by0 = +(H / 2 - 26).toFixed(2);
    const latchY = +(H - 13).toFixed(2);
    return `<g id="bay_${b + 1}">
      <rect x="${bx0}" y="${by0}" width="96" height="48" rx="3" fill="${finishMeta.wellHex}" stroke="${finishMeta.strokeHex}" stroke-width="0.55" />
      <rect x="${+(bayCx - 11).toFixed(2)}" y="${latchY}" width="22" height="1.1" rx="0.5" fill="${finishMeta.strokeHex}" opacity="0.7" />
      <rect x="${+(bayCx - 9).toFixed(2)}" y="${+(latchY + 2.2).toFixed(2)}" width="18" height="1.1" rx="0.5" fill="${finishMeta.strokeHex}" opacity="0.6" />
      <rect x="${+(bayCx - 7).toFixed(2)}" y="${+(latchY + 4.4).toFixed(2)}" width="14" height="1.1" rx="0.5" fill="${finishMeta.strokeHex}" opacity="0.5" />
    </g>`;
  }).join('\n  ');

  const slotsMarkup = slots
    .map(
      (s) => `<g id="slot_b${s.bayIndex + 1}_s${s.slotInBay + 1}_${s.moduleType}">
        ${renderFloorBoxSlot2D(s, finishMeta.insertHex, finishMeta.strokeHex, isDark)}
      </g>`
    )
    .join('\n  ');

  const cutoutX = +((W - mounting.cutoutWidthMm) / 2).toFixed(2);
  const cutoutY = +((H - mounting.cutoutHeightMm) / 2).toFixed(2);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" id="RUBIM_POPUP_FLOOR_BOX">
  <defs>
    <linearGradient id="RUBIM_POPUP_FLOOR_BOX_frame" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${finishMeta.lidHex}" />
      <stop offset="55%" stop-color="${finishMeta.frameHex}" />
      <stop offset="100%" stop-color="${finishMeta.bevelHex}" />
    </linearGradient>
  </defs>
  <g id="layer_floor_backbox">
    <rect x="${cutoutX}" y="${cutoutY}" width="${mounting.cutoutWidthMm}" height="${mounting.cutoutHeightMm}" rx="4" fill="none" stroke="#ea580c" stroke-width="0.5" stroke-dasharray="3 2" opacity="0.75" />
  </g>
  <g id="layer_bezel">
    <rect x="0.4" y="0.4" width="${+(W - 0.8).toFixed(2)}" height="${+(H - 0.8).toFixed(2)}" rx="9" fill="url(#RUBIM_POPUP_FLOOR_BOX_frame)" stroke="${finishMeta.strokeHex}" stroke-width="0.75" />
    <rect x="5" y="5" width="${+(W - 10).toFixed(2)}" height="${+(H - 10).toFixed(2)}" rx="6" fill="none" stroke="${finishMeta.strokeHex}" stroke-width="0.35" opacity="0.55" />
    <text x="10" y="13.5" font-family="Arial, sans-serif" font-size="3.8" font-weight="700" fill="${isDark ? '#e2e8f0' : '#334155'}">ЛЮЧОК ${mounting.modulesTotal}M · ${mounting.code} · ${state.lidOpen ? 'ОТКРЫТ 45°' : 'ЗАКРЫТ 0°'}</text>
  </g>
  <g id="layer_bays">
    ${bayFrames}
  </g>
  <g id="layer_slots">
    ${slotsMarkup}
  </g>
  ${connectorsLayer}
</svg>`;
}

export function generateFloorBoxUgoSvg(state: FloorBoxParametricState): string {
  const bays = Math.max(1, Math.min(3, state.baysCount));
  const mounting = resolveFloorBoxMountingBox(state);
  const slots = resolveFloorBoxSlots(state);
  const cellW = 24;
  const padX = 8;
  const W = padX * 2 + slots.length * cellW;
  const H = 48;
  const cy = 22;

  const symbols = slots
    .map((slot, idx) => {
      const cx = padX + idx * cellW + cellW / 2;
      const body = slot.meta.isPower
        ? `<path d="M ${cx - 5.5} ${cy + 2} A 5.5 5.5 0 0 1 ${cx + 5.5} ${cy + 2}" fill="none" stroke="#0f172a" stroke-width="0.55" />
           <line x1="${cx - 6.8}" y1="${cy + 2}" x2="${cx + 6.8}" y2="${cy + 2}" stroke="#0f172a" stroke-width="0.5" />
           <line x1="${cx}" y1="${cy - 3.5}" x2="${cx}" y2="${cy - 8}" stroke="#0f172a" stroke-width="0.55" />
           <line x1="${cx - 2.4}" y1="${cy - 8}" x2="${cx + 2.4}" y2="${cy - 8}" stroke="#0f172a" stroke-width="0.55" />`
        : slot.moduleType === 'keystone_blank'
        ? `<rect x="${cx - 5}" y="${cy - 4.5}" width="10" height="9" fill="none" stroke="#0f172a" stroke-width="0.45" stroke-dasharray="1.5 1" />
           <line x1="${cx - 3.5}" y1="${cy - 3.5}" x2="${cx + 3.5}" y2="${cy + 3.5}" stroke="#0f172a" stroke-width="0.4" />`
        : `<polygon points="${cx - 5.5},${cy + 4} ${cx + 5.5},${cy + 4} ${cx},${cy - 5.5}" fill="none" stroke="#0f172a" stroke-width="0.55" />`;

      return `<g id="ugo_slot_${idx + 1}">
        <rect x="${cx - cellW / 2}" y="6" width="${cellW}" height="32" fill="none" stroke="#0f172a" stroke-width="0.35" stroke-dasharray="2 1.2" />
        ${body}
        <text x="${cx}" y="11" font-family="Arial, sans-serif" font-size="2.9" font-weight="700" fill="#0f172a" text-anchor="middle">${slot.meta.ugoCode}</text>
        <text x="${cx}" y="35.5" font-family="monospace" font-size="2.8" fill="#0f172a" text-anchor="middle">${slot.bayIndex + 1}.${slot.slotInBay + 1}</text>
      </g>`;
    })
    .join('\n  ');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" id="RUBIM_POPUP_FLOOR_BOX_UGO">
  <rect x="1.5" y="1.5" width="${W - 3}" height="${H - 3}" fill="none" stroke="#0f172a" stroke-width="0.55" />
  <rect x="4" y="4" width="${W - 8}" height="${H - 8}" fill="none" stroke="#0f172a" stroke-width="0.28" />
  ${symbols}
  <text x="${W / 2}" y="44.5" font-family="Arial, sans-serif" font-size="3.2" font-weight="700" fill="#0f172a" text-anchor="middle">Лючок напольный ${bays}×4M (${mounting.code}) · ГОСТ 21.614</text>
</svg>`;
}

export function generateFloorBox3DJson(state: FloorBoxParametricState): Geometry3DSpec {
  const dims = getFloorBoxDimensionsMm(state);
  const bays = Math.max(1, Math.min(3, state.baysCount));
  const finishMeta = getFloorBoxFinishMeta(state.finish);
  const mounting = resolveFloorBoxMountingBox(state);
  const slots = resolveFloorBoxSlots(state);
  const connectors = generateFloorBoxConnectors(state);

  const nodes: Primitive3DNode[] = [];

  // 1. Встраиваемый напольный стакан (0..56 мм)
  nodes.push({
    type: 'box',
    name: `Floor_Well_${mounting.code}`,
    material: 'well_dark',
    sizeMm: [mounting.cutoutWidthMm, mounting.wellDepthMm, mounting.cutoutHeightMm],
    positionMm: [0, mounting.wellDepthMm / 2, 0],
    castShadow: true,
    receiveShadow: true,
  });

  if (state.floorType === 'raised_floor') {
    [-mounting.cutoutWidthMm / 2 - 4, mounting.cutoutWidthMm / 2 + 4].forEach((fx, idx) => {
      nodes.push({
        type: 'box',
        name: `Raised_Floor_Clamp_${idx + 1}`,
        material: 'steel',
        sizeMm: [8, 10, 26],
        positionMm: [fx, mounting.wellDepthMm - 16, 0],
      });
    });
  } else {
    [-mounting.cutoutWidthMm / 2 + 18, mounting.cutoutWidthMm / 2 - 18].forEach((kx, idx) => {
      nodes.push({
        type: 'cylinder',
        name: `Conduit_Knockout_${idx + 1}`,
        material: 'steel',
        radiusTopMm: 10,
        radiusBottomMm: 10,
        heightMm: 4,
        radialSegments: 16,
        positionMm: [kx, 2, -mounting.cutoutHeightMm / 2],
        rotationDeg: [90, 0, 0],
      });
    });
  }

  // 2. Напольная рамка-фланец (уровень пола Y = 56..60 мм)
  nodes.push({
    type: 'box',
    name: 'Floor_Bezel_Flange',
    material: 'frame_alu',
    sizeMm: [dims.width, 4, dims.height],
    positionMm: [0, 58, 0],
    castShadow: true,
    receiveShadow: true,
  });

  // 3. Отсеки и крышки (открытые под углом или закрытые)
  const totalBaysSpan = (bays - 1) * FLOOR_BOX_BAY_PITCH_MM;
  const firstBayCenterX = -totalBaysSpan / 2;

  for (let b = 0; b < bays; b++) {
    const bx = firstBayCenterX + b * FLOOR_BOX_BAY_PITCH_MM;
    nodes.push({
      type: 'box',
      name: `Popup_Lid_Bay_${b + 1}`,
      material: 'lid_alu',
      sizeMm: [98, 3.2, 60],
      positionMm: state.lidOpen ? [bx, 74, -8] : [bx, 60.5, -2],
      rotationDeg: state.lidOpen ? [38, 0, 0] : [0, 0, 0],
      castShadow: true,
      receiveShadow: true,
    });
  }

  // 4. Слоты 45×45 и модули (Keystone / Schuko / USB)
  for (const s of slots) {
    const sx = +(s.cx2d - dims.width / 2).toFixed(2);
    nodes.push({
      type: 'box',
      name: `Slot_Module_B${s.bayIndex + 1}_S${s.slotInBay + 1}`,
      material: 'module_insert',
      sizeMm: [43, 4, 43],
      positionMm: state.lidOpen ? [sx, 67, -2] : [sx, 53, -2],
      rotationDeg: state.lidOpen ? [-46, 0, 0] : [0, 0, 0],
      castShadow: true,
    });
  }

  // 5. Клеммные винты / точки подключения на коннекторах (strictly matching pos3d.x)
  for (const c of connectors) {
    nodes.push({
      type: 'cylinder',
      name: `Terminal_Pin_${c.id}`,
      material: 'steel',
      radiusTopMm: 1.8,
      radiusBottomMm: 1.8,
      heightMm: 3,
      radialSegments: 12,
      positionMm: [c.pos3d.x, c.pos3d.y, c.pos3d.z],
    });
  }

  return {
    version: 1,
    units: 'mm',
    coordinateSystem: 'din_center_x_back_y_center_z',
    componentCode: 'RUBIM_POPUP_FLOOR_BOX',
    dimensionsMm: dims,
    materials: {
      frame_alu: { color: finishMeta.frameHex, roughness: 0.3, metalness: 0.72 },
      lid_alu: { color: finishMeta.lidHex, roughness: 0.28, metalness: 0.76 },
      well_dark: { color: finishMeta.wellHex, roughness: 0.55, metalness: 0.2 },
      module_insert: { color: finishMeta.insertHex, roughness: 0.25, metalness: 0.04 },
      steel: { color: '#94a3b8', roughness: 0.26, metalness: 0.85 },
    },
    nodes,
  };
}

const VALID_SLOT_IDS = new Set<FloorBoxSlotModuleType>(FLOOR_BOX_SLOT_OPTIONS.map((o) => o.id));

export function serializeFloorBoxStateQuery(state: FloorBoxParametricState): string {
  const params = new URLSearchParams();
  params.set('fbBays', String(Math.max(1, Math.min(3, state.baysCount))));
  params.set('fbOpen', state.lidOpen ? '1' : '0');
  params.set('fbFloor', state.floorType);
  params.set('fbFinish', state.finish);
  params.set('fbSlots', state.slots.slice(0, 6).join(','));
  if (typeof state.inwardOffsetMm === 'number' && Number.isFinite(state.inwardOffsetMm)) {
    params.set('fbInward', String(state.inwardOffsetMm));
  }
  return params.toString();
}

export function parseFloorBoxStateFromSearchParams(
  params: URLSearchParams,
  spec?: ParametricFloorBoxSpec
): FloorBoxParametricState | null {
  const hasAny =
    params.has('fbBays') ||
    params.has('fbOpen') ||
    params.has('fbFloor') ||
    params.has('fbFinish') ||
    params.has('fbSlots') ||
    params.has('fbInward');
  if (!hasAny) return null;

  const base = getDefaultFloorBoxState(spec);
  const baysRaw = Number(params.get('fbBays'));
  const baysCount =
    Number.isFinite(baysRaw) && baysRaw >= 1 && baysRaw <= 3 ? Math.round(baysRaw) : base.baysCount;

  const openRaw = params.get('fbOpen');
  const lidOpen =
    openRaw === '1' || openRaw === 'true'
      ? true
      : openRaw === '0' || openRaw === 'false'
      ? false
      : base.lidOpen;

  const floorRaw = params.get('fbFloor');
  const floorType: FloorBoxFloorType =
    floorRaw === 'screed' || floorRaw === 'raised_floor' ? floorRaw : base.floorType;

  const finishRaw = params.get('fbFinish');
  const finish: FloorBoxFinishId =
    finishRaw === 'brushed_alu' ||
    finishRaw === 'graphite' ||
    finishRaw === 'champagne' ||
    finishRaw === 'matte_black'
      ? finishRaw
      : base.finish;

  const slotsRaw = params.get('fbSlots');
  const slots = [...base.slots];
  if (slotsRaw) {
    const parsed = slotsRaw
      .split(',')
      .map((s) => s.trim() as FloorBoxSlotModuleType)
      .filter((s) => VALID_SLOT_IDS.has(s));
    for (let i = 0; i < Math.min(6, parsed.length); i++) {
      slots[i] = parsed[i];
    }
  }

  const inwardRaw = Number(params.get('fbInward'));
  const inwardOffsetMm =
    params.has('fbInward') && Number.isFinite(inwardRaw) && inwardRaw >= 0
      ? inwardRaw
      : base.inwardOffsetMm;

  return {
    baysCount,
    lidOpen,
    floorType,
    finish,
    slots,
    inwardOffsetMm,
  };
}

export function applyFloorBoxConfigToComponent(
  comp: LibraryComponent,
  state: FloorBoxParametricState
): LibraryComponent {
  const nextDims = getFloorBoxDimensionsMm(state);
  const nextConns = generateFloorBoxConnectors(state);
  const next3dJson = generateFloorBox3DJson(state);
  const floorMeta = getFloorBoxFloorMeta(state.floorType);
  const finishMeta = getFloorBoxFinishMeta(state.finish);
  const mounting = resolveFloorBoxMountingBox(state);

  return {
    ...comp,
    svgContent: generateFloorBox2DSvg(state),
    ugoSvgContent: generateFloorBoxUgoSvg(state),
    geometry3dJson: next3dJson,
    geometry3dContent: JSON.stringify(next3dJson, null, 2),
    connectors: nextConns,
    meta: {
      ...comp.meta,
      dimensionsMm: nextDims,
      poles: `${state.baysCount} отсек(а) · ${mounting.modulesTotal}M (${mounting.keystonesCount} Keystone, ${mounting.powerSocketsCount}×2P+PE)`,
      finish: finishMeta.label,
      mounting: floorMeta.mountingText,
      parametricFloorBoxSpec: comp.meta.parametricFloorBoxSpec
        ? {
            ...comp.meta.parametricFloorBoxSpec,
            defaultBaysCount: state.baysCount,
            defaultLidOpen: state.lidOpen,
            defaultFloorType: state.floorType,
            defaultFinish: state.finish,
            defaultSlots: state.slots.slice(0, 6),
            defaultInwardOffsetMm: state.inwardOffsetMm ?? 12,
          }
        : undefined,
    },
  };
}
