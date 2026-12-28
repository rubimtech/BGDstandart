'use client';

import React, { useCallback, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Box,
  ChevronDown,
  ChevronRight,
  DraftingCompass,
  Folder,
  FolderOpen,
  PanelLeftClose,
  PanelLeftOpen,
  PencilRuler,
  Play,
  Search,
  Spline,
} from 'lucide-react';
import { BgdViewer } from '@bgd/viewer-sdk';
import type { CatalogManifest, LoadedCatalogItem } from '@/lib/catalog-data';
import type { LibraryComponent } from '@/lib/library-types';
import { getDefaultSlotDiffuserState } from '@/lib/parametric-ventilation';
import { getDefaultFloorBoxState } from '@/lib/parametric-floor-box';
import { BgdTopBar } from './BgdTopBar';

type CatalogViewMode = 'bgd-3d' | 'legacy-3d' | 'legacy-2d' | 'legacy-ugo';
type SourceFilter = 'all' | 'synthetic' | 'rubim-legacy';

interface LegacyCacheEntry {
  status: 'loading' | 'loaded' | 'error';
  component?: LibraryComponent;
  error?: string;
}

const LazyComponent3DViewer = dynamic(() => import('@/components/Component3DViewer'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center bg-slate-50 text-xs text-slate-500">
      Загрузка 3D-рендерера с анимацией…
    </div>
  ),
});

const LazyComponent2DViewer = dynamic(() => import('@/components/Component2DViewer'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center bg-slate-50 text-xs text-slate-500">
      Загрузка 2D-чертежа…
    </div>
  ),
});

const LazyComponentUgoViewer = dynamic(() => import('@/components/ComponentUgoViewer'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center bg-slate-50 text-xs text-slate-500">
      Загрузка схемы УГО ГОСТ…
    </div>
  ),
});

const ANIMATION_KIND_LABELS: Record<string, string> = {
  vent_cfd: 'CFD',
  popup_lid: 'lid',
  valve_handle: 'valve',
  switch_toggle: 'toggle',
  interactive_3djs: '3d.js',
};

function getAvailableModes(item: LoadedCatalogItem | null): CatalogViewMode[] {
  const modes: CatalogViewMode[] = ['bgd-3d'];
  const meta = item?.legacyMeta;
  if (!meta) return modes;
  if (meta.hasLegacyJs || meta.animationKind === 'vent_cfd') {
    modes.push('legacy-3d');
  }
  if (meta.has2dSvg) {
    modes.push('legacy-2d');
  }
  if (meta.hasUgoSvg) {
    modes.push('legacy-ugo');
  }
  return modes;
}

export interface BgdCatalogViewerProps {
  manifest: CatalogManifest;
  items: LoadedCatalogItem[];
}

