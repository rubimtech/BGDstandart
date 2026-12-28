import type {
  ComponentConnector,
  DimensionsMm,
  Geometry3DSpec,
  LibraryComponent,
  ParametricSlotDiffuserSpec,
  Primitive3DNode,
  SlotDiffuserAirflowMode,
  SlotDiffuserFinishId,
  SlotDiffuserJetMode,
  SlotDiffuserMountKind,
  SlotDiffuserSelectionMode,
  SlotDiffuserSpigotLayout,
  SlotDiffuserView3DMode,
} from './library-types';
import { directionFor2DSide, directionFor3DSide } from './connectors-utils';

export type SlotDiffuserSpigotDnMode = 'auto' | 100 | 125 | 160 | 200;

export interface SlotDiffuserParametricState {
  kind: 'linear_slot_diffuser' | 'shadow_slot_diffuser';
  selectionMode: SlotDiffuserSelectionMode;
  targetAirflowM3h: number;
  maxSlotVelocityMs: number;
  maxDuctVelocityMs: number;
  spigotDnMode: SlotDiffuserSpigotDnMode;
  lengthMm: number;
  slotsCount: number;
  mountKind: SlotDiffuserMountKind;
  airflowMode: SlotDiffuserAirflowMode;
  spigotLayout: SlotDiffuserSpigotLayout;
  spigotDn: 100 | 125 | 160 | 200;
  spigotCount: 1 | 2 | 3 | 4;
  finish: SlotDiffuserFinishId;
  hasDamper: boolean;
  insulatedPlenum: boolean;
  inwardOffsetMm: number;
  viewPlacement3d: SlotDiffuserView3DMode;
  showCfdJet: boolean;
  jetMode: SlotDiffuserJetMode;
}

export const SLOT_LENGTH_PRESETS = [500, 800, 1000, 1200, 1500, 2000] as const;

export const SLOT_DN_OPTIONS: Array<100 | 125 | 160 | 200> = [100, 125, 160, 200];

export const SLOT_MAX_VELOCITY_OPTIONS = [2.0, 2.5, 3.0, 3.5] as const;
export const DUCT_MAX_VELOCITY_OPTIONS = [3.0, 3.5, 4.0, 5.0] as const;

export const SLOT_FINISH_OPTIONS: Array<{
  id: SlotDiffuserFinishId;
  label: string;
  shortLabel: string;
  bodyHex: string;
  rimHex: string;
  vaneHex: string;
}> = [
  {
    id: 'white',
    label: 'Белый матовый (RAL 9016)',
    shortLabel: 'RAL 9016',
    bodyHex: '#f8fafc',
    rimHex: '#e2e8f0',
    vaneHex: '#cbd5e1',
  },
  {
    id: 'black',
    label: 'Чёрный матовый (RAL 9005)',
    shortLabel: 'RAL 9005',
    bodyHex: '#18181b',
    rimHex: '#27272a',
    vaneHex: '#3f3f46',
  },
  {
    id: 'silver',
    label: 'Анодированный алюминий (SAA)',
    shortLabel: 'Алюм. SAA',
    bodyHex: '#cbd5e1',
    rimHex: '#94a3b8',
    vaneHex: '#64748b',
  },
];

export const SLOT_MOUNT_OPTIONS: Array<{
  id: SlotDiffuserMountKind;
  label: string;
  shortLabel: string;
}> = [
  { id: 'framed', label: 'Рамочный (видимый кант 12 мм)', shortLabel: 'Рамочный' },
  { id: 'frameless', label: 'Скрытый под шпаклёвку (ГКЛ)', shortLabel: 'Скрытый ГКЛ' },
];

export const SLOT_SPIGOT_LAYOUT_OPTIONS: Array<{
  id: SlotDiffuserSpigotLayout;
  label: string;
  shortLabel: string;
}> = [
  { id: 'side_top', label: 'Боковая врезка в КСД (сбоку)', shortLabel: 'Боковая КСД' },
  { id: 'end_left', label: 'Торцевая врезка в КСД (с торца)', shortLabel: 'Торцевая КСД' },
];

export const SLOT_VIEW_3D_OPTIONS: Array<{
  id: SlotDiffuserView3DMode;
  label: string;
}> = [
  { id: 'isolated', label: 'Прибор / КСД' },
  { id: 'ceiling', label: 'В потолке' },
  { id: 'wall', label: 'В стене' },
];

export const SLOT_JET_MODE_OPTIONS: Array<{
  id: SlotDiffuserJetMode;
  label: string;
}> = [
  { id: 'coanda', label: 'Настил (Коанда)' },
  { id: 'angled', label: 'Веер 35°' },
  { id: 'vertical', label: 'Вниз' },
];

export function clampSlotLength(val: number, min = 400, max = 2500): number {
  const n = Math.round((Number.isFinite(val) ? val : 1000) / 50) * 50;
  return Math.max(min, Math.min(max, n));
}

export function getSlotFinishMeta(finish: SlotDiffuserFinishId) {
  return SLOT_FINISH_OPTIONS.find((f) => f.id === finish) ?? SLOT_FINISH_OPTIONS[0];
}

export function getMaxSpigotsForLength(
  lengthMm: number,
  spigotLayout: SlotDiffuserSpigotLayout,
  spigotDn: number
): 1 | 2 | 3 | 4 {
  if (spigotLayout === 'end_left') return 1;
  const minPitch = spigotDn + 130;
  const count = Math.max(1, Math.min(4, Math.floor(lengthMm / minPitch)));
  return count as 1 | 2 | 3 | 4;
}

/**
 * Автоматический подбор числа щелей, диаметра и количества патрубков КСД
 * по требуемому расходу воздуха L (м³/ч) и предельным скоростям v_щ / v_п.
 */
