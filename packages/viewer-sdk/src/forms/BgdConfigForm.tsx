'use client';

import React, { useMemo, useState } from 'react';
import {
  evaluateBooleanExpression,
  type BehaviorRuntimeState,
  type BgdCanonicalIR,
  type BgdConfigUiFieldDef,
  type ConfigUiProfile,
  type ExprValue,
  type IrConfigUiField,
  type IrConfigUiSection,
  type LocalizedText,
} from '@bgd/core';

export interface BgdConfigFormProps {
  ir: BgdCanonicalIR;
  runtimeState: BehaviorRuntimeState | null;
  profile?: ConfigUiProfile;
  locale?: 'ru' | 'en';
  readOnly?: boolean;
  onChangeParameter: (name: string, value: number | boolean | string) => void;
  onSelectType: (typeId: string | null) => void;
  onSelectRepresentation: (rep: 'default' | 'coarse' | 'detailed') => void;
  onChangeSignal: (signalId: string, value: ExprValue) => void;
  onDispatchEvent: (event: string) => void;
  onResetParameters?: () => void;
}

function getLabel(loc: LocalizedText | undefined, locale: 'ru' | 'en', fallback = ''): string {
  if (!loc) return fallback;
  if (typeof loc === 'string') return loc;
  return locale === 'en' && loc.en ? loc.en : loc.ru;
}

function evalCond(expr: string | undefined, env: Record<string, ExprValue>): boolean {
  if (!expr) return true;
  try {
    return evaluateBooleanExpression(expr, env);
  } catch {
    return false;
  }
}

/**
 * Neutral, schema-driven Configuration UI renderer for @bgd/viewer-sdk.
 * Strictly separates engineering inputs (parameters), calculated outputs, and runtime controls (signals/events).
 * Lightweight: zero dependency on Form Designer or JSON editors.
 */
