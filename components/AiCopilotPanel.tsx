'use client';

import React, { useMemo, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import {
  AlertTriangle,
  Bot,
  Box,
  Cable,
  CheckCircle2,
  Crosshair,
  Eye,
  FileCode2,
  FileText,
  Image as ImageIcon,
  Paperclip,
  Plug,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import type {
  AiChatMessage,
  AiComponentDraft,
  AiThinkingMode,
  AttachmentKind,
  ChatFileAttachment,
  ExternalMcpServerConfig,
  PickedSceneElement,
} from '@/lib/ai-copilot-types';
import type { LibraryComponent } from '@/lib/library-types';

interface AiCopilotPanelProps {
  activeComponent: LibraryComponent | null;
  messages: AiChatMessage[];
  onSendPrompt: (text: string) => Promise<void>;
  onClearChat: () => void;
  isSending: boolean;
  thinkingMode: AiThinkingMode;
  onChangeThinkingMode: (mode: AiThinkingMode) => void;
  attachments: ChatFileAttachment[];
  onAddAttachments: (files: ChatFileAttachment[]) => void;
  onRemoveAttachment: (id: string) => void;
  pickedElements: PickedSceneElement[];
  onRemovePickedElement: (id: string) => void;
  onClearPickedElements: () => void;
  aiPickMode: boolean;
  onToggleAiPickMode: () => void;
  activeDraft: AiComponentDraft | null;
  onPreviewDraft: (draft: AiComponentDraft) => void;
  externalMcpServers: ExternalMcpServerConfig[];
  onOpenMcpHub: () => void;
}

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_ATTACHMENTS = 6;

const ACCEPT_ATTR =
  '.pdf,.png,.jpg,.jpeg,.webp,.svg,.dxf,.step,.stp,.iges,.igs,.brep,.obj,.stl,.glb,.gltf,.json,.txt,.md';

const QUICK_PROMPTS = [
  'Создай новый BIM-компонент по прикреплённым файлам (PDF / фото / CAD)',
  'Проверь компонент на Revit ShortCurve ≥ 0.85 мм и исправь мелкие узлы',
  'Выровняй 2D/3D коннекторы и заполни глубину захода inwardOffsetMm',
  'Доработай выбранные элементы 2D/3D по моему описанию',
];

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

function classifyAttachment(file: File): AttachmentKind {
  const lower = file.name.toLowerCase();
  const mime = (file.type || '').toLowerCase();
  if (lower.endsWith('.pdf') || mime === 'application/pdf') return 'pdf';
  if (lower.endsWith('.svg') || mime === 'image/svg+xml') return 'svg';
  if (
    mime.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|bmp)$/i.test(lower)
  ) {
    return 'image';
  }
  if (/\.(dxf|step|stp|iges|igs|brep|obj|stl|glb|gltf)$/i.test(lower)) {
    return 'cad';
  }
  return 'text';
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Не удалось прочитать ${file.name}`));
    reader.readAsText(file);
  });
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error(`Не удалось прочитать ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function isBinaryCadFile(fileName: string): boolean {
  return /\.(glb|stl)$/i.test(fileName.toLowerCase());
}

export default function AiCopilotPanel({
  activeComponent,
  messages,
  onSendPrompt,
  onClearChat,
  isSending,
  thinkingMode,
  onChangeThinkingMode,
  attachments,
  onAddAttachments,
  onRemoveAttachment,
  pickedElements,
  onRemovePickedElement,
  onClearPickedElements,
  aiPickMode,
  onToggleAiPickMode,
  activeDraft,
  onPreviewDraft,
  externalMcpServers,
  onOpenMcpHub,
}: AiCopilotPanelProps) {
  const [input, setInput] = useState('');
  const [isDragOver, setIsDragOver] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const enabledMcpToolsCount = useMemo(
    () =>
      externalMcpServers
        .filter((s) => s.enabled)
        .reduce((sum, s) => sum + (s.tools?.length ?? 0), 0),
    [externalMcpServers]
  );

  const processIncomingFiles = async (fileList: FileList | File[]) => {
    setFileError(null);
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const availableSlots = Math.max(0, MAX_ATTACHMENTS - attachments.length);
    if (availableSlots === 0) {
      setFileError(`Максимум ${MAX_ATTACHMENTS} вложений в одном сообщении.`);
      return;
    }

    const batch = files.slice(0, availableSlots);
    const parsed: ChatFileAttachment[] = [];

    for (const file of batch) {
      if (file.size > MAX_FILE_BYTES) {
        setFileError(`Файл «${file.name}» превышает лимит 10 МБ.`);
        continue;
      }
      const kind = classifyAttachment(file);
      const id = `att-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      try {
        if (kind === 'pdf' || kind === 'image') {
          const base64 = await readFileAsBase64(file);
          const mimeType =
            file.type ||
            (kind === 'pdf'
              ? 'application/pdf'
              : file.name.toLowerCase().endsWith('.png')
              ? 'image/png'
              : file.name.toLowerCase().endsWith('.webp')
              ? 'image/webp'
              : 'image/jpeg');
          parsed.push({
            id,
            name: file.name,
            mimeType,
            sizeBytes: file.size,
            kind,
            base64,
            previewUrl:
              kind === 'image' ? `data:${mimeType};base64,${base64}` : undefined,
          });
        } else if (kind === 'cad' && isBinaryCadFile(file.name)) {
          const base64 = await readFileAsBase64(file);
          parsed.push({
            id,
            name: file.name,
            mimeType: file.type || 'application/octet-stream',
            sizeBytes: file.size,
            kind,
            base64,
          });
        } else {
          const textContent = await readFileAsText(file);
          parsed.push({
            id,
            name: file.name,
            mimeType:
              file.type || (kind === 'svg' ? 'image/svg+xml' : 'text/plain'),
            sizeBytes: file.size,
            kind,
            textContent,
          });
        }
      } catch (err) {
        setFileError(
          err instanceof Error ? err.message : `Ошибка чтения файла ${file.name}`
        );
      }
    }

    if (parsed.length > 0) {
      onAddAttachments(parsed);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = input.trim();
    if ((!trimmed && attachments.length === 0) || isSending) return;
    setInput('');
    setFileError(null);
    await onSendPrompt(trimmed || 'Проанализируй приложенные файлы и предложи модель RuBIM.');
    window.setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }, 60);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-slate-50/40">
      {/* Панель режимов модели и MCP */}
      <div className="px-3.5 py-2 border-b border-slate-200 bg-white flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center p-0.5 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => onChangeThinkingMode('fast')}
            title="Быстрый режим: быстрые правки, проверка портов и размеров"
            className={`flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
              thinkingMode === 'fast'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Zap className="w-3 h-3 text-amber-500" />
            <span>Быстрый</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeThinkingMode('deep')}
            title="Глубокий 3D-режим: анализ чертежей PDF/фото и синтез сложной геометрии"
            className={`flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
              thinkingMode === 'deep'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sparkles className="w-3 h-3 text-blue-600" />
            <span>Глубокий 3D</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenMcpHub}
            title="Подключение внешних MCP-серверов и инструкция RuBIM /api/mcp"
            className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md transition-colors cursor-pointer"
          >
            <Plug className="w-3 h-3 text-emerald-600" />
            <span>MCP</span>
            {enabledMcpToolsCount > 0 && (
              <span className="font-mono text-[10px] text-emerald-700 tabular-nums">
                · {enabledMcpToolsCount}
              </span>
            )}
          </button>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClearChat}
              title="Очистить историю диалога"
              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Лента сообщений */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3">
        {messages.length === 0 ? (
          <div className="space-y-3 py-2">
            <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                <Bot className="w-4 h-4 text-blue-600 shrink-0" />
                <span>AI-ассистент RuBIM</span>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Прикрепите даташит PDF, фото, SVG или CAD-файл (DXF/STEP/STL/GLB), либо отметьте конкретные 3D-детали, элементы 2D SVG и коннекторы прямо на сцене. Результат откроется в предпросмотре до сохранения.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-500">
                Быстрые сценарии
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setInput(q)}
                    className="text-left px-3 py-2 rounded-lg border border-slate-200 bg-white hover:border-blue-300 hover:bg-blue-50/40 text-[11px] text-slate-700 transition-colors cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            const isCurrentPreview =
              Boolean(msg.draft) &&
              Boolean(activeDraft) &&
              msg.draft?.draftId === activeDraft?.draftId;

            return (
              <div
                key={msg.id}
                className={`flex flex-col gap-1.5 ${
                  isUser ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[94%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    isUser
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-800 shadow-2xs'
                  }`}
                >
                  {isUser ? (
                    <div className="whitespace-pre-wrap break-words">{msg.text}</div>
                  ) : (
                    <div className="space-y-1.5 [&_p]:my-1 [&_ul]:list-disc [&_ul]:pl-4 [&_ol]:list-decimal [&_ol]:pl-4 [&_code]:font-mono [&_code]:text-[11px] [&_code]:bg-slate-100 [&_code]:px-1 [&_code]:py-0.5 [&_code]:rounded [&_pre]:bg-slate-900 [&_pre]:text-slate-100 [&_pre]:p-2.5 [&_pre]:rounded-lg [&_pre]:overflow-x-auto [&_h3]:font-bold [&_h3]:text-xs [&_strong]:font-bold">
                      <Markdown>{msg.text}</Markdown>
                    </div>
                  )}

                  {/* Прикреплённые к сообщению файлы */}
                  {msg.attachments && msg.attachments.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2 pt-2 border-t border-white/15">
                      {msg.attachments.map((att) => (
                        <span
                          key={att.id}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 text-[10px] font-mono text-slate-100"
                        >
                          <Paperclip className="w-2.5 h-2.5" />
                          <span className="max-w-[130px] truncate">{att.name}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Выбранные элементы сцены */}
                  {msg.pickedElements && msg.pickedElements.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {msg.pickedElements.map((el) => (
                        <span
                          key={el.id}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-500/20 text-[10px] font-mono text-sky-100"
                        >
                          {el.kind === '3d_part' ? (
                            <Box className="w-2.5 h-2.5" />
                          ) : el.kind === '2d_element' ? (
                            <FileCode2 className="w-2.5 h-2.5" />
                          ) : (
                            <Cable className="w-2.5 h-2.5" />
                          )}
                          <span className="max-w-[160px] truncate">{el.summary}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Трассировка вызовов инструментов */}
                  {msg.toolTraces && msg.toolTraces.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-slate-100 space-y-1">
                      {msg.toolTraces.map((tr) => (
                        <div
                          key={tr.id}
                          className="flex items-start gap-1.5 text-[10px] font-mono text-slate-500"
                        >
                          {tr.status === 'ok' ? (
                            <Wrench className="w-3 h-3 text-emerald-600 shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0 mt-0.5" />
                          )}
                          <span className="truncate">
                            {tr.source === 'external_mcp' && tr.serverName
                              ? `[${tr.serverName}] `
                              : ''}
                            {tr.toolName}: {tr.summary}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Ошибка */}
                  {msg.error && (
                    <div className="mt-2 p-2 rounded-lg bg-red-50 border border-red-200 text-[11px] text-red-700">
                      {msg.error}
                    </div>
                  )}

                  {/* Карточка предпросмотра черновика */}
                  {msg.draft && (
                    <div className="mt-2.5 p-2.5 rounded-lg border border-blue-200 bg-blue-50/70 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-slate-900 truncate">
                          {msg.draft.action === 'create_new'
                            ? `Новый: ${msg.draft.code}`
                            : `Правка: ${msg.draft.code}`}
                        </span>
                        {msg.draft.qaSummary && (
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-mono font-bold tabular-nums ${
                              msg.draft.qaSummary.status === 'pass'
                                ? 'text-emerald-700'
                                : msg.draft.qaSummary.status === 'fail'
                                ? 'text-red-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {msg.draft.qaSummary.status === 'pass' ? (
                              <CheckCircle2 className="w-3 h-3" />
                            ) : (
                              <ShieldAlert className="w-3 h-3" />
                            )}
                            <span>
                              {msg.draft.qaSummary.passCount}/{msg.draft.qaSummary.totalChecks}
                            </span>
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600 leading-snug">
                        {msg.draft.changeSummary}
                      </p>
                      <button
                        type="button"
                        onClick={() => onPreviewDraft(msg.draft!)}
                        className={`w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                          isCurrentPreview
                            ? 'bg-emerald-600 text-white'
                            : 'bg-blue-600 hover:bg-blue-700 text-white'
                        }`}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>
                          {isCurrentPreview
                            ? 'Открыт во вьюпорте'
                            : 'Открыть предпросмотр во вьюпорте'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {isSending && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-600 w-fit">
            <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
            <span>
              {thinkingMode === 'deep'
                ? 'Анализирую материалы и строю BIM-модель...'
                : 'Выполняю запрос и инструменты RuBIM...'}
            </span>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Панель контекста (выбранные элементы 2D/3D + прикреплённые файлы) и поле ввода */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          if (e.dataTransfer.files?.length) {
            processIncomingFiles(e.dataTransfer.files);
          }
        }}
        className={`p-3 border-t border-slate-200 bg-white space-y-2 shrink-0 ${
          isDragOver ? 'ring-2 ring-inset ring-blue-500 bg-blue-50/40' : ''
        }`}
      >
        {/* Чипы выбранных 2D / 3D / коннектор элементов */}
        {pickedElements.length > 0 && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] font-semibold text-sky-700">
              <span>Выбрано со сцены ({pickedElements.length})</span>
              <button
                type="button"
                onClick={onClearPickedElements}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                Очистить
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
              {pickedElements.map((el) => (
                <div
                  key={el.id}
                  title={el.summary}
                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-sky-200 bg-sky-50 text-[11px] text-sky-950 max-w-full"
                >
                  {el.kind === '3d_part' ? (
                    <Box className="w-3 h-3 text-sky-700 shrink-0" />
                  ) : el.kind === '2d_element' ? (
                    <FileCode2 className="w-3 h-3 text-sky-700 shrink-0" />
                  ) : (
                    <Cable className="w-3 h-3 text-sky-700 shrink-0" />
                  )}
                  <span className="font-mono truncate max-w-[230px]">
                    {el.kind === '3d_part'
                      ? `3D #${el.nodeIndex} ${el.name}`
                      : el.kind === '2d_element'
                      ? `2D <${el.tagName}> #${el.elementIndex}`
                      : `Порт ${el.label}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemovePickedElement(el.id)}
                    className="text-sky-600 hover:text-sky-900 cursor-pointer shrink-0"
                    title="Убрать элемент"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Прикреплённые файлы */}
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-slate-200 bg-slate-50 text-[11px] text-slate-800 max-w-full"
              >
                {att.kind === 'image' && att.previewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={att.previewUrl}
                    alt={att.name}
                    className="w-4 h-4 rounded object-cover shrink-0"
                  />
                ) : att.kind === 'image' ? (
                  <ImageIcon className="w-3 h-3 text-blue-600 shrink-0" />
                ) : att.kind === 'pdf' ? (
                  <FileText className="w-3 h-3 text-red-600 shrink-0" />
                ) : att.kind === 'cad' || att.kind === 'svg' ? (
                  <FileCode2 className="w-3 h-3 text-indigo-600 shrink-0" />
                ) : (
                  <FileText className="w-3 h-3 text-slate-500 shrink-0" />
                )}
                <span className="truncate max-w-[150px] font-medium">{att.name}</span>
                <span className="font-mono text-[10px] text-slate-400 tabular-nums shrink-0">
                  {formatFileSize(att.sizeBytes)}
                </span>
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(att.id)}
                  className="text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                  title="Удалить файл"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {fileError && (
          <div className="px-2.5 py-1.5 rounded-md bg-red-50 border border-red-200 text-[11px] text-red-700">
            {fileError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-2">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSubmit();
              }
            }}
            placeholder={
              activeComponent
                ? `Опишите правку для ${activeComponent.code} или перетащите PDF / фото / CAD...`
                : 'Перетащите PDF / PNG / STEP / DXF и опишите компонент...'
            }
            className="w-full px-3 py-2 text-xs bg-slate-50 focus:bg-white border border-slate-200 rounded-lg resize-none focus:outline-none focus:border-blue-500"
          />

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ACCEPT_ATTR}
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) {
                void processIncomingFiles(e.target.files);
              }
              e.target.value = '';
            }}
          />

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
                title="Прикрепить PDF, PNG/JPG, SVG, DXF, STEP, STL, GLB, JSON"
              >
                <Paperclip className="w-3.5 h-3.5" />
                <span>Файлы</span>
              </button>

              <button
                type="button"
                onClick={onToggleAiPickMode}
                aria-pressed={aiPickMode}
                className={`flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md border transition-colors cursor-pointer ${
                  aiPickMode
                    ? 'bg-sky-600 border-sky-600 text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
                title="Выбрать кликом детали 3D, элементы 2D SVG или порты для отправки в чат"
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>{aiPickMode ? 'Выбор вкл.' : 'Указать 2D/3D'}</span>
              </button>
            </div>

            <button
              type="submit"
              disabled={isSending || (!input.trim() && attachments.length === 0)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Отправить</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
