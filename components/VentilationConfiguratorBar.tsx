'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Box,
  Cable,
  Calculator,
  Gauge,
  Ruler,
  ShieldCheck,
  Sliders,
  Sparkles,
  Waves,
  Wind,
} from 'lucide-react';
import type {
  ComponentConnector,
  SlotDiffuserAirflowMode,
  SlotDiffuserFinishId,
  SlotDiffuserJetMode,
  SlotDiffuserMountKind,
  SlotDiffuserSelectionMode,
  SlotDiffuserSpigotLayout,
  SlotDiffuserView3DMode,
} from '@/lib/library-types';
import {
  DUCT_MAX_VELOCITY_OPTIONS,
  SLOT_DN_OPTIONS,
  SLOT_FINISH_OPTIONS,
  SLOT_JET_MODE_OPTIONS,
  SLOT_LENGTH_PRESETS,
  SLOT_MAX_VELOCITY_OPTIONS,
  SLOT_MOUNT_OPTIONS,
  SLOT_SPIGOT_LAYOUT_OPTIONS,
  SLOT_VIEW_3D_OPTIONS,
  type SlotDiffuserParametricState,
  type SlotDiffuserSpigotDnMode,
  applyAutoCalculationToState,
  getEffectiveSpigotCount,
  getMaxSpigotsForLength,
  resolveSlotDiffuserAerodynamics,
} from '@/lib/parametric-ventilation';

interface VentilationConfiguratorBarProps {
  state: SlotDiffuserParametricState;
  connectors: ComponentConnector[];
  showConnectorOverlay?: boolean;
  onToggleConnectorOverlay?: () => void;
  onChange: (next: SlotDiffuserParametricState) => void;
}

