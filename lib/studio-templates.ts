import type {
  ComponentConnector,
  ComponentDomain,
  ComponentMeta,
  DimensionsMm,
  Geometry3DSpec,
  ParametricGeometrySchema,
  Primitive3DNode,
} from './library-types';
import { buildSvgConnectorsLayer } from './connectors-utils';

export interface StudioTemplateDraft {
  id: string;
  label: string;
  subtitle: string;
  domain: ComponentDomain;
  category: string;
  code: string;
  meta: ComponentMeta;
  spec: Geometry3DSpec;
  connectors: ComponentConnector[];
  svg2d: string;
  svgUgo: string;
}

export function buildReferencePlanesFromDims(dims: DimensionsMm): ParametricGeometrySchema['referencePlanes'] {
  const hw = +(dims.width / 2).toFixed(2);
  const hh = +(dims.height / 2).toFixed(2);
  return {
    leftX: -hw,
    centerX: 0,
    rightX: hw,
    backY: 0,
    frontY: +dims.depth.toFixed(2),
    topZ: -hh,
    centerZ: 0,
    bottomZ: hh,
  };
}

export function generateDeclarative2DSvg(
  code: string,
  meta: ComponentMeta,
  spec: Geometry3DSpec,
  connectors: ComponentConnector[]
): string {
  const dims = spec.dimensionsMm ?? meta.dimensionsMm ?? { width: 36, height: 85, depth: 67.5 };
  const w = Math.max(10, dims.width);
  const h = Math.max(10, dims.height);
  const halfW = w / 2;
  const halfH = h / 2;

  const rects: string[] = [];
  const circles: string[] = [];

  rects.push(
    `  <rect x="0" y="0" width="${w}" height="${h}" rx="1" fill="#f8fafc" stroke="#334155" stroke-width="0.4" />`
  );

  for (const node of spec.nodes ?? []) {
    if (node.type === 'box') {
      const [sx, , sz] = node.sizeMm;
      const [px, , pz] = node.positionMm;
      const x = +(halfW + px - sx / 2).toFixed(2);
      const y = +(halfH + pz - sz / 2).toFixed(2);
      const matColor = spec.materials?.[node.material]?.color || '#e2e8f0';
      rects.push(
        `  <rect x="${x}" y="${y}" width="${+sx.toFixed(2)}" height="${+sz.toFixed(2)}" fill="${matColor}" stroke="#475569" stroke-width="0.3" />`
      );
    } else if (node.type === 'cylinder') {
      const [px, , pz] = node.positionMm;
      const cx = +(halfW + px).toFixed(2);
      const cy = +(halfH + pz).toFixed(2);
      const r = +Math.max(1.2, Math.min(w * 0.35, node.radiusTopMm)).toFixed(2);
      const matColor = spec.materials?.[node.material]?.color || '#cbd5e1';
      circles.push(
        `  <circle cx="${cx}" cy="${cy}" r="${r}" fill="${matColor}" stroke="#334155" stroke-width="0.3" />`
      );
    }
  }

  const labelSize = Math.max(2.6, Math.min(5, w * 0.095));
  const connLayer = connectors.length > 0 ? buildSvgConnectorsLayer(connectors) : '';

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}">`,
    ...rects,
    ...circles,
    `  <text x="${+(w / 2).toFixed(2)}" y="${+(h / 2 + labelSize * 0.35).toFixed(2)}" font-family="Arial, sans-serif" font-size="${labelSize.toFixed(2)}" font-weight="bold" fill="#0f172a" text-anchor="middle">${code.slice(0, 16)}</text>`,
    connLayer,
    `</svg>`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function generateDeclarativeUgoSvg(code: string, domain: ComponentDomain): string {
  if (domain === 'hydraulic') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="60mm" height="60mm" viewBox="0 0 60 60">
  <g stroke="#0f172a" stroke-width="0.7" fill="#ffffff" stroke-linejoin="round">
    <line x1="6" y1="30" x2="20" y2="30" />
    <line x1="40" y1="30" x2="54" y2="30" />
    <line x1="30" y1="6" x2="30" y2="20" />
    <polygon points="20,24 30,30 20,36" />
    <polygon points="40,24 30,30 40,36" />
    <polygon points="24,20 30,30 36,20" />
    <circle cx="30" cy="30" r="2.2" fill="#0f172a" />
  </g>
  <text x="30" y="50" font-family="Arial, sans-serif" font-size="4.2" font-weight="bold" fill="#0f172a" text-anchor="middle">${code.slice(0, 12)}</text>
</svg>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="60mm" height="80mm" viewBox="0 0 60 80">
  <g stroke="#0f172a" stroke-width="0.65" stroke-linecap="round" fill="none">
    <line x1="30" y1="6" x2="30" y2="26" />
    <line x1="30" y1="54" x2="30" y2="74" />
    <rect x="20" y="26" width="20" height="28" fill="#ffffff" />
    <line x1="23" y1="40" x2="37" y2="40" />
  </g>
  <text x="44" y="42" font-family="Arial, sans-serif" font-size="4.5" font-weight="bold" fill="#0f172a">${code.slice(0, 8)}</text>
</svg>`;
}

export const STUDIO_TEMPLATE_PRESETS: StudioTemplateDraft[] = [
  (() => {
    const dims: DimensionsMm = { width: 36, height: 85, depth: 67.5 };
    const code = 'RUBIM_DIN_MOD_2P';
    const meta: ComponentMeta = {
      title: 'Двухполюсный модульный аппарат (параметрический)',
      domain: 'electrical',
      dinRail: true,
      manufacturer: 'RuBIM Studio',
      article: 'RBM-DIN-2P',
      modules: 2,
      poles: '2P',
      ratedCurrent: '25 A',
      voltage: '230 В AC',
      ipRating: 'IP20',
      mounting: 'DIN-рейка 35 мм',
      dimensionsMm: dims,
    };
    const nodes: Primitive3DNode[] = [
      {
        type: 'extrudeProfile',
        name: 'din_housing',
        material: 'body',
        extrudeAxis: 'x',
        widthMm: 36,
        bevelMm: 0.25,
        points: [
          [-41, 2.2],
          [-42.5, 11],
          [-42.5, 49.5],
          [-22.5, 51.5],
          [-22.5, 67.5],
          [22.5, 67.5],
          [22.5, 51.5],
          [42.5, 49.5],
          [42.5, 11],
          [41, 2.2],
          [17.5, 2.2],
          [17.5, 8.5],
          [-17.5, 8.5],
          [-17.5, 2.2],
        ],
        paramBinding: {
          detectedKind: 'extrusion',
          confidence: 1,
          lockedPlanes: ['left', 'right', 'back', 'front', 'top', 'bottom'],
          widthExpr: 'RuBIM_Width',
        },
      },
      {
        type: 'box',
        name: 'toggle_lever',
        material: 'accent',
        sizeMm: [24, 11, 7],
        positionMm: [0, 72, 6],
        paramBinding: {
          detectedKind: 'box',
          confidence: 0.98,
          lockedPlanes: ['centerX', 'front', 'centerZ'],
        },
      },
      {
        type: 'faceLabel',
        name: 'front_plate',
        sizeMm: [34, 42],
        positionMm: [0, 67.8, 0],
        bgColor: '#f8fafc',
        accentColor: '#2563eb',
        title: 'RuBIM Studio',
        subtitle: 'DIN 2P 25A',
        badge: 'C25',
      },
    ];
    const spec: Geometry3DSpec = {
      version: 1,
      units: 'mm',
      coordinateSystem: 'din_center_x_back_y_center_z',
      componentCode: code,
      dimensionsMm: dims,
      materials: {
        body: { color: '#f1f5f9', roughness: 0.36, metalness: 0.04 },
        accent: { color: '#2563eb', roughness: 0.32, metalness: 0.05 },
        steel: { color: '#cbd5e1', roughness: 0.25, metalness: 0.85 },
      },
      nodes,
      parametricSchema: {
        version: 1,
        referencePlanes: buildReferencePlanesFromDims(dims),
        parameters: [
          { name: 'RuBIM_Width', label: 'Ширина корпуса (X)', valueType: 'length_mm', defaultValue: 36, role: 'overall_dimension' },
          { name: 'RuBIM_Height', label: 'Высота корпуса (Z)', valueType: 'length_mm', defaultValue: 85, role: 'overall_dimension' },
          { name: 'RuBIM_Depth', label: 'Глубина от DIN-рейки (Y)', valueType: 'length_mm', defaultValue: 67.5, role: 'overall_dimension' },
          { name: 'RuBIM_InwardOffset_mm', label: 'Глубина захода жилы в клемму', valueType: 'length_mm', defaultValue: 12, isInstance: true, role: 'connector_inward' },
        ],
      },
    };
    const connectors: ComponentConnector[] = [
      {
        id: 'L_IN',
        connectorKind: 'electrical',
        label: '1 (L IN)',
        terminalGroup: 'L',
        role: 'power_in',
        clampType: 'screw',
        wireSectionMinMm2: 1.5,
        wireSectionMaxMm2: 25,
        torqueNm: 2.0,
        defaultWireColor: '#854d0e',
        inwardOffsetMm: 12,
        pos2d: { x: 9, y: 4, side: 'top', direction: { dx: 0, dy: -1 } },
        pos3d: { x: -9, y: 24, z: -42.5, side: 'top', direction: { dx: 0, dy: 0, dz: -1 } },
      },
      {
        id: 'N_IN',
        connectorKind: 'electrical',
        label: 'N (IN)',
        terminalGroup: 'N',
        role: 'neutral',
        clampType: 'screw',
        wireSectionMinMm2: 1.5,
        wireSectionMaxMm2: 25,
        torqueNm: 2.0,
        defaultWireColor: '#2563eb',
        inwardOffsetMm: 12,
        pos2d: { x: 27, y: 4, side: 'top', direction: { dx: 0, dy: -1 } },
        pos3d: { x: 9, y: 24, z: -42.5, side: 'top', direction: { dx: 0, dy: 0, dz: -1 } },
      },
      {
        id: 'L_OUT',
        connectorKind: 'electrical',
        label: '2 (L OUT)',
        terminalGroup: 'L',
        role: 'power_out',
        clampType: 'screw',
        wireSectionMinMm2: 1.5,
        wireSectionMaxMm2: 25,
        torqueNm: 2.0,
        defaultWireColor: '#713f12',
        inwardOffsetMm: 12,
        pos2d: { x: 9, y: 81, side: 'bottom', direction: { dx: 0, dy: 1 } },
        pos3d: { x: -9, y: 24, z: 42.5, side: 'bottom', direction: { dx: 0, dy: 0, dz: 1 } },
      },
      {
        id: 'N_OUT',
        connectorKind: 'electrical',
        label: 'N (OUT)',
        terminalGroup: 'N',
        role: 'neutral',
        clampType: 'screw',
        wireSectionMinMm2: 1.5,
        wireSectionMaxMm2: 25,
        torqueNm: 2.0,
        defaultWireColor: '#2563eb',
        inwardOffsetMm: 12,
        pos2d: { x: 27, y: 81, side: 'bottom', direction: { dx: 0, dy: 1 } },
        pos3d: { x: 9, y: 24, z: 42.5, side: 'bottom', direction: { dx: 0, dy: 0, dz: 1 } },
      },
    ];
    return {
      id: 'din_module',
      label: 'Модуль на DIN-рейку',
      subtitle: 'Щитовой аппарат · 36×85×67.5 мм · 4 клеммы',
      domain: 'electrical',
      category: 'Автоматические выключатели',
      code,
      meta,
      spec,
      connectors,
      svg2d: generateDeclarative2DSvg(code, meta, spec, connectors),
      svgUgo: generateDeclarativeUgoSvg(code, 'electrical'),
    };
  })(),

  (() => {
    const dims: DimensionsMm = { width: 96, height: 84, depth: 72 };
    const code = 'RUBIM_HYD_TEE_DN25';
    const meta: ComponentMeta = {
      title: 'Трёхходовой распределительный узел DN25',
      domain: 'hydraulic',
      dinRail: false,
      manufacturer: 'RuBIM Studio',
      article: 'RBM-HYD-25',
      material: 'Латунь CW617N',
      finish: 'Никелированная',
      mounting: 'Резьба внутренняя G 1"',
      dimensionsMm: dims,
    };
    const nodes: Primitive3DNode[] = [
      {
        type: 'box',
        name: 'valve_core',
        material: 'brass',
        sizeMm: [42, 34, 34],
        positionMm: [0, 26, 0],
        paramBinding: {
          detectedKind: 'box',
          confidence: 0.99,
          lockedPlanes: ['centerX', 'centerZ'],
        },
      },
      {
        type: 'cylinder',
        name: 'port_left_hex',
        material: 'brass',
        radiusTopMm: 17,
        radiusBottomMm: 17,
        heightMm: 27,
        radialSegments: 6,
        positionMm: [-34.5, 26, 0],
        rotationDeg: [0, 0, 90],
        paramBinding: {
          detectedKind: 'hex_prism',
          confidence: 0.97,
          lockedPlanes: ['left', 'centerZ'],
          linkedConnectorId: 'PIPE_IN',
        },
      },
      {
        type: 'cylinder',
        name: 'port_right_hex',
        material: 'brass',
        radiusTopMm: 17,
        radiusBottomMm: 17,
        heightMm: 27,
        radialSegments: 6,
        positionMm: [34.5, 26, 0],
        rotationDeg: [0, 0, 90],
        paramBinding: {
          detectedKind: 'hex_prism',
          confidence: 0.97,
          lockedPlanes: ['right', 'centerZ'],
          linkedConnectorId: 'PIPE_OUT',
        },
      },
      {
        type: 'cylinder',
        name: 'port_top_hex',
        material: 'brass',
        radiusTopMm: 17,
        radiusBottomMm: 17,
        heightMm: 25,
        radialSegments: 6,
        positionMm: [0, 26, -29.5],
        rotationDeg: [90, 0, 0],
        paramBinding: {
          detectedKind: 'hex_prism',
          confidence: 0.97,
          lockedPlanes: ['centerX', 'top'],
          linkedConnectorId: 'PIPE_BYPASS',
        },
      },
      {
        type: 'cylinder',
        name: 'actuator_knob',
        material: 'handle',
        radiusTopMm: 22,
        radiusBottomMm: 24,
        heightMm: 24,
        radialSegments: 24,
        positionMm: [0, 55, 0],
        paramBinding: {
          detectedKind: 'cylinder',
          confidence: 0.95,
          lockedPlanes: ['centerX', 'front', 'centerZ'],
        },
      },
    ];
    const spec: Geometry3DSpec = {
      version: 1,
      units: 'mm',
      coordinateSystem: 'din_center_x_back_y_center_z',
      componentCode: code,
      dimensionsMm: dims,
      materials: {
        brass: { color: '#d4af37', roughness: 0.32, metalness: 0.78 },
        handle: { color: '#1e293b', roughness: 0.45, metalness: 0.08 },
      },
      nodes,
      parametricSchema: {
        version: 1,
        referencePlanes: buildReferencePlanesFromDims(dims),
        parameters: [
          { name: 'RuBIM_Width', label: 'Монтажная длина L (X)', valueType: 'length_mm', defaultValue: 96, role: 'overall_dimension' },
          { name: 'RuBIM_DN', label: 'Условный проход DN', valueType: 'integer', defaultValue: 25, role: 'connector_dn' },
          { name: 'RuBIM_InwardOffset_mm', label: 'Глубина резьбы (inward)', valueType: 'length_mm', defaultValue: 15, isInstance: true, role: 'connector_inward' },
        ],
      },
    };
    const connectors: ComponentConnector[] = [
      {
        id: 'PIPE_IN',
        connectorKind: 'pipe',
        label: 'IN (G 1")',
        terminalGroup: 'Подача',
        role: 'pipe_hot_in',
        clampType: 'thread_female',
        pipeDiameterDn: 25,
        pipeThread: 'G 1"',
        flowDirection: 'inlet',
        medium: 'hot_water',
        inwardOffsetMm: 15,
        defaultWireColor: '#ef4444',
        pos2d: { x: 0, y: 42, side: 'left', direction: { dx: -1, dy: 0 } },
        pos3d: { x: -48, y: 26, z: 0, side: 'left', direction: { dx: -1, dy: 0, dz: 0 } },
      },
      {
        id: 'PIPE_OUT',
        connectorKind: 'pipe',
        label: 'OUT (G 1")',
        terminalGroup: 'Смеш.',
        role: 'pipe_mix_out',
        clampType: 'thread_female',
        pipeDiameterDn: 25,
        pipeThread: 'G 1"',
        flowDirection: 'outlet',
        medium: 'mixed_water',
        inwardOffsetMm: 15,
        defaultWireColor: '#f97316',
        pos2d: { x: 96, y: 42, side: 'right', direction: { dx: 1, dy: 0 } },
        pos3d: { x: 48, y: 26, z: 0, side: 'right', direction: { dx: 1, dy: 0, dz: 0 } },
      },
      {
        id: 'PIPE_BYPASS',
        connectorKind: 'pipe',
        label: 'BYPASS (G 1")',
        terminalGroup: 'Обратка',
        role: 'pipe_cold_in',
        clampType: 'thread_female',
        pipeDiameterDn: 25,
        pipeThread: 'G 1"',
        flowDirection: 'inlet',
        medium: 'cold_water',
        inwardOffsetMm: 15,
        defaultWireColor: '#0284c7',
        pos2d: { x: 48, y: 0, side: 'top', direction: { dx: 0, dy: -1 } },
        pos3d: { x: 0, y: 26, z: -42, side: 'top', direction: { dx: 0, dy: 0, dz: -1 } },
      },
    ];
    return {
      id: 'pipe_valve',
      label: 'Трубопроводная арматура',
      subtitle: 'Гидравлика / ОВК · DN25 · 3 резьбовых порта',
      domain: 'hydraulic',
      category: 'Трубопроводная арматура',
      code,
      meta,
      spec,
      connectors,
      svg2d: generateDeclarative2DSvg(code, meta, spec, connectors),
      svgUgo: generateDeclarativeUgoSvg(code, 'hydraulic'),
    };
  })(),

  (() => {
    const dims: DimensionsMm = { width: 120, height: 120, depth: 45 };
    const code = 'RUBIM_JUNCTION_BOX_IP65';
    const meta: ComponentMeta = {
      title: 'Распределительная коробка IP65 (параметрическая)',
      domain: 'electrical',
      dinRail: false,
      manufacturer: 'RuBIM Studio',
      article: 'RBM-JB-120',
      ipRating: 'IP65',
      material: 'Поликарбонат',
      mounting: 'Настенная накладная',
      dimensionsMm: dims,
    };
    const nodes: Primitive3DNode[] = [
      {
        type: 'box',
        name: 'enclosure_base',
        material: 'enclosure',
        sizeMm: [120, 38, 120],
        positionMm: [0, 19, 0],
        paramBinding: {
          detectedKind: 'box',
          confidence: 1,
          lockedPlanes: ['left', 'right', 'back', 'top', 'bottom'],
        },
      },
      {
        type: 'box',
        name: 'enclosure_lid',
        material: 'lid',
        sizeMm: [116, 7, 116],
        positionMm: [0, 41.5, 0],
        paramBinding: {
          detectedKind: 'box',
          confidence: 1,
          lockedPlanes: ['left', 'right', 'front', 'top', 'bottom'],
        },
      },
      {
        type: 'cylinder',
        name: 'gland_left',
        material: 'gland',
        radiusTopMm: 9,
        radiusBottomMm: 10,
        heightMm: 14,
        radialSegments: 16,
        positionMm: [-60, 18, 0],
        rotationDeg: [0, 0, 90],
        paramBinding: {
          detectedKind: 'cylinder',
          confidence: 0.96,
          lockedPlanes: ['left', 'centerZ'],
          linkedConnectorId: 'CABLE_IN',
        },
      },
      {
        type: 'cylinder',
        name: 'gland_right',
        material: 'gland',
        radiusTopMm: 9,
        radiusBottomMm: 10,
        heightMm: 14,
        radialSegments: 16,
        positionMm: [60, 18, 0],
        rotationDeg: [0, 0, 90],
        paramBinding: {
          detectedKind: 'cylinder',
          confidence: 0.96,
          lockedPlanes: ['right', 'centerZ'],
          linkedConnectorId: 'CABLE_OUT',
        },
      },
    ];
    const spec: Geometry3DSpec = {
      version: 1,
      units: 'mm',
      coordinateSystem: 'din_center_x_back_y_center_z',
      componentCode: code,
      dimensionsMm: dims,
      materials: {
        enclosure: { color: '#cbd5e1', roughness: 0.45, metalness: 0.05 },
        lid: { color: '#e2e8f0', roughness: 0.35, metalness: 0.05 },
        gland: { color: '#334155', roughness: 0.55, metalness: 0.05 },
      },
      nodes,
      parametricSchema: {
        version: 1,
        referencePlanes: buildReferencePlanesFromDims(dims),
        parameters: [
          { name: 'RuBIM_Width', label: 'Ширина коробки (X)', valueType: 'length_mm', defaultValue: 120, role: 'overall_dimension' },
          { name: 'RuBIM_Height', label: 'Высота коробки (Z)', valueType: 'length_mm', defaultValue: 120, role: 'overall_dimension' },
          { name: 'RuBIM_Depth', label: 'Глубина коробки (Y)', valueType: 'length_mm', defaultValue: 45, role: 'overall_dimension' },
          { name: 'RuBIM_InwardOffset_mm', label: 'Заход кабеля внутрь сальника', valueType: 'length_mm', defaultValue: 20, isInstance: true, role: 'connector_inward' },
        ],
      },
    };
    const connectors: ComponentConnector[] = [
      {
        id: 'CABLE_IN',
        connectorKind: 'electrical',
        label: 'Ввод кабеля (PG16)',
        role: 'power_in',
        clampType: 'screw',
        wireSectionMinMm2: 1.5,
        wireSectionMaxMm2: 16,
        inwardOffsetMm: 20,
        defaultWireColor: '#854d0e',
        pos2d: { x: 0, y: 60, side: 'left', direction: { dx: -1, dy: 0 } },
        pos3d: { x: -60, y: 18, z: 0, side: 'left', direction: { dx: -1, dy: 0, dz: 0 } },
      },
      {
        id: 'CABLE_OUT',
        connectorKind: 'electrical',
        label: 'Вывод линии (PG16)',
        role: 'power_out',
        clampType: 'screw',
        wireSectionMinMm2: 1.5,
        wireSectionMaxMm2: 16,
        inwardOffsetMm: 20,
        defaultWireColor: '#16a34a',
        pos2d: { x: 120, y: 60, side: 'right', direction: { dx: 1, dy: 0 } },
        pos3d: { x: 60, y: 18, z: 0, side: 'right', direction: { dx: 1, dy: 0, dz: 0 } },
      },
    ];
    return {
      id: 'wall_box',
      label: 'Настенный блок / Коробка',
      subtitle: 'Электрика IP65 · 120×120×45 мм · кабельные вводы',
      domain: 'electrical',
      category: 'Электрика / Электроустановочное оборудование',
      code,
      meta,
      spec,
      connectors,
      svg2d: generateDeclarative2DSvg(code, meta, spec, connectors),
      svgUgo: generateDeclarativeUgoSvg(code, 'electrical'),
    };
  })(),

  (() => {
    const dims: DimensionsMm = { width: 400, height: 220, depth: 180 };
    const code = 'RUBIM_PLENUM_BOX_400';
    const meta: ComponentMeta = {
      title: 'Камера статического давления (КСД) с патрубком',
      domain: 'hydraulic',
      dinRail: false,
      manufacturer: 'RuBIM Studio',
      article: 'RBM-KSD-400',
      material: 'Оцинкованная сталь 0.7 мм',
      mounting: 'Потолочный подвес',
      dimensionsMm: dims,
    };
    const nodes: Primitive3DNode[] = [
      {
        type: 'box',
        name: 'plenum_body',
        material: 'galvanized',
        sizeMm: [400, 140, 220],
        positionMm: [0, 70, 0],
        paramBinding: {
          detectedKind: 'box',
          confidence: 1,
          lockedPlanes: ['left', 'right', 'back', 'top', 'bottom'],
        },
      },
      {
        type: 'cylinder',
        name: 'spigot_dn160',
        material: 'spigot',
        radiusTopMm: 80,
        radiusBottomMm: 80,
        heightMm: 45,
        radialSegments: 24,
        positionMm: [0, 157.5, 0],
        paramBinding: {
          detectedKind: 'cylinder',
          confidence: 0.99,
          lockedPlanes: ['centerX', 'front', 'centerZ'],
          linkedConnectorId: 'DUCT_1',
        },
      },
    ];
    const spec: Geometry3DSpec = {
      version: 1,
      units: 'mm',
      coordinateSystem: 'din_center_x_back_y_center_z',
      componentCode: code,
      dimensionsMm: dims,
      materials: {
        galvanized: { color: '#cbd5e1', roughness: 0.34, metalness: 0.82 },
        spigot: { color: '#94a3b8', roughness: 0.28, metalness: 0.88 },
      },
      nodes,
      parametricSchema: {
        version: 1,
        referencePlanes: buildReferencePlanesFromDims(dims),
        parameters: [
          { name: 'RuBIM_Width', label: 'Длина камеры (X)', valueType: 'length_mm', defaultValue: 400, role: 'overall_dimension' },
          { name: 'RuBIM_Height', label: 'Высота короба (Z)', valueType: 'length_mm', defaultValue: 220, role: 'overall_dimension' },
          { name: 'RuBIM_Depth', label: 'Глубина с патрубком (Y)', valueType: 'length_mm', defaultValue: 180, role: 'overall_dimension' },
          { name: 'RuBIM_InwardOffset_mm', label: 'Нахлёст гибкого воздуховода', valueType: 'length_mm', defaultValue: 35, isInstance: true, role: 'connector_inward' },
        ],
      },
    };
    const connectors: ComponentConnector[] = [
      {
        id: 'DUCT_1',
        connectorKind: 'pipe',
        label: 'Патрубок DN160',
        role: 'pipe_supply',
        clampType: 'press_fit',
        pipeDiameterDn: 160,
        pipeThread: 'DN160 ниппель',
        flowDirection: 'inlet',
        medium: 'universal',
        inwardOffsetMm: 35,
        defaultWireColor: '#0284c7',
        pos2d: { x: 200, y: 110, side: 'top', direction: { dx: 0, dy: -1 } },
        pos3d: { x: 0, y: 180, z: 0, side: 'front', direction: { dx: 0, dy: 1, dz: 0 } },
      },
    ];
    return {
      id: 'plenum_ksd',
      label: 'Вентиляция / Камера КСД',
      subtitle: 'ОВК · 400×220×180 мм · патрубок DN160',
      domain: 'hydraulic',
      category: 'Вентиляция',
      code,
      meta,
      spec,
      connectors,
      svg2d: generateDeclarative2DSvg(code, meta, spec, connectors),
      svgUgo: generateDeclarativeUgoSvg(code, 'hydraulic'),
    };
  })(),
];
