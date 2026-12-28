import type {
  ComponentConnector,
  DimensionsMm,
  Geometry3DSpec,
  LibraryComponent,
  ParametricWaterOutletSpec,
  Primitive3DNode,
  WaterOutletBracketMode,
  WaterOutletDrainDn,
  WaterOutletPexSize,
  WaterOutletPortKind,
} from './library-types';
import {
  buildSvgConnectorsLayer,
  directionFor2DSide,
  directionFor3DSide,
} from './connectors-utils';

export interface WaterOutletParametricState {
  mode: WaterOutletBracketMode;
  hotOutletKind: WaterOutletPortKind;
  coldOutletKind: WaterOutletPortKind;
  centerSpacingMm: 100 | 150 | 200;
  drainEnabled: boolean;
  drainDn: WaterOutletDrainDn;
  pexSize: WaterOutletPexSize;
  inwardOffsetMm: number;
}

export const WATER_OUTLET_SPACING_OPTIONS = [100, 150, 200] as const;
export const WATER_OUTLET_DRAIN_DN_OPTIONS: WaterOutletDrainDn[] = [32, 40, 50];
export const WATER_OUTLET_PEX_OPTIONS: Array<{
  id: WaterOutletPexSize;
  label: string;
  outerDiaMm: number;
  dn: number;
}> = [
  { id: '16x2.2', label: 'PEX 16×2.2', outerDiaMm: 16, dn: 15 },
  { id: '20x2.8', label: 'PEX 20×2.8', outerDiaMm: 20, dn: 20 },
];

export const WATER_OUTLET_DRAIN_INWARD_MM = 26;

export function getDefaultWaterOutletState(
  spec?: ParametricWaterOutletSpec | null
): WaterOutletParametricState {
  return {
    mode: spec?.defaultMode ?? 'dual',
    hotOutletKind: spec?.defaultHotOutletKind ?? 'standard',
    coldOutletKind: spec?.defaultColdOutletKind ?? 'standard',
    centerSpacingMm: spec?.defaultCenterSpacingMm ?? 150,
    drainEnabled: spec?.defaultDrainEnabled ?? true,
    drainDn: spec?.defaultDrainDn ?? 40,
    pexSize: spec?.defaultPexSize ?? '16x2.2',
    inwardOffsetMm: spec?.defaultInwardOffsetMm ?? 15,
  };
}

export function clampWaterOutletState(
  state: WaterOutletParametricState
): WaterOutletParametricState {
  const mode: WaterOutletBracketMode =
    state.mode === 'single_washer' ? 'single_washer' : 'dual';
  const hotOutletKind: WaterOutletPortKind =
    state.hotOutletKind === 'pass_through' ? 'pass_through' : 'standard';
  const coldOutletKind: WaterOutletPortKind =
    state.coldOutletKind === 'pass_through' ? 'pass_through' : 'standard';
  const centerSpacingMm: 100 | 150 | 200 =
    state.centerSpacingMm === 100
      ? 100
      : state.centerSpacingMm === 200
      ? 200
      : 150;
  const drainDn: WaterOutletDrainDn =
    state.drainDn === 32 ? 32 : state.drainDn === 50 ? 50 : 40;
  const pexSize: WaterOutletPexSize =
    state.pexSize === '20x2.8' ? '20x2.8' : '16x2.2';
  const drainEnabled = mode === 'single_washer' ? true : Boolean(state.drainEnabled);
  const inwardOffsetMm = Math.max(
    8,
    Math.min(35, Math.round((state.inwardOffsetMm || 15) * 10) / 10)
  );

  return {
    mode,
    hotOutletKind,
    coldOutletKind,
    centerSpacingMm,
    drainEnabled,
    drainDn,
    pexSize,
    inwardOffsetMm,
  };
}

export interface WaterOutletLayout {
  state: WaterOutletParametricState;
  dims: DimensionsMm;
  railWidthMm: number;
  railHeightMm: number;
  railCenterX: number;
  railTopY2d: number;
  railCenterY2d: number;
  railStandoffMm: number;
  outletDepthMm: number;
  pexBottomY2d: number;
  hotX: number | null;
  coldX: number;
  drainX: number | null;
  siphonCenterX: number | null;
  siphonCenterY2d: number | null;
  hasAnyPassThrough: boolean;
  passThroughSpigotHalfOffsetMm: number;
}

export function getWaterOutletLayout(
  rawState: WaterOutletParametricState
): WaterOutletLayout {
  const s = clampWaterOutletState(rawState);
  const railHeightMm = 40;
  const railTopY2d = 0;
  const railCenterY2d = 20;
  const railStandoffMm = 22;
  const outletDepthMm = 54;
  const passThroughSpigotHalfOffsetMm = 20;
  const hasAnyPassThrough =
    s.mode === 'dual'
      ? s.hotOutletKind === 'pass_through' || s.coldOutletKind === 'pass_through'
      : s.coldOutletKind === 'pass_through';

  const pexBottomY2d = hasAnyPassThrough ? 70 : 66;

  if (s.mode === 'single_washer') {
    const width = 210;
    const height = 165;
    const depth = 68;
    const siphonCenterX = -65;
    const coldX = 37;
    return {
      state: s,
      dims: { width, height, depth },
      railWidthMm: 136,
      railHeightMm,
      railCenterX: 37,
      railTopY2d,
      railCenterY2d,
      railStandoffMm,
      outletDepthMm,
      pexBottomY2d,
      hotX: null,
      coldX,
      drainX: siphonCenterX,
      siphonCenterX,
      siphonCenterY2d: 52,
      hasAnyPassThrough,
      passThroughSpigotHalfOffsetMm,
    };
  }

  const railWidthMm = s.centerSpacingMm + 150;
  const width = railWidthMm;
  const height = s.drainEnabled ? 165 : pexBottomY2d;
  const depth = s.drainEnabled ? 68 : outletDepthMm;

  return {
    state: s,
    dims: { width, height, depth },
    railWidthMm,
    railHeightMm,
    railCenterX: 0,
    railTopY2d,
    railCenterY2d,
    railStandoffMm,
    outletDepthMm,
    pexBottomY2d,
    hotX: -s.centerSpacingMm / 2,
    coldX: s.centerSpacingMm / 2,
    drainX: s.drainEnabled ? 0 : null,
    siphonCenterX: null,
    siphonCenterY2d: null,
    hasAnyPassThrough,
    passThroughSpigotHalfOffsetMm,
  };
}

export function getWaterOutletDimensionsMm(
  state: WaterOutletParametricState
): DimensionsMm {
  return getWaterOutletLayout(state).dims;
}

