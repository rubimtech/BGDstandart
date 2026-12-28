'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Globe,
  Play,
  Plug,
  Plus,
  RefreshCw,
  Server,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import type { ExternalMcpServerConfig } from '@/lib/ai-copilot-types';

interface McpHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  servers: ExternalMcpServerConfig[];
  onChangeServers: (next: ExternalMcpServerConfig[]) => void;
}

const RUBIM_BUILTIN_TOOLS = [
  {
    name: 'list_components',
    summary: 'Каталог моделей библиотеки (/library + SQLite) с доменом, габаритами и портами.',
  },
  {
    name: 'get_component',
    summary: 'Полный паспорт компонента: meta.json, connectors.json, 3d.json, 2d.svg и ugo.svg.',
  },
  {
    name: 'inspect_revit_sanitization',
    summary: 'Диагностика рёбер < 0.85 мм под Revit ShortCurveTolerance и очищенный 3d.json.',
  },
  {
    name: 'flex_component_preview',
    summary: 'Параметрический пересчёт габаритов и коннекторов без записи в БД.',
  },
  {
    name: 'upsert_connectors',
    summary: 'Обновление коннекторов и inwardOffsetMm в SQLite и слое layer_connectors.',
  },
  {
    name: 'convert_cad_to_rubim',
    summary: 'Конвертация STEP, IGES, BREP, DXF, OBJ, STL, GLB, SVG в формат RuBIM.',
  },
  {
    name: 'get_revit_shared_parameters',
    summary: 'Генерация ФОП (Shared Parameters TXT) с детерминированными UUIDv5 GUID.',
  },
  {
    name: 'sync_from_revit',
    summary: 'Обратная синхронизация семейств из Revit в библиотеку RuBIM.',
  },
];

