import type { ComponentConnector, DimensionsMm } from './library-types';
import { buildSvgConnectorsLayer } from './connectors-utils';

export interface StoutValveDnSpec {
  dn: number;
  thread: string;
  threadDepthMm: number;
  H: number;
  H1: number;
  H2: number;
  L: number;
  kvs: string;
}

export const STOUT_SVM_0003_SPECS: Record<number, StoutValveDnSpec> = {
  15: { dn: 15, thread: '1/2"', threadDepthMm: 12, H: 72, H1: 28, H2: 35, L: 80, kvs: '2.5 м³/ч' },
  20: { dn: 20, thread: '3/4"', threadDepthMm: 13.5, H: 72, H1: 28, H2: 35, L: 80, kvs: '6.3 м³/ч' },
  25: { dn: 25, thread: '1"', threadDepthMm: 15, H: 72, H1: 28, H2: 35, L: 82, kvs: '10.0 м³/ч' },
  32: { dn: 32, thread: '1 1/4"', threadDepthMm: 16.5, H: 74, H1: 28, H2: 37, L: 85, kvs: '16.0 м³/ч' },
  40: { dn: 40, thread: '1 1/2"', threadDepthMm: 18, H: 80, H1: 28, H2: 42, L: 116, kvs: '25.0 м³/ч' },
  50: { dn: 50, thread: '2"', threadDepthMm: 20, H: 80, H1: 28, H2: 43, L: 125, kvs: '40.0 м³/ч' },
};

export const STOUT_DN_OPTIONS = [15, 20, 25, 32, 40, 50] as const;

export function getStoutValveSpec(dn: number): StoutValveDnSpec {
  return STOUT_SVM_0003_SPECS[dn] ?? STOUT_SVM_0003_SPECS[20];
}

export function getStoutValveLayout(dn: number) {
  const spec = getStoutValveSpec(dn);
  const portOuterRMm = +(12.5 + (spec.dn - 15) * 0.26).toFixed(2);
  const topSpanMm = +(0.47 * spec.L).toFixed(1);
  const bottomSpanMm = 32.5;
  const svgWidthMm = spec.L;
  const svgHeightMm = +(topSpanMm + bottomSpanMm).toFixed(1);
  const pipeAxisYMm = +(portOuterRMm * 1.05).toFixed(1);
  const totalDepthMm = +(pipeAxisYMm + spec.H).toFixed(1);

  return {
    spec,
    portOuterRMm,
    topSpanMm,
    bottomSpanMm,
    svgWidthMm,
    svgHeightMm,
    pipeAxisYMm,
    totalDepthMm,
    centerX: +(spec.L / 2).toFixed(2),
    centerY: topSpanMm,
  };
}

export function getStoutValveDimensionsMm(dn: number): DimensionsMm {
  const layout = getStoutValveLayout(dn);
  return {
    width: layout.svgWidthMm,
    height: layout.svgHeightMm,
    depth: layout.totalDepthMm,
  };
}

