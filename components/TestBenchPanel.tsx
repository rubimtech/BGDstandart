'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Cable,
  CheckCircle2,
  Droplets,
  Info,
  Package,
  RotateCcw,
  Ruler,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Star,
  Wrench,
  X,
} from 'lucide-react';
import type {
  AiChatMessage,
  AiComponentDraft,
  AiThinkingMode,
  ChatFileAttachment,
  ExternalMcpServerConfig,
  PickedSceneElement,
} from '@/lib/ai-copilot-types';
import type {
  ComponentConnector,
  ConnectorSide2D,
  DimensionsMm,
  LibraryComponent,
} from '@/lib/library-types';
import type { BimQaReport } from '@/lib/bim-qa';
import { resolveComponentCapabilities } from '@/lib/category-profiles';
import { getStoutValveSpec } from '@/lib/parametric-valve';
import { getStoutAngleValveSpec } from '@/lib/parametric-angle-valve';
import type { FrameParametricState } from '@/lib/parametric-frame';
import type { FloorBoxParametricState } from '@/lib/parametric-floor-box';
import type { LightingParametricState } from '@/lib/parametric-lighting';
import type { SlotDiffuserParametricState } from '@/lib/parametric-ventilation';
import type { WaterOutletParametricState } from '@/lib/parametric-water-outlet';
import type { ManifoldParametricState } from '@/lib/parametric-manifold';
import ConnectorPanel from './ConnectorPanel';
import BimInspectorPanel from './BimInspectorPanel';
import AiCopilotPanel from './AiCopilotPanel';

export type TestBenchTab = 'qa' | 'params' | 'connectors' | 'passport' | 'ai';

interface TestBenchPanelProps {
  component: LibraryComponent;
  activeTab: TestBenchTab;
  onChangeTab: (tab: TestBenchTab) => void;
  onClose: () => void;

  // QA & Sanitization & Flex
  qaReport: BimQaReport;
  baseDims: DimensionsMm;
  effectiveDims: DimensionsMm;
  flexDims: DimensionsMm;
  onChangeFlexDims: (dims: DimensionsMm) => void;
  onResetFlexDims: () => void;
  revitSanitizePreview: boolean;
  onToggleRevitSanitizePreview: () => void;
  onSyncAllConnectors2DTo3D: () => void;
  onFillMissingInwardOffsets: () => void;

  // Overlay & Connectors
  showConnectorsOverlay: boolean;
  onToggleConnectorsOverlay: () => void;
  connectors: ComponentConnector[];
  selectedConnectorId: string | null;
  hoveredConnectorId: string | null;
  onSelectConnector: (id: string) => void;
  onHoverConnector: (id: string | null) => void;
  onChangeConnectors: (next: ComponentConnector[]) => void;
  onSaveConnectors: () => Promise<void>;
  onResetConnectors: () => void;
  isSavingConnectors: boolean;
  hasUnsavedConnectors: boolean;
  saveStatus: 'idle' | 'saved' | 'error';
  saveError: string | null;
  pickMode2D: boolean;
  onTogglePickMode2D: () => void;
  pickMode3D: boolean;
  onTogglePickMode3D: () => void;
  autoSync2D3D: boolean;
  onToggleAutoSync: () => void;

  // Parametric Valve State
  isParametricValve: boolean;
  isParametricMixValve: boolean;
  isParametricAngleValve: boolean;
  paramDn: number;
  onParamDnChange: (dn: number) => void;
  paramMix: number;
  onParamMixChange: (v: number) => void;
  paramPortMode: 'L' | 'T';
  onParamPortModeChange: (m: 'L' | 'T') => void;
  paramHandleAngleDeg: number;
  onParamHandleAngleChange: (deg: number) => void;
  paramInwardOffset: number;
  onParamInwardChange: (mm: number) => void;
  showFlowArrows: boolean;
  onToggleFlowArrows: () => void;

