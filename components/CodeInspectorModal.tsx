'use client';

import React, { useState } from 'react';
import { Code, Copy, Check, X, Download } from 'lucide-react';
import type { LibraryComponent } from '@/lib/library-types';

interface CodeInspectorModalProps {
  component: LibraryComponent;
  onClose: () => void;
}

type TabKey = 'connectors' | '3djson' | 'ugo' | 'svg' | '3d' | 'meta';

export default function CodeInspectorModal({ component, onClose }: CodeInspectorModalProps) {
  const [tab, setTab] = useState<TabKey>(
    component.has3dJson
      ? '3djson'
      : component.connectors?.length
      ? 'connectors'
      : component.ugoSvgContent
      ? 'ugo'
      : component.svgContent
      ? 'svg'
      : component.code3dContent
      ? '3d'
      : 'meta'
  );
  const [copied, setCopied] = useState(false);

  const activeText =
    tab === 'connectors'
      ? JSON.stringify(
          {
            version: 1,
            units: 'mm',
            componentCode: component.code,
            connectors: component.connectors ?? [],
          },
          null,
          2
        )
      : tab === '3djson'
      ? component.geometry3dContent ||
        (component.geometry3dJson
          ? JSON.stringify(component.geometry3dJson, null, 2)
          : '// Файл 3d.json отсутствует — можно описать геометрию в JSON и импортировать через Базу library.db')
      : tab === 'ugo'
      ? component.ugoSvgContent || '<!-- Файл ugo.svg (УГО по ГОСТ ЕСКД) отсутствует -->'
      : tab === 'svg'
      ? component.svgContent || '<!-- Файл 2d.svg отсутствует -->'
      : tab === '3d'
      ? component.code3dContent || '// Файл 3d.js отсутствует'
      : JSON.stringify(component.meta, null, 2);

  const activeFileName =
    tab === 'connectors'
      ? `${component.code}_connectors.json`
      : tab === '3djson'
      ? `${component.code}_3d.json`
      : tab === 'ugo'
      ? `${component.code}_ugo.svg`
      : tab === 'svg'
      ? `${component.code}.svg`
      : tab === '3d'
      ? `${component.code}_3d.js`
      : `${component.code}_meta.json`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback
    }
  };

  const handleDownload = () => {
    const blob = new Blob([activeText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="flex flex-col w-full max-w-3xl max-h-[85vh] bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2 min-w-0">
            <Code className="w-4 h-4 text-blue-600 shrink-0" />
            <span className="text-sm font-bold text-slate-900 font-mono truncate">
              {component.code}
            </span>
            <span className="text-xs text-slate-500 hidden sm:inline truncate">
              · {component.relativePath}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownload}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Скачать</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                copied
                  ? 'bg-emerald-600 text-white'
                  : 'bg-blue-600 hover:bg-blue-700 text-white'
              }`}
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Скопировано' : 'Копировать'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Переключатель файлов */}
        <div className="flex flex-wrap items-center gap-1 px-4 py-2 bg-slate-100 border-b border-slate-200">
          <button
            type="button"
            onClick={() => setTab('3djson')}
            className={`px-3 py-1 rounded-md text-xs font-mono font-medium transition-colors cursor-pointer ${
              tab === '3djson'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            3d.json
          </button>
          <button
            type="button"
            onClick={() => setTab('connectors')}
            className={`px-3 py-1 rounded-md text-xs font-mono font-medium transition-colors cursor-pointer ${
              tab === 'connectors'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            connectors.json ({component.connectors?.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setTab('ugo')}
            className={`px-3 py-1 rounded-md text-xs font-mono font-medium transition-colors cursor-pointer ${
              tab === 'ugo'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ugo.svg (ГОСТ ЕСКД)
          </button>
          <button
            type="button"
            onClick={() => setTab('svg')}
            className={`px-3 py-1 rounded-md text-xs font-mono font-medium transition-colors cursor-pointer ${
              tab === 'svg'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            2d.svg
          </button>
          <button
            type="button"
            onClick={() => setTab('3d')}
            className={`px-3 py-1 rounded-md text-xs font-mono font-medium transition-colors cursor-pointer ${
              tab === '3d'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            3d.js
          </button>
          <button
            type="button"
            onClick={() => setTab('meta')}
            className={`px-3 py-1 rounded-md text-xs font-mono font-medium transition-colors cursor-pointer ${
              tab === 'meta'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            meta.json
          </button>
        </div>

        <div className="flex-1 p-4 overflow-auto bg-slate-900 text-slate-100 text-xs font-mono leading-relaxed">
          <pre className="whitespace-pre">{activeText}</pre>
        </div>
      </div>
    </div>
  );
}
