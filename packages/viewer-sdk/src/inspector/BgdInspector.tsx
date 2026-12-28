'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Copy,
  Download,
  Info,
  RotateCcw,
} from 'lucide-react';
import type {
  BehaviorRuntimeState,
  BgdCanonicalIR,
  BgdDiagnostic,
  BgdDocument,
  BgdRepresentationName,
  ExprValue,
  IrResolvedParameter,
} from '@bgd/core';
import type { AdapterBuildReport } from '@bgd/adapter-sdk';
import { BgdConfigForm } from '../forms/BgdConfigForm';

type InspectorTab = 'params' | 'geometry' | 'connectors' | 'json' | 'diagnostics';

export interface BgdInspectorProps {
  document: BgdDocument | null;
  ir: BgdCanonicalIR | null;
  report: AdapterBuildReport | null;
  diagnostics: BgdDiagnostic[];
  activeTypeId: string | null;
  overrides: Record<string, number | boolean>;
  representation: BgdRepresentationName | 'default';
  readOnly: boolean;
  selectedOutputId: string | null;
  onSelectType: (typeId: string | null) => void;
  onChangeParameter: (name: string, value: number | boolean) => void;
  onResetParameters: () => void;
  onSelectRepresentation: (rep: BgdRepresentationName | 'default') => void;
  onSelectOutput: (outputId: string | null) => void;
  onSelectDiagnostic?: (diag: BgdDiagnostic) => void;
  runtimeState?: BehaviorRuntimeState | null;
  onChangeSignal?: (signalId: string, value: ExprValue) => void;
  onDispatchEvent?: (event: string) => void;
  compact?: boolean;
}

function fmtNum(v: number, digits = 2): string {
  if (!Number.isFinite(v)) return '—';
  const rounded = Math.round(v * 10 ** digits) / 10 ** digits;
  return String(rounded);
}

function unitForParam(p: IrResolvedParameter): string {
  if (p.displayUnit) return p.displayUnit;
  if (p.type === 'length') return 'mm';
  if (p.type === 'angle') return 'deg';
  if (p.type === 'integer') return 'int';
  if (p.type === 'boolean') return 'bool';
  return '';
}

