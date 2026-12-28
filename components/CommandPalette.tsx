'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Box,
  Cable,
  Code,
  Columns2,
  Database,
  FileCode2,
  FolderTree,
  GitFork,
  Info,
  Layers,
  LayoutGrid,
  Package,
  Plus,
  Scale,
  Search,
  ShieldCheck,
  Sliders,
  Star,
  Workflow,
  Wrench,
  X,
  CornerDownLeft,
} from 'lucide-react';
import type { CategoryNode, LibraryComponent } from '@/lib/library-types';
import { flattenCategoryTree, resolveComponentCapabilities } from '@/lib/category-profiles';

export interface CommandPaletteAction {
  id: string;
  label: string;
  hint?: string;
  group: 'actions' | 'views' | 'workspace';
  icon: React.ReactNode;
  keywords?: string;
  onExecute: () => void;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  components: LibraryComponent[];
  categories: CategoryNode[];
  activeComponent: LibraryComponent | null;
  actions: CommandPaletteAction[];
  onSelectComponent: (comp: LibraryComponent) => void;
  onSelectCategory: (categoryId: string) => void;
}

type ResultItem =
  | { kind: 'action'; id: string; action: CommandPaletteAction }
  | { kind: 'component'; id: string; component: LibraryComponent }
  | {
      kind: 'category';
      id: string;
      categoryId: string;
      label: string;
      count: number;
    };

export default function CommandPalette(props: CommandPaletteProps) {
  return (
    <AnimatePresence>
      {props.isOpen && <CommandPaletteDialog {...props} />}
    </AnimatePresence>
  );
}

