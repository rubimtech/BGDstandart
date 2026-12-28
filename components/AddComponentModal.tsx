'use client';

import React, { useMemo, useState } from 'react';
import { FolderPlus, X, AlertCircle, Sparkles, ChevronDown, ChevronRight } from 'lucide-react';
import type { ComponentDomain, LibraryScanResult } from '@/lib/library-types';
import { createDefault3DJsonFromDimensions } from '@/lib/geometry3d-builder';
import {
  CATEGORY_PROFILES,
  DOMAIN_OPTIONS,
  RECOMMENDED_CATEGORY_PRESETS,
  inferDomainFromCategoryPath,
  isNonDinElectricalSubcategory,
  normalizeComponentDomain,
  parseCategoryPath,
} from '@/lib/category-profiles';

interface AddComponentModalProps {
  existingCategories: string[];
  onClose: () => void;
  onAdded: (newId: string, updated: LibraryScanResult) => void;
}

const STARTER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="36mm" height="85mm" viewBox="0 0 36 85">
  <rect x="0" y="0" width="36" height="85" rx="0.7" fill="#f8fafc" stroke="#334155" stroke-width="0.35" />
  <rect x="0.2" y="20" width="35.6" height="45" fill="#ffffff" stroke="#334155" stroke-width="0.35" />
  <circle cx="9" cy="7.2" r="3" fill="#cbd5e1" stroke="#334155" stroke-width="0.3" />
  <circle cx="27" cy="7.2" r="3" fill="#cbd5e1" stroke="#334155" stroke-width="0.3" />
  <circle cx="9" cy="77.8" r="3" fill="#cbd5e1" stroke="#334155" stroke-width="0.3" />
  <circle cx="27" cy="77.8" r="3" fill="#cbd5e1" stroke="#334155" stroke-width="0.3" />
  <text x="18" y="44" font-family="Arial, sans-serif" font-size="3.4" font-weight="bold" fill="#0f172a" text-anchor="middle">NEW 2P</text>
</svg>`;

const STARTER_UGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="60mm" height="80mm" viewBox="0 0 60 80">
  <g stroke="#0f172a" stroke-width="0.6" stroke-linecap="round" fill="none">
    <line x1="30" y1="6" x2="30" y2="26" />
    <line x1="30" y1="54" x2="30" y2="74" />
    <line x1="27.5" y1="23.5" x2="32.5" y2="28.5" />
    <line x1="32.5" y1="23.5" x2="27.5" y2="28.5" />
    <line x1="30" y1="54" x2="21.5" y2="29" />
  </g>
  <text x="36" y="40" font-family="Arial, sans-serif" font-size="4.6" font-weight="bold" fill="#0f172a">QF</text>
</svg>`;

