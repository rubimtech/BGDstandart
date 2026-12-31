import type {
  BgdConfigUiFieldDef,
  BgdConfigUiSectionDef,
  BgdConfigUiTabDef,
  BgdConfigurationUiDef,
  BgdConnectorDef,
  BgdDocument,
  BgdGeometryNode,
  BgdMaterialDef,
  BgdOperation,
  BgdParameterDef,
  BgdProfileDef,
  BgdTypeDef,
  LocalizedText,
} from '@bgd/core';

export const EDITOR_HISTORY_LIMIT = 100;

export interface EditorState {
  document: BgdDocument;
  revision: number;
  dirty: boolean;
  history: BgdDocument[];
  historyIndex: number;
  lastCoalesceKey: string | null;
  lastCoalesceTime: number;
}

export interface NodeDependencyReport {
  nodeId: string;
  dependentNodes: string[];
  usedInOutputs: boolean;
  usedInRepresentations: Array<'coarse' | 'detailed'>;
}

export function cloneDoc<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

export function createEmptyBoxTemplate(id = 'new-bgd-object', name = 'Новый BGD-объект'): BgdDocument {
  return {
    schemaVersion: '0.2.0',
    object: {
      id,
      name,
      category: 'bgd.primitives.custom',
      description: 'Новый параметрический объект BGD 0.2.0 (шаблон box).',
      bimProperties: { synthetic: true },
    },
    units: { length: 'mm', angle: 'deg' },
    parameters: {
      W: { type: 'length', default: 180, min: 10, max: 2000, label: 'Ширина', group: 'Габариты', order: 1, displayUnit: 'mm' },
      D: { type: 'length', default: 120, min: 10, max: 2000, label: 'Глубина', group: 'Габариты', order: 2, displayUnit: 'mm' },
      H: { type: 'length', default: 80, min: 10, max: 2000, label: 'Высота', group: 'Габариты', order: 3, displayUnit: 'mm' },
    },
    types: [
      { id: 'Default', name: 'Стандартный 180×120×80', values: { W: 180, D: 120, H: 80 } },
    ],
    materials: {
      default_mat: { label: 'Сталь матовая', baseColor: '#94a3b8', roughness: 0.42, metallic: 0.6 },
    },
    geometry: {
      nodes: [
        { id: 'body', op: 'box', label: 'Основное тело', width: 'W', depth: 'D', height: 'H', material: 'default_mat' },
      ],
      outputs: ['body'],
    },
  };
}

export function createProfileExtrudeTemplate(id = 'new-extrude-object', name = 'Новый профиль (extrude)'): BgdDocument {
  return {
    schemaVersion: '0.2.0',
    object: {
      id,
      name,
      category: 'bgd.mechanical.custom',
      description: 'Новый объект BGD 0.2.0 на базе прямоугольного профиля с круглым отверстием и выдавливанием.',
      bimProperties: { synthetic: true },
    },
    units: { length: 'mm', angle: 'deg' },
    parameters: {
      W: { type: 'length', default: 200, min: 30, max: 1000, label: 'Ширина профиля', group: 'Профиль', order: 1, displayUnit: 'mm' },
      D: { type: 'length', default: 140, min: 30, max: 1000, label: 'Высота профиля', group: 'Профиль', order: 2, displayUnit: 'mm' },
      HoleR: { type: 'length', default: 28, min: 4, max: 200, label: 'Радиус отверстия', group: 'Профиль', order: 3, displayUnit: 'mm' },
      H: { type: 'length', default: 40, min: 5, max: 500, label: 'Высота выдавливания', group: 'Габариты', order: 4, displayUnit: 'mm' },
    },
    constraints: [
      { id: 'hole_fits', expression: 'HoleR * 2 < min(W, D) - 10', message: 'Отверстие не помещается в профиль' },
    ],
    types: [
      { id: 'Compact', name: '160 × 100 × 30', values: { W: 160, D: 100, HoleR: 20, H: 30 } },
      { id: 'Standard', name: '200 × 140 × 40', values: { W: 200, D: 140, HoleR: 28, H: 40 } },
    ],
    profiles: {
      main_profile: {
        kind: 'rect',
        width: 'W',
        height: 'D',
        holes: [{ kind: 'circle', radius: 'HoleR', center: [0, 0], segments: 32 }],
      },
    },
    materials: {
      alu: { label: 'Алюминий', baseColor: '#cbd5e1', roughness: 0.32, metallic: 0.85 },
    },
    geometry: {
      nodes: [
        { id: 'extruded_body', op: 'extrude', label: 'Выдавленный профиль', profile: 'main_profile', height: 'H', material: 'alu' },
      ],
      outputs: ['extruded_body'],
    },
  };
}