export function resolveWaterOutletSummary(state: WaterOutletParametricState) {
  const layout = getWaterOutletLayout(state);
  const s = layout.state;
  const pexMeta =
    WATER_OUTLET_PEX_OPTIONS.find((p) => p.id === s.pexSize) ?? WATER_OUTLET_PEX_OPTIONS[0];

  const connectors = generateWaterOutletConnectors(s);
  const pexPortCount = connectors.filter((c) => c.role !== 'pipe_drain').length;

  if (s.mode === 'single_washer') {
    const coldText = s.coldOutletKind === 'pass_through' ? 'ХВС проходная' : 'ХВС обычная';
    return {
      modeLabel: '1 водорозетка + сифон стиральной машины',
      article: `RB-WOB-1W-${s.coldOutletKind === 'pass_through' ? 'PT' : 'STD'}-DN${s.drainDn}`,
      dimsText: `${layout.dims.width}×${layout.dims.height}×${layout.dims.depth} мм`,
      mountingText:
        'Настенная монтажная Z-планка + встраиваемый сифон для стиральной/посудомоечной машины',
      summaryLabel: `${coldText} · Сифон Ø${s.drainDn} · ${pexMeta.label}`,
      pexPortCount,
      totalPorts: connectors.length,
    };
  }

  const hotLabel = s.hotOutletKind === 'pass_through' ? 'ГВС цирк. (проходная)' : 'ГВС обычная';
  const coldLabel = s.coldOutletKind === 'pass_through' ? 'ХВС проходная' : 'ХВС обычная';
  const drainLabel = s.drainEnabled ? `Канализация Ø${s.drainDn}` : 'Без канализации';

  return {
    modeLabel: '2 водорозетки на планке (ГВС + ХВС)',
    article: `RB-WOB-${s.centerSpacingMm}-${
      s.hotOutletKind === 'pass_through' ? 'HP' : 'HS'
    }${s.coldOutletKind === 'pass_through' ? 'CP' : 'CS'}${
      s.drainEnabled ? `-DN${s.drainDn}` : ''
    }`,
    dimsText: `${layout.dims.width}×${layout.dims.height}×${layout.dims.depth} мм`,
    mountingText: `Настенная перфорированная Z-планка (${s.centerSpacingMm} мм)${
      s.drainEnabled ? ' со шпилькой М8 и хомутом канализации' : ''
    }`,
    summaryLabel: `e=${s.centerSpacingMm} мм · ${hotLabel} · ${coldLabel} · ${drainLabel}`,
    pexPortCount,
    totalPorts: connectors.length,
  };
}

function roundMm(v: number): number {
  return Math.round(v * 100) / 100;
}

export function generateWaterOutletConnectors(
  rawState: WaterOutletParametricState
): ComponentConnector[] {
  const layout = getWaterOutletLayout(rawState);
  const s = layout.state;
  const { dims, pexBottomY2d, passThroughSpigotHalfOffsetMm } = layout;
  const halfW = dims.width / 2;
  const halfH = dims.height / 2;
  const pexMeta =
    WATER_OUTLET_PEX_OPTIONS.find((p) => p.id === s.pexSize) ?? WATER_OUTLET_PEX_OPTIONS[0];
  const pexY3d = 16;

  const connectors: ComponentConnector[] = [];

  const pushPexPort = (opts: {
    id: string;
    label: string;
    terminalGroup: string;
    role: ComponentConnector['role'];
    flowDirection: 'inlet' | 'outlet';
    medium: 'hot_water' | 'cold_water';
    color: string;
    x3d: number;
  }) => {
    const x2d = roundMm(opts.x3d + halfW);
    const y2d = roundMm(pexBottomY2d);
    const z3d = roundMm(y2d - halfH);
    connectors.push({
      id: opts.id,
      connectorKind: 'pipe',
      label: opts.label,
      terminalGroup: opts.terminalGroup,
      role: opts.role,
      clampType: 'press_fit',
      pipeDiameterDn: pexMeta.dn,
      pipeThread: pexMeta.label,
      flowDirection: opts.flowDirection,
      medium: opts.medium,
      inwardOffsetMm: s.inwardOffsetMm,
      defaultWireColor: opts.color,
      pos2d: {
        x: x2d,
        y: y2d,
        side: 'bottom',
        direction: directionFor2DSide('bottom'),
      },
      pos3d: {
        x: roundMm(opts.x3d),
        y: pexY3d,
        z: z3d,
        side: 'bottom',
        direction: directionFor3DSide('bottom'),
      },
    });
  };

  if (layout.hotX !== null) {
    if (s.hotOutletKind === 'pass_through') {
      pushPexPort({
        id: 'HOT_PEX_IN',
        label: 'ГВС вход',
        terminalGroup: 'ГВС (циркуляция)',
        role: 'pipe_hot_in',
        flowDirection: 'inlet',
        medium: 'hot_water',
        color: '#ef4444',
        x3d: layout.hotX - passThroughSpigotHalfOffsetMm,
      });
      pushPexPort({
        id: 'HOT_PEX_LOOP',
        label: 'ГВС цирк.',
        terminalGroup: 'ГВС (циркуляция)',
        role: 'pipe_supply',
        flowDirection: 'outlet',
        medium: 'hot_water',
        color: '#dc2626',
        x3d: layout.hotX + passThroughSpigotHalfOffsetMm,
      });
    } else {
      pushPexPort({
        id: 'HOT_PEX_IN',
        label: 'ГВС вход',
        terminalGroup: 'ГВС',
        role: 'pipe_hot_in',
        flowDirection: 'inlet',
        medium: 'hot_water',
        color: '#ef4444',
        x3d: layout.hotX,
      });
    }
  }

  if (s.coldOutletKind === 'pass_through') {
    pushPexPort({
      id: 'COLD_PEX_IN',
      label: 'ХВС вход',
      terminalGroup: 'ХВС (проходная)',
      role: 'pipe_cold_in',
      flowDirection: 'inlet',
      medium: 'cold_water',
      color: '#0284c7',
      x3d: layout.coldX - passThroughSpigotHalfOffsetMm,
    });
    pushPexPort({
      id: 'COLD_PEX_LOOP',
      label: 'ХВС транзит',
      terminalGroup: 'ХВС (проходная)',
      role: 'pipe_return',
      flowDirection: 'outlet',
      medium: 'cold_water',
      color: '#2563eb',
      x3d: layout.coldX + passThroughSpigotHalfOffsetMm,
    });
  } else {
    pushPexPort({
      id: 'COLD_PEX_IN',
      label: 'ХВС вход',
      terminalGroup: 'ХВС',
      role: 'pipe_cold_in',
      flowDirection: 'inlet',
      medium: 'cold_water',
      color: '#0284c7',
      x3d: layout.coldX,
    });
  }

  if (layout.drainX !== null) {
    const x2d = roundMm(layout.drainX + halfW);
    const y2d = roundMm(dims.height);
    const z3d = roundMm(y2d - halfH);
    connectors.push({
      id: 'SEWER_DRAIN',
      connectorKind: 'pipe',
      label:
        s.mode === 'single_washer'
          ? `Слив СМ Ø${s.drainDn}`
          : `Кан. отвод Ø${s.drainDn}`,
      terminalGroup: 'Канализация',
      role: 'pipe_drain',
      clampType: 'compression',
      pipeDiameterDn: s.drainDn,
      pipeThread: `DN${s.drainDn} (PP)`,
      flowDirection: 'outlet',
      medium: 'universal',
      inwardOffsetMm: WATER_OUTLET_DRAIN_INWARD_MM,
      defaultWireColor: '#475569',
      pos2d: {
        x: x2d,
        y: y2d,
        side: 'bottom',
        direction: directionFor2DSide('bottom'),
      },
      pos3d: {
        x: roundMm(layout.drainX),
        y: s.mode === 'single_washer' ? 32 : 34,
        z: z3d,
        side: 'bottom',
        direction: directionFor3DSide('bottom'),
      },
    });
  }

  return connectors;
}

