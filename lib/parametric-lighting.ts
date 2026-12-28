import type {
  ComponentConnector,
  DimensionsMm,
  Geometry3DSpec,
  LibraryComponent,
  LightingColorTempId,
  LightingFinishId,
  LightingProfileMountKind,
  LightingTrackKind,
  ParametricLightingSpec,
  Primitive3DNode,
} from './library-types';

export interface LightingParametricState {
  kind: 'track_system' | 'led_profile';
  lengthMm: number;
  spotsCount: number;
  trackKind: LightingTrackKind;
  profileMount: LightingProfileMountKind;
  wattsPerMeter: number;
  colorTemp: LightingColorTempId;
  finish: LightingFinishId;
  inwardOffsetMm: number;
}

export const TRACK_LENGTH_PRESETS = [500, 1000, 1500, 2000, 3000] as const;

export const TRACK_KIND_OPTIONS: Array<{
  id: LightingTrackKind;
  label: string;
  shortLabel: string;
  voltageLabel: string;
  mountingText: string;
  spotPowerW: number;
}> = [
  {
    id: 'surface_1p',
    label: 'Накладной 1Ф шинопровод (230 В)',
    shortLabel: 'Накладной 230 В',
    voltageLabel: '230 В ~ 50 Гц',
    mountingText: 'Накладной / подвесной 1-фазный шинопровод (L / N / PE)',
    spotPowerW: 18,
  },
  {
    id: 'recessed_1p',
    label: 'Встраиваемый в ГКЛ шинопровод (230 В)',
    shortLabel: 'Встраиваемый ГКЛ 230 В',
    voltageLabel: '230 В ~ 50 Гц',
    mountingText: 'Встраиваемый в гипсокартон/натяжной потолок с боковыми фланцами (L / N / PE)',
    spotPowerW: 18,
  },
  {
    id: 'magnetic_48v',
    label: 'Магнитный трек (48 В DC)',
    shortLabel: 'Магнитный 48 В',
    voltageLabel: '48 В DC (SELV)',
    mountingText: 'Магнитный низковольтный трек 48 В DC (встраиваемый/накладной, +48V / -48V)',
    spotPowerW: 15,
  },
];

export const PROFILE_MOUNT_OPTIONS: Array<{
  id: LightingProfileMountKind;
  label: string;
  shortLabel: string;
  mountingText: string;
}> = [
  {
    id: 'recessed',
    label: 'Встраиваемый профиль (с крыльями под ГКЛ)',
    shortLabel: 'Встраиваемый ГКЛ',
    mountingText: 'Встраиваемый алюминиевый профиль под шпаклёвку/ГКЛ (боковые фланцы)',
  },
  {
    id: 'surface',
    label: 'Накладной П-профиль',
    shortLabel: 'Накладной',
    mountingText: 'Накладной прямой алюминиевый профиль с матовым рассеивателем',
  },
  {
    id: 'corner_45',
    label: 'Угловой профиль 45° (ниша / фартук)',
    shortLabel: 'Угловой 45°',
    mountingText: 'Угловой алюминиевый профиль 45° для ниш, полок и кухонного фартука',
  },
];

export const PROFILE_WATTS_OPTIONS = [9.6, 14.4, 19.2] as const;

export const COLOR_TEMP_OPTIONS: Array<{
  id: LightingColorTempId;
  label: string;
  hex: string;
  emissiveHex: string;
}> = [
  { id: '3000K', label: '3000K Тёплый', hex: '#fef3c7', emissiveHex: '#fbbf24' },
  { id: '4000K', label: '4000K Нейтральный', hex: '#fffbeb', emissiveHex: '#fde68a' },
  { id: '6000K', label: '6000K Холодный', hex: '#f0f9ff', emissiveHex: '#bae6fd' },
];

export const LIGHTING_FINISH_OPTIONS: Array<{
  id: LightingFinishId;
  label: string;
  bodyHex: string;
  accentHex: string;
  roughness: number;
  metalness: number;
}> = [
  {
    id: 'black',
    label: 'Матовый чёрный',
    bodyHex: '#1e293b',
    accentHex: '#334155',
    roughness: 0.44,
    metalness: 0.35,
  },
  {
    id: 'white',
    label: 'Матовый белый',
    bodyHex: '#f8fafc',
    accentHex: '#e2e8f0',
    roughness: 0.32,
    metalness: 0.06,
  },
  {
    id: 'silver',
    label: 'Анодированный алюминий',
    bodyHex: '#cbd5e1',
    accentHex: '#94a3b8',
    roughness: 0.28,
    metalness: 0.78,
  },
];

export function getLightingFinishMeta(id: LightingFinishId) {
  return LIGHTING_FINISH_OPTIONS.find((f) => f.id === id) ?? LIGHTING_FINISH_OPTIONS[0];
}

export function getTrackKindMeta(id: LightingTrackKind) {
  return TRACK_KIND_OPTIONS.find((t) => t.id === id) ?? TRACK_KIND_OPTIONS[0];
}

export function getProfileMountMeta(id: LightingProfileMountKind) {
  return PROFILE_MOUNT_OPTIONS.find((p) => p.id === id) ?? PROFILE_MOUNT_OPTIONS[0];
}

export function getColorTempMeta(id: LightingColorTempId) {
  return COLOR_TEMP_OPTIONS.find((c) => c.id === id) ?? COLOR_TEMP_OPTIONS[0];
}