export function createEditorState(initialDoc: BgdDocument, revision = 1): EditorState {
  const doc = cloneDoc(initialDoc);
  return {
    document: doc,
    revision,
    dirty: false,
    history: [cloneDoc(doc)],
    historyIndex: 0,
    lastCoalesceKey: null,
    lastCoalesceTime: 0,
  };
}

export function commitDocument(
  state: EditorState,
  nextDoc: BgdDocument,
  options?: { coalesceKey?: string; coalesceWindowMs?: number; now?: number }
): EditorState {
  const now = options?.now ?? Date.now();
  const windowMs = options?.coalesceWindowMs ?? 600;
  const cloned = cloneDoc(nextDoc);
  const baseHistory = state.history.slice(0, state.historyIndex + 1);

  const canCoalesce =
    Boolean(options?.coalesceKey) &&
    state.lastCoalesceKey === options?.coalesceKey &&
    now - state.lastCoalesceTime <= windowMs &&
    baseHistory.length > 0;

  let nextHistory: BgdDocument[];
  let nextIndex: number;

  if (canCoalesce) {
    nextHistory = [...baseHistory.slice(0, -1), cloneDoc(cloned)];
    nextIndex = nextHistory.length - 1;
  } else {
    nextHistory = [...baseHistory, cloneDoc(cloned)];
    if (nextHistory.length > EDITOR_HISTORY_LIMIT) {
      const overflow = nextHistory.length - EDITOR_HISTORY_LIMIT;
      nextHistory = nextHistory.slice(overflow);
    }
    nextIndex = nextHistory.length - 1;
  }

  return {
    document: cloned,
    revision: state.revision + 1,
    dirty: true,
    history: nextHistory,
    historyIndex: nextIndex,
    lastCoalesceKey: options?.coalesceKey ?? null,
    lastCoalesceTime: now,
  };
}

export function canUndo(state: EditorState): boolean {
  return state.historyIndex > 0;
}

export function canRedo(state: EditorState): boolean {
  return state.historyIndex < state.history.length - 1;
}

export function undo(state: EditorState): EditorState {
  if (!canUndo(state)) return state;
  const nextIndex = state.historyIndex - 1;
  return {
    ...state,
    document: cloneDoc(state.history[nextIndex]),
    revision: state.revision + 1,
    dirty: nextIndex !== 0,
    historyIndex: nextIndex,
    lastCoalesceKey: null,
  };
}

export function redo(state: EditorState): EditorState {
  if (!canRedo(state)) return state;
  const nextIndex = state.historyIndex + 1;
  return {
    ...state,
    document: cloneDoc(state.history[nextIndex]),
    revision: state.revision + 1,
    dirty: true,
    historyIndex: nextIndex,
    lastCoalesceKey: null,
  };
}

export function markSaved(state: EditorState): EditorState {
  return { ...state, dirty: false };
}

export function findNodeDependencies(doc: BgdDocument, nodeId: string): NodeDependencyReport {
  const dependentNodes: string[] = [];
  for (const n of doc.geometry.nodes) {
    if (n.id === nodeId) continue;
    if ((n.op === 'translate' || n.op === 'rotate' || n.op === 'linearPattern') && n.source === nodeId) {
      dependentNodes.push(n.id);
    }
    if ((n.op === 'subtract' || n.op === 'union' || n.op === 'intersect') && (n.target === nodeId || n.tool === nodeId)) {
      dependentNodes.push(n.id);
    }
  }
  const usedInOutputs = doc.geometry.outputs.includes(nodeId);
  const usedInRepresentations: Array<'coarse' | 'detailed'> = [];
  if (doc.geometry.representations?.coarse?.includes(nodeId)) usedInRepresentations.push('coarse');
  if (doc.geometry.representations?.detailed?.includes(nodeId)) usedInRepresentations.push('detailed');
  return { nodeId, dependentNodes, usedInOutputs, usedInRepresentations };
}

