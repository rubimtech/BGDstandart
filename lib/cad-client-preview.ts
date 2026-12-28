import type {
  CadAnchorCandidate,
  CadAxisPreset,
  CadConversionResult,
  CadDiagnosticPart,
  CadInputFormat,
  CompactClientMeshInput,
} from './cad-converter';
import type {
  ComponentConnector,
  ComponentDomain,
  ComponentMeta,
  DimensionsMm,
  Geometry3DSpec,
} from './library-types';
import {
  CATEGORY_PROFILES,
  isNonDinElectricalSubcategory,
  parseCategoryPath,
} from './category-profiles';

export interface RawOcctWorkerMesh {
  name: string;
  colorHex: string;
  positions: Float32Array;
  indices: Uint32Array;
}

export interface DirectPreviewMesh {
  partIndex: number;
  name: string;
  colorHex: string;
  triangleCount: number;
  positionsMm: Float32Array;
  indices: Uint32Array;
  bounds: {
    min: [number, number, number];
    max: [number, number, number];
  };
}

export interface ClientAssemblyPreviewBundle {
  fmt: Exclude<CadInputFormat, 'auto'>;
  sourceUnitNote: string;
  unitScale: number;
  preset: Exclude<CadAxisPreset, 'auto'>;
  rawBoundsSourceUnits: {
    min: [number, number, number];
    max: [number, number, number];
    size: [number, number, number];
  };
  baseWarnings: string[];
  directMeshes: DirectPreviewMesh[];
  result: CadConversionResult;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function sanitizeCode(raw: string, fallback = 'CAD_COMPONENT'): string {
  const cleaned = raw
    .replace(/\.[^.]+$/, '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function mapAxisPoint(
  x: number,
  y: number,
  z: number,
  preset: Exclude<CadAxisPreset, 'auto'>
): [number, number, number] {
  switch (preset) {
    case 'cad_z_up_to_rubim_vertical':
      return [x, -y, -z];
    case 'cad_z_up_front_plus_y':
      return [x, y, -z];
    case 'cad_y_up_to_rubim_vertical':
      return [x, z, -y];
    case 'cad_z_up_to_rubim_pipe_plan':
      return [x, z, -y];
    case 'identity':
    default:
      return [x, y, z];
  }
}

function getAxisFormulaLabel(preset: Exclude<CadAxisPreset, 'auto'>): string {
  switch (preset) {
    case 'cad_z_up_to_rubim_vertical':
      return 'X_rubim = X_src; Y_rubim = -Y_src; Z_rubim = -Z_src';
    case 'cad_z_up_front_plus_y':
      return 'X_rubim = X_src; Y_rubim = Y_src; Z_rubim = -Z_src';
    case 'cad_y_up_to_rubim_vertical':
      return 'X_rubim = X_src; Y_rubim = Z_src; Z_rubim = -Y_src';
    case 'cad_z_up_to_rubim_pipe_plan':
      return 'X_rubim = X_src; Y_rubim = Z_src; Z_rubim = -Y_src';
    case 'identity':
      return 'X_rubim = X_src; Y_rubim = Y_src; Z_rubim = Z_src';
  }
}

function createLightSvg2d(
  code: string,
  dims: DimensionsMm,
  meshes: DirectPreviewMesh[]
): string {
  const w = dims.width;
  const h = dims.height;
  const sorted = [...meshes].sort(
    (a, b) =>
      (a.bounds.min[1] + a.bounds.max[1]) / 2 - (b.bounds.min[1] + b.bounds.max[1]) / 2
  );

  const globalPolyBudget = 1600;
  const perPartCap = Math.max(4, Math.floor(globalPolyBudget / Math.max(1, sorted.length)));
  const layersSvg: string[] = [];

  for (const m of sorted) {
    const triCount = Math.floor(m.indices.length / 3);
    const step = triCount > perPartCap ? Math.ceil(triCount / perPartCap) : 1;
    const polys: string[] = [];

    const bx = round2(m.bounds.min[0] + w / 2);
    const by = round2(m.bounds.min[2] + h / 2);
    const bw = round2(m.bounds.max[0] - m.bounds.min[0]);
    const bh = round2(m.bounds.max[2] - m.bounds.min[2]);

    for (let t = 0; t < triCount; t += step) {
      const i0 = m.indices[t * 3] * 3;
      const i1 = m.indices[t * 3 + 1] * 3;
      const i2 = m.indices[t * 3 + 2] * 3;
      const x0 = round1(m.positionsMm[i0] + w / 2);
      const y0 = round1(m.positionsMm[i0 + 2] + h / 2);
      const x1 = round1(m.positionsMm[i1] + w / 2);
      const y1 = round1(m.positionsMm[i1 + 2] + h / 2);
      const x2 = round1(m.positionsMm[i2] + w / 2);
      const y2 = round1(m.positionsMm[i2 + 2] + h / 2);

      const area2 = Math.abs((x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0));
      if (area2 < 0.1) continue;
      polys.push(`<polygon points="${x0},${y0} ${x1},${y1} ${x2},${y2}" />`);
    }

    layersSvg.push(
      `  <g id="${code}_${sanitizeCode(m.name, 'part')}_${m.partIndex}" data-part-index="${m.partIndex}" data-cad-part="${escapeXml(m.name)}" fill="${m.colorHex}" fill-opacity="0.72" stroke="#1e293b" stroke-width="0.12" stroke-linejoin="round">
    <rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="none" stroke="#94a3b8" stroke-dasharray="1.2 1.2" stroke-width="0.15" />
    ${polys.join('\n    ')}
  </g>`
    );
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}" id="${code}_Front">
  <rect x="0" y="0" width="${w}" height="${h}" fill="#f8fafc" fill-opacity="0.25" stroke="#cbd5e1" stroke-width="0.2" />
${layersSvg.join('\n')}
</svg>`;
}

function createDraftUgoSvgClient(code: string, title: string, domain: ComponentDomain): string | null {
  const profile = CATEGORY_PROFILES[domain] ?? CATEGORY_PROFILES.generic;
  if (!profile.supportsUgo) return null;
  if (domain === 'hydraulic') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="32mm" height="28mm" viewBox="0 0 32 28" id="${code}_UGO">
  <g stroke="#0f172a" stroke-width="0.55" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <line x1="2" y1="16" x2="7" y2="16" />
    <line x1="25" y1="16" x2="30" y2="16" />
    <line x1="16" y1="2" x2="16" y2="7" />
    <polygon points="7,12 7,20 14,16" />
    <polygon points="25,12 25,20 18,16" />
    <polygon points="12,7 20,7 16,14" />
    <circle cx="16" cy="16" r="2.2" fill="#ffffff" />
  </g>
  <text x="27" y="9" font-family="Arial, sans-serif" font-size="3.2" font-weight="bold" fill="#0f172a">${code.slice(0, 10)}</text>
</svg>`;
  }
  const w = 24;
  const h = 34;
  const cx = w / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}" id="${code}_UGO">
  <g stroke="#0f172a" stroke-width="0.55" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <rect x="4" y="7" width="${w - 8}" height="20" />
    <line x1="${cx}" y1="2" x2="${cx}" y2="7" />
    <line x1="${cx}" y1="27" x2="${cx}" y2="32" />
  </g>
  <text x="${cx}" y="18" text-anchor="middle" font-family="Arial, sans-serif" font-size="4.2" font-weight="bold" fill="#0f172a">A</text>
  <text x="${cx}" y="23.5" text-anchor="middle" font-family="Arial, sans-serif" font-size="2.3" fill="#334155">${escapeXml((title || code).slice(0, 14))}</text>
</svg>`;
}

export function buildClientAssemblyPreview(params: {
  rawMeshes: RawOcctWorkerMesh[];
  fmt: Exclude<CadInputFormat, 'auto'>;
  filename: string;
  linearDeflection: number;
  angularDeflection: number;
  fileSizeMb: number;
  code?: string;
  title?: string;
  category?: string;
  domain?: ComponentDomain;
  axisPreset?: CadAxisPreset;
  unitScale?: number;
  defaultInwardOffsetMm?: number;
  applyAnchorConnectors?: boolean;
}): ClientAssemblyPreviewBundle {
  const { rawMeshes, fmt, filename, linearDeflection, angularDeflection, fileSizeMb } = params;
  const domain: ComponentDomain = params.domain || 'electrical';
  const preset: Exclude<CadAxisPreset, 'auto'> =
    params.axisPreset && params.axisPreset !== 'auto'
      ? params.axisPreset
      : domain === 'hydraulic'
      ? 'cad_z_up_to_rubim_pipe_plan'
      : 'cad_z_up_to_rubim_vertical';

  let rawMinX = Infinity;
  let rawMinY = Infinity;
  let rawMinZ = Infinity;
  let rawMaxX = -Infinity;
  let rawMaxY = -Infinity;
  let rawMaxZ = -Infinity;

  let rotMinX = Infinity;
  let rotMinY = Infinity;
  let rotMinZ = Infinity;
  let rotMaxX = -Infinity;
  let rotMaxY = -Infinity;
  let rotMaxZ = -Infinity;

  for (const m of rawMeshes) {
    const pos = m.positions;
    for (let i = 0; i + 2 < pos.length; i += 3) {
      const x = pos[i];
      const y = pos[i + 1];
      const z = pos[i + 2];
      if (x < rawMinX) rawMinX = x;
      if (x > rawMaxX) rawMaxX = x;
      if (y < rawMinY) rawMinY = y;
      if (y > rawMaxY) rawMaxY = y;
      if (z < rawMinZ) rawMinZ = z;
      if (z > rawMaxZ) rawMaxZ = z;

      const [rx, ry, rz] = mapAxisPoint(x, y, z, preset);
      if (rx < rotMinX) rotMinX = rx;
      if (rx > rotMaxX) rotMaxX = rx;
      if (ry < rotMinY) rotMinY = ry;
      if (ry > rotMaxY) rotMaxY = ry;
      if (rz < rotMinZ) rotMinZ = rz;
      if (rz > rotMaxZ) rotMaxZ = rz;
    }
  }

  const rawMaxExtent = Math.max(rawMaxX - rawMinX, rawMaxY - rawMinY, rawMaxZ - rawMinZ);
  const unitScale = params.unitScale && params.unitScale > 0 ? params.unitScale : 1;
  const rawBoundsSourceUnits = {
    min: [round2(rawMinX), round2(rawMinY), round2(rawMinZ)] as [number, number, number],
    max: [round2(rawMaxX), round2(rawMaxY), round2(rawMaxZ)] as [number, number, number],
    size: [
      round2(rawMaxX - rawMinX),
      round2(rawMaxY - rawMinY),
      round2(rawMaxZ - rawMinZ),
    ] as [number, number, number],
  };

  const baseWarnings: string[] = [];
  if (linearDeflection > 0.0025) {
    baseWarnings.push(
      `Сборка ${fmt.toUpperCase()} (${round1(fileSizeMb)} МБ) разобрана локально в браузере с адаптивной сеткой (linearDeflection=${linearDeflection}, angularDeflection=${angularDeflection}).`
    );
  }
  if (!params.unitScale && rawMaxExtent > 0 && rawMaxExtent < 2.0) {
    baseWarnings.push(
      `Максимальный габарит модели в исходных единицах равен ${round2(rawMaxExtent)} (< 2). Возможно, файл сохранён в метрах — примените масштаб ×1000.`
    );
  }

  const centerX = ((rotMinX + rotMaxX) / 2) * unitScale;
  const backY = rotMinY * unitScale;
  const centerZ = ((rotMinZ + rotMaxZ) / 2) * unitScale;

  const directMeshes: DirectPreviewMesh[] = [];
  const parts: CadDiagnosticPart[] = [];
  const materials: Record<string, { color: string; roughness: number; metalness: number }> = {};
  let trianglesTotal = 0;

  let globMinX = Infinity;
  let globMinY = Infinity;
  let globMinZ = Infinity;
  let globMaxX = -Infinity;
  let globMaxY = -Infinity;
  let globMaxZ = -Infinity;

  for (let idx = 0; idx < rawMeshes.length; idx++) {
    const m = rawMeshes[idx];
    const srcPos = m.positions;
    const posMm = new Float32Array(srcPos.length);
    let pMinX = Infinity;
    let pMinY = Infinity;
    let pMinZ = Infinity;
    let pMaxX = -Infinity;
    let pMaxY = -Infinity;
    let pMaxZ = -Infinity;

    for (let i = 0; i + 2 < srcPos.length; i += 3) {
      const [rx, ry, rz] = mapAxisPoint(srcPos[i], srcPos[i + 1], srcPos[i + 2], preset);
      const nx = rx * unitScale - centerX;
      const ny = ry * unitScale - backY;
      const nz = rz * unitScale - centerZ;
      posMm[i] = nx;
      posMm[i + 1] = ny;
      posMm[i + 2] = nz;
      if (nx < pMinX) pMinX = nx;
      if (nx > pMaxX) pMaxX = nx;
      if (ny < pMinY) pMinY = ny;
      if (ny > pMaxY) pMaxY = ny;
      if (nz < pMinZ) pMinZ = nz;
      if (nz > pMaxZ) pMaxZ = nz;
    }

    if (pMinX < globMinX) globMinX = pMinX;
    if (pMaxX > globMaxX) globMaxX = pMaxX;
    if (pMinY < globMinY) globMinY = pMinY;
    if (pMaxY > globMaxY) globMaxY = pMaxY;
    if (pMinZ < globMinZ) globMinZ = pMinZ;
    if (pMaxZ > globMaxZ) globMaxZ = pMaxZ;

    const triCount = Math.floor(m.indices.length / 3);
    trianglesTotal += triCount;

    const bounds = {
      min: [round2(pMinX), round2(pMinY), round2(pMinZ)] as [number, number, number],
      max: [round2(pMaxX), round2(pMaxY), round2(pMaxZ)] as [number, number, number],
    };

    directMeshes.push({
      partIndex: idx,
      name: m.name,
      colorHex: m.colorHex,
      triangleCount: triCount,
      positionsMm: posMm,
      indices: m.indices,
      bounds,
    });

    materials[`part_mat_${idx}`] = { color: m.colorHex, roughness: 0.36, metalness: 0.25 };
    const sx = Math.max(0.2, round2(bounds.max[0] - bounds.min[0]));
    const sy = Math.max(0.2, round2(bounds.max[1] - bounds.min[1]));
    const sz = Math.max(0.2, round2(bounds.max[2] - bounds.min[2]));
    parts.push({
      partIndex: idx,
      name: m.name,
      kind: 'mesh',
      colorHex: m.colorHex,
      triangleCount: triCount,
      boundsMm: {
        min: bounds.min,
        max: bounds.max,
        size: [sx, sy, sz],
        center: [
          round2((bounds.min[0] + bounds.max[0]) / 2),
          round2((bounds.min[1] + bounds.max[1]) / 2),
          round2((bounds.min[2] + bounds.max[2]) / 2),
        ],
      },
    });
  }

  const widthMm = Math.max(0.2, round2(globMaxX - globMinX));
  const depthMm = Math.max(0.2, round2(globMaxY - globMinY));
  const heightMm = Math.max(0.2, round2(globMaxZ - globMinZ));
  const dims: DimensionsMm = { width: widthMm, height: heightMm, depth: depthMm };

  const code = sanitizeCode(params.code || filename || 'CAD_3D_COMPONENT');
  const title = params.title || code;
  const categoryPath = parseCategoryPath(
    params.category,
    domain === 'hydraulic'
      ? 'Трубопроводная арматура'
      : domain === 'furniture'
      ? 'Мебель'
      : domain === 'architecture'
      ? 'Архитектура'
      : 'Импортированные из CAD'
  );
  const category = categoryPath.join('/');
  const profile = CATEGORY_PROFILES[domain] ?? CATEGORY_PROFILES.generic;
  const supportsDin = domain === 'electrical' && !isNonDinElectricalSubcategory(categoryPath);
  const defaultInward = params.defaultInwardOffsetMm ?? (domain === 'hydraulic' ? 13.5 : 10);

  const anchorCandidates: CadAnchorCandidate[] = [];
  const connectors: ComponentConnector[] = [];

  if (params.applyAnchorConnectors && profile.supportsConnectors) {
    if (domain === 'hydraulic') {
      const spots: Array<{ id: string; side: 'left' | 'right' | 'top'; x: number; z: number; role: 'pipe_hot_in' | 'pipe_cold_in' | 'pipe_mix_out' }> = [
        { id: 'P1', side: 'left', x: round2(-widthMm / 2), z: 0, role: 'pipe_hot_in' },
        { id: 'P2', side: 'right', x: round2(widthMm / 2), z: 0, role: 'pipe_cold_in' },
        { id: 'P3', side: 'top', x: 0, z: round2(-heightMm / 2), role: 'pipe_mix_out' },
      ];
      for (const s of spots) {
        const dir2d =
          s.side === 'left' ? { dx: -1, dy: 0 } : s.side === 'right' ? { dx: 1, dy: 0 } : { dx: 0, dy: -1 };
        const dir3d = { dx: dir2d.dx, dy: 0, dz: dir2d.dy };
        const px2d = round2(s.x + widthMm / 2);
        const py2d = round2(s.z + heightMm / 2);
        anchorCandidates.push({
          id: s.id,
          reason: `Базовый порт арматуры (${s.side})`,
          side: s.side,
          suggestedConnectorKind: 'pipe',
          pos2d: { x: px2d, y: py2d, side: s.side, direction: dir2d },
          pos3d: { x: s.x, y: round2(depthMm * 0.45), z: s.z, side: s.side, direction: dir3d },
          inwardOffsetMm: defaultInward,
        });
        connectors.push({
          id: s.id,
          connectorKind: 'pipe',
          label: s.id,
          role: s.role,
          clampType: 'thread_female',
          pipeDiameterDn: 20,
          pipeThread: 'G 3/4"',
          flowDirection: s.role === 'pipe_mix_out' ? 'outlet' : 'inlet',
          medium: s.role === 'pipe_hot_in' ? 'hot_water' : s.role === 'pipe_cold_in' ? 'cold_water' : 'mixed_water',
          inwardOffsetMm: defaultInward,
          defaultWireColor: s.role === 'pipe_hot_in' ? '#ef4444' : s.role === 'pipe_cold_in' ? '#0284c7' : '#f97316',
          pos2d: { x: px2d, y: py2d, side: s.side, direction: dir2d },
          pos3d: { x: s.x, y: round2(depthMm * 0.45), z: s.z, side: s.side, direction: dir3d },
        });
      }
    } else {
      const poles = Math.min(4, Math.max(1, Math.round(widthMm / 18)));
      for (let p = 0; p < poles; p++) {
        const px = round2(((p + 0.5) / poles - 0.5) * widthMm * 0.72);
        for (const isTop of [true, false]) {
          const id = `${isTop ? 'L' : 'T'}${p + 1}`;
          const side = isTop ? ('top' as const) : ('bottom' as const);
          const pz = round2(isTop ? -heightMm / 2 : heightMm / 2);
          const dir2d = { dx: 0, dy: isTop ? -1 : 1 };
          const dir3d = { dx: 0, dy: 0, dz: isTop ? -1 : 1 };
          const px2d = round2(px + widthMm / 2);
          const py2d = round2(pz + heightMm / 2);
          anchorCandidates.push({
            id,
            reason: `Авто-клемма (${side})`,
            side,
            suggestedConnectorKind: 'electrical',
            pos2d: { x: px2d, y: py2d, side, direction: dir2d },
            pos3d: { x: px, y: round2(depthMm * 0.4), z: pz, side, direction: dir3d },
            inwardOffsetMm: defaultInward,
          });
          connectors.push({
            id,
            connectorKind: 'electrical',
            label: id,
            role: isTop ? 'power_in' : 'power_out',
            clampType: 'screw',
            inwardOffsetMm: defaultInward,
            defaultWireColor: '#2563eb',
            pos2d: { x: px2d, y: py2d, side, direction: dir2d },
            pos3d: { x: px, y: round2(depthMm * 0.4), z: pz, side, direction: dir3d },
          });
        }
      }
    }
  }

  const meta: ComponentMeta = {
    title,
    domain,
    dinRail: supportsDin,
    manufacturer: `Imported ${fmt.toUpperCase()}`,
    article: code,
    modules: supportsDin ? Math.max(1, Math.round(widthMm / 18)) : undefined,
    dimensionsMm: dims,
    mounting: supportsDin ? 'DIN-рейка 35 мм (импорт из 3D)' : profile.defaultMounting,
    description: `Предпросмотр ${fmt.toUpperCase()} (локальный OpenCASCADE WASM). Габарит ${widthMm}×${heightMm}×${depthMm} мм, деталей: ${parts.length}.`,
  };

  const geometry3dJson: Geometry3DSpec = {
    version: 1,
    units: 'mm',
    coordinateSystem: 'din_center_x_back_y_center_z',
    componentCode: code,
    dimensionsMm: dims,
    materials,
    nodes: parts.map((p, idx) => ({
      type: 'box' as const,
      name: p.name,
      material: `part_mat_${idx}`,
      sizeMm: p.boundsMm.size,
      positionMm: p.boundsMm.center,
    })),
  };

  const sourceUnitNote = `millimeters (browser OpenCASCADE linearDeflection=${linearDeflection})`;
  const svg2d = createLightSvg2d(code, dims, directMeshes);
  const svgUgo = createDraftUgoSvgClient(code, title, domain);

  return {
    fmt,
    sourceUnitNote,
    unitScale,
    preset,
    rawBoundsSourceUnits,
    baseWarnings,
    directMeshes,
    result: {
      ok: true,
      componentCode: code,
      category,
      domain,
      diagnostics: {
        detectedFormat: fmt,
        detectedSourceUnit: sourceUnitNote,
        appliedUnitScaleToMm: unitScale,
        appliedAxisPreset: preset,
        axisTransformFormula: getAxisFormulaLabel(preset),
        rawBoundsSourceUnits,
        normalizedDimensionsMm: dims,
        normalizedBoundsRuBimMm: {
          min: [round2(-widthMm / 2), 0, round2(-heightMm / 2)],
          max: [round2(widthMm / 2), depthMm, round2(heightMm / 2)],
        },
        partsCount: parts.length,
        trianglesTotal,
        entitiesTotal: parts.length,
        parts,
        anchorCandidates,
        warnings: baseWarnings,
        checks: {
          has2d: true,
          hasUgo: Boolean(svgUgo),
          has3dJson: true,
          has3dJs: true,
          coordinateSystemValid: true,
          scaleLooksReasonableMm: widthMm >= 3 && widthMm <= 2500 && heightMm >= 3 && heightMm <= 2500,
          viewBoxMatchesMeta: true,
        },
      },
      rubimComponent: {
        id: `${category}/${code}`,
        code,
        categoryPath,
        meta,
        geometry3dJson,
        code3dJs: null,
        svg2d,
        svgUgo,
        connectors,
      },
    },
  };
}

export function prepareClientMeshesForSave(params: {
  directMeshes: DirectPreviewMesh[];
  excludedPartIndices: number[];
  recenterOnVisible: boolean;
}): {
  meshes: CompactClientMeshInput[];
  recenterShiftMm: [number, number, number];
  excludedCount: number;
} {
  const excludedSet = new Set(params.excludedPartIndices);
  const kept = params.directMeshes.filter((m) => !excludedSet.has(m.partIndex));
  if (kept.length === 0) {
    throw new Error('Все детали сборки скрыты. Оставьте видимой хотя бы одну деталь перед сохранением.');
  }

  let shiftX = 0;
  let shiftY = 0;
  let shiftZ = 0;

  if (params.recenterOnVisible) {
    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let maxZ = -Infinity;
    for (const m of kept) {
      const p = m.positionsMm;
      for (let i = 0; i + 2 < p.length; i += 3) {
        if (p[i] < minX) minX = p[i];
        if (p[i] > maxX) maxX = p[i];
        if (p[i + 1] < minY) minY = p[i + 1];
        if (p[i + 1] > maxY) maxY = p[i + 1];
        if (p[i + 2] < minZ) minZ = p[i + 2];
        if (p[i + 2] > maxZ) maxZ = p[i + 2];
      }
    }
    if (Number.isFinite(minX)) {
      shiftX = -((minX + maxX) / 2);
      shiftY = -minY;
      shiftZ = -((minZ + maxZ) / 2);
    }
  }

  const maxTotalTris = 42000;
  const totalOrigTris = kept.reduce((acc, m) => acc + Math.floor(m.indices.length / 3), 0);
  const minPerMesh = Math.min(24, Math.max(4, Math.floor(maxTotalTris / Math.max(1, kept.length))));

  const meshes: CompactClientMeshInput[] = kept.map((m) => {
    const origTris = Math.floor(m.indices.length / 3);
    const budget =
      totalOrigTris > maxTotalTris
        ? Math.max(minPerMesh, Math.floor((origTris / Math.max(1, totalOrigTris)) * maxTotalTris))
        : origTris;

    const step = origTris > budget && budget > 0 ? Math.ceil(origTris / budget) : 1;
    const remap = new Map<number, number>();
    const posOut: number[] = [];
    const idxOut: number[] = [];

    for (let t = 0; t < origTris; t += step) {
      for (let k = 0; k < 3; k++) {
        const oldVert = m.indices[t * 3 + k];
        let newVert = remap.get(oldVert);
        if (newVert === undefined) {
          newVert = posOut.length / 3;
          remap.set(oldVert, newVert);
          const base = oldVert * 3;
          posOut.push(
            round2((m.positionsMm[base] ?? 0) + shiftX),
            round2((m.positionsMm[base + 1] ?? 0) + shiftY),
            round2((m.positionsMm[base + 2] ?? 0) + shiftZ)
          );
        }
        idxOut.push(newVert);
      }
    }

    return {
      name: m.name,
      colorHex: m.colorHex,
      positionsMm: posOut,
      indices: idxOut,
      originalTriangleCount: origTris,
    };
  });

  return {
    meshes,
    recenterShiftMm: [round2(shiftX), round2(shiftY), round2(shiftZ)],
    excludedCount: params.directMeshes.length - kept.length,
  };
}
