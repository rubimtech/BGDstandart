'use client';

import React, { useState } from 'react';
import {
  Check,
  Code,
  Copy,
  Download,
  FileCode2,
  Info,
  Package,
  Scale,
  Star,
  Wrench,
  X,
} from 'lucide-react';
import type { DimensionsMm, LibraryComponent } from '@/lib/library-types';
import { resolveComponentCapabilities } from '@/lib/category-profiles';
import {
  buildFrameSpecificationBom,
  type FrameParametricState,
  getFrameInstallationMeta,
  resolveFramePosts,
} from '@/lib/parametric-frame';
import {
  getFrameManufacturerInfo,
  getFrameSeriesInfo,
} from '@/lib/frame-catalog';
import {
  type FloorBoxParametricState,
  getFloorBoxFinishMeta,
  getFloorBoxFloorMeta,
  resolveFloorBoxMountingBox,
  resolveFloorBoxSlots,
} from '@/lib/parametric-floor-box';

interface BimInspectorPanelProps {
  component: LibraryComponent;
  dimensionsMm: DimensionsMm;
  connectorsCount: number;
  frameConfig?: FrameParametricState;
  floorBoxConfig?: FloorBoxParametricState;
  rubimExportQuery?: string;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  isInCompare: boolean;
  onToggleCompare: () => void;
  onOpenCodeModal: () => void;
  onOpenConnectors?: () => void;
  onOpenInStudio?: () => void;
  onClose: () => void;
  embedded?: boolean;
}

function SpecRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value?: string | number | null;
  mono?: boolean;
}) {
  if (value === undefined || value === null || value === '') return null;
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5 border-b border-slate-100 last:border-b-0 text-xs">
      <span className="text-slate-500 shrink-0">{label}</span>
      <span
        className={`text-right text-slate-900 break-words ${
          mono ? 'font-mono font-medium tabular-nums' : 'font-medium'
        }`}
      >
        {value}
      </span>
    </div>
  );
}