export function generateStoutValveConnectors(
  dn: number,
  inwardOffsetMm?: number
): ComponentConnector[] {
  const layout = getStoutValveLayout(dn);
  const { spec, svgWidthMm, svgHeightMm, pipeAxisYMm, centerX, centerY } = layout;
  const zAxis3d = +(centerY - svgHeightMm / 2).toFixed(2);
  const zTop3d = +(-svgHeightMm / 2).toFixed(2);
  const threadLabel = `G ${spec.thread}`;
  const effectiveInward =
    inwardOffsetMm !== undefined ? Math.max(0, +inwardOffsetMm.toFixed(1)) : spec.threadDepthMm;

  return [
    {
      id: 'PIPE_MIX',
      connectorKind: 'pipe',
      label: `MIX ${threadLabel}`,
      terminalGroup: 'В систему отопления',
      role: 'pipe_mix_out',
      clampType: 'thread_female',
      pipeDiameterDn: spec.dn,
      pipeThread: threadLabel,
      flowDirection: 'outlet',
      medium: 'mixed_water',
      inwardOffsetMm: effectiveInward,
      defaultWireColor: '#f97316',
      pos2d: {
        x: 0,
        y: centerY,
        side: 'left',
        direction: { dx: -1, dy: 0 },
      },
      pos3d: {
        x: +(-svgWidthMm / 2).toFixed(2),
        y: pipeAxisYMm,
        z: zAxis3d,
        side: 'left',
        direction: { dx: -1, dy: 0, dz: 0 },
      },
    },
    {
      id: 'PIPE_HOT',
      connectorKind: 'pipe',
      label: `HOT ${threadLabel}`,
      terminalGroup: 'Из котла (горячий)',
      role: 'pipe_hot_in',
      clampType: 'thread_female',
      pipeDiameterDn: spec.dn,
      pipeThread: threadLabel,
      flowDirection: 'inlet',
      medium: 'hot_water',
      inwardOffsetMm: effectiveInward,
      defaultWireColor: '#ef4444',
      pos2d: {
        x: svgWidthMm,
        y: centerY,
        side: 'right',
        direction: { dx: 1, dy: 0 },
      },
      pos3d: {
        x: +(svgWidthMm / 2).toFixed(2),
        y: pipeAxisYMm,
        z: zAxis3d,
        side: 'right',
        direction: { dx: 1, dy: 0, dz: 0 },
      },
    },
    {
      id: 'PIPE_COLD',
      connectorKind: 'pipe',
      label: `COLD ${threadLabel}`,
      terminalGroup: 'Из обратки (холодный)',
      role: 'pipe_cold_in',
      clampType: 'thread_female',
      pipeDiameterDn: spec.dn,
      pipeThread: threadLabel,
      flowDirection: 'inlet',
      medium: 'cold_water',
      inwardOffsetMm: effectiveInward,
      defaultWireColor: '#0284c7',
      pos2d: {
        x: centerX,
        y: 0,
        side: 'top',
        direction: { dx: 0, dy: -1 },
      },
      pos3d: {
        x: 0,
        y: pipeAxisYMm,
        z: zTop3d,
        side: 'top',
        direction: { dx: 0, dy: 0, dz: -1 },
      },
    },
  ];
}