export function computeAutoVentilationSelection(params: {
  kind: 'linear_slot_diffuser' | 'shadow_slot_diffuser';
  targetAirflowM3h: number;
  lengthMm: number;
  maxSlotVelocityMs: number;
  maxDuctVelocityMs: number;
  spigotLayout: SlotDiffuserSpigotLayout;
  spigotDnMode: SlotDiffuserSpigotDnMode;
}): {
  slotsCount: 1 | 2 | 3 | 4;
  spigotDn: 100 | 125 | 160 | 200;
  spigotCount: 1 | 2 | 3 | 4;
  recommendedMinLengthMm: number;
  slotVelocityExceeded: boolean;
  ductVelocityExceeded: boolean;
} {
  const isShadow = params.kind === 'shadow_slot_diffuser';
  const maxSlots = isShadow ? 2 : 4;
  const slotOpeningMm = isShadow ? 20 : 18;
  const effLengthM = Math.max(0.2, (clampSlotLength(params.lengthMm) - 24) / 1000);
  const singleSlotAreaM2 = effLengthM * (slotOpeningMm / 1000) * 0.78;
  const targetL = Math.max(30, params.targetAirflowM3h);

  const rawSlots = Math.ceil(targetL / (3600 * Math.max(0.8, params.maxSlotVelocityMs) * singleSlotAreaM2));
  const slotsCount = Math.max(1, Math.min(maxSlots, rawSlots)) as 1 | 2 | 3 | 4;
  const actualSlotVel = targetL / (3600 * (singleSlotAreaM2 * slotsCount));
  const slotVelocityExceeded = actualSlotVel > params.maxSlotVelocityMs * 1.04;

  // Подбор патрубка КСД (Ø и количество)
  const dnArea = (dn: number) => Math.PI * Math.pow(dn / 1000 / 2, 2);
  let chosenDn: 100 | 125 | 160 | 200 = 125;
  let chosenCount: 1 | 2 | 3 | 4 = 1;

  if (params.spigotDnMode !== 'auto') {
    chosenDn = params.spigotDnMode;
    const maxFit = getMaxSpigotsForLength(params.lengthMm, params.spigotLayout, chosenDn);
    const needed = Math.ceil(
      targetL / (3600 * Math.max(1.0, params.maxDuctVelocityMs) * dnArea(chosenDn))
    );
    chosenCount = Math.max(1, Math.min(maxFit, needed)) as 1 | 2 | 3 | 4;
  } else {
    // Автовыбор: для длинных решёток (≥1200 мм) или больших расходов предпочитаем равномерное распределение 2..3 патрубками Ø125/160
    const preferredOrder: Array<{ dn: 100 | 125 | 160 | 200; count: 1 | 2 | 3 | 4 }> = [];
    const maxIdealSpigots = params.spigotLayout === 'end_left' ? 1 : params.lengthMm >= 1600 ? 4 : params.lengthMm >= 1100 ? 3 : params.lengthMm >= 800 ? 2 : 1;

    for (const dn of SLOT_DN_OPTIONS) {
      const maxFit = Math.min(
        maxIdealSpigots,
        getMaxSpigotsForLength(params.lengthMm, params.spigotLayout, dn)
      );
      for (let cnt = 1; cnt <= maxFit; cnt++) {
        preferredOrder.push({ dn, count: cnt as 1 | 2 | 3 | 4 });
      }
    }
    // Сортируем по минимальному достаточному сечению и предпочтению Ø125/Ø160 при расходе ≥ 180 м³/ч
    preferredOrder.sort((a, b) => {
      const totalAreaA = a.count * dnArea(a.dn);
      const totalAreaB = b.count * dnArea(b.dn);
      const okA = targetL / (3600 * totalAreaA) <= params.maxDuctVelocityMs;
      const okB = targetL / (3600 * totalAreaB) <= params.maxDuctVelocityMs;
      if (okA !== okB) return okA ? -1 : 1;
      // Для длинных решёток >= 1200 мм и L >= 220 м³/ч предпочитаем >= 2 врезок для равномерного статического давления
      if (params.spigotLayout === 'side_top' && params.lengthMm >= 1200 && targetL >= 220) {
        const multiA = a.count >= 2 ? 0 : 1;
        const multiB = b.count >= 2 ? 0 : 1;
        if (multiA !== multiB) return multiA - multiB;
      }
      return totalAreaA - totalAreaB;
    });

    if (preferredOrder.length > 0) {
      chosenDn = preferredOrder[0].dn;
      chosenCount = preferredOrder[0].count;
    }
  }

  const actualDuctVel = targetL / (3600 * (chosenCount * dnArea(chosenDn)));
  const ductVelocityExceeded = actualDuctVel > params.maxDuctVelocityMs * 1.05;

  const minEffLengthMm = Math.ceil(
    (targetL / (3600 * Math.max(0.8, params.maxSlotVelocityMs) * maxSlots * (slotOpeningMm / 1000) * 0.78)) *
      1000 +
      24
  );
  const recommendedMinLengthMm = clampSlotLength(
    Math.ceil(minEffLengthMm / 100) * 100,
    400,
    2500
  );

  return {
    slotsCount,
    spigotDn: chosenDn,
    spigotCount: chosenCount,
    recommendedMinLengthMm,
    slotVelocityExceeded,
    ductVelocityExceeded,
  };
}

export function applyAutoCalculationToState(
  state: SlotDiffuserParametricState
): SlotDiffuserParametricState {
  if (state.selectionMode !== 'auto') {
    const maxFit = getMaxSpigotsForLength(state.lengthMm, state.spigotLayout, state.spigotDn);
    return {
      ...state,
      spigotCount: Math.min(state.spigotCount, maxFit) as 1 | 2 | 3 | 4,
    };
  }
  const calc = computeAutoVentilationSelection({
    kind: state.kind,
    targetAirflowM3h: state.targetAirflowM3h,
    lengthMm: state.lengthMm,
    maxSlotVelocityMs: state.maxSlotVelocityMs,
    maxDuctVelocityMs: state.maxDuctVelocityMs,
    spigotLayout: state.spigotLayout,
    spigotDnMode: state.spigotDnMode,
  });
  return {
    ...state,
    slotsCount: calc.slotsCount,
    spigotDn: calc.spigotDn,
    spigotCount: calc.spigotCount,
  };
}

export function getDefaultSlotDiffuserState(
  spec?: ParametricSlotDiffuserSpec
): SlotDiffuserParametricState {
  const kind = spec?.kind ?? 'linear_slot_diffuser';
  const base: SlotDiffuserParametricState = {
    kind,
    selectionMode: spec?.defaultSelectionMode ?? 'auto',
    targetAirflowM3h: spec?.defaultTargetAirflowM3h ?? (kind === 'shadow_slot_diffuser' ? 120 : 210),
    maxSlotVelocityMs: spec?.defaultMaxSlotVelocityMs ?? 2.8,
    maxDuctVelocityMs: spec?.defaultMaxDuctVelocityMs ?? 3.8,
    spigotDnMode: 'auto',
    lengthMm: spec?.defaultLengthMm ?? 1000,
    slotsCount:
      kind === 'shadow_slot_diffuser'
        ? Math.min(2, Math.max(1, spec?.defaultSlotsCount ?? 1))
        : Math.min(4, Math.max(1, spec?.defaultSlotsCount ?? 2)),
    mountKind: spec?.defaultMountKind ?? (kind === 'shadow_slot_diffuser' ? 'frameless' : 'framed'),
    airflowMode: spec?.defaultAirflowMode ?? 'supply',
    spigotLayout: spec?.defaultSpigotLayout ?? 'side_top',
    spigotDn: spec?.defaultSpigotDn ?? 125,
    spigotCount: spec?.defaultSpigotCount ?? 1,
    finish: spec?.defaultFinish ?? 'white',
    hasDamper: spec?.defaultHasDamper ?? true,
    insulatedPlenum: spec?.defaultInsulatedPlenum ?? true,
    inwardOffsetMm: spec?.defaultInwardOffsetMm ?? 40,
    viewPlacement3d: spec?.defaultViewPlacement3d ?? 'ceiling',
    showCfdJet: spec?.defaultShowCfdJet ?? true,
    jetMode: spec?.defaultJetMode ?? 'coanda',
  };
  return applyAutoCalculationToState(base);
}

export function getEffectiveSpigotCount(state: SlotDiffuserParametricState): 1 | 2 | 3 | 4 {
  if (state.spigotLayout === 'end_left') return 1;
  const maxFit = getMaxSpigotsForLength(state.lengthMm, state.spigotLayout, state.spigotDn);
  return Math.max(1, Math.min(maxFit, state.spigotCount)) as 1 | 2 | 3 | 4;
}

export function getSpigotXOffsets(lengthMm: number, count: 1 | 2 | 3 | 4): number[] {
  if (count === 1) return [0];
  const span = Math.max(200, lengthMm - 160);
  const step = span / count;
  return Array.from({ length: count }, (_, i) => +((i - (count - 1) / 2) * step).toFixed(1));
}

