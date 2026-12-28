'use client';

import React from 'react';
import { Box, Eye, Scale, Trash2, X } from 'lucide-react';
import type { LibraryComponent } from '@/lib/library-types';
import { resolveComponentCapabilities } from '@/lib/category-profiles';

interface CompareModalProps {
  components: LibraryComponent[];
  onRemove: (id: string) => void;
  onClear: () => void;
  onOpenComponent: (comp: LibraryComponent) => void;
  onClose: () => void;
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
  return out
    .replace(/\bwidth=["'][^"']*["']/i, 'width="100%"')
    .replace(/\bheight=["'][^"']*["']/i, 'height="100%"');
}

export default function CompareModal({
  components,
  onRemove,
  onClear,
  onOpenComponent,
  onClose,
}: CompareModalProps) {
  const rows: Array<{
    label: string;
    render: (c: LibraryComponent) => string;
    mono?: boolean;
  }> = [
    {
      label: 'Категория',
      render: (c) => c.categoryPath.join(' / '),
    },
    {
      label: 'Профиль',
      render: (c) => resolveComponentCapabilities(c).profile.label,
    },
    {
      label: 'Revit Category',
      render: (c) => resolveComponentCapabilities(c).profile.revitCategoryHint,
      mono: true,
    },
    {
      label: 'Производитель',
      render: (c) => c.meta.manufacturer || '—',
    },
    {
      label: 'Ширина × Высота × Глубина',
      render: (c) =>
        c.meta.dimensionsMm
          ? `${c.meta.dimensionsMm.width} × ${c.meta.dimensionsMm.height} × ${c.meta.dimensionsMm.depth} мм`
          : '—',
      mono: true,
    },
    {
      label: 'Модулей DIN',
      render: (c) => {
        const caps = resolveComponentCapabilities(c);
        return caps.supportsDinModules && c.meta.modules ? String(c.meta.modules) : '—';
      },
      mono: true,
    },
    {
      label: 'Номинал / Мощность / IP',
      render: (c) => {
        const parts = [c.meta.ratedCurrent, c.meta.voltage, c.meta.powerW, c.meta.ipRating].filter(
          Boolean
        );
        return parts.length > 0 ? parts.join(' · ') : '—';
      },
      mono: true,
    },
    {
      label: 'Материал / Отделка',
      render: (c) => {
        const parts = [c.meta.material, c.meta.finish].filter(Boolean);
        return parts.length > 0 ? parts.join(' · ') : '—';
      },
    },
    {
      label: 'Монтаж',
      render: (c) =>
        c.meta.mounting || resolveComponentCapabilities(c).profile.defaultMounting,
    },
    {
      label: 'Точки подключения',
      render: (c) => {
        const caps = resolveComponentCapabilities(c);
        return caps.supportsConnectors ? String(c.connectors.length) : 'Не применимо';
      },
      mono: true,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="flex flex-col w-full max-w-5xl max-h-[90vh] bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-indigo-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Сравнение BIM-компонентов ({components.length})
            </h3>
          </div>
          <div className="flex items-center gap-2">
            {components.length > 0 && (
              <button
                type="button"
                onClick={onClear}
                className="px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
              >
                Очистить список
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-5">
          {components.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              Список сравнения пуст. Отметьте до 3 компонентов в витрине или паспорте BIM.
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="w-44 py-3 pr-4 align-top text-xs font-semibold text-slate-400">
                    Параметр
                  </th>
                  {components.map((comp) => {
                    const thumb = comp.svgContent
                      ? normalizeThumbSvg(comp.svgContent)
                      : comp.ugoSvgContent
                      ? normalizeThumbSvg(comp.ugoSvgContent)
                      : null;
                    return (
                      <th key={comp.id} className="min-w-[210px] py-3 px-3 align-top">
                        <div className="flex flex-col gap-2">
                          <div className="relative h-28 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-center p-3 overflow-hidden">
                            {thumb ? (
                              <div
                                className="w-full h-full flex items-center justify-center [&_svg]:max-w-full [&_svg]:max-h-full [&_svg]:w-auto [&_svg]:h-auto"
                                dangerouslySetInnerHTML={{ __html: thumb }}
                              />
                            ) : (
                              <Box className="w-8 h-8 text-slate-400" />
                            )}
                            <button
                              type="button"
                              onClick={() => onRemove(comp.id)}
                              title="Убрать из сравнения"
                              className="absolute top-1.5 right-1.5 p-1 rounded-md bg-white border border-slate-200 text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                          <div>
                            <div className="font-mono text-xs font-bold text-slate-900 truncate">
                              {comp.code}
                            </div>
                            <div className="text-[11px] font-normal text-slate-600 line-clamp-2">
                              {comp.meta.title || comp.code}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onOpenComponent(comp);
                              onClose();
                            }}
                            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Открыть во вьювере</span>
                          </button>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {rows.map((row) => (
                  <tr key={row.label} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-4 font-medium text-slate-500">{row.label}</td>
                    {components.map((comp) => (
                      <td
                        key={comp.id}
                        className={`py-2.5 px-3 text-slate-900 ${
                          row.mono ? 'font-mono tabular-nums' : ''
                        }`}
                      >
                        {row.render(comp)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