export function buildDefaultNode(doc: BgdDocument, op: BgdOperation, id: string): BgdGeometryNode {
  const fallbackRef = doc.geometry.nodes[0]?.id ?? id;
  const fallbackProfile = Object.keys(doc.profiles ?? {})[0] ?? 'main_profile';
  switch (op) {
    case 'box':
      return { id, op: 'box', width: 100, depth: 80, height: 60 };
    case 'cylinder':
      return { id, op: 'cylinder', radius: 40, height: 80, radialSegments: 32 };
    case 'extrude':
      return { id, op: 'extrude', profile: fallbackProfile, height: 40 };
    case 'translate':
      return { id, op: 'translate', source: fallbackRef, offset: [0, 0, 50] };
    case 'rotate':
      return { id, op: 'rotate', source: fallbackRef, axis: [0, 0, 1], angle: 45, pivot: [0, 0, 0] };
    case 'linearPattern':
      return { id, op: 'linearPattern', source: fallbackRef, count: 3, step: [120, 0, 0] };
    case 'subtract':
      return { id, op: 'subtract', target: fallbackRef, tool: doc.geometry.nodes[1]?.id ?? fallbackRef };
    case 'union':
      return { id, op: 'union', target: fallbackRef, tool: doc.geometry.nodes[1]?.id ?? fallbackRef };
    case 'intersect':
      return { id, op: 'intersect', target: fallbackRef, tool: doc.geometry.nodes[1]?.id ?? fallbackRef };
    case 'revolve':
      return { id, op: 'revolve', profile: fallbackProfile, axisOrigin: [0, 0, 0], axisDirection: [0, 0, 1], angleDeg: 360, segments: 48 };
    case 'sweep':
      return { id, op: 'sweep', profile: fallbackProfile, start: [0, 0, 0], pathSegments: [{ kind: 'line', to: [0, 0, 100] }] };
    case 'loft':
      return { id, op: 'loft', sections: [{ profile: fallbackProfile, elevationZ: 0 }, { profile: fallbackProfile, elevationZ: 100 }], closed: true };
    case 'circularPattern':
      return { id, op: 'circularPattern', source: fallbackRef, count: 4, axisOrigin: [0, 0, 0], axisDirection: [0, 0, 1], totalAngleDeg: 360 };
    case 'chamfer':
      return { id, op: 'chamfer', source: fallbackRef, edgeSelection: 'both', size: 2 };
    case 'fillet':
      return { id, op: 'fillet', source: fallbackRef, edgeSelection: 'both', size: 2, segments: 4 };
    case 'helix':
      return { id, op: 'helix', pitch: 1.5, turns: 6, majorRadius: 4, minorRadius: 3.2, hand: 'right', representationMode: 'simplified' };
  }
}

export function generateUniqueId(existingIds: Iterable<string>, prefix: string): string {
  const set = new Set(existingIds);
  let i = 1;
  while (set.has(`${prefix}_${i}`)) i += 1;
  return `${prefix}_${i}`;
}

export function upgradeToV02IfNeeded(doc: BgdDocument): BgdDocument {
  if (doc.schemaVersion !== '0.1.0') return cloneDoc(doc);
  return {
    ...cloneDoc(doc),
    schemaVersion: '0.2.0',
  };
}

export function addNode(doc: BgdDocument, node: BgdGeometryNode): BgdDocument {
  const next = cloneDoc(doc);
  if (
    node.op === 'revolve' ||
    node.op === 'sweep' ||
    node.op === 'loft' ||
    node.op === 'circularPattern' ||
    node.op === 'chamfer' ||
    node.op === 'fillet' ||
    node.op === 'helix'
  ) {
    if (next.schemaVersion !== '0.6.0') next.schemaVersion = '0.5.0';
  } else if (
    next.schemaVersion === '0.1.0' &&
    (node.op === 'extrude' || node.op === 'rotate' || node.op === 'linearPattern' || node.op === 'intersect')
  ) {
    next.schemaVersion = '0.2.0';
  }
  next.geometry.nodes.push(cloneDoc(node));
  return next;
}

export function updateNode(doc: BgdDocument, nodeId: string, updated: BgdGeometryNode): BgdDocument {
  const next = cloneDoc(doc);
  const idx = next.geometry.nodes.findIndex((n) => n.id === nodeId);
  if (idx === -1) return next;
  next.geometry.nodes[idx] = cloneDoc(updated);
  return next;
}

