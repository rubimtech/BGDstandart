import { describe, expect, it } from 'vitest';
import {
  addNode,
  buildDefaultNode,
  canRedo,
  canUndo,
  commitDocument,
  createEditorState,
  createEmptyBoxTemplate,
  deleteNodeSafe,
  redo,
  renameNodeAtomic,
  undo,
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
});
