import type {
  ComponentConnector,
  DimensionsMm,
  Geometry3DSpec,
  LibraryComponent,
  ParametricValveSpec,
  Primitive3DNode,
} from './library-types';
import { buildSvgConnectorsLayer } from './connectors-utils';

export interface StoutAngleValveDnSpec {
  dn: number;
  article: string;
  thread: string;
  /** Глубина внутренней резьбы нижнего порта l (мм) */
  l: number;
  /** Длина наружной резьбы сгона американки l1 (мм) */
  l1: number;
  /** Расстояние от левого торца штуцера до оси крана E (мм) */
  E: number;
  /** Расстояние от оси крана до правого края корпуса N (мм) */
  N: number;
  /** Полная ширина по паспорту L (мм) */
  L: number;
  /** Ширина ручки «бабочка» L2 (мм) */
  L2: number;
  /** Расстояние от оси левого патрубка вниз до торца нижней резьбы H (мм) */
  H: number;
  /** Высота от оси левого патрубка вверх до верха бабочки H1 (мм) */
  H1: number;
  /** Диаметр прохода в шаре d* (мм) */
  boreD: number;
  /** Размер под ключ SW (мм) */
  sw: number;
  kvs: string;
  pn: string;
  massKg: number;
}

export const STOUT_SVB_0008_SPECS: Record<number, StoutAngleValveDnSpec> = {
  15: {
    dn: 15,
    article: 'SVB-0008-000015',
    thread: '1/2"',
    l: 11.2,
    l1: 14.9,
    E: 33.7,
    N: 15.9,
    L: 60.4,
    L2: 63,
    H: 42,
    H1: 27.5,
    boreD: 15,
    sw: 25,
    kvs: '15.7 м³/ч',
    pn: '50 бар',
    massKg: 0.275,
  },
  20: {
    dn: 20,
    article: 'SVB-0008-000020',
    thread: '3/4"',
    l: 13.0,
    l1: 16.0,
    E: 36.1,
    N: 20.1,
    L: 66.7,
    L2: 63,
    H: 46,
    H1: 35,
    boreD: 20,
    sw: 31,
    kvs: '26.5 м³/ч',
    pn: '50 бар',
    massKg: 0.42,
  },
  25: {
    dn: 25,
    article: 'SVB-0008-000025',
    thread: '1"',
    l: 15.0,
    l1: 14.0,
    E: 45.7,
    N: 24.8,
    L: 79.9,
    L2: 73,
    H: 53,
    H1: 43.5,
    boreD: 25,
    sw: 38,
    kvs: '41.5 м³/ч',
    pn: '40 бар',
    massKg: 0.72,
  },
};

export const STOUT_SVB_0008_DN_OPTIONS = [15, 20, 25] as const;

export function getStoutAngleValveSpec(dn: number): StoutAngleValveDnSpec {
  return STOUT_SVB_0008_SPECS[dn] ?? STOUT_SVB_0008_SPECS[20];
}

export function getStoutAngleValveLayout(dn: number) {
  const spec = getStoutAngleValveSpec(dn);
  const svgWidthMm = spec.L;
  const svgHeightMm = +(spec.H + spec.H1).toFixed(1);
  // Глубина 3D-габарита учитывает полный разворот крыльев ручки-бабочки (L2) при закрытии на 90°
  const depthMm = +(spec.L2 + 2).toFixed(1);
  const pipeAxisYMm = +(depthMm / 2).toFixed(1);
  const centerX = spec.E;
  const centerY = spec.H1;
  const bodyOuterR = +(spec.N * 0.96).toFixed(2);
  const portHexCircumR = +(spec.sw / (2 * Math.cos(Math.PI / 6))).toFixed(2);
  const unionNutR = +(Math.max(portHexCircumR * 1.04, spec.boreD * 0.78)).toFixed(2);
  const malePipeR = +(spec.boreD * 0.5 + 3.2).toFixed(2);

  return {
    spec,
    svgWidthMm,
    svgHeightMm,
    depthMm,
    pipeAxisYMm,
    centerX,
    centerY,
    bodyOuterR,
    portHexCircumR,
    unionNutR,
    malePipeR,
  };
}

export function getStoutAngleValveDimensionsMm(dn: number): DimensionsMm {
  const layout = getStoutAngleValveLayout(dn);
  return {
    width: layout.svgWidthMm,
    height: layout.svgHeightMm,
    depth: layout.depthMm,
  };
}