export function getSlotGeometryLayout(state: SlotDiffuserParametricState) {
  const isShadow = state.kind === 'shadow_slot_diffuser';
  const slotsCount = isShadow
    ? Math.max(1, Math.min(2, Math.round(state.slotsCount)))
    : Math.max(1, Math.min(4, Math.round(state.slotsCount)));
  const lengthMm = clampSlotLength(state.lengthMm);
  const slotOpeningMm = isShadow ? 20 : 18;
  const slotPitchMm = isShadow ? 28 : 30;
  const grilleBodyWidthZ = (slotsCount - 1) * slotPitchMm + slotOpeningMm + 22;
  const plenumPaddingZ = state.insulatedPlenum ? 38 : 28;
  const plenumWidthZ = Math.max(grilleBodyWidthZ + 24, state.spigotDn + plenumPaddingZ);
  const plenumDepthY = Math.max(150, state.spigotDn + (state.insulatedPlenum ? 58 : 48));
  const collarNeckY = 20;
  const totalDepthY = plenumDepthY + collarNeckY;
  const spigotProtrudeMm = 50;
  const effSpigotCount = getEffectiveSpigotCount(state);

  const dims: DimensionsMm =
    state.spigotLayout === 'end_left'
      ? {
          width: +(lengthMm + spigotProtrudeMm).toFixed(1),
          height: +plenumWidthZ.toFixed(1),
          depth: +totalDepthY.toFixed(1),
        }
      : {
          width: +lengthMm.toFixed(1),
          height: +(plenumWidthZ + spigotProtrudeMm).toFixed(1),
          depth: +totalDepthY.toFixed(1),
        };

  const plenumCenterX = state.spigotLayout === 'end_left' ? spigotProtrudeMm / 2 : 0;
  const plenumCenterZ = state.spigotLayout === 'side_top' ? spigotProtrudeMm / 2 : 0;
  const spigotAxisY = +(plenumDepthY * 0.5).toFixed(1);

  return {
    isShadow,
    slotsCount,
    lengthMm,
    slotOpeningMm,
    slotPitchMm,
    grilleBodyWidthZ,
    plenumWidthZ,
    plenumDepthY,
    collarNeckY,
    totalDepthY,
    spigotProtrudeMm,
    effSpigotCount,
    plenumCenterX,
    plenumCenterZ,
    spigotAxisY,
    dims,
  };
}

export function getSlotDiffuserDimensionsMm(state: SlotDiffuserParametricState): DimensionsMm {
  return getSlotGeometryLayout(state).dims;
}

export function resolveSlotDiffuserAerodynamics(state: SlotDiffuserParametricState) {
  const layout = getSlotGeometryLayout(state);
  const effLengthM = Math.max(0.2, (layout.lengthMm - 24) / 1000);
  const freeAreaM2 = +(effLengthM * (layout.slotOpeningMm / 1000) * layout.slotsCount * 0.78).toFixed(
    4
  );

  const ratedAirflowM3h =
    state.selectionMode === 'auto'
      ? Math.round(state.targetAirflowM3h)
      : Math.round(freeAreaM2 * 3.0 * 3600);

  const slotVelocityMs = +(ratedAirflowM3h / 3600 / Math.max(0.002, freeAreaM2)).toFixed(2);
  const ductAreaM2 =
    layout.effSpigotCount * Math.PI * Math.pow(state.spigotDn / 1000 / 2, 2);
  const ductVelocityMs = +(ratedAirflowM3h / 3600 / Math.max(0.004, ductAreaM2)).toFixed(2);
  const pressureDropPa = Math.round(
    8 +
      slotVelocityMs * slotVelocityMs * 2.1 +
      ductVelocityMs * ductVelocityMs * (state.hasDamper ? 2.2 : 1.3)
  );
  const noiseDba = Math.max(
    16,
    Math.min(
      52,
      Math.round(
        15 +
          26 * Math.log10(Math.max(1.1, slotVelocityMs)) +
          5 * Math.log10(Math.max(0.5, effLengthM)) +
          (state.hasDamper && ductVelocityMs > 4.2 ? 3 : 0)
      )
    )
  );

  // Дальнобойность струи (м) до скоростей 0.2 м/с и 0.5 м/с по формуле щелевой струи
  const effectiveSlotWidthM = (layout.slotOpeningMm / 1000) * layout.slotsCount * 0.78;
  const coandaFactor =
    state.airflowMode === 'exhaust'
      ? 0.45
      : state.viewPlacement3d === 'wall' || state.jetMode === 'coanda'
      ? 1.41
      : state.jetMode === 'angled'
      ? 1.1
      : 1.0;
  const kThrow = 1.95 * coandaFactor;
  const throwDistance02M = +(
    Math.max(0.4, Math.min(9.5, (kThrow * slotVelocityMs * Math.sqrt(effectiveSlotWidthM)) / 0.2))
  ).toFixed(2);
  const throwDistance05M = +(throwDistance02M * 0.44).toFixed(2);

  const weightKg = +(
    (layout.lengthMm / 1000) *
      (1.55 + layout.slotsCount * 0.55 + (state.insulatedPlenum ? 0.45 : 0)) +
    layout.effSpigotCount * 0.35
  ).toFixed(2);

  const autoReport = computeAutoVentilationSelection({
    kind: state.kind,
    targetAirflowM3h: ratedAirflowM3h,
    lengthMm: layout.lengthMm,
    maxSlotVelocityMs: state.maxSlotVelocityMs,
    maxDuctVelocityMs: state.maxDuctVelocityMs,
    spigotLayout: state.spigotLayout,
    spigotDnMode: state.spigotDnMode,
  });

  return {
    freeAreaM2,
    freeAreaCm2: Math.round(freeAreaM2 * 10000),
    ratedAirflowM3h,
    slotVelocityMs,
    ductVelocityMs,
    pressureDropPa,
    noiseDba,
    throwDistance02M,
    throwDistance05M,
    weightKg,
    capacityExceeded:
      state.selectionMode === 'auto' &&
      (autoReport.slotVelocityExceeded || autoReport.ductVelocityExceeded),
    recommendedMinLengthMm: autoReport.recommendedMinLengthMm,
  };
}

export function resolveSlotDiffuserArticle(state: SlotDiffuserParametricState): string {
  const prefix = state.kind === 'shadow_slot_diffuser' ? 'RB-SHD' : 'RB-SLT';
  const mountCode = state.mountKind === 'frameless' ? 'FL' : 'FR';
  const airCode = state.airflowMode === 'supply' ? 'P' : 'V';
  const finCode = state.finish === 'black' ? 'BK' : state.finish === 'silver' ? 'AL' : 'WH';
  const effCount = getEffectiveSpigotCount(state);
  return `${prefix}-${state.slotsCount}S-${state.lengthMm}-${mountCode}-D${state.spigotDn}x${effCount}-${airCode}-${finCode}`;
}