function CommandPaletteDialog({
  onClose,
  components,
  categories,
  activeComponent,
  actions,
  onSelectComponent,
  onSelectCategory,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const flatCategories = useMemo(() => flattenCategoryTree(categories), [categories]);

  useEffect(() => {
    const t = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(t);
  }, []);

  const results = useMemo<ResultItem[]>(() => {
    const q = query.trim().toLowerCase();
    const out: ResultItem[] = [];

    // 1. Действия и переключение режимов
    const matchedActions = actions.filter((a) => {
      if (!q) return true;
      return (
        a.label.toLowerCase().includes(q) ||
        (a.hint && a.hint.toLowerCase().includes(q)) ||
        (a.keywords && a.keywords.toLowerCase().includes(q))
      );
    });
    for (const action of matchedActions.slice(0, q ? 8 : 6)) {
      out.push({ kind: 'action', id: `act:${action.id}`, action });
    }

    // 2. Компоненты библиотеки
    const scoredComponents = components
      .map((comp) => {
        if (!q) {
          const isCurrent = activeComponent?.id === comp.id;
          return { comp, score: isCurrent ? 10 : 1 };
        }
        const code = comp.code.toLowerCase();
        const title = (comp.meta.title ?? '').toLowerCase();
        const mfg = (comp.meta.manufacturer ?? '').toLowerCase();
        const cat = comp.categoryPath.join(' / ').toLowerCase();
        const mat = (comp.meta.material ?? '').toLowerCase();
        const article = (comp.meta.article ?? '').toLowerCase();

        let score = 0;
        if (code === q) score += 100;
        else if (code.startsWith(q)) score += 60;
        else if (code.includes(q)) score += 40;
        if (title.includes(q)) score += 25;
        if (mfg.includes(q)) score += 20;
        if (article.includes(q)) score += 20;
        if (cat.includes(q)) score += 12;
        if (mat.includes(q)) score += 10;
        return { comp, score };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score || a.comp.code.localeCompare(b.comp.code, 'ru'));

    for (const { comp } of scoredComponents.slice(0, q ? 12 : 8)) {
      out.push({ kind: 'component', id: `comp:${comp.id}`, component: comp });
    }

    // 3. Категории (при поиске или в конце)
    if (q) {
      const matchedCats = flatCategories.filter(
        (c) => c.pathLabel.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)
      );
      for (const cat of matchedCats.slice(0, 5)) {
        out.push({
          kind: 'category',
          id: `cat:${cat.id}`,
          categoryId: cat.id,
          label: cat.pathLabel,
          count: cat.totalCount,
        });
      }
    }

    return out;
  }, [query, actions, components, flatCategories, activeComponent?.id]);

  const clampedIndex = Math.min(activeIndex, Math.max(0, results.length - 1));

  const executeItem = (item: ResultItem) => {
    if (item.kind === 'action') {
      onClose();
      item.action.onExecute();
    } else if (item.kind === 'component') {
      onSelectComponent(item.component);
      onClose();
    } else if (item.kind === 'category') {
      onSelectCategory(item.categoryId);
      onClose();
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (results.length === 0 ? 0 : (prev + 1) % results.length));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          results.length === 0 ? 0 : (prev - 1 + results.length) % results.length
        );
      } else if (e.key === 'Enter' && results[clampedIndex]) {
        e.preventDefault();
        executeItem(results[clampedIndex]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  useEffect(() => {
    if (!listRef.current) return;
    const activeEl = listRef.current.querySelector(`[data-cmd-idx="${clampedIndex}"]`);
    if (activeEl instanceof HTMLElement) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [clampedIndex]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.14 }}
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Командная палитра RuBIM"
    >
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
        onClick={onClose}
      />

          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: -6 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[72vh]"
          >
            {/* Поисковая строка */}
            <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                placeholder="Поиск компонента, категории или команды (например: QA, .rubim, STOUT, 3D)..."
                className="flex-1 text-sm text-slate-900 placeholder:text-slate-400 bg-transparent focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setActiveIndex(0);
                    inputRef.current?.focus();
                  }}
                  className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                  aria-label="Очистить"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono text-slate-500 bg-slate-100 border border-slate-200 rounded">
                ESC
              </kbd>
            </div>

            {/* Список результатов */}
            <div ref={listRef} className="overflow-y-auto py-2 px-2 space-y-1 flex-1">
              {results.length === 0 ? (
                <div className="py-10 px-4 text-center">
                  <p className="text-sm font-medium text-slate-700">Ничего не найдено</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Попробуйте код модели, производителя, категорию или название команды.
                  </p>
                </div>
              ) : (
                results.map((item, idx) => {
                  const isActive = idx === clampedIndex;
                  const prevItem = idx > 0 ? results[idx - 1] : null;
                  const showSectionHeader =
                    !prevItem || prevItem.kind !== item.kind;

                  const sectionTitle =
                    item.kind === 'action'
                      ? 'Команды и режимы'
                      : item.kind === 'component'
                      ? 'BIM-компоненты библиотеки'
                      : 'Категории';

                  return (
                    <React.Fragment key={item.id}>
                      {showSectionHeader && (
                        <div className="px-2.5 pt-2 pb-1 text-[11px] font-semibold text-slate-400">
                          {sectionTitle}
                        </div>
                      )}

                      {item.kind === 'action' && (
                        <button
                          type="button"
                          data-cmd-idx={idx}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => executeItem(item)}
                          className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-blue-50 text-blue-950'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`shrink-0 ${
                                isActive ? 'text-blue-600' : 'text-slate-500'
                              }`}
                            >
                              {item.action.icon}
                            </span>
                            <span className="text-xs font-semibold truncate">
                              {item.action.label}
                            </span>
                            {item.action.hint && (
                              <span className="text-[11px] text-slate-400 truncate hidden sm:inline">
                                · {item.action.hint}
                              </span>
                            )}
                          </div>
                          {isActive && (
                            <CornerDownLeft className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          )}
                        </button>
                      )}

                      {item.kind === 'component' && (() => {
                        const comp = item.component;
                        const caps = resolveComponentCapabilities(comp);
                        const dims = comp.meta.dimensionsMm;
                        return (
                          <button
                            type="button"
                            data-cmd-idx={idx}
                            onMouseEnter={() => setActiveIndex(idx)}
                            onClick={() => executeItem(item)}
                            className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-blue-50 text-blue-950'
                                : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 min-w-0">
                                <Box
                                  className={`w-3.5 h-3.5 shrink-0 ${
                                    isActive ? 'text-blue-600' : 'text-slate-400'
                                  }`}
                                />
                                <span className="font-mono text-xs font-semibold text-slate-900 truncate">
                                  {comp.code}
                                </span>
                                {comp.meta.title && comp.meta.title !== comp.code && (
                                  <span className="text-xs text-slate-500 truncate">
                                    {comp.meta.title}
                                  </span>
                                )}
                              </div>
                              <div className="pl-5.5 text-[11px] text-slate-400 truncate tabular-nums">
                                {[
                                  comp.categoryPath.join(' / '),
                                  comp.meta.manufacturer,
                                  caps.profile.shortLabel,
                                  dims ? `${dims.width}×${dims.height}×${dims.depth} мм` : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </div>
                            </div>
                            <span className="text-[11px] font-mono text-slate-400 shrink-0 tabular-nums">
                              {comp.has3d ? '3D' : ''}
                              {comp.has2d ? ' 2D' : ''}
                              {comp.hasConnectors ? ` · ${comp.connectors.length}п` : ''}
                            </span>
                          </button>
                        );
                      })()}

                      {item.kind === 'category' && (
                        <button
                          type="button"
                          data-cmd-idx={idx}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => executeItem(item)}
                          className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-blue-50 text-blue-950'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <FolderTree
                              className={`w-3.5 h-3.5 shrink-0 ${
                                isActive ? 'text-blue-600' : 'text-slate-400'
                              }`}
                            />
                            <span className="text-xs font-medium truncate">{item.label}</span>
                          </div>
                          <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                            {item.count} элем.
                          </span>
                        </button>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </div>

            {/* Нижняя подсказка по клавишам */}
            <div className="flex items-center justify-between gap-4 px-4 py-2 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500">
              <div className="flex items-center gap-3">
                <span>↑↓ выбор</span>
                <span>Enter открыть</span>
                <span>Esc закрыть</span>
              </div>
              {activeComponent && (
                <span className="font-mono truncate">
                  Текущий: {activeComponent.code}
                </span>
              )}
            </div>
      </motion.div>
    </motion.div>
  );
}

export {
  Box,
  Cable,
  Code,
  Columns2,
  Database,
  FileCode2,
  GitFork,
  Info,
  Layers,
  LayoutGrid,
  Package,
  Plus,
  Scale,
  ShieldCheck,
  Sliders,
  Star,
  Workflow,
  Wrench,
};
