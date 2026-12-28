'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  FilePlus2,
  FolderOpen,
  Plus,
  Redo2,
  Save,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import {
  BGD_LIMITS,
  compileBgd,
  OPERATIONS_V02,
  parseRawBgdJson,
  type BgdCanonicalIR,
  type BgdConnectorDef,
  type BgdDiagnostic,
  type BgdDocument,
  type BgdGeometryNode,
  type BgdOperation,
  type BgdParameterDef,
} from '@bgd/core';
import {
  addNode,
  buildDefaultNode,
  canRedo,
  canUndo,
  commitDocument,
  createEditorState,
  createEmptyBoxTemplate,
  createProfileExtrudeTemplate,
  deleteConnector,
  deleteNodeSafe,
  deleteParameter,
  deleteType,
  generateUniqueId,
  markSaved,
  redo,
  renameNodeAtomic,
  toggleNodeInOutputs,
  undo,
  updateNode,
  upsertConfigurationUI,
  upsertConnector,
  upsertMaterial,
  upsertParameter,
  upsertType,
  type EditorState,
} from '@bgd/editor-core';
import { BgdViewer } from '@bgd/viewer-sdk';
import type { LoadedCatalogItem } from '@/lib/catalog-data';
import { INVALID_BGD_FIXTURES } from '@/lib/invalid-fixtures';
import { BgdTopBar } from './BgdTopBar';

// Lazy-load lightweight JSON editor & Form Designer so /embed and / stay compact
const BgdFormDesigner = dynamic(
  () => import('./BgdFormDesigner').then((mod) => mod.BgdFormDesigner),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center bg-slate-50 text-xs text-slate-500">
        Загрузка Form Designer…
      </div>
    ),
  }
);

const BgdLightweightJsonEditor = dynamic(
  () =>
    import('@/packages/viewer-sdk/src/json-editor/BgdLightweightJsonEditor').then(
      (mod) => mod.BgdLightweightJsonEditor
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-xs text-slate-500">
        Загрузка JSON-редактора…
      </div>
    ),
  }
);

type ExplorerTab = 'dag' | 'params' | 'types' | 'materials' | 'connectors' | 'fixtures';
type BottomTab = 'json' | 'designer' | 'ir' | 'diagnostics' | 'log';

interface RebuildLogEntry {
  id: number;
  time: string;
  revision: number;
  ok: boolean;
  irHash?: string;
  message: string;
}

export interface BgdPlaygroundProps {
  catalogItems: LoadedCatalogItem[];
  catalogSummaries?: Array<{ id: string; name: string; schemaVersion: string }>;
}