export function BgdCatalogViewer({ manifest, items }: BgdCatalogViewerProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryId = searchParams.get('id');

  const fallbackItem = items[0] ?? null;
  const activeItem = useMemo(() => {
    if (!queryId) return fallbackItem;
    return items.find((i) => i.id === queryId) ?? fallbackItem;
  }, [queryId, items, fallbackItem]);

  const missingRequestedId = Boolean(queryId && !items.some((i) => i.id === queryId));

  const [search, setSearch] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [stageFilter, setStageFilter] = useState<'all' | '01' | '02' | '03'>('all');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [viewMode, setViewMode] = useState<CatalogViewMode>('bgd-3d');
  const [legacyCache, setLegacyCache] = useState<Record<string, LegacyCacheEntry>>({});
  const inFlightRef = useRef<Set<string>>(new Set());

  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    for (const cat of manifest.categories) map[cat.id] = true;
    return map;
  });

  const syntheticCount = useMemo(
    () => items.filter((item) => item.source === 'synthetic').length,
    [items]
  );
  const legacyCount = useMemo(
    () => items.filter((item) => item.source === 'rubim-legacy').length,
    [items]
  );

  const availableModes = useMemo(() => getAvailableModes(activeItem), [activeItem]);
  const effectiveViewMode: CatalogViewMode = availableModes.includes(viewMode)
    ? viewMode
    : 'bgd-3d';

  const ensureLegacyLoaded = useCallback(async (sourceCode: string) => {
    if (inFlightRef.current.has(sourceCode)) return;
    inFlightRef.current.add(sourceCode);

    setLegacyCache((prev) => {
      if (prev[sourceCode]?.status === 'loaded') return prev;
      return { ...prev, [sourceCode]: { status: 'loading' } };
    });

    try {
      const response = await fetch(
        `/api/bgd/legacy-asset?code=${encodeURIComponent(sourceCode)}`,
        { cache: 'no-store' }
      );
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? `HTTP ${response.status}`);
      }
      const data = (await response.json()) as { component?: LibraryComponent };
      if (!data.component) {
        throw new Error('Компонент не вернул данные.');
      }
      setLegacyCache((prev) => ({
        ...prev,
        [sourceCode]: { status: 'loaded', component: data.component },
      }));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Ошибка загрузки ресурса';
      setLegacyCache((prev) => ({
        ...prev,
        [sourceCode]: { status: 'error', error: message },
      }));
    } finally {
      inFlightRef.current.delete(sourceCode);
    }
  }, []);

  const filteredTree = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sortedCats = [...manifest.categories].sort((a, b) => a.order - b.order);

    return sortedCats
      .map((cat) => {
        const catItems = items.filter((item) => {
          if (item.categoryId !== cat.id) return false;
          if (sourceFilter !== 'all' && item.source !== sourceFilter) return false;
          if (stageFilter !== 'all' && item.stage !== stageFilter) return false;
          if (!q) return true;
          return (
            item.name.toLowerCase().includes(q) ||
            item.id.toLowerCase().includes(q) ||
            item.subcategory.toLowerCase().includes(q) ||
            (item.legacyMeta?.sourceCode.toLowerCase().includes(q) ?? false) ||
            item.operations.some((op) => op.toLowerCase().includes(q))
          );
        });

        const bySub = new Map<string, LoadedCatalogItem[]>();
        for (const it of catItems) {
          const list = bySub.get(it.subcategory) ?? [];
          list.push(it);
          bySub.set(it.subcategory, list);
        }

        return {
          category: cat,
          totalCount: catItems.length,
          subgroups: Array.from(bySub.entries()).sort((a, b) => a[0].localeCompare(b[0], 'ru')),
        };
      })
      .filter((group) => group.totalCount > 0);
  }, [manifest.categories, items, search, stageFilter, sourceFilter]);

  const handleSelectItem = (item: LoadedCatalogItem): void => {
    const nextModes = getAvailableModes(item);
    const nextMode = nextModes.includes(viewMode) ? viewMode : 'bgd-3d';
    if (nextMode !== viewMode) {
      setViewMode(nextMode);
    }
    if (nextMode !== 'bgd-3d' && item.legacyMeta) {
      const cached = legacyCache[item.legacyMeta.sourceCode];
      if (!cached || cached.status === 'error') {
        void ensureLegacyLoaded(item.legacyMeta.sourceCode);
      }
    }
    router.replace(`/?id=${encodeURIComponent(item.id)}`, { scroll: false });
  };

  const handleSelectViewMode = (mode: CatalogViewMode): void => {
    setViewMode(mode);
    if (mode !== 'bgd-3d' && activeItem?.legacyMeta) {
      const cached = legacyCache[activeItem.legacyMeta.sourceCode];
      if (!cached || cached.status === 'error') {
        void ensureLegacyLoaded(activeItem.legacyMeta.sourceCode);
      }
    }
  };

  const toggleCategory = (catId: string): void => {
    setExpandedCategories((prev) => ({ ...prev, [catId]: !prev[catId] }));
  };

  const totalFiltered = filteredTree.reduce((acc, g) => acc + g.totalCount, 0);

  const activeSourceCode = activeItem?.legacyMeta?.sourceCode ?? null;
  const activeLegacyEntry = activeSourceCode ? legacyCache[activeSourceCode] : undefined;
  const activeLegacyComponent = activeLegacyEntry?.component ?? null;

  const activeParametricState = useMemo(() => {
    if (!activeLegacyComponent) return undefined;
    const meta = activeLegacyComponent.meta;
    if (meta.parametricSlotDiffuserSpec) {
      return {
        ventConfig: getDefaultSlotDiffuserState(meta.parametricSlotDiffuserSpec),
      };
    }
    if (meta.parametricFloorBoxSpec) {
      return {
        floorBoxConfig: getDefaultFloorBoxState(meta.parametricFloorBoxSpec),
      };
    }
    return undefined;
  }, [activeLegacyComponent]);

  const tabDefinitions: Array<{
    mode: CatalogViewMode;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { mode: 'bgd-3d', label: 'BGD 0.3 (единый)', icon: Box },
    { mode: 'legacy-3d', label: 'Исходный 3d.js', icon: Play },
    { mode: 'legacy-2d', label: 'Исходный SVG 2D', icon: DraftingCompass },
    { mode: 'legacy-ugo', label: 'Исходный УГО', icon: Spline },
  ];

  const visibleTabs = tabDefinitions.filter((t) => availableModes.includes(t.mode));

  return (
    <div className="flex h-screen min-h-0 flex-col bg-slate-50">
      <BgdTopBar
        rightSlot={
          activeItem ? (
            <Link
              href={`/playground?id=${encodeURIComponent(activeItem.id)}`}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
            >
              <PencilRuler className="h-3.5 w-3.5" />
              <span>В Playground</span>
            </Link>
          ) : null
        }
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left data-driven catalog sidebar */}
        {sidebarOpen ? (
          <aside className="flex w-[290px] shrink-0 flex-col border-r border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2">
              <div className="min-w-0">
                <h1 className="truncate text-xs font-semibold text-slate-900">Каталог BGD</h1>
                <p className="font-mono text-[10px] tabular-nums text-slate-500">
                  {totalFiltered} / {items.length} · {syntheticCount} синт. + {legacyCount} RuBIM
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                title="Свернуть каталог"
                className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            </div>

            {/* Search & filters */}
            <div className="space-y-2 border-b border-slate-200 p-2.5">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Поиск по имени, ID, операции..."
                  aria-label="Поиск в каталоге BGD"
                  className="w-full rounded-md border border-slate-200 bg-slate-50 py-1.5 pr-2.5 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
              </div>

              <div className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5 text-[11px]">
                {(
                  [
                    ['all', 'Все'],
                    ['synthetic', 'Синт.'],
                    ['rubim-legacy', 'RuBIM'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setSourceFilter(val)}
                    className={`flex-1 whitespace-nowrap rounded px-2 py-1 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      sourceFilter === val
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5 text-[11px]">
                {(
                  [
                    ['all', 'Все'],
                    ['01', 'v0.1'],
                    ['02', 'v0.2'],
                    ['03', 'v0.3'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setStageFilter(val)}
                    className={`flex-1 whitespace-nowrap rounded px-2 py-1 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      stageFilter === val
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Tree list */}
            <div className="flex-1 overflow-y-auto p-2">
              {filteredTree.length === 0 ? (
                <p className="p-3 text-xs text-slate-500">Объекты не найдены по текущему фильтру.</p>
              ) : (
                <div className="space-y-1">
                  {filteredTree.map(({ category, totalCount, subgroups }) => {
                    const isOpen = expandedCategories[category.id] ?? true;
                    return (
                      <div key={category.id}>
                        <button
                          type="button"
                          onClick={() => toggleCategory(category.id)}
                          className="flex w-full items-center justify-between gap-1.5 rounded px-1.5 py-1 text-left text-xs font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                        >
                          <span className="flex min-w-0 items-center gap-1.5">
                            {isOpen ? (
                              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            )}
                            {isOpen ? (
                              <FolderOpen className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                            ) : (
                              <Folder className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            )}
                            <span className="truncate">{category.name}</span>
                          </span>
                          <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-400">
                            {totalCount}
                          </span>
                        </button>

                        {isOpen && (
                          <div className="mt-0.5 ml-4 space-y-1 border-l border-slate-100 pl-2">
                            {subgroups.map(([subName, subItems]) => (
                              <div key={subName} className="space-y-0.5">
                                <div className="px-1.5 pt-1 text-[10px] font-medium text-slate-400">
                                  {subName}
                                </div>
                                {subItems.map((item) => {
                                  const isSelected = activeItem?.id === item.id;
                                  const animKind = item.legacyMeta?.animationKind;
                                  const animLabel = animKind
                                    ? ANIMATION_KIND_LABELS[animKind] ?? 'anim'
                                    : null;
                                  const viewHintParts: string[] = [];
                                  if (animLabel) viewHintParts.push(animLabel);
                                  if (item.legacyMeta?.has2dSvg) viewHintParts.push('2D');
                                  if (item.legacyMeta?.hasUgoSvg) viewHintParts.push('УГО');

                                  return (
                                    <button
                                      key={item.id}
                                      type="button"
                                      onClick={() => handleSelectItem(item)}
                                      className={`flex w-full flex-col rounded-md px-2 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                                        isSelected
                                          ? 'bg-blue-50 text-blue-900'
                                          : 'text-slate-700 hover:bg-slate-50'
                                      }`}
                                    >
                                      <span className="truncate text-xs font-medium">{item.name}</span>
                                      <span className="flex items-center justify-between gap-2 font-mono text-[10px] text-slate-400">
                                        <span className="truncate">
                                          {item.legacyMeta?.sourceCode ?? item.id}
                                        </span>
                                        <span className="shrink-0 whitespace-nowrap">
                                          {viewHintParts.length > 0
                                            ? viewHintParts.join('·')
                                            : `v${item.schemaVersion.slice(0, 3)}`}
                                        </span>
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
        ) : (
          <div className="flex shrink-0 flex-col items-center border-r border-slate-200 bg-white px-1 py-2">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              title="Открыть каталог"
              className="rounded p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Main Viewer Area */}
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          {missingRequestedId && (
            <div className="flex items-center justify-between border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-xs text-amber-900">
              <span>
                Объект <code className="font-mono font-semibold">{queryId}</code> не найден в каталоге — показан{' '}
                <code className="font-mono">{activeItem?.id}</code>.
              </span>
            </div>
          )}

          {activeItem?.legacyMeta && visibleTabs.length > 1 && (
            <div className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-1.5">
              <div className="flex min-w-0 items-center gap-1" role="tablist" aria-label="Режим отображения">
                {visibleTabs.map(({ mode, label, icon: Icon }) => {
                  const isActive = effectiveViewMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => handleSelectViewMode(mode)}
                      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                        isActive
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="hidden min-w-0 items-center gap-3 font-mono text-[10px] text-slate-500 sm:flex">
                <span className="truncate">Источник: RuBIM/{activeItem.legacyMeta.sourceCode}</span>
                {activeItem.legacyMeta.animationKind && (
                  <span className="shrink-0 whitespace-nowrap text-blue-700">
                    Анимация: {ANIMATION_KIND_LABELS[activeItem.legacyMeta.animationKind] ?? activeItem.legacyMeta.animationKind}
                  </span>
                )}
              </div>
            </div>
          )}

          {activeItem ? (
            <div className="min-h-0 flex-1">
              {effectiveViewMode === 'bgd-3d' ? (
                <BgdViewer document={activeItem.document} mode="full" showInspector />
              ) : !activeLegacyEntry || activeLegacyEntry.status === 'loading' ? (
                <div className="flex h-full items-center justify-center bg-slate-50 text-xs text-slate-500">
                  Загрузка исходных ресурсов RuBIM ({activeSourceCode})…
                </div>
              ) : activeLegacyEntry.status === 'error' || !activeLegacyComponent ? (
                <div className="flex h-full flex-col items-center justify-center gap-3 bg-slate-50 p-6 text-center">
                  <p className="text-sm font-medium text-slate-800">
                    Не удалось загрузить данные RuBIM для {activeSourceCode}
                  </p>
                  <p className="max-w-md text-xs text-slate-500">
                    {activeLegacyEntry.error ?? 'Неизвестная ошибка'}
                  </p>
                  <button
                    type="button"
                    onClick={() => activeSourceCode && void ensureLegacyLoaded(activeSourceCode)}
                    className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    Повторить загрузку
                  </button>
                </div>
              ) : effectiveViewMode === 'legacy-3d' ? (
                <div className="h-full w-full">
                  <LazyComponent3DViewer
                    key={activeLegacyComponent.code}
                    component={activeLegacyComponent}
                    showConnectors
                    connectors={activeLegacyComponent.connectors ?? []}
                    parametricState={activeParametricState}
                  />
                </div>
              ) : effectiveViewMode === 'legacy-2d' ? (
                <div className="h-full w-full bg-white">
                  <LazyComponent2DViewer
                    key={activeLegacyComponent.code}
                    component={activeLegacyComponent}
                    showConnectors
                    connectors={activeLegacyComponent.connectors ?? []}
                  />
                </div>
              ) : (
                <div className="h-full w-full bg-white">
                  <LazyComponentUgoViewer
                    key={activeLegacyComponent.code}
                    component={activeLegacyComponent}
                    showConnectors
                    connectors={activeLegacyComponent.connectors ?? []}
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center p-6 text-sm text-slate-500">
              Каталог BGD пуст.
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