export function generateStoutAngleValveConnectors(
  dn: number,
  inwardOffsetOverrideMm?: number
): ComponentConnector[] {
  const layout = getStoutAngleValveLayout(dn);
  const { spec, svgWidthMm, svgHeightMm, pipeAxisYMm, centerX, centerY } = layout;
  const threadLabel = `G ${spec.thread}`;
  const inwardUnion =
    inwardOffsetOverrideMm !== undefined
      ? Math.max(0, +inwardOffsetOverrideMm.toFixed(1))
      : spec.l1;
  const inwardBody =
    inwardOffsetOverrideMm !== undefined
      ? Math.max(0, +inwardOffsetOverrideMm.toFixed(1))
      : spec.l;

  return [
    {
      id: 'PIPE_UNION',
      connectorKind: 'pipe',
      label: `Американка ${threadLabel}`,
      terminalGroup: 'Выход к прибору (наруж. R «американка»)',
      role: 'pipe_supply',
      clampType: 'thread_male',
      pipeDiameterDn: spec.dn,
      pipeThread: threadLabel,
      flowDirection: 'outlet',
      medium: 'hot_water',
      inwardOffsetMm: inwardUnion,
      defaultWireColor: '#ef4444',
      pos2d: {
        x: 0,
        y: centerY,
        side: 'left',
        direction: { dx: -1, dy: 0 },
      },
      pos3d: {
        x: +(-svgWidthMm / 2).toFixed(2),
        y: pipeAxisYMm,
        z: +(centerY - svgHeightMm / 2).toFixed(2),
        side: 'left',
        direction: { dx: -1, dy: 0, dz: 0 },
      },
    },
    {
      id: 'PIPE_BODY',
      connectorKind: 'pipe',
      label: `Корпус ${threadLabel}`,
      terminalGroup: 'Подвод магистрали (внутр. Rp)',
      role: 'pipe_supply',
      clampType: 'thread_female',
      pipeDiameterDn: spec.dn,
      pipeThread: threadLabel,
      flowDirection: 'inlet',
      medium: 'hot_water',
      inwardOffsetMm: inwardBody,
      defaultWireColor: '#ef4444',
      pos2d: {
        x: centerX,
        y: svgHeightMm,
        side: 'bottom',
        direction: { dx: 0, dy: 1 },
      },
      pos3d: {
        x: +(centerX - svgWidthMm / 2).toFixed(2),
        y: pipeAxisYMm,
        z: +(svgHeightMm / 2).toFixed(2),
        side: 'bottom',
        direction: { dx: 0, dy: 0, dz: 1 },
      },
    },
  ];
}

