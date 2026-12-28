import type {
  ComponentConnector,
  DimensionsMm,
  Geometry3DSpec,
  LibraryComponent,
  ManifoldConnectionSide,
  ManifoldHeatingKind,
  ManifoldShutoffValveType,
  ParametricManifoldSpec,
  Primitive3DNode,
} from './library-types';
import {
  buildSvgConnectorsLayer,
  directionFor2DSide,
  directionFor3DSide,
} from './connectors-utils';

export interface ManifoldParametricState {
  outletsCount: number;
  connectionSide: ManifoldConnectionSide;
  shutoffValveType: ManifoldShutoffValveType;
  manifoldType: ManifoldHeatingKind;
  hasThermometers: boolean;
  axisOffsetMm: number;
  inwardOffsetMm: number;
}

export const MANIFOLD_MIN_OUTLETS = 2;
export const MANIFOLD_MAX_OUTLETS = 12;
export const MANIFOLD_OUTLET_PRESETS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

export const MANIFOLD_PITCH_MM = 50;
export const MANIFOLD_BAR_END_MARGIN_MM = 27;
export const MANIFOLD_BAR_HEIGHT_MM = 40;
export const MANIFOLD_BAR_DEPTH_MM = 40;
export const MANIFOLD_BAR_CENTER_SPACING_MM = 210; // размер C из чертежа
export const MANIFOLD_UPPER_PIPE_AXIS_Y_MM = 28; // подающий коллектор ближе к стене
export const MANIFOLD_DEFAULT_AXIS_OFFSET_MM = 30; // разнос осей по глубине (из чертежа 30 мм, общая глубина 82 мм)
export const MANIFOLD_END_GROUP_WIDTH_MM = 60;
export const MANIFOLD_NIPPLE_BOTTOM_OFFSET_MM = 44;
export const MANIFOLD_ANGLE_VALVE_DROP_MM = 54;

function roundMm(v: number): number {
  return Math.round(v * 100) / 100;
}

export function getDefaultManifoldState(
  spec?: ParametricManifoldSpec | null
): ManifoldParametricState {
  return {
    outletsCount: spec?.defaultOutletsCount ?? 6,
    connectionSide: spec?.defaultConnectionSide ?? 'left',
    shutoffValveType: spec?.defaultShutoffValveType ?? 'straight',
    manifoldType: spec?.defaultManifoldType ?? 'underfloor',
    hasThermometers: spec?.defaultHasThermometers ?? true,
    axisOffsetMm: spec?.defaultAxisOffsetMm ?? MANIFOLD_DEFAULT_AXIS_OFFSET_MM,
    inwardOffsetMm: spec?.defaultInwardOffsetMm ?? 15,
  };
}

export function clampManifoldState(
  state: ManifoldParametricState
): ManifoldParametricState {
  const rawCount = Math.round(Number(state.outletsCount) || 6);
  const outletsCount = Math.max(
    MANIFOLD_MIN_OUTLETS,
    Math.min(MANIFOLD_MAX_OUTLETS, rawCount)
  );
  const connectionSide: ManifoldConnectionSide =
    state.connectionSide === 'right' ? 'right' : 'left';
  const shutoffValveType: ManifoldShutoffValveType =
    state.shutoffValveType === 'angle' ? 'angle' : 'straight';
  const manifoldType: ManifoldHeatingKind =
    state.manifoldType === 'radiator' ? 'radiator' : 'underfloor';
  const hasThermometers = Boolean(state.hasThermometers);
  const rawAxisOffset =
    state.axisOffsetMm === undefined || state.axisOffsetMm === null
      ? MANIFOLD_DEFAULT_AXIS_OFFSET_MM
      : Number(state.axisOffsetMm);
  const axisOffsetMm = Number.isFinite(rawAxisOffset)
    ? Math.max(0, Math.min(40, Math.round(rawAxisOffset)))
    : MANIFOLD_DEFAULT_AXIS_OFFSET_MM;
  const inwardOffsetMm = Math.max(
    8,
    Math.min(30, Math.round((Number(state.inwardOffsetMm) || 15) * 10) / 10)
  );

  return {
    outletsCount,
    connectionSide,
    shutoffValveType,
    manifoldType,
    hasThermometers,
    axisOffsetMm,
    inwardOffsetMm,
  };
}

export interface ManifoldLayout {
  state: ManifoldParametricState;
  dims: DimensionsMm;
  barLenMm: number;
  barStartX2d: number;
  barEndX2d: number;
  valveSideWidthMm: number;
  thermSpacerWidthMm: number;
  valveCoreWidthMm: number;
  endGroupStartX2d: number;
  endGroupCenterX2d: number;
  upperBarY2d: number;
  lowerBarY2d: number;
  outletXs2d: number[];
  bracketXs2d: number[];
  mainValvePortX2d: number;
  mainValveAxisX2d: number;
  thermometerCenterX2d: number | null;
  upperPipeAxisYMm: number;
  lowerPipeAxisYMm: number;
}

export function getManifoldLayout(
  rawState: ManifoldParametricState
): ManifoldLayout {
  const s = clampManifoldState(rawState);
  const barLenMm =
    (s.outletsCount - 1) * MANIFOLD_PITCH_MM + MANIFOLD_BAR_END_MARGIN_MM * 2;
  const thermSpacerWidthMm = s.hasThermometers ? 26 : 0;
  const valveCoreWidthMm = s.shutoffValveType === 'straight' ? 86 : 64;
  const valveSideWidthMm = thermSpacerWidthMm + valveCoreWidthMm;

  const upperPipeAxisYMm =
    s.axisOffsetMm > 0 ? MANIFOLD_UPPER_PIPE_AXIS_Y_MM : 38;
  const lowerPipeAxisYMm = upperPipeAxisYMm + s.axisOffsetMm;

  const width = valveSideWidthMm + barLenMm + MANIFOLD_END_GROUP_WIDTH_MM;
  const topMarginMm = 104;
  const bottomMarginMm = 104;
  const height = topMarginMm + MANIFOLD_BAR_CENTER_SPACING_MM + bottomMarginMm; // 418 мм
  // При ΔY=30 мм: 58 + 24 (до лицевой кромки хомута) = 82 мм по чертежу; с термометрами 88 мм
  const depth = lowerPipeAxisYMm + (s.hasThermometers ? 30 : 24);

  const isLeft = s.connectionSide === 'left';
  const barStartX2d = isLeft ? valveSideWidthMm : MANIFOLD_END_GROUP_WIDTH_MM;
  const barEndX2d = barStartX2d + barLenMm;

  const outletXs2d: number[] = [];
  for (let i = 0; i < s.outletsCount; i++) {
    outletXs2d.push(barStartX2d + MANIFOLD_BAR_END_MARGIN_MM + i * MANIFOLD_PITCH_MM);
  }

  // Монтажные кронштейны между крайними отводами (как на чертежах 1 и 2)
  const bracketXs2d =
    s.outletsCount >= 3
      ? [
          outletXs2d[0] + MANIFOLD_PITCH_MM / 2,
          outletXs2d[s.outletsCount - 1] - MANIFOLD_PITCH_MM / 2,
        ]
      : [barStartX2d + 10, barEndX2d - 10];

  const endGroupStartX2d = isLeft ? barEndX2d : 0;
  const endGroupCenterX2d = isLeft ? barEndX2d + 28 : 32;

  const mainValvePortX2d = isLeft ? 0 : width;
  const mainValveAxisX2d = isLeft ? 24 : width - 24;
  const thermometerCenterX2d = s.hasThermometers
    ? isLeft
      ? barStartX2d - 13
      : barEndX2d + 13
    : null;

  return {
    state: s,
    dims: { width, height, depth },
    barLenMm,
    barStartX2d,
    barEndX2d,
    valveSideWidthMm,
    thermSpacerWidthMm,
    valveCoreWidthMm,
    endGroupStartX2d,
    endGroupCenterX2d,
    upperBarY2d: topMarginMm,
    lowerBarY2d: topMarginMm + MANIFOLD_BAR_CENTER_SPACING_MM,
    outletXs2d,
    bracketXs2d,
    mainValvePortX2d,
    mainValveAxisX2d,
    thermometerCenterX2d,
    upperPipeAxisYMm,
    lowerPipeAxisYMm,
  };
}

export function getManifoldDimensionsMm(
  state: ManifoldParametricState
): DimensionsMm {
  return getManifoldLayout(state).dims;
}

export function resolveManifoldSummary(state: ManifoldParametricState) {
  const layout = getManifoldLayout(state);
  const s = layout.state;
  const typeShort = s.manifoldType === 'underfloor' ? 'UF' : 'RAD';
  const sideShort = s.connectionSide === 'left' ? 'L' : 'R';
  const valveShort = s.shutoffValveType === 'angle' ? 'ANG' : 'STR';
  const thermShort = s.hasThermometers ? '-T' : '';

  const typeLabel =
    s.manifoldType === 'underfloor'
      ? 'Для тёплого пола (расходомеры + термоклапаны)'
      : 'Для радиаторного отопления (ручные вентили)';
  const sideLabel = s.connectionSide === 'left' ? 'Левый' : 'Правый';
  const valveLabel =
    s.shutoffValveType === 'angle' ? 'Угловая арматура 90°' : 'Прямая арматура';
  const offsetText =
    s.axisOffsetMm > 0 ? `, разнос осей ΔY=${s.axisOffsetMm} мм` : ', в одной плоскости';

  return {
    article: `RB-COL-${typeShort}-${s.outletsCount}-${sideShort}-${valveShort}${thermShort}`,
    titleSuffix: `${s.outletsCount} отв. · ${sideLabel} · ${
      s.shutoffValveType === 'angle' ? 'угловой' : 'прямой'
    }`,
    typeLabel,
    sideLabel,
    valveLabel,
    dimsText: `${layout.dims.width}×${layout.dims.height}×${layout.dims.depth} мм`,
    summaryLabel: `${s.outletsCount} контуров (G 3/4" ЕК) · ${sideLabel} · ${valveLabel}${offsetText}`,
    mountingText: `Настенный монтаж (Z-кронштейн 310 мм, межосевое C=${MANIFOLD_BAR_CENTER_SPACING_MM} мм${offsetText}, шаг ${MANIFOLD_PITCH_MM} мм)`,
    totalPorts: 2 + s.outletsCount * 2,
  };
}