  // Other parametric configs (for Passport & Param summary)
  frameConfig?: FrameParametricState;
  floorBoxConfig?: FloorBoxParametricState;
  lightingConfig?: LightingParametricState;
  ventConfig?: SlotDiffuserParametricState;
  waterOutletConfig?: WaterOutletParametricState;
  manifoldConfig?: ManifoldParametricState;
  showParametricDrawer?: boolean;
  onToggleParametricDrawer?: () => void;

  // Passport / Global actions
  rubimExportQuery?: string;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  isInCompare: boolean;
  onToggleCompare: () => void;
  onOpenCodeModal: () => void;
  onOpenInStudio: () => void;

  // AI Copilot & MCP
  aiMessages: AiChatMessage[];
  onAiSendPrompt: (text: string) => Promise<void>;
  onAiClearChat: () => void;
  isAiSending: boolean;
  aiThinkingMode: AiThinkingMode;
  onAiChangeThinkingMode: (mode: AiThinkingMode) => void;
  aiAttachments: ChatFileAttachment[];
  onAiAddAttachments: (files: ChatFileAttachment[]) => void;
  onAiRemoveAttachment: (id: string) => void;
  pickedSceneElements: PickedSceneElement[];
  onRemovePickedElement: (id: string) => void;
  onClearPickedElements: () => void;
  aiPickMode: boolean;
  onToggleAiPickMode: () => void;
  aiPreviewDraft: AiComponentDraft | null;
  onPreviewAiDraft: (draft: AiComponentDraft) => void;
  externalMcpServers: ExternalMcpServerConfig[];
  onOpenMcpHub: () => void;
}