export function getDefaultLightingState(
  spec?: ParametricLightingSpec | null
): LightingParametricState {
  const kind = spec?.kind ?? 'track_system';
  return {
    kind,
    lengthMm: spec?.defaultLengthMm ?? 1000,
    spotsCount: spec?.defaultSpotsCount ?? 3,
    trackKind: spec?.defaultTrackKind ?? 'surface_1p',
    profileMount: spec?.defaultProfileMount ?? 'recessed',
    wattsPerMeter: spec?.defaultWattsPerMeter ?? 14.4,
    colorTemp: spec?.defaultColorTemp ?? (kind === 'led_profile' ? '3000K' : '4000K'),
    finish: spec?.defaultFinish ?? (kind === 'led_profile' ? 'silver' : 'black'),
    inwardOffsetMm: spec?.defaultInwardOffsetMm ?? (kind === 'led_profile' ? 10 : 12),
  };
}

export function clampLightingState(state: LightingParametricState): LightingParametricState {
  const lengthMm = Math.max(300, Math.min(4000, Math.round(state.lengthMm / 50) * 50));
  const spotsCount = Math.max(0, Math.min(10, Math.round(state.spotsCount)));
  const inwardOffsetMm = Math.max(0, Math.min(35, +state.inwardOffsetMm.toFixed(1)));
  return {
    ...state,
    lengthMm,
    spotsCount,
    inwardOffsetMm,
  };
}

export function getLightingDimensionsMm(state: LightingParametricState): DimensionsMm {
  const s = clampLightingState(state);
  if (s.kind === 'track_system') {
    const height =
      s.trackKind === 'recessed_1p' ? 100 : s.trackKind === 'magnetic_48v' ? 92 : 80;
    const depth =
      s.spotsCount === 0
        ? s.trackKind === 'magnetic_48v'
          ? 46
          : 26
        : s.trackKind === 'magnetic_48v'
        ? 118
        : 135;
    return {
      width: s.lengthMm,
      height,
      depth,
    };
  }
  // led_profile
  const height =
    s.profileMount === 'recessed' ? 42 : s.profileMount === 'corner_45' ? 30 : 24;
  const depth = s.profileMount === 'corner_45' ? 24 : 18;
  return {
    width: s.lengthMm,
    height,
    depth,
  };
}

export function resolveLightingSummary(state: LightingParametricState) {
  const s = clampLightingState(state);
  if (s.kind === 'track_system') {
    const kindMeta = getTrackKindMeta(s.trackKind);
    const totalPowerW = s.spotsCount * kindMeta.spotPowerW;
    const isDc48 = s.trackKind === 'magnetic_48v';
    const currentA = isDc48
      ? +(totalPowerW / 48).toFixed(2)
      : +(totalPowerW / 230).toFixed(2);
    return {
      totalPowerW,
      currentA,
      voltageLabel: kindMeta.voltageLabel,
      mountingText: kindMeta.mountingText,
      summaryLabel: `${s.lengthMm} мм · ${s.spotsCount} светил. · ${totalPowerW} Вт`,
      psuRecommendation: isDc48
        ? `БП 48 В DC ≥ ${Math.max(30, Math.ceil((totalPowerW * 1.25) / 10) * 10)} Вт`
        : 'Прямое питание 230 В ~',
    };
  }
  const mountMeta = getProfileMountMeta(s.profileMount);
  const totalPowerW = +((s.lengthMm / 1000) * s.wattsPerMeter).toFixed(1);
  const currentA = +(totalPowerW / 24).toFixed(2);
  const recommendedPsuW = Math.max(20, Math.ceil((totalPowerW * 1.25) / 10) * 10);
  return {
    totalPowerW,
    currentA,
    voltageLabel: '24 В DC (SELV)',
    mountingText: mountMeta.mountingText,
    summaryLabel: `${s.lengthMm} мм · ${s.wattsPerMeter} Вт/м = ${totalPowerW} Вт`,
    psuRecommendation: `БП 24 В DC ≥ ${recommendedPsuW} Вт`,
  };
}

