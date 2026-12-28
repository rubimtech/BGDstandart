import type {
  ComponentConnector,
  ComponentDomain,
  ConnectorClampType,
  ConnectorRole,
  ConnectorSide,
  ConnectorSide2D,
  DimensionsMm,
  LibraryComponent,
  PipeFlowDirection,
  PipeMedium,
} from './library-types';

export const CONNECTOR_ROLE_META: Record<
  ConnectorRole,
  {
    label: string;
    shortLabel: string;
    colorHex: string;
    defaultWireHex: string;
    kind: 'electrical' | 'pipe';
  }
> = {
  power_in: {
    label: 'Ввод питания (IN / Линия)',
    shortLabel: 'Ввод',
    colorHex: '#dc2626',
    defaultWireHex: '#854d0e',
    kind: 'electrical',
  },
  power_out: {
    label: 'Вывод нагрузки (OUT)',
    shortLabel: 'Вывод',
    colorHex: '#16a34a',
    defaultWireHex: '#713f12',
    kind: 'electrical',
  },
  neutral: {
    label: 'Нейтраль (N)',
    shortLabel: 'N',
    colorHex: '#2563eb',
    defaultWireHex: '#2563eb',
    kind: 'electrical',
  },
  pe: {
    label: 'Защитное заземление (PE)',
    shortLabel: 'PE',
    colorHex: '#65a30d',
    defaultWireHex: '#84cc16',
    kind: 'electrical',
  },
  control: {
    label: 'Управление / Реле / Катушка',
    shortLabel: 'Упр.',
    colorHex: '#7c3aed',
    defaultWireHex: '#dc2626',
    kind: 'electrical',
  },
  universal: {
    label: 'Универсальная клемма / Шина',
    shortLabel: 'Клемма',
    colorHex: '#0891b2',
    defaultWireHex: '#334155',
    kind: 'electrical',
  },
  pipe_hot_in: {
    label: 'Трубный порт: Горячий вход (от котла)',
    shortLabel: 'Гор. вход',
    colorHex: '#ef4444',
    defaultWireHex: '#ef4444',
    kind: 'pipe',
  },
  pipe_cold_in: {
    label: 'Трубный порт: Холодный вход (обратка)',
    shortLabel: 'Хол. вход',
    colorHex: '#0284c7',
    defaultWireHex: '#0284c7',
    kind: 'pipe',
  },
  pipe_mix_out: {
    label: 'Трубный порт: Смешанный выход (в контур)',
    shortLabel: 'Смеш. вых.',
    colorHex: '#d97706',
    defaultWireHex: '#f97316',
    kind: 'pipe',
  },
  pipe_supply: {
    label: 'Трубный порт: Подающая магистраль',
    shortLabel: 'Подача',
    colorHex: '#dc2626',
    defaultWireHex: '#dc2626',
    kind: 'pipe',
  },
  pipe_return: {
    label: 'Трубный порт: Обратная магистраль',
    shortLabel: 'Обратка',
    colorHex: '#2563eb',
    defaultWireHex: '#2563eb',
    kind: 'pipe',
  },
  pipe_drain: {
    label: 'Трубный порт: Дренаж / Байпас',
    shortLabel: 'Дренаж',
    colorHex: '#0d9488',
    defaultWireHex: '#0d9488',
    kind: 'pipe',
  },
};

export const ELECTRICAL_ROLES: ConnectorRole[] = [
  'power_in',
  'power_out',
  'neutral',
  'pe',
  'control',
  'universal',
];

export const PIPE_ROLES: ConnectorRole[] = [
  'pipe_hot_in',
  'pipe_cold_in',
  'pipe_mix_out',
  'pipe_supply',
  'pipe_return',
  'pipe_drain',
];

export const WIRE_COLOR_PRESETS = [
  { name: 'L1 (Коричн.)', hex: '#854d0e' },
  { name: 'L2 (Чёрный)', hex: '#1e293b' },
  { name: 'L3 (Серый)', hex: '#64748b' },
  { name: 'N (Синий)', hex: '#2563eb' },
  { name: 'PE (Жёлто-зел.)', hex: '#84cc16' },
  { name: 'Упр. (Красный)', hex: '#dc2626' },
];

