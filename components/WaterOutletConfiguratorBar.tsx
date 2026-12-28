'use client';

import React from 'react';
import {
  Cable,
  Droplets,
  Flame,
  GitFork,
  Ruler,
  Sliders,
  Snowflake,
  WashingMachine,
} from 'lucide-react';
import type {
  ComponentConnector,
  WaterOutletDrainDn,
  WaterOutletPexSize,
} from '@/lib/library-types';
import {
  WATER_OUTLET_DRAIN_DN_OPTIONS,
  WATER_OUTLET_PEX_OPTIONS,
  WATER_OUTLET_SPACING_OPTIONS,
  type WaterOutletParametricState,
  resolveWaterOutletSummary,
} from '@/lib/parametric-water-outlet';

interface WaterOutletConfiguratorBarProps {
  state: WaterOutletParametricState;
  connectors: ComponentConnector[];
  showConnectorOverlay?: boolean;
  onToggleConnectorOverlay?: () => void;
  onChange: (next: WaterOutletParametricState) => void;
}

export default function WaterOutletConfiguratorBar({
  state,
  connectors,
  showConnectorOverlay = true,
  onToggleConnectorOverlay,
  onChange,
}: WaterOutletConfiguratorBarProps) {
  const summary = resolveWaterOutletSummary(state);
  const isDual = state.mode === 'dual';

  return (
    <div className="px-4 sm:px-6 py-2.5 bg-sky-50/55 border-b border-sky-200/80 text-xs space-y-2 shrink-0">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 font-semibold text-slate-900 shrink-0">
          <Sliders className="w-3.5 h-3.5 text-sky-600" />
          <span>Водорозетка на планке:</span>
        </div>

        {/* Режим: 2 водорозетки vs 1 водорозетка + сифон стиральной машины */}
        <div className="flex items-center p-0.5 bg-white border border-slate-200 rounded-lg">
          <button
            type="button"
            onClick={() => onChange({ ...state, mode: 'dual' })}
            className={`flex items-center gap-1.5 px-2 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              isDual
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Droplets className="w-3.5 h-3.5" />
            <span>2 водорозетки (ГВС+ХВС)</span>
          </button>
          <button
            type="button"
            onClick={() => onChange({ ...state, mode: 'single_washer', drainEnabled: true })}
            className={`flex items-center gap-1.5 px-2 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              !isDual
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <WashingMachine className="w-3.5 h-3.5" />
            <span>1 водорозетка + сифон СМ</span>
          </button>
        </div>

        {/* ГВС (только в режиме 2 водорозеток) */}
        {isDual && (
          <div className="flex items-center gap-1 px-2 py-1 bg-white border border-red-200/80 rounded-lg">
            <Flame className="w-3.5 h-3.5 text-red-600 shrink-0" />
            <span className="text-[11px] font-semibold text-slate-700">ГВС:</span>
            <button
              type="button"
              onClick={() => onChange({ ...state, hotOutletKind: 'standard' })}
              className={`px-1.5 py-0.5 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                state.hotOutletKind === 'standard'
                  ? 'bg-red-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Обычная
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...state, hotOutletKind: 'pass_through' })}
              className={`px-1.5 py-0.5 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                state.hotOutletKind === 'pass_through'
                  ? 'bg-red-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Проходная (цирк.)
            </button>
          </div>
        )}

        {/* ХВС (доступна всегда) */}
        <div className="flex items-center gap-1 px-2 py-1 bg-white border border-sky-200/80 rounded-lg">
          <Snowflake className="w-3.5 h-3.5 text-sky-600 shrink-0" />
          <span className="text-[11px] font-semibold text-slate-700">ХВС:</span>
          <button
            type="button"
            onClick={() => onChange({ ...state, coldOutletKind: 'standard' })}
            className={`px-1.5 py-0.5 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
              state.coldOutletKind === 'standard'
                ? 'bg-sky-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Обычная
          </button>
          <button
            type="button"
            onClick={() => onChange({ ...state, coldOutletKind: 'pass_through' })}
            className={`px-1.5 py-0.5 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
              state.coldOutletKind === 'pass_through'
                ? 'bg-sky-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Проходная
          </button>
        </div>

        {/* Межосевое расстояние e (для 2 водорозеток) */}
        {isDual && (
          <div className="flex items-center gap-1 px-2 py-1 bg-white border border-slate-200 rounded-lg">
            <Ruler className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span className="text-[11px] font-semibold text-slate-600">Шаг e:</span>
            {WATER_OUTLET_SPACING_OPTIONS.map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => onChange({ ...state, centerSpacingMm: sp })}
                className={`px-1.5 py-0.5 text-[11px] font-mono font-bold rounded transition-colors cursor-pointer ${
                  state.centerSpacingMm === sp
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {sp}
              </button>
            ))}
            <span className="text-[10px] font-mono text-slate-500">мм</span>
          </div>
        )}

        {/* Канализационный отвод (переключатель вкл/выкл в двойном режиме + выбор DN) */}
        <div className="flex items-center gap-1.5 px-2 py-1 bg-white border border-slate-200 rounded-lg">
          <GitFork className="w-3.5 h-3.5 text-teal-600 shrink-0" />
          <span className="text-[11px] font-semibold text-slate-700">
            {isDual ? 'Канал. отвод:' : 'Слив СМ:'}
          </span>
          {isDual && (
            <button
              type="button"
              aria-pressed={state.drainEnabled}
              onClick={() => onChange({ ...state, drainEnabled: !state.drainEnabled })}
              className={`px-2 py-0.5 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                state.drainEnabled
                  ? 'bg-teal-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {state.drainEnabled ? 'Вкл' : 'Выкл'}
            </button>
          )}
          {(state.drainEnabled || !isDual) && (
            <div className="flex items-center gap-0.5">
              {WATER_OUTLET_DRAIN_DN_OPTIONS.map((dn) => (
                <button
                  key={dn}
                  type="button"
                  onClick={() => onChange({ ...state, drainDn: dn as WaterOutletDrainDn })}
                  className={`px-1.5 py-0.5 text-[11px] font-mono font-bold rounded transition-colors cursor-pointer ${
                    state.drainDn === dn
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Ø{dn}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Типоразмер трубы PEX */}
        <div className="flex items-center gap-1 px-2 py-1 bg-white border border-slate-200 rounded-lg">
          <span className="text-[11px] font-semibold text-slate-600">PEX:</span>
          {WATER_OUTLET_PEX_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange({ ...state, pexSize: opt.id as WaterOutletPexSize })}
              className={`px-1.5 py-0.5 text-[11px] font-mono font-bold rounded transition-colors cursor-pointer ${
                state.pexSize === opt.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {opt.id}
            </button>
          ))}
        </div>

        {/* Глубина захода PEX (inwardOffsetMm) */}
        <div className="flex items-center gap-1 px-2 py-1 bg-white border border-slate-200 rounded-lg">
          <span className="text-[11px] text-slate-600">Заход:</span>
          <input
            type="number"
            min={8}
            max={35}
            step={1}
            value={state.inwardOffsetMm}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              if (!Number.isNaN(v)) {
                onChange({ ...state, inwardOffsetMm: Math.max(8, Math.min(35, v)) });
              }
            }}
            aria-label="Глубина захода трубы PEX в мм"
            className="w-12 px-1 py-0.5 text-[11px] font-mono font-bold text-slate-900 border border-slate-200 rounded text-right focus:outline-none focus:border-sky-500 tabular-nums"
          />
          <span className="text-[10px] font-mono text-slate-500">мм</span>
        </div>

        {/* Порты 2D/3D */}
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
            <span>Порты</span>
            <span
              className={`font-mono text-[10px] px-1 py-0.5 rounded tabular-nums ${
                showConnectorOverlay ? 'bg-blue-800/70 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {connectors.length}
            </span>
          </button>
        )}

        {/* Сводка узла */}
        <div className="ml-auto flex items-center gap-2 px-2.5 py-1 bg-white border border-sky-200 rounded-lg text-[11px] font-mono font-semibold text-slate-800 tabular-nums">
          <span className="text-sky-700">{summary.article}</span>
          <span className="text-slate-300">·</span>
          <span>{summary.dimsText}</span>
        </div>
      </div>
    </div>
  );
}