export default function VentilationConfiguratorBar({
  state,
  connectors,
  showConnectorOverlay = true,
  onToggleConnectorOverlay,
  onChange,
}: VentilationConfiguratorBarProps) {
  const [showRoomCalc, setShowRoomCalc] = useState(false);
  const [roomAreaM2, setRoomAreaM2] = useState(24);
  const [roomHeightM, setRoomHeightM] = useState(3.0);
  const [airExchangeRate, setAirExchangeRate] = useState(3.0);

  const aero = resolveSlotDiffuserAerodynamics(state);
  const isShadow = state.kind === 'shadow_slot_diffuser';
  const maxSlots = isShadow ? 2 : 4;
  const slotOptions = Array.from({ length: maxSlots }, (_, i) => i + 1);
  const effSpigots = getEffectiveSpigotCount(state);
  const maxFitSpigots = getMaxSpigotsForLength(state.lengthMm, state.spigotLayout, state.spigotDn);

  const updateWithAuto = (patch: Partial<SlotDiffuserParametricState>) => {
    onChange(applyAutoCalculationToState({ ...state, ...patch }));
  };

  const switchSelectionMode = (mode: SlotDiffuserSelectionMode) => {
    if (mode === state.selectionMode) return;
    if (mode === 'auto') {
      onChange(
        applyAutoCalculationToState({
          ...state,
          selectionMode: 'auto',
          targetAirflowM3h: aero.ratedAirflowM3h || state.targetAirflowM3h,
        })
      );
    } else {
      onChange({ ...state, selectionMode: 'manual' });
    }
  };

  const calculatedRoomL = Math.max(30, Math.round((roomAreaM2 * roomHeightM * airExchangeRate) / 5) * 5);

  return (
    <div className="px-4 sm:px-6 py-2.5 bg-cyan-50/50 border-b border-cyan-200/80 text-xs space-y-2 shrink-0">
      {/* Строка 1: Расчётные параметры подбора щелей и патрубков КСД */}
      <div className="flex flex-wrap items-center gap-2 relative">
        <div className="flex items-center gap-1.5 font-semibold text-slate-900 shrink-0">
          <Sliders className="w-3.5 h-3.5 text-cyan-700" />
          <span>{isShadow ? 'Теневая решётка:' : 'Щелевая решётка:'}</span>
        </div>

        {/* Режим подбора: Авторасчёт по параметрам / Ручной */}
        <div className="flex items-center gap-0.5 p-0.5 bg-white border border-slate-200 rounded-lg">
          <button
            type="button"
            onClick={() => switchSelectionMode('auto')}
            className={`flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
              state.selectionMode === 'auto'
                ? 'bg-cyan-700 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Sparkles className="w-3 h-3" />
            <span>Авторасчёт</span>
          </button>
          <button
            type="button"
            onClick={() => switchSelectionMode('manual')}
            className={`px-2 py-0.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
              state.selectionMode === 'manual'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <span>Ручной</span>
          </button>
        </div>

        {state.selectionMode === 'auto' ? (
          <>
            {/* Задаваемый расход L (м³/ч) + расчёт по помещению */}
            <div className="flex items-center gap-1.5 px-2 py-1 bg-white border border-cyan-300 rounded-lg">
              <span className="text-[11px] font-semibold text-slate-700">Расход L:</span>
              <input
                type="number"
                min={30}
                max={2000}
                step={10}
                value={state.targetAirflowM3h}
                onChange={(e) => {
                  const v = parseInt(e.target.value, 10);
                  if (!Number.isNaN(v)) {
                    updateWithAuto({ targetAirflowM3h: Math.max(30, Math.min(2000, v)) });
                  }
                }}
                aria-label="Требуемый расход воздуха, м³/ч"
                className="w-16 px-1.5 py-0.5 text-[11px] font-mono font-bold text-cyan-900 border border-slate-200 rounded text-right focus:outline-none focus:border-cyan-600 tabular-nums"
              />
              <span className="text-[11px] font-mono text-slate-500">м³/ч</span>
              <button
                type="button"
                onClick={() => setShowRoomCalc((v) => !v)}
                title="Рассчитать расход воздуха L по площади и кратности помещения"
                className={`flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold rounded border transition-colors cursor-pointer ${
                  showRoomCalc
                    ? 'bg-cyan-700 border-cyan-700 text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Calculator className="w-3 h-3" />
                <span>S×H×n</span>
              </button>
            </div>

            {/* Поповер расчёта по помещению */}
            {showRoomCalc && (
              <div className="absolute left-0 top-full mt-1.5 z-30 p-3 bg-white border border-cyan-200 rounded-xl shadow-xl flex flex-wrap items-center gap-2.5 text-xs">
                <span className="font-bold text-slate-900">Расчёт L = S · H · n:</span>
                <label className="flex items-center gap-1 text-[11px] text-slate-600">
                  <span>S (м²)</span>
                  <input
                    type="number"
                    min={4}
                    max={500}
                    step={1}
                    value={roomAreaM2}
                    onChange={(e) => setRoomAreaM2(Math.max(4, Number(e.target.value) || 4))}
                    className="w-14 px-1.5 py-0.5 font-mono font-bold text-slate-900 border border-slate-200 rounded text-right"
                  />
                </label>
                <label className="flex items-center gap-1 text-[11px] text-slate-600">
                  <span>H (м)</span>
                  <input
                    type="number"
                    min={2.2}
                    max={8}
                    step={0.1}
                    value={roomHeightM}
                    onChange={(e) => setRoomHeightM(Math.max(2.2, Number(e.target.value) || 2.7))}
                    className="w-14 px-1.5 py-0.5 font-mono font-bold text-slate-900 border border-slate-200 rounded text-right"
                  />
                </label>
                <label className="flex items-center gap-1 text-[11px] text-slate-600">
                  <span>Кратность n</span>
                  <input
                    type="number"
                    min={0.5}
                    max={15}
                    step={0.5}
                    value={airExchangeRate}
                    onChange={(e) => setAirExchangeRate(Math.max(0.5, Number(e.target.value) || 1))}
                    className="w-14 px-1.5 py-0.5 font-mono font-bold text-slate-900 border border-slate-200 rounded text-right"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    updateWithAuto({ targetAirflowM3h: calculatedRoomL });
                    setShowRoomCalc(false);
                  }}
                  className="px-2.5 py-1 text-[11px] font-semibold text-white bg-cyan-700 hover:bg-cyan-800 rounded-lg cursor-pointer"
                >
                  Применить {calculatedRoomL} м³/ч
                </button>
              </div>
            )}

            {/* Ограничения скоростей: в щели и в патрубке КСД */}
            <div className="flex items-center gap-1 px-2 py-1 bg-white border border-slate-200 rounded-lg">
              <span className="text-[11px] font-semibold text-slate-600">v_щ max:</span>
              {SLOT_MAX_VELOCITY_OPTIONS.map((vMax) => (
                <button
                  key={vMax}
                  type="button"
                  onClick={() => updateWithAuto({ maxSlotVelocityMs: vMax })}
                  className={`px-1.5 py-0.5 text-[11px] font-mono font-bold rounded transition-colors cursor-pointer ${
                    state.maxSlotVelocityMs === vMax
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {vMax}
                </button>
              ))}
              <span className="text-[10px] text-slate-400">м/с</span>
            </div>

            <div className="flex items-center gap-1 px-2 py-1 bg-white border border-slate-200 rounded-lg">
              <span className="text-[11px] font-semibold text-slate-600">v_патр max:</span>
              {DUCT_MAX_VELOCITY_OPTIONS.map((vMax) => (
                <button
                  key={vMax}
                  type="button"
                  onClick={() => updateWithAuto({ maxDuctVelocityMs: vMax })}
                  className={`px-1.5 py-0.5 text-[11px] font-mono font-bold rounded transition-colors cursor-pointer ${
                    state.maxDuctVelocityMs === vMax
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {vMax}
                </button>
              ))}
              <span className="text-[10px] text-slate-400">м/с</span>
            </div>

            {/* Выбор Ø патрубка: Авто или фиксированный Ø для расчёта кол-ва патрубков */}
            <div className="flex items-center gap-1 px-2 py-1 bg-white border border-slate-200 rounded-lg">
              <span className="text-[11px] font-semibold text-slate-600">Ø КСД:</span>
              {(['auto', ...SLOT_DN_OPTIONS] as SlotDiffuserSpigotDnMode[]).map((dnOpt) => (
                <button
                  key={String(dnOpt)}
                  type="button"
                  onClick={() => updateWithAuto({ spigotDnMode: dnOpt })}
                  className={`px-1.5 py-0.5 text-[11px] font-mono font-bold rounded transition-colors cursor-pointer ${
                    state.spigotDnMode === dnOpt
                      ? 'bg-cyan-700 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {dnOpt === 'auto' ? 'Авто' : `Ø${dnOpt}`}
                </button>
              ))}
            </div>

            {/* Результат авторасчёта: щели + патрубки */}
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-cyan-700 text-white rounded-lg text-[11px] font-mono font-bold tabular-nums">
              <span>Расчёт:</span>
              <span>{state.slotsCount} щел.</span>
              <span>·</span>
              <span>
                {effSpigots}×Ø{state.spigotDn}
              </span>
            </div>

            {aero.capacityExceeded && (
              <button
                type="button"
                onClick={() => updateWithAuto({ lengthMm: aero.recommendedMinLengthMm })}
                title="Текущая длина недостаточна для заданного расхода при выбранном лимите скорости — нажмите для увеличения длины"
                className="flex items-center gap-1 px-2 py-1 bg-amber-100 border border-amber-300 text-amber-900 rounded-lg text-[11px] font-semibold hover:bg-amber-200 transition-colors cursor-pointer"
              >
                <AlertTriangle className="w-3 h-3 text-amber-700 shrink-0" />
                <span>Увеличить длину до {aero.recommendedMinLengthMm} мм</span>
              </button>
            )}
          </>
        ) : (
          <>
            {/* Ручной выбор количества щелей и патрубков */}
            <div className="flex items-center gap-1 px-2 py-1 bg-white border border-slate-200 rounded-lg">
              <span className="text-[11px] font-semibold text-slate-600">Щели:</span>
              {slotOptions.map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => onChange({ ...state, slotsCount: cnt })}
                  className={`px-2 py-0.5 text-[11px] font-mono font-bold rounded transition-colors cursor-pointer ${
                    state.slotsCount === cnt
                      ? 'bg-cyan-700 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {cnt}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 px-2 py-1 bg-white border border-slate-200 rounded-lg">
              <span className="text-[11px] font-semibold text-slate-600">Патрубок КСД:</span>
              {SLOT_DN_OPTIONS.map((dn) => (
                <button
                  key={dn}
                  type="button"
                  onClick={() => updateWithAuto({ spigotDn: dn })}
                  className={`px-1.5 py-0.5 text-[11px] font-mono font-bold rounded transition-colors cursor-pointer ${
                    state.spigotDn === dn
                      ? 'bg-cyan-700 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Ø{dn}
                </button>
              ))}
              {state.spigotLayout === 'side_top' && (
                <div className="flex items-center gap-0.5 pl-1 border-l border-slate-200">
                  {([1, 2, 3, 4] as const).map((cnt) => {
                    const disabled = cnt > maxFitSpigots;
                    return (
                      <button
                        key={cnt}
                        type="button"
                        disabled={disabled}
                        onClick={() => onChange({ ...state, spigotCount: cnt })}
                        className={`px-1.5 py-0.5 text-[11px] font-mono font-bold rounded transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                          effSpigots === cnt
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {cnt}×Ø
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Строка 2: Длина, тип потока, конструкция, КСД и 3D-вид + CFD настил струи */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Длина решётки (мм) */}
        <div className="flex flex-wrap items-center gap-1 px-2 py-1 bg-white border border-slate-200 rounded-lg">
          <Ruler className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span className="text-[11px] font-semibold text-slate-600 mr-0.5">Длина:</span>
          <div className="flex items-center gap-0.5">
            {SLOT_LENGTH_PRESETS.map((len) => (
              <button
                key={len}
                type="button"
                onClick={() => updateWithAuto({ lengthMm: len })}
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
            min={400}
            max={2500}
            step={50}
            value={state.lengthMm}
            onChange={(e) => {
              const v = parseInt(e.target.value, 10);
              if (!Number.isNaN(v)) {
                updateWithAuto({ lengthMm: Math.max(400, Math.min(2500, v)) });
              }
            }}
            aria-label="Длина решётки в миллиметрах"
            className="w-16 px-1.5 py-0.5 text-[11px] font-mono font-bold text-slate-900 border border-slate-200 rounded text-right focus:outline-none focus:border-cyan-600 tabular-nums"
          />
          <span className="text-[11px] font-mono text-slate-500">мм</span>
        </div>

        {/* Приток / Вытяжка */}
        <div className="flex items-center gap-1 p-0.5 bg-white border border-slate-200 rounded-lg">
          {(
            [
              { id: 'supply', label: 'Приток (П)' },
              { id: 'exhaust', label: 'Вытяжка (В)' },
            ] as Array<{ id: SlotDiffuserAirflowMode; label: string }>
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => onChange({ ...state, airflowMode: mode.id })}
              className={`flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                state.airflowMode === mode.id
                  ? mode.id === 'supply'
                    ? 'bg-sky-600 text-white'
                    : 'bg-amber-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Wind className="w-3 h-3" />
              <span>{mode.label}</span>
            </button>
          ))}
        </div>

        {/* Монтаж и врезка КСД */}
        <div className="flex items-center gap-1.5 px-2 py-1 bg-white border border-slate-200 rounded-lg">
          <select
            value={state.mountKind}
            onChange={(e) =>
              onChange({ ...state, mountKind: e.target.value as SlotDiffuserMountKind })
            }
            aria-label="Тип монтажа решётки"
            className="text-[11px] font-semibold text-slate-900 bg-transparent focus:outline-none cursor-pointer"
          >
            {SLOT_MOUNT_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.shortLabel}
              </option>
            ))}
          </select>
          <span className="text-slate-300">|</span>
          <select
            value={state.spigotLayout}
            onChange={(e) =>
              updateWithAuto({
                spigotLayout: e.target.value as SlotDiffuserSpigotLayout,
              })
            }
            aria-label="Расположение врезки в КСД"
            className="text-[11px] font-semibold text-slate-900 bg-transparent focus:outline-none cursor-pointer"
          >
            {SLOT_SPIGOT_LAYOUT_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.shortLabel}
              </option>
            ))}
          </select>
        </div>

        {/* Заслонка и изоляция КСД */}
        <button
          type="button"
          aria-pressed={state.hasDamper}
          onClick={() => onChange({ ...state, hasDamper: !state.hasDamper })}
          className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            state.hasDamper
              ? 'bg-slate-900 border-slate-900 text-white'
              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Gauge className="w-3 h-3" />
          <span>Заслонка</span>
        </button>

        <button
          type="button"
          aria-pressed={state.insulatedPlenum}
          onClick={() => onChange({ ...state, insulatedPlenum: !state.insulatedPlenum })}
          className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            state.insulatedPlenum
              ? 'bg-cyan-700 border-cyan-700 text-white'
              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <ShieldCheck className="w-3 h-3" />
          <span>Изоляция</span>
        </button>

        {/* Цвет решётки */}
        <div className="flex items-center gap-1 px-2 py-1 bg-white border border-slate-200 rounded-lg">
          {SLOT_FINISH_OPTIONS.map((fin) => {
            const active = state.finish === fin.id;
            return (
              <button
                key={fin.id}
                type="button"
                title={fin.label}
                onClick={() => onChange({ ...state, finish: fin.id as SlotDiffuserFinishId })}
                className={`w-4 h-4 rounded-sm border transition-transform cursor-pointer ${
                  active
                    ? 'border-cyan-700 ring-2 ring-cyan-500/30 scale-110'
                    : 'border-slate-300 hover:scale-105'
                }`}
                style={{ backgroundColor: fin.bodyHex }}
                aria-label={fin.label}
              />
            );
          })}
        </div>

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
            <span>Патрубки</span>
            <span
              className={`font-mono text-[10px] px-1 py-0.5 rounded tabular-nums ${
                showConnectorOverlay ? 'bg-blue-800/70 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {connectors.length}
            </span>
          </button>
        )}
      </div>

      {/* Строка 3: Переключатель вида 3D (Прибор / В потолке / В стене) + CFD настил струи + Расчёт аэродинамики */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 px-2 py-1 bg-white border border-slate-200 rounded-lg">
          <Box className="w-3.5 h-3.5 text-slate-600 shrink-0" />
          <span className="text-[11px] font-semibold text-slate-600">Вид в 3D:</span>
          {SLOT_VIEW_3D_OPTIONS.map((vOpt) => (
            <button
              key={vOpt.id}
              type="button"
              onClick={() =>
                onChange({
                  ...state,
                  viewPlacement3d: vOpt.id as SlotDiffuserView3DMode,
                  showCfdJet: vOpt.id !== 'isolated' ? true : state.showCfdJet,
                })
              }
              className={`px-2 py-0.5 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                state.viewPlacement3d === vOpt.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {vOpt.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          aria-pressed={state.showCfdJet}
          onClick={() => onChange({ ...state, showCfdJet: !state.showCfdJet })}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            state.showCfdJet
              ? 'bg-indigo-600 border-indigo-600 text-white hover:bg-indigo-700'
              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Waves className="w-3.5 h-3.5 shrink-0" />
          <span>Настил струи CFD</span>
        </button>

        {state.showCfdJet && state.airflowMode === 'supply' && (
          <div className="flex items-center gap-1 px-2 py-1 bg-white border border-indigo-200 rounded-lg">
            <span className="text-[11px] font-semibold text-slate-600">Струя:</span>
            {SLOT_JET_MODE_OPTIONS.map((jOpt) => (
              <button
                key={jOpt.id}
                type="button"
                onClick={() => onChange({ ...state, jetMode: jOpt.id as SlotDiffuserJetMode })}
                className={`px-1.5 py-0.5 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                  state.jetMode === jOpt.id
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:bg-indigo-50'
                }`}
              >
                {jOpt.label}
              </button>
            ))}
          </div>
        )}

        {/* Расчётные инженерные показатели */}
        <div className="ml-auto flex flex-wrap items-center gap-2 px-2.5 py-1 bg-white border border-cyan-200 rounded-lg text-[11px] font-mono font-semibold text-slate-800 tabular-nums">
          <span className="text-cyan-800">{aero.ratedAirflowM3h} м³/ч</span>
          <span className="text-slate-300">·</span>
          <span>v_щ={aero.slotVelocityMs} м/с</span>
          <span className="text-slate-300">·</span>
          <span>v_п={aero.ductVelocityMs} м/с</span>
          <span className="text-slate-300">·</span>
          <span className="text-indigo-700">L₀.₂={aero.throwDistance02M} м</span>
          <span className="text-slate-300">·</span>
          <span className="text-slate-600">
            {aero.noiseDba} дБА · {aero.pressureDropPa} Па
          </span>
        </div>
      </div>
    </div>
  );
}