export const PIPE_COLOR_PRESETS = [
  { name: 'Горячая подача (Красный)', hex: '#ef4444' },
  { name: 'Обратка / ХВС (Синий)', hex: '#0284c7' },
  { name: 'Смешанный поток (Оранж.)', hex: '#f97316' },
  { name: 'Гликоль (Изумруд.)', hex: '#0d9488' },
  { name: 'Сталь / Универс. (Серый)', hex: '#475569' },
];

export const PIPE_CLAMP_LABELS: Record<
  Extract<ConnectorClampType, 'thread_female' | 'thread_male' | 'flange' | 'press_fit' | 'compression'>,
  string
> = {
  thread_female: 'Внутр. резьба (Rp/G)',
  thread_male: 'Наруж. резьба (R/G)',
  flange: 'Фланец (PN16)',
  press_fit: 'Пресс-фитинг',
  compression: 'Обжимной / Евроконус',
};

export const PIPE_FLOW_LABELS: Record<PipeFlowDirection, string> = {
  inlet: 'Вход (Inlet)',
  outlet: 'Выход (Outlet)',
  bidirectional: 'Двунаправленный',
};

export const PIPE_MEDIUM_LABELS: Record<PipeMedium, string> = {
  hot_water: 'Горячий теплоноситель',
  cold_water: 'Холодный / Обратка',
  mixed_water: 'Смешанный поток',
  glycol: 'Водно-гликолевая смесь',
  universal: 'Вода / Пар / Газ',
};

export function isPipeConnector(
  c: Pick<ComponentConnector, 'connectorKind' | 'role'>
): boolean {
  return c.connectorKind === 'pipe' || c.role.startsWith('pipe_');
}

export function inferComponentDomain(
  comp: Pick<LibraryComponent, 'categoryPath' | 'meta' | 'connectors'>
): ComponentDomain {
  const explicit = comp.meta?.domain;
  if (
    explicit === 'electrical' ||
    explicit === 'hydraulic' ||
    explicit === 'furniture' ||
    explicit === 'architecture' ||
    explicit === 'generic'
  ) {
    return explicit;
  }
  if (comp.connectors?.some((c) => isPipeConnector(c))) {
    return 'hydraulic';
  }
  const catJoined = (comp.categoryPath || []).join(' ').toLowerCase();
  if (/мебел|стол|стул|кресл|шкаф|диван|интерьер|кроват|полк|тумб|furniture/.test(catJoined)) {
    return 'furniture';
  }
  if (/архитектур|двер|окн|стен|перегород|лестниц|фасад|конструкц|arch/.test(catJoined)) {
    return 'architecture';
  }
  if (/гидравл|труб|арматур|клапан|овк|отоплен|сантех|насос|тепло|вентиляц/.test(catJoined)) {
    return 'hydraulic';
  }
  return 'electrical';
}

export function directionFor2DSide(side: ConnectorSide2D): { dx: number; dy: number } {
  switch (side) {
    case 'top':
      return { dx: 0, dy: -1 };
    case 'bottom':
      return { dx: 0, dy: 1 };
    case 'left':
      return { dx: -1, dy: 0 };
    case 'right':
      return { dx: 1, dy: 0 };
  }
}

export function directionFor3DSide(side: ConnectorSide): { dx: number; dy: number; dz: number } {
  switch (side) {
    case 'top':
      return { dx: 0, dy: 0, dz: -1 };
    case 'bottom':
      return { dx: 0, dy: 0, dz: 1 };
    case 'left':
      return { dx: -1, dy: 0, dz: 0 };
    case 'right':
      return { dx: 1, dy: 0, dz: 0 };
    case 'front':
      return { dx: 0, dy: 1, dz: 0 };
    case 'back':
      return { dx: 0, dy: -1, dz: 0 };
  }
}

