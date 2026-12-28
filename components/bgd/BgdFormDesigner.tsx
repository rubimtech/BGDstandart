'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Plus,
  Trash2,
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

function cloneUi(ui: BgdConfigurationUiDef | undefined, fallbackTitle: string): BgdConfigurationUiDef {
  if (ui) return JSON.parse(JSON.stringify(ui)) as BgdConfigurationUiDef;
  return {
    title: { ru: fallbackTitle },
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

function getAllSections(ui: BgdConfigurationUiDef): BgdConfigUiSectionDef[] {
  if (ui.sections && ui.sections.length > 0) return ui.sections;
  if (ui.tabs && ui.tabs.length > 0) return ui.tabs.flatMap((t) => t.sections);
  return [];
}

/**
 * Minimal Declarative Form Designer (Stage 02.5) — lazy-loaded inside /playground ONLY.
 * Never imported by `/`, `/embed`, or `@bgd/viewer-sdk`.
 */
export function BgdFormDesigner({
  document: doc,
  onChangeConfigurationUI,
  onChangeParameterPreview,
}: BgdFormDesignerProps) {
  const [previewProfile, setPreviewProfile] = useState<ConfigUiProfile>('web-full');
  const [selectedRef, setSelectedRef] = useState<{ sectionIdx: number; fieldIdx: number } | null>(null);

  const ui = useMemo(
    () => cloneUi(doc.configurationUI, doc.object.name),
    [doc.configurationUI, doc.object.name]
  );

  // Edit flat `sections` list for designer simplicity (or first tab's sections if tabbed)
  const isTabbed = Boolean(ui.tabs && ui.tabs.length > 0 && (!ui.sections || ui.sections.length === 0));
  const sections: BgdConfigUiSectionDef[] = isTabbed
    ? ui.tabs![0].sections
    : (ui.sections ?? []);

  const commitSections = (nextSections: BgdConfigUiSectionDef[]) => {
    const nextUi: BgdConfigurationUiDef = isTabbed
      ? {
          ...ui,
          tabs: ui.tabs!.map((t, i) => (i === 0 ? { ...t, sections: nextSections } : t)),
        }
      : { ...ui, sections: nextSections };
    onChangeConfigurationUI(nextUi);
  };

  const addSection = () => {
    const nextId = `sec-${sections.length + 1}`;
    commitSections([
      ...sections,
      { id: nextId, label: { ru: `Группа ${sections.length + 1}` }, kind: 'inputs', columns: 2, fields: [] },
    ]);
  };

  const addFieldFromBinding = (
    bind: BgdConfigUiFieldDef['bind'],
    control: BgdConfigUiControl,
    labelRu: string
  ) => {
    const targetSections = sections.length > 0 ? [...sections] : [{ id: 'sec-main', label: { ru: 'Параметры' }, kind: 'inputs' as const, columns: 2 as const, fields: [] }];
    const sIdx = selectedRef ? Math.min(selectedRef.sectionIdx, targetSections.length - 1) : 0;
    const sec = { ...targetSections[sIdx], fields: [...targetSections[sIdx].fields] };
    const existingIds = new Set(getAllSections(ui).flatMap((s) => s.fields.map((f) => f.id)));
    let seq = existingIds.size + 1;
    while (existingIds.has(`fld-${seq}`)) seq += 1;
    const id = `fld-${seq}`;
    sec.fields.push({ id, bind, control, label: { ru: labelRu }, order: sec.fields.length + 1 });
    targetSections[sIdx] = sec;
    commitSections(targetSections);
    setSelectedRef({ sectionIdx: sIdx, fieldIdx: sec.fields.length - 1 });
  };

  const moveField = (sIdx: number, fIdx: number, dir: -1 | 1) => {
    const target = fIdx + dir;
    if (target < 0 || target >= sections[sIdx].fields.length) return;
    const nextSections = sections.map((s, i) => {
      if (i !== sIdx) return s;
      const fields = [...s.fields];
      const [moved] = fields.splice(fIdx, 1);
      fields.splice(target, 0, moved);
      return { ...s, fields: fields.map((f, idx) => ({ ...f, order: idx + 1 })) };
    });
    commitSections(nextSections);
    setSelectedRef({ sectionIdx: sIdx, fieldIdx: target });
  };

  const deleteField = (sIdx: number, fIdx: number) => {
    const nextSections = sections.map((s, i) => {
      if (i !== sIdx) return s;
      return { ...s, fields: s.fields.filter((_, idx) => idx !== fIdx) };
    });
    commitSections(nextSections);
    setSelectedRef(null);
  };

  const updateSelectedField = (patch: Partial<BgdConfigUiFieldDef>) => {
    if (!selectedRef) return;
    const nextSections = sections.map((s, si) => {
      if (si !== selectedRef.sectionIdx) return s;
      return {
        ...s,
        fields: s.fields.map((f, fi) => (fi === selectedRef.fieldIdx ? { ...f, ...patch } : f)),
      };
    });
    commitSections(nextSections);
  };

  const selectedField =
    selectedRef && sections[selectedRef.sectionIdx]?.fields[selectedRef.fieldIdx]
      ? sections[selectedRef.sectionIdx].fields[selectedRef.fieldIdx]
      : null;

  const compiled = useMemo(() => compileBgd({ ...doc, configurationUI: ui }), [doc, ui]);
  const previewIr = compiled.ok ? compiled.ir : null;
  const previewRuntime = useMemo(
    () => (previewIr ? createBehaviorRuntimeState(previewIr) : null),
    [previewIr]
  );

  const paramEntries = Object.entries(doc.parameters ?? {});
  const signalEntries = Object.entries(doc.signals ?? {});
  const actionIds = Array.from(
    new Set((doc.behavior?.transitions ?? []).map((t) => t.event))
  );

  return (
    <div className="grid h-full min-h-0 grid-cols-1 gap-3 overflow-auto p-3 lg:grid-cols-[210px_1fr_250px_290px]" data-bgd-form-designer>
      {/* 1. Palette */}
      <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-2.5 text-xs">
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
            const lbl = typeof p.label === 'string' ? p.label : (p.label?.ru ?? name);
            return (
              <button
                key={name}
                type="button"
                data-designer-add-param={name}
                onClick={() => addFieldFromBinding({ parameter: name }, defaultCtrl, lbl)}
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
            const lbl = typeof s.label === 'string' ? s.label : (s.label?.ru ?? id);
            const ctrl: BgdConfigUiControl = s.type === 'boolean' ? 'boolean' : s.type === 'enum' ? 'select' : 'readOnly';
            return (
              <button
                key={id}
                type="button"
                onClick={() => addFieldFromBinding({ signal: id }, ctrl, lbl)}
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
                onClick={() => addFieldFromBinding({ action: act }, 'button', act)}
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
            onClick={() => addFieldFromBinding({ selection: 'type' }, 'typePicker', 'Типоразмер')}
            className="w-full rounded border border-slate-200 px-2 py-1 text-left text-[11px] hover:bg-blue-50"
          >
            + Выбор типоразмера
          </button>
        )}
      </div>

      {/* 2. Tree */}
      <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-2.5 text-xs">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-slate-900">Структура формы</h3>
          <button
            type="button"
            onClick={addSection}
            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium hover:bg-slate-50"
          >
            <Plus className="h-3 w-3" /> Группа
          </button>
        </div>

        <div className="space-y-2">
          {sections.map((sec, sIdx) => (
            <div key={sec.id} className="rounded border border-slate-200 p-2">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="font-semibold text-slate-800">
                  {typeof sec.label === 'string' ? sec.label : sec.label.ru}
                </span>
                <span className="font-mono text-[10px] text-slate-400">{sec.fields.length} полей</span>
              </div>
              <div className="space-y-1">
                {sec.fields.map((f, fIdx) => {
                  const isSel = selectedRef?.sectionIdx === sIdx && selectedRef?.fieldIdx === fIdx;
                  const lbl = typeof f.label === 'string' ? f.label : (f.label?.ru ?? f.id);
                  return (
                    <div
                      key={f.id}
                      onClick={() => setSelectedRef({ sectionIdx: sIdx, fieldIdx: fIdx })}
                      className={`flex cursor-pointer items-center justify-between gap-1 rounded border px-2 py-1 ${
                        isSel ? 'border-blue-600 bg-blue-50' : 'border-slate-100 hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[11px] font-medium text-slate-800">{lbl}</div>
                        <div className="font-mono text-[9px] text-slate-400">{f.control} · {f.id}</div>
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          aria-label="Вверх"
                          onClick={(e) => { e.stopPropagation(); moveField(sIdx, fIdx, -1); }}
                          className="rounded p-0.5 hover:bg-slate-200"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          aria-label="Вниз"
                          onClick={(e) => { e.stopPropagation(); moveField(sIdx, fIdx, 1); }}
                          className="rounded p-0.5 hover:bg-slate-200"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          aria-label="Удалить поле"
                          onClick={(e) => { e.stopPropagation(); deleteField(sIdx, fIdx); }}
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
      <div className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-2.5 text-xs">
        <h3 className="font-semibold text-slate-900">Свойства поля</h3>
        {selectedField ? (
          <div className="space-y-2">
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-600">Подпись (RU)</span>
              <input
                type="text"
                value={typeof selectedField.label === 'string' ? selectedField.label : (selectedField.label?.ru ?? '')}
                onChange={(e) => updateSelectedField({
                  label: {
                    ru: e.target.value,
                    ...(typeof selectedField.label === 'object' && selectedField.label?.en
                      ? { en: selectedField.label.en }
                      : {}),
                  },
                })}
                className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-600">Тип контрола</span>
              <select
                value={selectedField.control}
                onChange={(e) => updateSelectedField({ control: e.target.value as BgdConfigUiControl })}
                className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
              >
                {CONTROL_OPTIONS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-600">Единица измерения</span>
              <input
                type="text"
                value={selectedField.unitLabel ?? ''}
                onChange={(e) => updateSelectedField({ unitLabel: e.target.value || undefined })}
                placeholder="mm, m³/h, deg…"
                className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-600">Условие видимости (visibleWhen)</span>
              <input
                type="text"
                value={selectedField.visibleWhen ?? ''}
                onChange={(e) => updateSelectedField({ visibleWhen: e.target.value || undefined })}
                placeholder="airflowMode == 'supply'"
                className="w-full rounded border border-slate-300 px-2 py-1 font-mono text-[11px]"
              />
            </label>
            <label className="flex items-center gap-2 pt-1 text-[11px]">
              <input
                type="checkbox"
                checked={Boolean(selectedField.readOnly)}
                onChange={(e) => updateSelectedField({ readOnly: e.target.checked })}
                className="h-3.5 w-3.5 accent-blue-700"
              />
              Только чтение (readOnly)
            </label>
          </div>
        ) : (
          <p className="text-[11px] text-slate-400">Выберите поле в дереве для редактирования.</p>
        )}

        {!compiled.ok && (
          <div className="rounded border border-red-200 bg-red-50 p-2 text-[10px] text-red-700">
            <div className="font-semibold">Ошибки валидации:</div>
            <ul className="mt-1 list-disc pl-3">
              {compiled.diagnostics.slice(0, 4).map((d, i) => (
                <li key={i}>{d.code}: {d.message}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* 4. Live Preview */}
      <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs">
        <div className="flex items-center justify-between gap-1">
          <h3 className="font-semibold text-slate-900">Предпросмотр</h3>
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
        {previewIr ? (
          <BgdConfigForm
            ir={previewIr}
            runtimeState={previewRuntime}
            profile={previewProfile}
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
  );
}