export function generateLightingConnectors(
  state: LightingParametricState
): ComponentConnector[] {
  const s = clampLightingState(state);
  const dims = getLightingDimensionsMm(s);
  const halfW = dims.width / 2;
  const halfH = dims.height / 2;
  const inward = s.inwardOffsetMm;

  if (s.kind === 'track_system') {
    if (s.trackKind === 'magnetic_48v') {
      return [
        {
          id: 'V_plus',
          connectorKind: 'electrical',
          label: '+48V',
          terminalGroup: 'Питание 48 В DC',
          role: 'power_in',
          clampType: 'screw',
          wireSectionMinMm2: 1.5,
          wireSectionMaxMm2: 2.5,
          torqueNm: 0.6,
          inwardOffsetMm: inward,
          defaultWireColor: '#dc2626',
          pos2d: { x: 0, y: halfH - 10, side: 'left', direction: { dx: -1, dy: 0 } },
          pos3d: { x: -halfW, y: 14, z: -10, side: 'left', direction: { dx: -1, dy: 0, dz: 0 } },
        },
        {
          id: 'V_minus',
          connectorKind: 'electrical',
          label: '-48V',
          terminalGroup: 'Питание 48 В DC',
          role: 'neutral',
          clampType: 'screw',
          wireSectionMinMm2: 1.5,
          wireSectionMaxMm2: 2.5,
          torqueNm: 0.6,
          inwardOffsetMm: inward,
          defaultWireColor: '#0f172a',
          pos2d: { x: 0, y: halfH + 10, side: 'left', direction: { dx: -1, dy: 0 } },
          pos3d: { x: -halfW, y: 14, z: 10, side: 'left', direction: { dx: -1, dy: 0, dz: 0 } },
        },
      ];
    }

    return [
      {
        id: 'L_in',
        connectorKind: 'electrical',
        label: 'L',
        terminalGroup: 'Токоввод трека',
        role: 'power_in',
        clampType: 'screw',
        wireSectionMinMm2: 1.5,
        wireSectionMaxMm2: 2.5,
        torqueNm: 0.7,
        inwardOffsetMm: inward,
        defaultWireColor: '#854d0e',
        pos2d: { x: 0, y: halfH - 12, side: 'left', direction: { dx: -1, dy: 0 } },
        pos3d: { x: -halfW, y: 12, z: -12, side: 'left', direction: { dx: -1, dy: 0, dz: 0 } },
      },
      {
        id: 'N_in',
        connectorKind: 'electrical',
        label: 'N',
        terminalGroup: 'Токоввод трека',
        role: 'neutral',
        clampType: 'screw',
        wireSectionMinMm2: 1.5,
        wireSectionMaxMm2: 2.5,
        torqueNm: 0.7,
        inwardOffsetMm: inward,
        defaultWireColor: '#2563eb',
        pos2d: { x: 0, y: halfH, side: 'left', direction: { dx: -1, dy: 0 } },
        pos3d: { x: -halfW, y: 12, z: 0, side: 'left', direction: { dx: -1, dy: 0, dz: 0 } },
      },
      {
        id: 'PE',
        connectorKind: 'electrical',
        label: 'PE',
        terminalGroup: 'Заземление шины',
        role: 'pe',
        clampType: 'screw',
        wireSectionMinMm2: 1.5,
        wireSectionMaxMm2: 2.5,
        torqueNm: 0.7,
        inwardOffsetMm: inward,
        defaultWireColor: '#16a34a',
        pos2d: { x: 0, y: halfH + 12, side: 'left', direction: { dx: -1, dy: 0 } },
        pos3d: { x: -halfW, y: 12, z: 12, side: 'left', direction: { dx: -1, dy: 0, dz: 0 } },
      },
    ];
  }

  // led_profile (+24V / -24V)
  return [
    {
      id: 'V_plus',
      connectorKind: 'electrical',
      label: '+24V',
      terminalGroup: 'LED 24 В DC',
      role: 'power_in',
      clampType: 'screw',
      wireSectionMinMm2: 0.5,
      wireSectionMaxMm2: 1.5,
      torqueNm: 0.4,
      inwardOffsetMm: inward,
      defaultWireColor: '#dc2626',
      pos2d: { x: 0, y: halfH - 5, side: 'left', direction: { dx: -1, dy: 0 } },
      pos3d: { x: -halfW, y: 8, z: -5, side: 'left', direction: { dx: -1, dy: 0, dz: 0 } },
    },
    {
      id: 'V_minus',
      connectorKind: 'electrical',
      label: '-24V',
      terminalGroup: 'LED 24 В DC',
      role: 'neutral',
      clampType: 'screw',
      wireSectionMinMm2: 0.5,
      wireSectionMaxMm2: 1.5,
      torqueNm: 0.4,
      inwardOffsetMm: inward,
      defaultWireColor: '#0f172a',
      pos2d: { x: 0, y: halfH + 5, side: 'left', direction: { dx: -1, dy: 0 } },
      pos3d: { x: -halfW, y: 8, z: 5, side: 'left', direction: { dx: -1, dy: 0, dz: 0 } },
    },
  ];
}

function computeSpotXs(lengthMm: number, spotsCount: number): number[] {
  if (spotsCount <= 0) return [];
  const leftMargin = 65;
  const rightMargin = 45;
  const usable = Math.max(40, lengthMm - leftMargin - rightMargin);
  if (spotsCount === 1) {
    return [+12];
  }
  const result: number[] = [];
  for (let i = 0; i < spotsCount; i++) {
    const frac = i / (spotsCount - 1);
    const x2d = leftMargin + frac * usable;
    result.push(+(x2d - lengthMm / 2).toFixed(1));
  }
  return result;
}