export default function TestBenchPanel({
  component,
  activeTab,
  onChangeTab,
  onClose,
  qaReport,
  baseDims,
  effectiveDims,
  flexDims,
  onChangeFlexDims,
  onResetFlexDims,
  revitSanitizePreview,
  onToggleRevitSanitizePreview,
  onSyncAllConnectors2DTo3D,
  onFillMissingInwardOffsets,
  showConnectorsOverlay,
  onToggleConnectorsOverlay,
  connectors,
  selectedConnectorId,
  hoveredConnectorId,
  onSelectConnector,
  onHoverConnector,
  onChangeConnectors,
  onSaveConnectors,
  onResetConnectors,
  isSavingConnectors,
  hasUnsavedConnectors,
  saveStatus,
  saveError,
  pickMode2D,
  onTogglePickMode2D,
  pickMode3D,
  onTogglePickMode3D,
  autoSync2D3D,
  onToggleAutoSync,
  isParametricValve,
  isParametricMixValve,
  isParametricAngleValve,
  paramDn,
  onParamDnChange,
  paramMix,
  onParamMixChange,
  paramPortMode,
  onParamPortModeChange,
  paramHandleAngleDeg,
  onParamHandleAngleChange,
  paramInwardOffset,
  onParamInwardChange,
  showFlowArrows,
  onToggleFlowArrows,
  frameConfig,
  floorBoxConfig,
  lightingConfig,
  ventConfig,
  waterOutletConfig,
  manifoldConfig,
  showParametricDrawer,
  onToggleParametricDrawer,
  rubimExportQuery,
  isFavorite,
  onToggleFavorite,
  isInCompare,
  onToggleCompare,
  onOpenCodeModal,
  onOpenInStudio,
  aiMessages,
  onAiSendPrompt,
  onAiClearChat,
  isAiSending,
  aiThinkingMode,
  onAiChangeThinkingMode,
  aiAttachments,
  onAiAddAttachments,
  onAiRemoveAttachment,
  pickedSceneElements,
  onRemovePickedElement,
  onClearPickedElements,
  aiPickMode,
  onToggleAiPickMode,
  aiPreviewDraft,
  onPreviewAiDraft,
  externalMcpServers,
  onOpenMcpHub,
}: TestBenchPanelProps) {
  const caps = resolveComponentCapabilities(component);
  const [lModelMm, setLModelMm] = useState<number>(1200);
  const [connAId, setConnAId] = useState<string>(() => connectors[0]?.id ?? '');
  const [connBId, setConnBId] = useState<string>(() => connectors[1]?.id ?? connectors[0]?.id ?? '');

  const connA = connectors.find((c) => c.id === connAId) ?? connectors[0];
  const connB = connectors.find((c) => c.id === connBId) ?? connectors[1] ?? connectors[0];
  const inwardA = connA?.inwardOffsetMm ?? 0;
  const inwardB = connB?.inwardOffsetMm ?? 0;
  const lCutMm = +(lModelMm + inwardA + inwardB).toFixed(1);

  const flexIsActive =
    Math.abs(flexDims.width - baseDims.width) > 0.05 ||
    Math.abs(flexDims.height - baseDims.height) > 0.05 ||
    Math.abs(flexDims.depth - baseDims.depth) > 0.05;

  const hasSpecializedConfigurator = Boolean(
    frameConfig ||
      floorBoxConfig ||
      lightingConfig ||
      ventConfig ||
      waterOutletConfig ||
      manifoldConfig
  );

  const issueCount = qaReport.warnCount + qaReport.failCount;

  const tabs: Array<{
    id: TestBenchTab;
    label: string;
    icon: React.ReactNode;
    badge?: string | number;
    hidden?: boolean;
  }> = useMemo(
    () => [
      {
        id: 'qa',
        label: 'QA-тест',
        icon:
          qaReport.status === 'pass' ? (
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
          ) : qaReport.status === 'fail' ? (
            <ShieldAlert className="w-3.5 h-3.5 text-red-600" />
          ) : (
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
          ),
        badge: issueCount > 0 ? issueCount : undefined,
      },
      {
        id: 'params',
        label: 'Параметры',
        icon: <Sliders className="w-3.5 h-3.5" />,
      },
      {
        id: 'connectors',
        label: 'Порты',
        icon: <Cable className="w-3.5 h-3.5" />,
        badge: connectors.length > 0 ? connectors.length : undefined,
        hidden: !caps.supportsConnectors,
      },
      {
        id: 'passport',
        label: 'Паспорт',
        icon: <Info className="w-3.5 h-3.5" />,
      },
      {
        id: 'ai',
        label: 'AI',
        icon: <Sparkles className="w-3.5 h-3.5 text-blue-600" />,
        badge: pickedSceneElements.length > 0 ? pickedSceneElements.length : undefined,
      },
    ],
    [qaReport.status, issueCount, connectors.length, caps.supportsConnectors, pickedSceneElements.length]
  );

  const visibleTabs = tabs.filter((t) => !t.hidden);
  const resolvedTab =
    activeTab === 'connectors' && !caps.supportsConnectors ? 'qa' : activeTab;

  return (
    <aside
      className={`w-full shrink-0 h-full bg-white border-t lg:border-t-0 lg:border-l border-slate-200 flex flex-col overflow-hidden ${
        resolvedTab === 'ai'
          ? 'lg:w-[430px] xl:w-[460px]'
          : 'lg:w-[376px] xl:w-[396px]'
      }`}
    >
      {/* Верхний заголовок единого Test Bench */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-200 bg-slate-50/70 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <h3 className="text-xs font-bold text-slate-900 truncate">
              Инженерный инспектор
            </h3>
            <span className="text-[11px] font-mono text-slate-500 truncate">
              {component.code}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 truncate tabular-nums">
            {caps.profile.shortLabel} · {effectiveDims.width}×{effectiveDims.height}×
            {effectiveDims.depth} мм
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleFavorite}
            title={isFavorite ? 'Убрать из избранного' : 'В избранное'}
            className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
              isFavorite
                ? 'bg-amber-50 border-amber-300 text-amber-600'
                : 'bg-white border-slate-200 text-slate-500 hover:text-amber-600'
            }`}
          >
            <Star className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleCompare}
            title={isInCompare ? 'Убрать из сравнения' : 'Добавить к сравнению'}
            className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
              isInCompare
                ? 'bg-indigo-50 border-indigo-300 text-indigo-600'
                : 'bg-white border-slate-200 text-slate-500 hover:text-indigo-600'
            }`}
          >
            <Scale className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Скрыть правую панель"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Вкладки Test Bench */}
      <div className="px-2.5 py-1.5 border-b border-slate-200 bg-white shrink-0">
        <div className="grid grid-flow-col auto-cols-fr gap-1 p-1 bg-slate-100 rounded-lg">
          {visibleTabs.map((tab) => {
            const isActive = resolvedTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeTab(tab.id)}
                className={`flex items-center justify-center gap-1.5 px-2 py-1.5 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Контент активной вкладки */}
      {resolvedTab === 'qa' && (
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Итоговая сводка готовности */}
          <div
            className={`p-3 rounded-xl border ${
              qaReport.status === 'pass'
                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                : qaReport.status === 'fail'
                ? 'bg-red-50/70 border-red-200 text-red-950'
                : 'bg-amber-50/70 border-amber-200 text-amber-950'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {qaReport.status === 'pass' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : qaReport.status === 'fail' ? (
                  <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                )}
                <span className="text-xs font-bold">
                  {qaReport.status === 'pass'
                    ? 'Готово к экспорту в Revit / Archicad'
                    : qaReport.status === 'fail'
                    ? 'Обнаружены критичные ошибки BIM'
                    : 'Есть рекомендации перед экспортом'}
                </span>
              </div>
              <span className="font-mono text-[11px] tabular-nums">
                {qaReport.passCount}/{qaReport.checks.length} OK
              </span>
            </div>
          </div>

          {/* Быстрые авто-фиксы при наличии рассинхрона или пустых inwardOffset */}
          {(qaReport.connectorDrifts.length > 0 || qaReport.missingInwardIds.length > 0) && (
            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-slate-500">
                Быстрое исправление коннекторов
              </div>
              <div className="flex flex-wrap gap-2">
                {qaReport.connectorDrifts.length > 0 && (
                  <button
                    type="button"
                    onClick={onSyncAllConnectors2DTo3D}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
                  >
                    <Cable className="w-3.5 h-3.5" />
                    <span>Выровнять 3D по 2D ({qaReport.connectorDrifts.length})</span>
                  </button>
                )}
                {qaReport.missingInwardIds.length > 0 && (
                  <button
                    type="button"
                    onClick={onFillMissingInwardOffsets}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                  >
                    <Ruler className="w-3.5 h-3.5 text-blue-600" />
                    <span>Заполнить заход ({qaReport.missingInwardIds.length})</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Переключатель предпросмотра санитайзинга Revit в 3D */}
          {component.geometry3dJson && (
            <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/70">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900">
                  Режим Revit ShortCurve (≥ 0.85 мм)
                </div>
                <div className="text-[11px] text-slate-500">
                  Показать геометрию после санитайзинга и Diff &lt;0.85 мм в 3D
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={revitSanitizePreview}
                onClick={onToggleRevitSanitizePreview}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors shrink-0 cursor-pointer ${
                  revitSanitizePreview
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {revitSanitizePreview ? 'Включён' : 'Исходная'}
              </button>
            </div>
          )}

          {/* Список проверок */}
          <div className="space-y-2">
            <div className="text-[11px] font-semibold text-slate-500">
              Инварианты RuBIM и САПР
            </div>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden bg-white">
              {qaReport.checks.map((check) => (
                <div key={check.id} className="p-3 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      {check.severity === 'pass' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      ) : check.severity === 'fail' ? (
                        <ShieldAlert className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900">
                          {check.title}
                        </div>
                        <div className="text-[11px] text-slate-600 leading-snug mt-0.5">
                          {check.summary}
                        </div>
                      </div>
                    </div>

                    {check.actionTarget && check.actionLabel && (
                      <button
                        type="button"
                        onClick={() => {
                          if (check.actionTarget === 'studio') {
                            onOpenInStudio();
                          } else {
                            onChangeTab(check.actionTarget as TestBenchTab);
                          }
                        }}
                        className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 shrink-0 cursor-pointer whitespace-nowrap"
                      >
                        {check.actionLabel} →
                      </button>
                    )}
                  </div>

                  {check.details && check.details.length > 0 && (
                    <ul className="pl-5.5 space-y-0.5 text-[11px] font-mono text-slate-500">
                      {check.details.slice(0, 4).map((note, idx) => (
                        <li key={idx} className="truncate" title={note}>
                          · {note}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Калькулятор L_cut (заход трубы/жилы) */}
          {caps.supportsConnectors && connectors.length > 0 && (
            <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900">
                  Проверка формулы резки L_cut
                </span>
                <span className="text-[11px] font-mono text-slate-500">
                  inwardOffsetMm
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <label className="space-y-1">
                  <span className="block text-[10px] text-slate-500">Участок, мм</span>
                  <input
                    type="number"
                    min={10}
                    step={50}
                    value={lModelMm}
                    onChange={(e) => setLModelMm(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-500"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[10px] text-slate-500">Порт A</span>
                  <select
                    value={connA?.id ?? ''}
                    onChange={(e) => setConnAId(e.target.value)}
                    className="w-full px-1.5 py-1 text-xs font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-500"
                  >
                    {connectors.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label} ({c.inwardOffsetMm ?? 0})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="block text-[10px] text-slate-500">Порт B</span>
                  <select
                    value={connB?.id ?? ''}
                    onChange={(e) => setConnBId(e.target.value)}
                    className="w-full px-1.5 py-1 text-xs font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-500"
                  >
                    {connectors.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label} ({c.inwardOffsetMm ?? 0})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="flex items-center justify-between pt-1.5 border-t border-slate-200 text-xs">
                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                  {lModelMm} + {inwardA} + {inwardB}
                </span>
                <span className="font-mono font-bold text-blue-700 tabular-nums">
                  L_cut = {lCutMm} мм
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {resolvedTab === 'params' && (
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Переключатель наложения коннекторов на 2D/3D */}
          {caps.supportsConnectors && (
            <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/70">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900">
                  Отображать точки подключения
                </div>
                <div className="text-[11px] text-slate-500">
                  Показывать порты и векторы на 2D и 3D сцене
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={showConnectorsOverlay}
                onClick={onToggleConnectorsOverlay}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors shrink-0 cursor-pointer ${
                  showConnectorsOverlay
                    ? 'bg-blue-600 border-blue-600 text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {showConnectorsOverlay ? 'Показаны' : 'Скрыты'}
              </button>
            </div>
          )}

          {/* Параметрический блок для клапанов STOUT */}
          {isParametricValve && component.meta.parametricSpec && (
            <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">
                  Арматурный конфигуратор
                </span>
                <span className="font-mono text-[11px] text-sky-700 font-semibold">
                  DN{paramDn}
                </span>
              </div>

              <div className="space-y-1.5">
                <span className="block text-[11px] font-medium text-slate-500">
                  Типоразмер DN
                </span>
                <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-lg">
                  {component.meta.parametricSpec.dnOptions.map((dn) => (
                    <button
                      key={dn}
                      type="button"
                      onClick={() => onParamDnChange(dn)}
                      className={`py-1.5 text-xs font-mono font-bold rounded-md transition-colors cursor-pointer ${
                        paramDn === dn
                          ? 'bg-white text-sky-700 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      DN{dn}
                    </button>
                  ))}
                </div>
              </div>

              {isParametricMixValve && (
                <>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-600">Положение шкалы</span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        {paramMix} / 10
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="10"
                      step="0.5"
                      value={paramMix}
                      onChange={(e) => onParamMixChange(parseFloat(e.target.value))}
                      className="w-full accent-sky-600 cursor-pointer"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-medium text-slate-500">
                      Схема потока УГО
                    </span>
                    <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                      {(['L', 'T'] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => onParamPortModeChange(mode)}
                          className={`py-1.5 text-xs font-mono font-bold rounded-md transition-colors cursor-pointer ${
                            paramPortMode === mode
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {mode}-port
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {isParametricAngleValve && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600">Поворот ручки-бабочки</span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      {Math.round(paramHandleAngleDeg)}°
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onParamHandleAngleChange(0)}
                      className={`py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                        paramHandleAngleDeg < 45
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      Открыт (0°)
                    </button>
                    <button
                      type="button"
                      onClick={() => onParamHandleAngleChange(90)}
                      className={`py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                        paramHandleAngleDeg >= 45
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      Закрыт (90°)
                    </button>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="90"
                    step="5"
                    value={paramHandleAngleDeg}
                    onChange={(e) => onParamHandleAngleChange(parseFloat(e.target.value))}
                    className="w-full accent-sky-600 cursor-pointer"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600">Заход резьбы (inwardOffset)</span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {paramInwardOffset} мм
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="30"
                  step="0.5"
                  value={paramInwardOffset}
                  onChange={(e) => onParamInwardChange(parseFloat(e.target.value))}
                  className="w-full accent-sky-600 cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onToggleFlowArrows}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                    showFlowArrows
                      ? 'bg-sky-600 border-sky-600 text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Droplets className="w-3.5 h-3.5" />
                  <span>Стрелки потоков</span>
                </button>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                  {isParametricAngleValve
                    ? `G ${getStoutAngleValveSpec(paramDn).thread} · Kvs ${getStoutAngleValveSpec(paramDn).kvs}`
                    : `G ${getStoutValveSpec(paramDn).thread} · Kvs ${getStoutValveSpec(paramDn).kvs}`}
                </span>
              </div>
            </div>
          )}

          {/* Переключатель специализированной панели конфигуратора (рамки, лючки, свет, вентиляция) */}
          {hasSpecializedConfigurator && onToggleParametricDrawer && (
            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-900">
                  Специализированный конфигуратор
                </div>
                <button
                  type="button"
                  onClick={onToggleParametricDrawer}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                >
                  {showParametricDrawer ? 'Свернуть панель' : 'Развернуть панель'}
                </button>
              </div>
              <p className="text-[11px] text-slate-500 leading-snug">
                Для этой серии доступна расширенная матрица постов, отделки, длины и расчёта аэродинамики / спецификации.
              </p>
            </div>
          )}

          {/* Flex-тест габаритов для декларативных 3D-моделей */}
          {component.geometry3dJson && !isParametricValve && !hasSpecializedConfigurator && (
            <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    Flex-тест габаритов (Revit / GDL)
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Проверка поведения геометрии и портов при растяжении
                  </div>
                </div>
                {flexIsActive && (
                  <button
                    type="button"
                    onClick={onResetFlexDims}
                    className="flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Сброс</span>
                  </button>
                )}
              </div>

              {/* Быстрые пресеты масштаба */}
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg text-xs">
                {[
                  { label: '0.8× Min', k: 0.8 },
                  { label: '1.0× Номинал', k: 1.0 },
                  { label: '1.4× Max', k: 1.4 },
                ].map((preset) => {
                  const targetW = +(baseDims.width * preset.k).toFixed(1);
                  const isCurrent = Math.abs(flexDims.width - targetW) < 0.2;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        onChangeFlexDims({
                          width: +(baseDims.width * preset.k).toFixed(1),
                          height: +(baseDims.height * preset.k).toFixed(1),
                          depth: +(baseDims.depth * preset.k).toFixed(1),
                        })
                      }
                      className={`py-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                        isCurrent
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { key: 'width', label: 'Ширина X', base: baseDims.width },
                    { key: 'height', label: 'Высота Z', base: baseDims.height },
                    { key: 'depth', label: 'Глубина Y', base: baseDims.depth },
                  ] as const
                ).map((axis) => (
                  <label key={axis.key} className="space-y-1">
                    <span className="block text-[10px] text-slate-500">
                      {axis.label}
                    </span>
                    <input
                      type="number"
                      min={4}
                      step={1}
                      value={flexDims[axis.key]}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        if (!Number.isNaN(val) && val >= 2) {
                          onChangeFlexDims({ ...flexDims, [axis.key]: val });
                        }
                      }}
                      className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:border-blue-500"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Переход к полному редактированию параметрики в Студии */}
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
            <div className="text-xs font-semibold text-slate-900">
              Редактор опорных плоскостей и C# / GDL
            </div>
            <p className="text-[11px] text-slate-500 leading-snug">
              Для редактирования узлов 3d.json, привязок к Reference Planes и компиляции семейств откройте модель в Студии BIM-мастера.
            </p>
            <button
              type="button"
              onClick={onOpenInStudio}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Открыть в Студии BIM-мастера</span>
            </button>
          </div>
        </div>
      )}

      {resolvedTab === 'connectors' && caps.supportsConnectors && (
        <ConnectorPanel
          embedded
          componentCode={component.code}
          componentDomain={caps.domain}
          dimensionsMm={effectiveDims}
          connectors={connectors}
          selectedId={selectedConnectorId}
          hoveredId={hoveredConnectorId}
          onSelect={onSelectConnector}
          onHover={onHoverConnector}
          onChangeConnectors={onChangeConnectors}
          onSave={onSaveConnectors}
          onReset={onResetConnectors}
          isSaving={isSavingConnectors}
          hasUnsavedChanges={hasUnsavedConnectors}
          saveStatus={saveStatus}
          saveError={saveError}
          pickMode2D={pickMode2D}
          onTogglePickMode2D={onTogglePickMode2D}
          pickMode3D={pickMode3D}
          onTogglePickMode3D={onTogglePickMode3D}
          autoSync2D3D={autoSync2D3D}
          onToggleAutoSync={onToggleAutoSync}
        />
      )}

      {resolvedTab === 'passport' && (
        <BimInspectorPanel
          embedded
          component={component}
          dimensionsMm={effectiveDims}
          connectorsCount={connectors.length}
          frameConfig={frameConfig}
          floorBoxConfig={floorBoxConfig}
          rubimExportQuery={rubimExportQuery}
          isFavorite={isFavorite}
          onToggleFavorite={onToggleFavorite}
          isInCompare={isInCompare}
          onToggleCompare={onToggleCompare}
          onOpenCodeModal={onOpenCodeModal}
          onOpenConnectors={
            caps.supportsConnectors
              ? () => onChangeTab('connectors')
              : undefined
          }
          onOpenInStudio={onOpenInStudio}
          onClose={onClose}
        />
      )}

      {resolvedTab === 'ai' && (
        <AiCopilotPanel
          activeComponent={component}
          messages={aiMessages}
          onSendPrompt={onAiSendPrompt}
          onClearChat={onAiClearChat}
          isSending={isAiSending}
          thinkingMode={aiThinkingMode}
          onChangeThinkingMode={onAiChangeThinkingMode}
          attachments={aiAttachments}
          onAddAttachments={onAiAddAttachments}
          onRemoveAttachment={onAiRemoveAttachment}
          pickedElements={pickedSceneElements}
          onRemovePickedElement={onRemovePickedElement}
          onClearPickedElements={onClearPickedElements}
          aiPickMode={aiPickMode}
          onToggleAiPickMode={onToggleAiPickMode}
          activeDraft={aiPreviewDraft}
          onPreviewDraft={onPreviewAiDraft}
          externalMcpServers={externalMcpServers}
          onOpenMcpHub={onOpenMcpHub}
        />
      )}
    </aside>
  );
}