function pexMetaLabel(pexSize: WaterOutletPexSize): string {
  return pexSize === '20x2.8' ? '20×2.8' : '16×2.2';
}

export function generateWaterOutlet2DSvg(
  rawState: WaterOutletParametricState
): string {
  const layout = getWaterOutletLayout(rawState);
  const s = layout.state;
  const { dims, railWidthMm, railHeightMm, railCenterX, railCenterY2d, pexBottomY2d } = layout;
  const W = dims.width;
  const H = dims.height;
  const halfW = W / 2;
  const connectors = generateWaterOutletConnectors(s);
  const prefix = 'RUBIM_WATER_OUTLET_BAR';

  const railLeft2d = halfW + railCenterX - railWidthMm / 2;
  const railRight2d = halfW + railCenterX + railWidthMm / 2;
  const wingW = s.mode === 'single_washer' ? 28 : 39;
  const bridgeLeft2d = railLeft2d + wingW + 5;
  const bridgeRight2d = railRight2d - wingW - 5;

  const pexDia = s.pexSize === '20x2.8' ? 14 : 11;
  const pexHalfW = pexDia / 2;

  const renderRailSlots = (): string => {
    const parts: string[] = [];
    const lx = railLeft2d + wingW * 0.45;
    const rx = railRight2d - wingW * 0.45;
    if (s.mode === 'dual') {
      parts.push(
        `<rect x="${roundMm(lx - 7)}" y="16" width="14" height="8" rx="4" fill="#ffffff" stroke="#475569" stroke-width="0.9"/>`,
        `<circle cx="${roundMm(lx + 10)}" cy="10" r="2.2" fill="#ffffff" stroke="#475569" stroke-width="0.8"/>`,
        `<circle cx="${roundMm(lx - 10)}" cy="30" r="2.2" fill="#ffffff" stroke="#475569" stroke-width="0.8"/>`,
        `<rect x="${roundMm(rx - 7)}" y="16" width="14" height="8" rx="4" fill="#ffffff" stroke="#475569" stroke-width="0.9"/>`,
        `<circle cx="${roundMm(rx - 10)}" cy="10" r="2.2" fill="#ffffff" stroke="#475569" stroke-width="0.8"/>`,
        `<circle cx="${roundMm(rx + 10)}" cy="30" r="2.2" fill="#ffffff" stroke="#475569" stroke-width="0.8"/>`
      );
    } else {
      parts.push(
        `<rect x="${roundMm(rx - 6)}" y="16" width="12" height="8" rx="4" fill="#ffffff" stroke="#475569" stroke-width="0.9"/>`,
        `<circle cx="${roundMm(rx + 9)}" cy="11" r="2" fill="#ffffff" stroke="#475569" stroke-width="0.8"/>`,
        `<circle cx="${roundMm(rx - 9)}" cy="29" r="2" fill="#ffffff" stroke="#475569" stroke-width="0.8"/>`,
        `<circle cx="${roundMm(railLeft2d + 10)}" cy="20" r="3" fill="#ffffff" stroke="#475569" stroke-width="0.9"/>`
      );
    }

    parts.push(
      `<line x1="${roundMm(railLeft2d + wingW)}" y1="0" x2="${roundMm(railLeft2d + wingW)}" y2="${railHeightMm}" stroke="#475569" stroke-width="0.8" stroke-dasharray="2.5 1.5"/>`,
      `<line x1="${roundMm(bridgeLeft2d)}" y1="0" x2="${roundMm(bridgeLeft2d)}" y2="${railHeightMm}" stroke="#334155" stroke-width="1"/>`,
      `<line x1="${roundMm(bridgeRight2d)}" y1="0" x2="${roundMm(bridgeRight2d)}" y2="${railHeightMm}" stroke="#334155" stroke-width="1"/>`,
      `<line x1="${roundMm(railRight2d - wingW)}" y1="0" x2="${roundMm(railRight2d - wingW)}" y2="${railHeightMm}" stroke="#475569" stroke-width="0.8" stroke-dasharray="2.5 1.5"/>`
    );

    const step = 32;
    const minSlotX = bridgeLeft2d + 14;
    const maxSlotX = bridgeRight2d - 14;
    for (let sx = minSlotX; sx <= maxSlotX; sx += step) {
      parts.push(
        `<rect x="${roundMm(sx - 3.2)}" y="13" width="6.4" height="14" rx="3.2" fill="#ffffff" stroke="#64748b" stroke-width="0.75"/>`,
        `<circle cx="${roundMm(sx + 10)}" cy="8" r="1.8" fill="#ffffff" stroke="#64748b" stroke-width="0.65"/>`,
        `<circle cx="${roundMm(sx + 10)}" cy="32" r="1.8" fill="#ffffff" stroke="#64748b" stroke-width="0.65"/>`
      );
    }
    return parts.join('\n    ');
  };

  const renderBrassOutlet2D = (
    centerX3d: number,
    kind: WaterOutletPortKind,
    medium: 'hot' | 'cold'
  ): string => {
    const cx = roundMm(centerX3d + halfW);
    const cy = railCenterY2d;
    const tagColor = medium === 'hot' ? '#dc2626' : '#0284c7';
    const tagLabel = medium === 'hot' ? 'ГВС' : 'ХВС';
    const flangeStroke = '#785616';
    const barbYStart = kind === 'pass_through' ? 50 : 45;
    const barbH = pexBottomY2d - barbYStart;

    const drawBarb = (bx: number): string => {
      const collarY = barbYStart - 3.5;
      return `
        <rect x="${roundMm(bx - pexHalfW - 2.2)}" y="${roundMm(collarY)}" width="${roundMm(pexDia + 4.4)}" height="3.5" rx="1.2" fill="url(#${prefix}_brass)" stroke="${flangeStroke}" stroke-width="0.85"/>
        <rect x="${roundMm(bx - pexHalfW)}" y="${roundMm(barbYStart)}" width="${pexDia}" height="${roundMm(barbH)}" rx="1" fill="url(#${prefix}_brass_dark)" stroke="${flangeStroke}" stroke-width="0.85"/>
        <line x1="${roundMm(bx - pexHalfW)}" y1="${roundMm(barbYStart + barbH * 0.25)}" x2="${roundMm(bx + pexHalfW)}" y2="${roundMm(barbYStart + barbH * 0.25)}" stroke="${flangeStroke}" stroke-width="0.9"/>
        <line x1="${roundMm(bx - pexHalfW)}" y1="${roundMm(barbYStart + barbH * 0.52)}" x2="${roundMm(bx + pexHalfW)}" y2="${roundMm(barbYStart + barbH * 0.52)}" stroke="${flangeStroke}" stroke-width="0.9"/>
        <line x1="${roundMm(bx - pexHalfW)}" y1="${roundMm(barbYStart + barbH * 0.78)}" x2="${roundMm(bx + pexHalfW)}" y2="${roundMm(barbYStart + barbH * 0.78)}" stroke="${flangeStroke}" stroke-width="0.9"/>
      `;
    };

    const bodyAndSpigots =
      kind === 'pass_through'
        ? `
        <path d="M ${roundMm(cx - 24)} ${cy - 6} A 24 22 0 0 1 ${roundMm(cx + 24)} ${cy - 6} L ${roundMm(cx + 24)} ${cy + 6} A 24 20 0 0 1 ${roundMm(cx - 24)} ${cy + 6} Z" fill="url(#${prefix}_brass)" stroke="${flangeStroke}" stroke-width="0.95"/>
        <path d="M ${roundMm(cx - 20)} ${roundMm(barbYStart)} C ${roundMm(cx - 20)} ${cy + 6}, ${roundMm(cx + 20)} ${cy + 6}, ${roundMm(cx + 20)} ${roundMm(barbYStart)}" fill="none" stroke="url(#${prefix}_brass)" stroke-width="14" stroke-linecap="round"/>
        <path d="M ${roundMm(cx - 20)} ${roundMm(barbYStart)} C ${roundMm(cx - 20)} ${cy + 6}, ${roundMm(cx + 20)} ${cy + 6}, ${roundMm(cx + 20)} ${roundMm(barbYStart)}" fill="none" stroke="${flangeStroke}" stroke-width="14.8" stroke-linecap="round" opacity="0.22"/>
        ${drawBarb(cx - 20)}
        ${drawBarb(cx + 20)}
        <circle cx="${roundMm(cx - 18)}" cy="${cy - 2}" r="2.6" fill="#cbd5e1" stroke="#334155" stroke-width="0.75"/>
        <circle cx="${roundMm(cx + 18)}" cy="${cy - 2}" r="2.6" fill="#cbd5e1" stroke="#334155" stroke-width="0.75"/>
        `
        : `
        <rect x="${roundMm(cx - 24)}" y="${cy - 7}" width="48" height="14" rx="7" fill="url(#${prefix}_brass)" stroke="${flangeStroke}" stroke-width="0.95"/>
        <circle cx="${roundMm(cx - 18)}" cy="${cy}" r="2.6" fill="#cbd5e1" stroke="#334155" stroke-width="0.75"/>
        <circle cx="${roundMm(cx + 18)}" cy="${cy}" r="2.6" fill="#cbd5e1" stroke="#334155" stroke-width="0.75"/>
        <rect x="${roundMm(cx - 8.5)}" y="${cy}" width="17" height="${roundMm(barbYStart - cy)}" fill="url(#${prefix}_brass)" stroke="${flangeStroke}" stroke-width="0.9"/>
        ${drawBarb(cx)}
        `;

    return `
      <g>
        ${bodyAndSpigots}
        <circle cx="${cx}" cy="${cy}" r="13.5" fill="url(#${prefix}_brass)" stroke="${flangeStroke}" stroke-width="1.1"/>
        <circle cx="${cx}" cy="${cy}" r="10.2" fill="#78350f" stroke="#b45309" stroke-width="0.8"/>
        <circle cx="${cx}" cy="${cy}" r="8.2" fill="#451a03" stroke="#d97706" stroke-width="0.6" stroke-dasharray="1.8 1.2"/>
        <rect x="${roundMm(cx - 12)}" y="${roundMm(cy - 20)}" width="24" height="8" rx="2" fill="#ffffff" stroke="${tagColor}" stroke-width="0.75"/>
        <text x="${cx}" y="${roundMm(cy - 14.3)}" text-anchor="middle" font-family="Arial, sans-serif" font-size="5.5" font-weight="bold" fill="${tagColor}">${tagLabel}${kind === 'pass_through' ? '·П' : ''}</text>
      </g>
    `;
  };

  const renderDualDrain2D = (): string => {
    if (!s.drainEnabled || s.mode !== 'dual') return '';
    const cx = roundMm(halfW);
    const pipeDia = s.drainDn;
    const pipeHalf = pipeDia / 2;
    const elbowCenterY = 62;
    const clampY = 112;

    return `
      <g>
        <rect x="${roundMm(cx - 6)}" y="24" width="12" height="96" rx="1.5" fill="#cbd5e1" stroke="#334155" stroke-width="0.9"/>
        <circle cx="${cx}" cy="30" r="2.2" fill="#ffffff" stroke="#334155" stroke-width="0.75"/>
        <rect x="${roundMm(cx - pipeHalf)}" y="${elbowCenterY}" width="${pipeDia}" height="${roundMm(H - elbowCenterY)}" fill="url(#${prefix}_pp_grey)" stroke="#475569" stroke-width="1"/>
        <rect x="${roundMm(cx - pipeHalf - 2.5)}" y="${roundMm(H - 18)}" width="${pipeDia + 5}" height="18" rx="1.5" fill="url(#${prefix}_pp_grey)" stroke="#334155" stroke-width="1"/>
        <line x1="${roundMm(cx - pipeHalf - 2.5)}" y1="${roundMm(H - 14)}" x2="${roundMm(cx + pipeHalf + 2.5)}" y2="${roundMm(H - 14)}" stroke="#334155" stroke-width="0.8"/>
        <circle cx="${cx}" cy="${elbowCenterY}" r="${roundMm(pipeHalf + 2.5)}" fill="url(#${prefix}_pp_grey)" stroke="#334155" stroke-width="1.1"/>
        <circle cx="${cx}" cy="${elbowCenterY}" r="${roundMm(pipeHalf - 2.5)}" fill="#475569" stroke="#1e293b" stroke-width="0.8"/>
        <circle cx="${cx}" cy="${elbowCenterY}" r="${roundMm(pipeHalf - 4.5)}" fill="#1e293b"/>
        <rect x="${roundMm(cx - pipeHalf - 8)}" y="${clampY - 4.5}" width="${pipeDia + 16}" height="9" rx="2" fill="#e2e8f0" stroke="#334155" stroke-width="0.9"/>
        <rect x="${roundMm(cx - pipeHalf - 3)}" y="${clampY - 5.5}" width="${pipeDia + 6}" height="11" rx="1.5" fill="#1e293b" stroke="#0f172a" stroke-width="0.7"/>
        <rect x="${roundMm(cx - pipeHalf - 6.5)}" y="${clampY - 2.5}" width="4" height="5" fill="#94a3b8" stroke="#334155" stroke-width="0.6"/>
        <rect x="${roundMm(cx + pipeHalf + 2.5)}" y="${clampY - 2.5}" width="4" height="5" fill="#94a3b8" stroke="#334155" stroke-width="0.6"/>
        <rect x="${roundMm(cx - 16)}" y="${roundMm(H - 34)}" width="32" height="12" rx="2" fill="#ffffff" fill-opacity="0.92" stroke="#475569" stroke-width="0.75"/>
        <text x="${cx}" y="${roundMm(H - 25.8)}" text-anchor="middle" font-family="monospace" font-size="6.8" font-weight="bold" fill="#0f172a">Ø${s.drainDn}</text>
      </g>
    `;
  };

  const renderWasherSiphon2D = (): string => {
    if (s.mode !== 'single_washer' || layout.siphonCenterX === null) return '';
    const sx = roundMm(layout.siphonCenterX + halfW);
    const boxW = 60;
    const boxH = 82;
    const boxTop = 8;
    const pipeDia = s.drainDn;
    const pipeHalf = pipeDia / 2;

    return `
      <g>
        <rect x="${roundMm(sx - pipeHalf - 3)}" y="${boxTop + boxH - 4}" width="${pipeDia + 6}" height="14" rx="2" fill="#f8fafc" stroke="#64748b" stroke-width="0.9"/>
        <rect x="${roundMm(sx - pipeHalf)}" y="${boxTop + boxH + 10}" width="${pipeDia}" height="${roundMm(H - (boxTop + boxH + 10))}" fill="url(#${prefix}_pp_grey)" stroke="#475569" stroke-width="1"/>
        <rect x="${roundMm(sx - pipeHalf - 2.5)}" y="${roundMm(H - 16)}" width="${pipeDia + 5}" height="16" rx="1.5" fill="url(#${prefix}_pp_grey)" stroke="#334155" stroke-width="1"/>
        <rect x="${roundMm(sx - boxW / 2)}" y="${boxTop}" width="${boxW}" height="${boxH}" rx="7" fill="url(#${prefix}_abs_white)" stroke="#475569" stroke-width="1.15"/>
        <rect x="${roundMm(sx - boxW / 2 + 6)}" y="${boxTop + 7}" width="${boxW - 12}" height="${boxH - 14}" rx="4" fill="none" stroke="#cbd5e1" stroke-width="0.8"/>
        <circle cx="${sx}" cy="52" r="15" fill="#e2e8f0" stroke="#64748b" stroke-width="0.9"/>
        <circle cx="${sx}" cy="52" r="11.5" fill="#facc15" stroke="#ca8a04" stroke-width="1.1"/>
        <circle cx="${sx}" cy="52" r="7.5" fill="#fde047" stroke="#a16207" stroke-width="0.7"/>
        <text x="${sx}" y="22" text-anchor="middle" font-family="Arial, sans-serif" font-size="6.2" font-weight="bold" fill="#334155">СИФОН СМ</text>
        <text x="${sx}" y="${roundMm(H - 28)}" text-anchor="middle" font-family="monospace" font-size="6.8" font-weight="bold" fill="#0f172a">Ø${s.drainDn}</text>
      </g>
    `;
  };

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}mm" height="${H}mm">
  <defs>
    <linearGradient id="${prefix}_galv" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#e2e8f0"/>
      <stop offset="50%" stop-color="#cbd5e1"/>
      <stop offset="100%" stop-color="#94a3b8"/>
    </linearGradient>
    <linearGradient id="${prefix}_brass" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fde68a"/>
      <stop offset="45%" stop-color="#d99b26"/>
      <stop offset="100%" stop-color="#92600a"/>
    </linearGradient>
    <linearGradient id="${prefix}_brass_dark" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#b47b16"/>
      <stop offset="50%" stop-color="#e8b84b"/>
      <stop offset="100%" stop-color="#85560a"/>
    </linearGradient>
    <linearGradient id="${prefix}_pp_grey" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#94a3b8"/>
      <stop offset="40%" stop-color="#cbd5e1"/>
      <stop offset="100%" stop-color="#64748b"/>
    </linearGradient>
    <linearGradient id="${prefix}_abs_white" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="100%" stop-color="#e2e8f0"/>
    </linearGradient>
  </defs>

  <rect x="${roundMm(railLeft2d)}" y="0" width="${railWidthMm}" height="${railHeightMm}" rx="1.5" fill="url(#${prefix}_galv)" stroke="#334155" stroke-width="1.1"/>
  ${renderRailSlots()}

  <text x="${roundMm(railRight2d - 16)}" y="35" text-anchor="end" font-family="monospace" font-size="5.5" font-weight="bold" fill="#334155">RuBIM ${pexMetaLabel(s.pexSize)}</text>

  ${layout.hotX !== null ? renderBrassOutlet2D(layout.hotX, s.hotOutletKind, 'hot') : ''}
  ${renderBrassOutlet2D(layout.coldX, s.coldOutletKind, 'cold')}
  ${renderDualDrain2D()}
  ${renderWasherSiphon2D()}

  ${
    s.mode === 'dual' && layout.hotX !== null
      ? `
  <line x1="${roundMm(layout.hotX + halfW)}" y1="45" x2="${roundMm(layout.coldX + halfW)}" y2="45" stroke="#2563eb" stroke-width="0.65" stroke-dasharray="2 1.5"/>
  <rect x="${roundMm(halfW - 14)}" y="41" width="28" height="8" rx="1.5" fill="#eff6ff" stroke="#93c5fd" stroke-width="0.5"/>
  <text x="${roundMm(halfW)}" y="46.8" text-anchor="middle" font-family="monospace" font-size="5.2" font-weight="bold" fill="#1d4ed8">e=${s.centerSpacingMm}</text>`
      : ''
  }

