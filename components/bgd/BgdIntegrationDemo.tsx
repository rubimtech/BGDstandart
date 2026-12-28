'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Play, ShieldAlert, Trash2 } from 'lucide-react';
import {
  BGD_BRIDGE_CHANNEL,
  createCommandMessage,
  isExactOriginAllowed,
  validateBridgeMessage,
  type BridgeCommandAction,
} from '@bgd/host-bridge';
import type { LoadedCatalogItem } from '@/lib/catalog-data';
import { BgdTopBar } from './BgdTopBar';

const emptySubscribe = () => () => {};
const getClientOrigin = () => window.location.origin;
const getServerOrigin = () => '';

interface LogEntry {
  id: number;
  time: string;
  direction: 'OUT' | 'IN' | 'EVT';
  label: string;
  ok?: boolean;
  detail: string;
}

export interface BgdIntegrationDemoProps {
  items: LoadedCatalogItem[];
}

export function BgdIntegrationDemo({ items }: BgdIntegrationDemoProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const reqCounterRef = useRef(0);
  const logIdRef = useRef(0);

  const [sessionId] = useState('demo-session-01');
  const [instanceId] = useState('bgd-embed-demo');
  const [readOnlyMode, setReadOnlyMode] = useState(false);
  const [allowLoadInReadOnly, setAllowLoadInReadOnly] = useState(true);
  const [selectedDocId, setSelectedDocId] = useState(items[0]?.id ?? '');
  const selfOrigin = useSyncExternalStore(emptySubscribe, getClientOrigin, getServerOrigin);
  const [lastSnapshot, setLastSnapshot] = useState<unknown>(null);
  const [lastRevision, setLastRevision] = useState<number>(0);
  const [logs, setLogs] = useState<LogEntry[]>([]);

  const appendLog = useCallback((entry: Omit<LogEntry, 'id' | 'time'>) => {
    const now = new Date();
    const time = now.toTimeString().slice(0, 8);
    logIdRef.current += 1;
    setLogs((prev) => [{ ...entry, id: logIdRef.current, time }, ...prev].slice(0, 60));
  }, []);

  // Listen to bridge responses and events from the iframe
  useEffect(() => {
    if (!selfOrigin) return;
    const onMessage = (event: MessageEvent): void => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      if (!isExactOriginAllowed(event.origin, selfOrigin)) return;

      const parsed = validateBridgeMessage(event.data, {
        expectedSessionId: sessionId,
        expectedInstanceId: instanceId,
      });
      if (!parsed.ok) return;

      const msg = parsed.message;
      if (msg.kind === 'result') {
        const payload = msg.payload as { revision?: number } | undefined;
        if (msg.ok && payload && typeof payload.revision === 'number') {
          setLastRevision(payload.revision);
          if (msg.action === 'getSnapshot' || msg.action === 'loadDocument' || msg.action === 'setParameters' || msg.action === 'selectType' || msg.action === 'setRepresentation') {
            setLastSnapshot(msg.payload);
          }
        }
        appendLog({
          direction: 'IN',
          label: `result:${msg.action}`,
          ok: msg.ok,
          detail: msg.ok ? JSON.stringify(msg.payload ?? {}).slice(0, 220) : `${msg.error?.code}: ${msg.error?.message}`,
        });
      } else if (msg.kind === 'event') {
        const ev = msg.payload as { snapshot?: { revision?: number } } | undefined;
        if (ev?.snapshot && typeof ev.snapshot.revision === 'number') {
          setLastRevision(ev.snapshot.revision);
          setLastSnapshot(ev.snapshot);
        }
        appendLog({
          direction: 'EVT',
          label: `event:${msg.action}`,
          detail: JSON.stringify(msg.payload ?? {}).slice(0, 180),
        });
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [selfOrigin, sessionId, instanceId, appendLog]);

  const sendCommand = (action: BridgeCommandAction, payload?: Record<string, unknown>): void => {
    const win = iframeRef.current?.contentWindow;
    if (!win || !selfOrigin) return;
    reqCounterRef.current += 1;
    const requestId = `req-${reqCounterRef.current}`;
    const envelope = createCommandMessage({ instanceId, sessionId, requestId, action, payload });
    win.postMessage(envelope, selfOrigin);
    appendLog({
      direction: 'OUT',
      label: `cmd:${action}`,
      detail: payload ? JSON.stringify(payload).slice(0, 180) : '{}',
    });
  };

  const sendRawTamperedMessage = (kindLabel: string, raw: unknown): void => {
    const win = iframeRef.current?.contentWindow;
    if (!win || !selfOrigin) return;
    win.postMessage(raw, selfOrigin);
    appendLog({
      direction: 'OUT',
      label: `neg-test:${kindLabel}`,
      detail: JSON.stringify(raw).slice(0, 180),
    });
  };

  const iframeSrc = useMemo(() => {
    const params = new URLSearchParams({
      sessionId,
      instanceId,
      readOnly: readOnlyMode ? 'true' : 'false',
      allowLoad: allowLoadInReadOnly ? 'true' : 'false',
      id: selectedDocId || 'duct-damper-body',
    });
    if (selfOrigin) params.set('allowedOrigin', selfOrigin);
    return `/embed?${params.toString()}`;
  }, [sessionId, instanceId, readOnlyMode, allowLoadInReadOnly, selectedDocId, selfOrigin]);

  const loadSelectedObject = (id: string, expectedRevision?: number): void => {
    const found = items.find((i) => i.id === id);
    if (!found) return;
    setSelectedDocId(id);
    sendCommand('loadDocument', {
      document: found.document,
      ...(expectedRevision !== undefined ? { expectedRevision } : {}),
    });
  };

  return (
    <div className="flex h-screen min-h-0 flex-col bg-slate-50">
      <BgdTopBar
        rightSlot={
          <span className="font-mono text-[11px] tabular-nums text-slate-500">
            rev {lastRevision} · bridge v1.0.0
          </span>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        {/* Left host controls panel */}
        <aside className="flex w-full shrink-0 flex-col overflow-y-auto border-b border-slate-200 bg-white lg:w-[340px] lg:border-r lg:border-b-0">
          <div className="border-b border-slate-200 p-3">
            <h1 className="text-xs font-semibold text-slate-900">Симулятор внешнего хоста (AI / BIM)</h1>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
              Отправляет команды в <code className="font-mono">/embed</code> через строгий <code className="font-mono">postMessage</code>-мост (проверка origin, source, sessionId, лимит частоты и readOnly).
            </p>
          </div>

          <div className="space-y-4 p-3 text-xs">
            {/* Instance policy */}
            <div className="space-y-2">
              <h2 className="text-[11px] font-semibold text-slate-700">Политика встроенного экземпляра</h2>
              <label className="flex items-center justify-between gap-2 rounded border border-slate-200 px-2.5 py-1.5">
                <span>readOnly</span>
                <input
                  type="checkbox"
                  checked={readOnlyMode}
                  onChange={(e) => setReadOnlyMode(e.target.checked)}
                  className="h-3.5 w-3.5 accent-blue-600"
                />
              </label>
              <label className="flex items-center justify-between gap-2 rounded border border-slate-200 px-2.5 py-1.5">
                <span>allowLoadInReadOnly</span>
                <input
                  type="checkbox"
                  checked={allowLoadInReadOnly}
                  onChange={(e) => setAllowLoadInReadOnly(e.target.checked)}
                  className="h-3.5 w-3.5 accent-blue-600"
                />
              </label>
            </div>

            {/* Load object */}
            <div className="space-y-2">
              <h2 className="text-[11px] font-semibold text-slate-700">Команды загрузки и состояния</h2>
              <select
                value={selectedDocId}
                onChange={(e) => setSelectedDocId(e.target.value)}
                className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
              >
                {items.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.name} ({it.id})
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => loadSelectedObject(selectedDocId)}
                  className="inline-flex items-center justify-center gap-1 rounded bg-blue-700 px-2.5 py-1.5 font-medium text-white hover:bg-blue-800"
                >
                  <Play className="h-3 w-3" />
                  <span>loadDocument</span>
                </button>
                <button
                  type="button"
                  onClick={() => sendCommand('fitCamera')}
                  className="rounded border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
                >
                  fitCamera
                </button>
                <button
                  type="button"
                  onClick={() => sendCommand('getSnapshot')}
                  className="rounded border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
                >
                  getSnapshot
                </button>
                <button
                  type="button"
                  onClick={() => sendCommand('getDiagnostics')}
                  className="rounded border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
                >
                  getDiagnostics
                </button>
              </div>
            </div>

            {/* Quick scenario commands */}
            <div className="space-y-1.5">
              <h2 className="text-[11px] font-semibold text-slate-700">Сценарии параметрики</h2>
              <button
                type="button"
                onClick={() => {
                  const item = items.find((i) => i.id === 'duct-damper-body');
                  if (item) {
                    sendCommand('loadDocument', { document: item.document, typeId: 'DN200' });
                  }
                }}
                className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-left font-mono text-[11px] text-slate-700 hover:bg-slate-50"
              >
                1. duct-damper-body → DN200
              </button>
              <button
                type="button"
                onClick={() => sendCommand('selectType', { typeId: 'DN315' })}
                className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-left font-mono text-[11px] text-slate-700 hover:bg-slate-50"
              >
                2. selectType(DN315)
              </button>
              <button
                type="button"
                onClick={() => sendCommand('setRepresentation', { representation: 'coarse' })}
                className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-left font-mono text-[11px] text-slate-700 hover:bg-slate-50"
              >
                3. setRepresentation(coarse)
              </button>
              <button
                type="button"
                onClick={() => sendCommand('setParameters', { overrides: { W: 450 } })}
                className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-left font-mono text-[11px] text-slate-700 hover:bg-slate-50"
              >
                4. setParameters(&#123; W: 450 &#125;)
              </button>
            </div>

            {/* Security negative tests */}
            <div className="space-y-1.5 border-t border-slate-100 pt-3">
              <h2 className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-800">
                <ShieldAlert className="h-3.5 w-3.5" />
                <span>Негативные проверки безопасности</span>
              </h2>
              <button
                type="button"
                onClick={() => loadSelectedObject(selectedDocId, 9999)}
                className="w-full rounded border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-left font-mono text-[11px] text-amber-900 hover:bg-amber-50"
              >
                REVISION_CONFLICT (expectedRevision: 9999)
              </button>
              <button
                type="button"
                onClick={() =>
                  sendRawTamperedMessage('bad-protocol', {
                    protocolVersion: '9.0.0',
                    channel: BGD_BRIDGE_CHANNEL,
                    instanceId,
                    sessionId,
                    requestId: 'neg-proto',
                    kind: 'command',
                    action: 'getSnapshot',
                  })
                }
                className="w-full rounded border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-left font-mono text-[11px] text-amber-900 hover:bg-amber-50"
              >
                Неверная protocolVersion (9.0.0)
              </button>
              <button
                type="button"
                onClick={() =>
                  sendRawTamperedMessage('unknown-cmd', {
                    protocolVersion: '1.0.0',
                    channel: BGD_BRIDGE_CHANNEL,
                    instanceId,
                    sessionId,
                    requestId: 'neg-cmd',
                    kind: 'command',
                    action: 'executeArbitraryScript',
                  })
                }
                className="w-full rounded border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-left font-mono text-[11px] text-amber-900 hover:bg-amber-50"
              >
                Запрещённая команда (executeArbitraryScript)
              </button>
            </div>
          </div>
        </aside>

        {/* Right: embedded iframe + bottom protocol log */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="min-h-[300px] flex-1 border-b border-slate-200 bg-slate-100 p-2">
            {selfOrigin && (
              <iframe
                ref={iframeRef}
                title="BGD Embed Preview"
                src={iframeSrc}
                className="h-full w-full rounded-md border border-slate-200 bg-white shadow-xs"
                sandbox="allow-scripts allow-same-origin allow-downloads"
              />
            )}
          </div>

          {/* Protocol log & snapshot */}
          <div className="grid h-[220px] shrink-0 grid-cols-1 divide-y divide-slate-200 bg-white lg:grid-cols-2 lg:divide-x lg:divide-y-0">
            <div className="flex min-h-0 flex-col">
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-700">
                <span>Журнал моста (postMessage)</span>
                <button
                  type="button"
                  onClick={() => setLogs([])}
                  className="inline-flex items-center gap-1 font-normal text-slate-500 hover:text-slate-800"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Очистить</span>
                </button>
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-slate-100 font-mono text-[10px]">
                {logs.length === 0 ? (
                  <p className="p-3 text-slate-400">Ожидание сообщений…</p>
                ) : (
                  logs.map((entry) => (
                    <div key={entry.id} className="flex items-start gap-2 px-3 py-1.5">
                      <span className="shrink-0 tabular-nums text-slate-400">{entry.time}</span>
                      <span
                        className={`shrink-0 font-semibold ${
                          entry.direction === 'OUT'
                            ? 'text-blue-700'
                            : entry.ok === false
                              ? 'text-red-700'
                              : entry.direction === 'EVT'
                                ? 'text-slate-600'
                                : 'text-emerald-700'
                        }`}
                      >
                        {entry.direction}
                      </span>
                      <span className="shrink-0 font-medium text-slate-800">{entry.label}</span>
                      <span className="min-w-0 truncate text-slate-500">{entry.detail}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="flex min-h-0 flex-col">
              <div className="border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-700">
                Последний снимок (snapshot)
              </div>
              <pre className="flex-1 overflow-auto p-2.5 font-mono text-[10px] leading-relaxed text-slate-700">
                {lastSnapshot ? JSON.stringify(lastSnapshot, null, 2) : '// Нажмите getSnapshot или выполните команду'}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