export function BgdConfigForm({
  ir,
  runtimeState,
  profile,
  locale = 'ru',
  readOnly = false,
  onChangeParameter,
  onSelectType,
  onSelectRepresentation,
  onChangeSignal,
  onDispatchEvent,
  onResetParameters,
}: BgdConfigFormProps) {
  const ui = ir.configurationUI;
  const effectiveProfile: ConfigUiProfile = profile ?? ui?.defaultProfile ?? 'web-full';
  const [activeTabId, setActiveTabId] = useState<string>(() => ui?.tabs[0]?.id ?? '');

  const evalEnv = useMemo<Record<string, ExprValue>>(() => {
    const env: Record<string, ExprValue> = {};
    for (const [k, p] of Object.entries(ir.parameters)) {
      env[k] = p.value;
    }
    if (runtimeState) {
      for (const [k, v] of Object.entries(runtimeState.signals)) {
        env[k] = v;
      }
      env.state = runtimeState.state;
    }
    return env;
  }, [ir.parameters, runtimeState]);

  if (!ui) return null;

  const isCompact = effectiveProfile === 'web-compact';
  const isCadDialog = effectiveProfile === 'cad-property-dialog';

  const currentTab = ui.tabs.length > 0
    ? (ui.tabs.find((t) => t.id === activeTabId) ?? ui.tabs[0])
    : null;
  const visibleSections: IrConfigUiSection[] = (currentTab ? currentTab.sections : ui.sections).filter((s) =>
    evalCond(s.visibleWhen, evalEnv)
  );

  const renderField = (field: IrConfigUiField) => {
    if (!evalCond(field.visibleWhen, evalEnv)) return null;
    const enabled = !readOnly && !field.readOnly && evalCond(field.enabledWhen, evalEnv);
    const label = getLabel(field.label, locale, field.id);
    const help = field.help ? getLabel(field.help, locale) : '';
    const spanClass =
      isCadDialog || field.layoutHint === 'full'
        ? 'col-span-full'
        : field.layoutHint === 'third'
          ? 'col-span-1'
          : '';

    const scopeBadge =
      field.valueScope === 'runtime'
        ? { text: 'RT', cls: 'bg-amber-100 text-amber-800' }
        : field.valueScope === 'computed' || field.valueScope === 'metric'
          ? { text: 'FX', cls: 'bg-slate-200 text-slate-700' }
          : null;

    // 1. Action button (runtime FSM event or reset)
    if ('action' in field.bind) {
      const actionName = field.bind.action;
      return (
        <div key={field.id} className={spanClass}>
          <button
            type="button"
            disabled={!enabled}
            onClick={() => {
              if (actionName === 'reset' && !ir.behavior) onResetParameters?.();
              else onDispatchEvent(actionName);
            }}
            data-bgd-action={actionName}
            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800 disabled:opacity-50"
          >
            {label}
          </button>
        </div>
      );
    }

    // 2. Type / Representation selector
    if ('selection' in field.bind) {
      const isType = field.bind.selection === 'type';
      return (
        <label key={field.id} className={`flex flex-col gap-1 ${spanClass}`}>
          <span className="text-[11px] font-medium text-slate-600">{label}</span>
          <select
            disabled={!enabled}
            value={isType ? (ir.activeTypeId ?? '') : ir.activeRepresentation}
            onChange={(e) => {
              if (isType) onSelectType(e.target.value || null);
              else onSelectRepresentation((e.target.value || 'default') as 'default' | 'coarse' | 'detailed');
            }}
            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800"
          >
            {isType ? (
              <>
                <option value="">По умолчанию</option>
                {ir.availableTypes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name ?? t.id}
                  </option>
                ))}
              </>
            ) : (
              ir.availableRepresentations.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))
            )}
          </select>
        </label>
      );
    }

    // 3. Flow metric read-only output
    if ('metric' in field.bind) {
      const metricId = field.bind.metric;
      const found = ir.flowsV04.flatMap((f) => f.field.metrics).find((m) => m.id === metricId);
      return (
        <div key={field.id} className={`flex items-center justify-between rounded border border-slate-200 bg-slate-50 px-2 py-1 ${spanClass}`}>
          <span className="text-[11px] text-slate-600">{label}</span>
          <span className="font-mono text-xs font-semibold tabular-nums text-slate-900">
            {found ? found.value : '—'} {field.unitLabel ?? found?.unit ?? ''}
          </span>
        </div>
      );
    }

    // 4. Parameter or Signal
    const paramKey = 'parameter' in field.bind ? field.bind.parameter : null;
    const signalKey = 'signal' in field.bind ? field.bind.signal : null;
    const isParam = paramKey !== null;
    const targetId = paramKey ?? signalKey ?? '';
    const paramDef = isParam ? ir.parameters[targetId] : undefined;
    const sigDef = !isParam ? ir.signals[targetId] : undefined;
    const currentVal: ExprValue = isParam
      ? (paramDef?.value ?? 0)
      : (runtimeState?.signals[targetId] ?? sigDef?.defaultValue ?? 0);
    const unit = field.unitLabel ?? (isParam ? paramDef?.displayUnit : sigDef?.unit) ?? '';
    const min = isParam ? paramDef?.min : sigDef?.min;
    const max = isParam ? paramDef?.max : sigDef?.max;
    const step = isParam ? (paramDef?.step ?? (paramDef?.type === 'integer' ? 1 : 0.1)) : (sigDef?.step ?? 0.1);
    const options = isParam ? (paramDef?.options ?? []) : (sigDef?.options ?? []);
    const handleChange = (val: ExprValue) => {
      if (isParam) onChangeParameter(targetId, val);
      else onChangeSignal(targetId, val);
    };

    if (field.control === 'readOnly' || field.readOnly) {
      const displayStr =
        typeof currentVal === 'number'
          ? Number.isInteger(currentVal)
            ? String(currentVal)
            : currentVal.toFixed(2)
          : String(currentVal);
      return (
        <div
          key={field.id}
          title={help || undefined}
          data-bgd-signal={!isParam ? targetId : undefined}
          data-bgd-param={isParam ? targetId : undefined}
          className={`flex items-center justify-between gap-2 rounded border border-slate-200 bg-slate-50 px-2 py-1 ${spanClass}`}
        >
          <span className="flex min-w-0 items-center gap-1 truncate text-[11px] text-slate-600">
            <span className="truncate">{label}</span>
            {scopeBadge && !isCompact && (
              <span className={`shrink-0 rounded px-1 text-[9px] font-semibold ${scopeBadge.cls}`}>
                {scopeBadge.text}
              </span>
            )}
          </span>
          <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-slate-900">
            {displayStr}
            {unit ? ` ${unit}` : ''}
          </span>
        </div>
      );
    }

    if (field.control === 'boolean') {
      return (
        <label key={field.id} className={`flex cursor-pointer items-center justify-between gap-2 rounded border border-slate-200 bg-white px-2 py-1.5 ${spanClass}`}>
          <span className="text-[11px] font-medium text-slate-700">{label}</span>
          <input
            type="checkbox"
            disabled={!enabled}
            checked={Boolean(currentVal)}
            onChange={(e) => handleChange(e.target.checked)}
            className="h-3.5 w-3.5 accent-blue-700"
          />
        </label>
      );
    }

    if (field.control === 'radio') {
      return (
        <div key={field.id} className={`flex flex-col gap-1 ${spanClass}`} role="radiogroup" aria-label={label}>
          <span className="text-[11px] font-medium text-slate-600">
            {label}
            {field.required && <span className="ml-0.5 text-red-600">*</span>}
          </span>
          <div className="flex flex-wrap gap-1">
            {options.map((opt) => {
              const selected = String(currentVal) === String(opt.value);
              return (
                <button
                  key={String(opt.value)}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={!enabled}
                  onClick={() => handleChange(opt.value)}
                  className={`rounded border px-2 py-1 text-[11px] font-medium disabled:opacity-50 ${
                    selected
                      ? 'border-blue-600 bg-blue-50 text-blue-800'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {getLabel(opt.label, locale, String(opt.value))}
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    if (field.control === 'color') {
      const hex = typeof currentVal === 'string' && /^#[0-9a-fA-F]{6}$/.test(currentVal) ? currentVal : '#2563eb';
      return (
        <label key={field.id} className={`flex items-center justify-between gap-2 rounded border border-slate-200 bg-white px-2 py-1 ${spanClass}`}>
          <span className="text-[11px] font-medium text-slate-700">
            {label}
            {field.required && <span className="ml-0.5 text-red-600">*</span>}
          </span>
          <input
            type="color"
            disabled={!enabled}
            value={hex}
            onChange={(e) => handleChange(e.target.value)}
            className="h-6 w-10 cursor-pointer rounded border border-slate-300 bg-transparent p-0"
          />
        </label>
      );
    }

    if (field.control === 'select') {
      return (
        <label key={field.id} className={`flex flex-col gap-1 ${spanClass}`}>
          <span className="text-[11px] font-medium text-slate-600">
            {label}
            {field.required && <span className="ml-0.5 text-red-600">*</span>}
          </span>
          <select
            disabled={!enabled}
            required={Boolean(field.required)}
            value={String(currentVal)}
            onChange={(e) => {
              const raw = e.target.value;
              const matched = options.find((o) => String(o.value) === raw);
              handleChange(matched ? matched.value : raw);
            }}
            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800"
          >
            {options.map((opt) => (
              <option key={String(opt.value)} value={String(opt.value)}>
                {getLabel(opt.label, locale, String(opt.value))}
              </option>
            ))}
          </select>
        </label>
      );
    }

    if (field.control === 'slider' && !isCadDialog) {
      const numVal = typeof currentVal === 'number' ? currentVal : 0;
      return (
        <div key={field.id} className={`flex flex-col gap-1 ${spanClass}`}>
          <div className="flex items-center justify-between gap-1">
            <span className="truncate text-[11px] font-medium text-slate-600">{label}</span>
            <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-900">
              {numVal}
              {unit ? ` ${unit}` : ''}
            </span>
          </div>
          <input
            type="range"
            disabled={!enabled}
            min={min ?? 0}
            max={max ?? 100}
            step={step}
            value={numVal}
            onChange={(e) => handleChange(Number(e.target.value))}
            data-bgd-param={isParam ? targetId : undefined}
            className="h-1.5 w-full cursor-pointer accent-blue-700"
          />
        </div>
      );
    }

    // Default numeric / text input
    const isNum = field.control === 'number' || field.control === 'integer' || field.control === 'slider';
    return (
      <label key={field.id} className={`flex flex-col gap-1 ${spanClass}`}>
        <span className="flex items-center justify-between text-[11px] font-medium text-slate-600">
          <span className="truncate">
            {label}
            {field.required && <span className="ml-0.5 text-red-600">*</span>}
          </span>
          {unit && <span className="font-mono text-[10px] text-slate-400">{unit}</span>}
        </span>
        <input
          type={isNum ? 'number' : 'text'}
          disabled={!enabled}
          required={Boolean(field.required)}
          min={isNum ? min : undefined}
          max={isNum ? max : undefined}
          step={isNum ? step : undefined}
          value={String(currentVal)}
          onChange={(e) => {
            if (isNum) {
              const n = Number(e.target.value);
              if (Number.isFinite(n)) handleChange(field.control === 'integer' ? Math.round(n) : n);
            } else {
              handleChange(e.target.value);
            }
          }}
          data-bgd-param={isParam ? targetId : undefined}
          className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs tabular-nums text-slate-900"
        />
      </label>
    );
  };

  return (
    <div
      className={`flex flex-col gap-2.5 ${
        isCadDialog ? 'rounded border border-slate-300 bg-slate-100 p-2.5 font-sans' : ''
      }`}
      data-bgd-config-ui={effectiveProfile}
    >
      {ui.tabs.length > 0 && (
        <div className="flex gap-1 border-b border-slate-200 pb-1.5">
          {ui.tabs.map((tab) => {
            const active = (currentTab?.id ?? '') === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTabId(tab.id)}
                className={`rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                  active
                    ? 'bg-blue-700 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {getLabel(tab.label, locale, tab.id)}
              </button>
            );
          })}
        </div>
      )}

      {visibleSections.map((section) => {
        const gridCols =
          isCompact || isCadDialog
            ? 'grid-cols-1'
            : section.columns === 3
              ? 'grid-cols-3'
              : section.columns === 2
                ? 'grid-cols-2'
                : 'grid-cols-1';
        return (
          <div key={section.id} className="rounded-md border border-slate-200 bg-white p-2">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-800">
                {getLabel(section.label, locale, section.id)}
              </span>
              {section.kind === 'runtime' && (
                <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[9px] font-medium text-amber-700">
                  runtime
                </span>
              )}
              {section.kind === 'outputs' && (
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-medium text-slate-600">
                  расчёт
                </span>
              )}
            </div>
            {section.description && !isCompact && (
              <p className="mb-2 text-[10px] leading-snug text-slate-500">
                {getLabel(section.description, locale)}
              </p>
            )}
            <div className={`grid gap-2 ${gridCols}`}>
              {section.fields.map(renderField)}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export type { BgdConfigUiFieldDef };