export default function McpHubModal({
  isOpen,
  onClose,
  servers,
  onChangeServers,
}: McpHubModalProps) {
  const [activeTab, setActiveTab] = useState<'clients' | 'rubim-server'>('clients');
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newAuthHeader, setNewAuthHeader] = useState('Authorization');
  const [newAuthToken, setNewAuthToken] = useState('');
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [testToolState, setTestToolState] = useState<{
    serverId: string;
    toolName: string;
    argsJson: string;
    running: boolean;
    output: string | null;
    error: string | null;
  } | null>(null);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [selfTestRunning, setSelfTestRunning] = useState(false);
  const [selfTestResult, setSelfTestResult] = useState<string | null>(null);
  const [selfTestError, setSelfTestError] = useState<string | null>(null);

  const origin = useMemo(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return window.location.origin;
    }
    return 'http://localhost:3000';
  }, []);

  const mcpEndpoint = `${origin}/api/mcp`;

  const claudeConfigSnippet = useMemo(
    () =>
      JSON.stringify(
        {
          mcpServers: {
            rubim: {
              type: 'http',
              url: mcpEndpoint,
            },
          },
        },
        null,
        2
      ),
    [mcpEndpoint]
  );

  const cursorConfigSnippet = useMemo(
    () =>
      JSON.stringify(
        {
          mcpServers: {
            'rubim-bim-bridge': {
              url: mcpEndpoint,
              headers: {
                'Content-Type': 'application/json',
              },
            },
          },
        },
        null,
        2
      ),
    [mcpEndpoint]
  );

  if (!isOpen) return null;

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDiscoverServer = async (target: ExternalMcpServerConfig) => {
    setSyncingId(target.id);
    try {
      const res = await fetch('/api/mcp/external', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'discover',
          server: target,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onChangeServers(
          servers.map((s) =>
            s.id === target.id
              ? {
                  ...s,
                  status: 'error',
                  lastError: data.error || `HTTP ${res.status}`,
                }
              : s
          )
        );
        return;
      }
      onChangeServers(
        servers.map((s) =>
          s.id === target.id
            ? {
                ...s,
                status: 'connected',
                lastError: undefined,
                lastSyncedAt: new Date().toISOString(),
                tools: Array.isArray(data.tools) ? data.tools : [],
                serverTitle: data.serverInfo?.title || data.serverInfo?.name || s.name,
                protocolVersion: data.protocolVersion,
              }
            : s
        )
      );
    } catch (err) {
      onChangeServers(
        servers.map((s) =>
          s.id === target.id
            ? {
                ...s,
                status: 'error',
                lastError: err instanceof Error ? err.message : 'Сбой подключения',
              }
            : s
        )
      );
    } finally {
      setSyncingId(null);
    }
  };

  const handleAddServer = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUrl = newUrl.trim();
    if (!trimmedUrl) return;
    let derivedName = newName.trim();
    if (!derivedName) {
      try {
        derivedName = new URL(trimmedUrl).hostname;
      } catch {
        derivedName = 'MCP-сервер';
      }
    }

    const created: ExternalMcpServerConfig = {
      id: `mcp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: derivedName,
      url: trimmedUrl,
      authHeaderName: newAuthToken.trim() ? newAuthHeader.trim() || 'Authorization' : undefined,
      authToken: newAuthToken.trim() || undefined,
      enabled: true,
      tools: [],
      status: 'idle',
    };

    const nextList = [...servers, created];
    onChangeServers(nextList);
    setNewName('');
    setNewUrl('');
    setNewAuthToken('');

    // Автоматически выполняем discover для добавленного сервера
    setSyncingId(created.id);
    try {
      const res = await fetch('/api/mcp/external', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'discover',
          server: created,
        }),
      });
      const data = await res.json();
      onChangeServers(
        nextList.map((s) =>
          s.id === created.id
            ? res.ok
              ? {
                  ...s,
                  status: 'connected',
                  lastError: undefined,
                  lastSyncedAt: new Date().toISOString(),
                  tools: Array.isArray(data.tools) ? data.tools : [],
                  serverTitle: data.serverInfo?.title || data.serverInfo?.name || s.name,
                  protocolVersion: data.protocolVersion,
                }
              : {
                  ...s,
                  status: 'error',
                  lastError: data.error || `HTTP ${res.status}`,
                }
            : s
        )
      );
    } catch (err) {
      onChangeServers(
        nextList.map((s) =>
          s.id === created.id
            ? {
                ...s,
                status: 'error',
                lastError: err instanceof Error ? err.message : 'Сбой подключения',
              }
            : s
        )
      );
    } finally {
      setSyncingId(null);
    }
  };

  const handleRunExternalToolTest = async () => {
    if (!testToolState) return;
    const srv = servers.find((s) => s.id === testToolState.serverId);
    if (!srv) return;
    setTestToolState({ ...testToolState, running: true, output: null, error: null });
    try {
      let parsedArgs: Record<string, unknown> = {};
      if (testToolState.argsJson.trim()) {
        parsedArgs = JSON.parse(testToolState.argsJson) as Record<string, unknown>;
      }
      const res = await fetch('/api/mcp/external', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'call',
          server: srv,
          toolName: testToolState.toolName,
          arguments: parsedArgs,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTestToolState((prev) =>
          prev ? { ...prev, running: false, error: data.error || `HTTP ${res.status}` } : null
        );
        return;
      }
      setTestToolState((prev) =>
        prev
          ? {
              ...prev,
              running: false,
              output: JSON.stringify(data.result, null, 2),
            }
          : null
      );
    } catch (err) {
      setTestToolState((prev) =>
        prev
          ? {
              ...prev,
              running: false,
              error: err instanceof Error ? err.message : 'Ошибка вызова инструмента',
            }
          : null
      );
    }
  };

  const handleSelfTestRuBimMcp = async () => {
    setSelfTestRunning(true);
    setSelfTestResult(null);
    setSelfTestError(null);
    try {
      const res = await fetch('/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 'ui-selftest',
          method: 'tools/call',
          params: {
            name: 'list_components',
            arguments: { limit: 5 },
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        setSelfTestError(data.error?.message || `HTTP ${res.status}`);
      } else {
        setSelfTestResult(JSON.stringify(data.result, null, 2));
      }
    } catch (err) {
      setSelfTestError(err instanceof Error ? err.message : 'Сбой проверки /api/mcp');
    } finally {
      setSelfTestRunning(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[88vh] bg-white border border-slate-200 rounded-xl shadow-2xl flex flex-col overflow-hidden">
        {/* Заголовок */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
              <Plug className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 truncate">
                MCP-интеграция и шлюз внешних агентов
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                Подключение внешних MCP-серверов к AI-ассистенту и публикация RuBIM /api/mcp
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
            title="Закрыть"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Вкладки */}
        <div className="px-5 py-2 border-b border-slate-200 bg-white">
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('clients')}
              className={`flex items-center justify-center gap-2 py-1.5 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'clients'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Globe className="w-3.5 h-3.5 text-blue-600" />
              <span>Внешние MCP-серверы ({servers.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('rubim-server')}
              className={`flex items-center justify-center gap-2 py-1.5 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'rubim-server'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Server className="w-3.5 h-3.5 text-emerald-600" />
              <span>Подключение агентов к RuBIM (/api/mcp)</span>
            </button>
          </div>
        </div>

        {/* Контент */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {activeTab === 'clients' ? (
            <>
              <form
                onSubmit={handleAddServer}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3"
              >
                <div className="text-xs font-bold text-slate-900">
                  Добавить внешний HTTP/SSE MCP-сервер
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="space-y-1">
                    <span className="block text-[11px] font-medium text-slate-600">Название</span>
                    <input
                      type="text"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="Например: EKF Catalog MCP"
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block text-[11px] font-medium text-slate-600">
                      Endpoint URL (https://...)
                    </span>
                    <input
                      type="url"
                      required
                      value={newUrl}
                      onChange={(e) => setNewUrl(e.target.value)}
                      placeholder="https://mcp.example.com/mcp"
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block text-[11px] font-medium text-slate-600">
                      Заголовок авторизации (опционально)
                    </span>
                    <input
                      type="text"
                      value={newAuthHeader}
                      onChange={(e) => setNewAuthHeader(e.target.value)}
                      placeholder="Authorization"
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block text-[11px] font-medium text-slate-600">
                      Токен / Ключ (опционально)
                    </span>
                    <input
                      type="password"
                      value={newAuthToken}
                      onChange={(e) => setNewAuthToken(e.target.value)}
                      placeholder="Bearer ..."
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                    />
                  </label>
                </div>
                <div className="flex items-center justify-between gap-3 pt-1">
                  <span className="text-[11px] text-slate-500">
                    Запросы выполняются на сервере. Локальные и приватные IP-адреса блокируются.
                  </span>
                  <button
                    type="submit"
                    disabled={!newUrl.trim()}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Подключить MCP</span>
                  </button>
                </div>
              </form>

              {servers.length === 0 ? (
                <div className="p-6 rounded-xl border border-dashed border-slate-300 text-center space-y-1.5">
                  <p className="text-xs font-semibold text-slate-700">
                    Внешние MCP-серверы пока не добавлены
                  </p>
                  <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                    Добавьте внешний HTTP/SSE MCP-сервер выше — его инструменты автоматически станут доступны AI-ассистенту RuBIM при генерации и проверке моделей.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {servers.map((srv) => {
                    const isSyncing = syncingId === srv.id;
                    return (
                      <div
                        key={srv.id}
                        className="p-4 rounded-xl border border-slate-200 bg-white space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-slate-900 truncate">
                                {srv.name}
                              </span>
                              {srv.status === 'connected' ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[10px] font-semibold text-emerald-700">
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>{srv.tools.length} инстр.</span>
                                </span>
                              ) : srv.status === 'error' ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-50 border border-red-200 text-[10px] font-semibold text-red-700">
                                  <AlertTriangle className="w-3 h-3" />
                                  <span>Ошибка</span>
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-medium text-slate-600">
                                  Ожидает проверки
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 truncate">
                              {srv.url}
                            </div>
                            {srv.serverTitle && (
                              <div className="text-[11px] text-slate-500 truncate">
                                {srv.serverTitle}
                                {srv.protocolVersion ? ` · MCP ${srv.protocolVersion}` : ''}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                onChangeServers(
                                  servers.map((item) =>
                                    item.id === srv.id ? { ...item, enabled: !item.enabled } : item
                                  )
                                )
                              }
                              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border cursor-pointer ${
                                srv.enabled
                                  ? 'bg-slate-900 border-slate-900 text-white'
                                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              {srv.enabled ? 'Активен в чате' : 'Отключён'}
                            </button>
                            <button
                              type="button"
                              disabled={isSyncing}
                              onClick={() => handleDiscoverServer(srv)}
                              className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer disabled:opacity-50"
                              title="Обновить список tools/list"
                            >
                              <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
                              <span>Обновить</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onChangeServers(servers.filter((item) => item.id !== srv.id))
                              }
                              className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50 cursor-pointer"
                              title="Удалить сервер"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {srv.lastError && (
                          <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-[11px] text-red-700">
                            {srv.lastError}
                          </div>
                        )}

                        {srv.tools.length > 0 && (
                          <div className="space-y-1.5 pt-2 border-t border-slate-100">
                            <div className="text-[11px] font-semibold text-slate-500">
                              Доступные инструменты ({srv.tools.length})
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {srv.tools.map((tool) => (
                                <div
                                  key={tool.name}
                                  className="flex items-start justify-between gap-2 p-2 rounded-lg border border-slate-200 bg-slate-50/70"
                                >
                                  <div className="min-w-0">
                                    <div className="text-[11px] font-mono font-bold text-slate-800 truncate">
                                      {tool.name}
                                    </div>
                                    {tool.description && (
                                      <div className="text-[10px] text-slate-500 line-clamp-2">
                                        {tool.description}
                                      </div>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setTestToolState({
                                        serverId: srv.id,
                                        toolName: tool.name,
                                        argsJson: '{}',
                                        running: false,
                                        output: null,
                                        error: null,
                                      })
                                    }
                                    className="px-2 py-1 text-[10px] font-semibold text-blue-700 bg-white border border-blue-200 hover:bg-blue-50 rounded cursor-pointer shrink-0"
                                  >
                                    Тест
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {testToolState && (
                <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/40 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                      <Wrench className="w-3.5 h-3.5 text-blue-600" />
                      <span>Тестовый вызов: {testToolState.toolName}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTestToolState(null)}
                      className="text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    value={testToolState.argsJson}
                    onChange={(e) =>
                      setTestToolState((prev) =>
                        prev ? { ...prev, argsJson: e.target.value } : null
                      )
                    }
                    className="w-full px-2.5 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                    placeholder='{"query": "..."}'
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={testToolState.running}
                      onClick={handleRunExternalToolTest}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      <Play className="w-3 h-3" />
                      <span>{testToolState.running ? 'Выполняется...' : 'Выполнить tools/call'}</span>
                    </button>
                  </div>
                  {testToolState.error && (
                    <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-[11px] font-mono text-red-700">
                      {testToolState.error}
                    </div>
                  )}
                  {testToolState.output && (
                    <pre className="p-2.5 rounded-lg bg-slate-900 text-slate-100 text-[11px] font-mono overflow-x-auto max-h-48">
                      {testToolState.output}
                    </pre>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4">
              {/* Endpoint RuBIM MCP */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      HTTP JSON-RPC Endpoint RuBIM MCP
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Подключайте Claude Desktop, Cursor, Windsurf и внешние BIM-агенты напрямую
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleSelfTestRuBimMcp}
                    disabled={selfTestRunning}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <Play className="w-3 h-3" />
                    <span>{selfTestRunning ? 'Запрос...' : 'Тест list_components'}</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <code className="flex-1 px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg text-slate-900 truncate">
                    {mcpEndpoint}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyText('endpoint', mcpEndpoint)}
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer shrink-0"
                  >
                    {copiedKey === 'endpoint' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedKey === 'endpoint' ? 'Скопировано' : 'Копировать'}</span>
                  </button>
                </div>

                {selfTestError && (
                  <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-[11px] font-mono text-red-700">
                    {selfTestError}
                  </div>
                )}
                {selfTestResult && (
                  <pre className="p-2.5 rounded-lg bg-slate-900 text-slate-100 text-[11px] font-mono overflow-x-auto max-h-44">
                    {selfTestResult}
                  </pre>
                )}
              </div>

              {/* Сниппеты конфигурации */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">
                      Claude Desktop / HTTP MCP
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText('claude', claudeConfigSnippet)}
                      className="flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                    >
                      {copiedKey === 'claude' ? (
                        <Check className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedKey === 'claude' ? 'Готово' : 'Копировать'}</span>
                    </button>
                  </div>
                  <pre className="p-2.5 rounded-lg bg-slate-900 text-slate-100 text-[11px] font-mono overflow-x-auto">
                    {claudeConfigSnippet}
                  </pre>
                </div>

                <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">
                      Cursor / Windsurf (mcp.json)
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText('cursor', cursorConfigSnippet)}
                      className="flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                    >
                      {copiedKey === 'cursor' ? (
                        <Check className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedKey === 'cursor' ? 'Готово' : 'Копировать'}</span>
                    </button>
                  </div>
                  <pre className="p-2.5 rounded-lg bg-slate-900 text-slate-100 text-[11px] font-mono overflow-x-auto">
                    {cursorConfigSnippet}
                  </pre>
                </div>
              </div>

              {/* Таблица инструментов RuBIM MCP */}
              <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-900">
                  Встроенные инструменты сервера RuBIM ({RUBIM_BUILTIN_TOOLS.length})
                </div>
                <div className="divide-y divide-slate-100">
                  {RUBIM_BUILTIN_TOOLS.map((tool) => (
                    <div key={tool.name} className="px-3.5 py-2 flex items-start gap-3">
                      <code className="text-[11px] font-mono font-bold text-blue-700 shrink-0 w-48 truncate">
                        {tool.name}
                      </code>
                      <span className="text-[11px] text-slate-600 leading-snug">
                        {tool.summary}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
