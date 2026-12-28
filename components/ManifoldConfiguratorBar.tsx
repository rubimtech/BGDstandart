'use client';

import React from 'react';
import {
  ArrowLeftRight,
  Cable,
  CornerDownLeft,
  Flame,
  Gauge,
  Layers,
  Minus,
  Plus,
  Sliders,
  Thermometer,
  Waves,
} from 'lucide-react';
import type { ComponentConnector } from '@/lib/library-types';
import {
  MANIFOLD_MAX_OUTLETS,
  MANIFOLD_MIN_OUTLETS,
  MANIFOLD_OUTLET_PRESETS,
  type ManifoldParametricState,
  resolveManifoldSummary,
} from '@/lib/parametric-manifold';

interface ManifoldConfiguratorBarProps {
  state: ManifoldParametricState;
  connectors: ComponentConnector[];
  showConnectorOverlay?: boolean;
  onToggleConnectorOverlay?: () => void;
  onChange: (next: ManifoldParametricState) => void;
}

export default function ManifoldConfiguratorBar({
  state,
  connectors,
  showConnectorOverlay = true,
  onToggleConnectorOverlay,
  onChange,
}: ManifoldConfiguratorBarProps) {
  const summary = resolveManifoldSummary(state);
  const isUnderfloor = state.manifoldType === 'underfloor';
  const isLeft = state.connectionSide === 'left';
  const isStraight = state.shutoffValveType === 'straight';

  return (
    <div className="px-4 sm:px-6 py-2.5 bg-amber-50/55 border-b border-amber-200/80 text-xs space-y-2 shrink-0">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 font-semibold text-slate-900 shrink-0">
          <Sliders className="w-3.5 h-3.5 text-amber-600" />
          <span>Коллекторный узел:</span>
        </div>

        {/* Тип коллектора: Тёплый пол vs Радиаторное отопление */}
        <div className="flex items-center p-0.5 bg-white border border-slate-200 rounded-lg">
          <button
            type="button"
            onClick={() => onChange({ ...state, manifoldType: 'underfloor' })}
            className={`flex items-center gap-1.5 px-2 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              isUnderfloor
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Waves className="w-3.5 h-3.5" />
            <span>Тёплый пол</span>
          </button>
          <button
            type="button"
            onClick={() => onChange({ ...state, manifoldType: 'radiator' })}
            className={`flex items-center gap-1.5 px-2 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              !isUnderfloor
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>Радиаторное отопление</span>
          </button>
        </div>

        {/* Количество отводов 2..12 */}
        <div className="flex items-center gap-1 px-2 py-1 bg-white border border-slate-200 rounded-lg">
          <Gauge className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span className="text-[11px] font-semibold text-slate-700">Отводы:</span>
          <button
            type="button"
            disabled={state.outletsCount <= MANIFOLD_MIN_OUTLETS}
            onClick={() =>
              onChange({
                ...state,
                outletsCount: Math.max(MANIFOLD_MIN_OUTLETS, state.outletsCount - 1),
              })
            }
            aria-label="Уменьшить количество отводов"
            className="p-0.5 rounded border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
          >
            <Minus className="w-3 h-3" />
          </button>
          <div className="flex items-center gap-0.5">
            {MANIFOLD_OUTLET_PRESETS.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => onChange({ ...state, outletsCount: n })}
                className={`px-1.5 py-0.5 text-[11px] font-mono font-bold rounded transition-colors cursor-pointer tabular-nums ${
                  state.outletsCount === n
                    ? 'bg-amber-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={state.outletsCount >= MANIFOLD_MAX_OUTLETS}
            onClick={() =>
              onChange({
                ...state,
                outletsCount: Math.min(MANIFOLD_MAX_OUTLETS, state.outletsCount + 1),
              })
            }
            aria-label="Увеличить количество отводов"
            className="p-0.5 rounded border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
          </button>
        </div>

        {/* Сторона подключения: Левый / Правый */}
        <div className="flex items-center gap-1 px-2 py-1 bg-white border border-slate-200 rounded-lg">
          <ArrowLeftRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span className="text-[11px] font-semibold text-slate-700">Подвод:</span>
          <button
            type="button"
            onClick={() => onChange({ ...state, connectionSide: 'left' })}
            className={`px-2 py-0.5 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
              isLeft
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Левый
          </button>
          <button
            type="button"
            onClick={() => onChange({ ...state, connectionSide: 'right' })}
            className={`px-2 py-0.5 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
              !isLeft
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Правый
          </button>
        </div>

        {/* Тип запорной арматуры: Прямой / Угловой */}
        <div className="flex items-center gap-1 px-2 py-1 bg-white border border-slate-200 rounded-lg">
          <CornerDownLeft className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span className="text-[11px] font-semibold text-slate-700">Краны:</span>
          <button
            type="button"
            onClick={() => onChange({ ...state, shutoffValveType: 'straight' })}
            className={`px-2 py-0.5 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
              isStraight
                ? 'bg-sky-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Прямой
          </button>
          <button
            type="button"
            onClick={() => onChange({ ...state, shutoffValveType: 'angle' })}
            className={`px-2 py-0.5 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
              !isStraight
                ? 'bg-sky-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Угловой
          </button>
        </div>

        {/* Термометры */}
        <button
          type="button"
          aria-pressed={state.hasThermometers}
          onClick={() => onChange({ ...state, hasThermometers: !state.hasThermometers })}
          className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
            state.hasThermometers
              ? 'bg-white border-amber-300 text-amber-900'
              : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-100'
          }`}
        >
          <Thermometer className="w-3.5 h-3.5 text-red-500 shrink-0" />
          <span>Термометры</span>
          <span
            className={`px-1 py-0.2 rounded text-[10px] font-bold ${
              state.hasThermometers ? 'bg-amber-600 text-white' : 'bg-slate-100 text-slate-500'
            }`}
          >
            {state.hasThermometers ? 'Вкл' : 'Выкл'}
          </span>
        </button>

        {/* Разнос осей подача/обратка по глубине (ΔY = 30 мм / 0 мм) */}
        <div className="flex items-center gap-1 px-2 py-1 bg-white border border-slate-200 rounded-lg">
          <Layers className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span className="text-[11px] font-semibold text-slate-700">Разнос осей:</span>
          <button
            type="button"
            onClick={() => onChange({ ...state, axisOffsetMm: 30 })}
            className={`px-1.5 py-0.5 text-[11px] font-mono font-semibold rounded transition-colors cursor-pointer ${
              state.axisOffsetMm > 0
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            30 мм
          </button>
          <button
            type="button"
            onClick={() => onChange({ ...state, axisOffsetMm: 0 })}
            className={`px-1.5 py-0.5 text-[11px] font-mono font-semibold rounded transition-colors cursor-pointer ${
              state.axisOffsetMm === 0
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            0 мм
          </button>
        </div>

        {/* Глубина захода резьбы (inwardOffsetMm) */}
        <div className="flex items-center gap-1 px-2 py-1 bg-white border border-slate-200 rounded-lg">
          <span className="text-[11px] text-slate-600">Заход:</span>
          <input
            type="number"
            min={8}
            max={30}
            step={0.5}
            value={state.inwardOffsetMm}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              if (!Number.isNaN(v)) {
                onChange({ ...state, inwardOffsetMm: Math.max(8, Math.min(30, v)) });
              }
            }}
            aria-label="Глубина захода резьбы в мм"
            className="w-12 px-1 py-0.5 text-[11px] font-mono font-bold text-slate-900 border border-slate-200 rounded text-right focus:outline-none focus:border-amber-500 tabular-nums"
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

        {/* Сводка */}
        <div className="ml-auto flex items-center gap-2 px-2.5 py-1 bg-white border border-amber-200 rounded-lg text-[11px] font-mono font-semibold text-slate-800 tabular-nums">
          <span className="text-amber-700">{summary.article}</span>
          <span className="text-slate-300">·</span>
          <span>{summary.dimsText}</span>
        </div>
      </div>
    </div>
  );
}
