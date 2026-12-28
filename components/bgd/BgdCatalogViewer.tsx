'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Box,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  GitCompareArrows,
  Layers,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  PencilRuler,
  Search,
} from 'lucide-react';
import {
  resolveAssemblyGraph,
  type BgdDocument,
  type CatalogObjectSummary,
  type CatalogRootIndex,
  type ResolvedAssemblyEntry,
} from '@bgd/core';
import { BgdViewer } from '@bgd/viewer-sdk';
import { HttpCatalogRepository } from '@/lib/catalog-repo/http-catalog-repository';
import { BgdTopBar } from './BgdTopBar';

export interface BgdCatalogViewerProps {
  rootIndex: CatalogRootIndex;
}

interface BranchState {
  status: 'loading' | 'loaded' | 'error';
  items: CatalogObjectSummary[];
  error?: string;
}

/**
 * True lazy-loading JSON-first BGD Catalog Viewer (Stage 02.5):
 * - Cold start: receives ONLY lightweight `rootIndex` (~3 KB); ZERO full models fetched.
 * - Category expand: fetches ONLY `/api/catalog/categories/<id>`.
 * - Search: queries compact `/api/catalog/search?q=...` metadata index.
 * - Object select: fetches ONLY `/api/catalog/objects/<id>` with AbortController & race guard.
 * - Assembly select: resolves ONLY reachable dependencies via `resolveAssemblyGraph` with deduplication.
 * - BGD 0.4.0 is the sole runtime; legacy side-by-side comparison lives at `/compare`.
 */
