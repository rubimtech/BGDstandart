'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Search,
  RefreshCw,
  Plus,
  Box,
  Database,
  X,
  Zap,
  Droplets,
  Armchair,
  Building2,
  Layers,
  Check,
  Folder,
  FolderOpen,
  Star,
  Scale,
  PanelLeftClose,
  LayoutList,
  Image as ImageIcon,
  Sliders,
  Clock,
} from 'lucide-react';
import type { CategoryNode, ComponentDomain, LibraryComponent } from '@/lib/library-types';
import {
  CATEGORY_PROFILES,
  flattenCategoryTree,
  inferCategoryNodeDomain,
  resolveComponentCapabilities,
} from '@/lib/category-profiles';

type DomainFilter = 'all' | 'electrical' | 'hydraulic' | 'other';
type DensityMode = 'preview' | 'compact';

const SIDEBAR_WIDTH_STORAGE_KEY = 'rubim_sidebar_width_v1';
const SIDEBAR_DENSITY_STORAGE_KEY = 'rubim_sidebar_density_v1';
const DEFAULT_SIDEBAR_WIDTH = 312;
const MIN_SIDEBAR_WIDTH = 252;
const MAX_SIDEBAR_WIDTH = 420;

interface SidebarTreeProps {
  categories: CategoryNode[];
  totalComponents: number;
  dbSizeBytes?: number;
  selectedId: string | null;
  selectedCategoryId: string;
  onSelectCategory: (categoryId: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  favoriteIds?: Set<string>;
  onToggleFavorite?: (id: string) => void;
  onlyFavorites?: boolean;
  onToggleOnlyFavorites?: () => void;
  compareIds?: string[];
  onToggleCompare?: (id: string) => void;
  recentIds?: string[];
  onSelect: (component: LibraryComponent) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  onOpenAddModal: () => void;
  onOpenDbModal: () => void;
  onToggleCollapse?: () => void;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

function DomainIcon({
  domain,
  className = 'w-3.5 h-3.5',
}: {
  domain: ComponentDomain | 'all';
  className?: string;
}) {
  switch (domain) {
    case 'all':
      return <Layers className={`${className} text-slate-500`} />;
    case 'electrical':
      return <Zap className={`${className} text-amber-500`} />;
    case 'hydraulic':
      return <Droplets className={`${className} text-sky-600`} />;
    case 'furniture':
      return <Armchair className={`${className} text-emerald-600`} />;
    case 'architecture':
      return <Building2 className={`${className} text-indigo-600`} />;
    default:
      return <Box className={`${className} text-slate-500`} />;
  }
}

function matchesDomainFilter(comp: LibraryComponent, domainFilter: DomainFilter): boolean {
  if (domainFilter === 'all') return true;
  const caps = resolveComponentCapabilities(comp);
  if (domainFilter === 'other') {
    return caps.domain !== 'electrical' && caps.domain !== 'hydraulic';
  }
  return caps.domain === domainFilter;
}

function filterTreeByDomainAndQuery(
  nodes: CategoryNode[],
  domainFilter: DomainFilter,
  query: string
): CategoryNode[] {
  const q = query.trim().toLowerCase();

  const visit = (items: CategoryNode[]): CategoryNode[] => {
    const out: CategoryNode[] = [];
    for (const node of items) {
      const filteredDirect = node.components.filter((c) => matchesDomainFilter(c, domainFilter));
      const filteredChildren = visit(node.children);
      const childTotal = filteredChildren.reduce((sum, c) => sum + c.totalCount, 0);
      const nextTotal = filteredDirect.length + childTotal;
      if (nextTotal === 0) continue;

      const selfMatches =
        !q ||
        node.name.toLowerCase().includes(q) ||
        node.path.join(' / ').toLowerCase().includes(q);

      if (selfMatches || filteredChildren.length > 0) {
        out.push({
          ...node,
          components: filteredDirect,
          children: filteredChildren,
          totalCount: nextTotal,
        });
      }
    }
    return out;
  };

  return visit(nodes);
}

function collectMatchingComponents(
  nodes: CategoryNode[],
  selectedCategoryId: string,
  query: string,
  domainFilter: DomainFilter,
  favoriteIds?: Set<string>,
  onlyFavorites = false
): Array<{ categoryPathLabel: string; components: LibraryComponent[] }> {
  const q = query.trim().toLowerCase();
  const groups: Array<{ categoryPathLabel: string; components: LibraryComponent[] }> = [];

  const visit = (node: CategoryNode) => {
    const pathMatchesFilter =
      selectedCategoryId === '__all__' ||
      node.id === selectedCategoryId ||
      node.id.startsWith(`${selectedCategoryId}/`);

    if (pathMatchesFilter && node.components.length > 0) {
      const catText = node.path.join(' ').toLowerCase();
      const catMatchesQuery = !q || catText.includes(q);
      const matched = node.components.filter((c) => {
        if (!matchesDomainFilter(c, domainFilter)) return false;
        if (onlyFavorites && favoriteIds && !favoriteIds.has(c.id)) {
          return false;
        }
        if (!q || catMatchesQuery) return true;
        return (
          c.code.toLowerCase().includes(q) ||
          (c.meta.title && c.meta.title.toLowerCase().includes(q)) ||
          (c.meta.manufacturer && c.meta.manufacturer.toLowerCase().includes(q)) ||
          (c.meta.article && c.meta.article.toLowerCase().includes(q)) ||
          (c.meta.material && c.meta.material.toLowerCase().includes(q))
        );
      });
      if (matched.length > 0) {
        groups.push({
          categoryPathLabel: node.path.join(' / '),
          components: matched,
        });
      }
    }

    for (const child of node.children) {
      visit(child);
    }
  };

  for (const node of nodes) {
    visit(node);
  }

  return groups;
}

function normalizeMiniThumbSvg(svgContent: string): string {
  const vbMatch = svgContent.match(
    /viewBox=["']([\d.\-]+)\s+([\d.\-]+)\s+([\d.]+)\s+([\d.]+)["']/i
  );
  const wMatch = svgContent.match(/\bwidth=["']([\d.]+)\s*(mm)?["']/i);
  const hMatch = svgContent.match(/\bheight=["']([\d.]+)\s*(mm)?["']/i);
  const w = wMatch ? parseFloat(wMatch[1]) : vbMatch ? parseFloat(vbMatch[3]) : 80;
  const h = hMatch ? parseFloat(hMatch[1]) : vbMatch ? parseFloat(vbMatch[4]) : 80;

  let out = svgContent.replace(/<script[\s\S]*?<\/script>/gi, '');
  if (!vbMatch) {
    out = out.replace(/<svg\b/i, `<svg viewBox="0 0 ${w} ${h}"`);
  }
  out = out
    .replace(/\bwidth=["'][^"']*["']/i, 'width="100%"')
    .replace(/\bheight=["'][^"']*["']/i, 'height="100%"');
  if (!/preserveAspectRatio=/i.test(out)) {
    out = out.replace(/<svg\b/i, '<svg preserveAspectRatio="xMidYMid meet"');
  }
  return out;
}

function HighlightText({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return <>{text}</>;
  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + q.length);
  const after = text.slice(idx + q.length);
  return (
    <>
      {before}
      <mark className="bg-amber-200/80 text-slate-950 rounded-xs px-0.5">{match}</mark>
      {after}
    </>
  );
}

function hasParametricConfig(comp: LibraryComponent): boolean {
  return Boolean(
    comp.meta.parametricSpec ||
      comp.meta.parametricFrameSpec ||
      comp.meta.parametricFloorBoxSpec ||
      comp.meta.parametricLightingSpec ||
      comp.meta.parametricSlotDiffuserSpec ||
      comp.meta.parametricWaterOutletSpec ||
      comp.meta.parametricManifoldSpec
  );
}

export default function SidebarTree({
  categories,
  totalComponents,
  dbSizeBytes,
  selectedId,
  selectedCategoryId,
  onSelectCategory,
  searchQuery,
  onSearchChange,
  favoriteIds,
  onToggleFavorite,
  onlyFavorites = false,
  onToggleOnlyFavorites,
  compareIds,
  onToggleCompare,
  recentIds = [],
  onSelect,
  onRefresh,
  isRefreshing,
  onOpenAddModal,
  onOpenDbModal,
  onToggleCollapse,
  isOpenMobile,
  onCloseMobile,
}: SidebarTreeProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [domainFilter, setDomainFilter] = useState<DomainFilter>('all');
  const [density, setDensity] = useState<DensityMode>('preview');
  const [sidebarWidth, setSidebarWidth] = useState<number>(DEFAULT_SIDEBAR_WIDTH);
  const [isResizing, setIsResizing] = useState(false);
  const [expandedBranchIds, setExpandedBranchIds] = useState<Set<string>>(() => new Set());

  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Восстанавливаем ширину и плотность из localStorage после монтирования
  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      try {
        const savedWidth = window.localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY);
        if (savedWidth) {
          const parsed = parseInt(savedWidth, 10);
          if (!Number.isNaN(parsed)) {
            setSidebarWidth(
              Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, parsed))
            );
          }
        }
        const savedDensity = window.localStorage.getItem(SIDEBAR_DENSITY_STORAGE_KEY);
        if (savedDensity === 'preview' || savedDensity === 'compact') {
          setDensity(savedDensity);
        }
      } catch {
        // ignore storage access issues
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const handleChangeDensity = useCallback((next: DensityMode) => {
    setDensity(next);
    try {
      window.localStorage.setItem(SIDEBAR_DENSITY_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  // Перетаскивание правой границы панели (desktop resize)
  const handleStartResize = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      const startX = e.clientX;
      const startWidth = sidebarWidth;
      setIsResizing(true);

      const onMouseMove = (moveEvent: MouseEvent) => {
        const delta = moveEvent.clientX - startX;
        const clamped = Math.min(
          MAX_SIDEBAR_WIDTH,
          Math.max(MIN_SIDEBAR_WIDTH, startWidth + delta)
        );
        setSidebarWidth(clamped);
      };

      const onMouseUp = (upEvent: MouseEvent) => {
        const delta = upEvent.clientX - startX;
        const finalWidth = Math.min(
          MAX_SIDEBAR_WIDTH,
          Math.max(MIN_SIDEBAR_WIDTH, startWidth + delta)
        );
        setIsResizing(false);
        try {
          window.localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY, String(finalWidth));
        } catch {
          // ignore
        }
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
      };

      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    },
    [sidebarWidth]
  );

  // Горячая клавиша "/" для быстрого фокуса в поиск каталога
  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

  // Синхронизированное дерево категорий по активному домену
  const domainFilteredTree = useMemo(
    () => filterTreeByDomainAndQuery(categories, domainFilter, ''),
    [categories, domainFilter]
  );

  const flatDomainCategories = useMemo(
    () => flattenCategoryTree(domainFilteredTree),
    [domainFilteredTree]
  );

  const filteredTreeNodes = useMemo(
    () => filterTreeByDomainAndQuery(categories, domainFilter, categoryFilter),
    [categories, domainFilter, categoryFilter]
  );

  const allBranchIds = useMemo(() => {
    const ids: string[] = [];
    const visit = (nodes: CategoryNode[]) => {
      for (const n of nodes) {
        if (n.children.length > 0) {
          ids.push(n.id);
          visit(n.children);
        }
      }
    };
    visit(domainFilteredTree);
    return ids;
  }, [domainFilteredTree]);

  const domainTotalCount = useMemo(
    () => domainFilteredTree.reduce((sum, n) => sum + n.totalCount, 0),
    [domainFilteredTree]
  );

  const toggleBranch = (branchId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedBranchIds((prev) => {
      const next = new Set(prev);
      if (next.has(branchId)) {
        next.delete(branchId);
      } else {
        next.add(branchId);
      }
      return next;
    });
  };

  const activeCategoryOption = useMemo(
    () => flatDomainCategories.find((c) => c.id === selectedCategoryId) ?? null,
    [flatDomainCategories, selectedCategoryId]
  );
  const effectiveCategoryId = activeCategoryOption ? activeCategoryOption.id : '__all__';

  const handleDomainSelect = (nextDomain: DomainFilter) => {
    setDomainFilter(nextDomain);
    if (selectedCategoryId !== '__all__') {
      const nextTree = filterTreeByDomainAndQuery(categories, nextDomain, '');
      const nextFlat = flattenCategoryTree(nextTree);
      if (!nextFlat.some((c) => c.id === selectedCategoryId)) {
        onSelectCategory('__all__');
      }
    }
  };

  useEffect(() => {
    if (!dropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [dropdownOpen]);

  const groupedComponents = useMemo(
    () =>
      collectMatchingComponents(
        categories,
        effectiveCategoryId,
        searchQuery,
        domainFilter,
        favoriteIds,
        onlyFavorites
      ),
    [categories, effectiveCategoryId, searchQuery, domainFilter, favoriteIds, onlyFavorites]
  );

  const flatVisibleComponents = useMemo(
    () => groupedComponents.flatMap((g) => g.components),
    [groupedComponents]
  );

  const visibleCount = flatVisibleComponents.length;

  // Карта всех компонентов по id для секции «Недавние» и кэш нормализованных SVG-миниатюр
  const allComponentsById = useMemo(() => {
    const map = new Map<string, LibraryComponent>();
    const visit = (nodes: CategoryNode[]) => {
      for (const n of nodes) {
        for (const comp of n.components) {
          map.set(comp.id, comp);
        }
        if (n.children.length > 0) visit(n.children);
      }
    };
    visit(categories);
    return map;
  }, [categories]);

  const recentComponents = useMemo(() => {
    if (recentIds.length === 0) return [];
    const out: LibraryComponent[] = [];
    for (const id of recentIds) {
      const comp = allComponentsById.get(id);
      if (comp) out.push(comp);
      if (out.length >= 3) break;
    }
    return out;
  }, [recentIds, allComponentsById]);

  const thumbSvgMap = useMemo(() => {
    const map = new Map<string, string>();
    if (density !== 'preview') return map;
    for (const comp of flatVisibleComponents) {
      const caps = resolveComponentCapabilities(comp);
      const raw = comp.svgContent
        ? comp.svgContent
        : caps.supportsUgo && comp.ugoSvgContent
        ? comp.ugoSvgContent
        : null;
      if (raw) {
        map.set(comp.id, normalizeMiniThumbSvg(raw));
      }
    }
    return map;
  }, [density, flatVisibleComponents]);

  // Клавиатурная навигация ↑ / ↓ по списку компонентов
  const handleListKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (dropdownOpen || flatVisibleComponents.length === 0) return;
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') {
        return;
      }
      e.preventDefault();

      const curIdx = selectedId
        ? flatVisibleComponents.findIndex((c) => c.id === selectedId)
        : -1;
      let nextIdx = 0;

      if (e.key === 'ArrowDown') {
        nextIdx = curIdx < flatVisibleComponents.length - 1 ? curIdx + 1 : 0;
      } else if (e.key === 'ArrowUp') {
        nextIdx = curIdx > 0 ? curIdx - 1 : flatVisibleComponents.length - 1;
      } else if (e.key === 'Home') {
        nextIdx = 0;
      } else if (e.key === 'End') {
        nextIdx = flatVisibleComponents.length - 1;
      }

      const nextComp = flatVisibleComponents[nextIdx];
      if (nextComp) {
        onSelect(nextComp);
        itemRefs.current[nextComp.id]?.scrollIntoView({ block: 'nearest' });
      }
    },
    [dropdownOpen, flatVisibleComponents, selectedId, onSelect]
  );

  const isCategoryFilterActive = categoryFilter.trim().length > 0;
  const favoritesCount = favoriteIds?.size ?? 0;
  const showRecentStrip =
    recentComponents.length > 0 &&
    !searchQuery.trim() &&
    !onlyFavorites &&
    effectiveCategoryId === '__all__' &&
    domainFilter === 'all';

  const hasAnyFilter =
    effectiveCategoryId !== '__all__' ||
    domainFilter !== 'all' ||
    onlyFavorites ||
    searchQuery.trim().length > 0;

  const sidebarContent = (
    <aside
      onKeyDown={handleListKeyDown}
      className="relative flex flex-col w-full h-full bg-white border-r border-slate-200 select-none"
    >
      {/* Шапка каталога (единый центр быстрых действий без дублирующего подвала) */}
      <div className="flex items-center justify-between gap-2 px-3.5 h-12 border-b border-slate-200 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h2 className="text-xs font-bold text-slate-900 truncate">Каталог BIM</h2>
            <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
              {hasAnyFilter ? `${visibleCount}/${totalComponents}` : totalComponents}
            </span>
          </div>
          {dbSizeBytes ? (
            <p className="text-[11px] text-slate-400 tabular-nums truncate">
              library.db · {Math.max(1, Math.round(dbSizeBytes / 1024))} КБ
            </p>
          ) : null}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onOpenAddModal}
            title="Добавить новый BIM-компонент"
            aria-label="Добавить новый BIM-компонент"
            className="p-1.5 rounded-lg text-blue-600 hover:text-blue-700 hover:bg-blue-50 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenDbModal}
            title="База library.db (Импорт / Экспорт)"
            aria-label="База library.db"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <Database className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRefresh}
            title="Пересканировать каталог /library"
            aria-label="Пересканировать каталог"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-blue-600' : ''}`} />
          </button>
          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Свернуть панель каталога (Ctrl+B)"
              aria-label="Свернуть панель каталога"
              className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <PanelLeftClose className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Закрыть панель каталога"
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Блок навигации: Домен -> Синхронизированное дерево категорий -> Поиск + Плотность */}
      <div className="px-3 py-2.5 border-b border-slate-200/80 bg-slate-50/70 space-y-2 shrink-0">
        {/* Главный фильтр по домену */}
        <div
          role="tablist"
          aria-label="Фильтр по инженерному домену"
          className="grid grid-cols-4 gap-0.5 p-0.5 bg-slate-200/75 rounded-lg text-[11px]"
        >
          {(
            [
              { id: 'all', label: 'Все', title: 'Все разделы библиотеки' },
              { id: 'electrical', label: 'Электр.', title: 'Электрика, щиты и освещение' },
              { id: 'hydraulic', label: 'Гидрав.', title: 'Гидравлика, ОВК и вентиляция' },
              { id: 'other', label: 'Арх/Меб', title: 'Архитектура, мебель и прочее' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={domainFilter === tab.id}
              title={tab.title}
              onClick={() => handleDomainSelect(tab.id)}
              className={`py-1 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                domainFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Выпадающее дерево категорий (отфильтрованное активным доменом) */}
        <div ref={dropdownRef} className="relative">
          <button
            type="button"
            aria-expanded={dropdownOpen}
            aria-haspopup="tree"
            onClick={() => {
              setDropdownOpen((v) => {
                if (v) setCategoryFilter('');
                return !v;
              });
            }}
            className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
              dropdownOpen
                ? 'bg-white border-blue-500 text-slate-900 ring-2 ring-blue-500/15'
                : 'bg-white border-slate-200 text-slate-800 hover:border-slate-300'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <DomainIcon
                domain={
                  activeCategoryOption
                    ? activeCategoryOption.domain
                    : domainFilter === 'electrical'
                    ? 'electrical'
                    : domainFilter === 'hydraulic'
                    ? 'hydraulic'
                    : domainFilter === 'other'
                    ? 'architecture'
                    : 'all'
                }
                className="w-3.5 h-3.5 shrink-0"
              />
              <span className="truncate">
                {activeCategoryOption ? activeCategoryOption.pathLabel : 'Все категории'}
              </span>
            </span>
            <span className="flex items-center gap-1.5 shrink-0">
              <span className="text-[11px] font-mono tabular-nums text-slate-400">
                {activeCategoryOption ? activeCategoryOption.totalCount : domainTotalCount}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
                  dropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </span>
          </button>

          {dropdownOpen && (
            <div
              role="tree"
              aria-label="Дерево категорий и подкатегорий"
              className="absolute left-0 right-0 top-full mt-1 z-30 max-h-[380px] flex flex-col bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden"
            >
              <div className="p-2 border-b border-slate-100 bg-slate-50/70 shrink-0">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    placeholder="Найти категорию..."
                    autoFocus
                    className="w-full pl-7 pr-6 py-1 text-xs bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
                  />
                  {categoryFilter && (
                    <button
                      type="button"
                      onClick={() => setCategoryFilter('')}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-y-auto py-1 flex-1">
                {!isCategoryFilterActive && (
                  <div className="flex items-center justify-between gap-1 px-2 py-0.5">
                    <button
                      type="button"
                      role="treeitem"
                      aria-selected={effectiveCategoryId === '__all__'}
                      onClick={() => {
                        onSelectCategory('__all__');
                        setDropdownOpen(false);
                        setCategoryFilter('');
                      }}
                      className={`flex-1 flex items-center justify-between gap-2 px-2 py-1.5 text-xs text-left rounded-lg transition-colors cursor-pointer ${
                        effectiveCategoryId === '__all__'
                          ? 'bg-blue-50 text-blue-800 font-semibold'
                          : 'text-slate-700 hover:bg-slate-50 font-medium'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Layers className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span className="truncate">Все категории</span>
                      </span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[11px] font-mono tabular-nums text-slate-400">
                          {domainTotalCount}
                        </span>
                        {effectiveCategoryId === '__all__' && (
                          <Check className="w-3.5 h-3.5 text-blue-600" />
                        )}
                      </span>
                    </button>
                  </div>
                )}

                {allBranchIds.length > 0 && !isCategoryFilterActive && (
                  <div className="flex items-center justify-between px-3 py-1 my-0.5 border-t border-b border-slate-100 bg-slate-50/70 text-[11px] text-slate-500">
                    <span>Ветви дерева</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const allExpanded = allBranchIds.every((id) =>
                          expandedBranchIds.has(id)
                        );
                        setExpandedBranchIds(allExpanded ? new Set() : new Set(allBranchIds));
                      }}
                      className="text-blue-600 hover:text-blue-700 font-medium cursor-pointer whitespace-nowrap"
                    >
                      {allBranchIds.every((id) => expandedBranchIds.has(id))
                        ? 'Свернуть все'
                        : 'Развернуть все'}
                    </button>
                  </div>
                )}

                <div className="py-0.5">
                  {filteredTreeNodes.length === 0 ? (
                    <div className="px-3 py-4 text-center text-xs text-slate-400">
                      Категории не найдены
                    </div>
                  ) : (
                    (() => {
                      const renderBranch = (node: CategoryNode, depth: number): React.ReactNode => {
                        const hasChildren = node.children.length > 0;
                        const isExpanded = isCategoryFilterActive || expandedBranchIds.has(node.id);
                        const isSelected = effectiveCategoryId === node.id;
                        const domain = inferCategoryNodeDomain(node);
                        const profile = CATEGORY_PROFILES[domain] ?? CATEGORY_PROFILES.generic;

                        return (
                          <div key={node.id} role="group">
                            <div
                              role="treeitem"
                              aria-expanded={hasChildren ? isExpanded : undefined}
                              aria-selected={isSelected}
                              style={{ paddingLeft: `${depth * 14 + 6}px` }}
                              className={`flex items-center gap-1 pr-2.5 py-1 text-xs transition-colors ${
                                isSelected
                                  ? 'bg-blue-50 text-blue-800 font-semibold'
                                  : 'text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              {hasChildren ? (
                                <button
                                  type="button"
                                  aria-label={isExpanded ? 'Свернуть ветвь' : 'Развернуть ветвь'}
                                  onClick={(e) => toggleBranch(node.id, e)}
                                  className="w-5 h-5 flex items-center justify-center rounded hover:bg-slate-200/70 text-slate-400 hover:text-slate-700 shrink-0 cursor-pointer"
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              ) : (
                                <span className="w-5 h-5 shrink-0" aria-hidden="true" />
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  onSelectCategory(node.id);
                                  setDropdownOpen(false);
                                  setCategoryFilter('');
                                }}
                                title={`${node.path.join(' / ')} (${profile.label})`}
                                className="flex-1 min-w-0 flex items-center justify-between gap-2 py-0.5 text-left cursor-pointer"
                              >
                                <span className="flex items-center gap-1.5 min-w-0">
                                  {depth === 0 ? (
                                    <DomainIcon domain={domain} className="w-3.5 h-3.5 shrink-0" />
                                  ) : hasChildren && isExpanded ? (
                                    <FolderOpen className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  ) : (
                                    <Folder className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  )}
                                  <span className="truncate">{node.name}</span>
                                </span>
                                <span className="flex items-center gap-1.5 shrink-0">
                                  <span className="text-[11px] font-mono tabular-nums text-slate-400">
                                    {node.totalCount}
                                  </span>
                                  {isSelected && <Check className="w-3.5 h-3.5 text-blue-600" />}
                                </span>
                              </button>
                            </div>

                            {hasChildren && isExpanded && (
                              <div>
                                {node.children.map((child) => renderBranch(child, depth + 1))}
                              </div>
                            )}
                          </div>
                        );
                      };

                      return filteredTreeNodes.map((node) => renderBranch(node, 0));
                    })()
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Строка поиска + Избранное + Переключатель вида (Превью / Компакт) */}
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Код, бренд, материал..."
              aria-label="Поиск по каталогу"
              className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 transition-colors"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Очистить поиск"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <kbd
                title="Нажмите / для быстрого фокуса"
                className="hidden sm:inline-block absolute right-2 top-1/2 -translate-y-1/2 px-1 py-0.5 text-[10px] font-mono text-slate-400 bg-slate-100 border border-slate-200/80 rounded pointer-events-none"
              >
                /
              </kbd>
            )}
          </div>

          {onToggleOnlyFavorites && (
            <button
              type="button"
              onClick={onToggleOnlyFavorites}
              title={onlyFavorites ? 'Показать все компоненты' : 'Только избранное'}
              aria-label="Фильтр избранных компонентов"
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer shrink-0 tabular-nums ${
                onlyFavorites
                  ? 'bg-amber-500 border-amber-500 text-white'
                  : 'bg-white border-slate-200 text-slate-600 hover:text-amber-600 hover:border-amber-300'
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${onlyFavorites ? 'fill-current' : ''}`} />
              {favoritesCount > 0 && <span>{favoritesCount}</span>}
            </button>
          )}

          {/* Переключатель плотности списка: Визуальный (мини-чертёж) / Компактный */}
          <div
            className="flex items-center p-0.5 bg-slate-200/75 rounded-lg shrink-0"
            role="group"
            aria-label="Режим отображения списка"
          >
            <button
              type="button"
              onClick={() => handleChangeDensity('preview')}
              title="Визуальный режим с миниатюрами 2D / УГО"
              aria-label="Визуальный режим"
              className={`p-1 rounded-md transition-colors cursor-pointer ${
                density === 'preview'
                  ? 'bg-white text-blue-600 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleChangeDensity('compact')}
              title="Компактный табличный список"
              aria-label="Компактный режим"
              className={`p-1 rounded-md transition-colors cursor-pointer ${
                density === 'compact'
                  ? 'bg-white text-blue-600 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <LayoutList className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Индикатор активных фильтров с быстрым сбросом */}
        {(effectiveCategoryId !== '__all__' || domainFilter !== 'all' || onlyFavorites) && (
          <div className="flex items-center justify-between text-[11px] text-slate-500 px-0.5">
            <span className="truncate">
              {onlyFavorites
                ? 'Избранное'
                : effectiveCategoryId !== '__all__'
                ? activeCategoryOption?.name
                : domainFilter === 'other'
                ? 'Архитектура и мебель'
                : CATEGORY_PROFILES[domainFilter === 'all' ? 'generic' : domainFilter].shortLabel}
            </span>
            <button
              type="button"
              onClick={() => {
                onSelectCategory('__all__');
                setDomainFilter('all');
                if (onlyFavorites && onToggleOnlyFavorites) onToggleOnlyFavorites();
              }}
              className="text-blue-600 hover:text-blue-700 font-medium cursor-pointer shrink-0 ml-2 whitespace-nowrap"
            >
              Сбросить ({visibleCount})
            </button>
          </div>
        )}
      </div>

      {/* Скроллируемый список BIM-моделей */}
      <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-2.5">
        {/* Недавние модели (при отсутствии активного фильтра/поиска) */}
        {showRecentStrip && (
          <div className="pt-2 pb-1.5 border-b border-slate-100">
            <div className="flex items-center gap-1.5 px-2 pb-1 text-[11px] font-semibold text-slate-400">
              <Clock className="w-3 h-3" />
              <span>Недавние</span>
            </div>
            <div className="grid grid-cols-1 gap-0.5">
              {recentComponents.map((comp) => {
                const isSelected = comp.id === selectedId;
                const caps = resolveComponentCapabilities(comp);
                return (
                  <button
                    key={`recent-${comp.id}`}
                    type="button"
                    onClick={() => {
                      onSelect(comp);
                      onCloseMobile();
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded-md text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50 text-blue-800'
                        : 'text-slate-700 hover:bg-slate-100/80'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <DomainIcon domain={caps.domain} className="w-3 h-3 shrink-0" />
                      <span className="font-mono text-[11px] font-semibold truncate">
                        {comp.code}
                      </span>
                    </span>
                    {comp.meta.dimensionsMm && (
                      <span className="text-[10px] font-mono tabular-nums text-slate-400 shrink-0">
                        {comp.meta.dimensionsMm.width}×{comp.meta.dimensionsMm.height}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {groupedComponents.length === 0 ? (
          <div className="px-3 py-10 text-center space-y-2">
            <p className="text-xs font-semibold text-slate-700">Компоненты не найдены</p>
            <p className="text-[11px] text-slate-400">
              Измените поисковый запрос или сбросьте активные фильтры.
            </p>
            {hasAnyFilter && (
              <button
                type="button"
                onClick={() => {
                  onSearchChange('');
                  onSelectCategory('__all__');
                  setDomainFilter('all');
                  if (onlyFavorites && onToggleOnlyFavorites) onToggleOnlyFavorites();
                }}
                className="inline-flex items-center px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors cursor-pointer"
              >
                Сбросить фильтры
              </button>
            )}
          </div>
        ) : (
          groupedComponents.map((group) => (
            <div key={group.categoryPathLabel} className="space-y-1">
              {(groupedComponents.length > 1 || effectiveCategoryId === '__all__') && (
                <div className="sticky top-0 z-10 flex items-center justify-between px-2 py-1.5 bg-white/95 backdrop-blur-xs border-b border-slate-100 text-[11px] font-semibold text-slate-500">
                  <span className="truncate">{group.categoryPathLabel}</span>
                  <span className="font-mono tabular-nums text-slate-400 shrink-0 ml-2">
                    {group.components.length}
                  </span>
                </div>
              )}

              <div className="space-y-0.5">
                {group.components.map((comp) => {
                  const isSelected = comp.id === selectedId;
                  const isFav = Boolean(favoriteIds?.has(comp.id));
                  const isCompared = Boolean(compareIds?.includes(comp.id));
                  const caps = resolveComponentCapabilities(comp);
                  const dims = comp.meta.dimensionsMm;
                  const isParametric = hasParametricConfig(comp);

                  const metaParts: string[] = [];
                  if (comp.meta.manufacturer) metaParts.push(comp.meta.manufacturer);
                  if (caps.supportsDinModules && comp.meta.modules) {
                    metaParts.push(`${comp.meta.modules} мод.`);
                  } else if (comp.meta.material) {
                    metaParts.push(comp.meta.material);
                  }
                  if (dims) metaParts.push(`${dims.width}×${dims.height} мм`);
                  if (caps.supportsConnectors && comp.hasConnectors) {
                    metaParts.push(`${comp.connectors.length} кл.`);
                  }

                  const thumbSvg = density === 'preview' ? thumbSvgMap.get(comp.id) : undefined;

                  return (
                    <div
                      key={comp.id}
                      className={`group relative rounded-lg border transition-colors ${
                        isSelected
                          ? 'bg-blue-50/90 border-blue-200 text-blue-950'
                          : 'bg-transparent border-transparent text-slate-700 hover:bg-slate-100/80'
                      }`}
                    >
                      <button
                        ref={(el) => {
                          itemRefs.current[comp.id] = el;
                        }}
                        type="button"
                        onClick={() => {
                          onSelect(comp);
                          onCloseMobile();
                        }}
                        className={`w-full flex items-center gap-2.5 text-left cursor-pointer ${
                          density === 'preview' ? 'p-2 pr-14' : 'px-2.5 py-1.5 pr-14'
                        }`}
                      >
                        {density === 'preview' ? (
                          <div
                            className={`w-10 h-10 rounded-md border flex items-center justify-center shrink-0 overflow-hidden p-1 ${
                              isSelected
                                ? 'bg-white border-blue-200'
                                : 'bg-slate-50 border-slate-200/80 group-hover:bg-white'
                            }`}
                          >
                            {thumbSvg ? (
                              <div
                                className="w-full h-full flex items-center justify-center [&_svg]:max-w-full [&_svg]:max-h-full [&_svg]:w-auto [&_svg]:h-auto"
                                dangerouslySetInnerHTML={{ __html: thumbSvg }}
                              />
                            ) : (
                              <DomainIcon domain={caps.domain} className="w-4 h-4" />
                            )}
                          </div>
                        ) : (
                          <DomainIcon domain={caps.domain} className="w-3.5 h-3.5 shrink-0" />
                        )}

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`font-mono text-xs font-semibold truncate ${
                                isSelected ? 'text-blue-700' : 'text-slate-900'
                              }`}
                            >
                              <HighlightText text={comp.code} query={searchQuery} />
                            </span>
                            {isParametric && (
                              <span
                                title="Параметрический компонент"
                                className="inline-flex text-blue-500 shrink-0"
                              >
                                <Sliders className="w-3 h-3" />
                              </span>
                            )}
                          </div>

                          {comp.meta.title && comp.meta.title !== comp.code && (
                            <div className="text-[11px] text-slate-600 truncate leading-tight mt-0.5">
                              <HighlightText text={comp.meta.title} query={searchQuery} />
                            </div>
                          )}

                          {metaParts.length > 0 && (
                            <div className="text-[11px] text-slate-500 truncate tabular-nums mt-0.5">
                              {metaParts.join(' · ')}
                            </div>
                          )}
                        </div>
                      </button>

                      {/* Быстрые действия по hover (Избранное + Сравнение) */}
                      {(onToggleFavorite || onToggleCompare) && (
                        <div
                          className={`absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5 transition-opacity duration-150 ${
                            isFav || isCompared
                              ? 'opacity-100'
                              : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                          }`}
                        >
                          {onToggleCompare && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleCompare(comp.id);
                              }}
                              title={
                                isCompared
                                  ? 'Убрать из сравнения'
                                  : 'Добавить к сравнению (до 3)'
                              }
                              aria-label="Сравнить компонент"
                              className={`p-1 rounded-md transition-colors cursor-pointer ${
                                isCompared
                                  ? 'text-indigo-600 bg-indigo-50'
                                  : 'text-slate-400 hover:text-indigo-600 hover:bg-white'
                              }`}
                            >
                              <Scale className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {onToggleFavorite && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleFavorite(comp.id);
                              }}
                              title={isFav ? 'Убрать из избранного' : 'В избранное'}
                              aria-label="Добавить в избранное"
                              className={`p-1 rounded-md transition-colors cursor-pointer ${
                                isFav
                                  ? 'text-amber-500'
                                  : 'text-slate-400 hover:text-amber-500 hover:bg-white'
                              }`}
                            >
                              <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Невидимая ручка изменения ширины на десктопе */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Изменить ширину панели каталога"
        onMouseDown={handleStartResize}
        title="Потяните, чтобы изменить ширину панели"
        className={`hidden lg:block absolute top-0 right-0 bottom-0 w-1.5 -mr-0.5 cursor-col-resize z-20 transition-colors ${
          isResizing ? 'bg-blue-500/60' : 'hover:bg-blue-400/40'
        }`}
      />
    </aside>
  );

  return (
    <>
      {/* Десктопный сайдбар с настраиваемой шириной */}
      <div
        style={{ width: `${sidebarWidth}px` }}
        className="hidden lg:block shrink-0 h-full"
      >
        {sidebarContent}
      </div>

      {/* Мобильный выдвижной сайдбар */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40" onClick={onCloseMobile} />
          <div className="relative z-10 w-[320px] max-w-[88vw] h-full shadow-xl">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}
