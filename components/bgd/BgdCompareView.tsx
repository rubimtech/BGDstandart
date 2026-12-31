'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { Loader2, Link2, Unlink2 } from 'lucide-react';
import { compileBgd, type BgdDocument } from '@bgd/core';
import { BgdViewer, type SyncedOrbitCamera } from '@bgd/viewer-sdk';
import type { LibraryComponent } from '@/lib/library-types';
import type { LegacyClockInfo, LegacyCompareState } from '@/components/Component3DViewer';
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

export interface CompareCatalogOption {
  id: string;
  sourceCode: string;
  schemaVersion: string;
  parityStatus: SnapshotParityStatus;
}

export interface BgdCompareViewProps {
  initialId: string;
  initialDoc: BgdDocument | null;
  legacySourceCode: string | null;
  legacyOptions?: CompareCatalogOption[];
}

type CompareViewTab = '3d' | '2d' | 'ugo' | 'ports';
type CompareScenario = 'normal' | 'fault' | 'off';
type SnapshotParityStatus = 'full-parity' | 'partial-parity' | 'unverified' | 'blocked';

const snapshotParityLabels: Record<SnapshotParityStatus, string> = {
  'full-parity': 'Подтверждён',
  'partial-parity': 'Есть расхождения',
  unverified: 'Проверка не завершена',
  blocked: 'Проверка заблокирована',
};

