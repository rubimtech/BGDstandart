import type {
  ComponentConnector,
  ComponentDomain,
  ComponentMeta,
  ConnectorRole,
  ConnectorSide,
  ConnectorSide2D,
  DimensionsMm,
  Geometry3DSpec,
  LibraryComponent,
  LibraryScanResult,
  Material3DDef,
  Primitive3DNode,
} from './library-types';
import {
  appendRevitSyncLog,
  getDb,
  persistComponentToDiskFolder,
  readLibraryFromDb,
  upsertComponentRow,
} from './library-db';
import { createDefault3DJsonFromDimensions } from './geometry3d-builder';
import { extractParametricSpecFromMeshes, type ExtractableMeshPart } from './cad-feature-extractor';
import { flexConnectorsForDimensions, flexGeometry3DSpec } from './parametric-flex';
import { buildMesh3dJs, createDraftUgoSvg, projectMeshesToSvg2d } from './cad-converter';
import { inferComponentDomain, syncConnectorsLayerInSvg } from './connectors-utils';

export type RevitSyncGeometryPolicy = 'auto' | 'flex_dimensions' | 'replace_geometry';

export interface RevitExtractedParameter {
  name: string;
  valueType: 'length_mm' | 'angle_deg' | 'integer' | 'text' | 'boolean';
  value: string | number | boolean;
  isInstance?: boolean;
}

export interface RevitExtractedExtrusion {
  name?: string;
  extrudeAxis?: 'x' | 'y' | 'z';
  widthMm: number;
  positionMm: [number, number, number];
  points: [number, number][];
  holes?: [number, number][][];
  materialName?: string;
  colorHex?: string;
}

export interface RevitExtractedMesh {
  name: string;
  colorHex?: string;
  positionsMm: number[];
  indices: number[];
}

export interface RevitExtractedConnectorInput {
  id: string;
  label?: string;
  connectorKind?: 'electrical' | 'pipe';
  role?: ConnectorRole | string;
  clampType?: string;
  pipeDiameterDn?: number;
  pipeThread?: string;
  flowDirection?: 'inlet' | 'outlet' | 'bidirectional';
  medium?: 'hot_water' | 'cold_water' | 'mixed_water' | 'glycol' | 'universal';
  inwardOffsetMm?: number;
  pos3d: {
    x: number;
    y: number;
    z: number;
    side?: ConnectorSide;
    direction?: { dx: number; dy: number; dz: number };
  };
  pos2d?: {
    x: number;
    y: number;
    side?: ConnectorSide2D;
    direction?: { dx: number; dy: number };
  };
}

export interface RevitReverseSyncItem {
  componentId?: string;
  code: string;
  category?: string;
  categoryPath?: string[];
  domain?: ComponentDomain;
  familyName?: string;
  revitCategory?: string;
  activeTypeName?: string;
  revitVersion?: string;
  geometryPolicy?: RevitSyncGeometryPolicy;
  replaceConnectors?: boolean;
  meta?: Partial<ComponentMeta>;
  dimensionsMm?: Partial<DimensionsMm>;
  parameters?: RevitExtractedParameter[];
  connectors?: RevitExtractedConnectorInput[];
  extrusions?: RevitExtractedExtrusion[];
  meshes?: RevitExtractedMesh[];
}

export interface RevitSyncItemResult {
  componentId: string;
  code: string;
  categoryPath: string[];
  action: 'created' | 'updated';
  appliedGeometryMode: 'flex_dimensions' | 'replace_geometry' | 'created_from_revit';
  dimensionsMm: DimensionsMm;
  connectorsCount: number;
  nodesCount: number;
  changes: string[];
  warnings: string[];
}