export function generateSlotDiffuserConnectors(
  state: SlotDiffuserParametricState
): ComponentConnector[] {
  const layout = getSlotGeometryLayout(state);
  const { dims, effSpigotCount, lengthMm, plenumCenterX, spigotAxisY } = layout;
  const inward = Math.max(0, Math.min(80, +(state.inwardOffsetMm ?? 40).toFixed(1)));
  const isSupply = state.airflowMode === 'supply';
  const role = isSupply ? 'pipe_supply' : 'pipe_return';
  const flowDirection = isSupply ? 'inlet' : 'outlet';
  const flowColor = isSupply ? '#0284c7' : '#d97706';
  const threadText = `Ø${state.spigotDn} мм (ниппель КСД)`;

  if (state.spigotLayout === 'end_left') {
    const x2d = 0;
    const y2d = +(dims.height / 2).toFixed(2);
    return [
      {
        id: 'DUCT_1',
        connectorKind: 'pipe',
        label: `Ø${state.spigotDn} КСД`,
        terminalGroup: isSupply ? 'Приток (П)' : 'Вытяжка (В)',
        role,
        clampType: 'press_fit',
        pipeDiameterDn: state.spigotDn,
        pipeThread: threadText,
        flowDirection,
        medium: 'universal',
        inwardOffsetMm: inward,
        defaultWireColor: flowColor,
        pos2d: {
          x: x2d,
          y: y2d,
          side: 'left',
          direction: directionFor2DSide('left'),
        },
        pos3d: {
          x: +(-dims.width / 2).toFixed(2),
          y: spigotAxisY,
          z: 0,
          side: 'left',
          direction: directionFor3DSide('left'),
        },
      },
    ];
  }

  const spigotXs = getSpigotXOffsets(lengthMm, effSpigotCount).map(
    (dx) => +(plenumCenterX + dx).toFixed(1)
  );

  return spigotXs.map((sx, idx) => ({
    id: `DUCT_${idx + 1}`,
    connectorKind: 'pipe',
    label: effSpigotCount > 1 ? `Ø${state.spigotDn} #${idx + 1}` : `Ø${state.spigotDn} КСД`,
    terminalGroup: isSupply ? 'Приток (П)' : 'Вытяжка (В)',
    role,
    clampType: 'press_fit',
    pipeDiameterDn: state.spigotDn,
    pipeThread: threadText,
    flowDirection,
    medium: 'universal',
    inwardOffsetMm: inward,
    defaultWireColor: flowColor,
    pos2d: {
      x: +(dims.width / 2 + sx).toFixed(2),
      y: 0,
      side: 'top',
      direction: directionFor2DSide('top'),
    },
    pos3d: {
      x: +sx.toFixed(2),
      y: spigotAxisY,
      z: +(-dims.height / 2).toFixed(2),
      side: 'top',
      direction: directionFor3DSide('top'),
    },
  }));
}