export function generateStoutAngleValve2DSvg(params: {
  dn: number;
  handleAngleDeg?: number;
  showFlowArrows?: boolean;
  inwardOffsetMm?: number;
}): string {
  const { dn, handleAngleDeg = 0, showFlowArrows = true, inwardOffsetMm } = params;
  const layout = getStoutAngleValveLayout(dn);
  const { spec, svgWidthMm: W, svgHeightMm: H, centerX: cx, centerY: cy } = layout;

  const angle = Math.max(0, Math.min(90, handleAngleDeg));
  const cosProj = Math.max(0.18, Math.cos((angle * Math.PI) / 180));
  const isClosed = angle >= 45;

  const nippleLen = +(spec.l1 + 2.5).toFixed(2);
  const nutX = +(nippleLen - 1.5).toFixed(2);
  const nutW = +(Math.min(11.5, (cx - nutX) * 0.56)).toFixed(2);
  const nutR = +(Math.max(12.2, spec.sw * 0.48)).toFixed(2);
  const bodyR = +(spec.N * 0.96).toFixed(2);
  const pipeHalfR = +(spec.boreD * 0.5 + 3.2).toFixed(2);
  const bodyNeckTop = +(cy + bodyR * 0.52).toFixed(2);
  const hexH = +(Math.min(14, spec.l + 1.5)).toFixed(2);
  const hexHalfW = +(spec.sw * 0.5).toFixed(2);
  const hexBottomY = H;

  const rawWingHalf = Math.min(spec.L2 * 0.5, W - cx - 0.5);
  const wingHalf = +(rawWingHalf * cosProj).toFixed(2);
  const stemTopY = +(cy - bodyR * 0.88).toFixed(2);
  const handleBaseY = +(stemTopY - 4.2).toFixed(2);
  const handleTopY = 1.6;
  const wingInnerHalf = +(Math.max(5.5, 9.2 * cosProj)).toFixed(2);

  const threadGrooves: string[] = [];
  const step = 1.75;
  for (let gx = 1.4; gx <= spec.l1 - 1.2; gx += step) {
    threadGrooves.push(
      `<line x1="${gx.toFixed(2)}" y1="${+(cy - pipeHalfR + 0.4).toFixed(2)}" x2="${gx.toFixed(2)}" y2="${+(cy + pipeHalfR - 0.4).toFixed(2)}" stroke="#64748b" stroke-width="0.35" />`
    );
  }

  const flowOverlay = showFlowArrows
    ? `
  <g id="SVB0008_flow_indicators" opacity="0.92">
    <polygon points="${+(cx - 1.2).toFixed(2)},${+(H - 1.5).toFixed(2)} ${+(cx + 1.2).toFixed(2)},${+(H - 1.5).toFixed(2)} ${+(cx + 1.2).toFixed(2)},${+(H - 6.8).toFixed(2)} ${+(cx + 2.5).toFixed(2)},${+(H - 6.8).toFixed(2)} ${cx},${+(H - 10.2).toFixed(2)} ${+(cx - 2.5).toFixed(2)},${+(H - 6.8).toFixed(2)} ${+(cx - 1.2).toFixed(2)},${+(H - 6.8).toFixed(2)}" fill="${isClosed ? '#94a3b8' : '#ef4444'}" stroke="#ffffff" stroke-width="0.25" />
    <polygon points="9.2,${+(cy - 1.2).toFixed(2)} 3.8,${+(cy - 1.2).toFixed(2)} 3.8,${+(cy - 2.5).toFixed(2)} 0.8,${cy} 3.8,${+(cy + 2.5).toFixed(2)} 3.8,${+(cy + 1.2).toFixed(2)} 9.2,${+(cy + 1.2).toFixed(2)}" fill="${isClosed ? '#94a3b8' : '#ef4444'}" stroke="#ffffff" stroke-width="0.25" />
  </g>`
    : '';

  const connectors = generateStoutAngleValveConnectors(dn, inwardOffsetMm);
  const connectorsLayer = buildSvgConnectorsLayer(connectors);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" id="STOUT_SVB_0008_DN${spec.dn}">
  <defs>
    <linearGradient id="SVB0008_nickel_h" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#f1f5f9" />
      <stop offset="28%" stop-color="#cbd5e1" />
      <stop offset="62%" stop-color="#94a3b8" />
      <stop offset="88%" stop-color="#dbe2ea" />
      <stop offset="100%" stop-color="#64748b" />
    </linearGradient>
    <linearGradient id="SVB0008_nickel_v" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#7c8798" />
      <stop offset="28%" stop-color="#dbe2ea" />
      <stop offset="56%" stop-color="#f8fafc" />
      <stop offset="82%" stop-color="#94a3b8" />
      <stop offset="100%" stop-color="#64748b" />
    </linearGradient>
    <radialGradient id="SVB0008_chamber" cx="42%" cy="38%" r="68%">
      <stop offset="0%" stop-color="#f8fafc" />
      <stop offset="48%" stop-color="#cbd5e1" />
      <stop offset="100%" stop-color="#64748b" />
    </radialGradient>
    <linearGradient id="SVB0008_butterfly" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#33373e" />
      <stop offset="55%" stop-color="#1b1d22" />
      <stop offset="100%" stop-color="#0d0e11" />
    </linearGradient>
  </defs>

  <g id="SVB0008_union_port">
    <rect x="0.3" y="${+(cy - pipeHalfR).toFixed(2)}" width="${nippleLen}" height="${+(pipeHalfR * 2).toFixed(2)}" rx="0.7" fill="url(#SVB0008_nickel_h)" stroke="#475569" stroke-width="0.35" />
    <rect x="0" y="${+(cy - pipeHalfR * 0.88).toFixed(2)}" width="1.1" height="${+(pipeHalfR * 1.76).toFixed(2)}" rx="0.4" fill="#e2e8f0" stroke="#475569" stroke-width="0.25" />
    ${threadGrooves.join('\n    ')}

    <rect x="${+(nutX + nutW - 1.5).toFixed(2)}" y="${+(cy - pipeHalfR * 1.12).toFixed(2)}" width="${+(cx - (nutX + nutW - 1.5)).toFixed(2)}" height="${+(pipeHalfR * 2.24).toFixed(2)}" fill="url(#SVB0008_nickel_h)" stroke="#475569" stroke-width="0.32" />

    <rect x="${nutX}" y="${+(cy - nutR).toFixed(2)}" width="${nutW}" height="${+(nutR * 2).toFixed(2)}" rx="1.1" fill="url(#SVB0008_nickel_h)" stroke="#334155" stroke-width="0.4" />
    <line x1="${nutX}" y1="${+(cy - nutR * 0.5).toFixed(2)}" x2="${+(nutX + nutW).toFixed(2)}" y2="${+(cy - nutR * 0.5).toFixed(2)}" stroke="#64748b" stroke-width="0.3" />
    <line x1="${nutX}" y1="${+(cy + nutR * 0.5).toFixed(2)}" x2="${+(nutX + nutW).toFixed(2)}" y2="${+(cy + nutR * 0.5).toFixed(2)}" stroke="#64748b" stroke-width="0.3" />
  </g>

  <g id="SVB0008_bottom_port">
    <rect x="${+(cx - pipeHalfR * 1.08).toFixed(2)}" y="${bodyNeckTop}" width="${+(pipeHalfR * 2.16).toFixed(2)}" height="${+(hexBottomY - hexH - bodyNeckTop + 1).toFixed(2)}" fill="url(#SVB0008_nickel_v)" stroke="#475569" stroke-width="0.32" />
    <rect x="${+(cx - hexHalfW).toFixed(2)}" y="${+(hexBottomY - hexH).toFixed(2)}" width="${+(hexHalfW * 2).toFixed(2)}" height="${+(hexH - 0.5).toFixed(2)}" rx="1.0" fill="url(#SVB0008_nickel_v)" stroke="#334155" stroke-width="0.4" />
    <line x1="${+(cx - hexHalfW * 0.5).toFixed(2)}" y1="${+(hexBottomY - hexH).toFixed(2)}" x2="${+(cx - hexHalfW * 0.5).toFixed(2)}" y2="${+(hexBottomY - 0.5).toFixed(2)}" stroke="#64748b" stroke-width="0.3" />
    <line x1="${+(cx + hexHalfW * 0.5).toFixed(2)}" y1="${+(hexBottomY - hexH).toFixed(2)}" x2="${+(cx + hexHalfW * 0.5).toFixed(2)}" y2="${+(hexBottomY - 0.5).toFixed(2)}" stroke="#64748b" stroke-width="0.3" />
    <rect x="${+(cx - hexHalfW * 0.88).toFixed(2)}" y="${+(hexBottomY - 1.1).toFixed(2)}" width="${+(hexHalfW * 1.76).toFixed(2)}" height="1.1" rx="0.35" fill="#e2e8f0" stroke="#475569" stroke-width="0.25" />
  </g>

  <g id="SVB0008_body_chamber">
    <path d="M ${+(cx - bodyR * 0.85).toFixed(2)} ${+(cy - bodyR * 0.72).toFixed(2)} A ${bodyR} ${bodyR} 0 1 1 ${+(cx - bodyR * 0.75).toFixed(2)} ${+(cy + bodyR * 0.78).toFixed(2)} Z" fill="url(#SVB0008_chamber)" stroke="#334155" stroke-width="0.38" />
    <g transform="translate(${+(cx + 2.2).toFixed(2)}, ${cy})">
      <polygon points="-2.5,-6.2 0,-7.6 2.5,-6.2 2.5,-3.4 0,-2.0 -2.5,-3.4" fill="none" stroke="#475569" stroke-width="0.4" />
      <text x="0" y="-4.1" font-family="Arial, sans-serif" font-size="2.5" font-weight="900" fill="#475569" text-anchor="middle">S</text>
      <text x="0" y="1.0" font-family="Arial, sans-serif" font-size="3.6" font-weight="800" fill="#334155" text-anchor="middle">${spec.thread.replace('"', '')}"</text>
      <text x="0" y="5.0" font-family="Arial, sans-serif" font-size="2.6" font-weight="700" fill="#475569" text-anchor="middle">PN${spec.pn.replace(/\D/g, '')}</text>
      <text x="0" y="8.0" font-family="Arial, sans-serif" font-size="1.9" font-weight="700" fill="#64748b" text-anchor="middle">MADE IN ITALY</text>
    </g>
  </g>

  <g id="SVB0008_stem_and_handle">
    <rect x="${+(cx - 6.2).toFixed(2)}" y="${handleBaseY}" width="12.4" height="${+(stemTopY - handleBaseY + 2).toFixed(2)}" rx="0.8" fill="url(#SVB0008_nickel_v)" stroke="#475569" stroke-width="0.35" />

    <path d="M ${+(cx - wingInnerHalf).toFixed(2)} ${handleBaseY} L ${+(cx - wingHalf).toFixed(2)} ${+(handleTopY + 3.2).toFixed(2)} Q ${+(cx - wingHalf).toFixed(2)} ${handleTopY} ${+(cx - wingHalf + 3.5 * cosProj).toFixed(2)} ${handleTopY} L ${+(cx - 5.2 * cosProj).toFixed(2)} ${+(handleTopY + 2.4).toFixed(2)} L ${+(cx + 5.2 * cosProj).toFixed(2)} ${+(handleTopY + 2.4).toFixed(2)} L ${+(cx + wingHalf - 3.5 * cosProj).toFixed(2)} ${handleTopY} Q ${+(cx + wingHalf).toFixed(2)} ${handleTopY} ${+(cx + wingHalf).toFixed(2)} ${+(handleTopY + 3.2).toFixed(2)} L ${+(cx + wingInnerHalf).toFixed(2)} ${handleBaseY} Z" fill="url(#SVB0008_butterfly)" stroke="#090a0c" stroke-width="0.45" />

    <rect x="${+(cx - 3.0).toFixed(2)}" y="${+(handleTopY + 0.3).toFixed(2)}" width="6.0" height="2.4" rx="0.5" fill="#e2e8f0" stroke="#334155" stroke-width="0.3" />
    <rect x="${+(cx - 1.9).toFixed(2)}" y="${+(handleTopY - 1.2).toFixed(2)}" width="3.8" height="1.5" rx="0.3" fill="#cbd5e1" stroke="#334155" stroke-width="0.28" />
  </g>

  <text x="${+(W - 1.2).toFixed(2)}" y="${+(H - 1.6).toFixed(2)}" font-family="Arial, sans-serif" font-size="2.7" font-weight="700" fill="#475569" text-anchor="end">DN${spec.dn} · G ${spec.thread}</text>

  ${flowOverlay}

${connectorsLayer}
</svg>
`;
}

export function generateStoutAngleValveUgoSvg(params: {
  dn: number;
  handleAngleDeg?: number;
}): string {
  const { dn, handleAngleDeg = 0 } = params;
  const spec = getStoutAngleValveSpec(dn);
  const angle = Math.max(0, Math.min(90, handleAngleDeg));
  const isClosed = angle >= 45;

  const ballPassage = isClosed
    ? `<line x1="34" y1="24" x2="42" y2="32" stroke="#0f172a" stroke-width="1.35" />`
    : `<polyline points="32.5,28 38,28 38,33.5" stroke="#0f172a" stroke-width="1.25" />`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="80mm" height="68mm" viewBox="0 0 80 68" id="STOUT_SVB_0008_UGO">
  <rect x="0.5" y="0.5" width="79" height="67" fill="#ffffff" stroke="none" />
  <g stroke="#0f172a" stroke-width="0.9" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <line x1="8" y1="28" x2="18" y2="28" />
    <line x1="38" y1="44" x2="38" y2="54" />
    <line x1="14.5" y1="23.5" x2="14.5" y2="32.5" stroke-width="1.15" />
    <polygon points="18,20 33.2,28 18,36" fill="#ffffff" />
    <polygon points="30,44 38,32.8 46,44" fill="#ffffff" />
    <circle cx="38" cy="28" r="5.5" fill="#ffffff" />
    ${ballPassage}
    <line x1="38" y1="22.5" x2="38" y2="14" />
    <polygon points="29,12 38,14.5 47,12 45.5,16 30.5,16" fill="#0f172a" />
  </g>

  <text x="8" y="21.5" font-family="Arial, sans-serif" font-size="3.2" font-weight="700" fill="#0f172a">R ${spec.thread}</text>
  <text x="41.5" y="52.5" font-family="Arial, sans-serif" font-size="3.2" font-weight="700" fill="#0f172a">Rp ${spec.thread}</text>

  <text x="40" y="7.5" font-family="Arial, sans-serif" font-size="4.0" font-weight="700" fill="#0f172a" text-anchor="middle">SVB-0008 (Угловой)</text>
  <text x="40" y="62.5" font-family="Arial, sans-serif" font-size="3.2" font-weight="600" fill="#334155" text-anchor="middle">DN${spec.dn} · ${spec.pn} · Kvs ${spec.kvs} · ${isClosed ? 'Закрыт' : 'Открыт'} (${Math.round(angle)}°)</text>
</svg>
`;
}

