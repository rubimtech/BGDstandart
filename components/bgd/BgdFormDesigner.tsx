'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  FolderOpen,
  GripVertical,
  Layers,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  compileBgd,
  createBehaviorRuntimeState,
  type BgdConfigUiControl,
  type BgdConfigUiFieldDef,
  type BgdConfigUiSectionDef,
  type BgdConfigurationUiDef,
  type BgdDocument,
  type ConfigUiProfile,
} from '@bgd/core';
import {
  addUiField,
  addUiSection,
  addUiTab,
  deleteUiField,
  deleteUiSection,
  deleteUiTab,
  renameUiTab,
  reorderUiField,
  reorderUiSection,
  updateUiField,
  updateUiSection,
} from '@bgd/editor-core';
import { TARGET_PROFILES, summarizeUiProjection, type TargetProfileId } from '@bgd/adapter-sdk';
import { BgdConfigForm } from '@bgd/viewer-sdk';

export interface BgdFormDesignerProps {
  document: BgdDocument;
  onChangeConfigurationUI: (nextUi: BgdConfigurationUiDef) => void;
  onChangeParameterPreview: (name: string, value: number | boolean | string) => void;
}

const CONTROL_OPTIONS: BgdConfigUiControl[] = [
  'number',
  'integer',
  'slider',
  'text',
  'boolean',
  'select',
  'radio',
  'typePicker',
  'color',
  'readOnly',
  'button',
];

const PROJECTION_PROFILES: TargetProfileId[] = [
  'web/full',
  'web/compact',
  'revit/family',
  'archicad/object',
  'renga/object',
  'freecad/mechanical',
  'sketchup/model',
  'blender/mesh',
];

const DRAFT_STORAGE_PREFIX = 'bgd:form-designer-draft:';

function cloneUi(ui: BgdConfigurationUiDef | undefined, fallbackTitle: string): BgdConfigurationUiDef {
  if (ui) return JSON.parse(JSON.stringify(ui)) as BgdConfigurationUiDef;
  return {
    title: { ru: fallbackTitle, en: fallbackTitle },
    defaultProfile: 'web-full',
    sections: [
      {
        id: 'sec-main',
        label: { ru: 'Параметры', en: 'Parameters' },
        kind: 'inputs',
        columns: 2,
        fields: [],
      },
    ],
  };
}

function getAllFields(ui: BgdConfigurationUiDef): BgdConfigUiFieldDef[] {
  const fromSections = (ui.sections ?? []).flatMap((s) => s.fields);
  const fromTabs = (ui.tabs ?? []).flatMap((t) => t.sections.flatMap((s) => s.fields));
  return [...fromSections, ...fromTabs];
}

function asRu(loc: string | { ru: string; en?: string } | undefined, fallback = ''): string {
  if (!loc) return fallback;
  return typeof loc === 'string' ? loc : loc.ru;
}

function asEn(loc: string | { ru: string; en?: string } | undefined): string {
  if (!loc || typeof loc === 'string') return '';
  return loc.en ?? '';
}

/**
 * Full Declarative Form Designer (Stage 02.6 / WP5 / A08) — lazy-loaded inside /playground ONLY.
 * Never imported by `/`, `/embed`, or `@bgd/viewer-sdk`.
 * Uses pure immutable @bgd/editor-core CRUD helpers and renders preview through the exact
 * same <BgdConfigForm /> used by Viewer/Embed.
 */