export function generateLighting3DJson(
  state: LightingParametricState,
  componentCode = 'RUBIM_LIGHT_TRACK'
): Geometry3DSpec {
  const s = clampLightingState(state);
  const dims = getLightingDimensionsMm(s);
  const fin = getLightingFinishMeta(s.finish);
  const temp = getColorTempMeta(s.colorTemp);
  const connectors = generateLightingConnectors(s);

  const materials: Geometry3DSpec['materials'] = {
    body_finish: {
      color: fin.bodyHex,
      roughness: fin.roughness,
      metalness: fin.metalness,
    },
    accent_finish: {
      color: fin.accentHex,
      roughness: Math.min(0.6, fin.roughness + 0.08),
      metalness: Math.max(0.1, fin.metalness * 0.75),
    },
    dark_anthracite: { color: '#1e293b', roughness: 0.44, metalness: 0.35 },
    brass: { color: '#d97706', roughness: 0.28, metalness: 0.86 },
    steel: { color: '#94a3b8', roughness: 0.25, metalness: 0.85 },
    pcb_white: { color: '#f8fafc', roughness: 0.3, metalness: 0.05 },
    led_glow: {
      color: temp.hex,
      roughness: 0.18,
      metalness: 0.02,
      emissive: temp.emissiveHex,
      emissiveIntensity: 0.62,
    },
  };

  const nodes: Primitive3DNode[] = [];
  const halfL = dims.width / 2;

  if (s.kind === 'track_system') {
    const isMagnetic = s.trackKind === 'magnetic_48v';
    const isRecessed = s.trackKind === 'recessed_1p';
    const railH = isMagnetic ? 38 : 22;
    const railZ = isMagnetic ? 42 : 30;
    const feedW = 24;
    const railLen = Math.max(60, dims.width - feedW - 6);
    const railCenterX = +(feedW / 2 - 3).toFixed(1);

    // Торцевой токоввод слева
    nodes.push({
      type: 'box',
      name: 'Track_Power_Feed_Endcap',
      material: 'accent_finish',
      sizeMm: [feedW, railH + 2, railZ + 4],
      positionMm: [+(-halfL + feedW / 2).toFixed(1), (railH + 2) / 2, 0],
    });

    // Основной профиль шинопровода
    nodes.push({
      type: 'box',
      name: 'Track_Busbar_Profile',
      material: 'body_finish',
      sizeMm: [railLen, railH, railZ],
      positionMm: [railCenterX, railH / 2, 0],
    });

    // Встраиваемые фланцы-крылья для ГКЛ
    if (isRecessed || isMagnetic) {
      const flangeW = isRecessed ? 16 : 12;
      nodes.push({
        type: 'box',
        name: 'Track_Recessed_Flange_Top',
        material: 'body_finish',
        sizeMm: [railLen + 4, 3, flangeW],
        positionMm: [railCenterX, railH - 1.5, -(railZ / 2 + flangeW / 2)],
      });
      nodes.push({
        type: 'box',
        name: 'Track_Recessed_Flange_Bottom',
        material: 'body_finish',
        sizeMm: [railLen + 4, 3, flangeW],
        positionMm: [railCenterX, railH - 1.5, +(railZ / 2 + flangeW / 2)],
      });
    }

    // Медные токоведущие шины внутри профиля
    nodes.push({
      type: 'box',
      name: 'Track_Copper_Rail_A',
      material: 'brass',
      sizeMm: [Math.max(40, railLen - 8), 3, 2.5],
      positionMm: [railCenterX, railH - 2, isMagnetic ? -13 : -9],
    });
    nodes.push({
      type: 'box',
      name: 'Track_Copper_Rail_B',
      material: 'brass',
      sizeMm: [Math.max(40, railLen - 8), 3, 2.5],
      positionMm: [railCenterX, railH - 2, isMagnetic ? 13 : 9],
    });

    // Правая заглушка
    nodes.push({
      type: 'box',
      name: 'Track_Dead_End_Cap',
      material: 'steel',
      sizeMm: [6, railH + 1, railZ + 2],
      positionMm: [+(halfL - 3).toFixed(1), (railH + 1) / 2, 0],
    });

    // Светильники на треке (0..10 шт.)
    const spotXs = computeSpotXs(dims.width, s.spotsCount);
    spotXs.forEach((sx, idx) => {
      const tiltDir = idx % 2 === 0 ? 1 : -1;
      if (isMagnetic) {
        // Магнитный трековый модуль (чередование поворотного мини-спота и линейного магнитного модуля)
        nodes.push({
          type: 'box',
          name: `Magnetic_Adapter_${idx + 1}`,
          material: 'dark_anthracite',
          sizeMm: [64, 24, 26],
          positionMm: [sx, railH + 6, 0],
        });
        nodes.push({
          type: 'cylinder',
          name: `Magnetic_Stem_${idx + 1}`,
          material: 'steel',
          radiusTopMm: 5,
          radiusBottomMm: 5,
          heightMm: 18,
          radialSegments: 14,
          positionMm: [sx, railH + 24, 0],
        });
        nodes.push({
          type: 'cylinder',
          name: `Magnetic_Spot_Head_${idx + 1}`,
          material: 'body_finish',
          radiusTopMm: 19,
          radiusBottomMm: 17,
          heightMm: 56,
          radialSegments: 24,
          rotationDeg: [tiltDir * 22, 0, -14],
          positionMm: [sx + 6, railH + 54, tiltDir * 8],
        });
        nodes.push({
          type: 'cylinder',
          name: `Magnetic_Spot_Lens_${idx + 1}`,
          material: 'led_glow',
          radiusTopMm: 15,
          radiusBottomMm: 15,
          heightMm: 4,
          radialSegments: 22,
          rotationDeg: [tiltDir * 22, 0, -14],
          positionMm: [sx + 13, railH + 78, tiltDir * 18],
        });
      } else {
        // Стандартный 1Ф трековый адаптер + поворотный цилиндрический спот
        nodes.push({
          type: 'box',
          name: `Track_Adapter_${idx + 1}`,
          material: 'accent_finish',
          sizeMm: [54, 18, 22],
          positionMm: [sx, railH + 9, 0],
        });
        nodes.push({
          type: 'cylinder',
          name: `Track_Stem_${idx + 1}`,
          material: 'steel',
          radiusTopMm: 6,
          radiusBottomMm: 6,
          heightMm: 24,
          radialSegments: 14,
          positionMm: [sx, railH + 29, 0],
        });
        nodes.push({
          type: 'box',
          name: `Track_Yoke_${idx + 1}`,
          material: 'body_finish',
          sizeMm: [7, 28, 38],
          positionMm: [sx, railH + 49, 0],
        });
        nodes.push({
          type: 'cylinder',
          name: `Track_Spot_Barrel_${idx + 1}`,
          material: 'body_finish',
          radiusTopMm: 23,
          radiusBottomMm: 21,
          heightMm: 72,
          radialSegments: 26,
          rotationDeg: [tiltDir * 24, 0, -16],
          positionMm: [sx + 9, railH + 72, tiltDir * 7],
        });
        nodes.push({
          type: 'cylinder',
          name: `Track_Spot_Lens_${idx + 1}`,
          material: 'led_glow',
          radiusTopMm: 19,
          radiusBottomMm: 19,
          heightMm: 5,
          radialSegments: 24,
          rotationDeg: [tiltDir * 24, 0, -16],
          positionMm: [sx + 18, railH + 102, tiltDir * 21],
        });
      }
    });
  } else {
    // led_profile
    const isRecessed = s.profileMount === 'recessed';
    const isCorner = s.profileMount === 'corner_45';
    const channelLen = Math.max(80, dims.width - 14);

    // Левый торцевой блок с кабельным вводом
    nodes.push({
      type: 'box',
      name: 'Profile_Left_Endcap',
      material: 'accent_finish',
      sizeMm: [10, dims.depth, isRecessed ? 26 : dims.height - 2],
      positionMm: [+(-halfL + 5).toFixed(1), dims.depth / 2, 0],
    });
    // Правая заглушка
    nodes.push({
      type: 'box',
      name: 'Profile_Right_Endcap',
      material: 'accent_finish',
      sizeMm: [6, dims.depth, isRecessed ? 26 : dims.height - 2],
      positionMm: [+(halfL - 3).toFixed(1), dims.depth / 2, 0],
    });

    if (isCorner) {
      // Угловой профиль 45°: основание + вертикальная грань + наклонный рассеиватель
      nodes.push({
        type: 'box',
        name: 'Corner_Profile_Base',
        material: 'body_finish',
        sizeMm: [channelLen, 4, 24],
        positionMm: [2, 2, 0],
      });
      nodes.push({
        type: 'box',
        name: 'Corner_Profile_Backwall',
        material: 'body_finish',
        sizeMm: [channelLen, 20, 4],
        positionMm: [2, 10, -10],
      });
      nodes.push({
        type: 'box',
        name: 'Corner_LED_PCB',
        material: 'pcb_white',
        sizeMm: [channelLen - 4, 2, 12],
        rotationDeg: [45, 0, 0],
        positionMm: [2, 10, 0],
      });
      nodes.push({
        type: 'box',
        name: 'Corner_Opal_Diffuser',
        material: 'led_glow',
        sizeMm: [channelLen - 2, 4, 16],
        rotationDeg: [45, 0, 0],
        positionMm: [2, 13.5, 2.5],
      });
    } else {
      // Прямой П-профиль (или встраиваемый с боковыми фланцами)
      nodes.push({
        type: 'box',
        name: 'Profile_Alum_Channel',
        material: 'body_finish',
        sizeMm: [channelLen, 13, 22],
        positionMm: [2, 6.5, 0],
      });
      if (isRecessed) {
        nodes.push({
          type: 'box',
          name: 'Profile_Recessed_Wing_Top',
          material: 'body_finish',
          sizeMm: [channelLen, 2.5, 9],
          positionMm: [2, 15.5, -15.5],
        });
        nodes.push({
          type: 'box',
          name: 'Profile_Recessed_Wing_Bottom',
          material: 'body_finish',
          sizeMm: [channelLen, 2.5, 9],
          positionMm: [2, 15.5, 15.5],
        });
      }
      nodes.push({
        type: 'box',
        name: 'Profile_LED_Strip_PCB',
        material: 'pcb_white',
        sizeMm: [channelLen - 4, 2, 12],
        positionMm: [2, 12, 0],
      });
      // Диодные точки-кристаллы вдоль ленты
      const diodeCount = Math.min(28, Math.max(6, Math.round(dims.width / 80)));
      for (let i = 0; i < diodeCount; i++) {
        const dx =
          -channelLen / 2 + 16 + (i / Math.max(1, diodeCount - 1)) * (channelLen - 32);
        nodes.push({
          type: 'box',
          name: `LED_SMD_${i + 1}`,
          material: 'brass',
          sizeMm: [5, 1.5, 4],
          positionMm: [+dx.toFixed(1), 13.5, 0],
        });
      }
      nodes.push({
        type: 'box',
        name: 'Profile_Opal_Diffuser',
        material: 'led_glow',
        sizeMm: [channelLen - 2, 4.5, 17],
        positionMm: [2, 15.7, 0],
      });
    }
  }

  // Стальные клеммные винты строго на pos3d.x каждого коннектора
  for (const c of connectors) {
    nodes.push({
      type: 'cylinder',
      name: `Terminal_Screw_${c.id}`,
      material: 'steel',
      radiusTopMm: 2,
      radiusBottomMm: 2,
      heightMm: 3,
      radialSegments: 12,
      positionMm: [c.pos3d.x, c.pos3d.y, c.pos3d.z],
    });
  }

  return {
    version: 1,
    units: 'mm',
    coordinateSystem: 'din_center_x_back_y_center_z',
    componentCode,
    dimensionsMm: dims,
    materials,
    nodes,
  };
}

