import { SCHEME_LINE_META } from './scheme-presets';
import type { SchemeEdge, SchemeNode, SchemeRecord } from './scheme-types';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderSymbolSvg(node: SchemeNode): string {
  const x = node.x;
  const y = node.y;
  const w = node.width || 116;

  switch (node.symbol) {
    case 'input_source':
      return `
        <g transform="translate(${x},${y})">
          <rect x="-56" y="-20" width="112" height="40" rx="4" fill="#eff6ff" stroke="#1d4ed8" stroke-width="1.8" />
          <line x1="0" y1="20" x2="0" y2="28" stroke="#1d4ed8" stroke-width="2.2" />
          <circle cx="0" cy="-8" r="4" fill="#1d4ed8" />
          <text x="0" y="6" font-size="10.5" font-weight="bold" fill="#1e3a8a" text-anchor="middle">${escapeXml(node.designation)}</text>
        </g>`;

    case 'breaker_3p':
    case 'breaker_1p': {
      const col = node.symbol === 'breaker_3p' ? '#dc2626' : '#0f766e';
      const fill = node.symbol === 'breaker_3p' ? '#fef2f2' : '#f0fdfa';
      return `
        <g transform="translate(${x},${y})">
          <rect x="-26" y="-26" width="52" height="52" rx="4" fill="${fill}" stroke="${col}" stroke-width="1.5" />
          <line x1="0" y1="-26" x2="0" y2="-11" stroke="${col}" stroke-width="2" />
          <line x1="0" y1="11" x2="0" y2="26" stroke="${col}" stroke-width="2" />
          <line x1="-3.5" y1="-14" x2="3.5" y2="-8" stroke="${col}" stroke-width="1.8" />
          <line x1="3.5" y1="-14" x2="-3.5" y2="-8" stroke="${col}" stroke-width="1.8" />
          <line x1="0" y1="11" x2="-10" y2="-9" stroke="${col}" stroke-width="2.2" stroke-linecap="round" />
          ${
            node.symbol === 'breaker_3p'
              ? '<line x1="-13" y1="-3" x2="-7" y2="-1" stroke="#dc2626" stroke-width="1.2" /><line x1="-13" y1="1" x2="-7" y2="3" stroke="#dc2626" stroke-width="1.2" />'
              : ''
          }
          <text x="32" y="-4" font-size="11" font-weight="bold" fill="${col}">${escapeXml(node.designation)}</text>
          <text x="32" y="9" font-size="9.5" fill="#334155">${escapeXml(node.rating || '')}</text>
        </g>`;
    }

    case 'rcd':
      return `
        <g transform="translate(${x},${y})">
          <rect x="-28" y="-26" width="56" height="52" rx="4" fill="#f0fdf4" stroke="#16a34a" stroke-width="1.6" />
          <line x1="0" y1="-26" x2="0" y2="-11" stroke="#16a34a" stroke-width="2" />
          <line x1="0" y1="11" x2="0" y2="26" stroke="#16a34a" stroke-width="2" />
          <line x1="0" y1="11" x2="-10" y2="-9" stroke="#16a34a" stroke-width="2.2" />
          <ellipse cx="0" cy="4" rx="11" ry="4.5" fill="none" stroke="#15803d" stroke-width="1.4" />
          <text x="34" y="-4" font-size="11" font-weight="bold" fill="#15803d">${escapeXml(node.designation)}</text>
          <text x="34" y="9" font-size="9.5" fill="#334155">${escapeXml(node.rating || '')}</text>
        </g>`;

    case 'relay_voltage':
    case 'avr_controller': {
      const col = node.symbol === 'avr_controller' ? '#7c3aed' : '#ea580c';
      const fill = node.symbol === 'avr_controller' ? '#f5f3ff' : '#fff7ed';
      return `
        <g transform="translate(${x},${y})">
          <rect x="-46" y="-24" width="92" height="48" rx="5" fill="${fill}" stroke="${col}" stroke-width="1.8" />
          <text x="0" y="-4" font-size="11" font-weight="bold" fill="${col}" text-anchor="middle">${escapeXml(node.designation)}</text>
          <text x="0" y="10" font-size="8.8" fill="#334155" text-anchor="middle">${escapeXml(node.rating || node.title.slice(0, 18))}</text>
        </g>`;
    }

    case 'contactor':
      return `
        <g transform="translate(${x},${y})">
          <rect x="-28" y="-24" width="56" height="48" rx="4" fill="#fffbeb" stroke="#b45309" stroke-width="1.6" />
          <line x1="0" y1="-24" x2="0" y2="-10" stroke="#b45309" stroke-width="2" />
          <line x1="0" y1="10" x2="0" y2="24" stroke="#b45309" stroke-width="2" />
          <line x1="0" y1="10" x2="-9" y2="-9" stroke="#b45309" stroke-width="2.1" />
          <rect x="-18" y="-7" width="9" height="14" fill="none" stroke="#b45309" stroke-width="1.3" />
          <text x="34" y="-4" font-size="11" font-weight="bold" fill="#92400e">${escapeXml(node.designation)}</text>
          <text x="34" y="9" font-size="9.5" fill="#334155">${escapeXml(node.rating || '')}</text>
        </g>`;

    case 'busbar_block': {
      const halfW = w / 2;
      return `
        <g transform="translate(${x},${y})">
          <rect x="${-halfW}" y="-22" width="${w}" height="44" rx="4" fill="#fffbeb" stroke="#d97706" stroke-width="1.5" stroke-dasharray="5 3" />
          <line x1="${-halfW + 12}" y1="-12" x2="${halfW - 12}" y2="-12" stroke="#2563eb" stroke-width="3" />
          <line x1="${-halfW + 12}" y1="-4" x2="${halfW - 12}" y2="-4" stroke="#b45309" stroke-width="3" />
          <line x1="${-halfW + 12}" y1="4" x2="${halfW - 12}" y2="4" stroke="#1e293b" stroke-width="3" />
          <line x1="${-halfW + 12}" y1="12" x2="${halfW - 12}" y2="12" stroke="#dc2626" stroke-width="3" />
          <text x="${-halfW + 12}" y="-26" font-size="10.5" font-weight="bold" fill="#92400e">${escapeXml(node.designation)} · ${escapeXml(node.title)}</text>
        </g>`;
    }

    case 'neutral_bus':
      return `
        <g transform="translate(${x},${y})">
          <rect x="-56" y="-18" width="112" height="36" rx="4" fill="#eff6ff" stroke="#2563eb" stroke-width="1.6" />
          <line x1="-42" y1="-2" x2="42" y2="-2" stroke="#2563eb" stroke-width="3.2" />
          <line x1="-42" y1="6" x2="42" y2="6" stroke="#16a34a" stroke-width="2.4" stroke-dasharray="6 3" />
          <text x="0" y="-22" font-size="10" font-weight="bold" fill="#1d4ed8" text-anchor="middle">${escapeXml(node.designation)} (N/PE)</text>
        </g>`;

    case 'load_power':
    case 'load_light': {
      const col = node.symbol === 'load_light' ? '#ca8a04' : '#334155';
      return `
        <g transform="translate(${x},${y})">
          <rect x="-58" y="-22" width="116" height="44" rx="6" fill="#ffffff" stroke="${col}" stroke-width="1.6" />
          <text x="0" y="-4" font-size="10.5" font-weight="bold" fill="${col}" text-anchor="middle">${escapeXml(node.designation)}</text>
          <text x="0" y="9" font-size="9" fill="#475569" text-anchor="middle">${escapeXml(node.title.slice(0, 19))}</text>
        </g>`;
    }

    default: {
      const blockW = node.width ? Math.min(node.width, 320) : 148;
      const half = blockW / 2;
      const colorMap: Record<string, { bg: string; stroke: string }> = {
        rack_cabinet: { bg: '#f1f5f9', stroke: '#1e293b' },
        switch_poe: { bg: '#e0f2fe', stroke: '#0284c7' },
        nvr_server: { bg: '#e0e7ff', stroke: '#4338ca' },
        access_controller: { bg: '#fef3c7', stroke: '#d97706' },
        fire_panel: { bg: '#fee2e2', stroke: '#dc2626' },
        ip_camera: { bg: '#f0f9ff', stroke: '#0284c7' },
        wifi_ap: { bg: '#f0fdfa', stroke: '#0d9488' },
        card_reader: { bg: '#fffbeb', stroke: '#d97706' },
        fire_sensor: { bg: '#fef2f2', stroke: '#dc2626' },
        workstation: { bg: '#f8fafc', stroke: '#475569' },
      };
      const style = colorMap[node.symbol] || { bg: '#f8fafc', stroke: '#334155' };
      return `
        <g transform="translate(${x},${y})">
          <rect x="${-half}" y="-26" width="${blockW}" height="52" rx="6" fill="${style.bg}" stroke="${style.stroke}" stroke-width="1.8" />
          <rect x="${-half}" y="-26" width="6" height="52" rx="2" fill="${style.stroke}" />
          <text x="0" y="-6" font-size="11" font-weight="bold" fill="${style.stroke}" text-anchor="middle">${escapeXml(node.designation)} — ${escapeXml(node.title.slice(0, 24))}</text>
          <text x="0" y="11" font-size="9" fill="#334155" text-anchor="middle">${escapeXml(node.rating || '')}</text>
        </g>`;
    }
  }
}