export function BgdCatalogViewer({ rootIndex }: BgdCatalogViewerProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlId = searchParams.get('id');

  const repoRef = useRef<HttpCatalogRepository | null>(null);
  if (!repoRef.current) {
    const r = new HttpCatalogRepository({ maxDocCacheEntries: 24 });
    r.seedRoot(rootIndex);
    repoRef.current = r;
  }

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [branches, setBranches] = useState<Record<string, BranchState>>({});
  const [search, setSearch] = useState('');
  const [searchResults, setSearchResults] = useState<CatalogObjectSummary[] | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);

  const [selectedSummary, setSelectedSummary] = useState<CatalogObjectSummary | null>(null);
  const [activeDoc, setActiveDoc] = useState<BgdDocument | null>(null);
  const [activeAssemblyDefs, setActiveAssemblyDefs] = useState<
    Record<string, ResolvedAssemblyEntry> | undefined
  >(undefined);
  const [activeAssemblyStatus, setActiveAssemblyStatus] = useState<'complete' | 'incomplete' | undefined>(
    undefined
  );
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const activeRequestIdRef = useRef(0);
  const activeAbortRef = useRef<AbortController | null>(null);

  const loadCategoryBranch = useCallback(async (catId: string) => {
    setBranches((prev) => {
      if (prev[catId]?.status === 'loaded' || prev[catId]?.status === 'loading') return prev;
      return { ...prev, [catId]: { status: 'loading', items: [] } };
    });
    try {
      const repo = repoRef.current!;
      const branch = await repo.listChildren(catId);
      setBranches((prev) => ({
        ...prev,
        [catId]: { status: 'loaded', items: branch.items },
      }));
    } catch (err) {
      setBranches((prev) => ({
        ...prev,
        [catId]: {
          status: 'error',
          items: [],
          error: err instanceof Error ? err.message : 'Ошибка загрузки ветви',
        },
      }));
    }
  }, []);

  const toggleCategory = useCallback(
    (catId: string) => {
      setExpanded((prev) => {
        const nextOpen = !prev[catId];
        if (nextOpen) {
          void loadCategoryBranch(catId);
        }
        return { ...prev, [catId]: nextOpen };
      });
    },
    [loadCategoryBranch]
  );

  const loadObjectById = useCallback(async (id: string, summaryHint?: CatalogObjectSummary) => {
    activeAbortRef.current?.abort();
    const controller = new AbortController();
    activeAbortRef.current = controller;
    const reqId = activeRequestIdRef.current + 1;
    activeRequestIdRef.current = reqId;

    setLoadingDoc(true);
    setLoadError(null);
    if (summaryHint) {
      setSelectedSummary(summaryHint);
    }

    try {
      const repo = repoRef.current!;
      const res = await repo.getDocument(id, undefined, controller.signal);
      if (reqId !== activeRequestIdRef.current) return;
      if (!res) {
        setLoadError(`Объект '${id}' не найден в каталоге.`);
        setActiveDoc(null);
        setActiveAssemblyDefs(undefined);
        setActiveAssemblyStatus(undefined);
        return;
      }

      let asmDefs: Record<string, ResolvedAssemblyEntry> | undefined;
      let asmStatus: 'complete' | 'incomplete' | undefined;
      if (res.document.assembly?.instances?.length) {
        const graph = await resolveAssemblyGraph(res.document, {
          getDocument: (depId, depRev) => repo.getDocument(depId, depRev, controller.signal),
        });
        if (reqId !== activeRequestIdRef.current) return;
        asmDefs = graph.definitions;
        asmStatus = graph.status;
      }

      setActiveDoc(res.document);
      setActiveAssemblyDefs(asmDefs);
      setActiveAssemblyStatus(asmStatus);
      setSelectedSummary((prev) =>
        prev?.id === id
          ? prev
          : {
              id: res.document.object.id,
              name: res.document.object.name,
              categoryId: res.document.object.category,
              subcategory: '',
              path: '',
              schemaVersion: res.document.schemaVersion,
              kind: res.document.object.kind ?? (res.document.assembly?.instances?.length ? 'assembly' : 'part'),
              parametricMode: res.document.object.parametricMode ?? 'static',
              stage: '02.5',
              source: res.document.provenance?.sourceKind === 'rubim-legacy' ? 'rubim-legacy' : 'synthetic',
              status: 'supported',
              revision: res.revision,
              contentHash: res.contentHash,
              hasTypes: (res.document.types?.length ?? 0) > 0,
              hasAnimation: false,
              hasBehavior: Boolean(res.document.behavior),
              hasDisplays: (res.document.displays?.length ?? 0) > 0,
              hasFlows: (res.document.flows?.length ?? 0) > 0,
              hasConfigurationUI: Boolean(res.document.configurationUI),
              hasAssembly: Boolean(res.document.assembly?.instances?.length),
              operations: [],
              legacySourceCode: res.document.provenance?.sourceCode,
              parityStatus: res.document.provenance?.parityStatus,
            }
      );
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      if (reqId !== activeRequestIdRef.current) return;
      setLoadError(err instanceof Error ? err.message : 'Ошибка загрузки объекта');
    } finally {
      if (reqId === activeRequestIdRef.current) {
        setLoadingDoc(false);
      }
    }
  }, []);

  // Only fetch object on mount if deep-link `?id=` is explicitly provided (cold start fetches ZERO full docs!)
  useEffect(() => {
    if (!urlId) return;
    if (selectedSummary?.id === urlId && activeDoc) return;
    void loadObjectById(urlId);
  }, [urlId, loadObjectById, selectedSummary?.id, activeDoc]);

  // Debounced metadata search (never loads full JSON models)
  useEffect(() => {
    const q = search.trim();
    if (!q) {
      setSearchResults(null);
      setSearchLoading(false);
      return;
    }
    const controller = new AbortController();
    setSearchLoading(true);
    const timer = window.setTimeout(() => {
      repoRef.current!
        .searchMetadata(q, { limit: 40, signal: controller.signal })
        .then((items) => setSearchResults(items))
        .catch(() => {})
        .finally(() => setSearchLoading(false));
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [search]);

  const handleSelectItem = useCallback(
    (item: CatalogObjectSummary) => {
      void loadObjectById(item.id, item);
      router.replace(`/?id=${encodeURIComponent(item.id)}`, { scroll: false });
    },
    [loadObjectById, router]
  );

  const sortedCategories = useMemo(
    () => [...rootIndex.categories].sort((a, b) => a.order - b.order),
    [rootIndex.categories]
  );

  const activeId = selectedSummary?.id ?? activeDoc?.object.id ?? null;

  return (
    <div className="flex h-screen min-h-0 flex-col bg-slate-50">
      <BgdTopBar
        rightSlot={
          activeId ? (
            <div className="flex items-center gap-2">
              {selectedSummary?.legacySourceCode && (
                <Link
                  href={`/compare?id=${encodeURIComponent(activeId)}`}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                >
                  <GitCompareArrows className="h-3.5 w-3.5" />
                  <span>Сравнить</span>
                </Link>
              )}
              <Link
                href={`/playground?id=${encodeURIComponent(activeId)}`}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-800"
              >
                <PencilRuler className="h-3.5 w-3.5" />
                <span>В Playground</span>
              </Link>
            </div>
          ) : null
        }
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {sidebarOpen ? (
          <aside className="flex w-[300px] shrink-0 flex-col border-r border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2">
              <div className="min-w-0">
                <h1 className="truncate text-xs font-semibold text-slate-900">Каталог BGD (Lazy JSON)</h1>
                <p className="font-mono text-[10px] tabular-nums text-slate-500">
                  {rootIndex.totalObjects} объектов · {rootIndex.categories.length} категорий
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Скрыть каталог"
                className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            </div>

            {/* Metadata search input */}
            <div className="border-b border-slate-100 p-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Поиск по метаданным…"
                  aria-label="Поиск по каталогу"
                  className="w-full rounded-md border border-slate-200 bg-slate-50 py-1.5 pl-7 pr-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {/* Tree / search results */}
            <nav className="min-h-0 flex-1 overflow-y-auto p-2" aria-label="Дерево каталога BGD">
              {searchResults !== null ? (
                <div className="space-y-1">
                  <div className="px-1.5 pb-1 text-[10px] font-medium uppercase tracking-wide text-slate-400">
                    {searchLoading ? 'Поиск…' : `Найдено: ${searchResults.length}`}
                  </div>
                  {searchResults.map((item) => {
                    const selected = activeId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-catalog-item={item.id}
                        onClick={() => handleSelectItem(item)}
                        className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors ${
                          selected
                            ? 'bg-blue-50 font-medium text-blue-900'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          {item.kind === 'assembly' ? (
                            <Layers className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                          ) : (
                            <Box className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          )}
                          <span className="truncate">{item.name}</span>
                        </span>
                        <span className="shrink-0 font-mono text-[9px] text-slate-400">
                          v{item.schemaVersion}
                        </span>
                      </button>
                    );
                  })}
                  {searchResults.length === 0 && !searchLoading && (
                    <p className="px-2 py-4 text-center text-xs text-slate-400">Ничего не найдено</p>
                  )}
                </div>
              ) : (
                <div className="space-y-0.5">
                  {sortedCategories.map((cat) => {
                    const isOpen = Boolean(expanded[cat.id]);
                    const branch = branches[cat.id];
                    return (
                      <div key={cat.id}>
                        <button
                          type="button"
                          data-catalog-category={cat.id}
                          onClick={() => toggleCategory(cat.id)}
                          className="flex w-full items-center justify-between gap-1.5 rounded-md px-1.5 py-1.5 text-left text-xs font-medium text-slate-800 hover:bg-slate-100"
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
                            <span className="truncate">{cat.name}</span>
                          </span>
                          <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-slate-500">
                            {cat.objectCount}
                          </span>
                        </button>

                        {isOpen && (
                          <div className="ml-4 mt-0.5 space-y-0.5 border-l border-slate-100 pl-2">
                            {branch?.status === 'loading' && (
                              <div className="flex items-center gap-1.5 px-2 py-1.5 text-[11px] text-slate-400">
                                <Loader2 className="h-3 w-3 animate-spin" />
                                Загрузка ветви…
                              </div>
                            )}
                            {branch?.status === 'error' && (
                              <p className="px-2 py-1 text-[11px] text-red-600">{branch.error}</p>
                            )}
                            {branch?.status === 'loaded' &&
                              branch.items.map((item) => {
                                const selected = activeId === item.id;
                                return (
                                  <button
                                    key={item.id}
                                    type="button"
                                    data-catalog-item={item.id}
                                    onClick={() => handleSelectItem(item)}
                                    className={`flex w-full items-center justify-between gap-1.5 rounded px-2 py-1 text-left text-[11px] transition-colors ${
                                      selected
                                        ? 'bg-blue-50 font-medium text-blue-900'
                                        : 'text-slate-700 hover:bg-slate-100'
                                    }`}
                                  >
                                    <span className="flex min-w-0 items-center gap-1.5">
                                      {item.kind === 'assembly' ? (
                                        <Layers className="h-3 w-3 shrink-0 text-indigo-600" />
                                      ) : (
                                        <Box className="h-3 w-3 shrink-0 text-slate-400" />
                                      )}
                                      <span className="truncate">{item.name}</span>
                                    </span>
                                    <span className="flex shrink-0 items-center gap-1">
                                      {item.hasBehavior && (
                                        <span className="rounded bg-amber-50 px-1 font-mono text-[8px] text-amber-700">
                                          FSM
                                        </span>
                                      )}
                                      {item.hasFlows && (
                                        <span className="rounded bg-sky-50 px-1 font-mono text-[8px] text-sky-700">
                                          CFD
                                        </span>
                                      )}
                                      {item.hasDisplays && (
                                        <span className="rounded bg-emerald-50 px-1 font-mono text-[8px] text-emerald-700">
                                          LCD
                                        </span>
                                      )}
                                    </span>
                                  </button>
                                );
                              })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </nav>
          </aside>
        ) : (
          <div className="flex shrink-0 flex-col border-r border-slate-200 bg-white p-1.5">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Открыть каталог"
              className="rounded p-1.5 text-slate-600 hover:bg-slate-100"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Main Viewport Area */}
        <main className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-slate-50">
          {loadingDoc && (
            <div className="pointer-events-none absolute right-3 top-3 z-30 flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600 shadow-sm">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
              Загрузка объекта…
            </div>
          )}

          {loadError ? (
            <div className="flex h-full items-center justify-center p-6">
              <div className="max-w-md rounded-lg border border-red-200 bg-red-50 p-4 text-center text-xs text-red-800">
                {loadError}
              </div>
            </div>
          ) : activeDoc ? (
            <BgdViewer
              document={activeDoc}
              mode="full"
              showInspector
              assemblyDefinitions={activeAssemblyDefs}
              assemblyStatus={activeAssemblyStatus}
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
              <Box className="h-10 w-10 text-slate-300" />
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-slate-800">
                  BGD Catalog Viewer (JSON-first · Lazy Loading)
                </h2>
                <p className="max-w-md text-xs text-slate-500">
                  Загружен только корневой индекс категорий ({rootIndex.categories.length} веток,{' '}
                  {rootIndex.totalObjects} объектов). Полные модели и зависимости сборок
                  подгружаются строго по выбору.
                </p>
              </div>
              <div className="mt-2 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSelectItem({
                    id: 'rubim-ekf_mrva_63a',
                    name: 'EKF MRVA 63A',
                    categoryId: 'rubim-legacy-breakers',
                    subcategory: '',
                    path: '',
                    schemaVersion: '0.4.0',
                    kind: 'device',
                    parametricMode: 'static',
                    stage: '02.5',
                    source: 'rubim-legacy',
                    status: 'supported',
                    revision: 'r2',
                    contentHash: '',
                    hasTypes: false,
                    hasAnimation: true,
                    hasBehavior: true,
                    hasDisplays: true,
                    hasFlows: false,
                    hasConfigurationUI: true,
                    hasAssembly: false,
                    operations: [],
                    legacySourceCode: 'EKF_MRVA_63A',
                  })}
                  className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-400 hover:bg-blue-50"
                >
                  EKF MRVA 63A (дисплей + FSM)
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectItem({
                    id: 'rubim-rubim_vent_slot_diffuser_ksd',
                    name: 'Щелевой диффузор КСД',
                    categoryId: 'rubim-legacy-hvac-plumbing',
                    subcategory: '',
                    path: '',
                    schemaVersion: '0.4.0',
                    kind: 'device',
                    parametricMode: 'procedural-parametric',
                    stage: '02.5',
                    source: 'rubim-legacy',
                    status: 'supported',
                    revision: 'r2',
                    contentHash: '',
                    hasTypes: true,
                    hasAnimation: true,
                    hasBehavior: true,
                    hasDisplays: false,
                    hasFlows: true,
                    hasConfigurationUI: true,
                    hasAssembly: false,
                    operations: [],
                    legacySourceCode: 'RUBIM_VENT_SLOT_DIFFUSER_KSD',
                  })}
                  className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-400 hover:bg-blue-50"
                >
                  Щелевой диффузор (Коанда + поток)
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectItem({
                    id: 'mech-valve-flange-assembly',
                    name: 'Фланцевый узел (сборка)',
                    categoryId: 'mechanical-precision',
                    subcategory: '',
                    path: '',
                    schemaVersion: '0.4.0',
                    kind: 'assembly',
                    parametricMode: 'configured-type-catalog',
                    stage: '02.5',
                    source: 'mechanical-fixture',
                    status: 'supported',
                    revision: 'r1',
                    contentHash: '',
                    hasTypes: false,
                    hasAnimation: false,
                    hasBehavior: false,
                    hasDisplays: false,
                    hasFlows: false,
                    hasConfigurationUI: true,
                    hasAssembly: true,
                    operations: [],
                  })}
                  className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-400 hover:bg-blue-50"
                >
                  Сборка фланца (4× болт М8)
                </button>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