export function generateStoutAngleValve3DJson(params: {
  dn: number;
  handleAngleDeg?: number;
  inwardOffsetMm?: number;
}): Geometry3DSpec {
  const { dn, handleAngleDeg = 0, inwardOffsetMm } = params;
  const layout = getStoutAngleValveLayout(dn);
  const {
    spec,
    svgWidthMm: W,
    svgHeightMm: H,
    depthMm: D,
    pipeAxisYMm: py,
    centerX,
    centerY,
    bodyOuterR,
    portHexCircumR,
    unionNutR,
    malePipeR,
  } = layout;

  const angle = Math.max(0, Math.min(90, handleAngleDeg));
  const halfW = W / 2;
  const halfH = H / 2;
  const cx = +(centerX - halfW).toFixed(2);
  const cz = +(centerY - halfH).toFixed(2);

  const nippleLen = +(spec.l1 + 2.5).toFixed(2);
  const nippleCenterX = +(-halfW + nippleLen / 2).toFixed(2);
  const nutW = +(Math.min(11.5, Math.max(6.5, (centerX - nippleLen) * 0.55))).toFixed(2);
  const nutCenterX = +(-halfW + nippleLen - 1.2 + nutW / 2).toFixed(2);
  const leftNeckStart = -halfW + nippleLen - 1.2 + nutW;
  const leftNeckLen = +(Math.max(4, cx - leftNeckStart)).toFixed(2);
  const leftNeckCenterX = +((leftNeckStart + cx) / 2).toFixed(2);

  const hexH = +(Math.min(14, spec.l + 1.5)).toFixed(2);
  const hexCenterZ = +(halfH - hexH / 2).toFixed(2);
  const neckBottomStart = cz + bodyOuterR * 0.45;
  const neckBottomEnd = halfH - hexH;
  const neckBottomH = +(Math.max(4, neckBottomEnd - neckBottomStart + 2)).toFixed(2);
  const neckBottomCenterZ = +((neckBottomStart + neckBottomEnd) / 2).toFixed(2);

  const stemTopZ = cz - bodyOuterR * 0.85;
  const collarH = 4.6;
  const collarCenterZ = +(stemTopZ - collarH / 2).toFixed(2);
  const wingZ = +((collarCenterZ - collarH / 2 + -halfH + 3.0) / 2).toFixed(2);
  const wingH = +(Math.max(5.5, collarCenterZ - collarH / 2 - (-halfH + 2.2))).toFixed(2);
  const wingFullW = +(Math.min(spec.L2, (W - centerX) * 1.92)).toFixed(2);

  const rotRad = (angle * Math.PI) / 180;
  const wingOffset = +(wingFullW * 0.27).toFixed(2);
  const leftWingPos: [number, number, number] = [
    +(cx - Math.cos(rotRad) * wingOffset).toFixed(2),
    +(py - Math.sin(rotRad) * wingOffset).toFixed(2),
    wingZ,
  ];
  const rightWingPos: [number, number, number] = [
    +(cx + Math.cos(rotRad) * wingOffset).toFixed(2),
    +(py + Math.sin(rotRad) * wingOffset).toFixed(2),
    wingZ,
  ];
  const wingLen = +(wingFullW * 0.46).toFixed(2);

  const effInward =
    inwardOffsetMm !== undefined ? Math.max(0, +inwardOffsetMm.toFixed(1)) : spec.l1;

  const nodes: Primitive3DNode[] = [
    {
      type: 'cylinder',
      name: 'body_ball_chamber',
      material: 'nickelBrass',
      radiusTopMm: bodyOuterR,
      radiusBottomMm: bodyOuterR,
      heightMm: +(bodyOuterR * 1.72).toFixed(2),
      radialSegments: 32,
      positionMm: [cx, py, cz],
      rotationDeg: [0, 0, 90],
      paramBinding: {
        detectedKind: 'cylinder',
        confidence: 0.96,
        lockedPlanes: ['centerZ'],
      },
    },
    {
      type: 'cylinder',
      name: 'union_male_nipple',
      material: 'nickelThread',
      radiusTopMm: malePipeR,
      radiusBottomMm: malePipeR,
      heightMm: nippleLen,
      radialSegments: 24,
      positionMm: [nippleCenterX, py, cz],
      rotationDeg: [0, 0, 90],
      paramBinding: {
        detectedKind: 'cylinder',
        confidence: 0.96,
        lockedPlanes: ['left'],
        linkedConnectorId: 'PIPE_UNION',
      },
    },
    {
      type: 'cylinder',
      name: 'union_swivel_nut',
      material: 'nickelMachined',
      radiusTopMm: unionNutR,
      radiusBottomMm: unionNutR,
      heightMm: nutW,
      radialSegments: 6,
      positionMm: [nutCenterX, py, cz],
      rotationDeg: [0, 0, 90],
      paramBinding: {
        detectedKind: 'hex_prism',
        confidence: 0.95,
      },
    },
    {
      type: 'cylinder',
      name: 'union_transition_neck',
      material: 'nickelBrass',
      radiusTopMm: +(malePipeR * 1.12).toFixed(2),
      radiusBottomMm: +(malePipeR * 1.12).toFixed(2),
      heightMm: leftNeckLen,
      radialSegments: 24,
      positionMm: [leftNeckCenterX, py, cz],
      rotationDeg: [0, 0, 90],
    },
    {
      type: 'cylinder',
      name: 'bottom_transition_neck',
      material: 'nickelBrass',
      radiusTopMm: +(malePipeR * 1.08).toFixed(2),
      radiusBottomMm: +(malePipeR * 1.08).toFixed(2),
      heightMm: neckBottomH,
      radialSegments: 24,
      positionMm: [cx, py, neckBottomCenterZ],
      rotationDeg: [90, 0, 0],
    },
    {
      type: 'cylinder',
      name: 'bottom_female_hex',
      material: 'nickelMachined',
      radiusTopMm: portHexCircumR,
      radiusBottomMm: portHexCircumR,
      heightMm: hexH,
      radialSegments: 6,
      positionMm: [cx, py, hexCenterZ],
      rotationDeg: [90, 0, 0],
      paramBinding: {
        detectedKind: 'hex_prism',
        confidence: 0.96,
        lockedPlanes: ['bottom'],
        linkedConnectorId: 'PIPE_BODY',
      },
    },
    {
      type: 'cylinder',
      name: 'stem_collar',
      material: 'nickelMachined',
      radiusTopMm: 6.0,
      radiusBottomMm: 6.4,
      heightMm: collarH,
      radialSegments: 24,
      positionMm: [cx, py, collarCenterZ],
      rotationDeg: [90, 0, 0],
    },
    {
      type: 'cylinder',
      name: 'butterfly_hub',
      material: 'blackHandle',
      radiusTopMm: 6.8,
      radiusBottomMm: 6.2,
      heightMm: wingH,
      radialSegments: 20,
      positionMm: [cx, py, wingZ],
      rotationDeg: [90, 0, 0],
    },
    {
      type: 'box',
      name: 'butterfly_wing_left',
      material: 'blackHandle',
      sizeMm: [wingLen, 7.6, wingH],
      positionMm: leftWingPos,
      rotationDeg: [0, 0, angle],
      paramBinding: {
        detectedKind: 'box',
        confidence: 0.92,
        lockedPlanes: ['top'],
      },
    },
    {
      type: 'box',
      name: 'butterfly_wing_right',
      material: 'blackHandle',
      sizeMm: [wingLen, 7.6, wingH],
      positionMm: rightWingPos,
      rotationDeg: [0, 0, angle],
      paramBinding: {
        detectedKind: 'box',
        confidence: 0.92,
        lockedPlanes: ['top'],
      },
    },
    {
      type: 'cylinder',
      name: 'handle_top_nut',
      material: 'chromeNut',
      radiusTopMm: 3.1,
      radiusBottomMm: 3.1,
      heightMm: 2.2,
      radialSegments: 6,
      positionMm: [cx, py, +(-halfH + 1.1).toFixed(2)],
      rotationDeg: [90, 0, 0],
    },
    {
      type: 'faceLabel',
      name: 'valve_spec_plate',
      sizeMm: [+(bodyOuterR * 1.35).toFixed(1), +(bodyOuterR * 1.35).toFixed(1)],
      positionMm: [cx, +(py + bodyOuterR + 0.35).toFixed(2), cz],
      bgColor: '#e2e8f0',
      accentColor: '#334155',
      title: `STOUT`,
      subtitle: `${spec.thread} · DN${spec.dn}`,
      badge: spec.pn,
      footerText: 'MADE IN ITALY',
    },
  ];

  return {
    version: 1,
    units: 'mm',
    coordinateSystem: 'din_center_x_back_y_center_z',
    componentCode: 'STOUT_SVB_0008',
    dimensionsMm: { width: W, height: H, depth: D },
    materials: {
      nickelBrass: { color: '#cbd5e1', roughness: 0.32, metalness: 0.86 },
      nickelMachined: { color: '#e2e8f0', roughness: 0.2, metalness: 0.92 },
      nickelThread: { color: '#b6c2cf', roughness: 0.38, metalness: 0.84 },
      blackHandle: { color: '#1b1d22', roughness: 0.38, metalness: 0.14 },
      chromeNut: { color: '#f1f5f9', roughness: 0.18, metalness: 0.94 },
    },
    nodes,
    parametricSchema: {
      version: 1,
      referencePlanes: {
        leftX: +(-halfW).toFixed(2),
        centerX: 0,
        rightX: +halfW.toFixed(2),
        backY: 0,
        frontY: D,
        topZ: +(-halfH).toFixed(2),
        centerZ: 0,
        bottomZ: +halfH.toFixed(2),
      },
      parameters: [
        {
          name: 'RuBIM_DN',
          label: 'Условный проход DN',
          valueType: 'integer',
          defaultValue: spec.dn,
          role: 'connector_dn',
        },
        {
          name: 'RuBIM_DN_Length',
          label: 'Диаметр прохода DN (мм)',
          valueType: 'length_mm',
          defaultValue: spec.dn,
          role: 'connector_dn',
        },
        {
          name: 'RuBIM_Thread',
          label: 'Резьба Rp / R',
          valueType: 'text',
          defaultValue: `G ${spec.thread}`,
          role: 'material',
        },
        {
          name: 'RuBIM_Kvs',
          label: 'Пропускная способность Kvs',
          valueType: 'text',
          defaultValue: spec.kvs,
          role: 'material',
        },
        {
          name: 'RuBIM_PN',
          label: 'Номинальное давление PN',
          valueType: 'text',
          defaultValue: spec.pn,
          role: 'material',
        },
        {
          name: 'RuBIM_HandleAngle_deg',
          label: 'Угол поворота бабочки (°)',
          valueType: 'angle_deg',
          defaultValue: angle,
          isInstance: true,
          role: 'part_dimension',
        },
        {
          name: 'RuBIM_InwardOffset_mm',
          label: 'Заход резьбы внутрь (мм)',
          valueType: 'length_mm',
          defaultValue: effInward,
          isInstance: true,
          role: 'connector_inward',
        },
      ],
    },
  };
}