export function generateManifoldConnectors(
  rawState: ManifoldParametricState
): ComponentConnector[] {
  const layout = getManifoldLayout(rawState);
  const s = layout.state;
  const {
    dims,
    upperBarY2d,
    lowerBarY2d,
    upperPipeAxisYMm,
    lowerPipeAxisYMm,
  } = layout;
  const halfW = dims.width / 2;
  const halfH = dims.height / 2;

  const connectors: ComponentConnector[] = [];

  // 1. Магистральная подача (верхний коллектор, G 1")
  const mainSide = s.shutoffValveType === 'angle' ? 'bottom' : s.connectionSide;
  const mainX2d =
    s.shutoffValveType === 'angle' ? layout.mainValveAxisX2d : layout.mainValvePortX2d;
  const mainSupplyY2d =
    s.shutoffValveType === 'angle'
      ? upperBarY2d + MANIFOLD_ANGLE_VALVE_DROP_MM
      : upperBarY2d;
  const mainReturnY2d =
    s.shutoffValveType === 'angle'
      ? lowerBarY2d + MANIFOLD_ANGLE_VALVE_DROP_MM
      : lowerBarY2d;

  connectors.push({
    id: 'MAIN_SUPPLY',
    connectorKind: 'pipe',
    label: 'Подача G 1"',
    terminalGroup: 'Магистраль (кран G 1")',
    role: 'pipe_supply',
    clampType: 'thread_female',
    pipeDiameterDn: 25,
    pipeThread: 'G 1"',
    flowDirection: 'inlet',
    medium: 'hot_water',
    inwardOffsetMm: s.inwardOffsetMm,
    defaultWireColor: '#ef4444',
    pos2d: {
      x: roundMm(mainX2d),
      y: roundMm(mainSupplyY2d),
      side: mainSide,
      direction: directionFor2DSide(mainSide),
    },
    pos3d: {
      x: roundMm(mainX2d - halfW),
      y: upperPipeAxisYMm,
      z: roundMm(mainSupplyY2d - halfH),
      side: mainSide,
      direction: directionFor3DSide(mainSide),
    },
  });

  // 2. Магистральная обратка (нижний коллектор, G 1")
  connectors.push({
    id: 'MAIN_RETURN',
    connectorKind: 'pipe',
    label: 'Обратка G 1"',
    terminalGroup: 'Магистраль (кран G 1")',
    role: 'pipe_return',
    clampType: 'thread_female',
    pipeDiameterDn: 25,
    pipeThread: 'G 1"',
    flowDirection: 'outlet',
    medium: 'cold_water',
    inwardOffsetMm: s.inwardOffsetMm,
    defaultWireColor: '#0284c7',
    pos2d: {
      x: roundMm(mainX2d),
      y: roundMm(mainReturnY2d),
      side: mainSide,
      direction: directionFor2DSide(mainSide),
    },
    pos3d: {
      x: roundMm(mainX2d - halfW),
      y: lowerPipeAxisYMm,
      z: roundMm(mainReturnY2d - halfH),
      side: mainSide,
      direction: directionFor3DSide(mainSide),
    },
  });

  // 3. Отводы контуров 1..N (верхняя гребёнка — подача на Y=28, нижняя — обратка на Y=58, G 3/4" Евроконус)
  const loopInward = Math.max(8, +(s.inwardOffsetMm * 0.9).toFixed(1));
  layout.outletXs2d.forEach((ox2d, idx) => {
    const loopNum = idx + 1;
    const supplyY2d = upperBarY2d + MANIFOLD_NIPPLE_BOTTOM_OFFSET_MM;
    const returnY2d = lowerBarY2d + MANIFOLD_NIPPLE_BOTTOM_OFFSET_MM;

    connectors.push({
      id: `LOOP_${loopNum}_SUPPLY`,
      connectorKind: 'pipe',
      label: `Подача К${loopNum}`,
      terminalGroup: `Контур ${loopNum} (G 3/4" ЕК)`,
      role: 'pipe_supply',
      clampType: 'thread_male',
      pipeDiameterDn: 20,
      pipeThread: 'G 3/4" (ЕК)',
      flowDirection: 'outlet',
      medium: 'hot_water',
      inwardOffsetMm: loopInward,
      defaultWireColor: '#ef4444',
      pos2d: {
        x: roundMm(ox2d),
        y: roundMm(supplyY2d),
        side: 'bottom',
        direction: directionFor2DSide('bottom'),
      },
      pos3d: {
        x: roundMm(ox2d - halfW),
        y: upperPipeAxisYMm,
        z: roundMm(supplyY2d - halfH),
        side: 'bottom',
        direction: directionFor3DSide('bottom'),
      },
    });

    connectors.push({
      id: `LOOP_${loopNum}_RETURN`,
      connectorKind: 'pipe',
      label: `Обратка К${loopNum}`,
      terminalGroup: `Контур ${loopNum} (G 3/4" ЕК)`,
      role: 'pipe_return',
      clampType: 'thread_male',
      pipeDiameterDn: 20,
      pipeThread: 'G 3/4" (ЕК)',
      flowDirection: 'inlet',
      medium: 'cold_water',
      inwardOffsetMm: loopInward,
      defaultWireColor: '#0284c7',
      pos2d: {
        x: roundMm(ox2d),
        y: roundMm(returnY2d),
        side: 'bottom',
        direction: directionFor2DSide('bottom'),
      },
      pos3d: {
        x: roundMm(ox2d - halfW),
        y: lowerPipeAxisYMm,
        z: roundMm(returnY2d - halfH),
        side: 'bottom',
        direction: directionFor3DSide('bottom'),
      },
    });
  });

  return connectors;
}

