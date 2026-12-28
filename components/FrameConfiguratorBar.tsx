'use client';

import React from 'react';
import {
  AlertTriangle,
  Cable,
  Check,
  Info,
  Layers,
  Package,
  PlugZap,
  Sliders,
  ToggleLeft,
} from 'lucide-react';
import type {
  ComponentConnector,
  FrameColorId,
  FrameInstallationType,
  FramePostModuleType,
} from '@/lib/library-types';
import { CONNECTOR_ROLE_META } from '@/lib/connectors-utils';
import {
  FRAME_MANUFACTURERS,
  FRAME_SERIES_CATALOG,
  getCompatibleInstallationTypes,
  getFrameManufacturerInfo,
  getFrameSeriesInfo,
  getSeriesPostOptions,
  resolveDeviceInSeries,
} from '@/lib/frame-catalog';
import {
  buildFrameBackboxBom,
  buildFrameSpecificationBom,
  FRAME_COLOR_OPTIONS,
  FRAME_INSTALLATION_OPTIONS,
  FRAME_MODULE_GROUPS,
  FRAME_MODULE_OPTIONS,
  type FrameParametricState,
  normalizeFrameStateForSeries,
  resolveFramePosts,
} from '@/lib/parametric-frame';

interface FrameConfiguratorBarProps {
  state: FrameParametricState;
  connectors: ComponentConnector[];
  selectedConnectorId?: string | null;
  showConnectorOverlay?: boolean;
  onToggleConnectorOverlay?: () => void;
  onSelectConnector?: (id: string) => void;
  onChange: (next: FrameParametricState) => void;
}

const SIDE_ARROW: Record<string, string> = {
  top: '↑',
  bottom: '↓',
  left: '←',
  right: '→',
};