export function generateLighting2DSvg(
  state: LightingParametricState,
  componentCode = 'RUBIM_LIGHT_TRACK'
): string {
  const s = clampLightingState(state);
  const dims = getLightingDimensionsMm(s);
  const fin = getLightingFinishMeta(s.finish);
  const temp = getColorTempMeta(s.colorTemp);
  const summary = resolveLightingSummary(s);
  const connectors = generateLightingConnectors(s);

  const W = dims.width;
  const H = dims.height;
  const halfH = H / 2;

  let bodyMarkup = '';

  if (s.kind === 'track_system') {
    const isMagnetic = s.trackKind === 'magnetic_48v';
    const isRecessed = s.trackKind === 'recessed_1p';
    const railY = halfH - (isMagnetic ? 20 : 17);
    const railH = isMagnetic ? 40 : 34;
    const spotXs = computeSpotXs(W, s.spotsCount);

    bodyMarkup = `
    <defs>
      <linearGradient id="${componentCode}_rail" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="${fin.bodyHex}" />
        <stop offset="100%" stop-color="${fin.accentHex}" />
      </linearGradient>
    </defs>
    ${
      isRecessed || isMagnetic
        ? `<rect x="2" y="${railY - 11}" width="${W - 4}" height="${railH + 22}" rx="2" fill="none" stroke="#64748b" stroke-width="0.7" stroke-dasharray="6 3" />`
        : ''
    }
    <rect x="2" y="${railY}" width="${W - 4}" height="${railH}" rx="2" fill="url(#${componentCode}_rail)" stroke="#0f172a" stroke-width="0.9" />
    <!-- Токоввод слева -->
    <rect x="2" y="${railY - 2}" width="26" height="${railH + 4}" rx="2" fill="#475569" stroke="#0f172a" stroke-width="0.8" />
    ${
      isMagnetic
        ? `
      <text x="14" y="${halfH - 8}" font-family="Arial, sans-serif" font-size="3.8" font-weight="700" fill="#fca5a5" text-anchor="middle">+48V</text>
      <text x="14" y="${halfH + 11}" font-family="Arial, sans-serif" font-size="3.8" font-weight="700" fill="#cbd5e1" text-anchor="middle">-48V</text>
    `
        : `
      <text x="14" y="${halfH - 10}" font-family="Arial, sans-serif" font-size="3.8" font-weight="700" fill="#fde68a" text-anchor="middle">L</text>
      <text x="14" y="${halfH + 1.5}" font-family="Arial, sans-serif" font-size="3.8" font-weight="700" fill="#93c5fd" text-anchor="middle">N</text>
      <text x="14" y="${halfH + 13}" font-family="Arial, sans-serif" font-size="3.8" font-weight="700" fill="#86efac" text-anchor="middle">PE</text>
    `
    }
    <!-- Токоведущие шины -->
    <line x1="28" y1="${railY + 8}" x2="${W - 8}" y2="${railY + 8}" stroke="#d97706" stroke-width="1.3" />
    <line x1="28" y1="${railY + railH - 8}" x2="${W - 8}" y2="${railY + railH - 8}" stroke="#d97706" stroke-width="1.3" />
    <!-- Светильники на треке -->
    ${spotXs
      .map((sx) => {
        const cx = +(sx + W / 2).toFixed(1);
        return `
      <rect x="${cx - 22}" y="${halfH - 12}" width="44" height="24" rx="2" fill="#0f172a" stroke="#94a3b8" stroke-width="0.6" />
      <circle cx="${cx + 10}" cy="${halfH}" r="${isMagnetic ? 14 : 17}" fill="${fin.bodyHex}" stroke="#0f172a" stroke-width="0.8" />
      <circle cx="${cx + 10}" cy="${halfH}" r="${isMagnetic ? 9 : 11}" fill="${temp.hex}" stroke="#d97706" stroke-width="0.5" />
    `;
      })
      .join('')}
    <!-- Размерная подпись -->
    <text x="${W / 2}" y="13" font-family="Arial, sans-serif" font-size="6.4" font-weight="700" fill="#0f172a" text-anchor="middle">${
      isMagnetic ? 'МАГНИТНЫЙ ТРЕК 48В' : isRecessed ? 'ВСТРАИВАЕМЫЙ ТРЕК' : 'ТРЕК-ШИНОПРОВОД'
    } · L = ${W} мм</text>
    <text x="${W / 2}" y="${H - 5}" font-family="Arial, sans-serif" font-size="5" fill="#475569" text-anchor="middle">${s.spotsCount} светил. · ${summary.totalPowerW} Вт · ${summary.voltageLabel}</text>
    `;
  } else {
    // led_profile
    const isRecessed = s.profileMount === 'recessed';
    const isCorner = s.profileMount === 'corner_45';
    const profH = isRecessed ? 22 : isCorner ? 18 : 16;
    const profY = halfH - profH / 2;
    const mountMeta = getProfileMountMeta(s.profileMount);

    bodyMarkup = `
    <defs>
      <linearGradient id="${componentCode}_glow" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="${temp.hex}" />
        <stop offset="50%" stop-color="#ffffff" />
        <stop offset="100%" stop-color="${temp.hex}" />
      </linearGradient>
    </defs>
    ${
      isRecessed
        ? `<rect x="4" y="${profY - 7}" width="${W - 8}" height="${profH + 14}" rx="1.5" fill="${fin.accentHex}" stroke="#475569" stroke-width="0.5" stroke-dasharray="5 2.5" />`
        : ''
    }
    <rect x="2" y="${profY}" width="${W - 4}" height="${profH}" rx="2" fill="${fin.bodyHex}" stroke="#0f172a" stroke-width="0.7" />
    <rect x="14" y="${profY + 3}" width="${W - 22}" height="${profH - 6}" rx="1.5" fill="url(#${componentCode}_glow)" stroke="#d97706" stroke-width="0.4" />
    ${
      isCorner
        ? `<line x1="14" y1="${profY + profH / 2}" x2="${W - 8}" y2="${profY + profH / 2}" stroke="#94a3b8" stroke-width="0.5" stroke-dasharray="3 2" />`
        : ''
    }
    <rect x="2" y="${profY}" width="12" height="${profH}" rx="1.5" fill="#334155" stroke="#0f172a" stroke-width="0.6" />
    <text x="8" y="${halfH - 2}" font-family="Arial, sans-serif" font-size="2.8" font-weight="700" fill="#fca5a5" text-anchor="middle">+</text>
    <text x="8" y="${halfH + 4.5}" font-family="Arial, sans-serif" font-size="2.8" font-weight="700" fill="#cbd5e1" text-anchor="middle">-</text>
    <text x="${W / 2}" y="${H - 2}" font-family="Arial, sans-serif" font-size="4.4" font-weight="700" fill="#0f172a" text-anchor="middle">LED ПРОФИЛЬ (${mountMeta.shortLabel}) · L=${W} мм · ${s.wattsPerMeter} Вт/м (${summary.totalPowerW} Вт) · ${s.colorTemp}</text>
    `;
  }

  const connectorMarkup = connectors
    .map(
      (c) =>
        `    <g data-point-id="${c.id}" data-terminal="${c.label}" data-label="${c.label}" data-role="${c.role}" data-inward-offset="${c.inwardOffsetMm ?? 10}" data-x="${c.pos2d.x}" data-y="${c.pos2d.y}">` +
        `<circle cx="${c.pos2d.x}" cy="${c.pos2d.y}" r="0.6" fill="none" stroke="none" /></g>`
    )
    .join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" id="${componentCode}">
  <g id="layer_body">
${bodyMarkup.trimEnd()}
  </g>
  <g id="layer_connectors">
${connectorMarkup}
  </g>
</svg>
`;
}

export function generateLightingUgoSvg(
  state: LightingParametricState,
  componentCode = 'RUBIM_LIGHT_TRACK'
): string {
  const s = clampLightingState(state);
  const summary = resolveLightingSummary(s);

  if (s.kind === 'track_system') {
    const visibleSpots = Math.min(6, Math.max(0, s.spotsCount));
    const widthMm = Math.max(64, 34 + visibleSpots * 14);
    const railStart = 8;
    const railEnd = widthMm - 8;
    const spotMarkup = Array.from({ length: visibleSpots }, (_, i) => {
      const cx =
        visibleSpots === 1
          ? widthMm / 2
          : railStart + 10 + (i / (visibleSpots - 1)) * (railEnd - railStart - 20);
      return `
        <rect x="${(cx - 2.6).toFixed(1)}" y="10" width="5.2" height="5" fill="#0f172a" />
        <line x1="${cx.toFixed(1)}" y1="15" x2="${cx.toFixed(1)}" y2="19" stroke="#0f172a" stroke-width="0.55" />
        <polygon points="${(cx - 4.5).toFixed(1)},19 ${(cx + 4.5).toFixed(1)},19 ${(cx + 6).toFixed(1)},28 ${(cx - 6).toFixed(1)},28" fill="none" stroke="#0f172a" stroke-width="0.6" />
      `;
    }).join('');

    const kindShort =
      s.trackKind === 'magnetic_48v'
        ? 'МАГН. ТРЕК 48В'
        : s.trackKind === 'recessed_1p'
        ? 'ВСТР. ТРЕК'
        : 'ТРЕК (ШИНА)';

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${widthMm}mm" height="48mm" viewBox="0 0 ${widthMm} 48" id="${componentCode}_UGO">
  <line x1="${railStart}" y1="11.5" x2="${railEnd}" y2="11.5" stroke="#0f172a" stroke-width="0.95" />
  <line x1="${railStart}" y1="14" x2="${railEnd}" y2="14" stroke="#0f172a" stroke-width="0.45" />
  ${s.trackKind === 'recessed_1p' ? `<line x1="${railStart}" y1="8.5" x2="${railEnd}" y2="8.5" stroke="#0f172a" stroke-width="0.35" stroke-dasharray="2 1.2" />` : ''}
  ${spotMarkup}
  <text x="${railEnd - 2}" y="7.5" font-family="Arial, sans-serif" font-size="4" font-weight="700" fill="#0f172a" text-anchor="end">EL (${s.spotsCount}×)</text>
  <text x="${widthMm / 2}" y="37" font-family="Arial, sans-serif" font-size="3.4" font-weight="700" fill="#0f172a" text-anchor="middle">${kindShort} · L=${s.lengthMm} мм</text>
  <text x="${widthMm / 2}" y="42.5" font-family="Arial, sans-serif" font-size="2.8" fill="#0f172a" text-anchor="middle">${s.spotsCount} светил. · ${summary.totalPowerW} Вт · ${summary.voltageLabel}</text>
</svg>
`;
  }

  // led_profile
  const mountMeta = getProfileMountMeta(s.profileMount);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64mm" height="46mm" viewBox="0 0 64 46" id="${componentCode}_UGO">
  <!-- Линейный светильник / LED профиль (ГОСТ) -->
  <line x1="6" y1="18" x2="12" y2="18" stroke="#0f172a" stroke-width="0.55" />
  <rect x="12" y="13" width="40" height="10" fill="none" stroke="#0f172a" stroke-width="0.65" />
  ${s.profileMount === 'recessed' ? `<line x1="10" y1="10.5" x2="54" y2="10.5" stroke="#0f172a" stroke-width="0.35" stroke-dasharray="2 1.2" />` : ''}
  <!-- Диод внутри (символ LED) -->
  <polygon points="27,15.5 27,20.5 33,18" fill="none" stroke="#0f172a" stroke-width="0.5" />
  <line x1="33" y1="15.5" x2="33" y2="20.5" stroke="#0f172a" stroke-width="0.5" />
  <line x1="35" y1="14.5" x2="37.5" y2="12.5" stroke="#0f172a" stroke-width="0.4" />
  <line x1="37" y1="16" x2="39.5" y2="14" stroke="#0f172a" stroke-width="0.4" />
  <text x="54" y="16" font-family="Arial, sans-serif" font-size="4.2" font-weight="700" fill="#0f172a">EL</text>
  <text x="32" y="32" font-family="Arial, sans-serif" font-size="3.3" font-weight="700" fill="#0f172a" text-anchor="middle">LED ПРОФИЛЬ · L=${s.lengthMm} мм</text>
  <text x="32" y="37.5" font-family="Arial, sans-serif" font-size="2.7" fill="#0f172a" text-anchor="middle">${mountMeta.shortLabel} · ${s.wattsPerMeter} Вт/м = ${summary.totalPowerW} Вт</text>
  <text x="32" y="42.5" font-family="Arial, sans-serif" font-size="2.6" fill="#0f172a" text-anchor="middle">24 В DC · ${s.colorTemp}</text>