export default function BimInspectorPanel({
  component,
  dimensionsMm,
  connectorsCount,
  frameConfig,
  floorBoxConfig,
  rubimExportQuery,
  isFavorite,
  onToggleFavorite,
  isInCompare,
  onToggleCompare,
  onOpenCodeModal,
  onOpenConnectors,
  onOpenInStudio,
  onClose,
  embedded = false,
}: BimInspectorPanelProps) {
  const [copiedSpec, setCopiedSpec] = useState(false);
  const caps = resolveComponentCapabilities(component);
  const { meta } = component;

  const handleCopyPassport = async () => {
    const payload = {
      id: component.id,
      code: component.code,
      categoryPath: component.categoryPath,
      domain: caps.domain,
      revitCategory: caps.profile.revitCategoryHint,
      dimensionsMm,
      meta,
      connectorsCount: caps.supportsConnectors ? connectorsCount : 0,
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      setCopiedSpec(true);
      window.setTimeout(() => setCopiedSpec(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadSvg2d = () => {
    if (!component.svgContent) return;
    const blob = new Blob([component.svgContent], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${component.code}_2d.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const wireMins = component.connectors
    .map((c) => c.wireSectionMinMm2)
    .filter((v): v is number => typeof v === 'number');
  const wireMaxs = component.connectors
    .map((c) => c.wireSectionMaxMm2)
    .filter((v): v is number => typeof v === 'number');
  const wireRange =
    wireMins.length > 0 || wireMaxs.length > 0
      ? `${wireMins.length > 0 ? Math.min(...wireMins) : '—'}–${wireMaxs.length > 0 ? Math.max(...wireMaxs) : '—'} мм²`
      : null;

  const torques = component.connectors
    .map((c) => c.torqueNm)
    .filter((v): v is number => typeof v === 'number');
  const torqueDisplay =
    torques.length > 0
      ? `${Math.min(...torques)}${Math.max(...torques) !== Math.min(...torques) ? `–${Math.max(...torques)}` : ''} Н·м`
      : null;

  const innerBody = (
    <>
      {!embedded && (
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 bg-slate-50/70 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Info className="w-4 h-4 text-blue-600 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-xs font-bold text-slate-900 truncate">Паспорт BIM-объекта</h3>
              <p className="text-[11px] text-slate-500 truncate font-mono">{component.code}</p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onToggleFavorite}
              title={isFavorite ? 'Убрать из избранного' : 'Добавить в избранное'}
              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                isFavorite
                  ? 'bg-amber-50 border-amber-300 text-amber-600'
                  : 'bg-white border-slate-200 text-slate-500 hover:text-amber-600'
              }`}
            >
              <Star className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggleCompare}
              title={isInCompare ? 'Убрать из сравнения' : 'Добавить к сравнению'}
              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                isInCompare
                  ? 'bg-indigo-50 border-indigo-300 text-indigo-600'
                  : 'bg-white border-slate-200 text-slate-500 hover:text-indigo-600'
              }`}
            >
              <Scale className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Закрыть паспорт"
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Тело паспорта */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Блок 1: Идентификация и BIM-классификация */}
        <section>
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
            Идентификация и BIM
          </h4>
          <div className="bg-slate-50/60 border border-slate-200/80 rounded-xl px-3 py-1">
            <SpecRow label="Код" value={component.code} mono />
            <SpecRow label="Наименование" value={meta.title} />
            <SpecRow label="Производитель" value={meta.manufacturer} />
            <SpecRow label="Артикул" value={meta.article} mono />
            <SpecRow label="Категория" value={component.categoryPath.join(' / ')} />
            <SpecRow label="Профиль" value={caps.profile.label} />
            <SpecRow label="Revit Category" value={caps.profile.revitCategoryHint} mono />
          </div>
        </section>

        {/* Блок 2: Геометрия и размещение */}
        <section>
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
            Геометрия и размещение
          </h4>
          <div className="bg-slate-50/60 border border-slate-200/80 rounded-xl px-3 py-1">
            <SpecRow label="Ширина (X)" value={`${dimensionsMm.width} мм`} mono />
            <SpecRow label="Высота (Z)" value={`${dimensionsMm.height} мм`} mono />
            <SpecRow label="Глубина (Y)" value={`${dimensionsMm.depth} мм`} mono />
            <SpecRow
              label="Масса"
              value={meta.weightKg !== undefined ? `${meta.weightKg} кг` : null}
              mono
            />
            <SpecRow
              label="Монтаж"
              value={meta.mounting || caps.profile.defaultMounting}
            />
          </div>
        </section>

        {/* Блок 3: Параметры домена */}
        <section>
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
            Параметры категории
          </h4>
          <div className="bg-slate-50/60 border border-slate-200/80 rounded-xl px-3 py-1">
            {caps.supportsDinModules && (
              <SpecRow label="Модулей DIN (18 мм)" value={meta.modules} mono />
            )}
            <SpecRow label="Полюса" value={meta.poles} />
            <SpecRow label="Номинальный ток" value={meta.ratedCurrent} mono />
            <SpecRow label="Откл. способность" value={meta.breakingCapacity} mono />
            <SpecRow label="Напряжение" value={meta.voltage} mono />
            <SpecRow label="Мощность" value={meta.powerW} mono />
            <SpecRow label="Степень защиты" value={meta.ipRating} mono />
            <SpecRow label="Сечение проводников" value={wireRange} mono />
            <SpecRow label="Момент затяжки" value={torqueDisplay} mono />
            <SpecRow label="Материал" value={meta.material} />
            <SpecRow label="Отделка / цвет" value={meta.finish} />
            {caps.supportsConnectors && (
              <div className="flex items-center justify-between gap-3 py-1.5 text-xs">
                <span className="text-slate-500">
                  {caps.domain === 'hydraulic' ? 'Трубных портов' : 'Точек подключения'}
                </span>
                {onOpenConnectors ? (
                  <button
                    type="button"
                    onClick={onOpenConnectors}
                    className="font-mono font-semibold text-blue-600 hover:text-blue-700 tabular-nums cursor-pointer"
                  >
                    {connectorsCount} (настроить →)
                  </button>
                ) : (
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {connectorsCount}
                  </span>
                )}
              </div>
            )}
            {!caps.supportsDinModules &&
              !meta.poles &&
              !meta.ratedCurrent &&
              !meta.voltage &&
              !meta.powerW &&
              !meta.ipRating &&
              !meta.material &&
              !meta.finish &&
              !caps.supportsConnectors && (
                <div className="py-2 text-xs text-slate-500">
                  Дополнительные доменные свойства не заданы в <span className="font-mono">meta.json</span>.
                </div>
              )}
          </div>
        </section>

        {/* Блок 3б: Спецификация рамки, механизмов, принадлежностей §2.6 и подрозетников */}
        {frameConfig &&
          (() => {
            const series = getFrameSeriesInfo(frameConfig.seriesId);
            const mfg = getFrameManufacturerInfo(series.manufacturerId);
            const posts = resolveFramePosts(frameConfig);
            const specBom = buildFrameSpecificationBom(frameConfig);
            return (
              <section>
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Серия ЭУИ и полная спецификация
                </h4>
                <div className="bg-amber-50/50 border border-amber-200/80 rounded-xl px-3 py-2 space-y-2 text-xs">
                  <div>
                    <div className="text-[11px] font-bold text-slate-900">
                      {series.manufacturerName} · {series.name}
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      Система <span className="font-mono font-semibold">{series.systemLabel}</span> ·{' '}
                      {series.mountingLabel} · {getFrameInstallationMeta(frameConfig.installationType).shortLabel}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-1 leading-snug">
                      {mfg.compatibilityNote}
                    </div>
                  </div>

                  <div className="space-y-1 border-t border-amber-200/60 pt-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-0.5">
                      Состав по постам
                    </div>
                    {posts.map((p) => (
                      <div
                        key={p.postIndex}
                        className="flex items-start justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <span className="text-slate-800">
                            <span className="font-mono font-bold">П{p.postIndex + 1}:</span>{' '}
                            {p.moduleMeta.shortLabel}
                          </span>
                          <div className="text-[10px] font-mono">
                            {p.availability === 'unavailable' ? (
                              <span className="text-red-700 font-semibold">нет в серии</span>
                            ) : (
                              <span className={p.article ? 'text-emerald-700 font-semibold' : 'text-slate-500'}>
                                арт. {p.articleDisplay}
                              </span>
                            )}
                            {!p.moduleMeta.hasSprite && (
                              <span className="ml-1 text-amber-700">(без спр.)</span>
                            )}
                          </div>
                        </div>
                        <span
                          className={`font-mono font-semibold shrink-0 tabular-nums ${
                            p.isDeep ? 'text-orange-700' : 'text-blue-700'
                          }`}
                        >
                          {p.code} ({p.depthMm} мм)
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="border-t border-amber-200/60 pt-1.5 space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-0.5">
                      Спецификация (рамка + механизмы + §2.6 + подрозетники)
                    </div>
                    {specBom.lines.map((line, idx) => (
                      <div
                        key={`${line.kind}-${line.code}-${idx}`}
                        className="flex items-start justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <div className="text-slate-800 truncate">{line.label}</div>
                          <div className="text-[10px] font-mono text-slate-500">
                            {line.code} ·{' '}
                            <span
                              className={
                                line.availability === 'unavailable'
                                  ? 'text-red-700 font-semibold'
                                  : line.article
                                  ? 'text-emerald-700 font-semibold'
                                  : 'text-slate-500'
                              }
                            >
                              {line.articleDisplay}
                            </span>
                          </div>
                        </div>
                        <span className="font-mono font-bold text-slate-900 shrink-0 tabular-nums">
                          {line.qty} шт.
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            );
          })()}

        {/* Блок 3в: Спецификация напольного лючка Keystone (для параметрического лючка) */}
        {floorBoxConfig && (
          <section>
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              Отсеки Keystone и напольный короб
            </h4>
            <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 space-y-2 text-xs">
              <div className="text-[11px] font-medium text-slate-700">
                {getFloorBoxFloorMeta(floorBoxConfig.floorType).label} ·{' '}
                {getFloorBoxFinishMeta(floorBoxConfig.finish).label}
              </div>
              <div className="space-y-1 border-t border-slate-200/80 pt-1.5">
                {resolveFloorBoxSlots(floorBoxConfig).map((s) => (
                  <div
                    key={s.globalIndex}
                    className="flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="text-slate-700 truncate">
                      <span className="font-mono font-bold">
                        {s.bayIndex + 1}.{s.slotInBay + 1}:
                      </span>{' '}
                      {s.meta.shortLabel}
                    </span>
                    <span
                      className="font-mono font-semibold shrink-0 tabular-nums"
                      style={{ color: s.meta.accentHex }}
                    >
                      {s.meta.ugoCode}
                    </span>
                  </div>
                ))}
              </div>
              {(() => {
                const box = resolveFloorBoxMountingBox(floorBoxConfig);
                return (
                  <div className="border-t border-slate-200/80 pt-1.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-600">Монтажный короб</span>
                      <span className="font-mono font-bold text-orange-800">{box.code}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-600">Вырез в полу</span>
                      <span className="font-mono text-slate-900 tabular-nums">
                        {box.cutoutWidthMm}×{box.cutoutHeightMm}×{box.wellDepthMm} мм
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-600">Итого модулей / постов</span>
                      <span className="font-mono text-slate-900 tabular-nums">
                        {box.modulesTotal}M ({box.keystonesCount} Keystone, {box.powerSocketsCount}×2P+PE)
                      </span>
                    </div>
                  </div>
                );
              })()}
            </div>
          </section>
        )}

        {/* Блок 4: Представления и быстрый экспорт */}
        <section className="space-y-2">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Представления и экспорт
          </h4>
          <div className="text-xs text-slate-600 flex flex-wrap gap-x-3 gap-y-1">
            <span>2D SVG: {component.has2d ? 'да' : 'нет'}</span>
            <span>·</span>
            <span>3D: {component.has3d ? (component.has3dJson ? 'JSON' : 'JS') : 'нет'}</span>
            {caps.supportsUgo && (
              <>
                <span>·</span>
                <span>УГО: {component.hasUgo ? 'да' : 'нет'}</span>
              </>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2 pt-1">
            {onOpenInStudio && (
              <button
                type="button"
                onClick={onOpenInStudio}
                className="flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Wrench className="w-3.5 h-3.5 shrink-0" />
                <span>Открыть в Студии BIM-мастера</span>
              </button>
            )}

            <a
              href={`/api/library/export?format=rubim&id=${encodeURIComponent(component.id)}${
                rubimExportQuery ? `&${rubimExportQuery}` : ''
              }`}
              download={`${component.code}.rubim`}
              className="flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-amber-950 bg-amber-50 border border-amber-300 hover:bg-amber-100 rounded-lg transition-colors whitespace-nowrap"
            >
              <Package className="w-3.5 h-3.5 text-amber-600" />
              <span>Скачать пакет .rubim (Revit + Archicad)</span>
            </a>

            <div className="grid grid-cols-3 gap-1.5">
              <a
                href={`/api/library/export?format=revit-cs&id=${encodeURIComponent(component.id)}${
                  rubimExportQuery ? `&${rubimExportQuery}` : ''
                }`}
                download={`${component.code}_FamilyBuilder.cs`}
                title="Скачать C# генератор семейства Autodesk Revit"
                className="flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-mono font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <Download className="w-3 h-3 text-blue-600 shrink-0" />
                <span>Revit .cs</span>
              </a>
              <a
                href={`/api/library/export?format=gdl&id=${encodeURIComponent(component.id)}${
                  rubimExportQuery ? `&${rubimExportQuery}` : ''
                }`}
                download={`${component.code}.gdl`}
                title="Скачать параметрический GDL-скрипт Graphisoft Archicad"
                className="flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-mono font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <Download className="w-3 h-3 text-emerald-600 shrink-0" />
                <span>.gdl</span>
              </a>
              <a
                href={`/api/library/export?format=gdl-xml&id=${encodeURIComponent(component.id)}${
                  rubimExportQuery ? `&${rubimExportQuery}` : ''
                }`}
                download={`${component.code}.xml`}
                title="Скачать XML для Archicad LP_XMLConverter (.gsm)"
                className="flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-mono font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <Download className="w-3 h-3 text-violet-600 shrink-0" />
                <span>LP_XML</span>
              </a>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {component.svgContent && (
                <button
                  type="button"
                  onClick={handleDownloadSvg2d}
                  className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-blue-600" />
                  <span>2D SVG</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleCopyPassport}
                className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                {copiedSpec ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Скопировано</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-slate-500" />
                    <span>Паспорт JSON</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onOpenCodeModal}
                className={`flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  component.svgContent ? 'col-span-2' : ''
                }`}
              >
                <Code className="w-3.5 h-3.5 text-slate-600" />
                <span>Инспектор исходного кода</span>
              </button>
            </div>
          </div>

          <div className="pt-1 flex items-center gap-1.5 text-[11px] font-mono text-slate-400 truncate">
            <FileCode2 className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{component.relativePath}</span>
          </div>
        </section>
      </div>
    </>
  );

  if (embedded) {
    return <div className="flex-1 min-h-0 flex flex-col overflow-hidden">{innerBody}</div>;
  }

  return (
    <aside className="w-full lg:w-[330px] xl:w-[350px] shrink-0 h-full bg-white border-t lg:border-t-0 lg:border-l border-slate-200 flex flex-col overflow-hidden">
      {innerBody}
    </aside>
  );
}