function toSafeSvgDataUrl(svg: string | null | undefined): string | null {
  if (!svg || !svg.trim()) return null;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Objective Side-by-Side Comparison Tool (ADR-007 / A03):
 * Synchronizes normalized orbit camera (direction + distanceRatio across mm/cm frames),
 * deterministic simulation clock (t = 0s / 1s / 5s), parameter typeId, behavior scenario,
 * and read-only view tabs (3D / 2D / УГО / Порты).
 * Legacy reference is strictly read-only and allowlisted by catalog/parity-report.json.
 */
export function BgdCompareView({
  initialId,
  initialDoc,
  legacySourceCode,
  legacyOptions = [],
}: BgdCompareViewProps) {
  const router = useRouter();
  const [prevInitialId, setPrevInitialId] = useState(initialId);
  const [timeSec, setTimeSec] = useState(0);
  const [syncCamera, setSyncCamera] = useState(true);
  const [sharedCamera, setSharedCamera] = useState<SyncedOrbitCamera | null>(null);
  const [activeTab, setActiveTab] = useState<CompareViewTab>('3d');
  const [scenario, setScenario] = useState<CompareScenario>('normal');
  const [selectedTypeId, setSelectedTypeId] = useState<string>('');
  const [legacyClockInfo, setLegacyClockInfo] = useState<LegacyClockInfo | null>(null);

  const [legacyComponent, setLegacyComponent] = useState<LibraryComponent | null>(null);
  const [legacyError, setLegacyError] = useState<string | null>(null);
  const [loadedForKey, setLoadedForKey] = useState<string | null>(null);

  if (prevInitialId !== initialId) {
    setPrevInitialId(initialId);
    setSelectedTypeId('');
    setScenario('normal');
    setLegacyClockInfo(null);
    setLegacyComponent(null);
    setLegacyError(null);
  }

  const requestKey = legacySourceCode ? `${initialId}:${legacySourceCode}` : null;
  const legacyLoading = Boolean(requestKey && loadedForKey !== requestKey);

  const compiled = useMemo(
    () =>
      initialDoc
        ? compileBgd(initialDoc, { typeId: selectedTypeId || undefined })
        : null,
    [initialDoc, selectedTypeId]
  );
  const ir = compiled?.ok ? compiled.ir : null;

  useEffect(() => {
    if (!legacySourceCode || !requestKey) return;

    let active = true;
    fetch(`/api/bgd/legacy-asset?code=${encodeURIComponent(legacySourceCode)}`, { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) {
          const payload = (await res.json().catch(() => null)) as { code?: string; error?: string } | null;
          throw new Error(
            payload?.code === 'LEGACY_REFERENCE_UNAVAILABLE'
              ? 'Legacy reference unavailable (library/ or library.db absent — reference-only mode).'
              : payload?.error ?? `HTTP ${res.status}`
          );
        }
        const data = (await res.json()) as { component?: LibraryComponent };
        if (!data.component) throw new Error('Empty legacy asset response');
        if (active) {
          setLegacyError(null);
          setLegacyComponent(data.component);
          setLoadedForKey(requestKey);
        }
      })
      .catch((err) => {
        if (active) {
          setLegacyError(err instanceof Error ? err.message : 'Ошибка загрузки референса');
          setLoadedForKey(requestKey);
        }
      });
    return () => {
      active = false;
    };
  }, [legacySourceCode, requestKey]);

  const handleCameraChange = useCallback(
    (cam: SyncedOrbitCamera) => {
      if (!syncCamera) return;
      setSharedCamera(cam);
    },
    [syncCamera]
  );

  const legacyParamState = useMemo(() => {
    if (legacyComponent?.meta.parametricSlotDiffuserSpec) {
      return { ventConfig: getDefaultSlotDiffuserState(legacyComponent.meta.parametricSlotDiffuserSpec) };
    }
    if (legacyComponent?.meta.parametricFloorBoxSpec) {
      return { floorBoxConfig: getDefaultFloorBoxState(legacyComponent.meta.parametricFloorBoxSpec) };
    }
    return undefined;
  }, [legacyComponent]);

  const legacyCompareState = useMemo<LegacyCompareState>(() => {
    if (scenario === 'off') {
      return { isPowered: false, faultSim: false, switchOn: false, avrSource: 'fault' };
    }
    if (scenario === 'fault') {
      return { isPowered: true, faultSim: true, switchOn: false, avrSource: 'fault' };
    }
    return { isPowered: true, faultSim: false, switchOn: true, avrSource: 'input1' };
  }, [scenario]);

  const bgdScenarioId = useMemo<string | null>(() => {
    if (!ir?.behavior) return null;
    if (scenario === 'off') {
      if (ir.behavior.scenarios.some((s) => s.id === 'off')) return 'off';
      if (ir.behavior.states.off) return 'off';
      return null;
    }
    if (scenario === 'fault') {
      if (ir.behavior.scenarios.some((s) => s.id === 'fault')) return 'fault';
      if (ir.behavior.states.fault) return 'fault';
      return null;
    }
    return 'reset';
  }, [ir, scenario]);

  const legacySvg2dUrl = useMemo(() => toSafeSvgDataUrl(legacyComponent?.svgContent), [legacyComponent?.svgContent]);
  const legacyUgoUrl = useMemo(() => toSafeSvgDataUrl(legacyComponent?.ugoSvgContent), [legacyComponent?.ugoSvgContent]);

  const bgdConnectorDelta =
    ir && legacyComponent ? ir.connectors.length - (legacyComponent.connectors?.length ?? 0) : null;

  const availableTypes = ir?.availableTypes ?? [];
  const snapshotParity = legacyOptions.find((option) => option.id === initialId)?.parityStatus;

  return (
    <div className="flex h-screen min-h-0 flex-col bg-slate-50" data-bgd-compare-root>
      <BgdTopBar />

      {/* Unified Comparison Controls Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-slate-900">Сравнение Legacy vs BGD</span>

          {legacyOptions.length > 0 ? (
            <select
              aria-label="Выбор объекта из allowlist (44)"
              data-compare-select
              value={initialId}
              onChange={(e) => router.push(`/compare?id=${encodeURIComponent(e.target.value)}`)}
              className="max-w-[260px] rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-800"
            >
              {legacyOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.sourceCode} (v{opt.schemaVersion})
                </option>
              ))}
            </select>
          ) : (
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
              {initialId}
            </span>
          )}

          {snapshotParity && !selectedTypeId && (
            <span
              data-compare-parity-status={snapshotParity}
              title="Результат проверки исходного снимка и конфигурации BGD по умолчанию"
              className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                snapshotParity === 'full-parity'
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-800'
              }`}
            >
              {snapshotParityLabels[snapshotParity]}
            </span>
          )}

          {availableTypes.length > 0 && (
            <select
              aria-label="Типоразмер BGD"
              value={selectedTypeId}
              onChange={(e) => setSelectedTypeId(e.target.value)}
              className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700"
            >
              <option value="">По умолчанию</option>
              {availableTypes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name ?? t.id}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Shared View Mode Tabs */}
          <div className="flex items-center rounded border border-slate-200 bg-slate-50 p-0.5">
            {([
              ['3d', '3D'],
              ['2d', '2D'],
              ['ugo', 'УГО'],
              ['ports', 'Порты'],
            ] as const).map(([tab, label]) => (
              <button
                key={tab}
                type="button"
                data-compare-tab={tab}
                onClick={() => setActiveTab(tab)}
                className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                  activeTab === tab ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Shared Behavior Scenario Presets */}
          {ir?.behavior && (
            <div className="flex items-center gap-1">
              {([
                ['normal', 'Норма'],
                ['fault', 'Авария'],
                ['off', 'Выкл'],
              ] as const).map(([sc, lbl]) => (
                <button
                  key={sc}
                  type="button"
                  data-compare-scenario={sc}
                  onClick={() => setScenario(sc)}
                  className={`rounded border px-2 py-0.5 text-[11px] ${
                    scenario === sc
                      ? 'border-blue-600 bg-blue-50 font-semibold text-blue-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}

          {/* Deterministic Clock Scrubber (t = 0 / 1 / 5s) */}
          <div className="flex items-center gap-1">
            <span className="text-[11px] text-slate-500">t:</span>
            {[0, 1, 5].map((t) => (
              <button
                key={t}
                type="button"
                data-compare-time={t}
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

          {/* Camera Sync Toggle */}
          <button
            type="button"
            data-compare-cam-sync
            onClick={() => setSyncCamera((v) => !v)}
            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium ${
              syncCamera
                ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                : 'border-slate-200 bg-white text-slate-600'
            }`}
            title="Синхронизация угла и масштаба орбитальной камеры между viewport (мм / см)"
          >
            {syncCamera ? <Link2 className="h-3 w-3" /> : <Unlink2 className="h-3 w-3" />}
            <span>Камера</span>
          </button>
        </div>
      </div>

      {/* Side-by-side panels */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-px bg-slate-200 lg:grid-cols-2">
        {/* LEFT: BGD Declarative */}
        <div className="flex min-h-0 flex-col bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px]">
            <span className="font-semibold text-slate-700">
              BGD {ir?.sourceSchemaVersion ?? '0.5.0'} → IR {ir?.irVersion ?? '0.5.0'} (декларативный runtime, без eval/JS)
            </span>
            <span className="rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] text-blue-700">
              deterministic-clock · t={timeSec.toFixed(1)}s
            </span>
          </div>
          <div className="min-h-0 flex-1 overflow-auto">
            {activeTab === 'ports' && ir ? (
              <div className="p-3 text-xs">
                <table className="w-full border-collapse text-left font-mono text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-200 text-[10px] text-slate-500">
                      <th className="py-1 pr-2">ID</th>
                      <th className="py-1 pr-2">Domain</th>
                      <th className="py-1 pr-2">Shape/Size</th>
                      <th className="py-1 pr-2">Origin (mm)</th>
                      <th className="py-1">Dir</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ir.connectors.map((c) => (
                      <tr key={c.id} className="border-b border-slate-100">
                        <td className="py-1 pr-2 font-semibold text-slate-900">{c.id}</td>
                        <td className="py-1 pr-2 text-slate-600">{c.domain}</td>
                        <td className="py-1 pr-2 text-slate-600">
                          {c.shape === 'round' ? `Ø${c.diameter}` : `${c.width}×${c.height}`}
                        </td>
                        <td className="py-1 pr-2 text-slate-600">[{c.origin.map((v) => Math.round(v)).join(', ')}]</td>
                        <td className="py-1 text-slate-500">[{c.direction.map((v) => v.toFixed(2)).join(', ')}]</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {ir.connectors.length === 0 && <p className="text-slate-400">Коннекторы не объявлены.</p>}
              </div>
            ) : initialDoc ? (
              <BgdViewer
                document={initialDoc}
                typeId={selectedTypeId || null}
                mode="embedded"
                showInspector
                deterministicTimeSec={timeSec}
                syncedCamera={syncCamera ? sharedCamera : null}
                onCameraChange={handleCameraChange}
                externalBehaviorScenario={bgdScenarioId}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                Документ не найден
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: Isolated Read-Only Legacy Reference */}
        <div className="flex min-h-0 flex-col bg-white">
          <div className="flex flex-wrap items-center justify-between gap-1 border-b border-slate-200 bg-amber-50 px-3 py-1.5 text-[11px]">
            <span className="font-semibold text-amber-900">
              Legacy Reference (read-only · {legacySourceCode ?? '—'})
            </span>
            <span
              data-compare-legacy-clock={legacyClockInfo?.mode ?? 'pending'}
              title={legacyClockInfo?.note ?? ''}
              className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                legacyClockInfo?.mode === 'deterministic-stepped'
                  ? 'bg-emerald-100 text-emerald-800'
                  : legacyClockInfo?.mode === 'non-deterministic-unsupported'
                    ? 'bg-red-100 text-red-800'
                    : 'bg-slate-200 text-slate-700'
              }`}
            >
              {legacyClockInfo?.mode ?? (legacyLoading ? 'loading' : legacyError ? 'unavailable' : 'static')}
            </span>
          </div>
          <div className="min-h-0 flex-1 overflow-auto">
            {legacyLoading ? (
              <div className="flex h-full items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" /> Загрузка референса…
              </div>
            ) : legacyError ? (
              <div className="flex h-full items-center justify-center p-6 text-center text-xs text-amber-800">
                {legacyError}
              </div>
            ) : !legacyComponent ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                Нет legacy-референса для этого объекта
              </div>
            ) : activeTab === '2d' ? (
              <div className="flex h-full items-center justify-center bg-slate-50 p-6">
                {legacySvg2dUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={legacySvg2dUrl} alt={`Legacy 2D ${legacySourceCode}`} className="max-h-full max-w-full rounded border border-slate-200 bg-white p-4" />
                ) : (
                  <span className="text-xs text-slate-400">2D SVG отсутствует в legacy-источнике</span>
                )}
              </div>
            ) : activeTab === 'ugo' ? (
              <div className="flex h-full items-center justify-center bg-slate-50 p-6">
                {legacyUgoUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={legacyUgoUrl} alt={`Legacy UGO ${legacySourceCode}`} className="max-h-full max-w-full rounded border border-slate-200 bg-white p-4" />
                ) : (
                  <span className="text-xs text-slate-400">УГО SVG отсутствует в legacy-источнике</span>
                )}
              </div>
            ) : activeTab === 'ports' ? (
              <div className="p-3 text-xs">
                <table className="w-full border-collapse text-left font-mono text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-200 text-[10px] text-slate-500">
                      <th className="py-1 pr-2">ID</th>
                      <th className="py-1 pr-2">Role</th>
                      <th className="py-1 pr-2">Pos3D (mm)</th>
                      <th className="py-1">Side</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(legacyComponent.connectors ?? []).map((c) => (
                      <tr key={c.id} className="border-b border-slate-100">
                        <td className="py-1 pr-2 font-semibold text-slate-900">{c.id}</td>
                        <td className="py-1 pr-2 text-slate-600">{c.role}</td>
                        <td className="py-1 pr-2 text-slate-600">
                          [{Math.round(c.pos3d.x)}, {Math.round(c.pos3d.y)}, {Math.round(c.pos3d.z)}]
                        </td>
                        <td className="py-1 text-slate-500">{c.pos3d.side}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <LazyLegacy3D
                component={legacyComponent}
                parametricState={legacyParamState}
                showConnectors
                connectors={legacyComponent.connectors}
                deterministicTimeSec={timeSec}
                syncedCamera={syncCamera ? sharedCamera : null}
                onCameraChange={handleCameraChange}
                onLegacyClockInfo={setLegacyClockInfo}
                compareState={legacyCompareState}
              />
            )}
          </div>
        </div>
      </div>

      {/* Structural & quantitative diff footer */}
      {ir && (
        <div
          data-compare-footer
          className="grid shrink-0 grid-cols-2 gap-3 border-t border-slate-200 bg-white px-4 py-2 text-[11px] sm:grid-cols-6"
        >
          <div>
            <div className="text-[10px] text-slate-400">Схема</div>
            <div className="font-mono font-semibold text-slate-900">v{ir.sourceSchemaVersion} → IR {ir.irVersion}</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">Коннекторы (Δ)</div>
            <div className="font-mono font-semibold text-slate-900">
              {ir.connectors.length} / {legacyComponent?.connectors?.length ?? '—'}
              {bgdConnectorDelta !== null ? ` (${bgdConnectorDelta >= 0 ? '+' : ''}${bgdConnectorDelta})` : ''}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">Узлы / Выходы</div>
            <div className="font-mono font-semibold text-slate-900">{ir.nodes.length} / {ir.outputs.length}</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">Диспл. / FSM / Потоки</div>
            <div className="font-mono font-semibold text-slate-900">
              {ir.displays.length} / {ir.behavior ? Object.keys(ir.behavior.states).length : 0} / {ir.flowsV04.length}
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