export function generateManifold2DSvg(
  rawState: ManifoldParametricState
): string {
  const layout = getManifoldLayout(rawState);
  const s = layout.state;
  const {
    dims,
    barLenMm,
    barStartX2d,
    barEndX2d,
    upperBarY2d,
    lowerBarY2d,
    outletXs2d,
    bracketXs2d,
    mainValveAxisX2d,
    thermometerCenterX2d,
    endGroupCenterX2d,
  } = layout;
  const W = dims.width;
  const H = dims.height;
  const isLeft = s.connectionSide === 'left';
  const dir = isLeft ? -1 : 1; // направление от края гребёнки к запорной арматуре
  const prefix = 'RUBIM_HEATING_MANIFOLD';
  const connectors = generateManifoldConnectors(s);

  // 1. Кронштейны крепления (310 мм высотой, ступенчатый Z-гиб на ΔY=30 мм)
  const bracketTopY = upperBarY2d - 50;
  const bracketH = 310;
  const jogY2d = lowerBarY2d - 60;
  const bracketsSvg = bracketXs2d
    .map((bx) => {
      const holeYs = [
        bracketTopY + 14,
        bracketTopY + 95,
        bracketTopY + 145,
        bracketTopY + bracketH - 14,
      ];
      return `
    <g>
      <rect x="${roundMm(bx - 12)}" y="${bracketTopY}" width="24" height="${bracketH}" rx="2" fill="url(#${prefix}_galv)" stroke="#475569" stroke-width="0.9"/>
      <rect x="${roundMm(bx - 8)}" y="${bracketTopY + 4}" width="16" height="${bracketH - 8}" rx="1.5" fill="none" stroke="#94a3b8" stroke-width="0.5"/>
      ${
        s.axisOffsetMm > 0
          ? `<rect x="${roundMm(bx - 12)}" y="${jogY2d}" width="24" height="4.5" fill="#94a3b8" stroke="#334155" stroke-width="0.65"/>
      <line x1="${roundMm(bx - 12)}" y1="${jogY2d + 2.2}" x2="${roundMm(bx + 12)}" y2="${jogY2d + 2.2}" stroke="#475569" stroke-width="0.6"/>`
          : ''
      }
      ${holeYs
        .map(
          (hy) =>
            `<circle cx="${roundMm(bx)}" cy="${roundMm(hy)}" r="3.4" fill="#ffffff" stroke="#475569" stroke-width="0.8"/>`
        )
        .join('\n      ')}
      <!-- Хомуты на верхнем и нижнем коллекторах -->
      ${[upperBarY2d, lowerBarY2d]
        .map(
          (by) => `
      <rect x="${roundMm(bx - 13.5)}" y="${roundMm(by - 23)}" width="27" height="46" rx="2.5" fill="url(#${prefix}_galv)" stroke="#334155" stroke-width="0.9"/>
      <rect x="${roundMm(bx - 12)}" y="${roundMm(by - 21)}" width="24" height="42" rx="1.5" fill="none" stroke="#1e293b" stroke-width="1.2"/>
      <circle cx="${roundMm(bx)}" cy="${roundMm(by - 26.5)}" r="3.8" fill="#cbd5e1" stroke="#334155" stroke-width="0.7"/>
      <circle cx="${roundMm(bx)}" cy="${roundMm(by + 26.5)}" r="3.8" fill="#cbd5e1" stroke="#334155" stroke-width="0.7"/>
      <line x1="${roundMm(bx - 2)}" y1="${roundMm(by - 26.5)}" x2="${roundMm(bx + 2)}" y2="${roundMm(by - 26.5)}" stroke="#334155" stroke-width="0.7"/>
      <line x1="${roundMm(bx)}" y1="${roundMm(by - 28.5)}" x2="${roundMm(bx)}" y2="${roundMm(by - 24.5)}" stroke="#334155" stroke-width="0.7"/>`
        )
        .join('')}
    </g>`;
    })
    .join('');

  // 2. Основные коллекторные балки (40 мм высотой)
  const barFill =
    s.manifoldType === 'underfloor'
      ? `url(#${prefix}_brass_h)`
      : `url(#${prefix}_nickel_h)`;
  const barStroke = s.manifoldType === 'underfloor' ? '#7c5918' : '#475569';

  const drawBar = (yCenter: number, isSupply: boolean) => {
    const tagColor = isSupply ? '#dc2626' : '#0284c7';
    const arrowDir = isLeft ? (isSupply ? 1 : -1) : isSupply ? -1 : 1;
    const midX = roundMm(barStartX2d + barLenMm / 2);
    const arrowPts =
      arrowDir > 0
        ? `${midX - 8},${yCenter - 2.5} ${midX + 2},${yCenter - 2.5} ${midX + 2},${yCenter - 5} ${midX + 9},${yCenter} ${midX + 2},${yCenter + 5} ${midX + 2},${yCenter + 2.5} ${midX - 8},${yCenter + 2.5}`
        : `${midX + 8},${yCenter - 2.5} ${midX - 2},${yCenter - 2.5} ${midX - 2},${yCenter - 5} ${midX - 9},${yCenter} ${midX - 2},${yCenter + 5} ${midX - 2},${yCenter + 2.5} ${midX + 8},${yCenter + 2.5}`;

    return `
    <rect x="${barStartX2d}" y="${yCenter - 20}" width="${barLenMm}" height="40" rx="2.5" fill="${barFill}" stroke="${barStroke}" stroke-width="1.1"/>
    <line x1="${barStartX2d}" y1="${yCenter - 12}" x2="${barEndX2d}" y2="${yCenter - 12}" stroke="${barStroke}" stroke-width="0.45" opacity="0.45"/>
    <line x1="${barStartX2d}" y1="${yCenter + 12}" x2="${barEndX2d}" y2="${yCenter + 12}" stroke="${barStroke}" stroke-width="0.45" opacity="0.45"/>
    <!-- Фланцы перехода 1" на торцах балки -->
    <rect x="${barStartX2d - 2}" y="${yCenter - 17}" width="4" height="34" rx="1" fill="url(#${prefix}_nickel_v)" stroke="#475569" stroke-width="0.7"/>
    <rect x="${barEndX2d - 2}" y="${yCenter - 17}" width="4" height="34" rx="1" fill="url(#${prefix}_nickel_v)" stroke="#475569" stroke-width="0.7"/>
    <!-- Маркировочная наклейка направления потока -->
    <rect x="${midX - 13}" y="${yCenter - 7.5}" width="26" height="15" rx="2.5" fill="#ffffff" stroke="${tagColor}" stroke-width="0.8"/>
    <polygon points="${arrowPts}" fill="${tagColor}"/>`;
  };

  // 3. Отводы с Евроконусами G 3/4" и верхними регуляторами (Расходомеры / Термоклапаны / Ручные вентили)
  const outletsSvg = outletXs2d
    .map((ox, idx) => {
      const loopNum = idx + 1;
      // Нижний ниппель Евроконус 3/4" (на обоих коллекторах)
      const drawEuroconeBottom = (barY: number, isSupply: boolean) => {
        const yTop = barY + 20;
        const yBot = barY + MANIFOLD_NIPPLE_BOTTOM_OFFSET_MM;
        return `
      <g>
        <!-- Гайка ниппеля -->
        <rect x="${roundMm(ox - 12)}" y="${yTop}" width="24" height="7" rx="1.2" fill="url(#${prefix}_brass_v)" stroke="#7c5918" stroke-width="0.75"/>
        <line x1="${roundMm(ox - 6)}" y1="${yTop}" x2="${roundMm(ox - 6)}" y2="${yTop + 7}" stroke="#7c5918" stroke-width="0.5"/>
        <line x1="${roundMm(ox + 6)}" y1="${yTop}" x2="${roundMm(ox + 6)}" y2="${yTop + 7}" stroke="#7c5918" stroke-width="0.5"/>
        <!-- Накидная гайка / корпус Евроконуса G 3/4" -->
        <rect x="${roundMm(ox - 13.5)}" y="${yTop + 7}" width="27" height="10" rx="1.6" fill="url(#${prefix}_brass_v)" stroke="#7c5918" stroke-width="0.85"/>
        <line x1="${roundMm(ox - 7)}" y1="${yTop + 7}" x2="${roundMm(ox - 7)}" y2="${yTop + 17}" stroke="#7c5918" stroke-width="0.55"/>
        <line x1="${roundMm(ox + 7)}" y1="${yTop + 7}" x2="${roundMm(ox + 7)}" y2="${yTop + 17}" stroke="#7c5918" stroke-width="0.55"/>
        <!-- Конус и торец 3/4" -->
        <rect x="${roundMm(ox - 10.5)}" y="${yTop + 17}" width="21" height="${roundMm(yBot - (yTop + 17))}" rx="1.2" fill="url(#${prefix}_brass_v)" stroke="#7c5918" stroke-width="0.8"/>
        <text x="${roundMm(ox)}" y="${roundMm(yBot + 7.5)}" text-anchor="middle" font-family="monospace" font-size="5.6" font-weight="bold" fill="${
          isSupply ? '#b91c1c' : '#0369a1'
        }">К${loopNum}</text>
      </g>`;
      };

      // Верхняя арматура на верхнем коллекторе
      const upperTopValve =
        s.manifoldType === 'underfloor'
          ? `
      <!-- Расходомер (ротаметр 0-5 л/мин) -->
      <g>
        <rect x="${roundMm(ox - 9)}" y="${upperBarY2d - 28}" width="18" height="8" rx="1.2" fill="url(#${prefix}_brass_v)" stroke="#7c5918" stroke-width="0.8"/>
        <rect x="${roundMm(ox - 10.5)}" y="${upperBarY2d - 36}" width="21" height="8" rx="1.2" fill="url(#${prefix}_brass_v)" stroke="#7c5918" stroke-width="0.8"/>
        <!-- Красное стопорное кольцо -->
        <rect x="${roundMm(ox - 9)}" y="${upperBarY2d - 42}" width="18" height="6" rx="1" fill="#dc2626" stroke="#7f1d1d" stroke-width="0.7"/>
        <!-- Прозрачная колба со шкалой -->
        <rect x="${roundMm(ox - 7)}" y="${upperBarY2d - 74}" width="14" height="32" rx="1.5" fill="url(#${prefix}_glass)" stroke="#475569" stroke-width="0.8"/>
        <line x1="${roundMm(ox)}" y1="${upperBarY2d - 70}" x2="${roundMm(ox)}" y2="${upperBarY2d - 45}" stroke="#dc2626" stroke-width="1.2"/>
        <rect x="${roundMm(ox - 4.2)}" y="${upperBarY2d - 58}" width="8.4" height="4" rx="0.8" fill="#ef4444" stroke="#7f1d1d" stroke-width="0.5"/>
        <!-- Шкала деления -->
        <line x1="${roundMm(ox - 6.5)}" y1="${upperBarY2d - 67}" x2="${roundMm(ox - 2)}" y2="${upperBarY2d - 67}" stroke="#334155" stroke-width="0.6"/>
        <line x1="${roundMm(ox - 6.5)}" y1="${upperBarY2d - 61}" x2="${roundMm(ox - 2)}" y2="${upperBarY2d - 61}" stroke="#334155" stroke-width="0.6"/>
        <line x1="${roundMm(ox - 6.5)}" y1="${upperBarY2d - 55}" x2="${roundMm(ox - 2)}" y2="${upperBarY2d - 55}" stroke="#334155" stroke-width="0.6"/>
        <line x1="${roundMm(ox - 6.5)}" y1="${upperBarY2d - 49}" x2="${roundMm(ox - 2)}" y2="${upperBarY2d - 49}" stroke="#334155" stroke-width="0.6"/>
        <!-- Верхняя крышка ротаметра -->
        <rect x="${roundMm(ox - 8.5)}" y="${upperBarY2d - 80}" width="17" height="6" rx="1.5" fill="url(#${prefix}_nickel_v)" stroke="#475569" stroke-width="0.75"/>
      </g>`
          : `
      <!-- Красный ручной запорно-регулировочный вентиль (радиаторное отопление) -->
      <g>
        <rect x="${roundMm(ox - 10)}" y="${upperBarY2d - 29}" width="20" height="9" rx="1.2" fill="url(#${prefix}_nickel_v)" stroke="#475569" stroke-width="0.8"/>
        <rect x="${roundMm(ox - 7.5)}" y="${upperBarY2d - 36}" width="15" height="7" rx="1" fill="url(#${prefix}_brass_v)" stroke="#7c5918" stroke-width="0.7"/>
        <rect x="${roundMm(ox - 13.5)}" y="${upperBarY2d - 54}" width="27" height="18" rx="4" fill="url(#${prefix}_red_cap)" stroke="#7f1d1d" stroke-width="0.9"/>
        <line x1="${roundMm(ox - 8)}" y1="${upperBarY2d - 54}" x2="${roundMm(ox - 8)}" y2="${upperBarY2d - 36}" stroke="#991b1b" stroke-width="0.7"/>
        <line x1="${roundMm(ox)}" y1="${upperBarY2d - 54}" x2="${roundMm(ox)}" y2="${upperBarY2d - 36}" stroke="#991b1b" stroke-width="0.7"/>
        <line x1="${roundMm(ox + 8)}" y1="${upperBarY2d - 54}" x2="${roundMm(ox + 8)}" y2="${upperBarY2d - 36}" stroke="#991b1b" stroke-width="0.7"/>
      </g>`;

      // Верхняя арматура на нижнем коллекторе
      const lowerTopValve =
        s.manifoldType === 'underfloor'
          ? `
      <!-- Термостатический клапан M30x1.5 с белым защитным колпачком -->
      <g>
        <rect x="${roundMm(ox - 10.5)}" y="${lowerBarY2d - 30}" width="21" height="10" rx="1.2" fill="url(#${prefix}_brass_v)" stroke="#7c5918" stroke-width="0.8"/>
        <rect x="${roundMm(ox - 14.5)}" y="${lowerBarY2d - 58}" width="29" height="28" rx="4.5" fill="url(#${prefix}_white_cap)" stroke="#475569" stroke-width="0.95"/>
        <line x1="${roundMm(ox - 9.5)}" y1="${lowerBarY2d - 56}" x2="${roundMm(ox - 9.5)}" y2="${lowerBarY2d - 32}" stroke="#94a3b8" stroke-width="0.7"/>
        <line x1="${roundMm(ox - 3.2)}" y1="${lowerBarY2d - 56}" x2="${roundMm(ox - 3.2)}" y2="${lowerBarY2d - 32}" stroke="#94a3b8" stroke-width="0.7"/>
        <line x1="${roundMm(ox + 3.2)}" y1="${lowerBarY2d - 56}" x2="${roundMm(ox + 3.2)}" y2="${lowerBarY2d - 32}" stroke="#94a3b8" stroke-width="0.7"/>
        <line x1="${roundMm(ox + 9.5)}" y1="${lowerBarY2d - 56}" x2="${roundMm(ox + 9.5)}" y2="${lowerBarY2d - 32}" stroke="#94a3b8" stroke-width="0.7"/>
        <rect x="${roundMm(ox - 11)}" y="${lowerBarY2d - 61}" width="22" height="4" rx="1.5" fill="#e2e8f0" stroke="#64748b" stroke-width="0.7"/>
      </g>`
          : `
      <!-- Синий отсечной/балансировочный вентиль (радиаторное отопление) -->
      <g>
        <rect x="${roundMm(ox - 10)}" y="${lowerBarY2d - 29}" width="20" height="9" rx="1.2" fill="url(#${prefix}_nickel_v)" stroke="#475569" stroke-width="0.8"/>
        <rect x="${roundMm(ox - 7.5)}" y="${lowerBarY2d - 36}" width="15" height="7" rx="1" fill="url(#${prefix}_brass_v)" stroke="#7c5918" stroke-width="0.7"/>
        <rect x="${roundMm(ox - 13.5)}" y="${lowerBarY2d - 54}" width="27" height="18" rx="4" fill="url(#${prefix}_blue_cap)" stroke="#1e3a8a" stroke-width="0.9"/>
        <line x1="${roundMm(ox - 8)}" y1="${lowerBarY2d - 54}" x2="${roundMm(ox - 8)}" y2="${lowerBarY2d - 36}" stroke="#1d4ed8" stroke-width="0.7"/>
        <line x1="${roundMm(ox)}" y1="${lowerBarY2d - 54}" x2="${roundMm(ox)}" y2="${lowerBarY2d - 36}" stroke="#1d4ed8" stroke-width="0.7"/>
        <line x1="${roundMm(ox + 8)}" y1="${lowerBarY2d - 54}" x2="${roundMm(ox + 8)}" y2="${lowerBarY2d - 36}" stroke="#1d4ed8" stroke-width="0.7"/>
      </g>`;

      return `
      ${upperTopValve}
      ${drawEuroconeBottom(upperBarY2d, true)}
      ${lowerTopValve}
      ${drawEuroconeBottom(lowerBarY2d, false)}`;
    })
    .join('');

  // 4. Запорная арматура на стороне подключения (прямой / угловой шаровой кран G 1" + опц. термометр)
  const drawShutoffValveAssembly = (barY: number, isSupply: boolean) => {
    const barAttachX = isLeft ? barStartX2d : barEndX2d;
    const handleGrad = isSupply ? `url(#${prefix}_red_cap)` : `url(#${prefix}_blue_cap)`;
    const handleStroke = isSupply ? '#7f1d1d' : '#1e3a8a';
    const accentHex = isSupply ? '#dc2626' : '#2563eb';
    const parts: string[] = [];

    // Проставка с термометром (если включено)
    let valveAttachX = barAttachX;
    if (s.hasThermometers && thermometerCenterX2d !== null) {
      const tx = thermometerCenterX2d;
      parts.push(`
      <rect x="${roundMm(tx - 13)}" y="${barY - 15}" width="26" height="30" rx="2" fill="url(#${prefix}_nickel_h)" stroke="#475569" stroke-width="0.85"/>
      <circle cx="${roundMm(tx)}" cy="${barY}" r="12.5" fill="#ffffff" stroke="${accentHex}" stroke-width="2.1"/>
      <circle cx="${roundMm(tx)}" cy="${barY}" r="9.5" fill="#f8fafc" stroke="#cbd5e1" stroke-width="0.6"/>
      <line x1="${roundMm(tx)}" y1="${barY}" x2="${roundMm(tx + (isSupply ? 5.5 : 3))}" y2="${barY - (isSupply ? 4.5 : 6)}" stroke="${accentHex}" stroke-width="1.3" stroke-linecap="round"/>
      <circle cx="${roundMm(tx)}" cy="${barY}" r="1.6" fill="#0f172a"/>
      <text x="${roundMm(tx)}" y="${barY + 6.8}" text-anchor="middle" font-family="Arial, sans-serif" font-size="3.8" font-weight="bold" fill="#334155">°C</text>`);
      valveAttachX = barAttachX + dir * 26;
    }

    // Накидная гайка американки (примыкает к торцу балки или проставки термометра)
    const unionNutX = isLeft ? valveAttachX - 15 : valveAttachX;
    parts.push(`
      <rect x="${roundMm(unionNutX)}" y="${barY - 19}" width="15" height="38" rx="1.6" fill="url(#${prefix}_nickel_h)" stroke="#334155" stroke-width="0.95"/>
      <line x1="${roundMm(unionNutX)}" y1="${barY - 9}" x2="${roundMm(unionNutX + 15)}" y2="${barY - 9}" stroke="#64748b" stroke-width="0.65"/>
      <line x1="${roundMm(unionNutX)}" y1="${barY + 9}" x2="${roundMm(unionNutX + 15)}" y2="${barY + 9}" stroke="#64748b" stroke-width="0.65"/>`);

    if (s.shutoffValveType === 'straight') {
      // Прямой шаровой кран G 1"
      const bodyCenterX = isLeft ? valveAttachX - 44 : valveAttachX + 44;
      const tailX = isLeft ? valveAttachX - 28 : valveAttachX + 15;
      const inletHexX = isLeft ? 0 : W - 20;
      parts.push(`
      <rect x="${roundMm(tailX)}" y="${barY - 14.5}" width="13" height="29" fill="url(#${prefix}_nickel_h)" stroke="#475569" stroke-width="0.8"/>
      <circle cx="${roundMm(bodyCenterX)}" cy="${barY}" r="20" fill="url(#${prefix}_nickel_chamber)" stroke="#334155" stroke-width="0.95"/>
      <rect x="${roundMm(inletHexX)}" y="${barY - 19.5}" width="20" height="39" rx="1.6" fill="url(#${prefix}_nickel_h)" stroke="#334155" stroke-width="0.95"/>
      <line x1="${roundMm(inletHexX)}" y1="${barY - 10}" x2="${roundMm(inletHexX + 20)}" y2="${barY - 10}" stroke="#64748b" stroke-width="0.65"/>
      <line x1="${roundMm(inletHexX)}" y1="${barY + 10}" x2="${roundMm(inletHexX + 20)}" y2="${barY + 10}" stroke="#64748b" stroke-width="0.65"/>
      <!-- Шток и ручка-бабочка -->
      <rect x="${roundMm(bodyCenterX - 6)}" y="${barY - 27}" width="12" height="8" rx="1" fill="url(#${prefix}_nickel_v)" stroke="#475569" stroke-width="0.75"/>
      <path d="M ${roundMm(bodyCenterX - 7)} ${barY - 27} L ${roundMm(bodyCenterX - 28)} ${barY - 37} Q ${roundMm(bodyCenterX - 30)} ${barY - 40} ${roundMm(bodyCenterX - 24)} ${barY - 41} L ${roundMm(bodyCenterX - 6)} ${barY - 34} L ${roundMm(bodyCenterX + 6)} ${barY - 34} L ${roundMm(bodyCenterX + 24)} ${barY - 41} Q ${roundMm(bodyCenterX + 30)} ${barY - 40} ${roundMm(bodyCenterX + 28)} ${barY - 37} L ${roundMm(bodyCenterX + 7)} ${barY - 27} Z" fill="${handleGrad}" stroke="${handleStroke}" stroke-width="0.9"/>
      <circle cx="${roundMm(bodyCenterX)}" cy="${barY - 34}" r="3.2" fill="#e2e8f0" stroke="#334155" stroke-width="0.7"/>`);
    } else {
      // Угловой шаровой кран 90° вниз G 1"
      const bodyCenterX = mainValveAxisX2d;
      const neckX = isLeft ? bodyCenterX : valveAttachX + 15;
      const neckW = Math.abs(valveAttachX + dir * 15 - bodyCenterX);
      const botPortY = barY + MANIFOLD_ANGLE_VALVE_DROP_MM;
      parts.push(`
      <rect x="${roundMm(neckX)}" y="${barY - 14.5}" width="${roundMm(neckW)}" height="29" fill="url(#${prefix}_nickel_h)" stroke="#475569" stroke-width="0.8"/>
      <!-- Нижний вертикальный патрубок и шестигранник -->
      <rect x="${roundMm(bodyCenterX - 15)}" y="${barY}" width="30" height="${MANIFOLD_ANGLE_VALVE_DROP_MM - 18}" fill="url(#${prefix}_nickel_v)" stroke="#475569" stroke-width="0.85"/>
      <rect x="${roundMm(bodyCenterX - 19.5)}" y="${botPortY - 18}" width="39" height="18" rx="1.6" fill="url(#${prefix}_nickel_v)" stroke="#334155" stroke-width="0.95"/>
      <line x1="${roundMm(bodyCenterX - 10)}" y1="${botPortY - 18}" x2="${roundMm(bodyCenterX - 10)}" y2="${botPortY}" stroke="#64748b" stroke-width="0.65"/>
      <line x1="${roundMm(bodyCenterX + 10)}" y1="${botPortY - 18}" x2="${roundMm(bodyCenterX + 10)}" y2="${botPortY}" stroke="#64748b" stroke-width="0.65"/>
      <!-- Сферическая камера -->
      <circle cx="${roundMm(bodyCenterX)}" cy="${barY}" r="20" fill="url(#${prefix}_nickel_chamber)" stroke="#334155" stroke-width="0.95"/>
      <!-- Шток и ручка-бабочка -->
      <rect x="${roundMm(bodyCenterX - 6)}" y="${barY - 27}" width="12" height="8" rx="1" fill="url(#${prefix}_nickel_v)" stroke="#475569" stroke-width="0.75"/>
      <path d="M ${roundMm(bodyCenterX - 7)} ${barY - 27} L ${roundMm(bodyCenterX - 24)} ${barY - 37} Q ${roundMm(bodyCenterX - 26)} ${barY - 40} ${roundMm(bodyCenterX - 20)} ${barY - 41} L ${roundMm(bodyCenterX - 5)} ${barY - 34} L ${roundMm(bodyCenterX + 5)} ${barY - 34} L ${roundMm(bodyCenterX + 20)} ${barY - 41} Q ${roundMm(bodyCenterX + 26)} ${barY - 40} ${roundMm(bodyCenterX + 24)} ${barY - 37} L ${roundMm(bodyCenterX + 7)} ${barY - 27} Z" fill="${handleGrad}" stroke="${handleStroke}" stroke-width="0.9"/>
      <circle cx="${roundMm(bodyCenterX)}" cy="${barY - 34}" r="3.2" fill="#e2e8f0" stroke="#334155" stroke-width="0.7"/>`);
    }

    return parts.join('\n    ');
  };

  // 5. Концевая группа (тройник + автоматический воздухоотводчик + спускной кран со штуцером и заглушкой)
  const drawEndGroup = (barY: number) => {
    const cx = endGroupCenterX2d;
    const attachX = isLeft ? barEndX2d : barStartX2d;
    const collarX = isLeft ? attachX : attachX - 8;
    const capSideDir = isLeft ? 1 : -1;
    return `
    <g>
      <!-- Переходной бурт к коллектору -->
      <rect x="${roundMm(collarX)}" y="${barY - 17}" width="8" height="34" rx="1" fill="url(#${prefix}_nickel_v)" stroke="#334155" stroke-width="0.85"/>
      <!-- Тройник 3-ходовой -->
      <rect x="${roundMm(cx - 12)}" y="${barY - 15}" width="24" height="30" rx="2" fill="url(#${prefix}_nickel_h)" stroke="#334155" stroke-width="0.9"/>
      <!-- Автоматический воздухоотводчик сверху -->
      <rect x="${roundMm(cx - 10)}" y="${barY - 38}" width="20" height="23" rx="1.2" fill="url(#${prefix}_nickel_v)" stroke="#475569" stroke-width="0.8"/>
      <rect x="${roundMm(cx - 15)}" y="${barY - 46}" width="30" height="8" rx="1.5" fill="url(#${prefix}_nickel_v)" stroke="#334155" stroke-width="0.9"/>
      <rect x="${roundMm(cx - 14)}" y="${barY - 82}" width="28" height="36" rx="2.5" fill="url(#${prefix}_nickel_v)" stroke="#334155" stroke-width="0.95"/>
      <rect x="${roundMm(cx - 9)}" y="${barY - 90}" width="18" height="8" rx="1.2" fill="url(#${prefix}_nickel_v)" stroke="#334155" stroke-width="0.8"/>
      <rect x="${roundMm(cx - 5)}" y="${barY - 96}" width="10" height="6" rx="1" fill="#1e293b" stroke="#0f172a" stroke-width="0.7"/>
      <!-- Спускной кран снизу -->
      <rect x="${roundMm(cx - 10.5)}" y="${barY + 15}" width="21" height="16" rx="1.2" fill="url(#${prefix}_nickel_v)" stroke="#475569" stroke-width="0.8"/>
      <rect x="${roundMm(cx - 12.5)}" y="${barY + 31}" width="25" height="20" rx="1.8" fill="url(#${prefix}_nickel_v)" stroke="#334155" stroke-width="0.9"/>
      <!-- Барашек спускного крана сбоку -->
      <rect x="${roundMm(cx + capSideDir * 12)}" y="${barY + 36}" width="9" height="9" rx="1.2" fill="#e2e8f0" stroke="#334155" stroke-width="0.7"/>
      <!-- Штуцер под шланг Ø15 -->
      <rect x="${roundMm(cx - 8.5)}" y="${barY + 51}" width="17" height="7" rx="1" fill="url(#${prefix}_nickel_v)" stroke="#334155" stroke-width="0.8"/>
      <rect x="${roundMm(cx - 6.5)}" y="${barY + 58}" width="13" height="20" rx="1" fill="url(#${prefix}_nickel_v)" stroke="#475569" stroke-width="0.8"/>
      <line x1="${roundMm(cx - 6.5)}" y1="${barY + 64}" x2="${roundMm(cx + 6.5)}" y2="${barY + 64}" stroke="#475569" stroke-width="0.65"/>
      <line x1="${roundMm(cx - 6.5)}" y1="${barY + 71}" x2="${roundMm(cx + 6.5)}" y2="${barY + 71}" stroke="#475569" stroke-width="0.65"/>
      <!-- Поводок и заглушка G 3/4" -->
      <path d="M ${roundMm(cx + capSideDir * 12)} ${barY + 46} Q ${roundMm(cx + capSideDir * 28)} ${barY + 54} ${roundMm(cx + capSideDir * 24)} ${barY + 74}" fill="none" stroke="#334155" stroke-width="1.3"/>
      <rect x="${roundMm(cx + capSideDir * 24 - 8)}" y="${barY + 74}" width="16" height="14" rx="2" fill="url(#${prefix}_nickel_v)" stroke="#334155" stroke-width="0.85"/>
    </g>`;
  };

  // Размерные линии (e=50, C=210, A=...)
  const dimX1 = outletXs2d[0];
  const dimX2 = outletXs2d[1];
  const dimY50 = upperBarY2d + 54;
  const dimCX = isLeft ? barEndX2d + 16 : barStartX2d - 16;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}mm" height="${H}mm" id="${prefix}">
  <defs>
    <linearGradient id="${prefix}_galv" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#cbd5e1"/>
      <stop offset="50%" stop-color="#f1f5f9"/>
      <stop offset="100%" stop-color="#94a3b8"/>
    </linearGradient>
    <linearGradient id="${prefix}_brass_h" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#f5d57a"/>
      <stop offset="28%" stop-color="#d4a038"/>
      <stop offset="65%" stop-color="#b88422"/>
      <stop offset="100%" stop-color="#875d12"/>
    </linearGradient>
    <linearGradient id="${prefix}_brass_v" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#9e711d"/>
      <stop offset="30%" stop-color="#e4b855"/>
      <stop offset="60%" stop-color="#f5d782"/>
      <stop offset="100%" stop-color="#875d12"/>
    </linearGradient>
    <linearGradient id="${prefix}_nickel_h" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#f8fafc"/>
      <stop offset="30%" stop-color="#cbd5e1"/>
      <stop offset="70%" stop-color="#94a3b8"/>
      <stop offset="100%" stop-color="#64748b"/>
    </linearGradient>
    <linearGradient id="${prefix}_nickel_v" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#7c8798"/>
      <stop offset="32%" stop-color="#e2e8f0"/>
      <stop offset="58%" stop-color="#f8fafc"/>
      <stop offset="100%" stop-color="#64748b"/>
    </linearGradient>
    <radialGradient id="${prefix}_nickel_chamber" cx="40%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#f8fafc"/>
      <stop offset="55%" stop-color="#cbd5e1"/>
      <stop offset="100%" stop-color="#64748b"/>
    </radialGradient>
    <linearGradient id="${prefix}_glass" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#e0f2fe" stop-opacity="0.85"/>
      <stop offset="45%" stop-color="#ffffff" stop-opacity="0.95"/>
      <stop offset="100%" stop-color="#bae6fd" stop-opacity="0.85"/>
    </linearGradient>
    <linearGradient id="${prefix}_red_cap" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#b91c1c"/>
      <stop offset="45%" stop-color="#ef4444"/>
      <stop offset="100%" stop-color="#991b1b"/>
    </linearGradient>
    <linearGradient id="${prefix}_blue_cap" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#1d4ed8"/>
      <stop offset="45%" stop-color="#3b82f6"/>
      <stop offset="100%" stop-color="#1e40af"/>
    </linearGradient>
    <linearGradient id="${prefix}_white_cap" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#e2e8f0"/>
      <stop offset="45%" stop-color="#ffffff"/>
      <stop offset="100%" stop-color="#cbd5e1"/>
    </linearGradient>
  </defs>

  <!-- 1. Монтажные кронштейны -->
  <g id="${prefix}_brackets">
    ${bracketsSvg}
  </g>

  <!-- 2. Отводы 2..12 и арматура коллекторов -->
  <g id="${prefix}_outlets">
    ${outletsSvg}
  </g>

  <!-- 3. Основные балки коллектора (Подача сверху, Обратка снизу) -->
  <g id="${prefix}_bars">
    ${drawBar(upperBarY2d, true)}
    ${drawBar(lowerBarY2d, false)}
  </g>

  <!-- 4. Запорная арматура G 1" (Прямая / Угловая, Левая / Правая) -->
  <g id="${prefix}_valves">
    ${drawShutoffValveAssembly(upperBarY2d, true)}
    ${drawShutoffValveAssembly(lowerBarY2d, false)}
  </g>

  <!-- 5. Концевые группы (Воздухоотводчик + Спускной кран) -->
  <g id="${prefix}_end_groups">
    ${drawEndGroup(upperBarY2d)}
    ${drawEndGroup(lowerBarY2d)}
  </g>

  <!-- 6. Размерные выноски -->
  <g id="${prefix}_dimensions" opacity="0.85">
    <line x1="${roundMm(dimX1)}" y1="${dimY50}" x2="${roundMm(dimX2)}" y2="${dimY50}" stroke="#2563eb" stroke-width="0.7" stroke-dasharray="2 1.5"/>
    <rect x="${roundMm((dimX1 + dimX2) / 2 - 11)}" y="${dimY50 - 4.5}" width="22" height="9" rx="1.5" fill="#eff6ff" stroke="#93c5fd" stroke-width="0.5"/>
    <text x="${roundMm((dimX1 + dimX2) / 2)}" y="${dimY50 + 2}" text-anchor="middle" font-family="monospace" font-size="6" font-weight="bold" fill="#1d4ed8">50</text>

    <line x1="${roundMm(dimCX)}" y1="${upperBarY2d}" x2="${roundMm(dimCX)}" y2="${lowerBarY2d}" stroke="#2563eb" stroke-width="0.7" stroke-dasharray="2 1.5"/>
    <rect x="${roundMm(dimCX - 14)}" y="${roundMm((upperBarY2d + lowerBarY2d) / 2 - 5)}" width="28" height="10" rx="1.5" fill="#eff6ff" stroke="#93c5fd" stroke-width="0.5"/>
    <text x="${roundMm(dimCX)}" y="${roundMm((upperBarY2d + lowerBarY2d) / 2 + 2)}" text-anchor="middle" font-family="monospace" font-size="6" font-weight="bold" fill="#1d4ed8">C=210</text>

    <text x="${roundMm(W / 2)}" y="${roundMm(H - 6)}" text-anchor="middle" font-family="monospace" font-size="6.8" font-weight="bold" fill="#334155">RuBIM · ${
    s.manifoldType === 'underfloor' ? 'Тёплый пол' : 'Радиаторный'
  } · ${s.outletsCount} отв. · ${isLeft ? 'Левый' : 'Правый'} · ${
    s.shutoffValveType === 'angle' ? 'Угловой' : 'Прямой'
  } · A=${W} мм${s.axisOffsetMm > 0 ? ` · ΔY=${s.axisOffsetMm} мм` : ''} · D=${dims.depth} мм</text>
  </g>

