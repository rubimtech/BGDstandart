'use client';

import React from 'react';
import {
  Cable,
  ChevronDown,
  ChevronUp,
  Layers,
  PackageCheck,
  Sliders,
} from 'lucide-react';
import type {
  ComponentConnector,
  FloorBoxFinishId,
  FloorBoxFloorType,
  FloorBoxSlotModuleType,
} from '@/lib/library-types';
import { CONNECTOR_ROLE_META } from '@/lib/connectors-utils';
import {
  FLOOR_BOX_FINISH_OPTIONS,
  FLOOR_BOX_FLOOR_OPTIONS,
  FLOOR_BOX_MODULE_GROUPS,
  FLOOR_BOX_SLOT_OPTIONS,
  type FloorBoxParametricState,
  resolveFloorBoxMountingBox,
  resolveFloorBoxSlots,
} from '@/lib/parametric-floor-box';

interface FloorBoxConfiguratorBarProps {
  state: FloorBoxParametricState;
  connectors: ComponentConnector[];
  selectedConnectorId?: string | null;
  showConnectorOverlay?: boolean;
  onToggleConnectorOverlay?: () => void;
  onSelectConnector?: (id: string) => void;
  onChange: (next: FloorBoxParametricState) => void;
}

const SIDE_ARROW: Record<string, string> = {
  top: '↑',
  bottom: '↓',
  left: '←',
  right: '→',
};

