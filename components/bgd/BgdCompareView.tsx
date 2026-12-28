'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { Loader2 } from 'lucide-react';
import { compileBgd, type BgdDocument } from '@bgd/core';
import { BgdViewer } from '@bgd/viewer-sdk';
import type { LibraryComponent } from '@/lib/library-types';
import { getDefaultSlotDiffuserState } from '@/lib/parametric-ventilation';
import { getDefaultFloorBoxState } from '@/lib/parametric-floor-box';
import { BgdTopBar } from './BgdTopBar';

const LazyLegacy3D = dynamic(() => import('@/components/Component3DViewer'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center bg-slate-50 text-xs text-slate-500">
      Загрузка изолированного legacy-референса…
    </div>
  ),
});

export interface BgdCompareViewProps {
  initialId: string;
  initialDoc: BgdDocument | null;
  legacySourceCode: string | null;
}

/**
 * Dev Comparison Tool: Side-by-side BGD 0.4.0 vs read-only Legacy Reference (3d.js).
 * Legacy execution is strictly isolated to verified codes from library/ (never arbitrary user JSON).
 */
export function BgdCompareView({
  initialId,
  initialDoc,
  legacySourceCode,
}: BgdCompareViewProps) {
  const [timeSec, setTimeSec] = useState(0);
  const [legacyComponent, setLegacyComponent] = useState<LibraryComponent | null>(null);
  const [legacyError, setLegacyError] = useState<string | null>(null);
  const [legacyLoading, setLegacyLoading] = useState(Boolean(legacySourceCode));

  const compiled = initialDoc ? compileBgd(initialDoc) : null;
  const ir = compiled?.ok ? compiled.ir : null;

  useEffect(() => {
    if (!legacySourceCode) return;
    let active = true;
    fetch(`/api/bgd/legacy-asset?code=${encodeURIComponent(legacySourceCode)}`, { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { component?: LibraryComponent };
        if (!data.component) throw new Error('Empty legacy asset response');
        if (active) {
          setLegacyError(null);
          setLegacyComponent(data.component);
          setLegacyLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          setLegacyError(err instanceof Error ? err.message : 'Ошибка загрузки референса');
          setLegacyLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [legacySourceCode]);

  const legacyParamState = legacyComponent?.meta.parametricSlotDiffuserSpec
    ? { ventConfig: getDefaultSlotDiffuserState(legacyComponent.meta.parametricSlotDiffuserSpec) }
    : legacyComponent?.meta.parametricFloorBoxSpec
      ? { floorBoxConfig: getDefaultFloorBoxState(legacyComponent.meta.parametricFloorBoxSpec) }
      : undefined;

  return (
    <div className="flex h-screen min-h-0 flex-col bg-slate-50">
      <BgdTopBar />

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-900">Сравнение Original vs BGD 0.4.0</span>
          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
            {initialId}
          </span>
          {ir?.provenance?.parityStatus && (
            <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-700">
              {ir.provenance.parityStatus}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-slate-500">Фиксированное время t:</span>
          {[0, 1.0, 2.5].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTimeSec(t)}
              className={`rounded border px-2 py-0.5 font-mono text-[11px] ${
                timeSec === t
                  ? 'border-blue-600 bg-blue-50 font-semibold text-blue-800'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {t.toFixed(1)}s
            </button>
          ))}
        </div>
      </div>

      {/* Side-by-side panels */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-px bg-slate-200 lg:grid-cols-2">
        <div className="flex min-h-0 flex-col bg-white">
          <div className="border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-700">
            BGD 0.4.0 (декларативный runtime, без eval/JS)
          </div>
          <div className="min-h-0 flex-1">
            {initialDoc ? (
              <BgdViewer
                document={initialDoc}
                mode="embedded"
                showInspector
                deterministicTimeSec={timeSec}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                Документ не найден
              </div>
            )}
          </div>
        </div>

        <div className="flex min-h-0 flex-col bg-white">
          <div className="border-b border-slate-200 bg-amber-50 px-3 py-1.5 text-[11px] font-semibold text-amber-900">
            Исходный Legacy Reference (только чтение · {legacySourceCode ?? '—'})
          </div>
          <div className="min-h-0 flex-1">
            {legacyLoading ? (
              <div className="flex h-full items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" /> Загрузка референса…
              </div>
            ) : legacyError ? (
              <div className="flex h-full items-center justify-center text-xs text-red-600">
                {legacyError}
              </div>
            ) : legacyComponent ? (
              <LazyLegacy3D
                component={legacyComponent}
                parametricState={legacyParamState}
                showConnectors
                connectors={legacyComponent.connectors}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                Нет legacy-референса для этого объекта
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Structural & behavioral diff footer */}
      {ir && (
        <div className="grid shrink-0 grid-cols-2 gap-3 border-t border-slate-200 bg-white px-4 py-2 text-[11px] sm:grid-cols-5">
          <div>
            <div className="text-[10px] text-slate-400">Схема</div>
            <div className="font-mono font-semibold text-slate-900">v{ir.sourceSchemaVersion} → IR {ir.irVersion}</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">Коннекторы</div>
            <div className="font-mono font-semibold text-slate-900">
              BGD: {ir.connectors.length} · Legacy: {legacyComponent?.connectors?.length ?? '—'}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">Дисплеи / FSM / Потоки</div>
            <div className="font-mono font-semibold text-slate-900">
              {ir.displays.length} / {ir.behavior ? Object.keys(ir.behavior.states).length : 0} st / {ir.flowsV04.length}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">Параметрика</div>
            <div className="font-mono font-semibold text-slate-900">{ir.object.parametricMode ?? 'static'}</div>
          </div>
          <div className="truncate">
            <div className="text-[10px] text-slate-400">Известные потери</div>
            <div className="truncate text-slate-700" title={ir.provenance?.knownLosses?.join('; ') ?? 'Нет'}>
              {ir.provenance?.knownLosses?.[0] ?? 'Не зафиксировано'}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
