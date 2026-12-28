'use client';

import React from 'react';
import {
  Cable,
  LampCeiling,
  Minus,
  Plus,
  Ruler,
  Sliders,
  Zap,
} from 'lucide-react';
import type {
  ComponentConnector,
  LightingColorTempId,
  LightingFinishId,
  LightingProfileMountKind,
  LightingTrackKind,
} from '@/lib/library-types';
import {
  COLOR_TEMP_OPTIONS,
  LIGHTING_FINISH_OPTIONS,
  type LightingParametricState,
  PROFILE_MOUNT_OPTIONS,
  PROFILE_WATTS_OPTIONS,
  TRACK_KIND_OPTIONS,
  TRACK_LENGTH_PRESETS,
  resolveLightingSummary,
} from '@/lib/parametric-lighting';

interface LightingConfiguratorBarProps {
  state: LightingParametricState;
  connectors: ComponentConnector[];
  showConnectorOverlay?: boolean;
  onToggleConnectorOverlay?: () => void;
  onChange: (next: LightingParametricState) => void;
}

export default function LightingConfiguratorBar({
  state,
  connectors,
  showConnectorOverlay = true,
  onToggleConnectorOverlay,
  onChange,
}: LightingConfiguratorBarProps) {
  const summary = resolveLightingSummary(state);
  const isTrack = state.kind === 'track_system';

  return (
    <div className="px-4 sm:px-6 py-2.5 bg-amber-50/50 border-b border-amber-200/80 text-xs space-y-2 shrink-0">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 font-semibold text-slate-900 shrink-0">
          <Sliders className="w-3.5 h-3.5 text-amber-600" />
          <span>{isTrack ? 'Трековая система:' : 'Профиль LED-ленты:'}</span>
        </div>

        {/* Длина трека / профиля (мм) */}
        <div className="flex flex-wrap items-center gap-1 px-2 py-1 bg-white border border-slate-200 rounded-lg">
          <Ruler className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span className="text-[11px] font-semibold text-slate-600 mr-0.5">Длина:</span>
          <div className="flex items-center gap-0.5">
            {TRACK_LENGTH_PRESETS.map((len) => (
              <button
                key={len}
                type="button"
                onClick={() => onChange({ ...state, lengthMm: len })}
                className={`px-1.5 py-0.5 text-[11px] font-mono font-bold rounded transition-colors cursor-pointer ${
                  state.lengthMm === len
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {len >= 1000 ? `${len / 1000}м` : `${len}`}
              </button>
            ))}
          </div>
          <input
            type="number"
            min={300}
            max={4000}
            step={50}
            value={state.lengthMm}
            onChange={(e) => {
              const v = parseInt(e.target.value, 10);
              if (!Number.isNaN(v)) {
                onChange({ ...state, lengthMm: Math.max(300, Math.min(4000, v)) });
              }
            }}
            aria-label="Длина в миллиметрах"
            className="w-16 px-1.5 py-0.5 text-[11px] font-mono font-bold text-slate-900 border border-slate-200 rounded text-right focus:outline-none focus:border-amber-500 tabular-nums"
          />
          <span className="text-[11px] font-mono text-slate-500">мм</span>
        </div>

        {/* Количество светильников на треке */}
        {isTrack ? (
          <div className="flex items-center gap-1.5 px-2 py-1 bg-white border border-slate-200 rounded-lg">
            <LampCeiling className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span className="text-[11px] font-semibold text-slate-600">Светильники:</span>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() =>
                  onChange({ ...state, spotsCount: Math.max(0, state.spotsCount - 1) })
                }
                disabled={state.spotsCount <= 0}
                aria-label="Уменьшить количество светильников"
                className="p-0.5 rounded border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                <Minus className="w-3 h-3" />
              </button>
              {([1, 2, 3, 4, 5, 6] as const).map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => onChange({ ...state, spotsCount: cnt })}
                  className={`w-5 h-5 text-[11px] font-mono font-bold rounded transition-colors cursor-pointer ${
                    state.spotsCount === cnt
                      ? 'bg-amber-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {cnt}
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  onChange({ ...state, spotsCount: Math.min(10, state.spotsCount + 1) })
                }
                disabled={state.spotsCount >= 10}
                aria-label="Увеличить количество светильников"
                className="p-0.5 rounded border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
            <span className="font-mono text-[11px] font-bold text-slate-900 tabular-nums ml-0.5">
              {state.spotsCount} шт.
            </span>
          </div>
        ) : (
          /* Мощность LED-ленты (Вт/м) */
          <div className="flex items-center gap-1 px-2 py-1 bg-white border border-slate-200 rounded-lg">
            <Zap className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span className="text-[11px] font-semibold text-slate-600">Лента:</span>
            {PROFILE_WATTS_OPTIONS.map((wpm) => (
              <button
                key={wpm}
                type="button"
                onClick={() => onChange({ ...state, wattsPerMeter: wpm })}
                className={`px-1.5 py-0.5 text-[11px] font-mono font-bold rounded transition-colors cursor-pointer ${
                  state.wattsPerMeter === wpm
                    ? 'bg-amber-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {wpm} Вт/м
              </button>
            ))}
          </div>
        )}

        {/* Тип шинопровода или тип монтажа LED-профиля */}
        {isTrack ? (
          <div className="flex items-center gap-1.5 px-2 py-1 bg-white border border-slate-200 rounded-lg">
            <span className="text-[11px] font-semibold text-slate-600">Тип:</span>
            <select
              value={state.trackKind}
              onChange={(e) =>
                onChange({ ...state, trackKind: e.target.value as LightingTrackKind })
              }
              className="text-[11px] font-semibold text-slate-900 bg-transparent focus:outline-none cursor-pointer"
            >
              {TRACK_KIND_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 px-2 py-1 bg-white border border-slate-200 rounded-lg">
            <span className="text-[11px] font-semibold text-slate-600">Монтаж:</span>
            <select
              value={state.profileMount}
              onChange={(e) =>
                onChange({
                  ...state,
                  profileMount: e.target.value as LightingProfileMountKind,
                })
              }
              className="text-[11px] font-semibold text-slate-900 bg-transparent focus:outline-none cursor-pointer"
            >
              {PROFILE_MOUNT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Температура свечения */}
        <div className="flex items-center gap-1 px-2 py-1 bg-white border border-slate-200 rounded-lg">
          <span className="text-[11px] text-slate-500">Свет:</span>
          {COLOR_TEMP_OPTIONS.map((cct) => (
            <button
              key={cct.id}
              type="button"
              onClick={() => onChange({ ...state, colorTemp: cct.id as LightingColorTempId })}
              className={`px-1.5 py-0.5 text-[11px] font-mono font-semibold rounded transition-colors cursor-pointer ${
                state.colorTemp === cct.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {cct.id}
            </button>
          ))}
        </div>

        {/* Цвет корпуса / профиля */}
        <div className="flex items-center gap-1 px-2 py-1 bg-white border border-slate-200 rounded-lg">
          <span className="text-[11px] text-slate-500 mr-0.5">Цвет:</span>
          {LIGHTING_FINISH_OPTIONS.map((fin) => {
            const active = state.finish === fin.id;
            return (
              <button
                key={fin.id}
                type="button"
                title={fin.label}
                onClick={() => onChange({ ...state, finish: fin.id as LightingFinishId })}
                className={`w-4 h-4 rounded-sm border transition-transform cursor-pointer ${
                  active
                    ? 'border-amber-600 ring-2 ring-amber-500/30 scale-110'
                    : 'border-slate-300 hover:scale-105'
                }`}
                style={{ backgroundColor: fin.bodyHex }}
                aria-label={fin.label}
              />
            );
          })}
        </div>

        {/* Клеммы 2D/3D */}
        {onToggleConnectorOverlay && (
          <button
            type="button"
            aria-pressed={showConnectorOverlay}
            onClick={onToggleConnectorOverlay}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              showConnectorOverlay
                ? 'bg-blue-600 border-blue-600 text-white hover:bg-blue-700'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Cable className="w-3.5 h-3.5 shrink-0" />
            <span>Клеммы</span>
            <span
              className={`font-mono text-[10px] px-1 py-0.5 rounded tabular-nums ${
                showConnectorOverlay ? 'bg-blue-800/70 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {connectors.length}
            </span>
          </button>
        )}

        {/* Сводка расчёта мощности и БП */}
        <div className="ml-auto flex items-center gap-2 px-2.5 py-1 bg-white border border-amber-200 rounded-lg text-[11px] font-mono font-semibold text-slate-800 tabular-nums">
          <span className="text-amber-700">{summary.totalPowerW} Вт</span>
          <span className="text-slate-300">·</span>
          <span>{summary.currentA} А</span>
          <span className="text-slate-300">·</span>
          <span className="text-slate-600">{summary.psuRecommendation}</span>
        </div>
      </div>
    </div>
  );
}