export default function FloorBoxConfiguratorBar({
  state,
  connectors,
  selectedConnectorId = null,
  showConnectorOverlay = true,
  onToggleConnectorOverlay,
  onSelectConnector,
  onChange,
}: FloorBoxConfiguratorBarProps) {
  const slots = resolveFloorBoxSlots(state);
  const mounting = resolveFloorBoxMountingBox(state);
  const bays = Array.from({ length: Math.max(1, Math.min(3, state.baysCount)) }, (_, idx) => idx);

  const handleSlotChange = (globalIndex: number, mod: FloorBoxSlotModuleType) => {
    const nextSlots = [...state.slots];
    while (nextSlots.length < 6) {
      nextSlots.push(nextSlots.length % 2 === 0 ? 'keystone_2x_rj45' : 'power_schuko');
    }
    nextSlots[globalIndex] = mod;
    onChange({ ...state, slots: nextSlots });
  };

  return (
    <div className="px-4 sm:px-6 py-2.5 bg-slate-100/80 border-b border-slate-200 text-xs space-y-2.5 shrink-0">
      {/* Верхняя строка: отсеки (1..3 / 4M..12M), положение крышки, тип пола, отделка, клеммы */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 font-semibold text-slate-900 shrink-0">
          <Sliders className="w-3.5 h-3.5 text-blue-600" />
          <span>Напольный лючок:</span>
        </div>

        {/* Количество отсеков (4M / 8M / 12M) */}
        <div className="flex items-center gap-0.5 p-0.5 bg-white border border-slate-200 rounded-lg">
          {([1, 2, 3] as const).map((cnt) => (
            <button
              key={cnt}
              type="button"
              onClick={() => onChange({ ...state, baysCount: cnt })}
              className={`px-2 py-1 text-[11px] font-mono font-bold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                state.baysCount === cnt
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {cnt} {cnt === 1 ? 'отсек' : 'отсека'} · {cnt * 4}M
            </button>
          ))}
        </div>

        {/* Положение крышки: Открыт (45°) / Закрыт (0°) */}
        <div className="flex items-center gap-0.5 p-0.5 bg-white border border-slate-200 rounded-lg">
          <button
            type="button"
            onClick={() => onChange({ ...state, lidOpen: true })}
            className={`flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              state.lidOpen
                ? 'bg-emerald-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <ChevronUp className="w-3 h-3 shrink-0" />
            <span>Открыт (45°)</span>
          </button>
          <button
            type="button"
            onClick={() => onChange({ ...state, lidOpen: false })}
            className={`flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              !state.lidOpen
                ? 'bg-slate-800 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <ChevronDown className="w-3 h-3 shrink-0" />
            <span>Закрыт (0°)</span>
          </button>
        </div>

        {/* Тип напольной установки */}
        <div className="flex items-center gap-1.5 px-2 py-1 bg-white border border-slate-200 rounded-lg">
          <Layers className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span className="text-[11px] font-semibold text-slate-600 whitespace-nowrap">Пол:</span>
          <select
            value={state.floorType}
            onChange={(e) =>
              onChange({
                ...state,
                floorType: e.target.value as FloorBoxFloorType,
              })
            }
            className="text-[11px] font-semibold text-slate-900 bg-transparent focus:outline-none cursor-pointer"
          >
            {FLOOR_BOX_FLOOR_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Отделка рамки / крышки */}
        <div
          title="Материал / покрытие декоративной рамки и крышки"
          className="flex items-center gap-1 px-2 py-1 bg-white border border-slate-200 rounded-lg"
        >
          <span className="text-[11px] text-slate-500 mr-0.5">Отделка:</span>
          {FLOOR_BOX_FINISH_OPTIONS.map((fin) => {
            const active = state.finish === fin.id;
            return (
              <button
                key={fin.id}
                type="button"
                title={fin.label}
                onClick={() => onChange({ ...state, finish: fin.id as FloorBoxFinishId })}
                className={`w-4 h-4 rounded-sm border transition-transform cursor-pointer ${
                  active
                    ? 'border-blue-600 ring-2 ring-blue-500/30 scale-110'
                    : 'border-slate-300 hover:scale-105'
                }`}
                style={{ backgroundColor: fin.frameHex }}
                aria-label={fin.label}
              />
            );
          })}
        </div>

        {/* Показ динамических коннекторов в 2D/3D */}
        {onToggleConnectorOverlay && (
          <button
            type="button"
            aria-pressed={showConnectorOverlay}
            onClick={onToggleConnectorOverlay}
            title="Показывать точки подключения (порты Keystone и клеммы 2P+PE) в 2D и 3D"
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              showConnectorOverlay
                ? 'bg-blue-600 border-blue-600 text-white hover:bg-blue-700'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Cable className="w-3.5 h-3.5 shrink-0" />
            <span>Клеммы 2D/3D</span>
            <span
              className={`font-mono text-[10px] px-1 py-0.5 rounded tabular-nums ${
                showConnectorOverlay ? 'bg-blue-800/70 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {connectors.length}
            </span>
          </button>
        )}

        {/* Подобранный напольный короб (BOM) */}
        <div
          title={mounting.title}
          className="ml-auto flex items-center gap-1.5 px-2.5 py-1 bg-white border border-orange-200 rounded-lg text-[11px]"
        >
          <PackageCheck className="w-3.5 h-3.5 text-orange-600 shrink-0" />
          <span className="text-slate-500 font-semibold">Короб:</span>
          <span className="font-mono font-bold text-orange-800 tabular-nums">
            {mounting.code} · {mounting.cutoutWidthMm}×{mounting.cutoutHeightMm}×{mounting.wellDepthMm} мм
          </span>
        </div>
      </div>

      {/* Нижняя строка: карточки отсеков 1..N (в каждом 2 слота 45×45 Keystone / Schuko + клеммы) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
        {bays.map((bayIdx) => {
          const baySlots = slots.filter((s) => s.bayIndex === bayIdx);
          return (
            <div
              key={bayIdx}
              className="flex flex-col gap-1.5 px-2.5 py-2 rounded-lg border border-slate-200 bg-white"
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1">
                <span className="text-[11px] font-bold text-slate-800 font-mono">
                  Отсек {bayIdx + 1} (4M · 2×45×45)
                </span>
                <span className="text-[10px] text-slate-500 font-mono tabular-nums">
                  {baySlots.map((s) => s.meta.ugoCode).join(' + ')}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {baySlots.map((slot) => {
                  const prefix = `B${slot.bayIndex + 1}S${slot.slotInBay + 1}_`;
                  const slotConns = connectors.filter((c) => c.id.startsWith(prefix));
                  return (
                    <div key={slot.globalIndex} className="flex flex-col gap-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] font-bold text-slate-600 font-mono">
                          Слот {slot.bayIndex + 1}.{slot.slotInBay + 1}
                        </span>
                        <span
                          className="text-[10px] font-mono font-semibold truncate"
                          style={{ color: slot.meta.accentHex }}
                        >
                          {slot.meta.ratedSummary}
                        </span>
                      </div>

                      <select
                        value={slot.moduleType}
                        onChange={(e) =>
                          handleSlotChange(
                            slot.globalIndex,
                            e.target.value as FloorBoxSlotModuleType
                          )
                        }
                        aria-label={`Модуль 45×45 для отсека ${slot.bayIndex + 1}, слот ${slot.slotInBay + 1}`}
                        className="w-full px-1.5 py-1 text-[11px] font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded focus:outline-none focus:border-blue-500 cursor-pointer"
                      >
                        {FLOOR_BOX_MODULE_GROUPS.map((grp) => (
                          <optgroup key={grp.id} label={grp.label}>
                            {FLOOR_BOX_SLOT_OPTIONS.filter((opt) => opt.group === grp.id).map(
                              (opt) => (
                                <option key={opt.id} value={opt.id}>
                                  {opt.label}
                                </option>
                              )
                            )}
                          </optgroup>
                        ))}
                      </select>

                      <div className="flex flex-wrap items-center gap-1 min-h-[20px]">
                        {slotConns.length === 0 ? (
                          <span className="text-[10px] text-slate-400 italic">
                            Без клемм (заглушка)
                          </span>
                        ) : (
                          slotConns.map((c) => {
                            const roleMeta = CONNECTOR_ROLE_META[c.role];
                            const dotHex =
                              c.defaultWireColor || roleMeta?.colorHex || '#0891b2';
                            const shortPin = c.label.replace(/^\d+\.\d+:/, '');
                            const sideArrow = SIDE_ARROW[c.pos2d.side] ?? '';
                            const isSel = c.id === selectedConnectorId;
                            return (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => onSelectConnector?.(c.id)}
                                title={`${c.label} · ${roleMeta?.label ?? c.role} (${c.pos2d.side}, заход ${c.inwardOffsetMm ?? 0} мм)`}
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-mono font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                  isSel
                                    ? 'bg-slate-900 border-slate-900 text-white'
                                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-blue-50 hover:border-blue-300'
                                }`}
                              >
                                <span
                                  className="w-1.5 h-1.5 rounded-xs shrink-0"
                                  style={{ backgroundColor: dotHex }}
                                />
                                <span>{shortPin}</span>
                                <span className={isSel ? 'text-slate-300' : 'text-slate-400'}>
                                  {sideArrow}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