${buildSvgConnectorsLayer(connectors)}
</svg>
`;
}

export function generateManifoldUgoSvg(
  rawState: ManifoldParametricState
): string {
  const s = clampManifoldState(rawState);
  const N = s.outletsCount;
  const step = 18;
  const barW = (N - 1) * step + 28;
  const W = Math.max(180, barW + 96);
  const H = 136;

  const isLeft = s.connectionSide === 'left';
  const barX0 = isLeft ? 58 : 38;
  const barX1 = barX0 + barW;
  const upperY = 38;
  const lowerY = 78;

  const drawValveSymbol = (cx: number, cy: number, isSupply: boolean) => {
    const tag = isSupply ? 'Т1' : 'Т2';
    if (s.shutoffValveType === 'straight') {
      const portX = isLeft ? cx - 22 : cx + 22;
      const vX0 = cx - 7;
      const vX1 = cx + 7;
      return `
      <line x1="${isLeft ? portX : cx + 7}" y1="${cy}" x2="${isLeft ? vX0 : portX}" y2="${cy}" />
      <line x1="${isLeft ? vX1 : barX1}" y1="${cy}" x2="${isLeft ? barX0 : vX0}" y2="${cy}" />
      <polygon points="${vX0},${cy - 4.5} ${cx},${cy} ${vX0},${cy + 4.5}" fill="#ffffff" />
      <polygon points="${vX1},${cy - 4.5} ${cx},${cy} ${vX1},${cy + 4.5}" fill="#ffffff" />
      <circle cx="${cx}" cy="${cy}" r="2.2" fill="#ffffff" />
      <line x1="${cx}" y1="${cy - 2.2}" x2="${cx}" y2="${cy - 8}" />
      <line x1="${cx - 4.5}" y1="${cy - 8}" x2="${cx + 4.5}" y2="${cy - 8}" stroke-width="1.2" />
      <text x="${isLeft ? portX - 2 : portX + 2}" y="${cy - 4}" text-anchor="${
        isLeft ? 'end' : 'start'
      }" font-family="Arial, sans-serif" font-size="6.5" font-weight="bold" fill="#0f172a" stroke="none">${tag}</text>`;
    }
    // Угловой кран 90° вниз
    return `
      <line x1="${isLeft ? cx + 6 : barX1}" y1="${cy}" x2="${isLeft ? barX0 : cx - 6}" y2="${cy}" />
      <line x1="${cx}" y1="${cy + 6}" x2="${cx}" y2="${cy + 18}" />
      <polygon points="${isLeft ? cx + 6 : cx - 6},${cy - 4.5} ${cx},${cy} ${
      isLeft ? cx + 6 : cx - 6
    },${cy + 4.5}" fill="#ffffff" />
      <polygon points="${cx - 4.5},${cy + 6} ${cx},${cy} ${cx + 4.5},${cy + 6}" fill="#ffffff" />
      <circle cx="${cx}" cy="${cy}" r="2.2" fill="#ffffff" />
      <line x1="${cx}" y1="${cy - 2.2}" x2="${cx}" y2="${cy - 8}" />
      <line x1="${cx - 4.5}" y1="${cy - 8}" x2="${cx + 4.5}" y2="${cy - 8}" stroke-width="1.2" />
      <text x="${cx + (isLeft ? -8 : 8)}" y="${cy + 16}" text-anchor="${
      isLeft ? 'end' : 'start'
    }" font-family="Arial, sans-serif" font-size="6.5" font-weight="bold" fill="#0f172a" stroke="none">${tag}</text>`;
  };

  const valveX = isLeft ? barX0 - 20 : barX1 + 20;
  const endX = isLeft ? barX1 + 14 : barX0 - 14;

  const outletsLines: string[] = [];
  for (let i = 0; i < N; i++) {
    const ox = barX0 + 14 + i * step;
    if (s.manifoldType === 'underfloor') {
      outletsLines.push(`
      <!-- Подача: расходомер -->
      <line x1="${ox}" y1="${upperY}" x2="${ox}" y2="${upperY + 20}" />
      <rect x="${ox - 3.2}" y="${upperY - 12}" width="6.4" height="9" fill="#ffffff" />
      <line x1="${ox}" y1="${upperY - 3}" x2="${ox}" y2="${upperY}" />
      <!-- Обратка: термоклапан -->
      <line x1="${ox}" y1="${lowerY}" x2="${ox}" y2="${lowerY + 24}" />
      <rect x="${ox - 3.2}" y="${lowerY - 11}" width="6.4" height="7" fill="#ffffff" />
      <line x1="${ox}" y1="${lowerY - 4}" x2="${ox}" y2="${lowerY}" />
      <text x="${ox}" y="${lowerY + 33}" text-anchor="middle" font-family="monospace" font-size="5.5" font-weight="bold" fill="#0f172a" stroke="none">К${
        i + 1
      }</text>`);
    } else {
      outletsLines.push(`
      <!-- Подача + Обратка: ручные вентили -->
      <line x1="${ox}" y1="${upperY}" x2="${ox}" y2="${upperY + 20}" />
      <polygon points="${ox - 3},${upperY - 10} ${ox + 3},${upperY - 10} ${ox},${upperY - 5}" fill="#ffffff" />
      <line x1="${ox}" y1="${upperY - 5}" x2="${ox}" y2="${upperY}" />
      <line x1="${ox}" y1="${lowerY}" x2="${ox}" y2="${lowerY + 24}" />
      <polygon points="${ox - 3},${lowerY - 10} ${ox + 3},${lowerY - 10} ${ox},${lowerY - 5}" fill="#ffffff" />
      <line x1="${ox}" y1="${lowerY - 5}" x2="${ox}" y2="${lowerY}" />
      <text x="${ox}" y="${lowerY + 33}" text-anchor="middle" font-family="monospace" font-size="5.5" font-weight="bold" fill="#0f172a" stroke="none">К${
        i + 1
      }</text>`);
    }
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}mm" height="${H}mm" id="RUBIM_HEATING_MANIFOLD_UGO">
  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" fill="#ffffff" stroke="none" />
  <g stroke="#0f172a" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <!-- Гребёнки подающая (верх) и обратная (низ) -->
    <line x1="${barX0}" y1="${upperY}" x2="${barX1}" y2="${upperY}" stroke-width="2.6" />
    <line x1="${barX0}" y1="${lowerY}" x2="${barX1}" y2="${lowerY}" stroke-width="2.6" />

    <!-- Запорные краны на стороне подключения -->
    ${drawValveSymbol(valveX, upperY, true)}
    ${drawValveSymbol(valveX, lowerY, false)}

    <!-- Термометры на подводке (если включены) -->
    ${
      s.hasThermometers
        ? `<circle cx="${isLeft ? barX0 - 7 : barX1 + 7}" cy="${upperY}" r="3.6" fill="#ffffff" />
           <circle cx="${isLeft ? barX0 - 7 : barX1 + 7}" cy="${lowerY}" r="3.6" fill="#ffffff" />`
        : ''
    }

    <!-- Концевая группа: воздухоотводчик и дренаж -->
    ${[upperY, lowerY]
      .map(
        (cy) => `
    <line x1="${isLeft ? barX1 : barX0}" y1="${cy}" x2="${endX}" y2="${cy}" />
    <line x1="${endX}" y1="${cy - 10}" x2="${endX}" y2="${cy + 10}" />
    <rect x="${endX - 3.5}" y="${cy - 18}" width="7" height="8" fill="#ffffff" />
    <polygon points="${endX - 3},${cy + 10} ${endX + 3},${cy + 10} ${endX},${cy + 15}" fill="#ffffff" />`
      )
      .join('')}

    <!-- Отводы контуров -->
    ${outletsLines.join('')}
  </g>

  <text x="${W / 2}" y="12" text-anchor="middle" font-family="Arial, sans-serif" font-size="7.5" font-weight="bold" fill="#0f172a">Коллектор ${
    s.manifoldType === 'underfloor' ? 'тёплого пола (FI/TV)' : 'радиаторный (РО)'
  } · ${N} конт.</text>
  <text x="${W / 2}" y="${H - 6}" text-anchor="middle" font-family="Arial, sans-serif" font-size="6.2" font-weight="600" fill="#334155">G 1" (${
    isLeft ? 'Левый' : 'Правый'
  } · ${s.shutoffValveType === 'angle' ? 'Угловой' : 'Прямой'}) · ${N}×2 G 3/4" ЕК${
    s.axisOffsetMm > 0 ? ` · ΔY=${s.axisOffsetMm} мм` : ''
  }</text>