export function generateSlotDiffuser3DJson(
  state: SlotDiffuserParametricState,
  componentCode = 'RUBIM_VENT_SLOT_DIFFUSER_KSD'
): Geometry3DSpec {
  const layout = getSlotGeometryLayout(state);
  const aero = resolveSlotDiffuserAerodynamics(state);
  const finishMeta = getSlotFinishMeta(state.finish);
  const {
    isShadow,
    slotsCount,
    lengthMm,
    slotOpeningMm,
    slotPitchMm,
    grilleBodyWidthZ,
    plenumWidthZ,
    plenumDepthY,
    collarNeckY,
    totalDepthY,
    spigotProtrudeMm,
    effSpigotCount,
    plenumCenterX,
    plenumCenterZ,
    spigotAxisY,
    dims,
  } = layout;

  const nodes: Primitive3DNode[] = [];
  const halfLen = lengthMm / 2;

  // 1. Корпус КСД (камера статического давления из оцинкованной стали)
  nodes.push({
    type: 'box',
    name: 'KSD_Plenum_Body',
    material: 'galvanized',
    sizeMm: [lengthMm - 8, plenumDepthY - 6, plenumWidthZ - 6],
    positionMm: [plenumCenterX, (plenumDepthY - 6) / 2, plenumCenterZ],
    castShadow: true,
    receiveShadow: true,
    paramBinding: {
      detectedKind: 'box',
      confidence: 0.96,
      widthExpr: 'lengthMm',
      heightExpr: 'plenumWidthZ',
      depthExpr: 'plenumDepthY',
    },
  });

  // Стяжные фальцевые ребра жёсткости на торцах КСД
  for (const sideSign of [-1, 1]) {
    nodes.push({
      type: 'box',
      name: sideSign < 0 ? 'KSD_Endcap_Left' : 'KSD_Endcap_Right',
      material: 'galvanized_dark',
      sizeMm: [4, plenumDepthY - 4, plenumWidthZ - 2],
      positionMm: [
        plenumCenterX + sideSign * (halfLen - 4),
        (plenumDepthY - 4) / 2,
        plenumCenterZ,
      ],
      castShadow: true,
      receiveShadow: true,
    });
  }

  // Монтажные Г-образные подвесы КСД к перекрытию
  const bracketOffsets =
    lengthMm >= 1200
      ? [-lengthMm * 0.36, 0, lengthMm * 0.36]
      : [-lengthMm * 0.3, lengthMm * 0.3];
  bracketOffsets.forEach((bx, idx) => {
    nodes.push({
      type: 'box',
      name: `KSD_Hanger_Bracket_${idx + 1}`,
      material: 'galvanized_dark',
      sizeMm: [24, 28, plenumWidthZ + 18],
      positionMm: [plenumCenterX + bx, 18, plenumCenterZ],
    });
  });

  // 2. Тепло-шумоизоляция КСД
  if (state.insulatedPlenum) {
    nodes.push({
      type: 'box',
      name: 'KSD_Acoustic_Insulation_Top',
      material: 'insulation',
      sizeMm: [lengthMm - 14, 6, plenumWidthZ - 4],
      positionMm: [plenumCenterX, 3, plenumCenterZ],
    });
    nodes.push({
      type: 'box',
      name: 'KSD_Acoustic_Insulation_FrontWall',
      material: 'insulation',
      sizeMm: [lengthMm - 14, plenumDepthY - 12, 5],
      positionMm: [plenumCenterX, (plenumDepthY - 6) / 2, plenumCenterZ + plenumWidthZ / 2 - 2],
    });
  }

  // 3. Круглый врезной патрубок(и) КСД (1..4) + уплотнитель + заслонка
  const spigotRadius = state.spigotDn / 2;
  if (state.spigotLayout === 'end_left') {
    const cx = -dims.width / 2 + spigotProtrudeMm / 2;
    nodes.push({
      type: 'cylinder',
      name: 'KSD_Spigot_Collar_1',
      material: 'galvanized',
      radiusTopMm: spigotRadius,
      radiusBottomMm: spigotRadius,
      heightMm: spigotProtrudeMm + 6,
      radialSegments: 32,
      positionMm: [cx + 2, spigotAxisY, plenumCenterZ],
      rotationDeg: [0, 0, 90],
      castShadow: true,
      receiveShadow: true,
      paramBinding: {
        detectedKind: 'cylinder',
        confidence: 0.99,
        linkedConnectorId: 'DUCT_1',
      },
    });
    nodes.push({
      type: 'cylinder',
      name: 'KSD_Spigot_Seal_1',
      material: 'seal_rubber',
      radiusTopMm: spigotRadius + 2.2,
      radiusBottomMm: spigotRadius + 2.2,
      heightMm: 7,
      radialSegments: 32,
      positionMm: [-dims.width / 2 + 12, spigotAxisY, plenumCenterZ],
      rotationDeg: [0, 0, 90],
    });
    nodes.push({
      type: 'cylinder',
      name: 'KSD_Spigot_Bore_1',
      material: 'slot_dark',
      radiusTopMm: Math.max(10, spigotRadius - 3),
      radiusBottomMm: Math.max(10, spigotRadius - 3),
      heightMm: 4,
      radialSegments: 28,
      positionMm: [-dims.width / 2 + 1.5, spigotAxisY, plenumCenterZ],
      rotationDeg: [0, 0, 90],
    });
    if (state.hasDamper) {
      nodes.push({
        type: 'box',
        name: 'KSD_Damper_Handle_1',
        material: 'damper_lever',
        sizeMm: [14, 18, 6],
        positionMm: [-dims.width / 2 + 26, spigotAxisY + spigotRadius + 6, plenumCenterZ],
      });
    }
  } else {
    const spigotXs = getSpigotXOffsets(lengthMm, effSpigotCount).map(
      (dx) => +(plenumCenterX + dx).toFixed(1)
    );
    spigotXs.forEach((sx, idx) => {
      const cz = -dims.height / 2 + spigotProtrudeMm / 2;
      nodes.push({
        type: 'cylinder',
        name: `KSD_Spigot_Collar_${idx + 1}`,
        material: 'galvanized',
        radiusTopMm: spigotRadius,
        radiusBottomMm: spigotRadius,
        heightMm: spigotProtrudeMm + 6,
        radialSegments: 32,
        positionMm: [sx, spigotAxisY, cz + 2],
        rotationDeg: [90, 0, 0],
        castShadow: true,
        receiveShadow: true,
        paramBinding: {
          detectedKind: 'cylinder',
          confidence: 0.99,
          linkedConnectorId: `DUCT_${idx + 1}`,
        },
      });
      nodes.push({
        type: 'cylinder',
        name: `KSD_Spigot_Seal_${idx + 1}`,
        material: 'seal_rubber',
        radiusTopMm: spigotRadius + 2.2,
        radiusBottomMm: spigotRadius + 2.2,
        heightMm: 7,
        radialSegments: 32,
        positionMm: [sx, spigotAxisY, -dims.height / 2 + 12],
        rotationDeg: [90, 0, 0],
      });
      nodes.push({
        type: 'cylinder',
        name: `KSD_Spigot_Bore_${idx + 1}`,
        material: 'slot_dark',
        radiusTopMm: Math.max(10, spigotRadius - 3),
        radiusBottomMm: Math.max(10, spigotRadius - 3),
        heightMm: 4,
        radialSegments: 28,
        positionMm: [sx, spigotAxisY, -dims.height / 2 + 1.5],
        rotationDeg: [90, 0, 0],
      });
      if (state.hasDamper) {
        nodes.push({
          type: 'box',
          name: `KSD_Damper_Handle_${idx + 1}`,
          material: 'damper_lever',
          sizeMm: [6, 18, 14],
          positionMm: [sx, spigotAxisY + spigotRadius + 6, -dims.height / 2 + 26],
        });
      }
    });
  }

  // 4. Алюминиевая горловина и лицевая часть диффузора
  const throatCenterY = plenumDepthY - 3 + (collarNeckY + 3) / 2;
  nodes.push({
    type: 'box',
    name: 'Grille_Throat_Housing',
    material: 'grille_finish',
    sizeMm: [lengthMm, collarNeckY + 3, grilleBodyWidthZ],
    positionMm: [plenumCenterX, throatCenterY, plenumCenterZ],
    castShadow: true,
    receiveShadow: true,
  });

  if (state.mountKind === 'framed') {
    const rimT = 4;
    const rimOverhang = 10;
    const outerZ = grilleBodyWidthZ + rimOverhang * 2;
    const outerX = lengthMm + rimOverhang * 2;
    for (const sZ of [-1, 1]) {
      nodes.push({
        type: 'box',
        name: sZ < 0 ? 'Frame_Rim_Back' : 'Frame_Rim_Front',
        material: 'grille_rim',
        sizeMm: [outerX, rimT, 12],
        positionMm: [
          plenumCenterX,
          totalDepthY - rimT / 2,
          plenumCenterZ + sZ * (outerZ / 2 - 6),
        ],
      });
    }
    for (const sX of [-1, 1]) {
      nodes.push({
        type: 'box',
        name: sX < 0 ? 'Frame_Rim_Left' : 'Frame_Rim_Right',
        material: 'grille_rim',
        sizeMm: [12, rimT, outerZ - 24],
        positionMm: [
          plenumCenterX + sX * (outerX / 2 - 6),
          totalDepthY - rimT / 2,
          plenumCenterZ,
        ],
      });
    }
  } else {
    for (const sZ of [-1, 1]) {
      nodes.push({
        type: 'box',
        name: sZ < 0 ? 'GKL_MudIn_Wing_Back' : 'GKL_MudIn_Wing_Front',
        material: 'plaster_wing',
        sizeMm: [lengthMm, 2.5, 18],
        positionMm: [
          plenumCenterX,
          totalDepthY - 6,
          plenumCenterZ + sZ * (grilleBodyWidthZ / 2 + 8),
        ],
      });
    }
    if (isShadow) {
      nodes.push({
        type: 'box',
        name: 'Shadow_Wall_Angle_Trim',
        material: 'grille_rim',
        sizeMm: [lengthMm, 18, 4],
        positionMm: [plenumCenterX, totalDepthY - 8, plenumCenterZ + grilleBodyWidthZ / 2 + 1],
      });
    }
  }

  // 5. Аэродинамические щели и дефлекторы
  const firstSlotZ = -((slotsCount - 1) * slotPitchMm) / 2;
  const vaneSegments = Math.max(1, Math.round(lengthMm / 500));
  const vaneSegLen = (lengthMm - 24 - (vaneSegments - 1) * 8) / vaneSegments;

  for (let s = 0; s < slotsCount; s++) {
    const slotZ = plenumCenterZ + firstSlotZ + s * slotPitchMm;
    nodes.push({
      type: 'box',
      name: `Air_Slot_Channel_${s + 1}`,
      material: 'slot_dark',
      sizeMm: [lengthMm - 16, 14, slotOpeningMm],
      positionMm: [plenumCenterX, totalDepthY - 6.8, slotZ],
    });

    for (let seg = 0; seg < vaneSegments; seg++) {
      const segX =
        plenumCenterX -
        (lengthMm - 24) / 2 +
        vaneSegLen / 2 +
        seg * (vaneSegLen + 8);
      nodes.push({
        type: 'cylinder',
        name: `Slot_Deflector_Vane_${s + 1}_${seg + 1}`,
        material: 'vane',
        radiusTopMm: 4.5,
        radiusBottomMm: 4.5,
        heightMm: Math.max(40, vaneSegLen),
        radialSegments: 14,
        positionMm: [segX, totalDepthY - 5, slotZ],
        rotationDeg: [0, 0, 90],
      });
    }
  }

  nodes.push({
    type: 'faceLabel',
    name: 'KSD_Passport_Tag',
    sizeMm: [Math.min(180, lengthMm * 0.45), 36],
    positionMm: [plenumCenterX, plenumDepthY * 0.5, plenumCenterZ + plenumWidthZ / 2 - 2.2],
    bgColor: '#0f172a',
    accentColor: state.airflowMode === 'supply' ? '#38bdf8' : '#f59e0b',
    title: isShadow ? 'ТЕНЕВОЙ ДИФФУЗОР С КСД' : 'ЩЕЛЕВАЯ РЕШЁТКА С КСД',
    subtitle: `${slotsCount} щ. × ${lengthMm} мм · Ø${state.spigotDn}${effSpigotCount > 1 ? `×${effSpigotCount}` : ''}`,
    badge: state.airflowMode === 'supply' ? 'ПРИТОК' : 'ВЫТЯЖКА',
    footerText: `L=${aero.ratedAirflowM3h} м³/ч · ${aero.slotVelocityMs} м/с · ${aero.noiseDba} дБА`,
  });

  return {
    version: 1,
    units: 'mm',
    coordinateSystem: 'din_center_x_back_y_center_z',
    componentCode,
    dimensionsMm: dims,
    materials: {
      galvanized: { color: '#cbd5e1', roughness: 0.36, metalness: 0.78 },
      galvanized_dark: { color: '#94a3b8', roughness: 0.44, metalness: 0.72 },
      insulation: { color: '#334155', roughness: 0.88, metalness: 0.04 },
      seal_rubber: { color: '#1e293b', roughness: 0.78, metalness: 0.05 },
      grille_finish: {
        color: finishMeta.bodyHex,
        roughness: state.finish === 'silver' ? 0.32 : 0.48,
        metalness: state.finish === 'silver' ? 0.74 : 0.12,
      },
      grille_rim: {
        color: finishMeta.rimHex,
        roughness: 0.4,
        metalness: state.finish === 'silver' ? 0.78 : 0.16,
      },
      plaster_wing: { color: '#e2e8f0', roughness: 0.55, metalness: 0.5 },
      slot_dark: { color: '#090d16', roughness: 0.92, metalness: 0.05 },
      vane: {
        color: finishMeta.vaneHex,
        roughness: 0.42,
        metalness: state.finish === 'silver' ? 0.65 : 0.18,
      },
      damper_lever: { color: '#dc2626', roughness: 0.4, metalness: 0.2 },
    },
    nodes,
    parametricSchema: {
      version: 1,
      referencePlanes: {
        leftX: +(-dims.width / 2).toFixed(2),
        centerX: 0,
        rightX: +(dims.width / 2).toFixed(2),
        backY: 0,
        frontY: +dims.depth.toFixed(2),
        topZ: +(-dims.height / 2).toFixed(2),
        centerZ: 0,
        bottomZ: +(dims.height / 2).toFixed(2),
      },
      parameters: [
        {
          name: 'Длина_решетки',
          label: 'Длина щелевой решётки (мм)',
          valueType: 'length_mm',
          defaultValue: lengthMm,
          isInstance: true,
          role: 'overall_dimension',
        },
        {
          name: 'Количество_щелей',
          label: 'Число воздушных щелей',
          valueType: 'integer',
          defaultValue: slotsCount,
          isInstance: true,
          role: 'part_dimension',
        },
        {
          name: 'Диаметр_патрубка_КСД',
          label: 'Диаметр патрубка КСД (мм)',
          valueType: 'length_mm',
          defaultValue: state.spigotDn,
          isInstance: true,
          role: 'connector_dn',
          linkedConnectorId: 'DUCT_1',
        },
        {
          name: 'Заход_воздуховода',
          label: 'Заход воздуховода на ниппель (мм)',
          valueType: 'length_mm',
          defaultValue: state.inwardOffsetMm,
          isInstance: true,
          role: 'connector_inward',
          linkedConnectorId: 'DUCT_1',
        },
      ],
    },
  };
}