export function BgdInspector({
  document,
  ir,
  report,
  diagnostics,
  activeTypeId,
  overrides,
  representation,
  readOnly,
  selectedOutputId,
  onSelectType,
  onChangeParameter,
  onResetParameters,
  onSelectRepresentation,
  onSelectOutput,
  onSelectDiagnostic,
  runtimeState = null,
  onChangeSignal,
  onDispatchEvent,
  compact = false,
}: BgdInspectorProps) {
  const [tab, setTab] = useState<InspectorTab>('params');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [draftInputs, setDraftInputs] = useState<Record<string, string>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const errorCount = diagnostics.filter((d) => d.severity === 'error').length;
  const warningCount = diagnostics.filter((d) => d.severity === 'warning').length;

  const groupedParams = useMemo(() => {
    if (!ir) return [];
    const map = new Map<string, IrResolvedParameter[]>();
    for (const name of Object.keys(ir.parameters)) {
      const p = ir.parameters[name];
      const groupName = p.group ?? (p.source === 'computed' ? 'Расчётные параметры' : 'Параметры');
      const list = map.get(groupName) ?? [];
      list.push(p);
      map.set(groupName, list);
    }
    return Array.from(map.entries()).map(([groupName, params]) => ({
      groupName,
      params: params.sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.name.localeCompare(b.name)),
    }));
  }, [ir]);

  const currentJsonText = useMemo(() => {
    if (!document) return '';
    return JSON.stringify(document, null, 2);
  }, [document]);

  const handleCopy = async (text: string, key: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  const handleDownloadJson = (): void => {
    if (!document) return;
    const blob = new Blob([currentJsonText], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = globalThis.document.createElement('a');
    a.href = url;
    a.download = `${document.object.id}.bgd.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleNumericInput = (p: IrResolvedParameter, raw: string): void => {
    setDraftInputs((prev) => ({ ...prev, [p.name]: raw }));
    const trimmed = raw.trim();
    if (!trimmed) {
      setFieldErrors((prev) => ({ ...prev, [p.name]: 'Введите число' }));
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      setFieldErrors((prev) => ({ ...prev, [p.name]: 'Некорректное число' }));
      return;
    }
    if (p.type === 'integer' && !Number.isInteger(parsed)) {
      setFieldErrors((prev) => ({ ...prev, [p.name]: 'Требуется целое число' }));
      return;
    }
    if (p.min !== undefined && parsed < p.min) {
      setFieldErrors((prev) => ({ ...prev, [p.name]: `Мин. ${p.min}` }));
      return;
    }
    if (p.max !== undefined && parsed > p.max) {
      setFieldErrors((prev) => ({ ...prev, [p.name]: `Макс. ${p.max}` }));
      return;
    }
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[p.name];
      return next;
    });
    onChangeParameter(p.name, parsed);
  };

  const tabs: Array<{ id: InspectorTab; label: string }> = [
    { id: 'params', label: 'Параметры' },
    { id: 'geometry', label: 'Геометрия' },
    { id: 'connectors', label: 'Порты' },
    { id: 'json', label: 'JSON' },
    {
      id: 'diagnostics',
      label: errorCount > 0 ? `Диагн. (${errorCount})` : warningCount > 0 ? `Диагн. (${warningCount})` : 'Диагн.',
    },
  ];

  return (
    <aside className="flex h-full w-full flex-col border-l border-slate-200 bg-white text-slate-900">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-3 py-2.5">
        <div className="min-w-0">
          <div className="truncate text-xs font-semibold text-slate-900">
            {ir?.object.name ?? 'Инспектор BGD'}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 font-mono tabular-nums">
            <span>{ir ? `v${ir.sourceSchemaVersion}` : '—'}</span>
            {ir?.migration.migrated && (
              <>
                <span aria-hidden="true">·</span>
                <span>IR v{ir.irVersion}</span>
              </>
            )}
            {readOnly && (
              <>
                <span aria-hidden="true">·</span>
                <span>Только чтение</span>
              </>
            )}
          </div>
        </div>
        {Object.keys(overrides).length > 0 && !readOnly && (
          <button
            type="button"
            onClick={() => {
              setDraftInputs({});
              setFieldErrors({});
              onResetParameters();
            }}
            title="Сбросить переопределения параметров"
            className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Сброс</span>
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-0.5 overflow-x-auto border-b border-slate-200 bg-slate-50/70 px-2 py-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`whitespace-nowrap shrink-0 rounded px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              tab === t.id
                ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Body */}
      <div className={`flex-1 overflow-y-auto ${compact ? 'p-2.5' : 'p-3'}`}>
        {tab === 'params' && ir && (
          <div className="space-y-4">
            {ir.configurationUI ? (
              <BgdConfigForm
                ir={ir}
                runtimeState={runtimeState}
                profile={compact ? 'web-compact' : undefined}
                readOnly={readOnly}
                onChangeParameter={(name, value) => {
                  if (typeof value === 'number' || typeof value === 'boolean') {
                    onChangeParameter(name, value);
                  }
                }}
                onSelectType={onSelectType}
                onSelectRepresentation={onSelectRepresentation}
                onChangeSignal={(sigId, val) => onChangeSignal?.(sigId, val)}
                onDispatchEvent={(evt) => onDispatchEvent?.(evt)}
                onResetParameters={onResetParameters}
              />
            ) : (
              <>
            {/* Types selector */}
            {ir.availableTypes.length > 0 && (
              <div className="space-y-1.5">
                <label className="block text-[11px] font-medium text-slate-600" htmlFor="bgd-type-select">
                  Типоразмер
                </label>
                <select
                  id="bgd-type-select"
                  value={activeTypeId ?? ''}
                  disabled={readOnly}
                  onChange={(e) => {
                    setDraftInputs({});
                    setFieldErrors({});
                    onSelectType(e.target.value || null);
                  }}
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600 disabled:bg-slate-50 disabled:text-slate-500"
                >
                  <option value="">По умолчанию (defaults)</option>
                  {ir.availableTypes.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name ? `${t.id} — ${t.name}` : t.id}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Representation / LOD selector */}
            {ir.availableRepresentations.length > 1 && (
              <div className="space-y-1.5">
                <span className="block text-[11px] font-medium text-slate-600">Представление (детализация)</span>
                <div className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5">
                  {ir.availableRepresentations.map((rep) => (
                    <button
                      key={rep}
                      type="button"
                      disabled={readOnly}
                      onClick={() => onSelectRepresentation(rep)}
                      className={`flex-1 rounded px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-60 ${
                        representation === rep
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {rep === 'default' ? 'Станд.' : rep === 'coarse' ? 'Coarse' : 'Detailed'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Grouped parameters */}
            {groupedParams.map(({ groupName, params }) => (
              <div key={groupName} className="space-y-2">
                <h3 className="border-b border-slate-100 pb-1 text-[11px] font-semibold text-slate-700">
                  {groupName}
                </h3>
                <div className="space-y-2">
                  {params.map((p) => {
                    const isComputed = p.source === 'computed';
                    const unit = unitForParam(p);
                    const err = fieldErrors[p.name];
                    const inputVal =
                      draftInputs[p.name] !== undefined
                        ? draftInputs[p.name]
                        : typeof p.value === 'number'
                          ? String(fmtNum(p.value, 3))
                          : '';

                    return (
                      <div key={p.name} className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor={`param-${p.name}`}
                            className="truncate text-xs text-slate-700"
                            title={p.description ?? p.name}
                          >
                            <span className="font-mono font-medium text-slate-900">{p.name}</span>
                            {p.label && <span className="ml-1.5 text-[11px] text-slate-500">{p.label}</span>}
                          </label>
                          <span className="shrink-0 font-mono text-[10px] text-slate-400">
                            {isComputed ? 'calc' : p.source === 'override' ? 'изм.' : p.source === 'type' ? 'тип' : 'баз.'}
                          </span>
                        </div>

                        {p.type === 'boolean' ? (
                          <div className="flex items-center justify-between rounded-md border border-slate-200 px-2.5 py-1.5 text-xs">
                            <span className="font-mono text-slate-700">{String(p.value)}</span>
                            <input
                              id={`param-${p.name}`}
                              type="checkbox"
                              checked={Boolean(p.value)}
                              disabled={readOnly || isComputed}
                              onChange={(e) => onChangeParameter(p.name, e.target.checked)}
                              className="h-3.5 w-3.5 accent-blue-600"
                            />
                          </div>
                        ) : isComputed ? (
                          <div className="flex items-center justify-between gap-2 rounded-md border border-slate-100 bg-slate-50 px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-700">
                            <span>
                              {fmtNum(Number(p.value), 3)} {unit}
                            </span>
                            {p.expression && (
                              <span className="truncate text-[10px] text-slate-400" title={p.expression}>
                                = {p.expression}
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <input
                              id={`param-${p.name}`}
                              type="number"
                              step={p.type === 'integer' ? 1 : 'any'}
                              value={inputVal}
                              disabled={readOnly}
                              onChange={(e) => handleNumericInput(p, e.target.value)}
                              onBlur={() => {
                                if (!fieldErrors[p.name]) {
                                  setDraftInputs((prev) => {
                                    const next = { ...prev };
                                    delete next[p.name];
                                    return next;
                                  });
                                }
                              }}
                              className={`w-full rounded-md border px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:outline-none focus:ring-1 disabled:bg-slate-50 disabled:text-slate-500 ${
                                err
                                  ? 'border-red-400 focus:border-red-500 focus:ring-red-500'
                                  : 'border-slate-200 focus:border-blue-600 focus:ring-blue-600'
                              }`}
                            />
                            {unit && <span className="w-8 shrink-0 font-mono text-[11px] text-slate-500">{unit}</span>}
                          </div>
                        )}

                        {err && <p className="text-[11px] text-red-600">{err}</p>}
                        {!err && !isComputed && (p.min !== undefined || p.max !== undefined) && (
                          <p className="font-mono text-[10px] tabular-nums text-slate-400">
                            {p.min ?? '−∞'} … {p.max ?? '+∞'} {unit}
                          </p>
                        )}
                        {p.dependents.length > 0 && (
                          <p className="font-mono text-[10px] text-slate-400">
                            Влияет на: {p.dependents.join(', ')}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}

            {/* Constraints summary */}
            {ir.constraints.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <h3 className="border-b border-slate-100 pb-1 text-[11px] font-semibold text-slate-700">
                  Ограничения
                </h3>
                {ir.constraints.map((c) => (
                  <div key={c.id} className="flex items-start gap-1.5 text-[11px]">
                    <span className={c.passed ? 'text-emerald-700' : 'text-red-700'}>
                      {c.passed ? 'OK' : 'ERR'}
                    </span>
                    <span className="font-mono text-slate-600">{c.expression}</span>
                  </div>
                ))}
              </div>
            )}
              </>
            )}
          </div>
        )}

        {tab === 'geometry' && ir && (
          <div className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <h3 className="border-b border-slate-100 pb-1 text-[11px] font-semibold text-slate-700">
                Метрики сетки (tessellated mesh)
              </h3>
              <dl className="grid grid-cols-[1fr_auto] gap-x-2 gap-y-1 font-mono text-[11px] tabular-nums">
                <dt className="text-slate-500">Габариты X×Y×Z</dt>
                <dd className="text-right text-slate-900">
                  {report ? `${fmtNum(report.boundsMm.size[0], 1)} × ${fmtNum(report.boundsMm.size[1], 1)} × ${fmtNum(report.boundsMm.size[2], 1)} mm` : '—'}
                </dd>
                <dt className="text-slate-500">Выходных тел</dt>
                <dd className="text-right text-slate-900">{report?.outputCount ?? ir.outputs.length}</dd>
                <dt className="text-slate-500">Треугольников</dt>
                <dd className="text-right text-slate-900">{report?.totalTriangles.toLocaleString('ru-RU') ?? '—'}</dd>
                <dt className="text-slate-500">Прибл. объём</dt>
                <dd className="text-right text-slate-900">
                  {report?.volume.volumeCm3 !== null && report?.volume.volumeCm3 !== undefined
                    ? `${fmtNum(report.volume.volumeCm3, 2)} см³`
                    : '—'}
                </dd>
                <dt className="text-slate-500">Время CSG-сборки</dt>
                <dd className="text-right text-slate-900">{report ? `${fmtNum(report.buildTimeMs, 1)} ms` : '—'}</dd>
                <dt className="text-slate-500">IR SHA-256</dt>
                <dd className="text-right text-slate-700" title={ir.hash}>
                  {ir.hash.slice(0, 12)}…
                </dd>
              </dl>
              {report && (
                <p className="text-[10px] leading-relaxed text-slate-500">{report.volume.note}</p>
              )}
            </div>

            {/* BGD 0.3.0 declarative sections */}
            {(Object.keys(ir.views2d).length > 0 ||
              Object.keys(ir.symbols).length > 0 ||
              ir.kinematics.length > 0 ||
              ir.flows.length > 0 ||
              ir.decals.length > 0) && (
              <div className="space-y-1.5">
                <h3 className="border-b border-slate-100 pb-1 text-[11px] font-semibold text-slate-700">
                  Секции BGD v{ir.irVersion}
                </h3>
                <dl className="grid grid-cols-[1fr_auto] gap-x-2 gap-y-1 font-mono text-[11px] tabular-nums">
                  <dt className="text-slate-500">2D-виды (views2d)</dt>
                  <dd className="text-right text-slate-900">{Object.keys(ir.views2d).length}</dd>
                  <dt className="text-slate-500">Символы УГО (symbols)</dt>
                  <dd className="text-right text-slate-900">{Object.keys(ir.symbols).length}</dd>
                  <dt className="text-slate-500">Кинематика (kinematics)</dt>
                  <dd className="text-right text-slate-900">{ir.kinematics.length}</dd>
                  <dt className="text-slate-500">Потоки/CFD (flows)</dt>
                  <dd className="text-right text-slate-900">{ir.flows.length}</dd>
                  <dt className="text-slate-500">Декали/дисплеи (decals)</dt>
                  <dd className="text-right text-slate-900">{ir.decals.length}</dd>
                </dl>
              </div>
            )}

            {/* Active outputs */}
            <div className="space-y-1.5">
              <h3 className="border-b border-slate-100 pb-1 text-[11px] font-semibold text-slate-700">
                Выходные тела ({ir.outputs.length})
              </h3>
              <div className="space-y-1">
                {ir.outputs.map((outId) => {
                  const active = selectedOutputId === outId;
                  const metric = report?.outputs.find((o) => o.outputId === outId);
                  return (
                    <button
                      key={outId}
                      type="button"
                      onClick={() => onSelectOutput(active ? null : outId)}
                      className={`flex w-full items-center justify-between rounded border px-2 py-1.5 text-left font-mono text-[11px] transition-colors ${
                        active
                          ? 'border-blue-600 bg-blue-50 text-blue-900'
                          : 'border-slate-200 hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <span className="truncate font-medium">{outId}</span>
                      <span className="shrink-0 tabular-nums text-[10px] text-slate-500">
                        {metric ? `${metric.triangleCount} tris` : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Evaluated DAG nodes */}
            <div className="space-y-1.5">
              <h3 className="border-b border-slate-100 pb-1 text-[11px] font-semibold text-slate-700">
                Граф операций (топологический порядок)
              </h3>
              <ol className="space-y-1">
                {ir.nodes.map((node, idx) => (
                  <li
                    key={node.id}
                    className="flex items-center justify-between gap-2 rounded bg-slate-50 px-2 py-1 font-mono text-[11px]"
                  >
                    <span className="truncate text-slate-800">
                      <span className="mr-1.5 text-slate-400">{idx + 1}.</span>
                      {node.id}
                    </span>
                    <span className="shrink-0 text-[10px] text-slate-500">{node.op}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}

        {tab === 'connectors' && ir && (
          <div className="space-y-2">
            {ir.connectors.length === 0 ? (
              <p className="text-xs text-slate-500">В этом объекте коннекторы не объявлены.</p>
            ) : (
              ir.connectors.map((c) => (
                <div key={c.id} className="space-y-1 rounded-md border border-slate-200 p-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-slate-900">{c.id}</span>
                    <span className="text-[11px] text-slate-500">
                      {c.domain} · {c.shape}
                    </span>
                  </div>
                  {c.label && <div className="text-[11px] text-slate-600">{c.label}</div>}
                  <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 pt-1 font-mono text-[10px] tabular-nums text-slate-600">
                    <dt className="text-slate-400">Размер:</dt>
                    <dd>
                      {c.shape === 'round'
                        ? `Ø${fmtNum(c.diameter, 1)} mm`
                        : `${fmtNum(c.width, 1)} × ${fmtNum(c.height, 1)} mm`}
                    </dd>
                    <dt className="text-slate-400">origin:</dt>
                    <dd>[{c.origin.map((v) => fmtNum(v, 1)).join(', ')}]</dd>
                    <dt className="text-slate-400">dir:</dt>
                    <dd>[{c.direction.map((v) => fmtNum(v, 3)).join(', ')}]</dd>
                    {c.shape === 'rect' && (
                      <>
                        <dt className="text-slate-400">up:</dt>
                        <dd>[{c.up.map((v) => fmtNum(v, 3)).join(', ')}]</dd>
                      </>
                    )}
                    {c.inwardOffsetMm !== 0 && (
                      <>
                        <dt className="text-slate-400">inward:</dt>
                        <dd>{fmtNum(c.inwardOffsetMm, 1)} mm</dd>
                      </>
                    )}
                  </dl>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'json' && (
          <div className="flex h-full flex-col gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleCopy(currentJsonText, 'json')}
                className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
              >
                {copiedKey === 'json' ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                <span>{copiedKey === 'json' ? 'Скопировано' : 'Копировать'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadJson}
                className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3 w-3" />
                <span>Скачать .bgd.json</span>
              </button>
            </div>
            <pre className="flex-1 overflow-auto rounded-md border border-slate-200 bg-slate-50 p-2.5 font-mono text-[11px] leading-relaxed text-slate-800">
              {currentJsonText || '// Документ не загружен'}
            </pre>
          </div>
        )}

        {tab === 'diagnostics' && (
          <div className="space-y-2 text-xs">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-2 text-[11px] font-mono tabular-nums text-slate-600">
              <span>Схема: {ir ? `v${ir.sourceSchemaVersion}` : '—'}</span>
              <span aria-hidden="true">·</span>
              <span className={errorCount > 0 ? 'font-semibold text-red-700' : 'text-emerald-700'}>
                Ошибки: {errorCount}
              </span>
              <span aria-hidden="true">·</span>
              <span className={warningCount > 0 ? 'font-semibold text-amber-700' : 'text-slate-500'}>
                Предупр.: {warningCount}
              </span>
            </div>

            {diagnostics.length === 0 ? (
              <p className="text-xs text-emerald-700">Проблем не обнаружено.</p>
            ) : (
              diagnostics.map((d, idx) => {
                const Icon =
                  d.severity === 'error'
                    ? AlertCircle
                    : d.severity === 'warning'
                      ? AlertTriangle
                      : Info;
                const colorClass =
                  d.severity === 'error'
                    ? 'border-red-200 bg-red-50 text-red-900'
                    : d.severity === 'warning'
                      ? 'border-amber-200 bg-amber-50 text-amber-900'
                      : 'border-slate-200 bg-slate-50 text-slate-800';
                return (
                  <button
                    key={`${d.code}-${d.path}-${idx}`}
                    type="button"
                    onClick={() => onSelectDiagnostic?.(d)}
                    className={`flex w-full items-start gap-2 rounded-md border p-2 text-left text-[11px] transition-opacity hover:opacity-90 ${colorClass}`}
                  >
                    <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                        <span className="font-semibold">{d.code}</span>
                        <span>· {d.category}</span>
                        <span>· {d.path}</span>
                      </div>
                      <p className="leading-snug">{d.message}</p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