</svg>
`;
}

export function generateManifold3DJson(
  rawState: ManifoldParametricState
): Geometry3DSpec {
  const layout = getManifoldLayout(rawState);
  const s = layout.state;
  const {
    dims,
    barLenMm,
    barStartX2d,
    barEndX2d,
    upperBarY2d,
    lowerBarY2d,
    outletXs2d,
    bracketXs2d,
    mainValveAxisX2d,
    thermometerCenterX2d,
    endGroupCenterX2d,
    upperPipeAxisYMm,
    lowerPipeAxisYMm,
  } = layout;

  const halfW = dims.width / 2;
  const halfH = dims.height / 2;
  const toX = (x2d: number) => roundMm(x2d - halfW);
  const toZ = (y2d: number) => roundMm(y2d - halfH);

  const isLeft = s.connectionSide === 'left';
  const dir = isLeft ? -1 : 1;
  const upperPy = upperPipeAxisYMm; // 28 мм (подача ближе к стене)
  const lowerPy = lowerPipeAxisYMm; // 58 мм (обратка сдвинута вперёд на ΔY=30 мм)
  const barMat = s.manifoldType === 'underfloor' ? 'brass' : 'nickel_brass';

  const nodes: Primitive3DNode[] = [];

  // 1. Двойные настенные монтажные ступенчатые Z-кронштейны (ΔY=30 мм, общая глубина 82 мм) + хомуты
  const upperBarZ = toZ(upperBarY2d);
  const lowerBarZ = toZ(lowerBarY2d);
  const hb = MANIFOLD_BAR_HEIGHT_MM / 2; // 20
  const bracketTopZ = roundMm(upperBarZ - 50);
  const bracketBotZ = roundMm(lowerBarZ + 50);

  const upperPadFrontY = roundMm(upperPy - hb); // 8 мм при upperPy=28
  const lowerPadFrontY = roundMm(lowerPy - hb); // 38 мм при lowerPy=58
  const sheetT = 3;
  const zJog = roundMm(lowerBarZ - 60);

  const bracketSideProfilePts: [number, number][] =
    s.axisOffsetMm > 0
      ? [
          [bracketTopZ, sheetT],
          [roundMm(bracketTopZ + 14), sheetT],
          [roundMm(upperBarZ - 34), upperPadFrontY],
          [roundMm(upperBarZ + 34), upperPadFrontY],
          [roundMm(upperBarZ + 44), sheetT],
          [zJog, sheetT],
          [zJog, lowerPadFrontY],
          [bracketBotZ, lowerPadFrontY],
          [bracketBotZ, roundMm(lowerPadFrontY - sheetT)],
          [roundMm(zJog + sheetT), roundMm(lowerPadFrontY - sheetT)],
          [roundMm(zJog + sheetT), 0],
          [roundMm(upperBarZ + 45), 0],
          [roundMm(upperBarZ + 35), roundMm(upperPadFrontY - sheetT)],
          [roundMm(upperBarZ - 35), roundMm(upperPadFrontY - sheetT)],
          [roundMm(bracketTopZ + 15), 0],
          [bracketTopZ, 0],
        ]
      : [
          [bracketTopZ, sheetT],
          [roundMm(upperBarZ - 34), upperPadFrontY],
          [roundMm(lowerBarZ + 34), upperPadFrontY],
          [bracketBotZ, sheetT],
          [bracketBotZ, 0],
          [roundMm(lowerBarZ + 35), roundMm(upperPadFrontY - sheetT)],
          [roundMm(upperBarZ - 35), roundMm(upperPadFrontY - sheetT)],
          [bracketTopZ, 0],
        ];

  for (const [bIdx, bx2d] of bracketXs2d.entries()) {
    const bx = toX(bx2d);
    // Штампованная Z-стойка кронштейна (профиль вдоль X)
    nodes.push({
      type: 'extrudeProfile',
      name: `Кронштейн ${bIdx + 1} — Z-профиль (разнос ΔY=${s.axisOffsetMm} мм)`,
      material: 'galvanized_steel',
      extrudeAxis: 'x',
      points: bracketSideProfilePts,
      widthMm: 24,
      bevelMm: 0,
      positionMm: [bx, 0, 0],
      castShadow: true,
      receiveShadow: true,
    });

    // Хомуты на верхнем (Y=28) и нижнем (Y=58) коллекторах
    for (const [barIdx, barInfo] of [
      { bz: upperBarZ, py: upperPy, tag: 'подача' },
      { bz: lowerBarZ, py: lowerPy, tag: 'обратка' },
    ].entries()) {
      const { bz, py: bpy, tag } = barInfo;
      nodes.push({
        type: 'box',
        name: `Хомут ${bIdx + 1}.${barIdx + 1} (${tag}) — резиновая обойма`,
        material: 'rubber_black',
        sizeMm: [24, 44, 44],
        positionMm: [bx, bpy, bz],
      });
      nodes.push({
        type: 'box',
        name: `Хомут ${bIdx + 1}.${barIdx + 1} (${tag}) — стальная скоба`,
        material: 'galvanized_steel',
        sizeMm: [18, 48, 48],
        positionMm: [bx, bpy, bz],
        castShadow: true,
      });
    }
  }

  // 2. Основные коллекторные балки (восьмигранный/скошенный профиль 40×40 мм, разнесённые по глубине Y)
  const barCenterX = toX((barStartX2d + barEndX2d) / 2);
  const chamfer = 6;
  const makeBarProfile = (pyCenter: number): [number, number][] => [
    [-hb + chamfer, pyCenter - hb],
    [hb - chamfer, pyCenter - hb],
    [hb, pyCenter - hb + chamfer],
    [hb, pyCenter + hb - chamfer],
    [hb - chamfer, pyCenter + hb],
    [-hb + chamfer, pyCenter + hb],
    [-hb, pyCenter + hb - chamfer],
    [-hb, pyCenter - hb + chamfer],
  ];

  for (const [barIdx, barSpec] of [
    { bz: upperBarZ, py: upperPy, name: 'Подающий коллектор (верхний, ближе к стене)' },
    { bz: lowerBarZ, py: lowerPy, name: 'Обратный коллектор (нижний, вынос +ΔY)' },
  ].entries()) {
    nodes.push({
      type: 'extrudeProfile',
      name: barSpec.name,
      material: barMat,
      extrudeAxis: 'x',
      points: makeBarProfile(barSpec.py),
      widthMm: barLenMm,
      bevelMm: 0.9,
      positionMm: [barCenterX, 0, barSpec.bz],
      castShadow: true,
      receiveShadow: true,
      paramBinding: {
        detectedKind: 'extrusion',
        confidence: 0.98,
        lockedPlanes: ['centerZ'],
        widthExpr: 'barLenMm',
      },
    });
    void barIdx;
  }

  // Лицевая шильдик-табличка на верхнем коллекторе (лицевая грань upperPy + hb + 0.35)
  nodes.push({
    type: 'faceLabel',
    name: 'Шильдик коллектора',
    sizeMm: [Math.min(72, barLenMm * 0.65), 18],
    positionMm: [barCenterX, roundMm(upperPy + hb + 0.35), upperBarZ],
    bgColor: '#ffffff',
    accentColor: s.manifoldType === 'underfloor' ? '#dc2626' : '#0284c7',
    title: 'RuBIM',
    subtitle: `${s.manifoldType === 'underfloor' ? 'Тёплый пол' : 'Радиаторы'} · ${s.outletsCount} конт.`,
    badge: s.shutoffValveType === 'angle' ? 'Угловой' : 'Прямой',
    footerText: `G 1" / G 3/4" · ΔY=${s.axisOffsetMm} мм`,
  });

  // 3. Отводы 1..N (верхняя гребёнка на upperPy, нижняя на lowerPy)
  for (const [idx, ox2d] of outletXs2d.entries()) {
    const ox = toX(ox2d);
    const loopNum = idx + 1;

    // Нижние Евроконусы G 3/4" на обеих балках
    for (const [barIdx, barY2d] of [upperBarY2d, lowerBarY2d].entries()) {
      const bz = toZ(barY2d);
      const isSupply = barIdx === 0;
      const barPy = isSupply ? upperPy : lowerPy;
      const connId = `LOOP_${loopNum}_${isSupply ? 'SUPPLY' : 'RETURN'}`;

      nodes.push({
        type: 'cylinder',
        name: `Ниппель К${loopNum} (${isSupply ? 'подача' : 'обратка'}) — шестигранник`,
        material: 'brass',
        radiusTopMm: 12.5,
        radiusBottomMm: 12.5,
        heightMm: 8,
        radialSegments: 6,
        positionMm: [ox, barPy, roundMm(bz + 24)],
        rotationDeg: [90, 0, 0],
      });
      nodes.push({
        type: 'cylinder',
        name: `Гайка Евроконус К${loopNum} (${isSupply ? 'подача' : 'обратка'})`,
        material: 'brass',
        radiusTopMm: 14,
        radiusBottomMm: 14,
        heightMm: 10,
        radialSegments: 6,
        positionMm: [ox, barPy, roundMm(bz + 32)],
        rotationDeg: [90, 0, 0],
      });
      nodes.push({
        type: 'cylinder',
        name: `Штуцер Евроконус G 3/4" К${loopNum}`,
        material: 'brass_dark',
        radiusTopMm: 10.5,
        radiusBottomMm: 9.8,
        heightMm: 10,
        radialSegments: 20,
        positionMm: [ox, barPy, roundMm(bz + 39)],
        rotationDeg: [90, 0, 0],
        paramBinding: {
          detectedKind: 'cylinder',
          confidence: 0.97,
          linkedConnectorId: connId,
        },
      });
    }

    // Верхняя арматура на подающей и обратной балках
    if (s.manifoldType === 'underfloor') {
      nodes.push(
        {
          type: 'cylinder',
          name: `Расходомер К${loopNum} — латунная база`,
          material: 'brass',
          radiusTopMm: 10.5,
          radiusBottomMm: 10.5,
          heightMm: 16,
          radialSegments: 6,
          positionMm: [ox, upperPy, roundMm(upperBarZ - 28)],
          rotationDeg: [90, 0, 0],
        },
        {
          type: 'cylinder',
          name: `Расходомер К${loopNum} — красное кольцо`,
          material: 'accent_red',
          radiusTopMm: 9.5,
          radiusBottomMm: 9.5,
          heightMm: 6,
          radialSegments: 18,
          positionMm: [ox, upperPy, roundMm(upperBarZ - 39)],
          rotationDeg: [90, 0, 0],
        },
        {
          type: 'cylinder',
          name: `Расходомер К${loopNum} — стеклянная колба`,
          material: 'glass_tube',
          radiusTopMm: 7.2,
          radiusBottomMm: 7.2,
          heightMm: 32,
          radialSegments: 20,
          positionMm: [ox, upperPy, roundMm(upperBarZ - 58)],
          rotationDeg: [90, 0, 0],
        },
        {
          type: 'cylinder',
          name: `Расходомер К${loopNum} — поплавок`,
          material: 'accent_red',
          radiusTopMm: 4.5,
          radiusBottomMm: 4.5,
          heightMm: 5,
          radialSegments: 16,
          positionMm: [ox, upperPy, roundMm(upperBarZ - 56)],
          rotationDeg: [90, 0, 0],
        },
        {
          type: 'cylinder',
          name: `Расходомер К${loopNum} — верхняя крышка`,
          material: 'nickel_machined',
          radiusTopMm: 8.5,
          radiusBottomMm: 8.5,
          heightMm: 6,
          radialSegments: 18,
          positionMm: [ox, upperPy, roundMm(upperBarZ - 77)],
          rotationDeg: [90, 0, 0],
        }
      );
      // Нижняя балка — термостатический клапан с белым колпачком (на lowerPy)
      nodes.push(
        {
          type: 'cylinder',
          name: `Термоклапан К${loopNum} — корпус`,
          material: 'brass',
          radiusTopMm: 10.5,
          radiusBottomMm: 10.5,
          heightMm: 10,
          radialSegments: 6,
          positionMm: [ox, lowerPy, roundMm(lowerBarZ - 25)],
          rotationDeg: [90, 0, 0],
        },
        {
          type: 'cylinder',
          name: `Термоклапан К${loopNum} — защитный колпачок M30x1.5`,
          material: 'cap_white',
          radiusTopMm: 13.8,
          radiusBottomMm: 14.5,
          heightMm: 28,
          radialSegments: 16,
          positionMm: [ox, lowerPy, roundMm(lowerBarZ - 44)],
          rotationDeg: [90, 0, 0],
        }
      );
    } else {
      // Радиаторный коллектор: красные маховики сверху (upperPy), синие маховики снизу (lowerPy)
      nodes.push(
        {
          type: 'cylinder',
          name: `Вентиль подачи К${loopNum} — букса`,
          material: 'nickel_machined',
          radiusTopMm: 10,
          radiusBottomMm: 10,
          heightMm: 14,
          radialSegments: 6,
          positionMm: [ox, upperPy, roundMm(upperBarZ - 27)],
          rotationDeg: [90, 0, 0],
        },
        {
          type: 'cylinder',
          name: `Вентиль подачи К${loopNum} — красный маховик`,
          material: 'accent_red',
          radiusTopMm: 13.5,
          radiusBottomMm: 13,
          heightMm: 18,
          radialSegments: 16,
          positionMm: [ox, upperPy, roundMm(upperBarZ - 45)],
          rotationDeg: [90, 0, 0],
        },
        {
          type: 'cylinder',
          name: `Вентиль обратки К${loopNum} — букса`,
          material: 'nickel_machined',
          radiusTopMm: 10,
          radiusBottomMm: 10,
          heightMm: 14,
          radialSegments: 6,
          positionMm: [ox, lowerPy, roundMm(lowerBarZ - 27)],
          rotationDeg: [90, 0, 0],
        },
        {
          type: 'cylinder',
          name: `Вентиль обратки К${loopNum} — синий маховик`,
          material: 'accent_blue',
          radiusTopMm: 13.5,
          radiusBottomMm: 13,
          heightMm: 18,
          radialSegments: 16,
          positionMm: [ox, lowerPy, roundMm(lowerBarZ - 45)],
          rotationDeg: [90, 0, 0],
        }
      );
    }
  }

  // 4. Запорная арматура G 1" + опциональные термометры (по осям upperPy и lowerPy)
  for (const [barIdx, barY2d] of [upperBarY2d, lowerBarY2d].entries()) {
    const isSupply = barIdx === 0;
    const bz = toZ(barY2d);
    const barPy = isSupply ? upperPy : lowerPy;
    const barAttach2d = isLeft ? barStartX2d : barEndX2d;
    const handleMat = isSupply ? 'accent_red' : 'accent_blue';
    const connId = isSupply ? 'MAIN_SUPPLY' : 'MAIN_RETURN';

    let valveAttach2d = barAttach2d;
    if (s.hasThermometers && thermometerCenterX2d !== null) {
      const tx = toX(thermometerCenterX2d);
      nodes.push({
        type: 'box',
        name: `Проставка термометра (${isSupply ? 'подача' : 'обратка'})`,
        material: 'nickel_brass',
        sizeMm: [26, 30, 30],
        positionMm: [tx, barPy, bz],
      });
      nodes.push({
        type: 'cylinder',
        name: `Корпус термометра (${isSupply ? 'подача' : 'обратка'})`,
        material: handleMat,
        radiusTopMm: 13,
        radiusBottomMm: 13,
        heightMm: 12,
        radialSegments: 24,
        positionMm: [tx, roundMm(barPy + 21), bz],
      });
      nodes.push({
        type: 'cylinder',
        name: `Циферблат термометра`,
        material: 'dial_white',
        radiusTopMm: 10.8,
        radiusBottomMm: 10.8,
        heightMm: 2,
        radialSegments: 24,
        positionMm: [tx, roundMm(barPy + 26.5), bz],
      });
      valveAttach2d = barAttach2d + dir * 26;
    }

    // Гайка американки
    const nutX = toX(valveAttach2d + dir * 7.5);
    nodes.push({
      type: 'cylinder',
      name: `Американка G 1" (${isSupply ? 'подача' : 'обратка'})`,
      material: 'nickel_machined',
      radiusTopMm: 20,
      radiusBottomMm: 20,
      heightMm: 15,
      radialSegments: 6,
      positionMm: [nutX, barPy, bz],
      rotationDeg: [0, 0, 90],
    });

    if (s.shutoffValveType === 'straight') {
      const bodyX = toX(valveAttach2d + dir * 44);
      const portX = toX(isLeft ? 10 : dims.width - 10);
      nodes.push(
        {
          type: 'cylinder',
          name: `Штуцер крана (${isSupply ? 'подача' : 'обратка'})`,
          material: 'nickel_brass',
          radiusTopMm: 15,
          radiusBottomMm: 15,
          heightMm: 16,
          radialSegments: 20,
          positionMm: [toX(valveAttach2d + dir * 22), barPy, bz],
          rotationDeg: [0, 0, 90],
        },
        {
          type: 'cylinder',
          name: `Шаровой кран G 1" (${isSupply ? 'подача' : 'обратка'})`,
          material: 'nickel_brass',
          radiusTopMm: 20,
          radiusBottomMm: 20,
          heightMm: 34,
          radialSegments: 24,
          positionMm: [bodyX, barPy, bz],
          rotationDeg: [0, 0, 90],
        },
        {
          type: 'cylinder',
          name: `Входной порт G 1" (${isSupply ? 'подача' : 'обратка'})`,
          material: 'nickel_machined',
          radiusTopMm: 20,
          radiusBottomMm: 20,
          heightMm: 20,
          radialSegments: 6,
          positionMm: [portX, barPy, bz],
          rotationDeg: [0, 0, 90],
          paramBinding: {
            detectedKind: 'hex_prism',
            confidence: 0.97,
            linkedConnectorId: connId,
          },
        },
        {
          type: 'cylinder',
          name: `Шток крана`,
          material: 'nickel_machined',
          radiusTopMm: 6.2,
          radiusBottomMm: 6.2,
          heightMm: 10,
          radialSegments: 16,
          positionMm: [bodyX, barPy, roundMm(bz - 23)],
          rotationDeg: [90, 0, 0],
        },
        {
          type: 'box',
          name: `Ручка-бабочка крана (${isSupply ? 'красная' : 'синяя'})`,
          material: handleMat,
          sizeMm: [56, 10, 12],
          positionMm: [bodyX, barPy, roundMm(bz - 34)],
          castShadow: true,
        }
      );
    } else {
      // Угловой шаровой кран 90° вниз
      const bodyX = toX(mainValveAxisX2d);
      const neckStart2d = valveAttach2d + dir * 15;
      const neckLen = Math.max(8, Math.abs(neckStart2d - mainValveAxisX2d));
      const neckCenterX = toX((neckStart2d + mainValveAxisX2d) / 2);

      nodes.push(
        {
          type: 'cylinder',
          name: `Шейка углового крана`,
          material: 'nickel_brass',
          radiusTopMm: 15,
          radiusBottomMm: 15,
          heightMm: neckLen,
          radialSegments: 20,
          positionMm: [neckCenterX, barPy, bz],
          rotationDeg: [0, 0, 90],
        },
        {
          type: 'cylinder',
          name: `Камера углового крана G 1"`,
          material: 'nickel_brass',
          radiusTopMm: 20,
          radiusBottomMm: 20,
          heightMm: 34,
          radialSegments: 24,
          positionMm: [bodyX, barPy, bz],
          rotationDeg: [0, 0, 90],
        },
        {
          type: 'cylinder',
          name: `Вертикальный отвод углового крана`,
          material: 'nickel_brass',
          radiusTopMm: 15,
          radiusBottomMm: 15,
          heightMm: 36,
          radialSegments: 20,
          positionMm: [bodyX, barPy, roundMm(bz + 18)],
          rotationDeg: [90, 0, 0],
        },
        {
          type: 'cylinder',
          name: `Шестигранник G 1" углового крана`,
          material: 'nickel_machined',
          radiusTopMm: 20,
          radiusBottomMm: 20,
          heightMm: 18,
          radialSegments: 6,
          positionMm: [bodyX, barPy, roundMm(bz + MANIFOLD_ANGLE_VALVE_DROP_MM - 9)],
          rotationDeg: [90, 0, 0],
          paramBinding: {
            detectedKind: 'hex_prism',
            confidence: 0.97,
            linkedConnectorId: connId,
          },
        },
        {
          type: 'cylinder',
          name: `Шток углового крана`,
          material: 'nickel_machined',
          radiusTopMm: 6.2,
          radiusBottomMm: 6.2,
          heightMm: 10,
          radialSegments: 16,
          positionMm: [bodyX, barPy, roundMm(bz - 23)],
          rotationDeg: [90, 0, 0],
        },
        {
          type: 'box',
          name: `Ручка-бабочка углового крана`,
          material: handleMat,
          sizeMm: [48, 10, 12],
          positionMm: [bodyX, barPy, roundMm(bz - 34)],
          castShadow: true,
        }
      );
    }
  }

  // 5. Концевая группа (воздухоотводчик + тройник + спускной кран, также по осям upperPy и lowerPy)
  const endAttach2d = isLeft ? barEndX2d : barStartX2d;
  const endCx = toX(endGroupCenterX2d);
  const collarX = toX(endAttach2d - dir * 4);

  for (const [barIdx, barY2d] of [upperBarY2d, lowerBarY2d].entries()) {
    const bz = toZ(barY2d);
    const barPy = barIdx === 0 ? upperPy : lowerPy;
    const label = barIdx === 0 ? 'верх' : 'низ';
    nodes.push(
      {
        type: 'cylinder',
        name: `Бурт концевой группы (${label})`,
        material: 'nickel_machined',
        radiusTopMm: 18,
        radiusBottomMm: 18,
        heightMm: 8,
        radialSegments: 24,
        positionMm: [collarX, barPy, bz],
        rotationDeg: [0, 0, 90],
      },
      {
        type: 'box',
        name: `Тройник 3-ходовой (${label})`,
        material: 'nickel_brass',
        sizeMm: [24, 28, 30],
        positionMm: [endCx, barPy, bz],
      },
      {
        type: 'cylinder',
        name: `Автоматический воздухоотводчик (${label})`,
        material: 'nickel_machined',
        radiusTopMm: 14,
        radiusBottomMm: 14,
        heightMm: 44,
        radialSegments: 24,
        positionMm: [endCx, barPy, roundMm(bz - 60)],
        rotationDeg: [90, 0, 0],
      },
      {
        type: 'cylinder',
        name: `Колпачок воздухоотводчика (${label})`,
        material: 'rubber_black',
        radiusTopMm: 5.5,
        radiusBottomMm: 5.5,
        heightMm: 8,
        radialSegments: 16,
        positionMm: [endCx, barPy, roundMm(bz - 90)],
        rotationDeg: [90, 0, 0],
      },
      {
        type: 'cylinder',
        name: `Спускной кран (${label})`,
        material: 'nickel_machined',
        radiusTopMm: 12.5,
        radiusBottomMm: 12.5,
        heightMm: 36,
        radialSegments: 6,
        positionMm: [endCx, barPy, roundMm(bz + 33)],
        rotationDeg: [90, 0, 0],
      },
      {
        type: 'cylinder',
        name: `Штуцер спускного крана Ø15 (${label})`,
        material: 'nickel_brass',
        radiusTopMm: 7.5,
        radiusBottomMm: 6.5,
        heightMm: 22,
        radialSegments: 18,
        positionMm: [endCx, barPy, roundMm(bz + 62)],
        rotationDeg: [90, 0, 0],
      }
    );
  }

  return {
    version: 1,
    units: 'mm',
    coordinateSystem: 'din_center_x_back_y_center_z',
    componentCode: 'RUBIM_HEATING_MANIFOLD',
    dimensionsMm: dims,
    materials: {
      galvanized_steel: { color: '#cbd5e1', roughness: 0.34, metalness: 0.86 },
      chrome_steel: { color: '#e2e8f0', roughness: 0.2, metalness: 0.92 },
      brass: { color: '#d4a13e', roughness: 0.28, metalness: 0.88 },
      brass_dark: { color: '#a8771e', roughness: 0.36, metalness: 0.82 },
      nickel_brass: { color: '#cbd5e1', roughness: 0.3, metalness: 0.86 },
      nickel_machined: { color: '#e2e8f0', roughness: 0.22, metalness: 0.91 },
      glass_tube: { color: '#bae6fd', roughness: 0.14, metalness: 0.1 },
      accent_red: { color: '#dc2626', roughness: 0.38, metalness: 0.12 },
      accent_blue: { color: '#2563eb', roughness: 0.38, metalness: 0.12 },
      cap_white: { color: '#f8fafc', roughness: 0.32, metalness: 0.04 },
      dial_white: { color: '#ffffff', roughness: 0.25, metalness: 0.02 },
      rubber_black: { color: '#1e293b', roughness: 0.8, metalness: 0.02 },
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
          label: 'Полная ширина коллектора (A), мм',
          valueType: 'length_mm',
          defaultValue: dims.width,
          role: 'overall_dimension',
        },
        {
          name: 'H_Assembly',
          label: 'Высота узла (D), мм',
          valueType: 'length_mm',
          defaultValue: dims.height,
          role: 'overall_dimension',
        },
        {
          name: 'D_Assembly',
          label: 'Глубина от стены, мм',
          valueType: 'length_mm',
          defaultValue: dims.depth,
          role: 'overall_dimension',
        },
        {
          name: 'Outlets_Count',
          label: 'Количество отводов (контуров)',
          valueType: 'integer',
          defaultValue: s.outletsCount,
          role: 'part_dimension',
        },
        {
          name: 'Bar_Center_Spacing_C',
          label: 'Межосевое расстояние коллекторов (C), мм',
          valueType: 'length_mm',
          defaultValue: MANIFOLD_BAR_CENTER_SPACING_MM,
          role: 'part_dimension',
        },
        {
          name: 'Axis_Offset_Y',
          label: 'Разнос осей подача/обратка по глубине (ΔY), мм',
          valueType: 'length_mm',
          defaultValue: s.axisOffsetMm,
          role: 'part_dimension',
        },
        {
          name: 'InwardOffset_mm',
          label: 'Глубина захода резьбы, мм',
          valueType: 'length_mm',
          defaultValue: s.inwardOffsetMm,
          isInstance: true,
          role: 'connector_inward',
        },
      ],
    },
  };
}