export interface AngleValveParametricState {
  dn: number;
  handleAngleDeg: number;
  inwardOffsetMm?: number;
}

export function parseAngleValveStateFromSearchParams(
  searchParams: URLSearchParams,
  spec: ParametricValveSpec
): AngleValveParametricState {
  const dnRaw = parseInt(searchParams.get('dn') || '', 10);
  const validDn = spec.dnOptions.includes(dnRaw) ? dnRaw : spec.defaultDn ?? 20;
  const angleRaw = parseFloat(searchParams.get('handleAngle') || '');
  const handleAngleDeg = Number.isFinite(angleRaw)
    ? Math.max(0, Math.min(90, angleRaw))
    : spec.defaultHandleAngleDeg ?? 0;
  const inwardRaw = parseFloat(searchParams.get('inward') || '');
  const inwardOffsetMm =
    Number.isFinite(inwardRaw) && inwardRaw >= 0 ? Math.min(40, inwardRaw) : undefined;

  return {
    dn: validDn,
    handleAngleDeg,
    inwardOffsetMm,
  };
}

export function serializeAngleValveStateQuery(state: AngleValveParametricState): string {
  const params = new URLSearchParams();
  params.set('dn', String(state.dn));
  params.set('handleAngle', String(Math.round(state.handleAngleDeg)));
  if (state.inwardOffsetMm !== undefined) {
    params.set('inward', String(+state.inwardOffsetMm.toFixed(1)));
  }
  return params.toString();
}

