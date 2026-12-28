'use client';

import React, { useMemo, useState } from 'react';
import {
  Box,
  Cable,
  Download,
  Eye,
  FileCode2,
  Filter,
  Scale,
  Search,
  Star,
  Workflow,
  X,
} from 'lucide-react';
import type { LibraryComponent } from '@/lib/library-types';
import { resolveComponentCapabilities } from '@/lib/category-profiles';

export interface CatalogGridViewProps {
  components: LibraryComponent[];
  selectedId: string | null;
  categoryLabel: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  favoriteIds: Set<string>;
  onToggleFavorite: (id: string) => void;
  compareIds: string[];
  onToggleCompare: (id: string) => void;
  onOpenCompare: () => void;
  onOpenComponent: (comp: LibraryComponent) => void;
  onResetCategory?: () => void;
  isFilteredCategory?: boolean;
}

function normalizeThumbSvg(svgContent: string): string {
  const vbMatch = svgContent.match(
    /viewBox=["']([\d.\-]+)\s+([\d.\-]+)\s+([\d.]+)\s+([\d.]+)["']/i
  );
  const wMatch = svgContent.match(/\bwidth=["']([\d.]+)\s*(mm)?["']/i);
  const hMatch = svgContent.match(/\bheight=["']([\d.]+)\s*(mm)?["']/i);
  const w = wMatch ? parseFloat(wMatch[1]) : vbMatch ? parseFloat(vbMatch[3]) : 80;
  const h = hMatch ? parseFloat(hMatch[1]) : vbMatch ? parseFloat(vbMatch[4]) : 80;

  let out = svgContent;
  if (!vbMatch) {
    out = out.replace(/<svg\b/i, `<svg viewBox="0 0 ${w} ${h}"`);
  }
  out = out
    .replace(/\bwidth=["'][^"']*["']/i, 'width="100%"')
    .replace(/\bheight=["'][^"']*["']/i, 'height="100%"');
  return out;
}

export default function CatalogGridView({
  components,
  selectedId,
  categoryLabel,
  searchQuery,
  onSearchChange,
  favoriteIds,
  onToggleFavorite,
  compareIds,
  onToggleCompare,
  onOpenCompare,
  onOpenComponent,
  onResetCategory,
  isFilteredCategory = false,
}: CatalogGridViewProps) {
  const [manufacturerFilter, setManufacturerFilter] = useState<string>('all');
  const [materialFilter, setMaterialFilter] = useState<string>('all');
  const [only3d, setOnly3d] = useState(false);
  const [only2d, setOnly2d] = useState(false);
  const [onlyUgo, setOnlyUgo] = useState(false);
  const [onlyConnectors, setOnlyConnectors] = useState(false);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [sortBy, setSortBy] = useState<'code' | 'widthAsc' | 'widthDesc' | 'connectors'>('code');

  const manufacturers = useMemo(() => {
    const set = new Set<string>();
    for (const c of components) {
      if (c.meta.manufacturer?.trim()) set.add(c.meta.manufacturer.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ru'));
  }, [components]);

  const materials = useMemo(() => {
    const set = new Set<string>();
    for (const c of components) {
      if (c.meta.material?.trim()) set.add(c.meta.material.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ru'));
  }, [components]);

  const filteredComponents = useMemo(() => {
    const list = components.filter((comp) => {
      if (manufacturerFilter !== 'all' && comp.meta.manufacturer?.trim() !== manufacturerFilter) {
        return false;
      }
      if (materialFilter !== 'all' && comp.meta.material?.trim() !== materialFilter) {
        return false;
      }
      if (only3d && !comp.has3d) return false;
      if (only2d && !comp.has2d) return false;
      if (onlyUgo && !comp.hasUgo) return false;
      if (onlyConnectors && !comp.hasConnectors) return false;
      if (onlyFavorites && !favoriteIds.has(comp.id)) return false;
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'code') {
      sorted.sort((a, b) => a.code.localeCompare(b.code, 'ru'));
    } else if (sortBy === 'widthAsc') {
      sorted.sort(
        (a, b) => (a.meta.dimensionsMm?.width ?? 0) - (b.meta.dimensionsMm?.width ?? 0)
      );
    } else if (sortBy === 'widthDesc') {
      sorted.sort(
        (a, b) => (b.meta.dimensionsMm?.width ?? 0) - (a.meta.dimensionsMm?.width ?? 0)
      );
    } else if (sortBy === 'connectors') {
      sorted.sort((a, b) => b.connectors.length - a.connectors.length);
    }
    return sorted;
  }, [
    components,
    manufacturerFilter,
    materialFilter,
    only3d,
    only2d,
    onlyUgo,
    onlyConnectors,
    onlyFavorites,
    favoriteIds,
    sortBy,
  ]);

  const hasFacetFilters =
    manufacturerFilter !== 'all' ||
    materialFilter !== 'all' ||
    only3d ||
    only2d ||
    onlyUgo ||
    onlyConnectors ||
    onlyFavorites;

  const resetFacets = () => {
    setManufacturerFilter('all');
    setMaterialFilter('all');
    setOnly3d(false);
    setOnly2d(false);
    setOnlyUgo(false);
    setOnlyConnectors(false);
    setOnlyFavorites(false);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-slate-50 overflow-hidden">
      {/* Панель фасетных фильтров и сортировки */}
      <div className="px-4 sm:px-6 py-3 bg-white border-b border-slate-200 space-y-2.5 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-sm font-bold text-slate-900 truncate">{categoryLabel}</h2>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {filteredComponents.length} из {components.length}
            </span>
            {isFilteredCategory && onResetCategory && (
              <button
                type="button"
                onClick={onResetCategory}
                className="text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer whitespace-nowrap"
              >
                Показать все категории
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {compareIds.length > 0 && (
              <button
                type="button"
                onClick={onOpenCompare}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap tabular-nums"
              >
                <Scale className="w-3.5 h-3.5" />
                <span>Сравнить ({compareIds.length})</span>
              </button>
            )}

            <div className="relative w-52 sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Поиск по коду, бренду, материалу..."
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-blue-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Строка фасетов */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1 text-slate-500 mr-1">
            <Filter className="w-3.5 h-3.5" />
            <span className="font-medium">Фильтры:</span>
          </div>

          {manufacturers.length > 0 && (
            <select
              value={manufacturerFilter}
              onChange={(e) => setManufacturerFilter(e.target.value)}
              className="px-2.5 py-1 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              <option value="all">Все производители</option>
              {manufacturers.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          )}

          {materials.length > 0 && (
            <select
              value={materialFilter}
              onChange={(e) => setMaterialFilter(e.target.value)}
              className="px-2.5 py-1 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              <option value="all">Любой материал</option>
              {materials.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => setOnly3d((v) => !v)}
            className={`px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
              only3d
                ? 'bg-blue-600 border-blue-600 text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            3D
          </button>
          <button
            type="button"
            onClick={() => setOnly2d((v) => !v)}
            className={`px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
              only2d
                ? 'bg-blue-600 border-blue-600 text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            2D
          </button>
          <button
            type="button"
            onClick={() => setOnlyUgo((v) => !v)}
            className={`px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
              onlyUgo
                ? 'bg-blue-600 border-blue-600 text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            УГО
          </button>
          <button
            type="button"
            onClick={() => setOnlyConnectors((v) => !v)}
            className={`px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
              onlyConnectors
                ? 'bg-blue-600 border-blue-600 text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            Коннекторы
          </button>
          <button
            type="button"
            onClick={() => setOnlyFavorites((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
              onlyFavorites
                ? 'bg-amber-500 border-amber-500 text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Star className="w-3 h-3" />
            <span>Избранное</span>
          </button>

          {hasFacetFilters && (
            <button
              type="button"
              onClick={resetFacets}
              className="px-2 py-1 text-xs font-medium text-red-600 hover:text-red-700 cursor-pointer whitespace-nowrap"
            >
              Сбросить
            </button>
          )}

          <div className="ml-auto flex items-center gap-1.5">
            <span className="text-slate-400 hidden sm:inline">Сортировка:</span>
            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'code' | 'widthAsc' | 'widthDesc' | 'connectors')
              }
              className="px-2.5 py-1 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              <option value="code">По коду (А–Я)</option>
              <option value="widthAsc">Ширина (по возр.)</option>
              <option value="widthDesc">Ширина (по убыв.)</option>
              <option value="connectors">По кол-ву коннекторов</option>
            </select>
          </div>
        </div>
      </div>

      {/* Сетка карточек BIM-компонентов */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        {filteredComponents.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-12">
            <p className="text-sm font-bold text-slate-800">Нет компонентов по заданным фильтрам</p>
            <p className="text-xs text-slate-500 mt-1 max-w-md">
              Попробуйте сбросить фильтры или выбрать другую категорию в дереве слева.
            </p>
            {hasFacetFilters && (
              <button
                type="button"
                onClick={resetFacets}
                className="mt-3 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
              >
                Сбросить фильтры
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredComponents.map((comp) => {
              const caps = resolveComponentCapabilities(comp);
              const dims = comp.meta.dimensionsMm;
              const isSelected = comp.id === selectedId;
              const isFav = favoriteIds.has(comp.id);
              const isCompared = compareIds.includes(comp.id);
              const thumbSvg = comp.svgContent
                ? normalizeThumbSvg(comp.svgContent)
                : caps.supportsUgo && comp.ugoSvgContent
                ? normalizeThumbSvg(comp.ugoSvgContent)
                : null;

              const specParts: string[] = [];
              if (comp.meta.manufacturer) specParts.push(comp.meta.manufacturer);
              if (dims) specParts.push(`${dims.width}×${dims.height}×${dims.depth} мм`);
              if (caps.supportsDinModules && comp.meta.modules) {
                specParts.push(`${comp.meta.modules} мод.`);
              }
              if (comp.meta.ipRating) specParts.push(comp.meta.ipRating);
              if (comp.meta.material && !caps.supportsDinModules) {
                specParts.push(comp.meta.material);
              }

              return (
                <article
                  key={comp.id}
                  className={`group flex flex-col bg-white rounded-xl border transition-all overflow-hidden ${
                    isSelected
                      ? 'border-blue-500 ring-2 ring-blue-500/15 shadow-sm'
                      : 'border-slate-200 hover:border-slate-300 hover:shadow-sm'
                  }`}
                >
                  {/* Превью 2D / 3D */}
                  <div
                    onClick={() => onOpenComponent(comp)}
                    className="relative h-40 bg-slate-50/80 border-b border-slate-100 flex items-center justify-center p-4 cursor-pointer overflow-hidden"
                  >
                    {thumbSvg ? (
                      <div
                        className="w-full h-full flex items-center justify-center [&_svg]:max-w-full [&_svg]:max-h-full [&_svg]:w-auto [&_svg]:h-auto transition-transform duration-200 group-hover:scale-105"
                        dangerouslySetInnerHTML={{ __html: thumbSvg }}
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-1.5 text-slate-400">
                        <Box className="w-10 h-10 stroke-[1.5]" />
                        <span className="text-[11px] font-medium">3D модель</span>
                      </div>
                    )}

                    {/* Профиль в левом верхнем углу */}
                    <span className="absolute top-2.5 left-2.5 text-[11px] font-medium text-slate-500 pointer-events-none">
                      {caps.profile.shortLabel}
                    </span>

                    {/* Избранное и Сравнение в правом верхнем углу */}
                    <div
                      className="absolute top-2 right-2 flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => onToggleCompare(comp.id)}
                        title={isCompared ? 'Убрать из сравнения' : 'Добавить к сравнению (до 3)'}
                        className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                          isCompared
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'bg-white/90 border-slate-200 text-slate-500 hover:text-indigo-600 hover:border-indigo-300'
                        }`}
                      >
                        <Scale className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(comp.id)}
                        title={isFav ? 'Убрать из избранного' : 'В избранное'}
                        className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                          isFav
                            ? 'bg-amber-500 border-amber-500 text-white'
                            : 'bg-white/90 border-slate-200 text-slate-500 hover:text-amber-500 hover:border-amber-300'
                        }`}
                      >
                        <Star className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Информация */}
                  <div
                    onClick={() => onOpenComponent(comp)}
                    className="flex-1 p-3.5 flex flex-col gap-1 cursor-pointer"
                  >
                    <div className="text-[11px] text-slate-400 truncate">
                      {comp.categoryPath.join(' / ')}
                    </div>
                    <h3 className="text-xs font-mono font-bold text-slate-900 truncate group-hover:text-blue-700">
                      {comp.code}
                    </h3>
                    {comp.meta.title && comp.meta.title !== comp.code && (
                      <p className="text-xs text-slate-600 line-clamp-2 leading-snug">
                        {comp.meta.title}
                      </p>
                    )}
                    {specParts.length > 0 && (
                      <p className="text-[11px] text-slate-500 tabular-nums mt-auto pt-1.5 truncate">
                        {specParts.join(' · ')}
                      </p>
                    )}
                  </div>

                  {/* Нижняя панель действий */}
                  <div className="px-3.5 py-2.5 bg-slate-50/60 border-t border-slate-100 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-slate-400">
                      {comp.has3d && (
                        <span title="Есть 3D модель" className="inline-flex">
                          <Box className="w-3.5 h-3.5 text-slate-600" />
                        </span>
                      )}
                      {comp.has2d && (
                        <span title="Есть 2D SVG" className="inline-flex">
                          <FileCode2 className="w-3.5 h-3.5 text-slate-600" />
                        </span>
                      )}
                      {caps.supportsUgo && comp.hasUgo && (
                        <span title="Есть УГО ГОСТ" className="inline-flex">
                          <Workflow className="w-3.5 h-3.5 text-slate-600" />
                        </span>
                      )}
                      {caps.supportsConnectors && comp.hasConnectors && (
                        <span
                          title={`Точек подключения: ${comp.connectors.length}`}
                          className="inline-flex items-center gap-0.5 text-[11px] font-mono text-emerald-700 tabular-nums"
                        >
                          <Cable className="w-3.5 h-3.5" />
                          <span>{comp.connectors.length}</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <a
                        href={`/api/library/export?format=rubim&id=${encodeURIComponent(comp.id)}`}
                        download={`${comp.code}.rubim`}
                        title="Скачать пакет .rubim"
                        className="p-1.5 text-slate-500 hover:text-amber-700 hover:bg-amber-50 rounded-md transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => onOpenComponent(comp)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Открыть</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
