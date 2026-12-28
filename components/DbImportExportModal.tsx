'use client';

import React, { useState } from 'react';
import {
  Database,
  Download,
  Upload,
  FileJson,
  FileCode2,
  X,
  CheckCircle2,
  AlertCircle,
  HardDrive,
  RefreshCw,
  Package,
  Copy,
  Check,
  Terminal,
  KeyRound,
  ArrowLeftRight,
} from 'lucide-react';
import type { LibraryComponent, LibraryScanResult, LibraryStorageInfo } from '@/lib/library-types';
import type { RevitSyncLogEntry } from '@/lib/library-db';

interface DbImportExportModalProps {
  storageInfo?: LibraryStorageInfo;
  selectedComponent: LibraryComponent | null;
  rubimExportQuery?: string;
  onClose: () => void;
  onLibraryUpdated: (updated: LibraryScanResult) => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`;
}

export default function DbImportExportModal({
  storageInfo,
  selectedComponent,
  rubimExportQuery,
  onClose,
  onLibraryUpdated,
}: DbImportExportModalProps) {
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedMcp, setCopiedMcp] = useState(false);
  const [copiedSyncUrl, setCopiedSyncUrl] = useState(false);
  const [syncLogs, setSyncLogs] = useState<RevitSyncLogEntry[]>([]);
  const [loadingSyncLogs, setLoadingSyncLogs] = useState(false);

  const loadSyncLogs = React.useCallback(async () => {
    setLoadingSyncLogs(true);
    try {
      const res = await fetch('/api/library/sync-from-revit?limit=8', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { logs?: RevitSyncLogEntry[] };
      if (Array.isArray(data.logs)) setSyncLogs(data.logs);
    } catch {
      // ignore network error in modal
    } finally {
      setLoadingSyncLogs(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    fetch('/api/library/sync-from-revit?limit=8', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { logs?: RevitSyncLogEntry[] } | null) => {
        if (active && data && Array.isArray(data.logs)) {
          setSyncLogs(data.logs);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleCopyMcp = async () => {
    const url =
      typeof window !== 'undefined' ? `${window.location.origin}/api/mcp` : '/api/mcp';
    try {
      await navigator.clipboard.writeText(url);
      setCopiedMcp(true);
      setTimeout(() => setCopiedMcp(false), 2000);
    } catch {
      setStatusMsg({ type: 'ok', text: `Адрес MCP-сервера: ${url}` });
    }
  };

  const handleCopySyncUrl = async () => {
    const url =
      typeof window !== 'undefined'
        ? `${window.location.origin}/api/library/sync-from-revit`
        : '/api/library/sync-from-revit';
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSyncUrl(true);
      setTimeout(() => setCopiedSyncUrl(false), 2000);
    } catch {
      setStatusMsg({ type: 'ok', text: `Эндпоинт обратной синхронизации: ${url}` });
    }
  };

  const handleUploadFile = async (
    file: File | undefined,
    kind: 'db' | 'json' | '2d.svg' | 'ugo.svg' | '3d.json' | '3d.js' | 'connectors.json' | 'meta.json'
  ) => {
    if (!file) return;
    setBusyAction(kind);
    setStatusMsg(null);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('kind', kind);
      form.append('mode', importMode);
      if (selectedComponent && kind !== 'db' && kind !== 'json') {
        form.append('componentId', selectedComponent.id);
      }

      const res = await fetch('/api/library/import', {
        method: 'POST',
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Ошибка импорта файла');
      }
      if (data.library) {
        onLibraryUpdated(data.library);
      }
      setStatusMsg({
        type: 'ok',
        text:
          kind === 'db'
            ? `База library.db заменена (${data.importedCount} компонентов).`
            : kind === 'json'
            ? `Импортировано компонентов из JSON: ${data.importedCount}.`
            : `Файл ${kind} для ${selectedComponent?.code} сохранён в library.db.`,
      });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Не удалось импортировать файл',
      });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="flex flex-col w-full max-w-2xl max-h-[90vh] bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
        {/* Заголовок */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2.5 min-w-0">
            <Database className="w-4 h-4 text-blue-600 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 truncate">
                База данных SQLite (<span className="font-mono">library.db</span>) — Импорт и Экспорт
              </h3>
              <p className="text-[11px] text-slate-500">
                Хранение SVG (2D и УГО), 3D (JSON + JS), метаданных и коннекторов в единой БД
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Метрики БД */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <div className="text-[11px] text-slate-500 flex items-center gap-1">
                <HardDrive className="w-3 h-3" />
                <span>Размер БД</span>
              </div>
              <div className="text-sm font-bold font-mono text-slate-900 mt-0.5 tabular-nums">
                {formatBytes(storageInfo?.dbSizeBytes ?? 0)}
              </div>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <div className="text-[11px] text-slate-500">Компонентов</div>
              <div className="text-sm font-bold font-mono text-slate-900 mt-0.5 tabular-nums">
                {storageInfo?.totalComponents ?? 0}
              </div>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <div className="text-[11px] text-slate-500">3D JSON</div>
              <div className="text-sm font-bold font-mono text-emerald-700 mt-0.5 tabular-nums">
                {storageInfo?.with3dJsonCount ?? 0} / {storageInfo?.totalComponents ?? 0}
              </div>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <div className="text-[11px] text-slate-500">Коннекторов</div>
              <div className="text-sm font-bold font-mono text-blue-700 mt-0.5 tabular-nums">
                {storageInfo?.totalConnectors ?? 0}
              </div>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl col-span-2 sm:col-span-1">
              <div className="text-[11px] text-slate-500">Схем ГОСТ</div>
              <div className="text-sm font-bold font-mono text-violet-700 mt-0.5 tabular-nums">
                {storageInfo?.totalSchemes ?? 0}
              </div>
            </div>
          </div>

          {/* Статус операции */}
          {statusMsg && (
            <div
              className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-medium ${
                statusMsg.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {statusMsg.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{statusMsg.text}</span>
            </div>
          )}

          {/* Экспорт */}
          <section className="space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Экспорт из library.db
            </h4>

            {/* Пакет .rubim для плагинов Revit и Archicad (ZIP с упрощением >= 0.85 мм) */}
            <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                  <Package className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Пакет .rubim для Revit и Archicad (ZIP, упрощение ≥ 0.85 мм)</span>
                </div>
              </div>
              <p className="text-[11px] text-amber-900/90 leading-relaxed">
                Содержит <span className="font-mono">manifest.json</span>,{' '}
                <span className="font-mono">revit/3d.revit.json</span>,{' '}
                <span className="font-mono">revit/*_FamilyBuilder.cs</span>,{' '}
                <span className="font-mono">archicad/*.gdl</span> и{' '}
                <span className="font-mono">archicad/*.xml</span> (для <span className="font-mono">LP_XMLConverter</span>).
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {selectedComponent ? (
                  <a
                    href={`/api/library/export?format=rubim&id=${encodeURIComponent(selectedComponent.id)}${
                      rubimExportQuery ? `&${rubimExportQuery}` : ''
                    }`}
                    download={`${selectedComponent.code}.rubim`}
                    className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white transition-colors whitespace-nowrap"
                  >
                    <Package className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Скачать {selectedComponent.code}.rubim</span>
                  </a>
                ) : (
                  <div className="flex items-center justify-center px-3 py-2 rounded-lg text-xs text-amber-800/70 bg-white/60 border border-amber-200">
                    Выберите компонент для выгрузки .rubim
                  </div>
                )}
                <a
                  href="/api/library/export?format=rubim-all"
                  download="rubim-library.rubim"
                  className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-white border border-amber-300 hover:bg-amber-100 text-amber-950 transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span>Вся библиотека (rubim-library.rubim)</span>
                </a>
              </div>
              {selectedComponent && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <a
                    href={`/api/library/export?format=revit-cs&id=${encodeURIComponent(selectedComponent.id)}${
                      rubimExportQuery ? `&${rubimExportQuery}` : ''
                    }`}
                    download={`${selectedComponent.code}_FamilyBuilder.cs`}
                    className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-semibold bg-white border border-amber-200 hover:bg-amber-100 text-slate-800 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3 h-3 text-blue-600 shrink-0" />
                    <span className="truncate">{selectedComponent.code}_FamilyBuilder.cs</span>
                  </a>
                  <a
                    href={`/api/library/export?format=gdl&id=${encodeURIComponent(selectedComponent.id)}${
                      rubimExportQuery ? `&${rubimExportQuery}` : ''
                    }`}
                    download={`${selectedComponent.code}.gdl`}
                    className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-semibold bg-white border border-amber-200 hover:bg-amber-100 text-slate-800 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3 h-3 text-emerald-600 shrink-0" />
                    <span className="truncate">{selectedComponent.code}.gdl</span>
                  </a>
                  <a
                    href={`/api/library/export?format=gdl-xml&id=${encodeURIComponent(selectedComponent.id)}${
                      rubimExportQuery ? `&${rubimExportQuery}` : ''
                    }`}
                    download={`${selectedComponent.code}.xml`}
                    className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-semibold bg-white border border-amber-200 hover:bg-amber-100 text-slate-800 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3 h-3 text-violet-600 shrink-0" />
                    <span className="truncate">{selectedComponent.code}.xml</span>
                  </a>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <a
                  href="/api/plugin/revit"
                  download="RuBIM.RevitPlugin-Nice3point.zip"
                  className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-amber-950 hover:bg-slate-900 text-white transition-colors whitespace-nowrap"
                >
                  <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Плагин Revit (Nice3point 2022–2026)</span>
                </a>
                <a
                  href="/api/library/export?format=shared-params"
                  download="RuBIM_SharedParameters.txt"
                  className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-white border border-amber-300 hover:bg-amber-100 text-amber-950 transition-colors whitespace-nowrap"
                >
                  <KeyRound className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span className="truncate">Скачать ФОП Revit (.txt)</span>
                </a>
              </div>
            </div>

            {/* MCP-сервер (JSON-RPC 2.0 / Streamable HTTP) */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span>MCP-сервер (JSON-RPC 2.0 / Streamable HTTP)</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Эндпоинт для ИИ-агентов:{' '}
                  <span className="font-mono font-semibold text-slate-800">POST /api/mcp</span>{' '}
                  (8 инструментов: библиотека, Revit ≥ 0.85 мм, Flex, ФОП, CAD, коннекторы, reverse-sync)
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyMcp}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-white border border-slate-200 hover:bg-slate-100 text-slate-800 transition-colors cursor-pointer shrink-0"
              >
                {copiedMcp ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700">Скопировано</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-slate-500" />
                    <span>Копировать URL</span>
                  </>
                )}
              </button>
            </div>

            {/* Обратная синхронизация из Revit → RuBIM */}
            <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                    <ArrowLeftRight className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>Обратная синхронизация из Revit → library.db</span>
                  </div>
                  <p className="text-[11px] text-emerald-900/80 mt-0.5">
                    Кнопка плагина <span className="font-semibold">«В сервер RuBIM»</span> →{' '}
                    <span className="font-mono font-semibold">POST /api/library/sync-from-revit</span>
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={loadSyncLogs}
                    disabled={loadingSyncLogs}
                    className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold bg-white border border-emerald-200 hover:bg-emerald-100 text-emerald-900 transition-colors cursor-pointer"
                    title="Обновить журнал синхронизации"
                  >
                    <RefreshCw className={`w-3 h-3 ${loadingSyncLogs ? 'animate-spin' : ''}`} />
                    <span>Обновить</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopySyncUrl}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-white border border-emerald-200 hover:bg-emerald-100 text-emerald-900 transition-colors cursor-pointer"
                  >
                    {copiedSyncUrl ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Скопировано</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-emerald-700" />
                        <span>URL API</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {syncLogs.length > 0 ? (
                <div className="space-y-1.5 pt-1 max-h-32 overflow-y-auto pr-1">
                  {syncLogs.map((log) => (
                    <div
                      key={log.id}
                      className="px-2.5 py-1.5 rounded-lg bg-white/90 border border-emerald-200/80 text-[11px]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`px-1.5 py-0.5 rounded font-semibold text-[10px] ${
                              log.action === 'created'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {log.action === 'created' ? 'Создано' : 'Обновлено'}
                          </span>
                          <span className="font-mono font-bold text-slate-900 truncate">
                            {log.componentCode}
                          </span>
                          <span className="text-slate-400 font-mono text-[10px]">
                            ({log.geometryMode})
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-500 shrink-0 tabular-nums">
                          {new Date(log.syncedAt).toLocaleString('ru-RU')}
                        </span>
                      </div>
                      {log.changes.length > 0 && (
                        <div className="text-slate-600 mt-0.5 truncate" title={log.changes.join('; ')}>
                          {log.changes.join(' · ')}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-emerald-900/70">
                  Обратных синхронизаций из Revit пока не зафиксировано — используйте кнопку «В сервер RuBIM» на ленте Revit.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <a
                href="/api/library/export?format=db"
                download="library.db"
                className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Скачать library.db</span>
              </a>

              <a
                href="/api/library/export?format=json"
                download="rubim-library.json"
                className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap"
              >
                <FileJson className="w-3.5 h-3.5" />
                <span>Экспорт всей БД (JSON)</span>
              </a>

              {selectedComponent && (
                <a
                  href={`/api/library/export?format=component&id=${encodeURIComponent(selectedComponent.id)}`}
                  download={`${selectedComponent.code}.component.json`}
                  className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold bg-white border border-slate-200 hover:bg-slate-100 text-slate-800 transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-blue-600" />
                  <span className="truncate">{selectedComponent.code}.json</span>
                </a>
              )}
            </div>
          </section>

          {/* Импорт в БД */}
          <section className="space-y-3 pt-2 border-t border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Импорт в library.db
              </h4>
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 border border-slate-200 rounded-lg text-[11px]">
                <button
                  type="button"
                  onClick={() => setImportMode('merge')}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                    importMode === 'merge'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Дополнить / обновить
                </button>
                <button
                  type="button"
                  onClick={() => setImportMode('replace')}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                    importMode === 'replace'
                      ? 'bg-red-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Заменить полностью
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 hover:border-blue-400 text-xs font-semibold text-slate-800 cursor-pointer transition-colors">
                {busyAction === 'db' ? (
                  <RefreshCw className="w-4 h-4 animate-spin text-blue-600" />
                ) : (
                  <Upload className="w-4 h-4 text-blue-600" />
                )}
                <span>Загрузить файл SQLite (.db / .sqlite)</span>
                <input
                  type="file"
                  accept=".db,.sqlite,.sqlite3"
                  className="hidden"
                  onChange={(e) => {
                    handleUploadFile(e.target.files?.[0], 'db');
                    e.target.value = '';
                  }}
                />
              </label>

              <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 hover:border-blue-400 text-xs font-semibold text-slate-800 cursor-pointer transition-colors">
                {busyAction === 'json' ? (
                  <RefreshCw className="w-4 h-4 animate-spin text-blue-600" />
                ) : (
                  <FileJson className="w-4 h-4 text-emerald-600" />
                )}
                <span>Импорт библиотеки / компонента (.json)</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => {
                    handleUploadFile(e.target.files?.[0], 'json');
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </section>

          {/* Обновление отдельных файлов выбранного компонента прямо в library.db */}
          {selectedComponent && (
            <section className="space-y-2.5 pt-2 border-t border-slate-200">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Заменить файл компонента{' '}
                <span className="font-mono text-slate-800 normal-case">
                  {selectedComponent.code}
                </span>{' '}
                в library.db
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(
                  [
                    { kind: '2d.svg', label: '2d.svg', accept: '.svg' },
                    { kind: 'ugo.svg', label: 'ugo.svg (ГОСТ)', accept: '.svg' },
                    { kind: '3d.json', label: '3d.json (геометрия)', accept: '.json' },
                    { kind: '3d.js', label: '3d.js (скрипт)', accept: '.js' },
                    { kind: 'connectors.json', label: 'connectors.json', accept: '.json' },
                    { kind: 'meta.json', label: 'meta.json', accept: '.json' },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.kind}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-mono text-slate-700 cursor-pointer transition-colors"
                  >
                    {busyAction === item.kind ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin text-blue-600 shrink-0" />
                    ) : (
                      <FileCode2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    )}
                    <span className="truncate">{item.label}</span>
                    <input
                      type="file"
                      accept={item.accept}
                      className="hidden"
                      onChange={(e) => {
                        handleUploadFile(e.target.files?.[0], item.kind);
                        e.target.value = '';
                      }}
                    />
                  </label>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