function escapeXmlAttr(val: string | number | undefined): string {
  if (val === undefined || val === null) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function roundCoord(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/**
 * Вычисляет расчётную 2D-точку окончания трубы/провода с учётом смещения внутрь корпуса (мм)
 */
export function getConnectorInwardPoint2D(c: ComponentConnector): { x: number; y: number } {
  const offset = Math.max(0, c.inwardOffsetMm ?? 0);
  if (offset === 0) return { x: roundCoord(c.pos2d.x), y: roundCoord(c.pos2d.y) };
  const dx = c.pos2d.direction.dx || 0;
  const dy = c.pos2d.direction.dy || 0;
  const len = Math.hypot(dx, dy) || 1;
  return {
    x: roundCoord(c.pos2d.x - (dx / len) * offset),
    y: roundCoord(c.pos2d.y - (dy / len) * offset),
  };
}

/**
 * Вычисляет расчётную 3D-точку окончания трубы/провода внутри коннектора (мм)
 */
export function getConnectorInwardPoint3D(c: ComponentConnector): { x: number; y: number; z: number } {
  const offset = Math.max(0, c.inwardOffsetMm ?? 0);
  if (offset === 0) {
    return { x: roundCoord(c.pos3d.x), y: roundCoord(c.pos3d.y), z: roundCoord(c.pos3d.z) };
  }
  const dx = c.pos3d.direction.dx || 0;
  const dy = c.pos3d.direction.dy || 0;
  const dz = c.pos3d.direction.dz || 0;
  const len = Math.hypot(dx, dy, dz) || 1;
  return {
    x: roundCoord(c.pos3d.x - (dx / len) * offset),
    y: roundCoord(c.pos3d.y - (dy / len) * offset),
    z: roundCoord(c.pos3d.z - (dz / len) * offset),
  };
}

/**
 * Формирует канонический SVG-слой <g id="layer_connectors"> с data-* атрибутами,
 * чтобы внешние программы трассировки и компоновки могли считывать точки подключения прямо из SVG.
 */
export function buildSvgConnectorsLayer(connectors: ComponentConnector[]): string {
  if (connectors.length === 0) {
    return '  <g id="layer_connectors" data-units="mm" data-connectors-count="0"></g>';
  }

  const lines = connectors.map((c) => {
    const safeId = escapeXmlAttr(`conn_${c.id}`);
    const isPipe = isPipeConnector(c);
    return [
      `    <circle id="${safeId}" class="${isPipe ? 'pipe-connector' : 'wire-connector'}"`,
      `cx="${roundCoord(c.pos2d.x)}" cy="${roundCoord(c.pos2d.y)}" r="0.5"`,
      `fill="none" stroke="none"`,
      `data-connector-id="${escapeXmlAttr(c.id)}"`,
      isPipe ? `data-connector-kind="pipe"` : `data-connector-kind="electrical"`,
      `data-label="${escapeXmlAttr(c.label)}"`,
      c.terminalGroup ? `data-terminal-group="${escapeXmlAttr(c.terminalGroup)}"` : '',
      `data-role="${escapeXmlAttr(c.role)}"`,
      `data-clamp="${escapeXmlAttr(c.clampType ?? (isPipe ? 'thread_female' : 'screw'))}"`,
      c.wireSectionMinMm2 !== undefined ? `data-wire-min="${c.wireSectionMinMm2}"` : '',
      c.wireSectionMaxMm2 !== undefined ? `data-wire-max="${c.wireSectionMaxMm2}"` : '',
      c.torqueNm !== undefined ? `data-torque="${c.torqueNm}"` : '',
      c.pipeDiameterDn !== undefined ? `data-pipe-dn="${c.pipeDiameterDn}"` : '',
      c.pipeThread ? `data-pipe-thread="${escapeXmlAttr(c.pipeThread)}"` : '',
      c.flowDirection ? `data-flow-dir="${escapeXmlAttr(c.flowDirection)}"` : '',
      c.medium ? `data-medium="${escapeXmlAttr(c.medium)}"` : '',
      c.inwardOffsetMm !== undefined ? `data-inward-offset="${roundCoord(c.inwardOffsetMm)}"` : '',
      c.defaultWireColor ? `data-wire-color="${escapeXmlAttr(c.defaultWireColor)}"` : '',
      `data-side="${escapeXmlAttr(c.pos2d.side)}"`,
      `data-dir-x="${roundCoord(c.pos2d.direction.dx)}"`,
      `data-dir-y="${roundCoord(c.pos2d.direction.dy)}"`,
      `data-3d-x="${roundCoord(c.pos3d.x)}"`,
      `data-3d-y="${roundCoord(c.pos3d.y)}"`,
      `data-3d-z="${roundCoord(c.pos3d.z)}"`,
      `data-3d-side="${escapeXmlAttr(c.pos3d.side)}"`,
      `data-3d-dir-x="${roundCoord(c.pos3d.direction.dx)}"`,
      `data-3d-dir-y="${roundCoord(c.pos3d.direction.dy)}"`,
      `data-3d-dir-z="${roundCoord(c.pos3d.direction.dz)}" />`,
    ]
      .filter(Boolean)
      .join(' ');
  });

  return [
    `  <!-- СЛОЙ КОННЕКТОРОВ: Точки подключения проводов / трубных патрубков (2D на грани корпуса + 3D координаты в мм) -->`,
    `  <g id="layer_connectors" data-units="mm" data-connectors-count="${connectors.length}">`,
    ...lines,
    `  </g>`,
  ].join('\n');
}

/**
 * Синхронизирует (вставляет или обновляет) <g id="layer_connectors"> внутри текста 2d.svg
 */
export function syncConnectorsLayerInSvg(
  svgContent: string,
  connectors: ComponentConnector[]
): string {
  const layerMarkup = buildSvgConnectorsLayer(connectors);
  // Удаляем существующий блок комментария + <g id="layer_connectors">...</g>, если он есть
  const withoutExisting = svgContent.replace(
    /(?:\s*<!--\s*СЛОЙ КОННЕКТОРОВ:[^>]*-->)?\s*<g\b[^>]*id=["']layer_connectors["'][^>]*>[\s\S]*?<\/g>/i,
    ''
  );

  const closingIdx = withoutExisting.lastIndexOf('</svg>');
  if (closingIdx === -1) {
    return `${withoutExisting}\n${layerMarkup}`;
  }
  return `${withoutExisting.slice(0, closingIdx).trimEnd()}\n\n${layerMarkup}\n</svg>\n`;
}

/**
 * Запасной парсер коннекторов из data-* атрибутов внутри 2d.svg (если нет connectors.json)
 */
export function extractConnectorsFromSvg(
  svgContent: string,
  dims?: { width: number; height: number; depth: number }
): ComponentConnector[] {
  const results: ComponentConnector[] = [];
  const tagRegex =
    /<(?:circle|rect|g|line)\b([^>]*data-(?:connector-id|point-id)=["'][^"']+["'][^>]*)>/gi;

  const getAttr = (attrs: string, name: string): string | undefined => {
    const m = attrs.match(new RegExp(`\\b${name}=["']([^"']*)["']`, 'i'));
    return m ? m[1] : undefined;
  };

  let match: RegExpExecArray | null;
  while ((match = tagRegex.exec(svgContent)) !== null) {
    const attrs = match[1];
    const id = getAttr(attrs, 'data-connector-id') ?? getAttr(attrs, 'data-point-id');
    if (!id) continue;

    const x = parseFloat(getAttr(attrs, 'cx') ?? getAttr(attrs, 'data-x') ?? '0');
    const y = parseFloat(getAttr(attrs, 'cy') ?? getAttr(attrs, 'data-y') ?? '0');
    const side2d = (getAttr(attrs, 'data-side') as ConnectorSide2D) || (y <= 1 ? 'top' : 'bottom');
    const dirX = parseFloat(getAttr(attrs, 'data-dir-x') ?? String(directionFor2DSide(side2d).dx));
    const dirY = parseFloat(getAttr(attrs, 'data-dir-y') ?? String(directionFor2DSide(side2d).dy));

    const wMm = dims?.width ?? 36;
    const hMm = dims?.height ?? 85;
    const x3d = parseFloat(getAttr(attrs, 'data-3d-x') ?? String(roundCoord(x - wMm / 2)));
    const y3d = parseFloat(getAttr(attrs, 'data-3d-y') ?? '27');
    const z3d = parseFloat(getAttr(attrs, 'data-3d-z') ?? String(roundCoord(y - hMm / 2)));
    const side3d = (getAttr(attrs, 'data-3d-side') as ConnectorSide) || side2d;
    const defDir3d = directionFor3DSide(side3d);

    const roleRaw = getAttr(attrs, 'data-role') as ConnectorRole | undefined;
    const role: ConnectorRole =
      roleRaw && roleRaw in CONNECTOR_ROLE_META ? roleRaw : 'universal';
    const kindRaw = getAttr(attrs, 'data-connector-kind');
    const connectorKind =
      kindRaw === 'pipe' || role.startsWith('pipe_') ? 'pipe' : 'electrical';

    results.push({
      id,
      connectorKind,
      label: getAttr(attrs, 'data-label') || id,
      terminalGroup: getAttr(attrs, 'data-terminal-group') || undefined,
      role,
      clampType:
        (getAttr(attrs, 'data-clamp') as ComponentConnector['clampType']) ||
        (connectorKind === 'pipe' ? 'thread_female' : 'screw'),
      wireSectionMinMm2: getAttr(attrs, 'data-wire-min')
        ? parseFloat(getAttr(attrs, 'data-wire-min')!)
        : undefined,
      wireSectionMaxMm2: getAttr(attrs, 'data-wire-max')
        ? parseFloat(getAttr(attrs, 'data-wire-max')!)
        : undefined,
      torqueNm: getAttr(attrs, 'data-torque')
        ? parseFloat(getAttr(attrs, 'data-torque')!)
        : undefined,
      pipeDiameterDn: getAttr(attrs, 'data-pipe-dn')
        ? parseFloat(getAttr(attrs, 'data-pipe-dn')!)
        : undefined,
      pipeThread: getAttr(attrs, 'data-pipe-thread') || undefined,
      flowDirection: (getAttr(attrs, 'data-flow-dir') as PipeFlowDirection) || undefined,
      medium: (getAttr(attrs, 'data-medium') as PipeMedium) || undefined,
      inwardOffsetMm: getAttr(attrs, 'data-inward-offset')
        ? parseFloat(getAttr(attrs, 'data-inward-offset')!)
        : undefined,
      defaultWireColor: getAttr(attrs, 'data-wire-color') || undefined,
      pos2d: {
        x,
        y,
        side: side2d,
        direction: { dx: dirX, dy: dirY },
      },
      pos3d: {
        x: x3d,
        y: y3d,
        z: z3d,
        side: side3d,
        direction: {
          dx: parseFloat(getAttr(attrs, 'data-3d-dir-x') ?? String(defDir3d.dx)),
          dy: parseFloat(getAttr(attrs, 'data-3d-dir-y') ?? String(defDir3d.dy)),
          dz: parseFloat(getAttr(attrs, 'data-3d-dir-z') ?? String(defDir3d.dz)),
        },
      },
    });
  }

  return results;
}

export function snapConnectorToFace(
  conn: ComponentConnector,
  side: ConnectorSide,
  dims: DimensionsMm,
  syncBoth = true
): ComponentConnector {
  const w = dims.width || 36;
  const h = dims.height || 85;
  const d = dims.depth || 67.5;

  let x3 = conn.pos3d.x;
  let y3 = conn.pos3d.y;
  let z3 = conn.pos3d.z;

  if (side === 'top') z3 = roundCoord(-h / 2);
  else if (side === 'bottom') z3 = roundCoord(h / 2);
  else if (side === 'left') x3 = roundCoord(-w / 2);
  else if (side === 'right') x3 = roundCoord(w / 2);
  else if (side === 'front') y3 = roundCoord(d);
  else if (side === 'back') y3 = 0;

  const nextPos3d = {
    x: x3,
    y: y3,
    z: z3,
    side,
    direction: directionFor3DSide(side),
  };

  if (!syncBoth) {
    return { ...conn, pos3d: nextPos3d };
  }

  const nextSide2d: ConnectorSide2D =
    side === 'top' || side === 'bottom' || side === 'left' || side === 'right'
      ? side
      : conn.pos2d.side;

  const x2 = roundCoord(Math.max(0, Math.min(w, x3 + w / 2)));
  const y2 = roundCoord(Math.max(0, Math.min(h, z3 + h / 2)));

  return {
    ...conn,
    pos3d: nextPos3d,
    pos2d: {
      x: side === 'left' ? 0 : side === 'right' ? roundCoord(w) : x2,
      y: side === 'top' ? 0 : side === 'bottom' ? roundCoord(h) : y2,
      side: nextSide2d,
      direction: directionFor2DSide(nextSide2d),
    },
  };
}

export function mirrorConnectorAcrossX(
  conn: ComponentConnector,
  dims: DimensionsMm
): ComponentConnector {
  const w = dims.width || 36;
  const nextSide3d: ConnectorSide =
    conn.pos3d.side === 'left'
      ? 'right'
      : conn.pos3d.side === 'right'
      ? 'left'
      : conn.pos3d.side;
  const nextSide2d: ConnectorSide2D =
    conn.pos2d.side === 'left'
      ? 'right'
      : conn.pos2d.side === 'right'
      ? 'left'
      : conn.pos2d.side;

  return {
    ...conn,
    pos2d: {
      x: roundCoord(w - conn.pos2d.x),
      y: conn.pos2d.y,
      side: nextSide2d,
      direction:
        nextSide2d !== conn.pos2d.side
          ? directionFor2DSide(nextSide2d)
          : { dx: -conn.pos2d.direction.dx, dy: conn.pos2d.direction.dy },
    },
    pos3d: {
      x: roundCoord(-conn.pos3d.x),
      y: conn.pos3d.y,
      z: conn.pos3d.z,
      side: nextSide3d,
      direction:
        nextSide3d !== conn.pos3d.side
          ? directionFor3DSide(nextSide3d)
          : {
              dx: -conn.pos3d.direction.dx,
              dy: conn.pos3d.direction.dy,
              dz: conn.pos3d.direction.dz,
            },
    },
  };
}

export function duplicateConnectorWithStep(
  source: ComponentConnector,
  existing: ComponentConnector[],
  dims: DimensionsMm,
  stepMm?: number
): ComponentConnector {
  const isPipe = isPipeConnector(source);
  const existingIds = new Set(existing.map((c) => c.id));
  const numMatch = source.id.match(/^(.*?)(\d+)$/);
  let nextNum = numMatch ? parseInt(numMatch[2], 10) + 1 : existing.length + 1;
  const prefix = numMatch ? numMatch[1] : `${source.id}_`;
  let nextId = `${prefix}${nextNum}`;
  while (existingIds.has(nextId)) {
    nextNum += 1;
    nextId = `${prefix}${nextNum}`;
  }

  let nextLabel = source.label;
  const lblMatch = source.label.match(/^(.*?)(\d+)$/);
  if (lblMatch) {
    nextLabel = `${lblMatch[1]}${parseInt(lblMatch[2], 10) + 1}`;
  } else if (nextId !== source.id) {
    nextLabel = nextId;
  }

  const w = dims.width || 36;
  const h = dims.height || 85;
  const isHorizontalEdge = source.pos2d.side === 'top' || source.pos2d.side === 'bottom';
  const defaultStep = stepMm ?? (w >= 35 ? 18 : Math.max(6, roundCoord(w * 0.35)));

  let x2 = source.pos2d.x;
  let y2 = source.pos2d.y;
  let x3 = source.pos3d.x;
  let z3 = source.pos3d.z;

  if (isHorizontalEdge) {
    const candidate = source.pos2d.x + defaultStep;
    x2 = candidate <= w - 1 ? roundCoord(candidate) : roundCoord(Math.max(1, source.pos2d.x - defaultStep));
    x3 = roundCoord(x2 - w / 2);
  } else {
    const stepZ = stepMm ?? Math.max(8, roundCoord(h * 0.2));
    const candidate = source.pos2d.y + stepZ;
    y2 = candidate <= h - 1 ? roundCoord(candidate) : roundCoord(Math.max(1, source.pos2d.y - stepZ));
    z3 = roundCoord(y2 - h / 2);
  }

  return {
    ...source,
    id: nextId,
    label: nextLabel,
    connectorKind: isPipe ? 'pipe' : 'electrical',
    pos2d: {
      ...source.pos2d,
      x: x2,
      y: y2,
    },
    pos3d: {
      ...source.pos3d,
      x: x3,
      z: z3,
    },
  };
}

export type ConnectorPresetId =
  | 'elec_2_io'
  | 'elec_4_2p'
  | 'elec_8_3pn'
  | 'pipe_2_inline'
  | 'pipe_3_mixing';

export function generatePresetConnectors(
  preset: ConnectorPresetId,
  dims: DimensionsMm,
  inwardOffsetMm?: number
): ComponentConnector[] {
  const w = dims.width || 36;
  const h = dims.height || 85;
  const d = dims.depth || 67.5;
  const yDepthElec = roundCoord(Math.min(d * 0.45, 27));
  const yDepthPipe = roundCoord(d * 0.5);

  const mkElec = (
    id: string,
    label: string,
    role: ConnectorRole,
    x2d: number,
    side: 'top' | 'bottom',
    wireColor: string,
    group?: string
  ): ComponentConnector => ({
    id,
    connectorKind: 'electrical',
    label,
    terminalGroup: group,
    role,
    clampType: 'screw',
    wireSectionMinMm2: 1.0,
    wireSectionMaxMm2: 25,
    torqueNm: 2.0,
    inwardOffsetMm: inwardOffsetMm ?? 10,
    defaultWireColor: wireColor,
    pos2d: {
      x: roundCoord(x2d),
      y: side === 'top' ? 0 : roundCoord(h),
      side,
      direction: directionFor2DSide(side),
    },
    pos3d: {
      x: roundCoord(x2d - w / 2),
      y: yDepthElec,
      z: side === 'top' ? roundCoord(-h / 2) : roundCoord(h / 2),
      side,
      direction: directionFor3DSide(side),
    },
  });

  const mkPipe = (
    id: string,
    label: string,
    role: ConnectorRole,
    side: ConnectorSide2D,
    flowDirection: PipeFlowDirection,
    medium: PipeMedium,
    color: string
  ): ComponentConnector => {
    const x2 = side === 'left' ? 0 : side === 'right' ? roundCoord(w) : roundCoord(w / 2);
    const y2 = side === 'top' ? 0 : side === 'bottom' ? roundCoord(h) : roundCoord(h / 2);
    return {
      id,
      connectorKind: 'pipe',
      label,
      role,
      clampType: 'thread_female',
      pipeDiameterDn: 20,
      pipeThread: 'G 3/4"',
      flowDirection,
      medium,
      inwardOffsetMm: inwardOffsetMm ?? 13.5,
      defaultWireColor: color,
      pos2d: {
        x: x2,
        y: y2,
        side,
        direction: directionFor2DSide(side),
      },
      pos3d: {
        x: roundCoord(x2 - w / 2),
        y: yDepthPipe,
        z: roundCoord(y2 - h / 2),
        side,
        direction: directionFor3DSide(side),
      },
    };
  };

  switch (preset) {
    case 'elec_2_io':
      return [
        mkElec('IN_1', '1', 'power_in', w / 2, 'top', '#854d0e', 'L'),
        mkElec('OUT_2', '2', 'power_out', w / 2, 'bottom', '#854d0e', 'L'),
      ];
    case 'elec_4_2p':
      return [
        mkElec('IN_1', '1', 'power_in', w * 0.25, 'top', '#854d0e', 'L'),
        mkElec('IN_N', 'N', 'neutral', w * 0.75, 'top', '#2563eb', 'N'),
        mkElec('OUT_2', '2', 'power_out', w * 0.25, 'bottom', '#854d0e', 'L'),
        mkElec('OUT_N', 'N', 'neutral', w * 0.75, 'bottom', '#2563eb', 'N'),
      ];
    case 'elec_8_3pn':
      return [
        mkElec('IN_L1', 'L1', 'power_in', w * 0.125, 'top', '#854d0e', 'L1'),
        mkElec('IN_L2', 'L2', 'power_in', w * 0.375, 'top', '#1e293b', 'L2'),
        mkElec('IN_L3', 'L3', 'power_in', w * 0.625, 'top', '#64748b', 'L3'),
        mkElec('IN_N', 'N', 'neutral', w * 0.875, 'top', '#2563eb', 'N'),
        mkElec('OUT_L1', '2', 'power_out', w * 0.125, 'bottom', '#854d0e', 'L1'),
        mkElec('OUT_L2', '4', 'power_out', w * 0.375, 'bottom', '#1e293b', 'L2'),
        mkElec('OUT_L3', '6', 'power_out', w * 0.625, 'bottom', '#64748b', 'L3'),
        mkElec('OUT_N', 'N', 'neutral', w * 0.875, 'bottom', '#2563eb', 'N'),
      ];
    case 'pipe_2_inline':
      return [
        mkPipe('INLET', 'Вход G3/4"', 'pipe_supply', 'left', 'inlet', 'hot_water', '#ef4444'),
        mkPipe('OUTLET', 'Выход G3/4"', 'pipe_return', 'right', 'outlet', 'hot_water', '#ef4444'),
      ];
    case 'pipe_3_mixing':
      return [
        mkPipe('HOT_IN', 'Гор. G3/4"', 'pipe_hot_in', 'left', 'inlet', 'hot_water', '#ef4444'),
        mkPipe('COLD_IN', 'Хол. G3/4"', 'pipe_cold_in', 'bottom', 'inlet', 'cold_water', '#0284c7'),
        mkPipe('MIX_OUT', 'Смеш. G3/4"', 'pipe_mix_out', 'right', 'outlet', 'mixed_water', '#f97316'),
      ];
  }
}