export function generateSlotDiffuser2DSvg(state: SlotDiffuserParametricState): string {
  const layout = getSlotGeometryLayout(state);
  const aero = resolveSlotDiffuserAerodynamics(state);
  const finishMeta = getSlotFinishMeta(state.finish);
  const connectors = generateSlotDiffuserConnectors(state);
  const {
    isShadow,
    slotsCount,
    lengthMm,
    slotOpeningMm,
    slotPitchMm,
    grilleBodyWidthZ,
    plenumWidthZ,
    spigotProtrudeMm,
    effSpigotCount,
    plenumCenterX,
    plenumCenterZ,
    dims,
  } = layout;

  const W = dims.width;
  const H = dims.height;
  const cx = W / 2 + plenumCenterX;
  const cy = H / 2 + plenumCenterZ;

  const plenumX0 = +(cx - lengthMm / 2 + 4).toFixed(2);
  const plenumY0 = +(cy - plenumWidthZ / 2 + 3).toFixed(2);
  const plenumW = +(lengthMm - 8).toFixed(2);
  const plenumH = +(plenumWidthZ - 6).toFixed(2);

  const grilleX0 = +(cx - lengthMm / 2).toFixed(2);
  const grilleY0 = +(cy - grilleBodyWidthZ / 2).toFixed(2);

  const parts: string[] = [];

  parts.push(
    `<rect x="${plenumX0}" y="${plenumY0}" width="${plenumW}" height="${plenumH}" rx="4" fill="#f1f5f9" stroke="#64748b" stroke-width="1.6" stroke-dasharray="9 5"/>`
  );
  if (state.insulatedPlenum) {
    parts.push(
      `<rect x="${+(plenumX0 + 4).toFixed(2)}" y="${+(plenumY0 + 4).toFixed(2)}" width="${+(plenumW - 8).toFixed(2)}" height="${+(plenumH - 8).toFixed(2)}" rx="2" fill="none" stroke="#94a3b8" stroke-width="0.9" stroke-dasharray="4 4"/>`
    );
  }

  if (state.spigotLayout === 'end_left') {
    const sy0 = +(cy - state.spigotDn / 2).toFixed(2);
    parts.push(
      `<rect x="0" y="${sy0}" width="${spigotProtrudeMm + 6}" height="${state.spigotDn}" rx="2" fill="#e2e8f0" stroke="#334155" stroke-width="1.6"/>`
    );
    parts.push(
      `<line x1="12" y1="${sy0}" x2="12" y2="${+(sy0 + state.spigotDn).toFixed(2)}" stroke="#0f172a" stroke-width="2.2"/>`
    );
    if (state.hasDamper) {
      parts.push(
        `<line x1="26" y1="${+(sy0 + 8).toFixed(2)}" x2="26" y2="${+(sy0 + state.spigotDn - 8).toFixed(2)}" stroke="#dc2626" stroke-width="2"/>`
      );
    }
    const midY = +cy.toFixed(2);
    const arrowDir =
      state.airflowMode === 'supply'
        ? `M 6,${midY} L 38,${midY} M 31,${midY - 7} L 38,${midY} L 31,${midY + 7}`
        : `M 38,${midY} L 6,${midY} M 13,${midY - 7} L 6,${midY} L 13,${midY + 7}`;
    parts.push(
      `<path d="${arrowDir}" fill="none" stroke="${state.airflowMode === 'supply' ? '#0284c7' : '#d97706'}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`
    );
  } else {
    const spigotXs = getSpigotXOffsets(lengthMm, effSpigotCount).map(
      (dx) => +(cx + dx).toFixed(2)
    );
    for (const sx of spigotXs) {
      const sx0 = +(sx - state.spigotDn / 2).toFixed(2);
      parts.push(
        `<rect x="${sx0}" y="0" width="${state.spigotDn}" height="${spigotProtrudeMm + 6}" rx="2" fill="#e2e8f0" stroke="#334155" stroke-width="1.6"/>`
      );
      parts.push(
        `<line x1="${sx0}" y1="12" x2="${+(sx0 + state.spigotDn).toFixed(2)}" y2="12" stroke="#0f172a" stroke-width="2.2"/>`
      );
      if (state.hasDamper) {
        parts.push(
          `<line x1="${+(sx0 + 10).toFixed(2)}" y1="26" x2="${+(sx0 + state.spigotDn - 10).toFixed(2)}" y2="26" stroke="#dc2626" stroke-width="2"/>`
        );
      }
      const midX = +sx.toFixed(2);
      const arrowDir =
        state.airflowMode === 'supply'
          ? `M ${midX},6 L ${midX},38 M ${midX - 7},31 L ${midX},38 L ${midX + 7},31`
          : `M ${midX},38 L ${midX},6 M ${midX - 7},13 L ${midX},6 L ${midX + 7},13`;
      parts.push(
        `<path d="${arrowDir}" fill="none" stroke="${state.airflowMode === 'supply' ? '#0284c7' : '#d97706'}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`
      );
    }
  }

  if (state.mountKind === 'frameless') {
    parts.push(
      `<rect x="${grilleX0}" y="${+(grilleY0 - 14).toFixed(2)}" width="${lengthMm}" height="${+(grilleBodyWidthZ + 28).toFixed(2)}" rx="2" fill="#f8fafc" fill-opacity="0.7" stroke="#94a3b8" stroke-width="1.1" stroke-dasharray="3 3"/>`
    );
  } else {
    parts.push(
      `<rect x="${+(grilleX0 - 8).toFixed(2)}" y="${+(grilleY0 - 8).toFixed(2)}" width="${lengthMm + 16}" height="${+(grilleBodyWidthZ + 16).toFixed(2)}" rx="3" fill="${finishMeta.rimHex}" stroke="#334155" stroke-width="1.4"/>`
    );
  }

  parts.push(
    `<rect x="${grilleX0}" y="${grilleY0}" width="${lengthMm}" height="${grilleBodyWidthZ}" rx="2" fill="${finishMeta.bodyHex}" stroke="#475569" stroke-width="1.3"/>`
  );

  const firstSlotY = cy - ((slotsCount - 1) * slotPitchMm) / 2;
  for (let s = 0; s < slotsCount; s++) {
    const sy = firstSlotY + s * slotPitchMm - slotOpeningMm / 2;
    parts.push(
      `<rect x="${+(grilleX0 + 10).toFixed(2)}" y="${+sy.toFixed(2)}" width="${lengthMm - 20}" height="${slotOpeningMm}" rx="1.5" fill="#0f172a"/>`
    );
    parts.push(
      `<line x1="${+(grilleX0 + 14).toFixed(2)}" y1="${+(sy + slotOpeningMm / 2).toFixed(2)}" x2="${+(grilleX0 + lengthMm - 14).toFixed(2)}" y2="${+(sy + slotOpeningMm / 2).toFixed(2)}" stroke="${finishMeta.vaneHex}" stroke-width="2" stroke-dasharray="28 6"/>`
    );
  }

  if (isShadow) {
    parts.push(
      `<line x1="${grilleX0}" y1="${+(grilleY0 + grilleBodyWidthZ + 2).toFixed(2)}" x2="${+(grilleX0 + lengthMm).toFixed(2)}" y2="${+(grilleY0 + grilleBodyWidthZ + 2).toFixed(2)}" stroke="#0f172a" stroke-width="3"/>`
    );
  }

  parts.push(
    `<text x="${+cx.toFixed(1)}" y="${+(cy + grilleBodyWidthZ / 2 + 12).toFixed(1)}" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="700" fill="#1e293b">${isShadow ? 'Теневой ДЩ' : 'ДЩ'}-${slotsCount} × ${lengthMm} · КСД Ø${state.spigotDn}${effSpigotCount > 1 ? `×${effSpigotCount}` : ''} · ${aero.ratedAirflowM3h} м³/ч</text>`
  );

  const connSvg = connectors
    .map((c) => {
      const flowColor = c.defaultWireColor || '#0284c7';
      return `<circle cx="${c.pos2d.x}" cy="${c.pos2d.y}" r="8" fill="${flowColor}" stroke="#ffffff" stroke-width="2" data-point-id="${c.id}" data-terminal="${c.label}" data-label="${c.label}" data-role="${c.role}" data-connector-kind="pipe" data-pipe-dn="${c.pipeDiameterDn ?? state.spigotDn}" data-pipe-thread="${c.pipeThread ?? ''}" data-flow-dir="${c.flowDirection ?? 'inlet'}" data-medium="universal" data-inward-offset="${c.inwardOffsetMm ?? 40}" data-x="${c.pos2d.x}" data-y="${c.pos2d.y}"/>`;
    })
    .join('\n    ');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}mm" height="${H}mm">
  <g id="layer_vent_diffuser">
    ${parts.join('\n    ')}
  </g>
  <g id="layer_connectors">
    ${connSvg}
  </g>