function downloadJsonFile(filename: string, text: string): void {
  const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function parseScalarValue(raw: string): number | string {
  const trimmed = raw.trim();
  if (trimmed !== '' && /^-?\d+(?:\.\d+)?$/.test(trimmed)) {
    const n = Number(trimmed);
    if (Number.isFinite(n)) return n;
  }
  return trimmed;
}

function extractErrorLine(rawText: string, diagnostics: BgdDiagnostic[]): number | null {
  for (const d of diagnostics) {
    const match = /position\s+(\d+)/i.exec(d.message);
    if (match) {
      const pos = Number(match[1]);
      if (Number.isFinite(pos) && pos >= 0) {
        return rawText.slice(0, pos).split('\n').length;
      }
    }
    const lineMatch = /line\s+(\d+)/i.exec(d.message);
    if (lineMatch) return Number(lineMatch[1]);
  }
  return null;
}

export function BgdPlayground({ catalogItems, catalogSummaries }: BgdPlaygroundProps) {
  const searchParams = useSearchParams();
  const initialId = searchParams.get('id');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const logSeqRef = useRef(0);

  const initialDoc = useMemo<BgdDocument>(() => {
    const matched = initialId ? catalogItems.find((c) => c.id === initialId) : null;
    return matched?.document ?? catalogItems[0]?.document ?? createEmptyBoxTemplate();
  }, [initialId, catalogItems]);
  void catalogSummaries;

  const [editorState, setEditorState] = useState<EditorState>(() => createEditorState(initialDoc, 1));
  const [explorerTab, setExplorerTab] = useState<ExplorerTab>('dag');
  const [bottomTab, setBottomTab] = useState<BottomTab>('json');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    () => initialDoc.geometry.outputs[0] ?? initialDoc.geometry.nodes[0]?.id ?? null
  );
  const [selectedOutputId, setSelectedOutputId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [nodeDeleteError, setNodeDeleteError] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>('');
  const [newNodeOp, setNewNodeOp] = useState<BgdOperation>('box');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // JSON Draft state (atomic apply / discard)
  const [jsonDraft, setJsonDraft] = useState<string>(() => JSON.stringify(initialDoc, null, 2));
  const [draftDirty, setDraftDirty] = useState<boolean>(false);
  const [draftDiagnostics, setDraftDiagnostics] = useState<BgdDiagnostic[]>([]);
  const [draftValid, setDraftValid] = useState<boolean>(true);
  const [draftIr, setDraftIr] = useState<BgdCanonicalIR | null>(() => {
    const res = compileBgd(initialDoc);
    return res.ok ? res.ir : null;
  });
  const [rebuildLogs, setRebuildLogs] = useState<RebuildLogEntry[]>([]);

  // Inline creation states
  const [newParamName, setNewParamName] = useState('');
  const [newTypeId, setNewTypeId] = useState('');
  const [newMaterialId, setNewMaterialId] = useState('');

  const addLog = useCallback((revision: number, ok: boolean, message: string, irHash?: string) => {
    logSeqRef.current += 1;
    const time = new Date().toTimeString().slice(0, 8);
    setRebuildLogs((prev) => [{ id: logSeqRef.current, time, revision, ok, message, irHash }, ...prev].slice(0, 40));
  }, []);

  // Warn user before leaving with unsaved changes
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent): void => {
      if (editorState.dirty || draftDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [editorState.dirty, draftDirty]);

  const selectNode = useCallback((id: string | null) => {
    setSelectedNodeId(id);
    setRenameDraft(id ?? '');
    setNodeDeleteError(null);
  }, []);

  // Commit structural document update cleanly
  const applyStructuredUpdate = useCallback(
    (nextDoc: BgdDocument, label: string, coalesceKey?: string) => {
      const nextState = commitDocument(editorState, nextDoc, { coalesceKey });
      setEditorState(nextState);
      const nextJson = JSON.stringify(nextDoc, null, 2);
      setJsonDraft(nextJson);
      setDraftDirty(false);
      const res = compileBgd(nextDoc);
      setDraftValid(res.ok);
      setDraftDiagnostics(res.diagnostics);
      setDraftIr(res.ok ? res.ir : null);
      addLog(
        nextState.revision,
        res.ok,
        res.ok ? label : `${label} (ошибки валидации)`,
        res.ok ? res.ir.hash : undefined
      );
      setStatusNotice(res.ok ? label : `Предупреждение: ${res.diagnostics[0]?.message ?? 'ошибка'}`);
    },
    [editorState, addLog]
  );

  const handleUndo = useCallback(() => {
    if (!canUndo(editorState)) return;
    const next = undo(editorState);
    setEditorState(next);
    setJsonDraft(JSON.stringify(next.document, null, 2));
    setDraftDirty(false);
    const res = compileBgd(next.document);
    setDraftValid(res.ok);
    setDraftDiagnostics(res.diagnostics);
    setDraftIr(res.ok ? res.ir : null);
    addLog(next.revision, res.ok, 'Undo', res.ok ? res.ir.hash : undefined);
  }, [editorState, addLog]);

  const handleRedo = useCallback(() => {
    if (!canRedo(editorState)) return;
    const next = redo(editorState);
    setEditorState(next);
    setJsonDraft(JSON.stringify(next.document, null, 2));
    setDraftDirty(false);
    const res = compileBgd(next.document);
    setDraftValid(res.ok);
    setDraftDiagnostics(res.diagnostics);
    setDraftIr(res.ok ? res.ir : null);
    addLog(next.revision, res.ok, 'Redo', res.ok ? res.ir.hash : undefined);
  }, [editorState, addLog]);

  // Keyboard shortcuts for Undo/Redo outside text inputs
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      const target = e.target as HTMLElement | null;
      const isEditingText =
        target?.tagName === 'TEXTAREA' || target?.tagName === 'INPUT' || target?.tagName === 'SELECT';
      if (isEditingText) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  // Debounced validation of JSON draft (never replaces active 3D model automatically)
  useEffect(() => {
    if (!draftDirty) return;
    const timer = window.setTimeout(() => {
      const parsed = parseRawBgdJson(jsonDraft);
      if (!parsed.ok) {
        setDraftValid(false);
        setDraftDiagnostics(parsed.diagnostics);
        setDraftIr(null);
        return;
      }
      const res = compileBgd(parsed.value);
      setDraftValid(res.ok);
      setDraftDiagnostics(res.diagnostics);
      setDraftIr(res.ok ? res.ir : null);
    }, 240);
    return () => window.clearTimeout(timer);
  }, [jsonDraft, draftDirty]);

  const handleApplyJsonDraft = (): void => {
    const parsed = parseRawBgdJson(jsonDraft);
    if (!parsed.ok) {
      setDraftValid(false);
      setDraftDiagnostics(parsed.diagnostics);
      setBottomTab('diagnostics');
      addLog(editorState.revision, false, `JSON parse error: ${parsed.diagnostics[0]?.code}`);
      return;
    }
    const res = compileBgd(parsed.value);
    setDraftDiagnostics(res.diagnostics);
    setDraftValid(res.ok);
    if (!res.ok) {
      setDraftIr(null);
      setBottomTab('diagnostics');
      addLog(editorState.revision, false, `Отклонено: ${res.diagnostics[0]?.code}`);
      setStatusNotice(`Не применено: ${res.diagnostics[0]?.message ?? 'ошибка валидации'}`);
      return;
    }
    const nextState = commitDocument(editorState, res.document);
    setEditorState(nextState);
    setJsonDraft(JSON.stringify(parsed.value, null, 2));
    setDraftDirty(false);
    setDraftIr(res.ir);
    addLog(nextState.revision, true, 'Применён JSON-черновик', res.ir.hash);
    setStatusNotice(`Применено (rev ${nextState.revision})`);
  };

  const handleDiscardJsonDraft = (): void => {
    setJsonDraft(JSON.stringify(editorState.document, null, 2));
    setDraftDirty(false);
    const res = compileBgd(editorState.document);
    setDraftValid(res.ok);
    setDraftDiagnostics(res.diagnostics);
    setDraftIr(res.ok ? res.ir : null);
    setStatusNotice('Черновик JSON сброшен к последней валидной ревизии.');
  };

  const handleOpenDocument = (doc: BgdDocument, label: string): void => {
    const nextState = createEditorState(doc, editorState.revision + 1);
    setEditorState(nextState);
    setJsonDraft(JSON.stringify(doc, null, 2));
    setDraftDirty(false);
    selectNode(doc.geometry.outputs[0] ?? doc.geometry.nodes[0]?.id ?? null);
    setSelectedOutputId(null);
    const res = compileBgd(doc);
    setDraftValid(res.ok);
    setDraftDiagnostics(res.diagnostics);
    setDraftIr(res.ok ? res.ir : null);
    addLog(nextState.revision, res.ok, `Открыт: ${label}`, res.ok ? res.ir.hash : undefined);
    setStatusNotice(`Открыт объект «${label}»`);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > BGD_LIMITS.maxDocumentBytes) {
      setStatusNotice(`Файл превышает лимит ${Math.round(BGD_LIMITS.maxDocumentBytes / 1024)} KiB.`);
      return;
    }
    if (!file.name.toLowerCase().endsWith('.json')) {
      setStatusNotice('Поддерживаются только файлы .json / .bgd.json.');
      return;
    }
    const text = await file.text();
    const parsed = parseRawBgdJson(text);
    if (!parsed.ok) {
      setJsonDraft(text);
      setDraftDirty(true);
      setDraftValid(false);
      setDraftDiagnostics(parsed.diagnostics);
      setBottomTab('diagnostics');
      setStatusNotice('Импортированный файл содержит синтаксическую ошибку.');
      return;
    }
    const res = compileBgd(parsed.value);
    if (!res.ok) {
      setJsonDraft(text);
      setDraftDirty(true);
      setDraftValid(false);
      setDraftDiagnostics(res.diagnostics);
      setBottomTab('diagnostics');
      setStatusNotice('Импортированный BGD-документ загружен в черновик с ошибками.');
      return;
    }
    handleOpenDocument(res.document, file.name);
  };

  const handleSaveSnapshot = (): void => {
    const next = markSaved(editorState);
    setEditorState(next);
    downloadJsonFile(`${next.document.object.id}.bgd.json`, JSON.stringify(next.document, null, 2));
    setStatusNotice('Сохранена локальная копия .bgd.json');
  };

  const handleCopy = async (text: string, key: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  const doc = editorState.document;
  const selectedNode = doc.geometry.nodes.find((n) => n.id === selectedNodeId) ?? null;
  const errorLine = useMemo(() => extractErrorLine(jsonDraft, draftDiagnostics), [jsonDraft, draftDiagnostics]);
  const irJsonText = useMemo(() => (draftIr ? JSON.stringify(draftIr, null, 2) : ''), [draftIr]);

  const handleNodeFieldChange = (node: BgdGeometryNode, patch: Record<string, unknown>, label: string): void => {
    const updated = { ...node, ...patch } as BgdGeometryNode;
    applyStructuredUpdate(updateNode(doc, node.id, updated), label, `node:${node.id}`);
  };

  const errorCount = draftDiagnostics.filter((d) => d.severity === 'error').length;

  return (
    <div className="flex h-screen min-h-0 flex-col bg-slate-50">
      <BgdTopBar
        rightSlot={
          <button
            type="button"
            onClick={handleSaveSnapshot}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Экспорт .bgd.json</span>
          </button>
        }
      />

      {/* Compact Playground action bar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-1.5 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleOpenDocument(createEmptyBoxTemplate(), 'Шаблон Box')}
            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 font-medium text-slate-700 hover:bg-slate-50"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            <span>Новый Box</span>
          </button>
          <button
            type="button"
            onClick={() => handleOpenDocument(createProfileExtrudeTemplate(), 'Шаблон Extrude')}
            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 font-medium text-slate-700 hover:bg-slate-50"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            <span>Новый Extrude</span>
          </button>

          <label className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-slate-700">
            <FolderOpen className="h-3.5 w-3.5 text-slate-500" />
            <select
              aria-label="Открыть объект из каталога"
              value=""
              onChange={(e) => {
                const found = catalogItems.find((i) => i.id === e.target.value);
                if (found) handleOpenDocument(found.document, found.name);
              }}
              className="max-w-[190px] bg-transparent text-xs focus:outline-none"
            >
              <option value="">Открыть из каталога…</option>
              {catalogItems.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.name} (v{it.schemaVersion.slice(0, 3)})
                </option>
              ))}
            </select>
          </label>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 font-medium text-slate-700 hover:bg-slate-50"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Импорт</span>
          </button>

          <div className="mx-1 h-4 w-px bg-slate-200" />

          <button
            type="button"
            onClick={handleUndo}
            disabled={!canUndo(editorState)}
            title="Отменить (Ctrl+Z)"
            className="inline-flex items-center rounded border border-slate-200 p-1 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={!canRedo(editorState)}
            title="Повторить (Ctrl+Shift+Z)"
            className="inline-flex items-center rounded border border-slate-200 p-1 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums text-slate-500">
          <span>
            {doc.object.id} · v{doc.schemaVersion} · rev {editorState.revision}
          </span>
          {(editorState.dirty || draftDirty) && <span className="text-amber-700">· не сохранено</span>}
          {statusNotice && <span className="hidden max-w-[260px] truncate text-slate-700 xl:inline">· {statusNotice}</span>}
        </div>
      </div>

      {/* Main 2-column workspace: Explorer (left) + Viewer/Editor split (right) */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        {/* Left Explorer */}
        <aside className="flex h-[260px] w-full shrink-0 flex-col border-b border-slate-200 bg-white lg:h-full lg:w-[320px] lg:border-r lg:border-b-0">
          <div className="flex items-center gap-0.5 overflow-x-auto border-b border-slate-200 bg-slate-50 px-2 py-1 text-[11px]">
            {(
              [
                ['dag', 'Граф'],
                ['params', 'Парам.'],
                ['types', 'Типы'],
                ['materials', 'Матер.'],
                ['connectors', 'Порты'],
                ['fixtures', 'Ошибки'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setExplorerTab(id)}
                className={`whitespace-nowrap shrink-0 rounded px-2 py-1 font-medium transition-colors ${
                  explorerTab === id
                    ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3 text-xs">
            {/* DAG Nodes Explorer */}
            {explorerTab === 'dag' && (
              <div className="space-y-3">
                <div className="flex items-center gap-1.5">
                  <select
                    value={newNodeOp}
                    onChange={(e) => setNewNodeOp(e.target.value as BgdOperation)}
                    aria-label="Операция нового узла"
                    className="flex-1 rounded border border-slate-200 bg-white px-2 py-1 font-mono text-[11px]"
                  >
                    {OPERATIONS_V02.map((op) => (
                      <option key={op} value={op}>
                        {op}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const newId = generateUniqueId(
                        doc.geometry.nodes.map((n) => n.id),
                        newNodeOp
                      );
                      const node = buildDefaultNode(doc, newNodeOp, newId);
                      applyStructuredUpdate(addNode(doc, node), `Добавлен узел ${newId}`);
                      selectNode(newId);
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Узел</span>
                  </button>
                </div>

                <div className="space-y-1">
                  {doc.geometry.nodes.map((node) => {
                    const isOut = doc.geometry.outputs.includes(node.id);
                    const isSel = selectedNodeId === node.id;
                    return (
                      <div
                        key={node.id}
                        className={`flex items-center justify-between gap-1 rounded border px-2 py-1.5 ${
                          isSel ? 'border-blue-600 bg-blue-50' : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            selectNode(node.id);
                            if (isOut) setSelectedOutputId(node.id);
                          }}
                          className="min-w-0 flex-1 text-left font-mono text-[11px]"
                        >
                          <span className="font-semibold text-slate-900">{node.id}</span>
                          <span className="ml-1.5 text-[10px] text-slate-500">{node.op}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            applyStructuredUpdate(
                              toggleNodeInOutputs(doc, node.id),
                              `Output toggle: ${node.id}`
                            )
                          }
                          title="Включить/убрать из outputs"
                          className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] ${
                            isOut ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                          }`}
                        >
                          out
                        </button>
                      </div>
                    );
                  })}
                </div>

                {selectedNode && (
                  <div className="space-y-2.5 border-t border-slate-200 pt-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-800">
                        Свойства узла ({selectedNode.op})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const res = deleteNodeSafe(doc, selectedNode.id, false);
                          if (!res.ok) {
                            setNodeDeleteError(res.message);
                            return;
                          }
                          setNodeDeleteError(null);
                          applyStructuredUpdate(res.document, `Удалён узел ${selectedNode.id}`);
                          selectNode(res.document.geometry.nodes[0]?.id ?? null);
                        }}
                        className="inline-flex items-center gap-1 rounded border border-red-200 px-1.5 py-0.5 text-[10px] text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Удалить</span>
                      </button>
                    </div>

                    {nodeDeleteError && (
                      <div className="space-y-1.5 rounded border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900">
                        <p>{nodeDeleteError}</p>
                        <button
                          type="button"
                          onClick={() => {
                            const res = deleteNodeSafe(doc, selectedNode.id, true);
                            if (res.ok) {
                              setNodeDeleteError(null);
                              applyStructuredUpdate(res.document, `Принудительно удалён ${selectedNode.id}`);
                              selectNode(res.document.geometry.nodes[0]?.id ?? null);
                            }
                          }}
                          className="font-semibold underline"
                        >
                          Удалить принудительно
                        </button>
                      </div>
                    )}

                    {/* Atomic rename */}
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        aria-label="ID узла"
                        className="min-w-0 flex-1 rounded border border-slate-200 px-2 py-1 font-mono text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const res = renameNodeAtomic(doc, selectedNode.id, renameDraft);
                          if (!res.ok) {
                            setNodeDeleteError(res.message);
                            return;
                          }
                          applyStructuredUpdate(res.document, `Переименован ${selectedNode.id} → ${renameDraft}`);
                          selectNode(renameDraft.trim());
                        }}
                        className="rounded border border-slate-200 px-2 py-1 text-[11px] font-medium hover:bg-slate-50"
                      >
                        ID
                      </button>
                    </div>

                    {/* Operation-specific quick fields */}
                    {selectedNode.op === 'box' && (
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['width', 'depth', 'height'] as const).map((field) => (
                          <label key={field} className="space-y-0.5 text-[10px] text-slate-500">
                            <span>{field}</span>
                            <input
                              type="text"
                              value={String(selectedNode[field])}
                              onChange={(e) =>
                                handleNodeFieldChange(
                                  selectedNode,
                                  { [field]: parseScalarValue(e.target.value) },
                                  `Изменено ${selectedNode.id}.${field}`
                                )
                              }
                              className="w-full rounded border border-slate-200 px-1.5 py-1 font-mono text-[11px] text-slate-900"
                            />
                          </label>
                        ))}
                      </div>
                    )}

                    {selectedNode.op === 'cylinder' && (
                      <div className="grid grid-cols-2 gap-1.5">
                        {(['radius', 'height'] as const).map((field) => (
                          <label key={field} className="space-y-0.5 text-[10px] text-slate-500">
                            <span>{field}</span>
                            <input
                              type="text"
                              value={String(selectedNode[field])}
                              onChange={(e) =>
                                handleNodeFieldChange(
                                  selectedNode,
                                  { [field]: parseScalarValue(e.target.value) },
                                  `Изменено ${selectedNode.id}.${field}`
                                )
                              }
                              className="w-full rounded border border-slate-200 px-1.5 py-1 font-mono text-[11px] text-slate-900"
                            />
                          </label>
                        ))}
                      </div>
                    )}

                    {selectedNode.op === 'linearPattern' && (
                      <label className="block space-y-0.5 text-[10px] text-slate-500">
                        <span>count</span>
                        <input
                          type="text"
                          value={String(selectedNode.count)}
                          onChange={(e) =>
                            handleNodeFieldChange(
                              selectedNode,
                              { count: parseScalarValue(e.target.value) },
                              `Изменено ${selectedNode.id}.count`
                            )
                          }
                          className="w-full rounded border border-slate-200 px-1.5 py-1 font-mono text-[11px] text-slate-900"
                        />
                      </label>
                    )}

                    {selectedNode.op === 'rotate' && (
                      <label className="block space-y-0.5 text-[10px] text-slate-500">
                        <span>angle (deg)</span>
                        <input
                          type="text"
                          value={String(selectedNode.angle)}
                          onChange={(e) =>
                            handleNodeFieldChange(
                              selectedNode,
                              { angle: parseScalarValue(e.target.value) },
                              `Изменено ${selectedNode.id}.angle`
                            )
                          }
                          className="w-full rounded border border-slate-200 px-1.5 py-1 font-mono text-[11px] text-slate-900"
                        />
                      </label>
                    )}

                    {(selectedNode.op === 'box' ||
                      selectedNode.op === 'cylinder' ||
                      selectedNode.op === 'extrude' ||
                      selectedNode.op === 'subtract' ||
                      selectedNode.op === 'union' ||
                      selectedNode.op === 'intersect') && (
                      <label className="block space-y-0.5 text-[10px] text-slate-500">
                        <span>Материал</span>
                        <select
                          value={selectedNode.material ?? ''}
                          onChange={(e) =>
                            handleNodeFieldChange(
                              selectedNode,
                              { material: e.target.value || undefined },
                              `Материал ${selectedNode.id}`
                            )
                          }
                          className="w-full rounded border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] text-slate-900"
                        >
                          <option value="">По умолчанию</option>
                          {Object.keys(doc.materials ?? {}).map((matId) => (
                            <option key={matId} value={matId}>
                              {matId}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Parameters Explorer */}
            {explorerTab === 'params' && (
              <div className="space-y-3">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newParamName}
                    onChange={(e) => setNewParamName(e.target.value)}
                    placeholder="Имя параметра (напр. Gap)"
                    className="min-w-0 flex-1 rounded border border-slate-200 px-2 py-1 font-mono text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const name = newParamName.trim();
                      if (!name) return;
                      const def: BgdParameterDef = { type: 'length', default: 50, min: 1, max: 1000 };
                      applyStructuredUpdate(upsertParameter(doc, name, def), `Добавлен параметр ${name}`);
                      setNewParamName('');
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded bg-slate-900 px-2 py-1 text-[11px] text-white"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>

                {Object.entries(doc.parameters).map(([name, def]) => (
                  <div key={name} className="space-y-1.5 rounded border border-slate-200 p-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-slate-900">
                        {name} <span className="font-normal text-slate-400">({def.type})</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => applyStructuredUpdate(deleteParameter(doc, name), `Удалён параметр ${name}`)}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                    {def.expression !== undefined ? (
                      <input
                        type="text"
                        value={def.expression}
                        onChange={(e) =>
                          applyStructuredUpdate(
                            upsertParameter(doc, name, { ...def, expression: e.target.value }),
                            `Формула ${name}`,
                            `param:${name}`
                          )
                        }
                        className="w-full rounded border border-slate-200 px-2 py-1 font-mono text-[11px]"
                      />
                    ) : def.type === 'boolean' ? (
                      <label className="flex items-center gap-2 text-[11px]">
                        <input
                          type="checkbox"
                          checked={Boolean(def.default)}
                          onChange={(e) =>
                            applyStructuredUpdate(
                              upsertParameter(doc, name, { ...def, default: e.target.checked }),
                              `Параметр ${name}`
                            )
                          }
                        />
                        <span>default: {String(def.default)}</span>
                      </label>
                    ) : (
                      <input
                        type="number"
                        value={typeof def.default === 'number' ? def.default : 0}
                        onChange={(e) =>
                          applyStructuredUpdate(
                            upsertParameter(doc, name, { ...def, default: Number(e.target.value) }),
                            `Параметр ${name}`,
                            `param:${name}`
                          )
                        }
                        className="w-full rounded border border-slate-200 px-2 py-1 font-mono text-[11px] tabular-nums"
                      />
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Types Explorer */}
            {explorerTab === 'types' && (
              <div className="space-y-3">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newTypeId}
                    onChange={(e) => setNewTypeId(e.target.value)}
                    placeholder="ID типоразмера"
                    className="min-w-0 flex-1 rounded border border-slate-200 px-2 py-1 font-mono text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const id = newTypeId.trim();
                      if (!id) return;
                      applyStructuredUpdate(
                        upsertType(doc, { id, name: id, values: {} }),
                        `Добавлен тип ${id}`
                      );
                      setNewTypeId('');
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded bg-slate-900 px-2 py-1 text-[11px] text-white"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>

                {(doc.types ?? []).length === 0 ? (
                  <p className="text-slate-500">Типоразмеры не объявлены.</p>
                ) : (
                  (doc.types ?? []).map((t) => (
                    <div key={t.id} className="space-y-1 rounded border border-slate-200 p-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-slate-900">{t.id}</span>
                        <button
                          type="button"
                          onClick={() => applyStructuredUpdate(deleteType(doc, t.id), `Удалён тип ${t.id}`)}
                          className="text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                      <p className="font-mono text-[10px] text-slate-500">
                        {JSON.stringify(t.values)}
                      </p>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Materials Explorer */}
            {explorerTab === 'materials' && (
              <div className="space-y-3">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newMaterialId}
                    onChange={(e) => setNewMaterialId(e.target.value)}
                    placeholder="ID материала"
                    className="min-w-0 flex-1 rounded border border-slate-200 px-2 py-1 font-mono text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const id = newMaterialId.trim();
                      if (!id) return;
                      applyStructuredUpdate(
                        upsertMaterial(doc, id, {
                          label: id,
                          baseColor: '#64748b',
                          roughness: 0.45,
                          metallic: 0.3,
                        }),
                        `Добавлен материал ${id}`
                      );
                      setNewMaterialId('');
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded bg-slate-900 px-2 py-1 text-[11px] text-white"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>

                {Object.entries(doc.materials ?? {}).map(([id, mat]) => (
                  <div key={id} className="space-y-1.5 rounded border border-slate-200 p-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-slate-900">{id}</span>
                      <input
                        type="color"
                        value={mat.baseColor}
                        onChange={(e) =>
                          applyStructuredUpdate(
                            upsertMaterial(doc, id, { ...mat, baseColor: e.target.value }),
                            `Цвет ${id}`,
                            `mat:${id}`
                          )
                        }
                        className="h-5 w-7 cursor-pointer rounded border border-slate-200"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px] text-slate-600">
                      <label>
                        rough: {mat.roughness}
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={mat.roughness}
                          onChange={(e) =>
                            applyStructuredUpdate(
                              upsertMaterial(doc, id, { ...mat, roughness: Number(e.target.value) }),
                              `Roughness ${id}`,
                              `mat:${id}:r`
                            )
                          }
                          className="w-full accent-blue-600"
                        />
                      </label>
                      <label>
                        metal: {mat.metallic}
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={mat.metallic}
                          onChange={(e) =>
                            applyStructuredUpdate(
                              upsertMaterial(doc, id, { ...mat, metallic: Number(e.target.value) }),
                              `Metallic ${id}`,
                              `mat:${id}:m`
                            )
                          }
                          className="w-full accent-blue-600"
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Connectors Explorer */}
            {explorerTab === 'connectors' && (
              <div className="space-y-2.5">
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const id = generateUniqueId(
                        (doc.connectors ?? []).map((c) => c.id),
                        'port_round'
                      );
                      const conn: BgdConnectorDef = {
                        id,
                        domain: 'hvac',
                        shape: 'round',
                        diameter: 100,
                        origin: [0, 0, 0],
                        direction: [0, -1, 0],
                      };
                      applyStructuredUpdate(upsertConnector(doc, conn), `Добавлен порт ${id}`);
                    }}
                    className="flex-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium hover:bg-slate-50"
                  >
                    + Round порт
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const id = generateUniqueId(
                        (doc.connectors ?? []).map((c) => c.id),
                        'port_rect'
                      );
                      const conn: BgdConnectorDef = {
                        id,
                        domain: 'hvac',
                        shape: 'rect',
                        width: 200,
                        height: 120,
                        origin: [0, 0, 60],
                        direction: [0, -1, 0],
                        up: [0, 0, 1],
                      };
                      applyStructuredUpdate(upsertConnector(doc, conn), `Добавлен порт ${id}`);
                    }}
                    className="flex-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium hover:bg-slate-50"
                  >
                    + Rect порт
                  </button>
                </div>

                {(doc.connectors ?? []).map((c) => (
                  <div key={c.id} className="space-y-1 rounded border border-slate-200 p-2 font-mono text-[10px]">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">
                        {c.id} ({c.shape})
                      </span>
                      <button
                        type="button"
                        onClick={() => applyStructuredUpdate(deleteConnector(doc, c.id), `Удалён порт ${c.id}`)}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                    <div className="text-slate-500">origin: {JSON.stringify(c.origin)}</div>
                    <div className="text-slate-500">dir: {JSON.stringify(c.direction)}</div>
                  </div>
                ))}
              </div>
            )}

            {/* Segregated Invalid Fixtures for diagnostic verification */}
            {explorerTab === 'fixtures' && (
              <div className="space-y-2">
                <p className="text-[11px] leading-relaxed text-slate-600">
                  Изолированный набор невалидных BGD-документов. Загружается только в черновик JSON для проверки диагностики без разрушения текущей 3D-сцены.
                </p>
                {INVALID_BGD_FIXTURES.map((fx) => (
                  <button
                    key={fx.id}
                    type="button"
                    onClick={() => {
                      setJsonDraft(fx.rawJson);
                      setDraftDirty(true);
                      setBottomTab('json');
                      setStatusNotice(`Загружен тестовый черновик: ${fx.expectedCode}`);
                    }}
                    className="flex w-full flex-col gap-0.5 rounded border border-amber-200 bg-amber-50/50 p-2 text-left hover:bg-amber-50"
                  >
                    <span className="text-[11px] font-semibold text-amber-950">{fx.title}</span>
                    <span className="font-mono text-[10px] text-amber-800">{fx.expectedCode}</span>
                    <span className="text-[10px] text-slate-600">{fx.description}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* Right column: 3D Viewer + Bottom JSON/IR/Diagnostics workbench */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="min-h-[300px] flex-1 border-b border-slate-200">
            <BgdViewer
              document={doc}
              mode="full"
              showInspector
              externalRevision={editorState.revision}
              externalStalePreview={draftDirty && !draftValid}
              externalDiagnostics={draftDirty && !draftValid ? draftDiagnostics : undefined}
              selectedOutputId={selectedOutputId}
              onSelectOutput={(id) => {
                setSelectedOutputId(id);
                if (id) selectNode(id);
              }}
              onSelectDiagnostic={() => setBottomTab('json')}
            />
          </div>

          {/* Bottom workbench */}
          <div className="flex h-[250px] shrink-0 flex-col bg-white">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-1">
              <div className="flex items-center gap-0.5 text-[11px]">
                {(
                  [
                    ['json', draftDirty ? 'BGD JSON *' : 'BGD JSON'],
                    ['designer', 'Form Designer'],
                    ['ir', 'Evaluated IR'],
                    ['diagnostics', errorCount > 0 ? `Диагностика (${errorCount})` : 'Диагностика'],
                    ['log', 'Журнал'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setBottomTab(id)}
                    className={`whitespace-nowrap shrink-0 rounded px-2 py-1 font-medium ${
                      bottomTab === id
                        ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {bottomTab === 'json' && (
                <div className="flex items-center gap-1.5 text-[11px]">
                  <span className={draftValid ? 'text-emerald-700' : 'text-red-700'}>
                    {draftValid ? 'Валиден' : `Ошибок: ${errorCount}`}
                  </span>
                  {draftDirty && (
                    <>
                      <button
                        type="button"
                        onClick={handleDiscardJsonDraft}
                        className="rounded border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Сбросить
                      </button>
                      <button
                        type="button"
                        onClick={handleApplyJsonDraft}
                        className="rounded bg-blue-700 px-2.5 py-0.5 font-medium text-white hover:bg-blue-800"
                      >
                        Применить
                      </button>
                    </>
                  )}
                </div>
              )}

              {bottomTab === 'ir' && irJsonText && (
                <div className="flex items-center gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => handleCopy(irJsonText, 'ir')}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-slate-700 hover:bg-slate-50"
                  >
                    {copiedKey === 'ir' ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                    <span>Копировать IR</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadJsonFile(`${doc.object.id}.ir.json`, irJsonText)}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-3 w-3" />
                    <span>Скачать IR</span>
                  </button>
                </div>
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-hidden p-2">
              {bottomTab === 'json' && (
                <BgdLightweightJsonEditor
                  value={jsonDraft}
                  onChange={(next) => {
                    setJsonDraft(next);
                    setDraftDirty(true);
                  }}
                  errorLine={errorLine}
                />
              )}

              {bottomTab === 'designer' && (
                <div className="h-full overflow-auto">
                  <BgdFormDesigner
                    document={doc}
                    onChangeConfigurationUI={(nextUi) => {
                      applyStructuredUpdate(
                        upsertConfigurationUI(doc, nextUi),
                        'Обновлена форма configurationUI',
                        'config-ui'
                      );
                    }}
                    onChangeParameterPreview={(name, val) => {
                      if (doc.parameters[name] && !doc.parameters[name].expression) {
                        const nextDoc = upsertParameter(doc, name, {
                          ...doc.parameters[name],
                          default: val,
                        });
                        applyStructuredUpdate(nextDoc, `Параметр ${name} = ${String(val)}`, `param-${name}`);
                      }
                    }}
                  />
                </div>
              )}

              {bottomTab === 'ir' && (
                <pre className="h-full overflow-auto rounded-md border border-slate-200 bg-slate-50 p-2.5 font-mono text-[11px] leading-relaxed text-slate-800">
                  {irJsonText || '// IR недоступен: текущий черновик содержит ошибки'}
                </pre>
              )}

              {bottomTab === 'diagnostics' && (
                <div className="h-full space-y-1.5 overflow-y-auto">
                  {draftDiagnostics.length === 0 ? (
                    <p className="p-2 text-xs text-emerald-700">Ошибок и предупреждений не найдено.</p>
                  ) : (
                    draftDiagnostics.map((d, idx) => (
                      <div
                        key={`${d.code}-${d.path}-${idx}`}
                        className={`flex items-start gap-2 rounded border p-2 text-[11px] ${
                          d.severity === 'error'
                            ? 'border-red-200 bg-red-50 text-red-900'
                            : d.severity === 'warning'
                              ? 'border-amber-200 bg-amber-50 text-amber-900'
                              : 'border-slate-200 bg-slate-50 text-slate-800'
                        }`}
                      >
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-mono text-[10px] font-semibold">
                            {d.code} · {d.category} · {d.path}
                          </div>
                          <div>{d.message}</div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {bottomTab === 'log' && (
                <div className="h-full divide-y divide-slate-100 overflow-y-auto font-mono text-[11px]">
                  {rebuildLogs.length === 0 ? (
                    <p className="p-2 text-slate-400">История перестроений пуста.</p>
                  ) : (
                    rebuildLogs.map((l) => (
                      <div key={l.id} className="flex items-center gap-3 px-2 py-1">
                        <span className="shrink-0 tabular-nums text-slate-400">{l.time}</span>
                        <span className="shrink-0 tabular-nums text-slate-500">rev {l.revision}</span>
                        <span className={l.ok ? 'text-emerald-700' : 'text-red-700'}>
                          {l.ok ? 'OK' : 'ERR'}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-slate-800">{l.message}</span>
                        {l.irHash && <span className="shrink-0 text-[10px] text-slate-400">{l.irHash.slice(0, 10)}</span>}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