export function deleteNodeSafe(
  doc: BgdDocument,
  nodeId: string,
  force = false
): { ok: true; document: BgdDocument } | { ok: false; report: NodeDependencyReport; message: string } {
  const report = findNodeDependencies(doc, nodeId);
  if (!force && (report.dependentNodes.length > 0 || report.usedInOutputs || report.usedInRepresentations.length > 0)) {
    const reasons: string[] = [];
    if (report.dependentNodes.length > 0) reasons.push(`зависимые узлы: ${report.dependentNodes.join(', ')}`);
    if (report.usedInOutputs) reasons.push('outputs');
    if (report.usedInRepresentations.length > 0) reasons.push(`representations: ${report.usedInRepresentations.join(', ')}`);
    return {
      ok: false,
      report,
      message: `Невозможно удалить '${nodeId}': используется в (${reasons.join('; ')}).`,
    };
  }
  const next = cloneDoc(doc);
  next.geometry.nodes = next.geometry.nodes.filter((n) => n.id !== nodeId);
  next.geometry.outputs = next.geometry.outputs.filter((id) => id !== nodeId);
  if (next.geometry.representations?.coarse) {
    next.geometry.representations.coarse = next.geometry.representations.coarse.filter((id) => id !== nodeId);
  }
  if (next.geometry.representations?.detailed) {
    next.geometry.representations.detailed = next.geometry.representations.detailed.filter((id) => id !== nodeId);
  }
  return { ok: true, document: next };
}

export function renameNodeAtomic(
  doc: BgdDocument,
  oldId: string,
  newId: string
): { ok: true; document: BgdDocument } | { ok: false; message: string } {
  const trimmed = newId.trim();
  if (!trimmed) return { ok: false, message: 'ID узла не может быть пустым' };
  if (trimmed === oldId) return { ok: true, document: cloneDoc(doc) };
  if (doc.geometry.nodes.some((n) => n.id === trimmed)) {
    return { ok: false, message: `Узел с ID '${trimmed}' уже существует` };
  }
  const next = cloneDoc(doc);
  next.geometry.nodes = next.geometry.nodes.map((n) => {
    const copy = cloneDoc(n);
    if (copy.id === oldId) copy.id = trimmed;
    if ((copy.op === 'translate' || copy.op === 'rotate' || copy.op === 'linearPattern') && copy.source === oldId) {
      copy.source = trimmed;
    }
    if (copy.op === 'subtract' || copy.op === 'union' || copy.op === 'intersect') {
      if (copy.target === oldId) copy.target = trimmed;
      if (copy.tool === oldId) copy.tool = trimmed;
    }
    return copy;
  });
  next.geometry.outputs = next.geometry.outputs.map((id) => (id === oldId ? trimmed : id));
  if (next.geometry.representations?.coarse) {
    next.geometry.representations.coarse = next.geometry.representations.coarse.map((id) => (id === oldId ? trimmed : id));
  }
  if (next.geometry.representations?.detailed) {
    next.geometry.representations.detailed = next.geometry.representations.detailed.map((id) => (id === oldId ? trimmed : id));
  }
  return { ok: true, document: next };
}

export function toggleNodeInOutputs(doc: BgdDocument, nodeId: string): BgdDocument {
  const next = cloneDoc(doc);
  if (next.geometry.outputs.includes(nodeId)) {
    if (next.geometry.outputs.length > 1) {
      next.geometry.outputs = next.geometry.outputs.filter((id) => id !== nodeId);
    }
  } else {
    next.geometry.outputs.push(nodeId);
  }
  return next;
}

export function upsertParameter(doc: BgdDocument, name: string, def: BgdParameterDef): BgdDocument {
  const next = cloneDoc(doc);
  if (next.schemaVersion === '0.1.0' && (def.type === 'integer' || def.type === 'boolean' || def.label || def.group)) {
    next.schemaVersion = '0.2.0';
  }
  next.parameters[name] = cloneDoc(def);
  return next;
}

export function deleteParameter(doc: BgdDocument, name: string): BgdDocument {
  const next = cloneDoc(doc);
  delete next.parameters[name];
  if (next.types) {
    next.types = next.types.map((t) => {
      const vals = { ...t.values };
      delete vals[name];
      return { ...t, values: vals };
    });
  }
  return next;
}