function renderEdgeSvg(edge: SchemeEdge, nodeMap: Map<string, SchemeNode>): string {
  const from = nodeMap.get(edge.fromNodeId);
  const to = nodeMap.get(edge.toNodeId);
  if (!from || !to) return '';

  const meta = SCHEME_LINE_META[edge.lineKind] || SCHEME_LINE_META.power_1p;
  const x1 = from.x;
  const y1 = from.y + 22;
  const x2 = to.x;
  const y2 = to.y - 24;
  const midY = Math.round((y1 + y2) / 2);

  const pathD =
    Math.abs(x1 - x2) < 4
      ? `M ${x1},${y1} L ${x2},${y2}`
      : `M ${x1},${y1} L ${x1},${midY} L ${x2},${midY} L ${x2},${y2}`;

  const labelX = Math.round((x1 + x2) / 2) + 8;
  const labelY = midY - 4;
  const infoText = [edge.label, edge.loadKw, edge.currentA].filter(Boolean).join(' · ');

  let ticksSvg = '';
  if (meta.phaseTicks > 0) {
    const tx = Math.abs(x1 - x2) < 4 ? x1 : x2;
    const ty = (midY + y2) / 2;
    for (let i = 0; i < meta.phaseTicks; i++) {
      const offset = (i - (meta.phaseTicks - 1) / 2) * 4;
      ticksSvg += `<line x1="${tx - 5}" y1="${ty + offset + 3}" x2="${tx + 5}" y2="${ty + offset - 3}" stroke="${meta.color}" stroke-width="1.3" />`;
    }
  }

  return `
    <g>
      <path d="${pathD}" fill="none" stroke="${meta.color}" stroke-width="${meta.strokeWidth}" ${
        meta.dashArray ? `stroke-dasharray="${meta.dashArray}"` : ''
      } stroke-linecap="round" stroke-linejoin="round" />
      ${ticksSvg}
      ${
        infoText
          ? `<text x="${labelX}" y="${labelY}" font-size="8.5" font-weight="600" fill="${meta.color}">${escapeXml(infoText)}</text>`
          : ''
      }
    </g>`;
}