${buildSvgConnectorsLayer(connectors)}
</svg>
`;
}

export function generateWaterOutletUgoSvg(
  rawState: WaterOutletParametricState
): string {
  const layout = getWaterOutletLayout(rawState);
  const s = layout.state;
  const W = 120;
  const H = 84;

  const drawOutletSymbol = (
    cx: number,
    cy: number,
    kind: WaterOutletPortKind,
    label: string
  ) => {
    const branches =
      kind === 'pass_through'
        ? `
        <line x1="${cx - 10}" y1="${cy + 14}" x2="${cx - 10}" y2="${H - 8}" stroke="#0f172a" stroke-width="1.6"/>
        <line x1="${cx + 10}" y1="${cy + 14}" x2="${cx + 10}" y2="${H - 8}" stroke="#0f172a" stroke-width="1.6"/>
        <path d="M ${cx - 10} ${cy + 14} Q ${cx} ${cy + 4} ${cx + 10} ${cy + 14}" fill="none" stroke="#0f172a" stroke-width="1.6"/>
        <line x1="${cx}" y1="${cy + 7}" x2="${cx}" y2="${cy + 9}" stroke="#0f172a" stroke-width="1.6"/>
        `
        : `
        <line x1="${cx}" y1="${cy + 7}" x2="${cx}" y2="${H - 8}" stroke="#0f172a" stroke-width="1.6"/>
        `;
    return `
      <circle cx="${cx}" cy="${cy}" r="7" fill="#ffffff" stroke="#0f172a" stroke-width="1.8"/>
      <circle cx="${cx}" cy="${cy}" r="2.2" fill="#0f172a"/>
      ${branches}
      <text x="${cx}" y="${cy - 11}" text-anchor="middle" font-family="Arial, sans-serif" font-size="7.5" font-weight="bold" fill="#0f172a">${label}${kind === 'pass_through' ? ' П' : ''}</text>
    `;
  };

  const parts: string[] = [
    `<rect x="10" y="18" width="100" height="14" fill="none" stroke="#0f172a" stroke-width="1.2" stroke-dasharray="4 2"/>`,
  ];

  if (s.mode === 'dual') {
    parts.push(drawOutletSymbol(28, 25, s.hotOutletKind, 'Т3'));
    parts.push(drawOutletSymbol(92, 25, s.coldOutletKind, 'В1'));
    if (s.drainEnabled) {
      parts.push(`
        <circle cx="60" cy="25" r="5.5" fill="#ffffff" stroke="#0f172a" stroke-width="1.6"/>
        <line x1="56" y1="21" x2="64" y2="29" stroke="#0f172a" stroke-width="1.4"/>
        <line x1="60" y1="30.5" x2="60" y2="${H - 8}" stroke="#0f172a" stroke-width="2" stroke-dasharray="6 2.5"/>
        <text x="60" y="14" text-anchor="middle" font-family="Arial, sans-serif" font-size="7.5" font-weight="bold" fill="#0f172a">К1 Ø${s.drainDn}</text>
      `);
    }
  } else {
    parts.push(drawOutletSymbol(84, 25, s.coldOutletKind, 'В1'));
    parts.push(`
      <rect x="18" y="16" width="28" height="24" rx="2" fill="#ffffff" stroke="#0f172a" stroke-width="1.5"/>
      <path d="M 24 23 L 24 31 A 4 4 0 0 0 32 31 L 32 25 A 4 4 0 0 1 40 25 L 40 40 L 40 ${H - 8}" fill="none" stroke="#0f172a" stroke-width="1.6"/>
      <text x="32" y="12" text-anchor="middle" font-family="Arial, sans-serif" font-size="7" font-weight="bold" fill="#0f172a">СМ Ø${s.drainDn}</text>
    `);
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}mm" height="${H}mm">
  ${parts.join('\n  ')}
</svg>
`;
}