</svg>`;
}

export function generateSlotDiffuserUgoSvg(state: SlotDiffuserParametricState): string {
  const aero = resolveSlotDiffuserAerodynamics(state);
  const effCount = getEffectiveSpigotCount(state);
  const isSupply = state.airflowMode === 'supply';
  const airCode = isSupply ? 'П' : 'В';
  const typeMark = state.kind === 'shadow_slot_diffuser' ? 'ДЩт' : 'ДЩ';
  const mountTag = state.mountKind === 'frameless' ? 'ГКЛ' : 'Рамка';
  const placeTag = state.viewPlacement3d === 'wall' ? 'Стена' : 'Потолок';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 120" width="180" height="120">
  <rect x="2" y="2" width="176" height="116" fill="#ffffff" stroke="none"/>
  <line x1="90" y1="10" x2="90" y2="30" stroke="#000000" stroke-width="2"/>
  <circle cx="90" cy="18" r="3" fill="#ffffff" stroke="#000000" stroke-width="1.5"/>
  ${
    state.hasDamper
      ? '<line x1="82" y1="22" x2="98" y2="14" stroke="#000000" stroke-width="1.6"/>'
      : ''
  }
  <rect x="44" y="30" width="92" height="22" fill="#ffffff" stroke="#000000" stroke-width="1.5" stroke-dasharray="5 3"/>
  <rect x="34" y="52" width="112" height="12" fill="#ffffff" stroke="#000000" stroke-width="2.2"/>
  <line x1="40" y1="58" x2="140" y2="58" stroke="#000000" stroke-width="1.4"/>
  ${
    isSupply
      ? `
    <line x1="65" y1="64" x2="52" y2="86" stroke="#000000" stroke-width="1.7"/>
    <polyline points="50,79 52,86 58,83" fill="none" stroke="#000000" stroke-width="1.7"/>
    <line x1="90" y1="64" x2="90" y2="88" stroke="#000000" stroke-width="1.7"/>
    <polyline points="86,81 90,88 94,81" fill="none" stroke="#000000" stroke-width="1.7"/>
    <line x1="115" y1="64" x2="128" y2="86" stroke="#000000" stroke-width="1.7"/>
    <polyline points="122,83 128,86 130,79" fill="none" stroke="#000000" stroke-width="1.7"/>
  `
      : `
    <line x1="52" y1="86" x2="65" y2="66" stroke="#000000" stroke-width="1.7"/>
    <polyline points="59,68 65,66 65,73" fill="none" stroke="#000000" stroke-width="1.7"/>
    <line x1="90" y1="88" x2="90" y2="66" stroke="#000000" stroke-width="1.7"/>
    <polyline points="86,73 90,66 94,73" fill="none" stroke="#000000" stroke-width="1.7"/>
    <line x1="128" y1="86" x2="115" y2="66" stroke="#000000" stroke-width="1.7"/>
    <polyline points="115,73 115,66 121,68" fill="none" stroke="#000000" stroke-width="1.7"/>
  `
  }
  <text x="20" y="45" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" font-weight="700" fill="#000000">${airCode}</text>
  <text x="152" y="24" text-anchor="start" font-family="monospace" font-size="10" font-weight="700" fill="#000000">Ø${state.spigotDn}${effCount > 1 ? `×${effCount}` : ''}</text>
  <text x="90" y="103" text-anchor="middle" font-family="monospace" font-size="10" font-weight="700" fill="#000000">${typeMark}-${state.slotsCount} (${state.lengthMm}мм) · ${mountTag}</text>
  <text x="90" y="115" text-anchor="middle" font-family="monospace" font-size="9.5" fill="#000000">L=${aero.ratedAirflowM3h} м³/ч · ${placeTag}</text>
</svg>`;
}