export function applyManifoldConfigToComponent(
  comp: LibraryComponent,
  rawState: ManifoldParametricState
): LibraryComponent {
  const s = clampManifoldState(rawState);
  const dims = getManifoldDimensionsMm(s);
  const summary = resolveManifoldSummary(s);
  const connectors = generateManifoldConnectors(s);
  const geom3d = generateManifold3DJson(s);

  return {
    ...comp,
    svgContent: generateManifold2DSvg(s),
    ugoSvgContent: generateManifoldUgoSvg(s),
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

export function serializeManifoldStateQuery(
  rawState: ManifoldParametricState
): string {
  const s = clampManifoldState(rawState);
  const params = new URLSearchParams();
  params.set('mfOutlets', String(s.outletsCount));
  params.set('mfSide', s.connectionSide);
  params.set('mfValve', s.shutoffValveType);
  params.set('mfType', s.manifoldType);
  params.set('mfTherm', s.hasThermometers ? '1' : '0');
  params.set('mfOffset', String(s.axisOffsetMm));
  params.set('mfInward', String(s.inwardOffsetMm));
  return params.toString();
}

export function parseManifoldStateFromSearchParams(
  searchParams: URLSearchParams,
  spec?: ParametricManifoldSpec | null
): ManifoldParametricState {
  const def = getDefaultManifoldState(spec);
  const outletsRaw = parseInt(searchParams.get('mfOutlets') || '', 10);
  const sideRaw = searchParams.get('mfSide');
  const valveRaw = searchParams.get('mfValve');
  const typeRaw = searchParams.get('mfType');
  const thermRaw = searchParams.get('mfTherm');
  const offsetRaw = parseFloat(searchParams.get('mfOffset') || '');
  const inwardRaw = parseFloat(searchParams.get('mfInward') || '');

  return clampManifoldState({
    outletsCount: Number.isFinite(outletsRaw) ? outletsRaw : def.outletsCount,
    connectionSide:
      sideRaw === 'left' || sideRaw === 'right' ? sideRaw : def.connectionSide,
    shutoffValveType:
      valveRaw === 'straight' || valveRaw === 'angle'
        ? valveRaw
        : def.shutoffValveType,
    manifoldType:
      typeRaw === 'underfloor' || typeRaw === 'radiator'
        ? typeRaw
        : def.manifoldType,
    hasThermometers:
      thermRaw === '0' ? false : thermRaw === '1' ? true : def.hasThermometers,
    axisOffsetMm: Number.isFinite(offsetRaw) ? offsetRaw : def.axisOffsetMm,
    inwardOffsetMm: Number.isFinite(inwardRaw) ? inwardRaw : def.inwardOffsetMm,
  });
}