export function generateWaterOutlet3DJson(
  rawState: WaterOutletParametricState
): Geometry3DSpec {
  const layout = getWaterOutletLayout(rawState);
  const s = layout.state;
  const {
    dims,
    railWidthMm,
    railHeightMm,
    railCenterX,
    railCenterY2d,
    railStandoffMm,
    outletDepthMm,
    pexBottomY2d,
    passThroughSpigotHalfOffsetMm,
  } = layout;
  const halfH = dims.height / 2;
  const railZ = roundMm(railCenterY2d - halfH);
  const pexR = s.pexSize === '20x2.8' ? 8.2 : 6.6;
  const flangeY = 3.5;
  const pexY3d = 16;

  const wingW = s.mode === 'single_washer' ? 28 : 39;
  const railHalfW = railWidthMm / 2;
  const xL0 = railCenterX - railHalfW;
  const xL1 = xL0 + wingW;
  const xL2 = xL1 + 5;
  const xR0 = railCenterX + railHalfW;
  const xR1 = xR0 - wingW;
  const xR2 = xR1 - 5;

  const zBracketPoints: [number, number][] = [
    [roundMm(xL0), railStandoffMm - 2],
    [roundMm(xL1), railStandoffMm - 2],
    [roundMm(xL2), 0],
    [roundMm(xR2), 0],
    [roundMm(xR1), railStandoffMm - 2],
    [roundMm(xR0), railStandoffMm - 2],
    [roundMm(xR0), railStandoffMm],
    [roundMm(xR1 - 1.6), railStandoffMm],
    [roundMm(xR2 - 1.6), 2],
    [roundMm(xL2 + 1.6), 2],
    [roundMm(xL1 + 1.6), railStandoffMm],
    [roundMm(xL0), railStandoffMm],
  ];

  const nodes: Primitive3DNode[] = [
    {
      type: 'extrudeProfile',
      name: 'Монтажная Z-планка оцинкованная',
      material: 'galvanized_steel',
      extrudeAxis: 'z',
      points: zBracketPoints,
      widthMm: railHeightMm,
      bevelMm: 0,
      positionMm: [0, 0, railZ],
      castShadow: true,
      receiveShadow: true,
      paramBinding: {
        detectedKind: 'extrusion',
        confidence: 0.98,
        lockedPlanes: ['centerZ'],
        widthExpr: 'railWidthMm',
        heightExpr: 'railHeightMm',
      },
    },
  ];

  const pushOutletNodes = (
    cx: number,
    kind: WaterOutletPortKind,
    labelPrefix: string,
    connInId: string
  ) => {
    nodes.push({
      type: 'box',
      name: `${labelPrefix} — крепёжный фланец`,
      material: 'brass',
      sizeMm: [48, 3, kind === 'pass_through' ? 28 : 16],
      positionMm: [roundMm(cx), flangeY, railZ],
      paramBinding: {
        detectedKind: 'box',
        confidence: 0.96,
      },
    });
    nodes.push(
      {
        type: 'cylinder',
        name: `${labelPrefix} — винт левый`,
        material: 'chrome_steel',
        radiusTopMm: 2.6,
        radiusBottomMm: 2.6,
        heightMm: 6,
        radialSegments: 14,
        positionMm: [roundMm(cx - 18), 5, railZ],
      },
      {
        type: 'cylinder',
        name: `${labelPrefix} — винт правый`,
        material: 'chrome_steel',
        radiusTopMm: 2.6,
        radiusBottomMm: 2.6,
        heightMm: 6,
        radialSegments: 14,
        positionMm: [roundMm(cx + 18), 5, railZ],
      }
    );

    const nozzleLen = outletDepthMm - 2;
    nodes.push({
      type: 'cylinder',
      name: `${labelPrefix} — патрубок G 1/2"`,
      material: 'brass',
      radiusTopMm: 13,
      radiusBottomMm: 13.5,
      heightMm: nozzleLen,
      radialSegments: 24,
      positionMm: [roundMm(cx), roundMm(2 + nozzleLen / 2), railZ],
      paramBinding: {
        detectedKind: 'cylinder',
        confidence: 0.98,
      },
    });
    nodes.push({
      type: 'cylinder',
      name: `${labelPrefix} — внутренняя резьба`,
      material: 'brass_dark',
      radiusTopMm: 9.2,
      radiusBottomMm: 9.2,
      heightMm: 4,
      radialSegments: 20,
      positionMm: [roundMm(cx), roundMm(outletDepthMm - 1.5), railZ],
    });

    if (kind === 'pass_through') {
      const topY2d = railCenterY2d + 22;
      const archH = 12;
      nodes.push({
        type: 'box',
        name: `${labelPrefix} — U-перемычка циркуляции`,
        material: 'brass',
        sizeMm: [40 + pexR * 2, 16, archH],
        positionMm: [roundMm(cx), pexY3d, roundMm(topY2d - halfH)],
      });
      const spigotStart = topY2d + archH / 2 - 2;
      const spigotLen = Math.max(10, pexBottomY2d - spigotStart);
      const spigotCenterZ = roundMm(spigotStart + spigotLen / 2 - halfH);
      for (const [idx, dx] of [-passThroughSpigotHalfOffsetMm, passThroughSpigotHalfOffsetMm].entries()) {
        nodes.push({
          type: 'cylinder',
          name: `${labelPrefix} — буртик PEX ${idx === 0 ? 'вход' : 'транзит'}`,
          material: 'brass',
          radiusTopMm: pexR + 2.4,
          radiusBottomMm: pexR + 2.4,
          heightMm: 4,
          radialSegments: 20,
          positionMm: [roundMm(cx + dx), pexY3d, roundMm(spigotStart + 2 - halfH)],
          rotationDeg: [90, 0, 0],
        });
        nodes.push({
          type: 'cylinder',
          name: `${labelPrefix} — штуцер PEX ${idx === 0 ? 'вход' : 'транзит'}`,
          material: 'brass_dark',
          radiusTopMm: pexR,
          radiusBottomMm: pexR - 0.6,
          heightMm: spigotLen,
          radialSegments: 20,
          positionMm: [roundMm(cx + dx), pexY3d, spigotCenterZ],
          rotationDeg: [90, 0, 0],
          paramBinding: {
            detectedKind: 'cylinder',
            confidence: 0.96,
            linkedConnectorId: idx === 0 ? connInId : `${connInId.replace('_IN', '_LOOP')}`,
          },
        });
      }
    } else {
      const spigotStart = railCenterY2d;
      const spigotLen = Math.max(12, pexBottomY2d - spigotStart);
      nodes.push({
        type: 'cylinder',
        name: `${labelPrefix} — буртик PEX`,
        material: 'brass',
        radiusTopMm: pexR + 2.4,
        radiusBottomMm: pexR + 2.4,
        heightMm: 4,
        radialSegments: 20,
        positionMm: [roundMm(cx), pexY3d, roundMm(42 - halfH)],
        rotationDeg: [90, 0, 0],
      });
      nodes.push({
        type: 'cylinder',
        name: `${labelPrefix} — штуцер PEX`,
        material: 'brass_dark',
        radiusTopMm: pexR,
        radiusBottomMm: pexR - 0.6,
        heightMm: spigotLen,
        radialSegments: 20,
        positionMm: [roundMm(cx), pexY3d, roundMm(spigotStart + spigotLen / 2 - halfH)],
        rotationDeg: [90, 0, 0],
        paramBinding: {
          detectedKind: 'cylinder',
          confidence: 0.97,
          linkedConnectorId: connInId,
        },
      });
    }
  };

  if (layout.hotX !== null) {
    pushOutletNodes(layout.hotX, s.hotOutletKind, 'ГВС', 'HOT_PEX_IN');
  }
  pushOutletNodes(layout.coldX, s.coldOutletKind, 'ХВС', 'COLD_PEX_IN');

  if (s.mode === 'dual' && s.drainEnabled) {
    const pipeR = s.drainDn / 2;
    const pipeY = 34;
    const clampY2d = 112;
    const elbowCenterY2d = 62;
    const studLen = Math.max(4, pipeY - pipeR - 2.5 - 2);

    nodes.push({
      type: 'box',
      name: 'Монтажная полоса отвода канализации',
      material: 'galvanized_steel',
      sizeMm: [14, 2, 96],
      positionMm: [0, 1, roundMm(72 - halfH)],
    });
    nodes.push({
      type: 'cylinder',
      name: 'Шпилька М8 крепления канализации',
      material: 'chrome_steel',
      radiusTopMm: 4,
      radiusBottomMm: 4,
      heightMm: studLen,
      radialSegments: 16,
      positionMm: [0, roundMm(2 + studLen / 2), roundMm(clampY2d - halfH)],
    });
    nodes.push({
      type: 'cylinder',
      name: 'Хомут трубный с резиновой вставкой',
      material: 'rubber_black',
      radiusTopMm: pipeR + 4,
      radiusBottomMm: pipeR + 4,
      heightMm: 12,
      radialSegments: 24,
      positionMm: [0, pipeY, roundMm(clampY2d - halfH)],
      rotationDeg: [90, 0, 0],
    });
    nodes.push({
      type: 'cylinder',
      name: `Отвод ПП 90° DN${s.drainDn}`,
      material: 'pp_grey',
      radiusTopMm: pipeR + 3,
      radiusBottomMm: pipeR + 3,
      heightMm: 26,
      radialSegments: 24,
      positionMm: [0, roundMm(pipeY + 11), roundMm(elbowCenterY2d - halfH)],
    });
    const pipeLen = dims.height - elbowCenterY2d;
    nodes.push({
      type: 'cylinder',
      name: `Канализационный стояк ПП DN${s.drainDn}`,
      material: 'pp_grey',
      radiusTopMm: pipeR,
      radiusBottomMm: pipeR,
      heightMm: pipeLen,
      radialSegments: 24,
      positionMm: [0, pipeY, roundMm(elbowCenterY2d + pipeLen / 2 - halfH)],
      rotationDeg: [90, 0, 0],
      paramBinding: {
        detectedKind: 'cylinder',
        confidence: 0.98,
        linkedConnectorId: 'SEWER_DRAIN',
      },
    });
  }

  if (s.mode === 'single_washer' && layout.siphonCenterX !== null) {
    const sx = layout.siphonCenterX;
    const pipeR = s.drainDn / 2;
    const pipeY = 32;
    nodes.push({
      type: 'box',
      name: 'Корпус встраиваемого сифона стиральной машины',
      material: 'abs_white',
      sizeMm: [60, 44, 82],
      positionMm: [roundMm(sx), 24, roundMm(49 - halfH)],
    });
    nodes.push({
      type: 'cylinder',
      name: 'Фронтальный патрубок сифона',
      material: 'abs_white',
      radiusTopMm: 15,
      radiusBottomMm: 15,
      heightMm: 14,
      radialSegments: 24,
      positionMm: [roundMm(sx), 51, roundMm(52 - halfH)],
    });
    nodes.push({
      type: 'cylinder',
      name: 'Жёлтая монтажная заглушка сифона',
      material: 'plug_yellow',
      radiusTopMm: 11.5,
      radiusBottomMm: 12,
      heightMm: 12,
      radialSegments: 24,
      positionMm: [roundMm(sx), 61, roundMm(52 - halfH)],
    });
    const pipeTop = 90;
    const pipeLen = dims.height - pipeTop;
    nodes.push({
      type: 'cylinder',
      name: `Отводящая труба сифона ПП DN${s.drainDn}`,
      material: 'pp_grey',
      radiusTopMm: pipeR,
      radiusBottomMm: pipeR,
      heightMm: pipeLen,
      radialSegments: 24,
      positionMm: [roundMm(sx), pipeY, roundMm(pipeTop + pipeLen / 2 - halfH)],
      rotationDeg: [90, 0, 0],
      paramBinding: {
        detectedKind: 'cylinder',
        confidence: 0.98,
        linkedConnectorId: 'SEWER_DRAIN',
      },
    });
  }

  return {
    version: 1,
    units: 'mm',
    coordinateSystem: 'din_center_x_back_y_center_z',
    componentCode: 'RUBIM_WATER_OUTLET_BAR',
    dimensionsMm: dims,
    materials: {
      galvanized_steel: { color: '#cbd5e1', roughness: 0.34, metalness: 0.86 },
      chrome_steel: { color: '#e2e8f0', roughness: 0.2, metalness: 0.92 },
      brass: { color: '#d4a13e', roughness: 0.28, metalness: 0.88 },
      brass_dark: { color: '#a8771e', roughness: 0.36, metalness: 0.82 },
      pp_grey: { color: '#94a3b8', roughness: 0.45, metalness: 0.04 },
      abs_white: { color: '#f8fafc', roughness: 0.28, metalness: 0.04 },
      plug_yellow: { color: '#facc15', roughness: 0.35, metalness: 0.04 },
      rubber_black: { color: '#1e293b', roughness: 0.78, metalness: 0.02 },
    },
    nodes,
    parametricSchema: {
      version: 1,
      referencePlanes: {
        leftX: roundMm(-dims.width / 2),
        centerX: 0,
        rightX: roundMm(dims.width / 2),
        backY: 0,
        frontY: dims.depth,
        topZ: roundMm(-dims.height / 2),
        centerZ: 0,
        bottomZ: roundMm(dims.height / 2),
      },
      parameters: [
        {
          name: 'W_Assembly',
          label: 'Ширина сборки (a), мм',
          valueType: 'length_mm',
          defaultValue: dims.width,
          role: 'overall_dimension',
        },
        {
          name: 'H_Assembly',
          label: 'Высота сборки, мм',
          valueType: 'length_mm',
          defaultValue: dims.height,
          role: 'overall_dimension',
        },
        {
          name: 'D_Assembly',
          label: 'Глубина (вылет от стены), мм',
          valueType: 'length_mm',
          defaultValue: dims.depth,
          role: 'overall_dimension',
        },
        {
          name: 'CenterSpacing_e',
          label: 'Межосевое расстояние (e), мм',
          valueType: 'length_mm',
          defaultValue: s.centerSpacingMm,
          role: 'part_dimension',
        },
        {
          name: 'Drain_DN',
          label: 'Диаметр канализации DN, мм',
          valueType: 'integer',
          defaultValue: s.drainDn,
          role: 'connector_dn',
        },
        {
          name: 'InwardOffset_PEX',
          label: 'Глубина захода трубы PEX, мм',
          valueType: 'length_mm',
          defaultValue: s.inwardOffsetMm,
          isInstance: true,
          role: 'connector_inward',
        },
      ],
    },
  };
}