export default function AddComponentModal({
  existingCategories,
  onClose,
  onAdded,
}: AddComponentModalProps) {
  const initialCategory = existingCategories[0] || 'Электрика / Щитовое оборудование';
  const initialDomain: ComponentDomain =
    inferDomainFromCategoryPath(parseCategoryPath(initialCategory)) || 'electrical';

  const [category, setCategory] = useState(initialCategory);
  const [domain, setDomain] = useState<ComponentDomain>(initialDomain);
  const [code, setCode] = useState('EKF_AD32_C16');
  const [title, setTitle] = useState('Дифавтомат EKF АД-32 C16');
  const [manufacturer, setManufacturer] = useState('EKF');
  const [material, setMaterial] = useState('');
  const [finish, setFinish] = useState('');
  const [dinRail, setDinRail] = useState(
    initialDomain === 'electrical' &&
      !isNonDinElectricalSubcategory(parseCategoryPath(initialCategory))
  );
  const [svgContent, setSvgContent] = useState(STARTER_SVG);
  const [ugoSvgContent, setUgoSvgContent] = useState(
    CATEGORY_PROFILES[initialDomain].supportsUgo ? STARTER_UGO_SVG : ''
  );
  const [showOptionalUgo, setShowOptionalUgo] = useState(false);
  const [geometry3dContent, setGeometry3dContent] = useState(() =>
    JSON.stringify(
      createDefault3DJsonFromDimensions(
        'EKF_AD32_C16',
        { width: 36, height: 85, depth: 67.5 },
        'АД-32 C16',
        'EKF'
      ),
      null,
      2
    )
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const categoryPath = useMemo(() => parseCategoryPath(category), [category]);
  const activeProfile = CATEGORY_PROFILES[domain] ?? CATEGORY_PROFILES.generic;
  const isNonDinSubcat =
    domain === 'electrical' && isNonDinElectricalSubcategory(categoryPath);
  const supportsDinModules = domain === 'electrical' && !isNonDinSubcat;

  const categorySuggestions = useMemo(() => {
    const merged = new Set<string>(existingCategories);
    for (const preset of RECOMMENDED_CATEGORY_PRESETS) {
      merged.add(preset.pathLabel);
    }
    return Array.from(merged);
  }, [existingCategories]);

  const handleDomainChange = (nextDomain: ComponentDomain) => {
    setDomain(nextDomain);
    const nextProfile = CATEGORY_PROFILES[nextDomain];
    if (!nextProfile.supportsUgo) {
      setShowOptionalUgo(false);
      if (ugoSvgContent === STARTER_UGO_SVG) {
        setUgoSvgContent('');
      }
    } else if (!ugoSvgContent.trim()) {
      setUgoSvgContent(STARTER_UGO_SVG);
    }
    if (nextDomain !== 'electrical') {
      setDinRail(false);
    } else {
      setDinRail(!isNonDinElectricalSubcategory(categoryPath));
    }
  };

  const handleCategoryChange = (nextCategory: string) => {
    setCategory(nextCategory);
    const parsed = parseCategoryPath(nextCategory, '');
    const inferred = inferDomainFromCategoryPath(parsed);
    if (inferred) {
      setDomain(inferred);
      const nextProfile = CATEGORY_PROFILES[inferred];
      if (!nextProfile.supportsUgo && ugoSvgContent === STARTER_UGO_SVG) {
        setUgoSvgContent('');
      }
      setDinRail(inferred === 'electrical' && !isNonDinElectricalSubcategory(parsed));
    } else if (domain === 'electrical') {
      setDinRail(!isNonDinElectricalSubcategory(parsed));
    }
  };

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: '2d' | 'ugo' | '3djson'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    if (target === '2d') {
      setSvgContent(text);
      if (!code.trim()) {
        setCode(file.name.replace(/\.svg$/i, ''));
      }
    } else if (target === 'ugo') {
      setUgoSvgContent(text);
    } else {
      setGeometry3dContent(text);
    }
  };

  const handleGenerateStarter3DJson = () => {
    const widthMatch = svgContent.match(/\bwidth=["']([\d.]+)/i);
    const heightMatch = svgContent.match(/\bheight=["']([\d.]+)/i);
    const w = widthMatch ? parseFloat(widthMatch[1]) || 36 : 36;
    const h = heightMatch ? parseFloat(heightMatch[1]) || 85 : 85;
    const spec = createDefault3DJsonFromDimensions(
      code.trim() || 'NEW_COMPONENT',
      { width: w, height: h, depth: 67.5 },
      title.trim() || code.trim(),
      manufacturer.trim() || undefined
    );
    setGeometry3dContent(JSON.stringify(spec, null, 2));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (
      !category.trim() ||
      !code.trim() ||
      (!svgContent.trim() && !ugoSvgContent.trim() && !geometry3dContent.trim())
    ) {
      setError(
        'Заполните категорию, код компонента и хотя бы одно представление (2d.svg, ugo.svg или 3d.json).'
      );
      return;
    }

    const effectiveUgo =
      activeProfile.supportsUgo || showOptionalUgo ? ugoSvgContent.trim() : '';

    setSubmitting(true);
    try {
      const res = await fetch('/api/library', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: category.trim(),
          code: code.trim(),
          svgContent: svgContent.trim(),
          ugoSvgContent: effectiveUgo,
          geometry3dContent: geometry3dContent.trim() || undefined,
          meta: {
            title: title.trim() || code.trim(),
            manufacturer: manufacturer.trim() || undefined,
            domain,
            dinRail: supportsDinModules ? dinRail : false,
            mounting: activeProfile.defaultMounting,
            material: material.trim() || undefined,
            finish: finish.trim() || undefined,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Ошибка сохранения');
      }
      onAdded(data.id, data.library);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить компонент');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="flex flex-col w-full max-w-2xl max-h-[90vh] bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2">
            <FolderPlus className="w-4 h-4 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Добавить компонент в library.db и /library
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600 leading-relaxed">
            Компонент сохраняется в SQLite базу{' '}
            <span className="font-mono text-slate-800">library.db</span> и синхронизируется в папку{' '}
            <span className="font-mono text-slate-800">
              /library/{categoryPath.join('/')}/{code.trim() || '<КОД>'}/
            </span>
            . Вложенные подкатегории задаются через <span className="font-mono text-slate-800">/</span>.
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Профиль категории (адаптация просмотрщика)
              </label>
              <select
                value={domain}
                onChange={(e) => {
                  const next = normalizeComponentDomain(e.target.value) ?? 'generic';
                  handleDomainChange(next);
                }}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              >
                {DOMAIN_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500 mt-1">
                {DOMAIN_OPTIONS.find((o) => o.id === domain)?.description}
                {isNonDinSubcat
                  ? ' · Подкатегория определена как не-DIN (розетки/выключатели/освещение).'
                  : ''}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Категория / подкатегория (через «/»)
              </label>
              <input
                type="text"
                list="library-categories-list"
                value={category}
                onChange={(e) => handleCategoryChange(e.target.value)}
                placeholder="Электрика / Электроустановочное оборудование"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              />
              <datalist id="library-categories-list">
                {categorySuggestions.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Код компонента (имя папки)
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Наименование (meta.json)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Производитель / бренд
              </label>
              <input
                type="text"
                value={manufacturer}
                onChange={(e) => setManufacturer(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              />
            </div>

            {(domain === 'furniture' || domain === 'architecture' || domain === 'generic') && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Материал
                  </label>
                  <input
                    type="text"
                    value={material}
                    onChange={(e) => setMaterial(e.target.value)}
                    placeholder="ЛДСП / Массив / Металл"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Отделка / цвет
                  </label>
                  <input
                    type="text"
                    value={finish}
                    onChange={(e) => setFinish(e.target.value)}
                    placeholder="Дуб натуральный / RAL 9003"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
              </>
            )}

            {supportsDinModules && (
              <div className="sm:col-span-2">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={dinRail}
                    onChange={(e) => setDinRail(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Щитовой аппарат на DIN-рейку 35 мм (авторасчёт модулей 18 мм)</span>
                </label>
              </div>
            )}
          </div>

          {activeProfile.supportsUgo ? (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  {activeProfile.viewUgoLabel} (<span className="font-mono">ugo.svg</span>)
                </label>
                <label className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer">
                  Загрузить .svg
                  <input
                    type="file"
                    accept=".svg,image/svg+xml"
                    onChange={(e) => handleFileUpload(e, 'ugo')}
                    className="hidden"
                  />
                </label>
              </div>
              <textarea
                value={ugoSvgContent}
                onChange={(e) => setUgoSvgContent(e.target.value)}
                rows={4}
                className="w-full p-3 text-xs font-mono bg-slate-900 text-slate-100 rounded-lg border border-slate-300 focus:outline-none focus:border-blue-500"
              />
            </div>
          ) : (
            <div className="border border-slate-200 rounded-lg bg-slate-50/70">
              <button
                type="button"
                onClick={() => setShowOptionalUgo((v) => !v)}
                className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  {showOptionalUgo ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" />
                  )}
                  <span>УГО схемное обозначение для категории «{activeProfile.shortLabel}» не используется</span>
                </span>
                <span className="text-[11px] text-blue-600">
                  {showOptionalUgo ? 'Скрыть' : 'Добавить вручную'}
                </span>
              </button>
              {showOptionalUgo && (
                <div className="px-3 pb-3 space-y-1.5 border-t border-slate-200/80 pt-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-500 font-mono">ugo.svg (необязательно)</span>
                    <label className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer">
                      Загрузить .svg
                      <input
                        type="file"
                        accept=".svg,image/svg+xml"
                        onChange={(e) => handleFileUpload(e, 'ugo')}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <textarea
                    value={ugoSvgContent}
                    onChange={(e) => setUgoSvgContent(e.target.value)}
                    rows={3}
                    placeholder="<svg ...>...</svg>"
                    className="w-full p-2.5 text-xs font-mono bg-slate-900 text-slate-100 rounded-lg border border-slate-300 focus:outline-none focus:border-blue-500"
                  />
                </div>
              )}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-700">
                {activeProfile.view2dLabel} (<span className="font-mono">2d.svg</span>)
              </label>
              <label className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer">
                Загрузить .svg
                <input
                  type="file"
                  accept=".svg,image/svg+xml"
                  onChange={(e) => handleFileUpload(e, '2d')}
                  className="hidden"
                />
              </label>
            </div>
            <textarea
              value={svgContent}
              onChange={(e) => setSvgContent(e.target.value)}
              rows={4}
              className="w-full p-3 text-xs font-mono bg-slate-900 text-slate-100 rounded-lg border border-slate-300 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="text-xs font-semibold text-slate-700">
                3D геометрия в JSON (<span className="font-mono">3d.json</span>, в мм)
              </label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleGenerateStarter3DJson}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Из размеров SVG</span>
                </button>
                <label className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer">
                  Загрузить .json
                  <input
                    type="file"
                    accept=".json,application/json"
                    onChange={(e) => handleFileUpload(e, '3djson')}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
            <textarea
              value={geometry3dContent}
              onChange={(e) => setGeometry3dContent(e.target.value)}
              rows={5}
              className="w-full p-3 text-xs font-mono bg-slate-900 text-slate-100 rounded-lg border border-slate-300 focus:outline-none focus:border-blue-500"
            />
          </div>

          {error && (
            <div className="flex items-center gap-2 p-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Сохранение...' : 'Сохранить в library.db'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