export function BgdFormDesigner({
  document: doc,
  onChangeConfigurationUI,
  onChangeParameterPreview,
}: BgdFormDesignerProps) {
  const [previewProfile, setPreviewProfile] = useState<ConfigUiProfile>('web-full');
  const [previewLocale, setPreviewLocale] = useState<'ru' | 'en'>('ru');
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [selectedRef, setSelectedRef] = useState<{ sectionId: string; fieldId: string } | null>(null);
  const [dragState, setDragState] = useState<{ sectionId: string; fieldIdx: number } | null>(null);
  const [showProjectionDrawer, setShowProjectionDrawer] = useState(false);
  const [projectionProfile, setProjectionProfile] = useState<TargetProfileId>('renga/object');
  const [draftNotice, setDraftNotice] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);

  const ui = useMemo(
    () => cloneUi(doc.configurationUI, doc.object.name),
    [doc.configurationUI, doc.object.name]
  );

  const tabs = ui.tabs ?? [];
  const currentTab = tabs.length > 0 ? (tabs.find((t) => t.id === activeTabId) ?? tabs[0]) : null;
  const effectiveTabId = currentTab?.id ?? null;
  const sections: BgdConfigUiSectionDef[] = currentTab ? currentTab.sections : (ui.sections ?? []);

  const selectedSection = selectedRef
    ? sections.find((s) => s.id === selectedRef.sectionId) ?? null
    : null;
  const selectedField =
    selectedSection && selectedRef
      ? selectedSection.fields.find((f) => f.id === selectedRef.fieldId) ?? null
      : null;

  const commit = (nextUi: BgdConfigurationUiDef) => {
    onChangeConfigurationUI(nextUi);
  };

  const handleAddTab = () => {
    const existing = new Set(tabs.map((t) => t.id));
    let n = tabs.length + 1;
    while (existing.has(`tab-${n}`)) n += 1;
    const newId = `tab-${n}`;
    const nextUi = addUiTab(ui, {
      id: newId,
      label: { ru: `Вкладка ${n}`, en: `Tab ${n}` },
      sections: [{ id: `sec-${newId}-1`, label: { ru: 'Группа', en: 'Group' }, kind: 'inputs', columns: 2, fields: [] }],
    });
    commit(nextUi);
    setActiveTabId(newId);
  };

  const handleAddSection = () => {
    const existing = new Set(sections.map((s) => s.id));
    let n = sections.length + 1;
    while (existing.has(`sec-${n}`)) n += 1;
    commit(
      addUiSection(
        ui,
        { id: `sec-${n}`, label: { ru: `Группа ${n}`, en: `Group ${n}` }, kind: 'inputs', columns: 2, fields: [] },
        effectiveTabId
      )
    );
  };

  const handleAddFieldFromBinding = (
    bind: BgdConfigUiFieldDef['bind'],
    control: BgdConfigUiControl,
    labelRu: string,
    labelEn?: string
  ) => {
    let workingUi = ui;
    let targetSecId = selectedRef?.sectionId;
    if (!targetSecId || !sections.some((s) => s.id === targetSecId)) {
      if (sections.length === 0) {
        workingUi = addUiSection(
          workingUi,
          { id: 'sec-main', label: { ru: 'Параметры', en: 'Parameters' }, kind: 'inputs', columns: 2, fields: [] },
          effectiveTabId
        );
        targetSecId = 'sec-main';
      } else {
        targetSecId = sections[0].id;
      }
    }
    const existingIds = new Set(getAllFields(workingUi).map((f) => f.id));
    let seq = existingIds.size + 1;
    while (existingIds.has(`fld-${seq}`)) seq += 1;
    const fieldId = `fld-${seq}`;
    const nextUi = addUiField(
      workingUi,
      targetSecId,
      { id: fieldId, bind, control, label: { ru: labelRu, ...(labelEn ? { en: labelEn } : {}) } },
      effectiveTabId
    );
    commit(nextUi);
    setSelectedRef({ sectionId: targetSecId, fieldId });
  };

  const handleSaveLocalDraft = () => {
    try {
      const key = `${DRAFT_STORAGE_PREFIX}${doc.object.id}`;
      window.localStorage.setItem(key, JSON.stringify({ savedAt: new Date().toISOString(), configurationUI: ui }));
      setDraftNotice('Локальный черновик сохранён в браузере (localStorage).');
    } catch {
      setDraftNotice('Не удалось сохранить локальный черновик.');
    }
  };

  const handleLoadLocalDraft = () => {
    try {
      const key = `${DRAFT_STORAGE_PREFIX}${doc.object.id}`;
      const raw = window.localStorage.getItem(key);
      if (!raw) {
        setDraftNotice('Локальный черновик для этого объекта не найден.');
        return;
      }
      const parsed = JSON.parse(raw) as { configurationUI?: BgdConfigurationUiDef };
      if (!parsed.configurationUI) throw new Error('Invalid draft');
      commit(parsed.configurationUI);
      setDraftNotice('Загружен локальный черновик формы из браузера.');
    } catch {
      setDraftNotice('Ошибка чтения локального черновика.');
    }
  };

  const handleExportUiJson = () => {
    const blob = new Blob([JSON.stringify(ui, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.object.id}.ui.json`;
    a.click();
    URL.revokeObjectURL(url);
    setDraftNotice('Экспортирован JSON формы (.ui.json).');
  };

  const handleImportUiJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as BgdConfigurationUiDef;
      if (!parsed || (!Array.isArray(parsed.sections) && !Array.isArray(parsed.tabs))) {
        throw new Error('Ожидаются sections или tabs');
      }
      commit(parsed);
      setDraftNotice(`Импортирована форма из ${file.name}.`);
    } catch (err) {
      setDraftNotice(`Ошибка импорта: ${err instanceof Error ? err.message : 'неверный JSON'}`);
    }
  };

  const compiled = useMemo(() => compileBgd({ ...doc, configurationUI: ui }), [doc, ui]);
  const previewIr = compiled.ok ? compiled.ir : null;
  const previewRuntime = useMemo(
    () => (previewIr ? createBehaviorRuntimeState(previewIr) : null),
    [previewIr]
  );

  const projectionSummary = useMemo(
    () => (previewIr ? summarizeUiProjection(previewIr.configurationUI, projectionProfile) : null),
    [previewIr, projectionProfile]
  );

  const paramEntries = Object.entries(doc.parameters ?? {});
  const signalEntries = Object.entries(doc.signals ?? {});
  const actionIds = Array.from(new Set((doc.behavior?.transitions ?? []).map((t) => t.event)));

  return (
    <div className="flex flex-col gap-2 overflow-visible p-2" data-bgd-form-designer>
      {/* Top designer toolbar: Local Draft / JSON round-trip / Profile Projection */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-designer-save-draft
            onClick={handleSaveLocalDraft}
            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-100"
            title="Сохраняет форму только локально в localStorage браузера (не изменяет Git)"
          >
            <Save className="h-3 w-3" /> Черновик (local)
          </button>
          <button
            type="button"
            data-designer-load-draft
            onClick={handleLoadLocalDraft}
            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-100"
          >
            <FolderOpen className="h-3 w-3" /> Открыть черновик
          </button>
          <button
            type="button"
            data-designer-export-ui
            onClick={handleExportUiJson}
            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-100"
          >
            <Download className="h-3 w-3" /> Экспорт UI
          </button>
          <input ref={importRef} type="file" accept=".json,application/json" onChange={handleImportUiJson} className="hidden" />
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-100"
          >
            <Upload className="h-3 w-3" /> Импорт UI
          </button>
          <button
            type="button"
            data-designer-toggle-projection
            onClick={() => setShowProjectionDrawer((v) => !v)}
            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-medium ${
              showProjectionDrawer
                ? 'border-blue-600 bg-blue-50 text-blue-800'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Layers className="h-3 w-3" /> Проекция профилей
          </button>
        </div>
        {draftNotice && <span className="truncate text-[10px] text-slate-600">{draftNotice}</span>}
      </div>

      {/* Main 4-pane workbench */}
      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-[200px_1fr_250px_290px]">
        {/* 1. Palette */}
        <div className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-2.5 text-xs">
          <h3 className="font-semibold text-slate-900">Палитра привязок</h3>

          <div className="space-y-1">
            <div className="text-[10px] font-semibold uppercase text-slate-400">Параметры ({paramEntries.length})</div>
            {paramEntries.map(([name, p]) => {
              const isComputed = Boolean(p.expression);
              const defaultCtrl: BgdConfigUiControl = isComputed
                ? 'readOnly'
                : p.type === 'boolean'
                  ? 'boolean'
                  : p.type === 'integer'
                    ? 'integer'
                    : p.type === 'enum'
                      ? 'select'
                      : 'number';
              const lblRu = asRu(p.label, name);
              const lblEn = asEn(p.label);
              return (
                <button
                  key={name}
                  type="button"
                  data-designer-add-param={name}
                  onClick={() => handleAddFieldFromBinding({ parameter: name }, defaultCtrl, lblRu, lblEn)}
                  className="flex w-full items-center justify-between rounded border border-slate-200 px-2 py-1 text-left text-[11px] hover:border-blue-400 hover:bg-blue-50"
                >
                  <span className="truncate font-mono">{name}</span>
                  <span className="text-[9px] text-slate-400">{isComputed ? 'FX' : '+'}</span>
                </button>
              );
            })}
            {paramEntries.length === 0 && <p className="text-[10px] text-slate-400">Нет параметров</p>}
          </div>

          <div className="space-y-1">
            <div className="text-[10px] font-semibold uppercase text-slate-400">Сигналы ({signalEntries.length})</div>
            {signalEntries.map(([id, s]) => {
              const lblRu = asRu(s.label, id);
              const lblEn = asEn(s.label);
              const ctrl: BgdConfigUiControl = s.type === 'boolean' ? 'boolean' : s.type === 'enum' ? 'select' : 'readOnly';
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleAddFieldFromBinding({ signal: id }, ctrl, lblRu, lblEn)}
                  className="flex w-full items-center justify-between rounded border border-amber-200 bg-amber-50/40 px-2 py-1 text-left text-[11px] hover:bg-amber-50"
                >
                  <span className="truncate font-mono">{id}</span>
                  <span className="text-[9px] text-amber-700">RT</span>
                </button>
              );
            })}
          </div>

          {actionIds.length > 0 && (
            <div className="space-y-1">
              <div className="text-[10px] font-semibold uppercase text-slate-400">Действия FSM</div>
              {actionIds.map((act) => (
                <button
                  key={act}
                  type="button"
                  onClick={() => handleAddFieldFromBinding({ action: act }, 'button', act)}
                  className="flex w-full items-center justify-between rounded border border-slate-200 px-2 py-1 text-left text-[11px] hover:bg-slate-50"
                >
                  <span className="truncate font-mono">{act}</span>
                  <span className="text-[9px] text-slate-400">btn</span>
                </button>
              ))}
            </div>
          )}

          {(doc.types?.length ?? 0) > 0 && (
            <button
              type="button"
              onClick={() => handleAddFieldFromBinding({ selection: 'type' }, 'typePicker', 'Типоразмер', 'Type')}
              className="w-full rounded border border-slate-200 px-2 py-1 text-left text-[11px] hover:bg-blue-50"
            >
              + Выбор типоразмера
            </button>
          )}
        </div>

        {/* 2. Tabs + Sections + Fields Tree (HTML5 DnD + keyboard Alt+Arrow reorder) */}
        <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <h3 className="font-semibold text-slate-900">Структура формы</h3>
            <div className="flex items-center gap-1">
              <button
                type="button"
                data-designer-add-tab
                onClick={handleAddTab}
                className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-[11px] font-medium hover:bg-slate-50"
              >
                <Plus className="h-3 w-3" /> Вкладка
              </button>
              <button
                type="button"
                data-designer-add-section
                onClick={handleAddSection}
                className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-[11px] font-medium hover:bg-slate-50"
              >
                <Plus className="h-3 w-3" /> Группа
              </button>
            </div>
          </div>

          {tabs.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 border-b border-slate-100 pb-1.5">
              {tabs.map((tab) => (
                <div key={tab.id} className="inline-flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => setActiveTabId(tab.id)}
                    className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                      effectiveTabId === tab.id ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {asRu(tab.label, tab.id)}
                  </button>
                  {effectiveTabId === tab.id && (
                    <button
                      type="button"
                      aria-label="Удалить вкладку"
                      onClick={() => {
                        commit(deleteUiTab(ui, tab.id));
                        setActiveTabId(null);
                      }}
                      className="rounded p-0.5 text-red-500 hover:bg-red-50"
                    >
                      <Trash2 className="h-2.5 w-2.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {currentTab && (
            <div className="flex items-center gap-1.5 text-[10px]">
              <span className="text-slate-500">Вкладка:</span>
              <input
                type="text"
                aria-label="Название вкладки RU"
                value={asRu(currentTab.label)}
                onChange={(e) => commit(renameUiTab(ui, currentTab.id, { ru: e.target.value, ...(asEn(currentTab.label) ? { en: asEn(currentTab.label) } : {}) }))}
                className="w-28 rounded border border-slate-200 px-1.5 py-0.5 text-[11px]"
              />
              <input
                type="text"
                aria-label="Название вкладки EN"
                placeholder="EN"
                value={asEn(currentTab.label)}
                onChange={(e) => commit(renameUiTab(ui, currentTab.id, { ru: asRu(currentTab.label), en: e.target.value || undefined }))}
                className="w-24 rounded border border-slate-200 px-1.5 py-0.5 text-[11px]"
              />
            </div>
          )}

          <div className="space-y-2">
            {sections.map((sec, sIdx) => (
              <div key={sec.id} className="rounded border border-slate-200 p-2">
                <div className="mb-1.5 flex items-center justify-between gap-1">
                  <input
                    type="text"
                    aria-label="Название группы"
                    value={asRu(sec.label, sec.id)}
                    onChange={(e) =>
                      commit(
                        updateUiSection(
                          ui,
                          sec.id,
                          { label: { ru: e.target.value, ...(asEn(sec.label) ? { en: asEn(sec.label) } : {}) } },
                          effectiveTabId
                        )
                      )
                    }
                    className="min-w-0 flex-1 rounded border border-transparent px-1 py-0.5 font-semibold text-slate-800 hover:border-slate-200 focus:border-blue-400 focus:outline-none"
                  />
                  <div className="flex shrink-0 items-center gap-0.5">
                    <select
                      aria-label="Колонки группы"
                      value={sec.columns ?? 1}
                      onChange={(e) =>
                        commit(updateUiSection(ui, sec.id, { columns: Number(e.target.value) as 1 | 2 | 3 }, effectiveTabId))
                      }
                      className="rounded border border-slate-200 px-1 py-0.5 text-[10px]"
                    >
                      <option value={1}>1 col</option>
                      <option value={2}>2 col</option>
                      <option value={3}>3 col</option>
                    </select>
                    <button
                      type="button"
                      aria-label="Группу вверх"
                      onClick={() => commit(reorderUiSection(ui, sIdx, sIdx - 1, effectiveTabId))}
                      className="rounded p-0.5 hover:bg-slate-200"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      aria-label="Группу вниз"
                      onClick={() => commit(reorderUiSection(ui, sIdx, sIdx + 1, effectiveTabId))}
                      className="rounded p-0.5 hover:bg-slate-200"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      aria-label="Удалить группу"
                      onClick={() => commit(deleteUiSection(ui, sec.id, effectiveTabId))}
                      className="rounded p-0.5 text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  {sec.fields.map((f, fIdx) => {
                    const isSel = selectedRef?.sectionId === sec.id && selectedRef?.fieldId === f.id;
                    const lbl = asRu(f.label, f.id);
                    return (
                      <div
                        key={f.id}
                        draggable
                        tabIndex={0}
                        data-designer-field={f.id}
                        onDragStart={() => setDragState({ sectionId: sec.id, fieldIdx: fIdx })}
                        onDragOver={(e) => {
                          if (dragState && dragState.sectionId === sec.id) e.preventDefault();
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (dragState && dragState.sectionId === sec.id && dragState.fieldIdx !== fIdx) {
                            commit(reorderUiField(ui, sec.id, dragState.fieldIdx, fIdx, effectiveTabId));
                          }
                          setDragState(null);
                        }}
                        onDragEnd={() => setDragState(null)}
                        onKeyDown={(e) => {
                          if (e.altKey && e.key === 'ArrowUp') {
                            e.preventDefault();
                            commit(reorderUiField(ui, sec.id, fIdx, fIdx - 1, effectiveTabId));
                          } else if (e.altKey && e.key === 'ArrowDown') {
                            e.preventDefault();
                            commit(reorderUiField(ui, sec.id, fIdx, fIdx + 1, effectiveTabId));
                          }
                        }}
                        onClick={() => setSelectedRef({ sectionId: sec.id, fieldId: f.id })}
                        className={`flex cursor-pointer items-center justify-between gap-1 rounded border px-1.5 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                          isSel ? 'border-blue-600 bg-blue-50' : 'border-slate-100 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-1">
                          <GripVertical className="h-3 w-3 shrink-0 cursor-grab text-slate-300" />
                          <div className="min-w-0">
                            <div className="truncate text-[11px] font-medium text-slate-800">{lbl}</div>
                            <div className="font-mono text-[9px] text-slate-400">
                              {f.control} · {f.id}
                              {f.required ? ' · req' : ''}
                            </div>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            aria-label="Вверх"
                            onClick={(e) => {
                              e.stopPropagation();
                              commit(reorderUiField(ui, sec.id, fIdx, fIdx - 1, effectiveTabId));
                            }}
                            className="rounded p-0.5 hover:bg-slate-200"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            aria-label="Вниз"
                            onClick={(e) => {
                              e.stopPropagation();
                              commit(reorderUiField(ui, sec.id, fIdx, fIdx + 1, effectiveTabId));
                            }}
                            className="rounded p-0.5 hover:bg-slate-200"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            aria-label="Удалить поле"
                            onClick={(e) => {
                              e.stopPropagation();
                              commit(deleteUiField(ui, sec.id, f.id, effectiveTabId));
                              setSelectedRef(null);
                            }}
                            className="rounded p-0.5 text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {sec.fields.length === 0 && (
                    <p className="py-2 text-center text-[10px] text-slate-400">Выберите элемент в палитре слева</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 3. Field Property Inspector */}
        <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-2.5 text-xs">
          <h3 className="font-semibold text-slate-900">Свойства поля</h3>
          {selectedField && selectedSection ? (
            <div className="space-y-2">
              <label className="block space-y-0.5">
                <span className="text-[11px] text-slate-600">Подпись (RU)</span>
                <input
                  type="text"
                  data-designer-label-ru
                  value={asRu(selectedField.label)}
                  onChange={(e) =>
                    commit(
                      updateUiField(
                        ui,
                        selectedSection.id,
                        selectedField.id,
                        { label: { ru: e.target.value, ...(asEn(selectedField.label) ? { en: asEn(selectedField.label) } : {}) } },
                        effectiveTabId
                      )
                    )
                  }
                  className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                />
              </label>
              <label className="block space-y-0.5">
                <span className="text-[11px] text-slate-600">Подпись (EN)</span>
                <input
                  type="text"
                  data-designer-label-en
                  value={asEn(selectedField.label)}
                  onChange={(e) =>
                    commit(
                      updateUiField(
                        ui,
                        selectedSection.id,
                        selectedField.id,
                        { label: { ru: asRu(selectedField.label), en: e.target.value || undefined } },
                        effectiveTabId
                      )
                    )
                  }
                  className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                />
              </label>
              <label className="block space-y-0.5">
                <span className="text-[11px] text-slate-600">Подсказка (RU)</span>
                <input
                  type="text"
                  value={asRu(selectedField.help)}
                  onChange={(e) =>
                    commit(
                      updateUiField(
                        ui,
                        selectedSection.id,
                        selectedField.id,
                        { help: e.target.value ? { ru: e.target.value, ...(asEn(selectedField.help) ? { en: asEn(selectedField.help) } : {}) } : undefined },
                        effectiveTabId
                      )
                    )
                  }
                  className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                />
              </label>
              <label className="block space-y-0.5">
                <span className="text-[11px] text-slate-600">Тип контрола</span>
                <select
                  value={selectedField.control}
                  onChange={(e) =>
                    commit(
                      updateUiField(
                        ui,
                        selectedSection.id,
                        selectedField.id,
                        { control: e.target.value as BgdConfigUiControl },
                        effectiveTabId
                      )
                    )
                  }
                  className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                >
                  {CONTROL_OPTIONS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-0.5">
                <span className="text-[11px] text-slate-600">Единица измерения</span>
                <input
                  type="text"
                  value={selectedField.unitLabel ?? ''}
                  onChange={(e) =>
                    commit(
                      updateUiField(
                        ui,
                        selectedSection.id,
                        selectedField.id,
                        { unitLabel: e.target.value || undefined },
                        effectiveTabId
                      )
                    )
                  }
                  placeholder="mm, m³/h, deg…"
                  className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                />
              </label>
              <label className="block space-y-0.5">
                <span className="text-[11px] text-slate-600">visibleWhen</span>
                <input
                  type="text"
                  value={selectedField.visibleWhen ?? ''}
                  onChange={(e) =>
                    commit(
                      updateUiField(
                        ui,
                        selectedSection.id,
                        selectedField.id,
                        { visibleWhen: e.target.value || undefined },
                        effectiveTabId
                      )
                    )
                  }
                  placeholder="airflowMode == 'supply'"
                  className="w-full rounded border border-slate-300 px-2 py-1 font-mono text-[11px]"
                />
              </label>
              <label className="block space-y-0.5">
                <span className="text-[11px] text-slate-600">enabledWhen</span>
                <input
                  type="text"
                  value={selectedField.enabledWhen ?? ''}
                  onChange={(e) =>
                    commit(
                      updateUiField(
                        ui,
                        selectedSection.id,
                        selectedField.id,
                        { enabledWhen: e.target.value || undefined },
                        effectiveTabId
                      )
                    )
                  }
                  placeholder="InsulatedPlenum == true"
                  className="w-full rounded border border-slate-300 px-2 py-1 font-mono text-[11px]"
                />
              </label>
              <div className="flex flex-wrap gap-3 pt-1 text-[11px]">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={Boolean(selectedField.readOnly)}
                    onChange={(e) =>
                      commit(updateUiField(ui, selectedSection.id, selectedField.id, { readOnly: e.target.checked }, effectiveTabId))
                    }
                    className="h-3.5 w-3.5 accent-blue-700"
                  />
                  readOnly
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={Boolean(selectedField.required)}
                    onChange={(e) =>
                      commit(updateUiField(ui, selectedSection.id, selectedField.id, { required: e.target.checked }, effectiveTabId))
                    }
                    className="h-3.5 w-3.5 accent-blue-700"
                  />
                  required
                </label>
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-slate-400">Выберите поле в дереве для редактирования.</p>
          )}

          {!compiled.ok && (
            <div data-designer-validation-errors className="rounded border border-red-200 bg-red-50 p-2 text-[10px] text-red-700">
              <div className="font-semibold">Ошибки валидации:</div>
              <ul className="mt-1 list-disc pl-3">
                {compiled.diagnostics.slice(0, 5).map((d, i) => (
                  <li key={i}>{d.code}: {d.message}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* 4. Live Shared Renderer Preview (<BgdConfigForm />) */}
        <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <h3 className="font-semibold text-slate-900">Предпросмотр</h3>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPreviewLocale((l) => (l === 'ru' ? 'en' : 'ru'))}
                className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[10px] uppercase"
              >
                {previewLocale}
              </button>
              <select
                value={previewProfile}
                onChange={(e) => setPreviewProfile(e.target.value as ConfigUiProfile)}
                className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px]"
              >
                <option value="web-full">web-full</option>
                <option value="web-compact">web-compact</option>
                <option value="cad-property-dialog">cad-property-dialog</option>
              </select>
            </div>
          </div>
          {previewIr ? (
            <BgdConfigForm
              ir={previewIr}
              runtimeState={previewRuntime}
              profile={previewProfile}
              locale={previewLocale}
              onChangeParameter={onChangeParameterPreview}
              onSelectType={() => {}}
              onSelectRepresentation={() => {}}
              onChangeSignal={() => {}}
              onDispatchEvent={() => {}}
            />
          ) : (
            <p className="text-[11px] text-red-600">Исправьте ошибки формы для предпросмотра.</p>
          )}
        </div>
      </div>

      {/* Target Profile UI Projection Drawer (A07 + A08 honest contract-only status) */}
      {showProjectionDrawer && (
        <div data-designer-projection-drawer className="shrink-0 rounded-lg border border-blue-200 bg-white p-2.5 text-[11px]">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-900">Проекция UI на целевой профиль</span>
              <select
                aria-label="Целевой профиль"
                value={projectionProfile}
                onChange={(e) => setProjectionProfile(e.target.value as TargetProfileId)}
                className="rounded border border-slate-300 bg-white px-2 py-0.5 font-mono text-[10px]"
              >
                {PROJECTION_PROFILES.map((p) => (
                  <option key={p} value={p}>
                    {p} ({TARGET_PROFILES[p].executionStatus})
                  </option>
                ))}
              </select>
            </div>
            {projectionSummary && (
              <div className="flex items-center gap-2 font-mono text-[10px]">
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">{projectionSummary.executionStatus}</span>
                <span className="text-emerald-700">native: {projectionSummary.nativeCapable}</span>
                <span className="text-amber-700">fallback: {projectionSummary.fallback}</span>
                <span className="text-red-700">unsupported: {projectionSummary.unsupported}</span>
              </div>
            )}
          </div>
          {projectionSummary && projectionSummary.fields.length > 0 ? (
            <div className="max-h-28 overflow-auto">
              <table className="w-full border-collapse text-left font-mono text-[10px]">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-0.5 pr-2">Field</th>
                    <th className="py-0.5 pr-2">Scope</th>
                    <th className="py-0.5 pr-2">Control → Mapped</th>
                    <th className="py-0.5">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {projectionSummary.fields.map((f) => (
                    <tr key={f.fieldId} className="border-b border-slate-50">
                      <td className="py-0.5 pr-2 text-slate-800">{f.fieldLabel}</td>
                      <td className="py-0.5 pr-2 text-slate-500">{f.valueScope}</td>
                      <td className="py-0.5 pr-2 text-slate-700">{f.control} → {f.mappedControl}</td>
                      <td className={f.status === 'native-capable' ? 'text-emerald-700' : f.status === 'fallback' ? 'text-amber-700' : 'text-red-700'}>
                        {f.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-[10px] text-slate-400">Добавьте поля в форму для анализа проекции.</p>
          )}
        </div>
      )}
    </div>
  );
}