export function applyWaterOutletConfigToComponent(
  comp: LibraryComponent,
  rawState: WaterOutletParametricState
): LibraryComponent {
  const s = clampWaterOutletState(rawState);
  const dims = getWaterOutletDimensionsMm(s);
  const summary = resolveWaterOutletSummary(s);
  const connectors = generateWaterOutletConnectors(s);
  const geom3d = generateWaterOutlet3DJson(s);

  return {
    ...comp,
    svgContent: generateWaterOutlet2DSvg(s),
    ugoSvgContent: generateWaterOutletUgoSvg(s),
    geometry3dJson: geom3d,
    geometry3dContent: JSON.stringify(geom3d, null, 2),
    connectors,
    meta: {
      ...comp.meta,
      article: summary.article,
      dimensionsMm: dims,
      poles: summary.summaryLabel,
      mounting: summary.mountingText,
      connectors,
    },
  };
}

export function serializeWaterOutletStateQuery(
  rawState: WaterOutletParametricState
): string {
  const s = clampWaterOutletState(rawState);
  const params = new URLSearchParams();
  params.set('woMode', s.mode);
  params.set('woHot', s.hotOutletKind);
  params.set('woCold', s.coldOutletKind);
  params.set('woSpacing', String(s.centerSpacingMm));
  params.set('woDrain', s.drainEnabled ? '1' : '0');
  params.set('woDrainDn', String(s.drainDn));
  params.set('woPex', s.pexSize);
  params.set('woInward', String(s.inwardOffsetMm));
  return params.toString();
}