export function upsertType(doc: BgdDocument, typeDef: BgdTypeDef, previousId?: string): BgdDocument {
  const next = cloneDoc(doc);
  if (!next.types) next.types = [];
  const targetId = previousId ?? typeDef.id;
  const idx = next.types.findIndex((t) => t.id === targetId);
  if (idx >= 0) next.types[idx] = cloneDoc(typeDef);
  else next.types.push(cloneDoc(typeDef));
  return next;
}

export function deleteType(doc: BgdDocument, typeId: string): BgdDocument {
  const next = cloneDoc(doc);
  next.types = (next.types ?? []).filter((t) => t.id !== typeId);
  return next;
}

export function upsertMaterial(doc: BgdDocument, id: string, mat: BgdMaterialDef): BgdDocument {
  const next = upgradeToV02IfNeeded(doc);
  if (!next.materials) next.materials = {};
  next.materials[id] = cloneDoc(mat);
  return next;
}

export function upsertProfile(doc: BgdDocument, id: string, profile: BgdProfileDef): BgdDocument {
  const next = upgradeToV02IfNeeded(doc);
  if (!next.profiles) next.profiles = {};
  next.profiles[id] = cloneDoc(profile);
  return next;
}

export function upsertConnector(doc: BgdDocument, connector: BgdConnectorDef, previousId?: string): BgdDocument {
  const next = cloneDoc(doc);
  if (next.schemaVersion === '0.1.0' && connector.shape === 'rect') {
    next.schemaVersion = '0.2.0';
  }
  if (!next.connectors) next.connectors = [];
  const targetId = previousId ?? connector.id;
  const idx = next.connectors.findIndex((c) => c.id === targetId);
  if (idx >= 0) next.connectors[idx] = cloneDoc(connector);
  else next.connectors.push(cloneDoc(connector));
  return next;
}

export function deleteConnector(doc: BgdDocument, id: string): BgdDocument {
  const next = cloneDoc(doc);
  next.connectors = (next.connectors ?? []).filter((c) => c.id !== id);
  return next;
}

export function upsertConfigurationUI(
  doc: BgdDocument,
  ui: BgdConfigurationUiDef | undefined
): BgdDocument {
  const next = cloneDoc(doc);
  if (next.schemaVersion === '0.1.0' || next.schemaVersion === '0.2.0' || next.schemaVersion === '0.3.0') {
    next.schemaVersion = '0.4.0';
  }
  if (ui === undefined) {
    delete next.configurationUI;
  } else {
    next.configurationUI = cloneDoc(ui);
  }
  return next;
}

// ============================================================================
// Pure Immutable Form Designer CRUD Helpers (Stage 02.6 / WP5)
// ============================================================================

function getSectionsRef(
  ui: BgdConfigurationUiDef,
  tabId?: string | null
): { nextUi: BgdConfigurationUiDef; sections: BgdConfigUiSectionDef[] } {
  const nextUi = cloneDoc(ui);
  if (tabId && nextUi.tabs && nextUi.tabs.length > 0) {
    const tab = nextUi.tabs.find((t) => t.id === tabId);
    if (tab) return { nextUi, sections: tab.sections };
  }
  if (!nextUi.sections) nextUi.sections = [];
  return { nextUi, sections: nextUi.sections };
}

export function addUiTab(ui: BgdConfigurationUiDef, tab: BgdConfigUiTabDef): BgdConfigurationUiDef {
  const nextUi = cloneDoc(ui);
  if (!nextUi.tabs) {
    // Move existing top-level sections into an initial tab cleanly so nothing is lost
    const migratedSections = nextUi.sections ?? [];
    nextUi.tabs = [
      {
        id: 'tab-main',
        label: { ru: 'Основное', en: 'General' },
        sections: migratedSections,
      },
    ];
    delete nextUi.sections;
  }
  nextUi.tabs.push(cloneDoc(tab));
  return nextUi;
}

export function renameUiTab(
  ui: BgdConfigurationUiDef,
  tabId: string,
  label: LocalizedText
): BgdConfigurationUiDef {
  const nextUi = cloneDoc(ui);
  if (!nextUi.tabs) return nextUi;
  nextUi.tabs = nextUi.tabs.map((t) => (t.id === tabId ? { ...t, label: cloneDoc(label) } : t));
  return nextUi;
}