export function serializeSlotDiffuserStateQuery(state: SlotDiffuserParametricState): string {
  const params = new URLSearchParams({
    vkind: state.kind,
    vsel: state.selectionMode,
    vflow: String(state.targetAirflowM3h),
    vms: String(state.maxSlotVelocityMs),
    vmd: String(state.maxDuctVelocityMs),
    vdnm: String(state.spigotDnMode),
    vlen: String(state.lengthMm),
    vslots: String(state.slotsCount),
    vmount: state.mountKind,
    vair: state.airflowMode,
    vlay: state.spigotLayout,
    vdn: String(state.spigotDn),
    vcnt: String(state.spigotCount),
    vfin: state.finish,
    vdamp: state.hasDamper ? '1' : '0',
    vins: state.insulatedPlenum ? '1' : '0',
    vinward: String(state.inwardOffsetMm),
    v3d: state.viewPlacement3d,
    vcfd: state.showCfdJet ? '1' : '0',
    vjet: state.jetMode,
  });
  return params.toString();
}

export function parseSlotDiffuserStateFromSearchParams(
  params: URLSearchParams,
  spec: ParametricSlotDiffuserSpec
): SlotDiffuserParametricState {
  const def = getDefaultSlotDiffuserState(spec);
  const vkind = params.get('vkind');
  const vsel = params.get('vsel');
  const vflow = parseInt(params.get('vflow') || '', 10);
  const vms = parseFloat(params.get('vms') || '');
  const vmd = parseFloat(params.get('vmd') || '');
  const vdnm = params.get('vdnm');
  const vlen = parseInt(params.get('vlen') || '', 10);
  const vslots = parseInt(params.get('vslots') || '', 10);
  const vmount = params.get('vmount');
  const vair = params.get('vair');
  const vlay = params.get('vlay');
  const vdn = parseInt(params.get('vdn') || '', 10);
  const vcnt = parseInt(params.get('vcnt') || '', 10);
  const vfin = params.get('vfin');
  const vdamp = params.get('vdamp');
  const vins = params.get('vins');
  const vinward = parseFloat(params.get('vinward') || '');
  const v3d = params.get('v3d');
  const vcfd = params.get('vcfd');
  const vjet = params.get('vjet');

  const kind: SlotDiffuserParametricState['kind'] =
    vkind === 'shadow_slot_diffuser' || vkind === 'linear_slot_diffuser' ? vkind : def.kind;

  const spigotDnMode: SlotDiffuserSpigotDnMode =
    vdnm === 'auto'
      ? 'auto'
      : vdnm === '100' || vdnm === '125' || vdnm === '160' || vdnm === '200'
      ? (Number(vdnm) as 100 | 125 | 160 | 200)
      : def.spigotDnMode;

  const raw: SlotDiffuserParametricState = {
    kind,
    selectionMode: vsel === 'auto' || vsel === 'manual' ? vsel : def.selectionMode,
    targetAirflowM3h: Number.isFinite(vflow)
      ? Math.max(30, Math.min(2000, vflow))
      : def.targetAirflowM3h,
    maxSlotVelocityMs: Number.isFinite(vms) ? Math.max(1.2, Math.min(5.0, vms)) : def.maxSlotVelocityMs,
    maxDuctVelocityMs: Number.isFinite(vmd) ? Math.max(1.5, Math.min(7.0, vmd)) : def.maxDuctVelocityMs,
    spigotDnMode,
    lengthMm: Number.isFinite(vlen) ? clampSlotLength(vlen, spec.minLengthMm, spec.maxLengthMm) : def.lengthMm,
    slotsCount: Number.isFinite(vslots)
      ? Math.max(spec.minSlots, Math.min(spec.maxSlots, vslots))
      : def.slotsCount,
    mountKind: vmount === 'frameless' || vmount === 'framed' ? vmount : def.mountKind,
    airflowMode: vair === 'supply' || vair === 'exhaust' ? vair : def.airflowMode,
    spigotLayout: vlay === 'side_top' || vlay === 'end_left' ? vlay : def.spigotLayout,
    spigotDn: vdn === 100 || vdn === 125 || vdn === 160 || vdn === 200 ? vdn : def.spigotDn,
    spigotCount: vcnt === 1 || vcnt === 2 || vcnt === 3 || vcnt === 4 ? (vcnt as 1 | 2 | 3 | 4) : def.spigotCount,
    finish: vfin === 'white' || vfin === 'black' || vfin === 'silver' ? vfin : def.finish,
    hasDamper: vdamp === '0' ? false : vdamp === '1' ? true : def.hasDamper,
    insulatedPlenum: vins === '0' ? false : vins === '1' ? true : def.insulatedPlenum,
    inwardOffsetMm: Number.isFinite(vinward) ? Math.max(0, Math.min(80, vinward)) : def.inwardOffsetMm,
    viewPlacement3d:
      v3d === 'isolated' || v3d === 'ceiling' || v3d === 'wall' ? v3d : def.viewPlacement3d,
    showCfdJet: vcfd === '0' ? false : vcfd === '1' ? true : def.showCfdJet,
    jetMode: vjet === 'coanda' || vjet === 'angled' || vjet === 'vertical' ? vjet : def.jetMode,
  };

  return applyAutoCalculationToState(raw);
}

export function applySlotDiffuserConfigToComponent(
  comp: LibraryComponent,
  state: SlotDiffuserParametricState
): LibraryComponent {
  const dims = getSlotDiffuserDimensionsMm(state);
  const aero = resolveSlotDiffuserAerodynamics(state);
  const finishMeta = getSlotFinishMeta(state.finish);
  const effSpigotCount = getEffectiveSpigotCount(state);
  const nextConns = generateSlotDiffuserConnectors(state);
  const next3d = generateSlotDiffuser3DJson(state, comp.code);
  const mountBase =
    state.mountKind === 'frameless'
      ? 'Скрытый под шпаклёвку ГКЛ'
      : 'Врезной рамочный';
  const placeLabel =
    state.viewPlacement3d === 'wall' ? 'в стене' : state.viewPlacement3d === 'ceiling' ? 'в потолке' : 'с КСД';
  const airText = state.airflowMode === 'supply' ? 'Приток' : 'Вытяжка';

  return {
    ...comp,
    svgContent: generateSlotDiffuser2DSvg(state),
    ugoSvgContent: generateSlotDiffuserUgoSvg(state),
    geometry3dJson: next3d,
    geometry3dContent: JSON.stringify(next3d, null, 2),
    connectors: nextConns,
    meta: {
      ...comp.meta,
      article: resolveSlotDiffuserArticle(state),
      dimensionsMm: dims,
      poles: `${state.slotsCount} щел(ей) · ${state.lengthMm} мм · КСД Ø${state.spigotDn}${
        effSpigotCount > 1 ? `×${effSpigotCount}` : ''
      } (${airText}, ${aero.ratedAirflowM3h} м³/ч, ${aero.slotVelocityMs} м/с)`,
      finish: finishMeta.label,
      mounting: `${mountBase} (${placeLabel})`,
      weightKg: aero.weightKg,
    },
  };
}