</svg>
`;
}

export function serializeLightingStateQuery(state: LightingParametricState): string {
  const s = clampLightingState(state);
  const params = new URLSearchParams();
  params.set('lkind', s.kind);
  params.set('llen', String(s.lengthMm));
  params.set('lspots', String(s.spotsCount));
  params.set('ltrack', s.trackKind);
  params.set('lpmount', s.profileMount);
  params.set('lwpm', String(s.wattsPerMeter));
  params.set('lcct', s.colorTemp);
  params.set('lfin', s.finish);
  params.set('linw', String(s.inwardOffsetMm));
  return params.toString();
}

export function parseLightingStateFromSearchParams(
  params: URLSearchParams,
  spec: ParametricLightingSpec
): LightingParametricState {
  const def = getDefaultLightingState(spec);
  const rawLen = Number(params.get('llen'));
  const rawSpots = Number(params.get('lspots'));
  const rawWpm = Number(params.get('lwpm'));
  const rawInw = Number(params.get('linw'));
  const rawTrack = params.get('ltrack');
  const rawMount = params.get('lpmount');
  const rawCct = params.get('lcct');
  const rawFin = params.get('lfin');

  return clampLightingState({
    kind: spec.kind,
    lengthMm: Number.isFinite(rawLen) && rawLen >= 300 ? rawLen : def.lengthMm,
    spotsCount: Number.isFinite(rawSpots) && rawSpots >= 0 ? rawSpots : def.spotsCount,
    trackKind:
      rawTrack === 'surface_1p' || rawTrack === 'recessed_1p' || rawTrack === 'magnetic_48v'
        ? rawTrack
        : def.trackKind,
    profileMount:
      rawMount === 'recessed' || rawMount === 'surface' || rawMount === 'corner_45'
        ? rawMount
        : def.profileMount,
    wattsPerMeter:
      rawWpm === 9.6 || rawWpm === 14.4 || rawWpm === 19.2 ? rawWpm : def.wattsPerMeter,
    colorTemp:
      rawCct === '3000K' || rawCct === '4000K' || rawCct === '6000K' ? rawCct : def.colorTemp,
    finish:
      rawFin === 'black' || rawFin === 'white' || rawFin === 'silver' ? rawFin : def.finish,
    inwardOffsetMm: Number.isFinite(rawInw) && rawInw >= 0 ? rawInw : def.inwardOffsetMm,
  });
}

export function applyLightingConfigToComponent(
  component: LibraryComponent,
  state: LightingParametricState
): LibraryComponent {
  const s = clampLightingState(state);
  const dims = getLightingDimensionsMm(s);
  const conns = generateLightingConnectors(s);
  const geo3d = generateLighting3DJson(s, component.code);
  const svg2d = generateLighting2DSvg(s, component.code);
  const svgUgo = generateLightingUgoSvg(s, component.code);
  const summary = resolveLightingSummary(s);
  const fin = getLightingFinishMeta(s.finish);

  return {
    ...component,
    svgContent: svg2d,
    ugoSvgContent: svgUgo,
    geometry3dJson: geo3d,
    geometry3dContent: JSON.stringify(geo3d, null, 2),
    connectors: conns,
    meta: {
      ...component.meta,
      dimensionsMm: dims,
      poles:
        s.kind === 'track_system'
          ? s.trackKind === 'magnetic_48v'
            ? `Магнитный 48В (+48V / -48V), ${s.spotsCount} светил.`
            : `1Ф шинопровод (L + N + PE), ${s.spotsCount} светил.`
          : `LED 24 В DC (+24V / -24V), ${s.wattsPerMeter} Вт/м`,
      powerW: `${summary.totalPowerW} Вт`,
      ratedCurrent: `${summary.totalPowerW} Вт (${summary.currentA} А)`,
      voltage: summary.voltageLabel,
      finish: fin.label,
      mounting: summary.mountingText,
    },
  };
}