export function generateStoutValve2DSvg(params: {
  dn: number;
  mixPosition: number;
  showFlowArrows?: boolean;
  inwardOffsetMm?: number;
}): string {
  const { dn, mixPosition, showFlowArrows = true, inwardOffsetMm } = params;
  const layout = getStoutValveLayout(dn);
  const { spec, portOuterRMm, svgWidthMm: W, svgHeightMm: H, centerX: cx, centerY: cy } = layout;

  const halfL = W / 2;
  const hexLen = Math.min(14.8, halfL * 0.4);
  const topLen = +(0.47 * W).toFixed(2);
  const topHexLen = Math.min(13.8, topLen * 0.39);
  const portH = +(portOuterRMm * 2).toFixed(2);
  const portHalf = portOuterRMm;
  const neckHalf = +(portOuterRMm * 0.85).toFixed(2);

  // Квадратный фланец и 4 диагональные проушины (46.5×46.5 мм, межосевое 53.3 мм)
  const fw = 23.25;
  const earOffset = 26.65;
  const earOuterR = 5.4;
  const earHoleR = 2.65;
  const earPoints: [number, number][] = [
    [cx - earOffset, cy - earOffset],
    [cx + earOffset, cy - earOffset],
    [cx + earOffset, cy + earOffset],
    [cx - earOffset, cy + earOffset],
  ];

  // Угол указателя рукоятки: 0 -> 0° (вправо к 0), 10 -> -90° (вверх к 10)
  const clampedMix = Math.max(0, Math.min(10, mixPosition));
  const pointerAngleDeg = +(-(clampedMix / 10) * 90).toFixed(2);

  // Шкала 0..10 на верхней-правой дуге (как на фото STOUT SVM-0003)
  const scaleMarks = [
    { val: '10', step: 10 },
    { val: '9', step: 9 },
    { val: '7', step: 7 },
    { val: '5', step: 5 },
    { val: '3', step: 3 },
    { val: '1', step: 1 },
    { val: '0', step: 0 },
  ];

  const ticksMarkup: string[] = [];
  for (let s = 0; s <= 10; s++) {
    const rad = (-(s / 10) * 90 * Math.PI) / 180;
    const r1 = 18.0;
    const r2 = s % 5 === 0 || s === 1 || s === 9 ? 19.6 : 19.0;
    const x1 = +(cx + Math.cos(rad) * r1).toFixed(2);
    const y1 = +(cy + Math.sin(rad) * r1).toFixed(2);
    const x2 = +(cx + Math.cos(rad) * r2).toFixed(2);
    const y2 = +(cy + Math.sin(rad) * r2).toFixed(2);
    ticksMarkup.push(
      `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#475569" stroke-width="${
        s % 5 === 0 ? '0.45' : '0.28'
      }" />`
    );
  }

  const labelsMarkup = scaleMarks.map((m) => {
    const deg = -(m.step / 10) * 90;
    const rad = (deg * Math.PI) / 180;
    const rTxt = 21.8;
    const tx = +(cx + Math.cos(rad) * rTxt).toFixed(2);
    const ty = +(cy + Math.sin(rad) * rTxt).toFixed(2);
    const rot = +(deg + 90).toFixed(1);
    return `<text x="${tx}" y="${ty}" font-family="Arial, sans-serif" font-size="3.6" font-weight="700" fill="#64748b" text-anchor="middle" dominant-baseline="central" transform="rotate(${rot}, ${tx}, ${ty})">${m.val}</text>`;
  });

  // Стрелки потоков на патрубках (по схеме из ТЗ)
  const flowOverlay = showFlowArrows
    ? `
  <g id="layer_flow_indicators" opacity="0.92">
    <!-- Горячий вход справа (из котла) -->
    <polygon points="${+(W - 8.5).toFixed(1)},${+(cy - 2.3).toFixed(1)} ${+(W - 3.0).toFixed(1)},${+(cy - 2.3).toFixed(1)} ${+(W - 3.0).toFixed(1)},${+(cy - 3.6).toFixed(1)} ${+(W - 0.8).toFixed(1)},${+(cy - 1.4).toFixed(1)} ${+(W - 3.0).toFixed(1)},${+(cy + 0.8).toFixed(1)} ${+(W - 3.0).toFixed(1)},${+(cy - 0.5).toFixed(1)} ${+(W - 8.5).toFixed(1)},${+(cy - 0.5).toFixed(1)}" fill="#ef4444" stroke="#ffffff" stroke-width="0.25" transform="rotate(180, ${+(W - 4.6).toFixed(1)}, ${+(cy - 1.4).toFixed(1)})" />
    <!-- Холодный вход сверху (обратка) -->
    <polygon points="${+(cx - 1.0).toFixed(1)},1.2 ${+(cx + 1.0).toFixed(1)},1.2 ${+(cx + 1.0).toFixed(1)},5.6 ${+(cx + 2.2).toFixed(1)},5.6 ${cx},8.4 ${+(cx - 2.2).toFixed(1)},5.6 ${+(cx - 1.0).toFixed(1)},5.6" fill="#0284c7" stroke="#ffffff" stroke-width="0.25" />
    <!-- Смешанный выход слева (в систему отопления) -->
    <polygon points="8.5,${+(cy - 3.6).toFixed(1)} 3.2,${+(cy - 3.6).toFixed(1)} 3.2,${+(cy - 4.8).toFixed(1)} 0.8,${+(cy - 2.7).toFixed(1)} 3.2,${+(cy - 0.6).toFixed(1)} 3.2,${+(cy - 1.8).toFixed(1)} 8.5,${+(cy - 1.8).toFixed(1)}" fill="#0284c7" stroke="#ffffff" stroke-width="0.25" />
    <polygon points="8.5,${+(cy + 0.6).toFixed(1)} 3.2,${+(cy + 0.6).toFixed(1)} 3.2,${+(cy - 0.6).toFixed(1)} 0.8,${+(cy + 1.5).toFixed(1)} 3.2,${+(cy + 3.6).toFixed(1)} 3.2,${+(cy + 2.4).toFixed(1)} 8.5,${+(cy + 2.4).toFixed(1)}" fill="#ef4444" stroke="#ffffff" stroke-width="0.25" />
  </g>`
    : '';

  const connectors = generateStoutValveConnectors(dn, inwardOffsetMm);
  const connectorsLayer = buildSvgConnectorsLayer(connectors);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" id="STOUT_SVM_0003_DN${spec.dn}">
  <defs>
    <linearGradient id="brass_h" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#e8c775" />
      <stop offset="22%" stop-color="#cfa040" />
      <stop offset="55%" stop-color="#b9892e" />
      <stop offset="85%" stop-color="#d8ab4c" />
      <stop offset="100%" stop-color="#8c641c" />
    </linearGradient>
    <linearGradient id="brass_v" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#9e7221" />
      <stop offset="25%" stop-color="#d7aa4b" />
      <stop offset="55%" stop-color="#e9c878" />
      <stop offset="82%" stop-color="#bd8c30" />
      <stop offset="100%" stop-color="#855e18" />
    </linearGradient>
    <linearGradient id="brass_face" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#dfba63" />
      <stop offset="50%" stop-color="#c49435" />
      <stop offset="100%" stop-color="#9f7322" />
    </linearGradient>
    <linearGradient id="scale_alu" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f8fafc" />
      <stop offset="55%" stop-color="#e2e8f0" />
      <stop offset="100%" stop-color="#cbd5e1" />
    </linearGradient>
    <radialGradient id="knob_dark" cx="42%" cy="38%" r="65%">
      <stop offset="0%" stop-color="#3f434a" />
      <stop offset="55%" stop-color="#22252a" />
      <stop offset="100%" stop-color="#111316" />
    </radialGradient>
    <radialGradient id="screw_chrome" cx="35%" cy="35%" r="70%">
      <stop offset="0%" stop-color="#ffffff" />
      <stop offset="55%" stop-color="#cbd5e1" />
      <stop offset="100%" stop-color="#64748b" />
    </radialGradient>
  </defs>

  <!-- 1. ТРИ ЛАТУННЫХ ПАТРУБКА С ШЕСТИГРАННИКАМИ (ЛЕВО MIX, ПРАВО HOT, ВЕРХ COLD) -->
  <g id="layer_brass_ports">
    <!-- Левая шейка и шестигранник (-X) -->
    <rect x="${hexLen}" y="${+(cy - neckHalf).toFixed(2)}" width="${+(halfL - hexLen).toFixed(2)}" height="${+(neckHalf * 2).toFixed(2)}" fill="url(#brass_h)" stroke="#7c5918" stroke-width="0.3" />
    <rect x="0.8" y="${+(cy - portHalf).toFixed(2)}" width="${+(hexLen - 0.8).toFixed(2)}" height="${portH}" rx="1.2" fill="url(#brass_h)" stroke="#7c5918" stroke-width="0.35" />
    <line x1="0.8" y1="${+(cy - portHalf * 0.52).toFixed(2)}" x2="${hexLen}" y2="${+(cy - portHalf * 0.52).toFixed(2)}" stroke="#8c631a" stroke-width="0.3" />
    <line x1="0.8" y1="${+(cy + portHalf * 0.52).toFixed(2)}" x2="${hexLen}" y2="${+(cy + portHalf * 0.52).toFixed(2)}" stroke="#8c631a" stroke-width="0.3" />
    <rect x="0" y="${+(cy - portHalf * 0.88).toFixed(2)}" width="1.1" height="${+(portHalf * 1.76).toFixed(2)}" rx="0.4" fill="#efd07e" stroke="#7c5918" stroke-width="0.25" />

    <!-- Правая шейка и шестигранник (+X) -->
    <rect x="${halfL}" y="${+(cy - neckHalf).toFixed(2)}" width="${+(halfL - hexLen).toFixed(2)}" height="${+(neckHalf * 2).toFixed(2)}" fill="url(#brass_h)" stroke="#7c5918" stroke-width="0.3" />
    <rect x="${+(W - hexLen).toFixed(2)}" y="${+(cy - portHalf).toFixed(2)}" width="${+(hexLen - 0.8).toFixed(2)}" height="${portH}" rx="1.2" fill="url(#brass_h)" stroke="#7c5918" stroke-width="0.35" />
    <line x1="${+(W - hexLen).toFixed(2)}" y1="${+(cy - portHalf * 0.52).toFixed(2)}" x2="${+(W - 0.8).toFixed(2)}" y2="${+(cy - portHalf * 0.52).toFixed(2)}" stroke="#8c631a" stroke-width="0.3" />
    <line x1="${+(W - hexLen).toFixed(2)}" y1="${+(cy + portHalf * 0.52).toFixed(2)}" x2="${+(W - 0.8).toFixed(2)}" y2="${+(cy + portHalf * 0.52).toFixed(2)}" stroke="#8c631a" stroke-width="0.3" />
    <rect x="${+(W - 1.1).toFixed(2)}" y="${+(cy - portHalf * 0.88).toFixed(2)}" width="1.1" height="${+(portHalf * 1.76).toFixed(2)}" rx="0.4" fill="#efd07e" stroke="#7c5918" stroke-width="0.25" />

    <!-- Верхняя шейка и шестигранник (-Y) -->
    <rect x="${+(cx - neckHalf).toFixed(2)}" y="${topHexLen}" width="${+(neckHalf * 2).toFixed(2)}" height="${+(cy - topHexLen).toFixed(2)}" fill="url(#brass_v)" stroke="#7c5918" stroke-width="0.3" />
    <rect x="${+(cx - portHalf).toFixed(2)}" y="0.8" width="${portH}" height="${+(topHexLen - 0.8).toFixed(2)}" rx="1.2" fill="url(#brass_v)" stroke="#7c5918" stroke-width="0.35" />
    <line x1="${+(cx - portHalf * 0.52).toFixed(2)}" y1="0.8" x2="${+(cx - portHalf * 0.52).toFixed(2)}" y2="${topHexLen}" stroke="#8c631a" stroke-width="0.3" />
    <line x1="${+(cx + portHalf * 0.52).toFixed(2)}" y1="0.8" x2="${+(cx + portHalf * 0.52).toFixed(2)}" y2="${topHexLen}" stroke="#8c631a" stroke-width="0.3" />
    <rect x="${+(cx - portHalf * 0.88).toFixed(2)}" y="0" width="${+(portHalf * 1.76).toFixed(2)}" height="1.1" rx="0.4" fill="#efd07e" stroke="#7c5918" stroke-width="0.25" />
  </g>

  <!-- 2. ЦЕНТРАЛЬНЫЙ КОРПУС И ФЛАНЕЦ С 4 ДИАГОНАЛЬНЫМИ ПРОУШИНАМИ M6 -->
  <g id="layer_brass_flange">
    ${earPoints
      .map(
        ([ex, ey]) => `
    <line x1="${cx}" y1="${cy}" x2="${ex}" y2="${ey}" stroke="url(#brass_face)" stroke-width="9.6" stroke-linecap="round" />`
      )
      .join('')}
    <rect x="${+(cx - fw).toFixed(2)}" y="${+(cy - fw).toFixed(2)}" width="${+(fw * 2).toFixed(2)}" height="${+(fw * 2).toFixed(2)}" rx="4.5" fill="url(#brass_face)" stroke="#7c5918" stroke-width="0.35" />
    ${earPoints
      .map(
        ([ex, ey]) => `
    <circle cx="${ex}" cy="${ey}" r="${earOuterR}" fill="url(#brass_face)" stroke="#7c5918" stroke-width="0.35" />
    <circle cx="${ex}" cy="${ey}" r="${+(earHoleR + 0.7).toFixed(2)}" fill="#efd07e" stroke="#8c631a" stroke-width="0.2" />
    <circle cx="${ex}" cy="${ey}" r="${earHoleR}" fill="#ffffff" stroke="#7c5918" stroke-width="0.35" />`
      )
      .join('')}
  </g>

  <!-- 3. АЛЮМИНИЕВАЯ ПЛАСТИНА ШКАЛЫ 0–10, MADE IN ITALY, STOUT -->
  <g id="layer_scale_plate">
    <!-- Левая прямоугольная полка MADE IN ITALY / Kv -->
    <rect x="${+(cx - 23.4).toFixed(2)}" y="${+(cy - 9.2).toFixed(2)}" width="12" height="18.4" rx="2.2" fill="url(#scale_alu)" stroke="#94a3b8" stroke-width="0.35" />
    <!-- Нижняя прямоугольная полка с логотипом STOUT -->
    <rect x="${+(cx - 10.6).toFixed(2)}" y="${+(cy + 14.2).toFixed(2)}" width="21.2" height="12.2" rx="2.0" fill="url(#scale_alu)" stroke="#94a3b8" stroke-width="0.35" />
    <!-- Основное кольцо пластины -->
    <circle cx="${cx}" cy="${cy}" r="21.2" fill="url(#scale_alu)" stroke="#94a3b8" stroke-width="0.35" />
    <!-- Верхне-правый сектор с цифрами 10..0 -->
    <path d="M ${+(cx - 2.6).toFixed(2)} ${+(cy - 24.4).toFixed(2)} A 24.5 24.5 0 0 1 ${+(cx + 24.4).toFixed(2)} ${+(cy + 4.4).toFixed(2)} L ${+(cx + 17.5).toFixed(2)} ${+(cy + 3.2).toFixed(2)} A 17.8 17.8 0 0 0 ${+(cx - 1.8).toFixed(2)} ${+(cy - 17.7).toFixed(2)} Z" fill="url(#scale_alu)" stroke="#94a3b8" stroke-width="0.35" />

    <!-- Риски и цифры шкалы 10 9 7 5 3 1 0 -->
    ${ticksMarkup.join('\n    ')}
    ${labelsMarkup.join('\n    ')}

    <!-- Вертикальная надпись MADE IN ITALY и Kv слева -->
    <g transform="translate(${+(cx - 20.6).toFixed(2)}, ${cy}) rotate(-90)">
      <text x="0" y="-0.3" font-family="Arial, sans-serif" font-size="2.35" font-weight="700" fill="#64748b" text-anchor="middle">MADE IN ITALY</text>
      <text x="0" y="2.4" font-family="Arial, sans-serif" font-size="2.35" font-weight="700" fill="#64748b" text-anchor="middle">Kv ${spec.kvs.replace(' м³/ч', '')}</text>
    </g>

    <!-- Логотип STOUT снизу -->
    <g transform="translate(${cx}, ${+(cy + 22.8).toFixed(2)})">
      <polygon points="-5.8,-2.1 -3.8,-3.3 -1.8,-2.1 -1.8,0.2 -3.8,1.4 -5.8,0.2" fill="none" stroke="#64748b" stroke-width="0.45" />
      <text x="-3.8" y="-0.2" font-family="Arial, sans-serif" font-size="2.5" font-weight="900" fill="#64748b" text-anchor="middle">S</text>
      <text x="3.1" y="0.2" font-family="Arial, sans-serif" font-size="3.1" font-weight="900" fill="#64748b" text-anchor="middle" letter-spacing="0.2">STOUT</text>
    </g>
  </g>

  <!-- 4. ПОВОРОТНАЯ ЧЕРНАЯ РУКОЯТКА С УКАЗАТЕЛЕМ И ЦЕНТРАЛЬНЫМ ВИНТОМ -->
  <g id="layer_rotary_knob" transform="rotate(${pointerAngleDeg}, ${cx}, ${cy})">
    <circle cx="${cx}" cy="${cy}" r="17.2" fill="url(#knob_dark)" stroke="#0f172a" stroke-width="0.45" />
    <circle cx="${cx}" cy="${cy}" r="15.8" fill="none" stroke="#334155" stroke-width="0.25" />
    <!-- Контурные линии литья ручки -->
    <path d="M ${+(cx - 6.8).toFixed(2)} ${+(cy - 14.6).toFixed(2)} L ${+(cx - 2.6).toFixed(2)} ${+(cy - 4.2).toFixed(2)} A 5.0 5.0 0 1 0 ${+(cx - 2.6).toFixed(2)} ${+(cy + 4.2).toFixed(2)} L ${+(cx - 6.8).toFixed(2)} ${+(cy + 14.6).toFixed(2)}" fill="none" stroke="#090a0c" stroke-width="0.45" />
    <!-- Углубление-указатель (стрелка к шкале 0..10) -->
    <polygon points="${+(cx + 7.2).toFixed(2)},${+(cy - 2.0).toFixed(2)} ${+(cx + 15.2).toFixed(2)},${+(cy - 1.2).toFixed(2)} ${+(cx + 15.2).toFixed(2)},${+(cy + 1.2).toFixed(2)} ${+(cx + 7.2).toFixed(2)},${+(cy + 2.0).toFixed(2)}" fill="#111316" stroke="#3f434a" stroke-width="0.35" />
    <line x1="${+(cx + 15.7).toFixed(2)}" y1="${+(cy - 1.1).toFixed(2)}" x2="${+(cx + 15.7).toFixed(2)}" y2="${+(cy + 1.1).toFixed(2)}" stroke="#94a3b8" stroke-width="0.45" />
  </g>

  <!-- Центральный винт с крестовым шлицем -->
  <g id="layer_center_screw">
    <circle cx="${cx}" cy="${cy}" r="4.8" fill="#0f172a" />
    <circle cx="${cx}" cy="${cy}" r="4.1" fill="url(#screw_chrome)" stroke="#475569" stroke-width="0.35" />
    <path d="M ${+(cx - 2.1).toFixed(2)} ${+(cy - 0.55).toFixed(2)} L ${+(cx - 0.55).toFixed(2)} ${+(cy - 0.55).toFixed(2)} L ${+(cx - 0.55).toFixed(2)} ${+(cy - 2.1).toFixed(2)} L ${+(cx + 0.55).toFixed(2)} ${+(cy - 2.1).toFixed(2)} L ${+(cx + 0.55).toFixed(2)} ${+(cy - 0.55).toFixed(2)} L ${+(cx + 2.1).toFixed(2)} ${+(cy - 0.55).toFixed(2)} L ${+(cx + 2.1).toFixed(2)} ${+(cy + 0.55).toFixed(2)} L ${+(cx + 0.55).toFixed(2)} ${+(cy + 0.55).toFixed(2)} L ${+(cx + 0.55).toFixed(2)} ${+(cy + 2.1).toFixed(2)} L ${+(cx - 0.55).toFixed(2)} ${+(cy + 2.1).toFixed(2)} L ${+(cx - 0.55).toFixed(2)} ${+(cy + 0.55).toFixed(2)} L ${+(cx - 2.1).toFixed(2)} ${+(cy + 0.55).toFixed(2)} Z" fill="#475569" transform="rotate(14, ${cx}, ${cy})" />
  </g>

  <!-- Маркировка типоразмера DN / резьбы -->
  <text x="${W - 2}" y="${H - 2}" font-family="Arial, sans-serif" font-size="3.0" font-weight="700" fill="#475569" text-anchor="end">DN${spec.dn} · G ${spec.thread}</text>

  ${flowOverlay}

${connectorsLayer}
</svg>
`;
}

export function generateStoutValveUgoSvg(params: {
  dn: number;
  mixPosition: number;
  portMode: 'L' | 'T';
}): string {
  const { dn, mixPosition, portMode } = params;
  const spec = getStoutValveSpec(dn);

  // Положение внутреннего затвора в УГО (L-port или T-port по ГОСТ / ISO)
  const internalLines =
    portMode === 'T'
      ? `<line x1="40" y1="22.5" x2="40" y2="33.5" />
         <line x1="40" y1="28" x2="45.5" y2="28" />`
      : `<polyline points="40,33.5 40,28 45.5,28" />`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="80mm" height="68mm" viewBox="0 0 80 68" id="STOUT_SVM_0003_UGO">
  <rect x="0.5" y="0.5" width="79" height="67" fill="#ffffff" stroke="none" />
  <g stroke="#0f172a" stroke-width="0.9" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <!-- Магистрали 3-х ходового клапана (Лево: Mix, Право: Hot, Низ: Cold) -->
    <line x1="6" y1="28" x2="18" y2="28" />
    <line x1="62" y1="28" x2="74" y2="28" />
    <line x1="40" y1="45" x2="40" y2="57" />

    <!-- Левый треугольник затвора -->
    <polygon points="18,19 35.2,28 18,37" fill="#ffffff" />
    <!-- Правый треугольник затвора -->
    <polygon points="62,19 44.8,28 62,37" fill="#ffffff" />
    <!-- Нижний треугольник третьего хода -->
    <polygon points="31,45 40,33.2 49,45" fill="#ffffff" />

    <!-- Центральный корпус поворотного затвора -->
    <circle cx="40" cy="28" r="5.5" fill="#ffffff" />
    ${internalLines}

    <!-- Шток и ручной/поворотный привод сверху -->
    <line x1="40" y1="22.5" x2="40" y2="12" />
    <line x1="33.5" y1="12" x2="46.5" y2="12" stroke-width="1.1" />
  </g>

  <!-- Подписи портов и параметров по ГОСТ -->
  <text x="7" y="24.5" font-family="Arial, sans-serif" font-size="3.4" font-weight="700" fill="#0f172a">MIX</text>
  <text x="73" y="24.5" font-family="Arial, sans-serif" font-size="3.4" font-weight="700" fill="#0f172a" text-anchor="end">HOT</text>
  <text x="43" y="55" font-family="Arial, sans-serif" font-size="3.4" font-weight="700" fill="#0f172a">COLD</text>

  <text x="40" y="7.5" font-family="Arial, sans-serif" font-size="4.0" font-weight="700" fill="#0f172a" text-anchor="middle">SVM-0003 (${portMode}-port)</text>
  <text x="40" y="63.5" font-family="Arial, sans-serif" font-size="3.4" font-weight="600" fill="#334155" text-anchor="middle">DN${spec.dn} · G ${spec.thread} · Kvs ${spec.kvs} · Поз. ${mixPosition}/10</text>
</svg>
`;
}