export function deleteUiTab(ui: BgdConfigurationUiDef, tabId: string): BgdConfigurationUiDef {
  const nextUi = cloneDoc(ui);
  if (!nextUi.tabs) return nextUi;
  nextUi.tabs = nextUi.tabs.filter((t) => t.id !== tabId);
  if (nextUi.tabs.length === 0) {
    delete nextUi.tabs;
    nextUi.sections = [];
  }
  return nextUi;
}

export function addUiSection(
  ui: BgdConfigurationUiDef,
  section: BgdConfigUiSectionDef,
  tabId?: string | null
): BgdConfigurationUiDef {
  const { nextUi, sections } = getSectionsRef(ui, tabId);
  sections.push(cloneDoc(section));
  return nextUi;
}

export function updateUiSection(
  ui: BgdConfigurationUiDef,
  sectionId: string,
  patch: Partial<BgdConfigUiSectionDef>,
  tabId?: string | null
): BgdConfigurationUiDef {
  const { nextUi, sections } = getSectionsRef(ui, tabId);
  const idx = sections.findIndex((s) => s.id === sectionId);
  if (idx >= 0) {
    sections[idx] = { ...sections[idx], ...cloneDoc(patch) };
  }
  return nextUi;
}

export function reorderUiSection(
  ui: BgdConfigurationUiDef,
  fromIdx: number,
  toIdx: number,
  tabId?: string | null
): BgdConfigurationUiDef {
  const { nextUi, sections } = getSectionsRef(ui, tabId);
  if (fromIdx < 0 || fromIdx >= sections.length || toIdx < 0 || toIdx >= sections.length || fromIdx === toIdx) {
    return nextUi;
  }
  const [moved] = sections.splice(fromIdx, 1);
  sections.splice(toIdx, 0, moved);
  return nextUi;
}

export function deleteUiSection(
  ui: BgdConfigurationUiDef,
  sectionId: string,
  tabId?: string | null
): BgdConfigurationUiDef {
  const { nextUi, sections } = getSectionsRef(ui, tabId);
  const idx = sections.findIndex((s) => s.id === sectionId);
  if (idx >= 0) sections.splice(idx, 1);
  return nextUi;
}

export function addUiField(
  ui: BgdConfigurationUiDef,
  sectionId: string,
  field: BgdConfigUiFieldDef,
  tabId?: string | null
): BgdConfigurationUiDef {
  const { nextUi, sections } = getSectionsRef(ui, tabId);
  const sec = sections.find((s) => s.id === sectionId);
  if (!sec) return nextUi;
  sec.fields.push({ ...cloneDoc(field), order: sec.fields.length + 1 });
  return nextUi;
}

export function updateUiField(
  ui: BgdConfigurationUiDef,
  sectionId: string,
  fieldId: string,
  patch: Partial<BgdConfigUiFieldDef>,
  tabId?: string | null
): BgdConfigurationUiDef {
  const { nextUi, sections } = getSectionsRef(ui, tabId);
  const sec = sections.find((s) => s.id === sectionId);
  if (!sec) return nextUi;
  const idx = sec.fields.findIndex((f) => f.id === fieldId);
  if (idx >= 0) {
    sec.fields[idx] = { ...sec.fields[idx], ...cloneDoc(patch) };
  }
  return nextUi;
}

export function reorderUiField(
  ui: BgdConfigurationUiDef,
  sectionId: string,
  fromIdx: number,
  toIdx: number,
  tabId?: string | null
): BgdConfigurationUiDef {
  const { nextUi, sections } = getSectionsRef(ui, tabId);
  const sec = sections.find((s) => s.id === sectionId);
  if (!sec) return nextUi;
  if (fromIdx < 0 || fromIdx >= sec.fields.length || toIdx < 0 || toIdx >= sec.fields.length || fromIdx === toIdx) {
    return nextUi;
  }
  const [moved] = sec.fields.splice(fromIdx, 1);
  sec.fields.splice(toIdx, 0, moved);
  sec.fields.forEach((f, i) => {
    f.order = i + 1;
  });
  return nextUi;
}

export function deleteUiField(
  ui: BgdConfigurationUiDef,
  sectionId: string,
  fieldId: string,
  tabId?: string | null
): BgdConfigurationUiDef {
  const { nextUi, sections } = getSectionsRef(ui, tabId);
  const sec = sections.find((s) => s.id === sectionId);
  if (!sec) return nextUi;
  sec.fields = sec.fields
    .filter((f) => f.id !== fieldId)
    .map((f, i) => ({ ...f, order: i + 1 }));
  return nextUi;
}
