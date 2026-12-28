import { describe, expect, it } from 'vitest';
import type { BgdConfigurationUiDef } from '@bgd/core';
import {
  addNode,
  addUiField,
  addUiSection,
  addUiTab,
  buildDefaultNode,
  canRedo,
  canUndo,
  commitDocument,
  createEditorState,
  createEmptyBoxTemplate,
  deleteNodeSafe,
  deleteUiField,
  deleteUiSection,
  deleteUiTab,
  redo,
  renameNodeAtomic,
  renameUiTab,
  reorderUiField,
  reorderUiSection,
  undo,
  updateUiField,
  updateUiSection,
  upsertConfigurationUI,
  upsertParameter,
} from '@bgd/editor-core';

describe('@bgd/editor-core history and atomic DAG mutations', () => {
  it('supports undo, redo, coalescing, and clears redo stack on new commit', () => {
    const init = createEmptyBoxTemplate();
    let state = createEditorState(init, 1);
    expect(canUndo(state)).toBe(false);
    expect(canRedo(state)).toBe(false);

    const doc1 = upsertParameter(state.document, 'W', { type: 'length', default: 220 });
    state = commitDocument(state, doc1, { coalesceKey: 'param:W', now: 1000 });
    const doc2 = upsertParameter(state.document, 'W', { type: 'length', default: 260 });
    state = commitDocument(state, doc2, { coalesceKey: 'param:W', now: 1200 });
    // Coalesced into a single history step
    expect(state.history.length).toBe(2);
    expect(state.document.parameters.W.default).toBe(260);

    state = undo(state);
    expect(state.document.parameters.W.default).toBe(180);
    expect(canRedo(state)).toBe(true);

    state = redo(state);
    expect(state.document.parameters.W.default).toBe(260);

    state = undo(state);
    const doc3 = upsertParameter(state.document, 'H', { type: 'length', default: 150 });
    state = commitDocument(state, doc3, { now: 5000 });
    expect(canRedo(state)).toBe(false);
    expect(state.document.parameters.H.default).toBe(150);
  });

  it('refuses unsafe node deletion when referenced and supports force delete', () => {
    let doc = createEmptyBoxTemplate();
    doc = addNode(doc, buildDefaultNode(doc, 'translate', 'moved'));

    const refused = deleteNodeSafe(doc, 'body', false);
    expect(refused.ok).toBe(false);
    if (!refused.ok) {
      expect(refused.report.dependentNodes).toContain('moved');
      expect(refused.report.usedInOutputs).toBe(true);
    }

    const forced = deleteNodeSafe(doc, 'body', true);
    expect(forced.ok).toBe(true);
    if (forced.ok) {
      expect(forced.document.geometry.nodes.some((n) => n.id === 'body')).toBe(false);
      expect(forced.document.geometry.outputs).not.toContain('body');
    }
  });

  it('renames nodes atomically across source/target/tool and outputs/representations', () => {
    let doc = createEmptyBoxTemplate();
    doc = addNode(doc, { id: 'shifted', op: 'translate', source: 'body', offset: [10, 0, 0] });
    doc.geometry.representations = { coarse: ['body'], detailed: ['shifted'] };

    const res = renameNodeAtomic(doc, 'body', 'base_solid');
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.document.geometry.nodes.find((n) => n.id === 'base_solid')).toBeTruthy();
      const shifted = res.document.geometry.nodes.find((n) => n.id === 'shifted');
      expect(shifted && shifted.op === 'translate' ? shifted.source : null).toBe('base_solid');
      expect(res.document.geometry.outputs).toContain('base_solid');
      expect(res.document.geometry.representations?.coarse).toContain('base_solid');
    }

    const dup = renameNodeAtomic(doc, 'body', 'shifted');
    expect(dup.ok).toBe(false);
  });

  it('supports pure immutable Form Designer CRUD (tabs, sections, fields, reorder) and JSON round-trip preserving non-UI fields', () => {
    const base = createEmptyBoxTemplate('ui-test', 'UI Test');
    const origNodeCount = base.geometry.nodes.length;
    let ui: BgdConfigurationUiDef = {
      title: { ru: 'Форма' },
      sections: [{ id: 's1', label: { ru: 'Группа 1' }, kind: 'inputs', columns: 2, fields: [] }],
    };

    ui = addUiField(ui, 's1', { id: 'fW', bind: { parameter: 'W' }, control: 'slider', label: { ru: 'Ширина', en: 'Width' } });
    ui = addUiField(ui, 's1', { id: 'fD', bind: { parameter: 'D' }, control: 'number', label: { ru: 'Глубина', en: 'Depth' } });
    expect(ui.sections![0].fields.map((f) => f.id)).toEqual(['fW', 'fD']);

    ui = reorderUiField(ui, 's1', 1, 0);
    expect(ui.sections![0].fields.map((f) => f.id)).toEqual(['fD', 'fW']);
    expect(ui.sections![0].fields.map((f) => f.order)).toEqual([1, 2]);

    ui = updateUiField(ui, 's1', 'fW', { required: true, enabledWhen: 'D > 10' });
    expect(ui.sections![0].fields[1].required).toBe(true);
    expect(ui.sections![0].fields[1].enabledWhen).toBe('D > 10');

    ui = addUiSection(ui, { id: 's2', label: { ru: 'Группа 2' }, kind: 'inputs', columns: 1, fields: [] });
    ui = updateUiSection(ui, 's2', { columns: 3 });
    expect(ui.sections![1].columns).toBe(3);
    ui = reorderUiSection(ui, 1, 0);
    expect(ui.sections!.map((s) => s.id)).toEqual(['s2', 's1']);

    ui = addUiTab(ui, { id: 'tab-2', label: { ru: 'Доп.', en: 'Extra' }, sections: [] });
    expect(ui.tabs?.length).toBe(2);
    ui = renameUiTab(ui, 'tab-2', { ru: 'Параметры', en: 'Params' });
    expect(ui.tabs?.[1].label).toEqual({ ru: 'Параметры', en: 'Params' });

    const withUi = upsertConfigurationUI(base, ui);
    // Round-trip JSON must preserve all non-UI fields
    const roundTripped = JSON.parse(JSON.stringify(withUi)) as typeof withUi;
    expect(roundTripped.geometry.nodes.length).toBe(origNodeCount);
    expect(roundTripped.parameters.W.default).toBe(base.parameters.W.default);
    expect(roundTripped.configurationUI?.tabs?.length).toBe(2);

    ui = deleteUiField(ui, 's1', 'fD', 'tab-main');
    expect(ui.tabs?.[0].sections.find((s) => s.id === 's1')?.fields.map((f) => f.id)).toEqual(['fW']);
    ui = deleteUiSection(ui, 's2', 'tab-main');
    expect(ui.tabs?.[0].sections.map((s) => s.id)).toEqual(['s1']);
    ui = deleteUiTab(ui, 'tab-2');
    expect(ui.tabs?.length).toBe(1);
    ui = deleteUiTab(ui, 'tab-main');
    expect(ui.tabs).toBeUndefined();
    expect(ui.sections).toEqual([]);
  });
});