export function buildSchemeSvgMarkup(
  scheme: SchemeRecord,
  options: { showStamp?: boolean; showLegend?: boolean } = {}
): string {
  const showStamp = options.showStamp ?? true;
  const showLegend = options.showLegend ?? true;
  const W = 1120;
  const H = 820;

  const nodeMap = new Map(scheme.nodes.map((n) => [n.id, n]));
  const edgesSvg = scheme.edges.map((e) => renderEdgeSvg(e, nodeMap)).join('\n');
  const nodesSvg = scheme.nodes.map((n) => renderSymbolSvg(n)).join('\n');

  const usedKinds = Array.from(new Set(scheme.edges.map((e) => e.lineKind)));
  const legendSvg = showLegend
    ? `
      <g transform="translate(26, 22)">
        <rect x="0" y="0" width="236" height="${22 + usedKinds.length * 16}" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1" />
        <text x="10" y="14" font-size="9.5" font-weight="bold" fill="#0f172a">УСЛОВНЫЕ ЦВЕТА ЛИНИЙ (ГОСТ)</text>
        ${usedKinds
          .map((kind, idx) => {
            const m = SCHEME_LINE_META[kind];
            const ly = 28 + idx * 16;
            return `
              <line x1="10" y1="${ly}" x2="34" y2="${ly}" stroke="${m.color}" stroke-width="${m.strokeWidth}" ${
                m.dashArray ? `stroke-dasharray="${m.dashArray}"` : ''
              } />
              <text x="42" y="${ly + 3}" font-size="8.5" fill="#334155">${escapeXml(m.label)}</text>
            `;
          })
          .join('')}
      </g>`
    : '';

  const stampSvg = showStamp
    ? `
      <g transform="translate(${W - 430}, ${H - 86})">
        <rect x="0" y="0" width="410" height="66" fill="#ffffff" stroke="#0f172a" stroke-width="1.4" />
        <line x1="0" y1="22" x2="410" y2="22" stroke="#0f172a" stroke-width="0.9" />
        <line x1="0" y1="44" x2="410" y2="44" stroke="#0f172a" stroke-width="0.9" />
        <line x1="120" y1="0" x2="120" y2="66" stroke="#0f172a" stroke-width="0.9" />
        <line x1="335" y1="22" x2="335" y2="66" stroke="#0f172a" stroke-width="0.9" />
        <text x="8" y="15" font-size="10" font-weight="bold" fill="#0f172a">${escapeXml(scheme.code)}</text>
        <text x="128" y="15" font-size="10" font-weight="bold" fill="#1e293b">${escapeXml(scheme.title.slice(0, 40))}</text>
        <text x="8" y="37" font-size="8.5" fill="#475569">Разраб.: ${escapeXml(scheme.designer)}</text>
        <text x="128" y="37" font-size="8.5" fill="#334155">${escapeXml(scheme.standard)}</text>
        <text x="372" y="37" font-size="9" font-weight="bold" fill="#0f172a" text-anchor="middle">${escapeXml(scheme.sheetNumber)}</text>
        <text x="8" y="58" font-size="8.5" fill="#475569">Система:</text>
        <text x="128" y="58" font-size="9" font-weight="600" fill="#1d4ed8">${escapeXml(scheme.voltageSystem)}</text>
        <text x="372" y="58" font-size="8.5" fill="#475569" text-anchor="middle">ЕСКД</text>
      </g>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Arial, sans-serif">
  <rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff" />
  <rect x="14" y="14" width="${W - 28}" height="${H - 28}" fill="none" stroke="#0f172a" stroke-width="1.6" />
  ${edgesSvg}
  ${nodesSvg}
  ${legendSvg}
  ${stampSvg}
</svg>`;
}