export function applyStoutAngleValveConfigToComponent(
  comp: LibraryComponent,
  state: AngleValveParametricState
): LibraryComponent {
  const spec = getStoutAngleValveSpec(state.dn);
  const dims = getStoutAngleValveDimensionsMm(spec.dn);
  const nextConns = generateStoutAngleValveConnectors(spec.dn, state.inwardOffsetMm);
  const next3d = generateStoutAngleValve3DJson({
    dn: spec.dn,
    handleAngleDeg: state.handleAngleDeg,
    inwardOffsetMm: state.inwardOffsetMm,
  });

  return {
    ...comp,
    svgContent: generateStoutAngleValve2DSvg({
      dn: spec.dn,
      handleAngleDeg: state.handleAngleDeg,
      showFlowArrows: true,
      inwardOffsetMm: state.inwardOffsetMm,
    }),
    ugoSvgContent: generateStoutAngleValveUgoSvg({
      dn: spec.dn,
      handleAngleDeg: state.handleAngleDeg,
    }),
    geometry3dJson: next3d,
    geometry3dContent: JSON.stringify(next3d, null, 2),
    connectors: nextConns,
    meta: {
      ...comp.meta,
      article: spec.article,
      dimensionsMm: dims,
      poles: `Угловой 90° · Полнопроходной d*=${spec.boreD} мм`,
      ratedCurrent: `Kvs ${spec.kvs} (${spec.pn})`,
      weightKg: spec.massKg,
      parametricSpec: comp.meta.parametricSpec
        ? {
            ...comp.meta.parametricSpec,
            defaultDn: spec.dn,
            defaultHandleAngleDeg: state.handleAngleDeg,
            defaultInwardOffsetMm: state.inwardOffsetMm ?? spec.l1,
          }
        : undefined,
    },
  };
}