export default function FrameConfiguratorBar({
  state,
  connectors,
  selectedConnectorId = null,
  showConnectorOverlay = true,
  onToggleConnectorOverlay,
  onSelectConnector,
  onChange,
}: FrameConfiguratorBarProps) {
  const series = getFrameSeriesInfo(state.seriesId);
  const manufacturer = getFrameManufacturerInfo(series.manufacturerId);
  const postOptions = getSeriesPostOptions(series);
  const compatInstTypes = getCompatibleInstallationTypes(series);
  const posts = resolveFramePosts(state);
  const bom = buildFrameBackboxBom(state);
  const specBom = buildFrameSpecificationBom(state);

  const handleSeriesChange = (nextSeriesId: string) => {
    onChange(
      normalizeFrameStateForSeries({
        ...state,
        seriesId: nextSeriesId,
      })
    );
  };

  const handleModuleChange = (postIndex: number, mod: FramePostModuleType) => {
    const nextModules = [...state.modules];
    while (nextModules.length < 8) nextModules.push('socket_2p_pe');
    nextModules[postIndex] = mod;
    onChange({ ...state, modules: nextModules });
  };

  const unavailableCount = posts.filter((p) => p.availability === 'unavailable').length;

  return (
    <div className="px-4 sm:px-6 py-2.5 bg-amber-50/50 border-b border-amber-200/80 text-xs space-y-2 shrink-0">
      {/* Строка 1: Производитель и серия, система, посты, ориентация, цвет, установка, глубина, клеммы */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 font-semibold text-slate-900 shrink-0">
          <Sliders className="w-3.5 h-3.5 text-amber-600" />
          <span>Серия:</span>
        </div>

        {/* Выбор производителя и серии */}
        <div className="flex items-center gap-1.5 px-2 py-1 bg-white border border-slate-200 rounded-lg max-w-full">
          <select
            value={series.id}
            onChange={(e) => handleSeriesChange(e.target.value)}
            aria-label="Серия и производитель рамок"
            title={manufacturer.compatibilityNote}
            className="text-[11px] font-semibold text-slate-900 bg-transparent focus:outline-none cursor-pointer max-w-[260px]"
          >
            {FRAME_MANUFACTURERS.map((mfg) => (
              <optgroup key={mfg.id} label={mfg.name}>
                {FRAME_SERIES_CATALOG.filter((s) => s.manufacturerId === mfg.id).map((s) => (
                  <option key={s.id} value={s.id}>
                    {mfg.shortName} · {s.name} ({s.systemLabel}, {s.mountingLabel})
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <span
            title={`${series.note}. ${manufacturer.compatibilityNote}`}
            className="px-1.5 py-0.5 text-[10px] font-mono font-bold rounded bg-amber-100 text-amber-900 whitespace-nowrap"
          >
            {series.systemLabel}
          </span>
        </div>

        {/* Выбор количества постов / модулей (согласно серии) */}
        <div className="flex items-center gap-0.5 p-0.5 bg-white border border-slate-200 rounded-lg">
          {postOptions.map((cnt) => (
            <button
              key={cnt}
              type="button"
              onClick={() => onChange({ ...state, postsCount: cnt })}
              className={`px-2 py-1 text-[11px] font-mono font-bold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                state.postsCount === cnt
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {cnt}
              {series.isModularUnits ? 'M' : 'П'}
            </button>
          ))}
        </div>

        {/* Ориентация */}
        <div className="flex items-center gap-0.5 p-0.5 bg-white border border-slate-200 rounded-lg">
          {(
            [
              { id: 'horizontal', label: 'Гориз.' },
              { id: 'vertical', label: 'Вертик.' },
            ] as const
          ).map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => onChange({ ...state, orientation: o.id })}
              className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                state.orientation === o.id
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>

        {/* Цвет рамки */}
        <div
          title={
            manufacturer.colorsCount
              ? `Цвет рамки (всего подтверждено цветов у ${manufacturer.shortName}: ${manufacturer.colorsCount})`
              : 'Цвет декоративной рамки и механизмов'
          }
          className="flex items-center gap-1 px-2 py-1 bg-white border border-slate-200 rounded-lg"
        >
          <span className="text-[11px] text-slate-500 mr-0.5">Цвет:</span>
          {FRAME_COLOR_OPTIONS.map((c) => {
            const active = state.color === c.id;
            return (
              <button
                key={c.id}
                type="button"
                title={c.label}
                onClick={() => onChange({ ...state, color: c.id as FrameColorId })}
                className={`w-4 h-4 rounded-sm border transition-transform cursor-pointer ${
                  active
                    ? 'border-blue-600 ring-2 ring-blue-500/30 scale-110'
                    : 'border-slate-300 hover:scale-105'
                }`}
                style={{ backgroundColor: c.faceHex }}
                aria-label={c.label}
              />
            );
          })}
          {manufacturer.colorsCount && (
            <span className="text-[10px] font-mono text-slate-500 ml-0.5">
              {manufacturer.colorsCount}цв
            </span>
          )}
        </div>

        {/* Выбор установки / основания стены */}
        <div className="flex items-center gap-1.5 px-2 py-1 bg-white border border-slate-200 rounded-lg">
          <Layers className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span className="text-[11px] font-semibold text-slate-600 whitespace-nowrap">
            Монтаж:
          </span>
          <select
            value={state.installationType}
            onChange={(e) =>
              onChange({
                ...state,
                installationType: e.target.value as FrameInstallationType,
              })
            }
            className="text-[11px] font-semibold text-slate-900 bg-transparent focus:outline-none cursor-pointer"
          >
            {FRAME_INSTALLATION_OPTIONS.filter((opt) => compatInstTypes.includes(opt.id)).map(
              (opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              )
            )}
          </select>
        </div>

        {/* Опция: для выключателей всегда глубокие подрозетники */}
        {state.installationType !== 'surface' && (
          <button
            type="button"
            role="checkbox"
            aria-checked={state.alwaysDeepForSwitches}
            onClick={() =>
              onChange({
                ...state,
                alwaysDeepForSwitches: !state.alwaysDeepForSwitches,
              })
            }
            title="Если включено — для всех выключателей, проходных/перекрёстных, возвратных кнопок, диммеров, жалюзи, термостатов и датчиков подбирается глубокий подрозетник (60 мм)"
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              state.alwaysDeepForSwitches
                ? 'bg-orange-600 border-orange-600 text-white hover:bg-orange-700'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {state.alwaysDeepForSwitches ? (
              <Check className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <ToggleLeft className="w-3.5 h-3.5 shrink-0 text-slate-400" />
            )}
            <span>Выключатели → 60 мм</span>
          </button>
        )}

        {/* Глубина остальных постов */}
        {state.installationType !== 'surface' && (
          <div className="flex items-center gap-1 px-2 py-0.5 bg-white border border-slate-200 rounded-lg">
            <span className="text-[11px] text-slate-500 whitespace-nowrap">Прочие:</span>
            {([45, 60] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onChange({ ...state, baseBackboxDepthMm: d })}
                className={`px-1.5 py-0.5 text-[11px] font-mono font-bold rounded transition-colors cursor-pointer ${
                  state.baseBackboxDepthMm === d
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {d} мм
              </button>
            ))}
          </div>
        )}

        {/* Быстрый показ динамических коннекторов в 2D/3D */}
        {onToggleConnectorOverlay && (
          <button
            type="button"
            aria-pressed={showConnectorOverlay}
            onClick={onToggleConnectorOverlay}
            title="Показывать точки подключения (клеммы/порты) в 2D и 3D при смене типов постов"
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
      </div>

      {/* Инфо-строка совместимости серии */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 bg-white/75 border border-amber-200/70 rounded-lg px-2.5 py-1">
        <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
          <Info className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span>
            {series.manufacturerName} {series.name}:
          </span>
        </span>
        <span>{series.note}</span>
        {series.ipRating && (
          <span className="font-mono font-bold text-sky-700">{series.ipRating}</span>
        )}
        {series.systemKind === '45x45' && (
          <span className="font-semibold text-indigo-700">
            · Механизм 45×45 в пост 55 ставится через adapter_45 или суппорт
          </span>
        )}
        {(series.manufacturerId === 'voltum' || series.manufacturerId === 'werkel') && (
          <span className="font-semibold text-amber-800">
            · В стандарт 55×55 не входит
          </span>
        )}
        <span className="text-slate-500">
          · 2–3-местные блоки и силовые 32 А → «Силовые разъёмы и блочные ЭУИ»
        </span>
        {unavailableCount > 0 && (
          <span className="inline-flex items-center gap-1 font-semibold text-rose-700 ml-auto">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{unavailableCount} пост(а) отсутствуют в матрице серии</span>
          </span>
        )}
      </div>

      {/* Строка 2: настройка каждого поста (1..N) с живыми коннекторами, артикулом и статусом Р/У */}
      <div className="flex flex-col xl:flex-row xl:items-stretch gap-2">
        <div
          className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 ${
            posts.length > 5 ? 'xl:grid-cols-4' : 'xl:grid-cols-5'
          } gap-2 flex-1`}
        >
          {posts.map((post) => {
            const prefix = `P${post.postIndex + 1}_`;
            const postConns = connectors.filter((c) => c.id.startsWith(prefix));
            const isUnavailable = post.availability === 'unavailable';
            return (
              <div
                key={post.postIndex}
                className={`flex flex-col gap-1.5 px-2.5 py-1.5 rounded-lg border bg-white ${
                  isUnavailable
                    ? 'border-rose-300 bg-rose-50/30'
                    : post.isDeep
                    ? 'border-orange-300/90'
                    : 'border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-700 font-mono">
                    {series.isModularUnits ? `Мод. ${post.postIndex + 1}` : `Пост ${post.postIndex + 1}`}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span
                      title={`Артикул в серии ${series.name}`}
                      className={`text-[10px] font-mono font-semibold ${
                        isUnavailable
                          ? 'text-rose-700'
                          : post.article
                          ? 'text-emerald-700'
                          : 'text-slate-500'
                      }`}
                    >
                      {post.articleDisplay}
                    </span>
                    <span
                      title={post.reason}
                      className={`text-[10px] font-mono font-semibold tabular-nums ${
                        post.isDeep ? 'text-orange-700' : 'text-blue-700'
                      }`}
                    >
                      {post.shortLabel}
                    </span>
                  </div>
                </div>

                <select
                  value={post.moduleType}
                  onChange={(e) =>
                    handleModuleChange(post.postIndex, e.target.value as FramePostModuleType)
                  }
                  aria-label={`Механизм для поста ${post.postIndex + 1}`}
                  className="w-full px-1.5 py-1 text-[11px] font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  {FRAME_MODULE_GROUPS.map((grp) => (
                    <optgroup key={grp.id} label={grp.label}>
                      {FRAME_MODULE_OPTIONS.filter((opt) => opt.group === grp.id).map((opt) => {
                        const res = resolveDeviceInSeries(series.id, opt.id, state.color);
                        const availMark =
                          res.availability === 'supported'
                            ? ''
                            : res.availability === 'unverified'
                            ? ' [?]'
                            : ' [нет в серии]';
                        const artMark = !opt.hasSprite ? ' (без спр.)' : '';
                        return (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                            {artMark}
                            {availMark}
                          </option>
                        );
                      })}
                    </optgroup>
                  ))}
                </select>

                {/* Живые клеммы/коннекторы выбранного механизма поста */}
                <div className="flex flex-wrap items-center gap-1 min-h-[20px]">
                  {postConns.length === 0 ? (
                    <span className="text-[10px] text-slate-400 italic">
                      Без клемм ({post.moduleMeta.shortLabel})
                    </span>
                  ) : (
                    postConns.map((c) => {
                      const roleMeta = CONNECTOR_ROLE_META[c.role];
                      const dotHex = c.defaultWireColor || roleMeta?.colorHex || '#0891b2';
                      const shortPin = c.label.replace(/^P\d+:/, '');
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

        {/* Сводка подбора подрозетников + рамки/комплектующих §2.6 */}
        <div className="flex flex-col justify-center gap-1 px-3 py-1.5 bg-white border border-slate-200 rounded-lg shrink-0 text-[11px] max-w-full xl:max-w-[320px]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
              <Package className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span>Рамка / осн.:</span>
            </span>
            {specBom.lines
              .filter((l) => l.kind === 'frame' || l.kind === 'accessory')
              .map((l, idx) => (
                <span key={`${l.code}-${idx}`} className="font-mono text-slate-800">
                  {idx > 0 && <span className="text-slate-300 mr-1.5">·</span>}
                  {l.qty}× {l.code}
                  <span className="text-slate-500"> ({l.articleDisplay})</span>
                </span>
              ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
              <PlugZap className="w-3.5 h-3.5 text-orange-600 shrink-0" />
              <span>Короба:</span>
            </span>
            {bom.map((item, idx) => (
              <span key={item.code} className="font-mono font-semibold text-slate-900 tabular-nums">
                {idx > 0 && <span className="text-slate-300 mr-1.5">·</span>}
                {item.count}× {item.code}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