export function parseWaterOutletStateFromSearchParams(
  searchParams: URLSearchParams,
  spec?: ParametricWaterOutletSpec | null
): WaterOutletParametricState {
  const def = getDefaultWaterOutletState(spec);
  const modeRaw = searchParams.get('woMode');
  const hotRaw = searchParams.get('woHot');
  const coldRaw = searchParams.get('woCold');
  const spacingRaw = parseInt(searchParams.get('woSpacing') || '', 10);
  const drainRaw = searchParams.get('woDrain');
  const drainDnRaw = parseInt(searchParams.get('woDrainDn') || '', 10);
  const pexRaw = searchParams.get('woPex');
  const inwardRaw = parseFloat(searchParams.get('woInward') || '');

  return clampWaterOutletState({
    mode:
      modeRaw === 'single_washer' || modeRaw === 'dual' ? modeRaw : def.mode,
    hotOutletKind:
      hotRaw === 'pass_through' || hotRaw === 'standard'
        ? hotRaw
        : def.hotOutletKind,
    coldOutletKind:
      coldRaw === 'pass_through' || coldRaw === 'standard'
        ? coldRaw
        : def.coldOutletKind,
    centerSpacingMm:
      spacingRaw === 100 || spacingRaw === 150 || spacingRaw === 200
        ? spacingRaw
        : def.centerSpacingMm,
    drainEnabled:
      drainRaw === '0' ? false : drainRaw === '1' ? true : def.drainEnabled,
    drainDn:
      drainDnRaw === 32 || drainDnRaw === 40 || drainDnRaw === 50
        ? drainDnRaw
        : def.drainDn,
    pexSize: pexRaw === '20x2.8' || pexRaw === '16x2.2' ? pexRaw : def.pexSize,
    inwardOffsetMm: Number.isFinite(inwardRaw) ? inwardRaw : def.inwardOffsetMm,
  });
}