export interface RevitReverseSyncBatchResult {
  ok: true;
  syncedCount: number;
  createdCount: number;
  updatedCount: number;
  results: RevitSyncItemResult[];
  library: LibraryScanResult;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function sanitizeCode(raw: string, fallback = 'REVIT_FAMILY'): string {
  const cleaned = raw
    .replace(/\.rfa$/i, '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

function findExistingComponent(
  components: LibraryComponent[],
  item: RevitReverseSyncItem
): LibraryComponent | undefined {
  if (item.componentId) {
    const byId = components.find((c) => c.id === item.componentId);
    if (byId) return byId;
  }
  const code = sanitizeCode(item.code);
  return (
    components.find((c) => c.code.toLowerCase() === code.toLowerCase()) ??
    components.find((c) => c.code.toLowerCase() === item.code.trim().toLowerCase())
  );
}

function inferSide3DFromDir(dx: number, dy: number, dz: number): ConnectorSide {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  const az = Math.abs(dz);
  if (ax >= ay && ax >= az) return dx >= 0 ? 'right' : 'left';
  if (az >= ax && az >= ay) return dz <= 0 ? 'top' : 'bottom';
  return dy >= 0 ? 'front' : 'back';
}

function inferSide2DFrom3D(side3d: ConnectorSide, dx: number, dz: number): ConnectorSide2D {
  if (side3d === 'top' || side3d === 'bottom' || side3d === 'left' || side3d === 'right') {
    return side3d;
  }
  if (Math.abs(dx) >= Math.abs(dz)) return dx >= 0 ? 'right' : 'left';
  return dz <= 0 ? 'top' : 'bottom';
}

function defaultDir3DForSide(side: ConnectorSide): { dx: number; dy: number; dz: number } {
  switch (side) {
    case 'left':
      return { dx: -1, dy: 0, dz: 0 };
    case 'right':
      return { dx: 1, dy: 0, dz: 0 };
    case 'top':
      return { dx: 0, dy: 0, dz: -1 };
    case 'bottom':
      return { dx: 0, dy: 0, dz: 1 };
    case 'front':
      return { dx: 0, dy: 1, dz: 0 };
    case 'back':
      return { dx: 0, dy: -1, dz: 0 };
  }
}

function project3DTo2D(
  pos3d: { x: number; y: number; z: number; side: ConnectorSide; direction: { dx: number; dy: number; dz: number } },
  dims: DimensionsMm
): ComponentConnector['pos2d'] {
  const x2d = round2(Math.max(0, Math.min(dims.width, pos3d.x + dims.width / 2)));
  const y2d = round2(Math.max(0, Math.min(dims.height, pos3d.z + dims.height / 2)));
  const side2d = inferSide2DFrom3D(pos3d.side, pos3d.direction.dx, pos3d.direction.dz);
  const len2 = Math.hypot(pos3d.direction.dx, pos3d.direction.dz);
  const direction2d =
    len2 > 0.05
      ? { dx: round2(pos3d.direction.dx / len2), dy: round2(pos3d.direction.dz / len2) }
      : side2d === 'left'
      ? { dx: -1, dy: 0 }
      : side2d === 'right'
      ? { dx: 1, dy: 0 }
      : side2d === 'bottom'
      ? { dx: 0, dy: 1 }
      : { dx: 0, dy: -1 };
  return { x: x2d, y: y2d, side: side2d, direction: direction2d };
}

function computeExtractedBounds(
  meshes: RevitExtractedMesh[],
  extrusions: RevitExtractedExtrusion[],
  connectors: RevitExtractedConnectorInput[]
): {
  hasGeometryBounds: boolean;
  min: [number, number, number];
  max: [number, number, number];
} {
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  const expand = (x: number, y: number, z: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  };

  for (const m of meshes) {
    for (let i = 0; i + 2 < m.positionsMm.length; i += 3) {
      expand(m.positionsMm[i], m.positionsMm[i + 1], m.positionsMm[i + 2]);
    }
  }

  for (const ext of extrusions) {
    const axis = ext.extrudeAxis ?? 'y';
    const [px, py, pz] = ext.positionMm ?? [0, 0, 0];
    const hw = (ext.widthMm ?? 10) / 2;
    for (const [u, v] of ext.points ?? []) {
      if (axis === 'x') {
        expand(px - hw, py + v, pz + u);
        expand(px + hw, py + v, pz + u);
      } else if (axis === 'y') {
        expand(px + u, py - hw, pz + v);
        expand(px + u, py + hw, pz + v);
      } else {
        expand(px + u, py + v, pz - hw);
        expand(px + u, py + v, pz + hw);
      }
    }
  }

  const hasGeometryBounds = Number.isFinite(minX) && Number.isFinite(maxX);
  if (!hasGeometryBounds) {
    for (const c of connectors) {
      if (c.pos3d) expand(c.pos3d.x, c.pos3d.y, c.pos3d.z);
    }
  }

  if (!Number.isFinite(minX)) {
    return { hasGeometryBounds: false, min: [-18, 0, -42.5], max: [18, 67.5, 42.5] };
  }

  return {
    hasGeometryBounds,
    min: [minX, minY, minZ],
    max: [maxX, maxY, maxZ],
  };
}

function buildExtrudeNodesFromRevit(
  extrusions: RevitExtractedExtrusion[],
  materials: Record<string, Material3DDef>
): Primitive3DNode[] {
  const nodes: Primitive3DNode[] = [];
  extrusions.forEach((ext, idx) => {
    if (!Array.isArray(ext.points) || ext.points.length < 3) return;
    const matKey = ext.materialName ? `revit_${sanitizeCode(ext.materialName, `mat_${idx}`)}` : `revit_mat_${idx}`;
    if (!materials[matKey]) {
      materials[matKey] = {
        color: ext.colorHex || '#cbd5e1',
        roughness: 0.42,
        metalness: 0.2,
      };
    }
    nodes.push({
      type: 'extrudeProfile',
      name: ext.name || `Revit_Extrusion_${idx + 1}`,
      material: matKey,
      extrudeAxis: ext.extrudeAxis ?? 'y',
      points: ext.points.map(([u, v]) => [round2(u), round2(v)]),
      holes: ext.holes?.map((h) => h.map(([u, v]) => [round2(u), round2(v)])),
      widthMm: round2(Math.max(0.85, ext.widthMm || 10)),
      positionMm: [
        round2(ext.positionMm?.[0] ?? 0),
        round2(ext.positionMm?.[1] ?? 0),
        round2(ext.positionMm?.[2] ?? 0),
      ],
      castShadow: true,
      receiveShadow: true,
    });
  });
  return nodes;
}

function sanitizeRole(raw: string | undefined, kind: 'electrical' | 'pipe', idx: number): ConnectorRole {
  const allowed: ConnectorRole[] = [
    'power_in',
    'power_out',
    'neutral',
    'pe',
    'control',
    'universal',
    'pipe_hot_in',
    'pipe_cold_in',
    'pipe_mix_out',
    'pipe_supply',
    'pipe_return',
    'pipe_drain',
  ];
  if (raw && (allowed as string[]).includes(raw)) return raw as ConnectorRole;
  if (kind === 'pipe') {
    if (idx === 0) return 'pipe_supply';
    if (idx === 1) return 'pipe_return';
    return 'pipe_mix_out';
  }
  return idx % 2 === 0 ? 'power_in' : 'power_out';
}

function mergeConnectors(
  existingConnectors: ComponentConnector[],
  incomingRaw: RevitExtractedConnectorInput[],
  dims: DimensionsMm,
  domain: ComponentDomain,
  shift: [number, number, number],
  defaultInwardMm: number,
  changes: string[]
): ComponentConnector[] {
  const usedExistingIds = new Set<string>();

  const findMatch = (inc: RevitExtractedConnectorInput, shiftedPos: { x: number; y: number; z: number }): ComponentConnector | undefined => {
    const byId = existingConnectors.find(
      (c) => !usedExistingIds.has(c.id) && c.id.toLowerCase() === inc.id.toLowerCase()
    );
    if (byId) return byId;

    if (inc.label) {
      const byLabel = existingConnectors.find(
        (c) => !usedExistingIds.has(c.id) && c.label.toLowerCase() === inc.label!.toLowerCase()
      );
      if (byLabel) return byLabel;
    }

    const kind = inc.connectorKind ?? (domain === 'hydraulic' ? 'pipe' : 'electrical');
    let best: ComponentConnector | undefined;
    let bestDist = 8.0; // within 8 mm tolerance
    for (const c of existingConnectors) {
      if (usedExistingIds.has(c.id)) continue;
      const cKind = c.connectorKind ?? (c.role.startsWith('pipe_') ? 'pipe' : 'electrical');
      if (cKind !== kind) continue;
      const d = Math.hypot(
        c.pos3d.x - shiftedPos.x,
        c.pos3d.y - shiftedPos.y,
        c.pos3d.z - shiftedPos.z
      );
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    return best;
  };

  const result: ComponentConnector[] = [];
  const seenIds = new Set<string>();

  incomingRaw.forEach((inc, idx) => {
    const sx = round2((inc.pos3d?.x ?? 0) + shift[0]);
    const sy = round2((inc.pos3d?.y ?? 0) + shift[1]);
    const sz = round2((inc.pos3d?.z ?? 0) + shift[2]);

    const rawDir = inc.pos3d?.direction;
    const dirLen = rawDir ? Math.hypot(rawDir.dx, rawDir.dy, rawDir.dz) : 0;
    const normDir =
      dirLen > 0.05 && rawDir
        ? {
            dx: round2(rawDir.dx / dirLen),
            dy: round2(rawDir.dy / dirLen),
            dz: round2(rawDir.dz / dirLen),
          }
        : defaultDir3DForSide(inc.pos3d?.side ?? 'top');

    const side3d = inc.pos3d?.side ?? inferSide3DFromDir(normDir.dx, normDir.dy, normDir.dz);
    const kind = inc.connectorKind ?? (domain === 'hydraulic' ? 'pipe' : 'electrical');
    const matched = findMatch(inc, { x: sx, y: sy, z: sz });
    if (matched) usedExistingIds.add(matched.id);

    let finalId = (inc.id || matched?.id || `CONN_${idx + 1}`).trim();
    if (seenIds.has(finalId)) finalId = `${finalId}_${idx + 1}`;
    seenIds.add(finalId);

    const pos3d: ComponentConnector['pos3d'] = {
      x: sx,
      y: sy,
      z: sz,
      side: side3d,
      direction: normDir,
    };

    const pos2d: ComponentConnector['pos2d'] = inc.pos2d
      ? {
          x: round2(inc.pos2d.x),
          y: round2(inc.pos2d.y),
          side: inc.pos2d.side ?? inferSide2DFrom3D(side3d, normDir.dx, normDir.dz),
          direction: inc.pos2d.direction ?? project3DTo2D(pos3d, dims).direction,
        }
      : project3DTo2D(pos3d, dims);

    const inward = round2(
      inc.inwardOffsetMm !== undefined && Number.isFinite(inc.inwardOffsetMm)
        ? inc.inwardOffsetMm
        : matched?.inwardOffsetMm ?? defaultInwardMm
    );

    const merged: ComponentConnector = {
      id: finalId,
      connectorKind: kind,
      label: inc.label?.trim() || matched?.label || finalId,
      terminalGroup: matched?.terminalGroup,
      role: sanitizeRole(inc.role ?? matched?.role, kind, idx),
      clampType: (inc.clampType as ComponentConnector['clampType']) ?? matched?.clampType ?? (kind === 'pipe' ? 'thread_female' : 'screw'),
      wireSectionMinMm2: matched?.wireSectionMinMm2,
      wireSectionMaxMm2: matched?.wireSectionMaxMm2,
      torqueNm: matched?.torqueNm,
      defaultWireColor:
        matched?.defaultWireColor ??
        (kind === 'pipe' ? (idx === 0 ? '#ef4444' : idx === 1 ? '#0284c7' : '#f97316') : '#2563eb'),
      pipeDiameterDn:
        kind === 'pipe'
          ? inc.pipeDiameterDn ?? matched?.pipeDiameterDn ?? 20
          : undefined,
      pipeThread: kind === 'pipe' ? inc.pipeThread ?? matched?.pipeThread : undefined,
      flowDirection:
        kind === 'pipe' ? inc.flowDirection ?? matched?.flowDirection ?? 'bidirectional' : undefined,
      medium: kind === 'pipe' ? inc.medium ?? matched?.medium ?? 'universal' : undefined,
      inwardOffsetMm: inward,
      pos2d,
      pos3d,
    };

    if (matched) {
      const moved =
        Math.hypot(matched.pos3d.x - pos3d.x, matched.pos3d.y - pos3d.y, matched.pos3d.z - pos3d.z) > 0.3;
      const inwardChanged = Math.abs((matched.inwardOffsetMm ?? 0) - inward) > 0.1;
      const dnChanged =
        kind === 'pipe' &&
        matched.pipeDiameterDn !== undefined &&
        merged.pipeDiameterDn !== undefined &&
        matched.pipeDiameterDn !== merged.pipeDiameterDn;

      const sub: string[] = [];
      if (moved) {
        sub.push(
          `коорд. (${matched.pos3d.x}, ${matched.pos3d.y}, ${matched.pos3d.z}) → (${pos3d.x}, ${pos3d.y}, ${pos3d.z})`
        );
      }
      if (inwardChanged) {
        sub.push(`inwardOffsetMm ${matched.inwardOffsetMm ?? 0} → ${inward} мм`);
      }
      if (dnChanged) {
        sub.push(`DN${matched.pipeDiameterDn} → DN${merged.pipeDiameterDn}`);
      }
      if (sub.length > 0) {
        changes.push(`Коннектор ${merged.label}: ${sub.join(', ')}`);
      }
    } else {
      changes.push(
        `Добавлен коннектор ${merged.label} (${pos3d.x}, ${pos3d.y}, ${pos3d.z} мм, inward ${inward} мм)`
      );
    }

    result.push(merged);
  });

  for (const oldConn of existingConnectors) {
    if (!usedExistingIds.has(oldConn.id)) {
      changes.push(`Удалён коннектор ${oldConn.label} (отсутствует в семействе Revit)`);
    }
  }

  return result;
}

function applyRevitParametersToMetaAndSchema(
  meta: ComponentMeta,
  geoJson: Geometry3DSpec | null,
  params: RevitExtractedParameter[] | undefined,
  changes: string[]
): { meta: ComponentMeta; geoJson: Geometry3DSpec | null } {
  if (!params || params.length === 0) return { meta, geoJson };

  const nextMeta: ComponentMeta = { ...meta };
  const paramMap = new Map<string, RevitExtractedParameter>();
  for (const p of params) {
    if (p.name) paramMap.set(p.name, p);
  }

  const readStr = (name: string) => {
    const p = paramMap.get(name);
    return p && typeof p.value === 'string' && p.value.trim() ? p.value.trim() : undefined;
  };
  const readNum = (name: string) => {
    const p = paramMap.get(name);
    if (!p) return undefined;
    const n = Number(p.value);
    return Number.isFinite(n) ? n : undefined;
  };
  const readBool = (name: string) => {
    const p = paramMap.get(name);
    if (!p) return undefined;
    if (typeof p.value === 'boolean') return p.value;
    if (typeof p.value === 'number') return p.value !== 0;
    return undefined;
  };

  const maybeUpdateMetaStr = (
    key: 'title' | 'manufacturer' | 'article' | 'poles' | 'ratedCurrent' | 'voltage' | 'breakingCapacity',
    paramName: string
  ) => {
    const val = readStr(paramName);
    if (val !== undefined && val !== nextMeta[key]) {
      changes.push(`Параметр ${paramName}: "${nextMeta[key] ?? ''}" → "${val}"`);
      nextMeta[key] = val;
    }
  };

  maybeUpdateMetaStr('title', 'RuBIM_Title');
  maybeUpdateMetaStr('manufacturer', 'RuBIM_Manufacturer');
  maybeUpdateMetaStr('article', 'RuBIM_Article');
  maybeUpdateMetaStr('poles', 'RuBIM_Poles');
  maybeUpdateMetaStr('ratedCurrent', 'RuBIM_RatedCurrent');
  maybeUpdateMetaStr('voltage', 'RuBIM_Voltage');
  maybeUpdateMetaStr('breakingCapacity', 'RuBIM_BreakingCapacity');

  const modules = readNum('RuBIM_Modules');
  if (modules !== undefined && modules > 0 && modules !== nextMeta.modules) {
    changes.push(`Параметр RuBIM_Modules: ${nextMeta.modules ?? '-'} → ${Math.round(modules)}`);
    nextMeta.modules = Math.round(modules);
  }
  const dinRail = readBool('RuBIM_DIN_Rail');
  if (dinRail !== undefined && dinRail !== nextMeta.dinRail) {
    nextMeta.dinRail = dinRail;
  }

  const dn = readNum('RuBIM_DN');
  const inwardDefault = readNum('RuBIM_InwardOffset_mm');
  const mixPos = readNum('RuBIM_MixPosition');
  const portMode = readStr('RuBIM_PortMode');
  if (nextMeta.parametricSpec && (dn !== undefined || inwardDefault !== undefined || mixPos !== undefined || portMode)) {
    nextMeta.parametricSpec = {
      ...nextMeta.parametricSpec,
      defaultDn: dn !== undefined ? Math.round(dn) : nextMeta.parametricSpec.defaultDn,
      defaultInwardOffsetMm:
        inwardDefault !== undefined ? round2(inwardDefault) : nextMeta.parametricSpec.defaultInwardOffsetMm,
      defaultMixPosition:
        mixPos !== undefined ? Math.round(mixPos) : nextMeta.parametricSpec.defaultMixPosition,
      defaultPortMode:
        portMode === 'T' || portMode === 'L' ? portMode : nextMeta.parametricSpec.defaultPortMode,
    };
  }

  if (geoJson?.parametricSchema) {
    const updatedParams = geoJson.parametricSchema.parameters.map((def) => {
      const inc = paramMap.get(def.name);
      if (!inc) return def;
      const nextVal =
        def.valueType === 'text' ? String(inc.value) : Number(inc.value);
      if (
        (typeof nextVal === 'number' && !Number.isFinite(nextVal)) ||
        nextVal === def.defaultValue
      ) {
        return def;
      }
      changes.push(`Параметр ${def.name}: ${def.defaultValue} → ${nextVal}`);
      return { ...def, defaultValue: nextVal };
    });

    const existingNames = new Set(updatedParams.map((p) => p.name));
    for (const p of params) {
      if (existingNames.has(p.name)) continue;
      if (
        p.name.startsWith('RuBIM_') &&
        !['RuBIM_Code', 'RuBIM_Domain', 'RuBIM_Title', 'RuBIM_Manufacturer', 'RuBIM_Article'].includes(p.name)
      ) {
        continue;
      }
      if (p.valueType === 'boolean') continue;
      updatedParams.push({
        name: p.name,
        label: p.name,
        valueType: p.valueType,
        defaultValue: typeof p.value === 'boolean' ? (p.value ? 1 : 0) : p.value,
        isInstance: p.isInstance,
        role: p.valueType === 'length_mm' ? 'part_dimension' : 'overall_dimension',
      });
    }

    return {
      meta: nextMeta,
      geoJson: {
        ...geoJson,
        parametricSchema: {
          ...geoJson.parametricSchema,
          parameters: updatedParams,
        },
      },
    };
  }

  return { meta: nextMeta, geoJson };
}

export async function syncRevitItemsToLibrary(
  items: RevitReverseSyncItem[]
): Promise<RevitReverseSyncBatchResult> {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Передайте массив items (не менее 1 семейства Revit для синхронизации).');
  }

  const currentLib = readLibraryFromDb();
  const db = getDb();
  const results: RevitSyncItemResult[] = [];
  let createdCount = 0;
  let updatedCount = 0;

  for (const rawItem of items) {
    if (!rawItem || !rawItem.code?.trim()) {
      throw new Error('Для каждого элемента обратной синхронизации требуется непустое поле code.');
    }

    const existing = findExistingComponent(currentLib.components, rawItem);
    const code = existing?.code ?? sanitizeCode(rawItem.code);
    const domain: ComponentDomain =
      rawItem.domain ??
      (rawItem.revitCategory?.toLowerCase().includes('pipe') ||
      rawItem.revitCategory?.toLowerCase().includes('арматур') ||
      rawItem.revitCategory?.toLowerCase().includes('труб')
        ? 'hydraulic'
        : existing
        ? inferComponentDomain(existing)
        : 'electrical');

    const categoryPath =
      rawItem.categoryPath && rawItem.categoryPath.length > 0
        ? rawItem.categoryPath.map((s) => s.trim()).filter(Boolean)
        : rawItem.category?.trim()
        ? [rawItem.category.trim()]
        : existing?.categoryPath ?? [
            domain === 'hydraulic' ? 'Трубопроводная арматура' : 'Синхронизировано из Revit',
          ];

    const compId = existing?.id ?? `${categoryPath.join('/')}/${code}`;
    const changes: string[] = [];
    const warnings: string[] = [];

    const meshesRaw = rawItem.meshes ?? [];
    const extrusionsRaw = rawItem.extrusions ?? [];
    const connectorsRaw = rawItem.connectors ?? [];

    const bounds = computeExtractedBounds(meshesRaw, extrusionsRaw, connectorsRaw);
    const boundsSize: DimensionsMm = {
      width: round2(Math.max(1, bounds.max[0] - bounds.min[0])),
      height: round2(Math.max(1, bounds.max[2] - bounds.min[2])),
      depth: round2(Math.max(1, bounds.max[1] - bounds.min[1])),
    };

    // Определяем политику обновления геометрии
    const requestedPolicy: RevitSyncGeometryPolicy = rawItem.geometryPolicy ?? 'auto';
    let effectiveMode: 'flex_dimensions' | 'replace_geometry' | 'created_from_revit';
    if (!existing) {
      effectiveMode = 'created_from_revit';
    } else if (requestedPolicy === 'replace_geometry') {
      effectiveMode = 'replace_geometry';
    } else if (requestedPolicy === 'flex_dimensions') {
      effectiveMode = 'flex_dimensions';
    } else {
      // auto: если у существующего есть 3d.json — сохраняем параметрический граф через flex, иначе строим заново
      effectiveMode = existing.geometry3dJson ? 'flex_dimensions' : 'replace_geometry';
    }

    // Нормализация координат в канон RuBIM: X [-W/2..+W/2], Y [0..D], Z [-H/2..+H/2]
    let shift: [number, number, number] = [0, 0, 0];
    if (bounds.hasGeometryBounds) {
      const cx = (bounds.min[0] + bounds.max[0]) * 0.5;
      const cz = (bounds.min[2] + bounds.max[2]) * 0.5;
      const minY = bounds.min[1];
      if (
        effectiveMode !== 'flex_dimensions' ||
        Math.abs(cx) > 0.6 ||
        Math.abs(cz) > 0.6 ||
        Math.abs(minY) > 0.6
      ) {
        shift = [round2(-cx), round2(-minY), round2(-cz)];
      }
    }

    const oldDims = existing?.meta?.dimensionsMm ?? existing?.geometry3dJson?.dimensionsMm;
    const explicitW = rawItem.dimensionsMm?.width;
    const explicitH = rawItem.dimensionsMm?.height;
    const explicitD = rawItem.dimensionsMm?.depth;

    const targetDims: DimensionsMm = {
      width: round2(
        Math.max(
          1,
          effectiveMode === 'replace_geometry'
            ? bounds.hasGeometryBounds
              ? boundsSize.width
              : explicitW ?? oldDims?.width ?? 36
            : explicitW && explicitW > 0.5
            ? explicitW
            : bounds.hasGeometryBounds
            ? boundsSize.width
            : oldDims?.width ?? 36
        )
      ),
      height: round2(
        Math.max(
          1,
          effectiveMode === 'replace_geometry'
            ? bounds.hasGeometryBounds
              ? boundsSize.height
              : explicitH ?? oldDims?.height ?? 85
            : explicitH && explicitH > 0.5
            ? explicitH
            : bounds.hasGeometryBounds
            ? boundsSize.height
            : oldDims?.height ?? 85
        )
      ),
      depth: round2(
        Math.max(
          1,
          effectiveMode === 'replace_geometry'
            ? bounds.hasGeometryBounds
              ? boundsSize.depth
              : explicitD ?? oldDims?.depth ?? 67.5
            : explicitD && explicitD > 0.5
            ? explicitD
            : bounds.hasGeometryBounds
            ? boundsSize.depth
            : oldDims?.depth ?? 67.5
        )
      ),
    };

    if (oldDims) {
      const changedW = Math.abs(oldDims.width - targetDims.width) > 0.25;
      const changedH = Math.abs(oldDims.height - targetDims.height) > 0.25;
      const changedD = Math.abs(oldDims.depth - targetDims.depth) > 0.25;
      if (changedW || changedH || changedD) {
        changes.push(
          `Габариты: ${oldDims.width}×${oldDims.height}×${oldDims.depth} → ${targetDims.width}×${targetDims.height}×${targetDims.depth} мм`
        );
      }
    } else {
      changes.push(
        `Создан компонент из Revit (${targetDims.width}×${targetDims.height}×${targetDims.depth} мм)`
      );
    }

    // Применяем сдвиг нормализации к сеткам и выдавливаниям
    const shiftedMeshes: ExtractableMeshPart[] = meshesRaw.map((m, idx) => {
      const posMm: number[] = new Array(m.positionsMm.length);
      let pMinX = Infinity;
      let pMinY = Infinity;
      let pMinZ = Infinity;
      let pMaxX = -Infinity;
      let pMaxY = -Infinity;
      let pMaxZ = -Infinity;

      for (let i = 0; i + 2 < m.positionsMm.length; i += 3) {
        const nx = round2(m.positionsMm[i] + shift[0]);
        const ny = round2(m.positionsMm[i + 1] + shift[1]);
        const nz = round2(m.positionsMm[i + 2] + shift[2]);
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

      return {
        name: m.name || `Revit_Solid_${idx + 1}`,
        colorHex: m.colorHex || '#cbd5e1',
        materialKey: `revit_mat_${idx}`,
        positionsMm: posMm,
        indices:
          Array.isArray(m.indices) && m.indices.length > 0
            ? m.indices
            : Array.from({ length: Math.floor(posMm.length / 3) }, (_, k) => k),
        bounds: {
          min: [
            Number.isFinite(pMinX) ? round2(pMinX) : 0,
            Number.isFinite(pMinY) ? round2(pMinY) : 0,
            Number.isFinite(pMinZ) ? round2(pMinZ) : 0,
          ],
          max: [
            Number.isFinite(pMaxX) ? round2(pMaxX) : 0,
            Number.isFinite(pMaxY) ? round2(pMaxY) : 0,
            Number.isFinite(pMaxZ) ? round2(pMaxZ) : 0,
          ],
        },
      };
    });

    const shiftedExtrusions: RevitExtractedExtrusion[] = extrusionsRaw.map((ext) => ({
      ...ext,
      positionMm: [
        round2((ext.positionMm?.[0] ?? 0) + shift[0]),
        round2((ext.positionMm?.[1] ?? 0) + shift[1]),
        round2((ext.positionMm?.[2] ?? 0) + shift[2]),
      ],
    }));

    // Сборка геометрии
    let nextGeo3d: Geometry3DSpec;
    let nextCode3dJs: string | null = existing?.code3dContent ?? null;
    let nextSvg2d: string | null = existing?.svgContent ?? null;
    let nextSvgUgo: string | null = existing?.ugoSvgContent ?? null;

    if (effectiveMode === 'flex_dimensions' && existing?.geometry3dJson) {
      nextGeo3d = flexGeometry3DSpec(existing.geometry3dJson, {
        widthMm: targetDims.width,
        heightMm: targetDims.height,
        depthMm: targetDims.depth,
      });
      nextGeo3d.componentCode = code;
    } else {
      const materials: Record<string, Material3DDef> = {};
      if (shiftedMeshes.length > 0) {
        shiftedMeshes.forEach((m) => {
          materials[m.materialKey] = {
            color: m.colorHex,
            roughness: 0.38,
            metalness: 0.22,
          };
        });
        const extracted = extractParametricSpecFromMeshes(
          shiftedMeshes,
          targetDims,
          domain,
          domain === 'hydraulic' ? 13.5 : 10
        );
        const directExtrudeNodes =
          shiftedExtrusions.length > 0 && extracted.nodes.length === 0
            ? buildExtrudeNodesFromRevit(shiftedExtrusions, materials)
            : [];
        const nodes =
          extracted.nodes.length > 0
            ? extracted.nodes
            : directExtrudeNodes.length > 0
            ? directExtrudeNodes
            : createDefault3DJsonFromDimensions(
                code,
                targetDims,
                rawItem.meta?.title || existing?.meta?.title || code,
                rawItem.meta?.manufacturer || existing?.meta?.manufacturer
              ).nodes;

        nextGeo3d = {
          version: 1,
          units: 'mm',
          coordinateSystem: 'din_center_x_back_y_center_z',
          componentCode: code,
          dimensionsMm: targetDims,
          materials,
          nodes,
          parametricSchema: extracted.parametricSchema,
        };

        const meshBuild = buildMesh3dJs(
          code,
          shiftedMeshes.map((m) => ({
            name: m.name,
            colorHex: m.colorHex,
            positionsMm: m.positionsMm,
            indices: m.indices,
          }))
        );
        nextCode3dJs = meshBuild.code3dJs;
        nextSvg2d = projectMeshesToSvg2d(code, targetDims, shiftedMeshes);
        changes.push(
          `Обновлена 3D-геометрия из Revit (тел: ${shiftedMeshes.length}, параметрических узлов: ${nodes.length})`
        );
      } else if (shiftedExtrusions.length > 0) {
        const directNodes = buildExtrudeNodesFromRevit(shiftedExtrusions, materials);
        nextGeo3d = {
          version: 1,
          units: 'mm',
          coordinateSystem: 'din_center_x_back_y_center_z',
          componentCode: code,
          dimensionsMm: targetDims,
          materials,
          nodes:
            directNodes.length > 0
              ? directNodes
              : createDefault3DJsonFromDimensions(
                  code,
                  targetDims,
                  rawItem.meta?.title || existing?.meta?.title || code,
                  rawItem.meta?.manufacturer || existing?.meta?.manufacturer
                ).nodes,
        };
        changes.push(`Импортированы выдавливания из Revit (${directNodes.length} шт.)`);
      } else {
        nextGeo3d = createDefault3DJsonFromDimensions(
          code,
          targetDims,
          rawItem.meta?.title || existing?.meta?.title || code,
          rawItem.meta?.manufacturer || existing?.meta?.manufacturer
        );
        warnings.push('Из семейства Revit не переданы 3D-тела/сетки — построен параметрический корпус по габаритам.');
      }
    }

    // Коннекторы
    const paramInward = rawItem.parameters?.find((p) => p.name === 'RuBIM_InwardOffset_mm');
    const defaultInwardMm =
      paramInward && Number.isFinite(Number(paramInward.value))
        ? Number(paramInward.value)
        : existing?.meta?.parametricSpec?.defaultInwardOffsetMm ??
          (domain === 'hydraulic' ? 13.5 : 10);

    let nextConnectors: ComponentConnector[];
    if (connectorsRaw.length > 0 || rawItem.replaceConnectors === true) {
      nextConnectors = mergeConnectors(
        existing?.connectors ?? [],
        connectorsRaw,
        targetDims,
        domain,
        shift,
        defaultInwardMm,
        changes
      );
    } else if (existing?.connectors && existing.connectors.length > 0 && oldDims) {
      nextConnectors = flexConnectorsForDimensions(existing.connectors, oldDims, {
        widthMm: targetDims.width,
        heightMm: targetDims.height,
        depthMm: targetDims.depth,
      });
      if (
        Math.abs(oldDims.width - targetDims.width) > 0.25 ||
        Math.abs(oldDims.height - targetDims.height) > 0.25 ||
        Math.abs(oldDims.depth - targetDims.depth) > 0.25
      ) {
        changes.push(`Коннекторы (${nextConnectors.length} шт.) пропорционально масштабированы под новые габариты`);
      }
    } else {
      nextConnectors = [];
    }

    // Метаданные
    const baseMeta: ComponentMeta = {
      ...(existing?.meta ?? {}),
      ...(rawItem.meta ?? {}),
      title: rawItem.meta?.title || existing?.meta?.title || rawItem.familyName || code,
      domain,
      dinRail: rawItem.meta?.dinRail ?? existing?.meta?.dinRail ?? domain === 'electrical',
      manufacturer: rawItem.meta?.manufacturer || existing?.meta?.manufacturer || 'Revit Family',
      article: rawItem.meta?.article || existing?.meta?.article || code,
      modules:
        rawItem.meta?.modules ??
        existing?.meta?.modules ??
        (domain === 'electrical' ? Math.max(1, Math.round(targetDims.width / 18)) : undefined),
      dimensionsMm: targetDims,
      mounting:
        rawItem.meta?.mounting ||
        existing?.meta?.mounting ||
        (domain === 'hydraulic' ? 'Трубопровод (Revit)' : 'DIN-рейка 35 мм (Revit)'),
      description:
        rawItem.meta?.description ||
        existing?.meta?.description ||
        `Синхронизировано из семейства Revit (${rawItem.familyName || code})${
          rawItem.activeTypeName ? `, типоразмер: ${rawItem.activeTypeName}` : ''
        }. Габарит ${targetDims.width}×${targetDims.height}×${targetDims.depth} мм.`,
    };

    const appliedParams = applyRevitParametersToMetaAndSchema(
      baseMeta,
      nextGeo3d,
      rawItem.parameters,
      changes
    );
    const nextMeta = appliedParams.meta;
    nextGeo3d = appliedParams.geoJson ?? nextGeo3d;

    if (!nextSvg2d) {
      nextSvg2d = `<svg xmlns="http://www.w3.org/2000/svg" width="${targetDims.width}mm" height="${targetDims.height}mm" viewBox="0 0 ${targetDims.width} ${targetDims.height}" id="${code}_Front">
  <rect x="0.3" y="0.3" width="${round2(targetDims.width - 0.6)}" height="${round2(targetDims.height - 0.6)}" rx="1.2" fill="#f8fafc" stroke="#334155" stroke-width="0.6" />
  <text x="${round2(targetDims.width / 2)}" y="${round2(targetDims.height / 2)}" text-anchor="middle" font-family="Arial, sans-serif" font-size="4" fill="#0f172a">${code}</text>
</svg>`;
    }
    nextSvg2d = syncConnectorsLayerInSvg(nextSvg2d, nextConnectors);

    if (!nextSvgUgo) {
      nextSvgUgo = createDraftUgoSvg(
        code,
        nextMeta.title || code,
        domain,
        nextConnectors
      );
    }

    const updatedComp: LibraryComponent = {
      id: compId,
      code,
      categoryPath,
      relativePath: existing?.relativePath || `library/${categoryPath.join('/')}/${code}`,
      files: existing?.files ?? [],
      has2d: Boolean(nextSvg2d),
      hasUgo: Boolean(nextSvgUgo),
      has3d: Boolean(nextCode3dJs || nextGeo3d),
      has3dJson: Boolean(nextGeo3d),
      hasConnectors: nextConnectors.length > 0,
      svgContent: nextSvg2d,
      ugoSvgContent: nextSvgUgo,
      code3dContent: nextCode3dJs,
      geometry3dContent: JSON.stringify(nextGeo3d, null, 2),
      geometry3dJson: nextGeo3d,
      connectors: nextConnectors,
      meta: nextMeta,
      updatedAt: new Date().toISOString(),
    };

    upsertComponentRow(db, updatedComp, null);
    await persistComponentToDiskFolder(updatedComp);

    const action: 'created' | 'updated' = existing ? 'updated' : 'created';
    if (action === 'created') createdCount++;
    else updatedCount++;

    if (changes.length === 0) {
      changes.push('Подтверждена актуальность данных без расхождений');
    }

    appendRevitSyncLog({
      componentId: compId,
      componentCode: code,
      action,
      geometryMode: effectiveMode,
      sourceFamilyName: rawItem.familyName || code,
      revitVersion: rawItem.revitVersion,
      changes,
    });

    results.push({
      componentId: compId,
      code,
      categoryPath,
      action,
      appliedGeometryMode: effectiveMode,
      dimensionsMm: targetDims,
      connectorsCount: nextConnectors.length,
      nodesCount: nextGeo3d.nodes.length,
      changes,
      warnings,
    });
  }

  const library = readLibraryFromDb();
  return {
    ok: true,
    syncedCount: results.length,
    createdCount,
    updatedCount,
    results,
    library,
  };
}
