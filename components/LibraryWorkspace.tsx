'use client';

import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import {
  Menu,
  Code,
  Box,
  FileCode2,
  Columns2,
  Workflow,
  Database,
  GitFork,
  Layers,
  Sliders,
  Package,
  LayoutGrid,
  Eye,
  Scale,
  ChevronRight,
  Wrench,
  Search,
  PanelRight,
  ShieldCheck,
  AlertTriangle,
  ShieldAlert,
  Maximize2,
  Minimize2,
  Plus,
  Cable,
  Star,
  Sparkles,
  Plug,
  CheckCircle2,
  RotateCcw,
  PanelLeftOpen,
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
  LibraryScanResult,
} from '@/lib/library-types';
import type { SchemeRecord } from '@/lib/scheme-types';
import { directionFor2DSide, directionFor3DSide, isPipeConnector } from '@/lib/connectors-utils';
import {
  flattenCategoryTree,
  parseCategoryPath,
  RECOMMENDED_CATEGORY_PRESETS,
  resolveComponentCapabilities,
} from '@/lib/category-profiles';
import { evaluateComponentBimQa } from '@/lib/bim-qa';
import { flexConnectorsForDimensions, flexGeometry3DSpec } from '@/lib/parametric-flex';
import { sanitizeGeometry3DForRevit } from '@/lib/revit-geometry-sanitizer';
import {
  generateStoutValve2DSvg,
  generateStoutValveConnectors,
  generateStoutValveUgoSvg,
  getStoutValveDimensionsMm,
  getStoutValveSpec,
} from '@/lib/parametric-valve';
import {
  applyStoutAngleValveConfigToComponent,
  generateStoutAngleValve2DSvg,
  generateStoutAngleValveConnectors,
  getStoutAngleValveSpec,
  serializeAngleValveStateQuery,
} from '@/lib/parametric-angle-valve';
import {
  getFrameSeriesInfo,
  resolveFrameArticleInSeries,
} from '@/lib/frame-catalog';
import {
  type FrameParametricState,
  generateFrame2DSvg,
  generateFrame3DJson,
  generateFrameConnectors,
  generateFrameUgoSvg,
  getDefaultFrameState,
  getFrameColorMeta,
  getFrameDimensionsMm,
  getFrameInstallationMeta,
  serializeFrameStateQuery,
} from '@/lib/parametric-frame';
import {
  type FloorBoxParametricState,
  generateFloorBox2DSvg,
  generateFloorBox3DJson,
  generateFloorBoxConnectors,
  generateFloorBoxUgoSvg,
  getDefaultFloorBoxState,
  getFloorBoxDimensionsMm,
  getFloorBoxFinishMeta,
  getFloorBoxFloorMeta,
  resolveFloorBoxMountingBox,
  serializeFloorBoxStateQuery,
} from '@/lib/parametric-floor-box';
import {
  type LightingParametricState,
  applyLightingConfigToComponent,
  generateLightingConnectors,
  getDefaultLightingState,
  serializeLightingStateQuery,
} from '@/lib/parametric-lighting';
import {
  type SlotDiffuserParametricState,
  applySlotDiffuserConfigToComponent,
  generateSlotDiffuserConnectors,
  getDefaultSlotDiffuserState,
  serializeSlotDiffuserStateQuery,
} from '@/lib/parametric-ventilation';
import {
  type WaterOutletParametricState,
  applyWaterOutletConfigToComponent,
  generateWaterOutletConnectors,
  getDefaultWaterOutletState,
  serializeWaterOutletStateQuery,
} from '@/lib/parametric-water-outlet';
import {
  type ManifoldParametricState,
  applyManifoldConfigToComponent,
  generateManifoldConnectors,
  getDefaultManifoldState,
  serializeManifoldStateQuery,
} from '@/lib/parametric-manifold';
import SidebarTree from './SidebarTree';
import Component2DViewer from './Component2DViewer';
import ComponentUgoViewer from './ComponentUgoViewer';
import type { PickPlace3DHit } from './Component3DViewer';
import CatalogGridView from './CatalogGridView';
import FrameConfiguratorBar from './FrameConfiguratorBar';
import FloorBoxConfiguratorBar from './FloorBoxConfiguratorBar';
import LightingConfiguratorBar from './LightingConfiguratorBar';
import VentilationConfiguratorBar from './VentilationConfiguratorBar';
import WaterOutletConfiguratorBar from './WaterOutletConfiguratorBar';
import ManifoldConfiguratorBar from './ManifoldConfiguratorBar';
import TestBenchPanel, { type TestBenchTab } from './TestBenchPanel';
import type { CommandPaletteAction } from './CommandPalette';

const Component3DViewer = dynamic(() => import('./Component3DViewer'), {
  ssr: false,
  loading: () => (
    <div className="flex-1 flex items-center justify-center bg-slate-950/5 text-xs font-mono text-slate-500">
      Загрузка 3D-движка...
    </div>
  ),
});
const CodeInspectorModal = dynamic(() => import('./CodeInspectorModal'), { ssr: false });
const AddComponentModal = dynamic(() => import('./AddComponentModal'), { ssr: false });
const DbImportExportModal = dynamic(() => import('./DbImportExportModal'), { ssr: false });
const CadConvertModal = dynamic(() => import('./CadConvertModal'), { ssr: false });
const SchemesWorkspace = dynamic(() => import('./SchemesWorkspace'), { ssr: false });
const CompareModal = dynamic(() => import('./CompareModal'), { ssr: false });
const BimStudioWorkspace = dynamic(() => import('./BimStudioWorkspace'), { ssr: false });
const CommandPalette = dynamic(() => import('./CommandPalette'), { ssr: false });
const McpHubModal = dynamic(() => import('./McpHubModal'), { ssr: false });

interface LibraryWorkspaceProps {
  initialLibrary: LibraryScanResult;
  initialSchemes: SchemeRecord[];
}

type ViewMode = 'all' | 'ugo' | '2d' | '3d';
type WorkspaceTab = 'catalog' | 'studio' | 'schemes' | 'cad-viewer';
type CatalogDisplayMode = 'viewer' | 'grid';

const FAVORITES_STORAGE_KEY = 'rubim_favorites_v1';
const RECENT_IDS_STORAGE_KEY = 'rubim_recent_ids_v1';
const MCP_SERVERS_STORAGE_KEY = 'rubim_external_mcp_servers_v1';
const FAVORITES_CHANGE_EVENT = 'rubim-favorites-change';
const EMPTY_FAVORITES = new Set<string>();

let cachedFavRaw: string | null = null;
let cachedFavSet: Set<string> = EMPTY_FAVORITES;

function subscribeFavorites(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onChange = () => callback();
  window.addEventListener('storage', onChange);
  window.addEventListener(FAVORITES_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(FAVORITES_CHANGE_EVENT, onChange);
  };
}

function getFavoritesSnapshot(): Set<string> {
  if (typeof window === 'undefined') return EMPTY_FAVORITES;
  try {
    const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (raw === cachedFavRaw) return cachedFavSet;
    cachedFavRaw = raw;
    if (!raw) {
      cachedFavSet = EMPTY_FAVORITES;
    } else {
      const parsed = JSON.parse(raw);
      cachedFavSet = Array.isArray(parsed)
        ? new Set(parsed.filter((x): x is string => typeof x === 'string'))
        : EMPTY_FAVORITES;
    }
    return cachedFavSet;
  } catch {
    return EMPTY_FAVORITES;
  }
}

function getFavoritesServerSnapshot(): Set<string> {
  return EMPTY_FAVORITES;
}

export default function LibraryWorkspace({
  initialLibrary,
  initialSchemes,
}: LibraryWorkspaceProps) {
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('catalog');
  const [catalogDisplayMode, setCatalogDisplayMode] = useState<CatalogDisplayMode>('viewer');
  const [library, setLibrary] = useState<LibraryScanResult>(initialLibrary);
  const [schemes, setSchemes] = useState<SchemeRecord[]>(initialSchemes);
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    const mrva = initialLibrary.components.find((c) => c.code === 'EKF_MRVA_63A');
    return mrva?.id ?? initialLibrary.components[0]?.id ?? null;
  });
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('__all__');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [showTestBench, setShowTestBench] = useState(true);
  const [testBenchTab, setTestBenchTab] = useState<TestBenchTab>('qa');
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [zenViewport, setZenViewport] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [showParametricDrawer, setShowParametricDrawer] = useState(true);
  const [revitSanitizePreview, setRevitSanitizePreview] = useState(false);
  const [flexDimsOverride, setFlexDimsOverride] = useState<{
    componentId: string;
    dims: DimensionsMm;
  } | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('all');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showCodeModal, setShowCodeModal] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showDbModal, setShowDbModal] = useState(false);

  // Состояние AI-ассистента, выбора 2D/3D элементов, черновика и MCP-шлюза
  const [aiMessages, setAiMessages] = useState<AiChatMessage[]>([]);
  const [aiThinkingMode, setAiThinkingMode] = useState<AiThinkingMode>('fast');
  const [aiAttachments, setAiAttachments] = useState<ChatFileAttachment[]>([]);
  const [pickedSceneElements, setPickedSceneElements] = useState<PickedSceneElement[]>([]);
  const [aiPickMode, setAiPickMode] = useState(false);
  const [isAiSending, setIsAiSending] = useState(false);
  const [aiPreviewDraft, setAiPreviewDraft] = useState<AiComponentDraft | null>(null);
  const [isAiDraftSaving, setIsAiDraftSaving] = useState(false);
  const [aiDraftSaveError, setAiDraftSaveError] = useState<string | null>(null);
  const [showMcpModal, setShowMcpModal] = useState(false);
  const [externalMcpServers, setExternalMcpServers] = useState<ExternalMcpServerConfig[]>([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(MCP_SERVERS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setExternalMcpServers(parsed as ExternalMcpServerConfig[]);
        }
      }
      const rawRecent = window.localStorage.getItem(RECENT_IDS_STORAGE_KEY);
      if (rawRecent) {
        const parsedRecent = JSON.parse(rawRecent);
        if (Array.isArray(parsedRecent)) {
          setRecentIds(
            parsedRecent.filter((x): x is string => typeof x === 'string').slice(0, 4)
          );
        }
      }
    } catch {
      // ignore invalid storage
    }
  }, []);

  const handleChangeExternalMcpServers = useCallback((next: ExternalMcpServerConfig[]) => {
    setExternalMcpServers(next);
    try {
      window.localStorage.setItem(MCP_SERVERS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const favoriteIds = useSyncExternalStore(
    subscribeFavorites,
    getFavoritesSnapshot,
    getFavoritesServerSnapshot
  );

  const toggleFavorite = useCallback((id: string) => {
    if (typeof window === 'undefined') return;
    const current = getFavoritesSnapshot();
    const next = new Set(current);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    try {
      window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(Array.from(next)));
      window.dispatchEvent(new Event(FAVORITES_CHANGE_EVENT));
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleCompare = useCallback((id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  }, []);

  const selectedComponent: LibraryComponent | null = useMemo(() => {
    if (!selectedId) return library.components[0] ?? null;
    return library.components.find((c) => c.id === selectedId) ?? library.components[0] ?? null;
  }, [library.components, selectedId]);

  // Состояние отображения и настройки коннекторов
  const [showConnectors, setShowConnectors] = useState(false);
  const [showFrameConnectorOverlay, setShowFrameConnectorOverlay] = useState(true);
  const [showFloorBoxConnectorOverlay, setShowFloorBoxConnectorOverlay] = useState(true);
  const [showLightingConnectorOverlay, setShowLightingConnectorOverlay] = useState(true);
  const [showVentConnectorOverlay, setShowVentConnectorOverlay] = useState(true);
  const [showWaterOutletConnectorOverlay, setShowWaterOutletConnectorOverlay] = useState(true);
  const [showManifoldConnectorOverlay, setShowManifoldConnectorOverlay] = useState(true);
  const [draftConnectors, setDraftConnectors] = useState<ComponentConnector[]>(() => {
    if (selectedComponent?.meta.parametricFrameSpec?.kind === 'electrical_frame_1_5') {
      return generateFrameConnectors(
        getDefaultFrameState(selectedComponent.meta.parametricFrameSpec)
      );
    }
    if (selectedComponent?.meta.parametricFloorBoxSpec?.kind === 'floor_popup_box') {
      return generateFloorBoxConnectors(
        getDefaultFloorBoxState(selectedComponent.meta.parametricFloorBoxSpec)
      );
    }
    if (selectedComponent?.meta.parametricLightingSpec) {
      return generateLightingConnectors(
        getDefaultLightingState(selectedComponent.meta.parametricLightingSpec)
      );
    }
    if (selectedComponent?.meta.parametricSlotDiffuserSpec) {
      return generateSlotDiffuserConnectors(
        getDefaultSlotDiffuserState(selectedComponent.meta.parametricSlotDiffuserSpec)
      );
    }
    if (selectedComponent?.meta.parametricWaterOutletSpec) {
      return generateWaterOutletConnectors(
        getDefaultWaterOutletState(selectedComponent.meta.parametricWaterOutletSpec)
      );
    }
    if (selectedComponent?.meta.parametricManifoldSpec) {
      return generateManifoldConnectors(
        getDefaultManifoldState(selectedComponent.meta.parametricManifoldSpec)
      );
    }
    return selectedComponent?.connectors ?? [];
  });
  const [selectedConnectorId, setSelectedConnectorId] = useState<string | null>(() => {
    if (selectedComponent?.meta.parametricFrameSpec?.kind === 'electrical_frame_1_5') {
      return (
        generateFrameConnectors(
          getDefaultFrameState(selectedComponent.meta.parametricFrameSpec)
        )[0]?.id ?? null
      );
    }
    if (selectedComponent?.meta.parametricFloorBoxSpec?.kind === 'floor_popup_box') {
      return (
        generateFloorBoxConnectors(
          getDefaultFloorBoxState(selectedComponent.meta.parametricFloorBoxSpec)
        )[0]?.id ?? null
      );
    }
    if (selectedComponent?.meta.parametricLightingSpec) {
      return (
        generateLightingConnectors(
          getDefaultLightingState(selectedComponent.meta.parametricLightingSpec)
        )[0]?.id ?? null
      );
    }
    if (selectedComponent?.meta.parametricSlotDiffuserSpec) {
      return (
        generateSlotDiffuserConnectors(
          getDefaultSlotDiffuserState(selectedComponent.meta.parametricSlotDiffuserSpec)
        )[0]?.id ?? null
      );
    }
    if (selectedComponent?.meta.parametricWaterOutletSpec) {
      return (
        generateWaterOutletConnectors(
          getDefaultWaterOutletState(selectedComponent.meta.parametricWaterOutletSpec)
        )[0]?.id ?? null
      );
    }
    if (selectedComponent?.meta.parametricManifoldSpec) {
      return (
        generateManifoldConnectors(
          getDefaultManifoldState(selectedComponent.meta.parametricManifoldSpec)
        )[0]?.id ?? null
      );
    }
    return selectedComponent?.connectors?.[0]?.id ?? null;
  });
  const [hasUnsavedConnectors, setHasUnsavedConnectors] = useState(false);
  const [isSavingConnectors, setIsSavingConnectors] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pickMode2D, setPickMode2D] = useState(false);
  const [pickMode3D, setPickMode3D] = useState(false);
  const [autoSync2D3D, setAutoSync2D3D] = useState(true);
  const [hoveredConnectorId, setHoveredConnectorId] = useState<string | null>(null);

  // Параметрические настройки (для арматуры/клапанов с meta.parametricSpec)
  const [paramDn, setParamDn] = useState<number>(
    () => selectedComponent?.meta.parametricSpec?.defaultDn ?? 20
  );
  const [paramMix, setParamMix] = useState<number>(
    () => selectedComponent?.meta.parametricSpec?.defaultMixPosition ?? 5
  );
  const [paramPortMode, setParamPortMode] = useState<'L' | 'T'>(
    () => selectedComponent?.meta.parametricSpec?.defaultPortMode ?? 'L'
  );
  const [paramHandleAngleDeg, setParamHandleAngleDeg] = useState<number>(
    () => selectedComponent?.meta.parametricSpec?.defaultHandleAngleDeg ?? 0
  );
  const [paramInwardOffset, setParamInwardOffset] = useState<number>(() => {
    if (selectedComponent?.connectors?.[0]?.inwardOffsetMm !== undefined) {
      return selectedComponent.connectors[0].inwardOffsetMm;
    }
    if (selectedComponent?.meta.parametricSpec?.defaultInwardOffsetMm !== undefined) {
      return selectedComponent.meta.parametricSpec.defaultInwardOffsetMm;
    }
    const defDn = selectedComponent?.meta.parametricSpec?.defaultDn ?? 20;
    return selectedComponent?.meta.parametricSpec?.kind === 'angle_ball_valve_union'
      ? getStoutAngleValveSpec(defDn).l1
      : getStoutValveSpec(defDn).threadDepthMm;
  });
  const [showFlowArrows, setShowFlowArrows] = useState(true);

  // Параметрические настройки (для электроустановочной рамки 1–5 постов с подбором подрозетников)
  const [frameState, setFrameState] = useState<FrameParametricState>(() =>
    getDefaultFrameState(selectedComponent?.meta.parametricFrameSpec)
  );

  // Параметрические настройки (для выдвижного напольного блока под розетки Keystone)
  const [floorBoxState, setFloorBoxState] = useState<FloorBoxParametricState>(() =>
    getDefaultFloorBoxState(selectedComponent?.meta.parametricFloorBoxSpec)
  );

  // Параметрические настройки (для трековых систем и LED-профилей)
  const [lightingState, setLightingState] = useState<LightingParametricState>(() =>
    getDefaultLightingState(selectedComponent?.meta.parametricLightingSpec)
  );

  // Параметрические настройки (для щелевых вентиляционных решёток с КСД)
  const [ventState, setVentState] = useState<SlotDiffuserParametricState>(() =>
    getDefaultSlotDiffuserState(selectedComponent?.meta.parametricSlotDiffuserSpec)
  );

  // Параметрические настройки (для водорозеток на монтажной планке ГВС/ХВС/Сифон)
  const [waterOutletState, setWaterOutletState] = useState<WaterOutletParametricState>(() =>
    getDefaultWaterOutletState(selectedComponent?.meta.parametricWaterOutletSpec)
  );

  // Параметрические настройки (для коллектора отопления / тёплого пола 2–12 отводов)
  const [manifoldState, setManifoldState] = useState<ManifoldParametricState>(() =>
    getDefaultManifoldState(selectedComponent?.meta.parametricManifoldSpec)
  );

  const selectComponent = useCallback((comp: LibraryComponent) => {
    const nextCaps = resolveComponentCapabilities(comp);
    setSelectedId(comp.id);
    setRecentIds((prev) => {
      const next = [comp.id, ...prev.filter((id) => id !== comp.id)].slice(0, 4);
      try {
        window.localStorage.setItem(RECENT_IDS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
    setHasUnsavedConnectors(false);
    setSaveStatus('idle');
    setSaveError(null);
    setPickMode2D(false);
    setPickMode3D(false);
    setAiPickMode(false);
    setAiPreviewDraft(null);
    setAiDraftSaveError(null);
    setPickedSceneElements([]);
    setFlexDimsOverride(null);
    setRevitSanitizePreview(false);
    if (!nextCaps.supportsConnectors) {
      setShowConnectors(false);
    }
    if (comp.meta.parametricFrameSpec?.kind === 'electrical_frame_1_5') {
      const defFrame = getDefaultFrameState(comp.meta.parametricFrameSpec);
      const nextFrameConns = generateFrameConnectors(defFrame);
      setFrameState(defFrame);
      setDraftConnectors(nextFrameConns);
      setSelectedConnectorId(nextFrameConns[0]?.id ?? null);
      setShowFrameConnectorOverlay(true);
    } else if (comp.meta.parametricFloorBoxSpec?.kind === 'floor_popup_box') {
      const defBox = getDefaultFloorBoxState(comp.meta.parametricFloorBoxSpec);
      const nextBoxConns = generateFloorBoxConnectors(defBox);
      setFloorBoxState(defBox);
      setDraftConnectors(nextBoxConns);
      setSelectedConnectorId(nextBoxConns[0]?.id ?? null);
      setShowFloorBoxConnectorOverlay(true);
    } else if (comp.meta.parametricLightingSpec) {
      const defLight = getDefaultLightingState(comp.meta.parametricLightingSpec);
      const nextLightConns = generateLightingConnectors(defLight);
      setLightingState(defLight);
      setDraftConnectors(nextLightConns);
      setSelectedConnectorId(nextLightConns[0]?.id ?? null);
      setShowLightingConnectorOverlay(true);
    } else if (comp.meta.parametricSlotDiffuserSpec) {
      const defVent = getDefaultSlotDiffuserState(comp.meta.parametricSlotDiffuserSpec);
      const nextVentConns = generateSlotDiffuserConnectors(defVent);
      setVentState(defVent);
      setDraftConnectors(nextVentConns);
      setSelectedConnectorId(nextVentConns[0]?.id ?? null);
      setShowVentConnectorOverlay(true);
    } else if (comp.meta.parametricWaterOutletSpec) {
      const defWaterOutlet = getDefaultWaterOutletState(comp.meta.parametricWaterOutletSpec);
      const nextWaterConns = generateWaterOutletConnectors(defWaterOutlet);
      setWaterOutletState(defWaterOutlet);
      setDraftConnectors(nextWaterConns);
      setSelectedConnectorId(nextWaterConns[0]?.id ?? null);
      setShowWaterOutletConnectorOverlay(true);
    } else if (comp.meta.parametricManifoldSpec) {
      const defManifold = getDefaultManifoldState(comp.meta.parametricManifoldSpec);
      const nextManifoldConns = generateManifoldConnectors(defManifold);
      setManifoldState(defManifold);
      setDraftConnectors(nextManifoldConns);
      setSelectedConnectorId(nextManifoldConns[0]?.id ?? null);
      setShowManifoldConnectorOverlay(true);
    } else {
      setDraftConnectors(comp.connectors ?? []);
      setSelectedConnectorId(comp.connectors?.[0]?.id ?? null);
    }
    if (comp.meta.parametricSpec) {
      const defDn = comp.meta.parametricSpec.defaultDn ?? 20;
      setParamDn(defDn);
      setParamMix(comp.meta.parametricSpec.defaultMixPosition ?? 5);
      setParamPortMode(comp.meta.parametricSpec.defaultPortMode ?? 'L');
      setParamHandleAngleDeg(comp.meta.parametricSpec.defaultHandleAngleDeg ?? 0);
      const fallbackInward =
        comp.meta.parametricSpec.kind === 'angle_ball_valve_union'
          ? getStoutAngleValveSpec(defDn).l1
          : getStoutValveSpec(defDn).threadDepthMm;
      setParamInwardOffset(
        comp.connectors?.[0]?.inwardOffsetMm ??
          comp.meta.parametricSpec.defaultInwardOffsetMm ??
          fallbackInward
      );
      setShowFlowArrows(true);
    }
  }, []);

  const checkLibraryUpdates = useCallback(
    async (manual = false) => {
      if (manual) setIsRefreshing(true);
      try {
        const res = await fetch(
          `/api/library?fingerprint=${encodeURIComponent(library.fingerprint)}`,
          { cache: 'no-store' }
        );
        if (!res.ok) return;
        const data = await res.json();
        if (!data.unchanged && data.components) {
          setLibrary(data);
          if (!hasUnsavedConnectors && selectedId) {
            const updatedComp = (data.components as LibraryComponent[]).find(
              (c) => c.id === selectedId
            );
            if (
              updatedComp &&
              updatedComp.meta.parametricSpec?.kind !== 'angle_ball_valve_union' &&
              updatedComp.meta.parametricSpec?.kind !== 'three_way_mixing_valve' &&
              updatedComp.meta.parametricFrameSpec?.kind !== 'electrical_frame_1_5' &&
              updatedComp.meta.parametricFloorBoxSpec?.kind !== 'floor_popup_box' &&
              !updatedComp.meta.parametricLightingSpec &&
              !updatedComp.meta.parametricSlotDiffuserSpec &&
              !updatedComp.meta.parametricWaterOutletSpec &&
              !updatedComp.meta.parametricManifoldSpec
            ) {
              setDraftConnectors(updatedComp.connectors ?? []);
            }
          }
        }
      } catch {
        // Игнорируем временные сетевые сбои при фоновом опросе
      } finally {
        if (manual) setIsRefreshing(false);
      }
    },
    [library.fingerprint, hasUnsavedConnectors, selectedId]
  );

  // Автоматическое обновление при добавлении новых файлов/папок в /library
  useEffect(() => {
    const initialTimer = setTimeout(() => {
      checkLibraryUpdates(false);
    }, 300);
    const interval = setInterval(() => {
      checkLibraryUpdates(false);
    }, 4000);
    const onFocus = () => checkLibraryUpdates(false);
    window.addEventListener('focus', onFocus);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [checkLibraryUpdates]);

  const flatCategories = useMemo(
    () => flattenCategoryTree(library.categories),
    [library.categories]
  );

  const activeCategoryOption = useMemo(
    () => flatCategories.find((c) => c.id === selectedCategoryId) ?? null,
    [flatCategories, selectedCategoryId]
  );

  const effectiveCategoryId = activeCategoryOption ? activeCategoryOption.id : '__all__';

  const gridFilteredComponents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return library.components.filter((comp) => {
      if (effectiveCategoryId !== '__all__') {
        const compCatPath = comp.categoryPath.join('/');
        if (
          compCatPath !== effectiveCategoryId &&
          !compCatPath.startsWith(`${effectiveCategoryId}/`)
        ) {
          return false;
        }
      }
      if (onlyFavorites && !favoriteIds.has(comp.id)) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        comp.code,
        comp.meta.title,
        comp.meta.manufacturer,
        comp.meta.article,
        comp.meta.material,
        comp.categoryPath.join(' / '),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [library.components, effectiveCategoryId, onlyFavorites, favoriteIds, searchQuery]);

  const compareComponents = useMemo(
    () =>
      compareIds
        .map((id) => library.components.find((c) => c.id === id))
        .filter((c): c is LibraryComponent => Boolean(c)),
    [library.components, compareIds]
  );

  const existingCategoryNames = useMemo(() => {
    const fromTree = flatCategories
      .map((c) => c.pathLabel)
      .filter((n) => n !== 'Без категории');
    const merged = new Set<string>(fromTree);
    for (const preset of RECOMMENDED_CATEGORY_PRESETS) {
      merged.add(preset.pathLabel);
    }
    return Array.from(merged);
  }, [flatCategories]);

  const isParametricMixValve =
    selectedComponent?.meta.parametricSpec?.kind === 'three_way_mixing_valve';
  const isParametricAngleValve =
    selectedComponent?.meta.parametricSpec?.kind === 'angle_ball_valve_union';
  const isParametricValve = isParametricMixValve || isParametricAngleValve;
  const isParametricFrame =
    selectedComponent?.meta.parametricFrameSpec?.kind === 'electrical_frame_1_5';
  const isParametricFloorBox =
    selectedComponent?.meta.parametricFloorBoxSpec?.kind === 'floor_popup_box';
  const isParametricLighting = Boolean(selectedComponent?.meta.parametricLightingSpec);
  const isParametricSlotDiffuser = Boolean(selectedComponent?.meta.parametricSlotDiffuserSpec);
  const isParametricWaterOutlet = Boolean(selectedComponent?.meta.parametricWaterOutletSpec);
  const isParametricManifold = Boolean(selectedComponent?.meta.parametricManifoldSpec);

  const effectiveComponent: LibraryComponent | null = useMemo(() => {
    if (!selectedComponent) return null;
    if (selectedComponent.meta.parametricSpec?.kind === 'three_way_mixing_valve') {
      const nextDims = getStoutValveDimensionsMm(paramDn);
      return {
        ...selectedComponent,
        svgContent: generateStoutValve2DSvg({
          dn: paramDn,
          mixPosition: paramMix,
          showFlowArrows,
          inwardOffsetMm: paramInwardOffset,
        }),
        ugoSvgContent: generateStoutValveUgoSvg({
          dn: paramDn,
          mixPosition: paramMix,
          portMode: paramPortMode,
        }),
        meta: {
          ...selectedComponent.meta,
          dimensionsMm: nextDims,
        },
      };
    }
    if (selectedComponent.meta.parametricSpec?.kind === 'angle_ball_valve_union') {
      const applied = applyStoutAngleValveConfigToComponent(selectedComponent, {
        dn: paramDn,
        handleAngleDeg: paramHandleAngleDeg,
        inwardOffsetMm: paramInwardOffset,
      });
      return {
        ...applied,
        svgContent: generateStoutAngleValve2DSvg({
          dn: paramDn,
          handleAngleDeg: paramHandleAngleDeg,
          showFlowArrows,
          inwardOffsetMm: paramInwardOffset,
        }),
        connectors:
          draftConnectors.length > 0 || applied.connectors.length === 0
            ? draftConnectors
            : applied.connectors,
      };
    }
    if (selectedComponent.meta.parametricFrameSpec?.kind === 'electrical_frame_1_5') {
      const series = getFrameSeriesInfo(frameState.seriesId);
      const nextDims = getFrameDimensionsMm(frameState);
      const nextConns = generateFrameConnectors(frameState);
      const next3dJson = generateFrame3DJson(frameState);
      const instMeta = getFrameInstallationMeta(frameState.installationType);
      const colorMeta = getFrameColorMeta(frameState.color);
      const frameArt = resolveFrameArticleInSeries(
        series.id,
        frameState.postsCount,
        frameState.installationType
      );
      return {
        ...selectedComponent,
        svgContent: generateFrame2DSvg(frameState),
        ugoSvgContent: generateFrameUgoSvg(frameState),
        geometry3dJson: next3dJson,
        geometry3dContent: JSON.stringify(next3dJson, null, 2),
        connectors: draftConnectors.length > 0 || nextConns.length === 0 ? draftConnectors : nextConns,
        meta: {
          ...selectedComponent.meta,
          manufacturer: `${series.manufacturerName} · ${series.name} (${series.systemLabel})`,
          article: frameArt.article ?? frameArt.articleDisplay,
          dimensionsMm: nextDims,
          poles: `${frameState.postsCount} ${series.isModularUnits ? 'модуль(ей)' : 'пост(ов)'} · ${series.systemLabel}`,
          ipRating: series.ipRating ?? selectedComponent.meta.ipRating ?? 'IP20',
          finish: colorMeta.label,
          mounting: instMeta.mountingText,
        },
      };
    }
    if (selectedComponent.meta.parametricFloorBoxSpec?.kind === 'floor_popup_box') {
      const nextDims = getFloorBoxDimensionsMm(floorBoxState);
      const nextConns = generateFloorBoxConnectors(floorBoxState);
      const next3dJson = generateFloorBox3DJson(floorBoxState);
      const floorMeta = getFloorBoxFloorMeta(floorBoxState.floorType);
      const finishMeta = getFloorBoxFinishMeta(floorBoxState.finish);
      const mounting = resolveFloorBoxMountingBox(floorBoxState);
      return {
        ...selectedComponent,
        svgContent: generateFloorBox2DSvg(floorBoxState),
        ugoSvgContent: generateFloorBoxUgoSvg(floorBoxState),
        geometry3dJson: next3dJson,
        geometry3dContent: JSON.stringify(next3dJson, null, 2),
        connectors: draftConnectors.length > 0 || nextConns.length === 0 ? draftConnectors : nextConns,
        meta: {
          ...selectedComponent.meta,
          dimensionsMm: nextDims,
          poles: `${floorBoxState.baysCount} отсек(а) · ${mounting.modulesTotal}M (${mounting.keystonesCount} Keystone, ${mounting.powerSocketsCount}×2P+PE)`,
          finish: finishMeta.label,
          mounting: floorMeta.mountingText,
        },
      };
    }
    if (selectedComponent.meta.parametricLightingSpec) {
      const applied = applyLightingConfigToComponent(selectedComponent, lightingState);
      return {
        ...applied,
        connectors:
          draftConnectors.length > 0 || applied.connectors.length === 0
            ? draftConnectors
            : applied.connectors,
      };
    }
    if (selectedComponent.meta.parametricSlotDiffuserSpec) {
      const applied = applySlotDiffuserConfigToComponent(selectedComponent, ventState);
      return {
        ...applied,
        connectors:
          draftConnectors.length > 0 || applied.connectors.length === 0
            ? draftConnectors
            : applied.connectors,
      };
    }
    if (selectedComponent.meta.parametricWaterOutletSpec) {
      const applied = applyWaterOutletConfigToComponent(selectedComponent, waterOutletState);
      return {
        ...applied,
        connectors:
          draftConnectors.length > 0 || applied.connectors.length === 0
            ? draftConnectors
            : applied.connectors,
      };
    }
    if (selectedComponent.meta.parametricManifoldSpec) {
      const applied = applyManifoldConfigToComponent(selectedComponent, manifoldState);
      return {
        ...applied,
        connectors:
          draftConnectors.length > 0 || applied.connectors.length === 0
            ? draftConnectors
            : applied.connectors,
      };
    }
    return selectedComponent;
  }, [
    selectedComponent,
    paramDn,
    paramMix,
    paramPortMode,
    paramHandleAngleDeg,
    paramInwardOffset,
    showFlowArrows,
    frameState,
    floorBoxState,
    lightingState,
    ventState,
    waterOutletState,
    manifoldState,
    draftConnectors,
  ]);

  const handleFrameStateChange = useCallback((nextFrame: FrameParametricState) => {
    setFrameState(nextFrame);
    const nextConns = generateFrameConnectors(nextFrame);
    setDraftConnectors(nextConns);
    setSelectedConnectorId((prev) =>
      prev && nextConns.some((c) => c.id === prev) ? prev : nextConns[0]?.id ?? null
    );
    setHasUnsavedConnectors(false);
    setSaveStatus('idle');
    setSaveError(null);
  }, []);

  const handleFloorBoxStateChange = useCallback((nextBox: FloorBoxParametricState) => {
    setFloorBoxState(nextBox);
    const nextConns = generateFloorBoxConnectors(nextBox);
    setDraftConnectors(nextConns);
    setSelectedConnectorId((prev) =>
      prev && nextConns.some((c) => c.id === prev) ? prev : nextConns[0]?.id ?? null
    );
    setHasUnsavedConnectors(false);
    setSaveStatus('idle');
    setSaveError(null);
  }, []);

  const handleLightingStateChange = useCallback((nextLight: LightingParametricState) => {
    setLightingState(nextLight);
    const nextConns = generateLightingConnectors(nextLight);
    setDraftConnectors(nextConns);
    setSelectedConnectorId((prev) =>
      prev && nextConns.some((c) => c.id === prev) ? prev : nextConns[0]?.id ?? null
    );
    setHasUnsavedConnectors(false);
    setSaveStatus('idle');
    setSaveError(null);
  }, []);

  const handleVentStateChange = useCallback((nextVent: SlotDiffuserParametricState) => {
    setVentState(nextVent);
    const nextConns = generateSlotDiffuserConnectors(nextVent);
    setDraftConnectors(nextConns);
    setSelectedConnectorId((prev) =>
      prev && nextConns.some((c) => c.id === prev) ? prev : nextConns[0]?.id ?? null
    );
    setHasUnsavedConnectors(false);
    setSaveStatus('idle');
    setSaveError(null);
  }, []);

  const handleWaterOutletStateChange = useCallback((nextWater: WaterOutletParametricState) => {
    setWaterOutletState(nextWater);
    const nextConns = generateWaterOutletConnectors(nextWater);
    setDraftConnectors(nextConns);
    setSelectedConnectorId((prev) =>
      prev && nextConns.some((c) => c.id === prev) ? prev : nextConns[0]?.id ?? null
    );
    setHasUnsavedConnectors(false);
    setSaveStatus('idle');
    setSaveError(null);
  }, []);

  const handleManifoldStateChange = useCallback((nextManifold: ManifoldParametricState) => {
    setManifoldState(nextManifold);
    const nextConns = generateManifoldConnectors(nextManifold);
    setDraftConnectors(nextConns);
    setSelectedConnectorId((prev) =>
      prev && nextConns.some((c) => c.id === prev) ? prev : nextConns[0]?.id ?? null
    );
    setHasUnsavedConnectors(false);
    setSaveStatus('idle');
    setSaveError(null);
  }, []);

  const viewerParametricState = useMemo(() => {
    if (isParametricMixValve) {
      return {
        dnSize: paramDn,
        mixPosition: paramMix,
        portMode: paramPortMode,
      };
    }
    if (isParametricAngleValve) {
      return {
        dnSize: paramDn,
        handleAngleDeg: paramHandleAngleDeg,
      };
    }
    if (isParametricFrame) {
      return {
        frameConfig: frameState,
      };
    }
    if (isParametricFloorBox) {
      return {
        floorBoxConfig: floorBoxState,
      };
    }
    if (isParametricLighting) {
      return {
        lightingConfig: lightingState,
      };
    }
    if (isParametricSlotDiffuser) {
      return {
        ventConfig: ventState,
      };
    }
    if (isParametricWaterOutlet) {
      return {
        waterOutletConfig: waterOutletState,
      };
    }
    if (isParametricManifold) {
      return {
        manifoldConfig: manifoldState,
      };
    }
    return undefined;
  }, [
    isParametricMixValve,
    isParametricAngleValve,
    paramDn,
    paramMix,
    paramPortMode,
    paramHandleAngleDeg,
    isParametricFrame,
    frameState,
    isParametricFloorBox,
    floorBoxState,
    isParametricLighting,
    lightingState,
    isParametricSlotDiffuser,
    ventState,
    isParametricWaterOutlet,
    waterOutletState,
    isParametricManifold,
    manifoldState,
  ]);

  const effectiveDraftComponent: LibraryComponent | null = useMemo(() => {
    if (!aiPreviewDraft) return null;
    const catPath = parseCategoryPath(aiPreviewDraft.category, 'AI-модели').filter(Boolean);
    const resolvedCatPath =
      catPath.length > 0 ? catPath : selectedComponent?.categoryPath ?? ['AI-модели'];
    const geomJson = aiPreviewDraft.geometry3dJson ?? null;
    const geomStr = geomJson ? JSON.stringify(geomJson, null, 2) : null;

    if (aiPreviewDraft.action === 'patch_current' && selectedComponent) {
      return {
        ...selectedComponent,
        id: aiPreviewDraft.targetComponentId ?? selectedComponent.id,
        code: aiPreviewDraft.code || selectedComponent.code,
        categoryPath: resolvedCatPath,
        has2d: Boolean(aiPreviewDraft.svgContent ?? selectedComponent.svgContent),
        hasUgo: Boolean(aiPreviewDraft.ugoSvgContent ?? selectedComponent.ugoSvgContent),
        has3d: Boolean(
          geomJson ||
            selectedComponent.geometry3dJson ||
            selectedComponent.code3dContent ||
            aiPreviewDraft.svgContent ||
            selectedComponent.svgContent
        ),
        has3dJson: Boolean(geomJson ?? selectedComponent.geometry3dJson),
        hasConnectors: aiPreviewDraft.connectors.length > 0,
        svgContent: aiPreviewDraft.svgContent ?? selectedComponent.svgContent,
        ugoSvgContent: aiPreviewDraft.ugoSvgContent ?? selectedComponent.ugoSvgContent,
        code3dContent: geomJson ? null : selectedComponent.code3dContent,
        geometry3dJson: geomJson ?? selectedComponent.geometry3dJson,
        geometry3dContent: geomStr ?? selectedComponent.geometry3dContent,
        connectors: aiPreviewDraft.connectors,
        meta: aiPreviewDraft.meta,
      };
    }

    const svgStr = aiPreviewDraft.svgContent ?? null;
    const ugoStr = aiPreviewDraft.ugoSvgContent ?? null;
    return {
      id: `${resolvedCatPath.join('/')}/${aiPreviewDraft.code}`,
      code: aiPreviewDraft.code,
      categoryPath: resolvedCatPath,
      relativePath: `library/${resolvedCatPath.join('/')}/${aiPreviewDraft.code}`,
      files: [],
      has2d: Boolean(svgStr),
      hasUgo: Boolean(ugoStr),
      has3d: Boolean(geomJson || svgStr),
      has3dJson: Boolean(geomJson),
      hasConnectors: aiPreviewDraft.connectors.length > 0,
      svgContent: svgStr,
      ugoSvgContent: ugoStr,
      code3dContent: null,
      geometry3dJson: geomJson,
      geometry3dContent: geomStr,
      connectors: aiPreviewDraft.connectors,
      meta: aiPreviewDraft.meta,
    };
  }, [aiPreviewDraft, selectedComponent]);

  const baseComponent = effectiveDraftComponent ?? effectiveComponent ?? selectedComponent;

  const baseDims: DimensionsMm = useMemo(
    () =>
      baseComponent?.meta.dimensionsMm ?? {
        width: 36,
        height: 85,
        depth: 67.5,
      },
    [baseComponent]
  );

  const flexDims: DimensionsMm = useMemo(() => {
    if (
      baseComponent &&
      flexDimsOverride &&
      flexDimsOverride.componentId === baseComponent.id
    ) {
      return flexDimsOverride.dims;
    }
    return baseDims;
  }, [baseComponent, flexDimsOverride, baseDims]);

  const flexIsActive =
    Math.abs(flexDims.width - baseDims.width) > 0.05 ||
    Math.abs(flexDims.height - baseDims.height) > 0.05 ||
    Math.abs(flexDims.depth - baseDims.depth) > 0.05;

  const activeComponent: LibraryComponent | null = useMemo(() => {
    if (!baseComponent) return null;
    if (!baseComponent.geometry3dJson) return baseComponent;
    if (!flexIsActive && !revitSanitizePreview) return baseComponent;

    const flexedSpec = flexIsActive
      ? flexGeometry3DSpec(baseComponent.geometry3dJson, {
          widthMm: flexDims.width,
          heightMm: flexDims.height,
          depthMm: flexDims.depth,
        })
      : baseComponent.geometry3dJson;

    const finalSpec = revitSanitizePreview
      ? sanitizeGeometry3DForRevit(flexedSpec).spec
      : flexedSpec;

    return {
      ...baseComponent,
      geometry3dJson: finalSpec,
      geometry3dContent: JSON.stringify(finalSpec, null, 2),
      meta: {
        ...baseComponent.meta,
        dimensionsMm: finalSpec.dimensionsMm,
      },
    };
  }, [baseComponent, flexIsActive, flexDims, revitSanitizePreview]);

  const rawGeometryForDiff = useMemo(() => {
    if (!baseComponent?.geometry3dJson) return null;
    return flexIsActive
      ? flexGeometry3DSpec(baseComponent.geometry3dJson, {
          widthMm: flexDims.width,
          heightMm: flexDims.height,
          depthMm: flexDims.depth,
        })
      : baseComponent.geometry3dJson;
  }, [baseComponent, flexIsActive, flexDims]);

  const effectiveConnectors: ComponentConnector[] = useMemo(() => {
    if (!flexIsActive) return draftConnectors;
    return flexConnectorsForDimensions(draftConnectors, baseDims, {
      widthMm: flexDims.width,
      heightMm: flexDims.height,
      depthMm: flexDims.depth,
    });
  }, [draftConnectors, flexIsActive, baseDims, flexDims]);

  const activeCaps = useMemo(
    () => (activeComponent ? resolveComponentCapabilities(activeComponent) : null),
    [activeComponent]
  );

  const dims = activeComponent?.meta.dimensionsMm ?? baseDims;

  const qaReport = useMemo(() => {
    if (!baseComponent) return null;
    return evaluateComponentBimQa(baseComponent, {
      connectors: effectiveConnectors,
      dimensionsMm: dims,
    });
  }, [baseComponent, effectiveConnectors, dims]);

  const rubimExportQuery = useMemo(() => {
    if (isParametricAngleValve) {
      return serializeAngleValveStateQuery({
        dn: paramDn,
        handleAngleDeg: paramHandleAngleDeg,
        inwardOffsetMm: paramInwardOffset,
      });
    }
    if (isParametricFrame) return serializeFrameStateQuery(frameState);
    if (isParametricFloorBox) return serializeFloorBoxStateQuery(floorBoxState);
    if (isParametricLighting) return serializeLightingStateQuery(lightingState);
    if (isParametricSlotDiffuser) return serializeSlotDiffuserStateQuery(ventState);
    if (isParametricWaterOutlet) return serializeWaterOutletStateQuery(waterOutletState);
    if (isParametricManifold) return serializeManifoldStateQuery(manifoldState);
    return undefined;
  }, [
    isParametricAngleValve,
    paramDn,
    paramHandleAngleDeg,
    paramInwardOffset,
    isParametricFrame,
    frameState,
    isParametricFloorBox,
    floorBoxState,
    isParametricLighting,
    lightingState,
    isParametricSlotDiffuser,
    ventState,
    isParametricWaterOutlet,
    waterOutletState,
    isParametricManifold,
    manifoldState,
  ]);

  const showConnectorsOverlay = Boolean(
    activeCaps?.supportsConnectors &&
      (showConnectors ||
        (showTestBench && testBenchTab === 'connectors') ||
        (isParametricFrame && showFrameConnectorOverlay) ||
        (isParametricFloorBox && showFloorBoxConnectorOverlay) ||
        (isParametricLighting && showLightingConnectorOverlay) ||
        (isParametricSlotDiffuser && showVentConnectorOverlay) ||
        (isParametricWaterOutlet && showWaterOutletConnectorOverlay) ||
        (isParametricManifold && showManifoldConnectorOverlay))
  );

  const canShowUgoTab = Boolean(activeCaps?.supportsUgo);
  const canShow2dTab = Boolean(activeComponent?.has2d);
  const canShow3dTab = Boolean(activeComponent?.has3d);
  const showUgoInSplit = Boolean(activeCaps?.showUgoInSplit);
  const splitPaneCount =
    (showUgoInSplit ? 1 : 0) + (canShow2dTab ? 1 : 0) + (canShow3dTab ? 1 : 0);
  const canShowAllTab = splitPaneCount >= 2;
  const availableModeCount =
    (canShowUgoTab ? 1 : 0) +
    (canShow2dTab ? 1 : 0) +
    (canShow3dTab ? 1 : 0) +
    (canShowAllTab ? 1 : 0);

  const effectiveViewMode: ViewMode = useMemo(() => {
    if (viewMode === 'all' && canShowAllTab) return 'all';
    if (viewMode === 'ugo' && canShowUgoTab) return 'ugo';
    if (viewMode === '2d' && canShow2dTab) return '2d';
    if (viewMode === '3d' && canShow3dTab) return '3d';
    if (canShowAllTab) return 'all';
    if (canShow3dTab) return '3d';
    if (canShow2dTab) return '2d';
    if (canShowUgoTab) return 'ugo';
    return '3d';
  }, [viewMode, canShowAllTab, canShowUgoTab, canShow2dTab, canShow3dTab]);

  const handleParamDnChange = (dn: number) => {
    setParamDn(dn);
    if (isParametricAngleValve) {
      const nextDepth = getStoutAngleValveSpec(dn).l1;
      setParamInwardOffset(nextDepth);
      const nextConnectors = generateStoutAngleValveConnectors(dn);
      setDraftConnectors(nextConnectors);
      setSelectedConnectorId((prev) =>
        prev && nextConnectors.some((c) => c.id === prev) ? prev : nextConnectors[0]?.id ?? null
      );
      setHasUnsavedConnectors(false);
      setSaveStatus('idle');
      return;
    }
    if (isParametricMixValve) {
      const nextDepth = getStoutValveSpec(dn).threadDepthMm;
      setParamInwardOffset(nextDepth);
      const nextConnectors = generateStoutValveConnectors(dn, nextDepth);
      setDraftConnectors(nextConnectors);
      setSaveStatus('idle');
    }
  };

  const handleParamInwardChange = (offsetMm: number) => {
    const clamped = Math.max(0, Math.min(50, +offsetMm.toFixed(1)));
    setParamInwardOffset(clamped);
    setDraftConnectors((prev) =>
      prev.map((c) => ({ ...c, inwardOffsetMm: clamped }))
    );
    setHasUnsavedConnectors(true);
    setSaveStatus('idle');
  };

  const handleChangeConnectors = (next: ComponentConnector[]) => {
    setDraftConnectors(next);
    if (isParametricFrame && next.length > 0) {
      const offsets = next
        .map((c) => c.inwardOffsetMm)
        .filter((v): v is number => typeof v === 'number');
      if (offsets.length === next.length && new Set(offsets).size === 1) {
        setFrameState((prev) =>
          prev.inwardOffsetMm === offsets[0] ? prev : { ...prev, inwardOffsetMm: offsets[0] }
        );
      }
    }
    if (isParametricFloorBox && next.length > 0) {
      const offsets = next
        .map((c) => c.inwardOffsetMm)
        .filter((v): v is number => typeof v === 'number');
      if (offsets.length === next.length && new Set(offsets).size === 1) {
        setFloorBoxState((prev) =>
          prev.inwardOffsetMm === offsets[0] ? prev : { ...prev, inwardOffsetMm: offsets[0] }
        );
      }
    }
    if (isParametricLighting && next.length > 0) {
      const offsets = next
        .map((c) => c.inwardOffsetMm)
        .filter((v): v is number => typeof v === 'number');
      if (offsets.length === next.length && new Set(offsets).size === 1) {
        setLightingState((prev) =>
          prev.inwardOffsetMm === offsets[0] ? prev : { ...prev, inwardOffsetMm: offsets[0] }
        );
      }
    }
    if (isParametricSlotDiffuser && next.length > 0) {
      const offsets = next
        .map((c) => c.inwardOffsetMm)
        .filter((v): v is number => typeof v === 'number');
      if (offsets.length === next.length && new Set(offsets).size === 1) {
        setVentState((prev) =>
          prev.inwardOffsetMm === offsets[0] ? prev : { ...prev, inwardOffsetMm: offsets[0] }
        );
      }
    }
    if (isParametricWaterOutlet && next.length > 0) {
      const pexOffsets = next
        .filter((c) => c.id !== 'SEWER_DRAIN')
        .map((c) => c.inwardOffsetMm)
        .filter((v): v is number => typeof v === 'number');
      if (pexOffsets.length > 0 && new Set(pexOffsets).size === 1) {
        setWaterOutletState((prev) =>
          prev.inwardOffsetMm === pexOffsets[0]
            ? prev
            : { ...prev, inwardOffsetMm: pexOffsets[0] }
        );
      }
    }
    if (isParametricManifold && next.length > 0) {
      const mainOffsets = next
        .filter((c) => c.id === 'MAIN_SUPPLY' || c.id === 'MAIN_RETURN')
        .map((c) => c.inwardOffsetMm)
        .filter((v): v is number => typeof v === 'number');
      if (mainOffsets.length > 0 && new Set(mainOffsets).size === 1) {
        setManifoldState((prev) =>
          prev.inwardOffsetMm === mainOffsets[0]
            ? prev
            : { ...prev, inwardOffsetMm: mainOffsets[0] }
        );
      }
    }
    setHasUnsavedConnectors(true);
    setSaveStatus('idle');
    setSaveError(null);
  };

  const handleUpdateConnector2D = (
    id: string,
    next2d: { x: number; y: number; side?: ConnectorSide2D }
  ) => {
    handleChangeConnectors(
      draftConnectors.map((c) => {
        if (c.id !== id) return c;
        const side = next2d.side ?? c.pos2d.side;
        const nextPos2d = {
          ...c.pos2d,
          x: next2d.x,
          y: next2d.y,
          side,
          direction: next2d.side ? directionFor2DSide(next2d.side) : c.pos2d.direction,
        };
        if (!autoSync2D3D) {
          return { ...c, pos2d: nextPos2d };
        }
        return {
          ...c,
          pos2d: nextPos2d,
          pos3d: {
            ...c.pos3d,
            x: +((next2d.x - (dims.width || 36) / 2).toFixed(2)),
            z: +((next2d.y - (dims.height || 85) / 2).toFixed(2)),
            side,
            direction: directionFor3DSide(side),
          },
        };
      })
    );
  };

  const handlePickPlace2D = (coords: { x: number; y: number; side: ConnectorSide2D }) => {
    if (!selectedConnectorId) return;
    handleUpdateConnector2D(selectedConnectorId, coords);
    setPickMode2D(false);
  };

  const handlePickPlace3D = (hit: PickPlace3DHit) => {
    if (!selectedConnectorId) return;
    handleChangeConnectors(
      draftConnectors.map((c) => {
        if (c.id !== selectedConnectorId) return c;
        const side2d: ConnectorSide2D =
          hit.side === 'top' ||
          hit.side === 'bottom' ||
          hit.side === 'left' ||
          hit.side === 'right'
            ? hit.side
            : c.pos2d.side;
        return {
          ...c,
          pos3d: {
            x: hit.x,
            y: hit.y,
            z: hit.z,
            side: hit.side,
            direction: hit.direction,
          },
          pos2d: {
            ...c.pos2d,
            x: +((hit.x + (dims.width || 36) / 2).toFixed(2)),
            y: +((hit.z + (dims.height || 85) / 2).toFixed(2)),
            side: side2d,
            direction: directionFor2DSide(side2d),
          },
        };
      })
    );
    setPickMode3D(false);
  };

  const handleSaveConnectors = useCallback(async () => {
    if (!selectedComponent) return;
    setIsSavingConnectors(true);
    setSaveStatus('idle');
    setSaveError(null);
    try {
      const res = await fetch('/api/library/connectors', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          componentId: selectedComponent.id,
          connectors: draftConnectors,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Не удалось сохранить коннекторы');
      }
      if (data.library) {
        setLibrary(data.library);
        const updatedComp = (data.library.components as LibraryComponent[]).find(
          (c) => c.id === selectedComponent.id
        );
        if (updatedComp) {
          setDraftConnectors(updatedComp.connectors ?? []);
        }
      }
      setHasUnsavedConnectors(false);
      setSaveStatus('saved');
    } catch (err) {
      setSaveStatus('error');
      setSaveError(err instanceof Error ? err.message : 'Ошибка сохранения');
    } finally {
      setIsSavingConnectors(false);
    }
  }, [selectedComponent, draftConnectors]);

  const handleResetConnectors = useCallback(() => {
    if (!selectedComponent) return;
    const saved =
      selectedComponent.meta.parametricSpec?.kind === 'angle_ball_valve_union'
        ? generateStoutAngleValveConnectors(paramDn)
        : selectedComponent.meta.parametricFrameSpec?.kind === 'electrical_frame_1_5'
        ? generateFrameConnectors(frameState)
        : selectedComponent.meta.parametricFloorBoxSpec?.kind === 'floor_popup_box'
        ? generateFloorBoxConnectors(floorBoxState)
        : selectedComponent.meta.parametricLightingSpec
        ? generateLightingConnectors(lightingState)
        : selectedComponent.meta.parametricSlotDiffuserSpec
        ? generateSlotDiffuserConnectors(ventState)
        : selectedComponent.meta.parametricWaterOutletSpec
        ? generateWaterOutletConnectors(waterOutletState)
        : selectedComponent.meta.parametricManifoldSpec
        ? generateManifoldConnectors(manifoldState)
        : selectedComponent.connectors ?? [];
    setDraftConnectors(saved);
    setSelectedConnectorId(saved[0]?.id ?? null);
    setHasUnsavedConnectors(false);
    setSaveStatus('idle');
    setSaveError(null);
  }, [
    selectedComponent,
    paramDn,
    frameState,
    floorBoxState,
    lightingState,
    ventState,
    waterOutletState,
    manifoldState,
  ]);

  const handleSyncAllConnectors2DTo3D = useCallback(() => {
    if (draftConnectors.length === 0) return;
    const w = dims.width || 36;
    const h = dims.height || 85;
    const synced = draftConnectors.map((c) => {
      const side = c.pos2d.side;
      return {
        ...c,
        pos3d: {
          ...c.pos3d,
          x: +((c.pos2d.x - w / 2).toFixed(2)),
          z: +((c.pos2d.y - h / 2).toFixed(2)),
          side,
          direction: directionFor3DSide(side),
        },
      };
    });
    setDraftConnectors(synced);
    setHasUnsavedConnectors(true);
    setSaveStatus('idle');
    setSaveError(null);
    setShowTestBench(true);
    setTestBenchTab('connectors');
  }, [draftConnectors, dims.width, dims.height]);

  const handleFillMissingInwardOffsets = useCallback(() => {
    if (draftConnectors.length === 0) return;
    const updated = draftConnectors.map((c) => {
      if (c.inwardOffsetMm !== undefined && c.inwardOffsetMm !== null) return c;
      const defaultMm = isPipeConnector(c) ? 13.5 : 10;
      return { ...c, inwardOffsetMm: defaultMm };
    });
    setDraftConnectors(updated);
    setHasUnsavedConnectors(true);
    setSaveStatus('idle');
    setSaveError(null);
    setShowTestBench(true);
    setTestBenchTab('connectors');
  }, [draftConnectors]);

  const handlePickElementForAi = useCallback((picked: PickedSceneElement) => {
    setPickedSceneElements((prev) => {
      if (prev.some((el) => el.id === picked.id)) {
        return prev;
      }
      return [...prev, picked];
    });
    setZenViewport(false);
    setShowTestBench(true);
    setTestBenchTab('ai');
  }, []);

  const handlePreviewAiDraft = useCallback((draft: AiComponentDraft) => {
    setAiPreviewDraft(draft);
    setAiDraftSaveError(null);
    setDraftConnectors(draft.connectors);
    setSelectedConnectorId(draft.connectors[0]?.id ?? null);
    setHasUnsavedConnectors(false);
    setWorkspaceTab('catalog');
    setCatalogDisplayMode('viewer');
    setViewMode('all');
  }, []);

  const handleRejectAiDraft = useCallback(() => {
    setAiPreviewDraft(null);
    setAiDraftSaveError(null);
    setDraftConnectors(selectedComponent?.connectors ?? []);
    setSelectedConnectorId(selectedComponent?.connectors?.[0]?.id ?? null);
    setHasUnsavedConnectors(false);
  }, [selectedComponent]);

  const handleApplyAiDraft = useCallback(async () => {
    if (!aiPreviewDraft) return;
    setIsAiDraftSaving(true);
    setAiDraftSaveError(null);
    try {
      const isCreate = aiPreviewDraft.action === 'create_new';
      const targetId = aiPreviewDraft.targetComponentId ?? selectedComponent?.id ?? '';
      const geomContent = aiPreviewDraft.geometry3dJson
        ? JSON.stringify(aiPreviewDraft.geometry3dJson, null, 2)
        : '';

      const res = await fetch(isCreate ? '/api/library' : '/api/library/component', {
        method: isCreate ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isCreate
            ? {
                category: aiPreviewDraft.category || 'AI-модели',
                code: aiPreviewDraft.code,
                meta: aiPreviewDraft.meta,
                geometry3dJson: aiPreviewDraft.geometry3dJson ?? undefined,
                geometry3dContent: geomContent,
                svgContent: aiPreviewDraft.svgContent || '',
                ugoSvgContent: aiPreviewDraft.ugoSvgContent || '',
                connectors: aiPreviewDraft.connectors,
              }
            : {
                componentId: targetId,
                meta: aiPreviewDraft.meta,
                geometry3dContent: geomContent || undefined,
                svgContent: aiPreviewDraft.svgContent ?? undefined,
                ugoSvgContent: aiPreviewDraft.ugoSvgContent ?? undefined,
                connectors: aiPreviewDraft.connectors,
              }
        ),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      if (data.library) {
        setLibrary(data.library as LibraryScanResult);
        const savedId = String(data.id || targetId);
        const savedComp = (data.library.components as LibraryComponent[]).find(
          (c) => c.id === savedId
        );
        if (savedComp) {
          setSelectedId(savedComp.id);
          setDraftConnectors(savedComp.connectors ?? []);
          setSelectedConnectorId(savedComp.connectors?.[0]?.id ?? null);
        } else if (savedId) {
          setSelectedId(savedId);
        }
      }
      setAiPreviewDraft(null);
      setHasUnsavedConnectors(false);
    } catch (err) {
      setAiDraftSaveError(
        err instanceof Error ? err.message : 'Не удалось сохранить AI-черновик в библиотеку'
      );
    } finally {
      setIsAiDraftSaving(false);
    }
  }, [aiPreviewDraft, selectedComponent]);

  const handleAiSendPrompt = useCallback(
    async (promptText: string) => {
      const sentAttachments = aiAttachments;
      const sentPicked = pickedSceneElements;

      const userMsg: AiChatMessage = {
        id: `msg-${Date.now().toString(36)}-u`,
        role: 'user',
        text: promptText,
        attachments: sentAttachments.map((a) => ({
          id: a.id,
          name: a.name,
          kind: a.kind,
          mimeType: a.mimeType,
          sizeBytes: a.sizeBytes,
        })),
        pickedElements: sentPicked,
        createdAt: new Date().toISOString(),
      };

      const historyPayload = aiMessages.slice(-8).map((m) => ({
        role: m.role,
        text: m.text,
      }));

      setAiMessages((prev) => [...prev, userMsg]);
      setAiAttachments([]);
      setAiPickMode(false);
      setIsAiSending(true);

      try {
        const currentPayload = activeComponent
          ? {
              id: activeComponent.id,
              code: activeComponent.code,
              categoryPath: activeComponent.categoryPath,
              meta: activeComponent.meta,
              connectors: effectiveConnectors,
              geometry3dJson: activeComponent.geometry3dJson,
              svgContent: activeComponent.svgContent,
              ugoSvgContent: activeComponent.ugoSvgContent,
            }
          : null;

        const res = await fetch('/api/ai/copilot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: promptText,
            history: historyPayload,
            thinkingMode: aiThinkingMode,
            currentComponent: currentPayload,
            attachments: sentAttachments,
            pickedElements: sentPicked,
            externalMcpServers: externalMcpServers.filter((s) => s.enabled),
          }),
        });

        const data = await res.json();
        const assistantMsg: AiChatMessage = {
          id: `msg-${Date.now().toString(36)}-a`,
          role: 'assistant',
          text:
            typeof data.replyText === 'string' && data.replyText.trim()
              ? data.replyText
              : data.error || 'Не удалось получить ответ от AI-ассистента.',
          toolTraces: Array.isArray(data.toolTraces) ? data.toolTraces : undefined,
          draft: data.draft ?? null,
          error: !res.ok || data.error ? String(data.error || `HTTP ${res.status}`) : undefined,
          createdAt: new Date().toISOString(),
        };

        setAiMessages((prev) => [...prev, assistantMsg]);

        if (data.draft) {
          handlePreviewAiDraft(data.draft as AiComponentDraft);
        }
      } catch (err) {
        setAiMessages((prev) => [
          ...prev,
          {
            id: `msg-${Date.now().toString(36)}-err`,
            role: 'assistant',
            text: 'Ошибка соединения с сервером AI-ассистента.',
            error: err instanceof Error ? err.message : 'Сетевой сбой',
            createdAt: new Date().toISOString(),
          },
        ]);
      } finally {
        setIsAiSending(false);
      }
    },
    [
      aiAttachments,
      pickedSceneElements,
      aiMessages,
      activeComponent,
      effectiveConnectors,
      aiThinkingMode,
      externalMcpServers,
      handlePreviewAiDraft,
    ]
  );

  const picked3dNodeIndices = useMemo(() => {
    if (!activeComponent) return [];
    return pickedSceneElements
      .filter(
        (el): el is Extract<PickedSceneElement, { kind: '3d_part' }> =>
          el.kind === '3d_part' && el.componentId === activeComponent.id
      )
      .map((el) => el.nodeIndex);
  }, [pickedSceneElements, activeComponent]);

  const pickedConnectorIds = useMemo(() => {
    if (!activeComponent) return [];
    return pickedSceneElements
      .filter(
        (el): el is Extract<PickedSceneElement, { kind: 'connector' }> =>
          el.kind === 'connector' && el.componentId === activeComponent.id
      )
      .map((el) => el.connectorId);
  }, [pickedSceneElements, activeComponent]);

  const commandActions: CommandPaletteAction[] = useMemo(() => {
    const list: CommandPaletteAction[] = [
      {
        id: 'ws-catalog',
        label: 'Каталог 2D / 3D (Вьювер)',
        hint: 'Просмотр и тестирование моделей',
        group: 'workspace',
        icon: <Layers className="w-4 h-4" />,
        keywords: 'catalog viewer каталог вьювер',
        onExecute: () => {
          setWorkspaceTab('catalog');
          setCatalogDisplayMode('viewer');
        },
      },
      {
        id: 'ws-grid',
        label: 'Витрина BIM-компонентов',
        hint: `${library.totalComponents} моделей`,
        group: 'workspace',
        icon: <LayoutGrid className="w-4 h-4" />,
        keywords: 'grid catalog витрина карточки',
        onExecute: () => {
          setWorkspaceTab('catalog');
          setCatalogDisplayMode('grid');
        },
      },
      {
        id: 'ws-studio',
        label: 'Студия BIM-мастера',
        hint: 'Параметрика и Revit C# / Archicad GDL',
        group: 'workspace',
        icon: <Wrench className="w-4 h-4" />,
        keywords: 'studio revit gdl студия',
        onExecute: () => setWorkspaceTab('studio'),
      },
      {
        id: 'ws-schemes',
        label: 'Схемы ГОСТ (в цвете)',
        hint: `${schemes.length} схем`,
        group: 'workspace',
        icon: <GitFork className="w-4 h-4" />,
        keywords: 'schemes gost схемы гост',
        onExecute: () => setWorkspaceTab('schemes'),
      },
      {
        id: 'ws-cad',
        label: 'Вьювер CAD / STEP',
        hint: 'Импорт STEP, IGES, DXF, OBJ, STL, GLB',
        group: 'workspace',
        icon: <FileCode2 className="w-4 h-4" />,
        keywords: 'cad step dxf stl obj импорт',
        onExecute: () => setWorkspaceTab('cad-viewer'),
      },
      {
        id: 'act-db',
        label: 'Управление базой SQLite (library.db)',
        hint: 'Импорт и экспорт библиотеки',
        group: 'actions',
        icon: <Database className="w-4 h-4" />,
        keywords: 'db sqlite база импорт экспорт',
        onExecute: () => setShowDbModal(true),
      },
      {
        id: 'act-add',
        label: 'Добавить новый компонент',
        group: 'actions',
        icon: <Plus className="w-4 h-4" />,
        keywords: 'add new component добавить создать',
        onExecute: () => setShowAddModal(true),
      },
      {
        id: 'act-ai-copilot',
        label: 'AI-ассистент (Чат + файлы + выбор 2D/3D)',
        hint: 'Ctrl+J',
        group: 'actions',
        icon: <Sparkles className="w-4 h-4" />,
        keywords: 'ai copilot chat pdf cad mcp ассистент чат',
        onExecute: () => {
          setWorkspaceTab('catalog');
          setCatalogDisplayMode('viewer');
          setZenViewport(false);
          setShowTestBench(true);
          setTestBenchTab('ai');
        },
      },
      {
        id: 'act-mcp-hub',
        label: 'MCP-шлюз и подключение внешних агентов',
        hint: `${externalMcpServers.length} серв.`,
        group: 'actions',
        icon: <Plug className="w-4 h-4" />,
        keywords: 'mcp client server claude cursor agent шлюз',
        onExecute: () => setShowMcpModal(true),
      },
    ];

    if (activeComponent) {
      list.unshift(
        {
          id: 'tb-qa',
          label: 'Открыть QA-тест модели',
          hint: qaReport
            ? `${qaReport.passCount}/${qaReport.checks.length} проверок`
            : 'Проверка инвариантов RuBIM',
          group: 'views',
          icon: <ShieldCheck className="w-4 h-4" />,
          keywords: 'qa test revit shortcurve тест проверка',
          onExecute: () => {
            setWorkspaceTab('catalog');
            setCatalogDisplayMode('viewer');
            setShowTestBench(true);
            setTestBenchTab('qa');
          },
        },
        {
          id: 'tb-params',
          label: 'Открыть песочницу параметров и Flex',
          group: 'views',
          icon: <Sliders className="w-4 h-4" />,
          keywords: 'parametric flex dn параметры тест',
          onExecute: () => {
            setWorkspaceTab('catalog');
            setCatalogDisplayMode('viewer');
            setShowTestBench(true);
            setTestBenchTab('params');
          },
        },
        {
          id: 'tb-passport',
          label: 'Паспорт BIM-объекта',
          hint: activeComponent.code,
          group: 'views',
          icon: <Package className="w-4 h-4" />,
          keywords: 'passport meta rubim паспорт',
          onExecute: () => {
            setWorkspaceTab('catalog');
            setCatalogDisplayMode('viewer');
            setShowTestBench(true);
            setTestBenchTab('passport');
          },
        },
        {
          id: 'act-sidebar',
          label: isSidebarCollapsed
            ? 'Показать панель каталога (Ctrl+B)'
            : 'Скрыть панель каталога (Ctrl+B)',
          group: 'views',
          icon: <PanelLeftOpen className="w-4 h-4" />,
          keywords: 'sidebar catalog panel каталог панель свернуть',
          onExecute: () => {
            setWorkspaceTab('catalog');
            setZenViewport(false);
            setIsSidebarCollapsed((v) => !v);
          },
        },
        {
          id: 'act-zen',
          label: zenViewport ? 'Выйти из полноэкранной сцены' : 'Развернуть сцену (Zen-режим)',
          group: 'views',
          icon: <Maximize2 className="w-4 h-4" />,
          keywords: 'zen fullscreen focus развернуть сцена',
          onExecute: () => setZenViewport((v) => !v),
        },
        {
          id: 'act-code',
          label: 'Инспектор исходного кода',
          hint: activeComponent.code,
          group: 'actions',
          icon: <Code className="w-4 h-4" />,
          keywords: 'code json svg source код',
          onExecute: () => setShowCodeModal(true),
        },
        {
          id: 'act-fav',
          label: favoriteIds.has(activeComponent.id)
            ? 'Убрать из избранного'
            : 'Добавить в избранное',
          group: 'actions',
          icon: <Star className="w-4 h-4" />,
          keywords: 'favorite star избранное',
          onExecute: () => toggleFavorite(activeComponent.id),
        },
        {
          id: 'act-compare',
          label: compareIds.includes(activeComponent.id)
            ? 'Убрать из сравнения'
            : 'Добавить к сравнению',
          group: 'actions',
          icon: <Scale className="w-4 h-4" />,
          keywords: 'compare сравнить',
          onExecute: () => toggleCompare(activeComponent.id),
        }
      );
      if (activeCaps?.supportsConnectors) {
        list.splice(2, 0, {
          id: 'tb-connectors',
          label: 'Редактор коннекторов и inwardOffsetMm',
          hint: `${effectiveConnectors.length} портов`,
          group: 'views',
          icon: <Cable className="w-4 h-4" />,
          keywords: 'connectors ports inwardoffset коннекторы порты',
          onExecute: () => {
            setWorkspaceTab('catalog');
            setCatalogDisplayMode('viewer');
            setShowTestBench(true);
            setTestBenchTab('connectors');
            setShowConnectors(true);
          },
        });
      }
      if (canShow3dTab) {
        list.push({
          id: 'view-3d',
          label: 'Только 3D-вьюпорт',
          group: 'views',
          icon: <Box className="w-4 h-4" />,
          keywords: '3d view',
          onExecute: () => {
            setWorkspaceTab('catalog');
            setCatalogDisplayMode('viewer');
            setViewMode('3d');
          },
        });
      }
      if (canShow2dTab) {
        list.push({
          id: 'view-2d',
          label: 'Только 2D-чертёж',
          group: 'views',
          icon: <FileCode2 className="w-4 h-4" />,
          keywords: '2d svg view',
          onExecute: () => {
            setWorkspaceTab('catalog');
            setCatalogDisplayMode('viewer');
            setViewMode('2d');
          },
        });
      }
      if (canShowUgoTab) {
        list.push({
          id: 'view-ugo',
          label: 'Только УГО ГОСТ',
          group: 'views',
          icon: <Workflow className="w-4 h-4" />,
          keywords: 'ugo gost угод гост',
          onExecute: () => {
            setWorkspaceTab('catalog');
            setCatalogDisplayMode('viewer');
            setViewMode('ugo');
          },
        });
      }
      if (canShowAllTab) {
        list.push({
          id: 'view-all',
          label: 'Синхронный Split-вид (Все виды)',
          group: 'views',
          icon: <Columns2 className="w-4 h-4" />,
          keywords: 'split all 2d 3d ugo все виды',
          onExecute: () => {
            setWorkspaceTab('catalog');
            setCatalogDisplayMode('viewer');
            setViewMode('all');
          },
        });
      }
    }

    return list;
  }, [
    library.totalComponents,
    schemes.length,
    activeComponent,
    qaReport,
    zenViewport,
    isSidebarCollapsed,
    favoriteIds,
    compareIds,
    activeCaps?.supportsConnectors,
    effectiveConnectors.length,
    canShow3dTab,
    canShow2dTab,
    canShowUgoTab,
    canShowAllTab,
    toggleFavorite,
    toggleCompare,
    externalMcpServers.length,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCommandPalette((v) => !v);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setWorkspaceTab('catalog');
        setZenViewport(false);
        setIsSidebarCollapsed((v) => !v);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setWorkspaceTab('catalog');
        setCatalogDisplayMode('viewer');
        setZenViewport(false);
        setShowTestBench(true);
        setTestBenchTab('ai');
        return;
      }
      if (e.key === 'Escape') {
        if (pickMode2D) setPickMode2D(false);
        if (pickMode3D) setPickMode3D(false);
        if (aiPickMode) setAiPickMode(false);
      } else if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === 's' &&
        (showConnectors || (showTestBench && testBenchTab === 'connectors')) &&
        workspaceTab === 'catalog' &&
        selectedComponent
      ) {
        e.preventDefault();
        handleSaveConnectors();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    pickMode2D,
    pickMode3D,
    aiPickMode,
    showConnectors,
    showTestBench,
    testBenchTab,
    workspaceTab,
    selectedComponent,
    handleSaveConnectors,
  ]);

  return (
    <div className="flex w-full h-screen overflow-hidden bg-slate-100 text-slate-900">
      {/* Левая глобальная навигационная полоса (Activity Rail) */}
      {!zenViewport && (
        <nav
          aria-label="Основные разделы"
          className="hidden lg:flex flex-col items-center justify-between w-[64px] shrink-0 bg-slate-950 text-slate-400 py-3 border-r border-slate-900 select-none"
        >
          <div className="flex flex-col items-center gap-1.5 w-full px-1.5">
            <div
              className="w-9 h-9 rounded-lg bg-blue-600 text-white flex items-center justify-center font-mono text-xs font-bold tracking-tight mb-2"
              title="RuBIM Browser"
            >
              RB
            </div>

            {(
              [
                {
                  id: 'catalog',
                  shortLabel: 'Каталог',
                  label: 'Каталог 2D / 3D',
                  icon: <Layers className="w-4 h-4" />,
                },
                {
                  id: 'studio',
                  shortLabel: 'Студия',
                  label: 'Студия BIM-мастера',
                  icon: <Wrench className="w-4 h-4" />,
                },
                {
                  id: 'schemes',
                  shortLabel: 'Схемы',
                  label: 'Схемы ГОСТ (в цвете)',
                  icon: <GitFork className="w-4 h-4" />,
                },
                {
                  id: 'cad-viewer',
                  shortLabel: 'CAD',
                  label: 'Вьювер CAD / STEP',
                  icon: <FileCode2 className="w-4 h-4" />,
                },
              ] as const
            ).map((navItem) => {
              const isActive = workspaceTab === navItem.id;
              return (
                <button
                  key={navItem.id}
                  type="button"
                  onClick={() => setWorkspaceTab(navItem.id)}
                  title={navItem.label}
                  aria-label={navItem.label}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative w-full py-1.5 flex flex-col items-center justify-center gap-1 rounded-lg transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-slate-800/90 text-white'
                      : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                  }`}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r bg-blue-500"
                    />
                  )}
                  {navItem.icon}
                  <span className="text-[10px] font-medium leading-none tracking-tight">
                    {navItem.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col items-center gap-1.5 w-full px-1.5 pt-2 border-t border-slate-800/80">
            <button
              type="button"
              onClick={() => {
                setWorkspaceTab('catalog');
                setCatalogDisplayMode('viewer');
                setZenViewport(false);
                setShowTestBench(true);
                setTestBenchTab('ai');
              }}
              title="AI-ассистент RuBIM (Ctrl+J)"
              aria-label="AI-ассистент RuBIM"
              className={`relative w-10 h-9 flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                workspaceTab === 'catalog' && showTestBench && testBenchTab === 'ai'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:bg-slate-900 hover:text-white'
              }`}
            >
              <Sparkles className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowMcpModal(true)}
              title="MCP-шлюз и подключение агентов"
              aria-label="MCP-шлюз и подключение агентов"
              className="w-10 h-9 flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-900 hover:text-white transition-colors cursor-pointer"
            >
              <Plug className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowCommandPalette(true)}
              title="Быстрый поиск и команды (Ctrl+K)"
              aria-label="Быстрый поиск и команды"
              className="w-10 h-9 flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-900 hover:text-white transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              title="Добавить компонент"
              aria-label="Добавить компонент"
              className="w-10 h-9 flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-900 hover:text-white transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowDbModal(true)}
              title="База данных library.db"
              aria-label="База данных library.db"
              className="w-10 h-9 flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-900 hover:text-white transition-colors cursor-pointer"
            >
              <Database className="w-4 h-4" />
            </button>
          </div>
        </nav>
      )}

      {/* Левая панель с деревом категорий (только в режиме каталога и не в Zen-режиме) */}
      {workspaceTab === 'catalog' && !zenViewport && (!isSidebarCollapsed || mobileMenuOpen) && (
        <div className={isSidebarCollapsed ? 'lg:hidden' : 'contents'}>
          <SidebarTree
            categories={library.categories}
            totalComponents={library.totalComponents}
            dbSizeBytes={library.storageInfo?.dbSizeBytes}
            selectedId={selectedComponent?.id ?? null}
            selectedCategoryId={effectiveCategoryId}
            onSelectCategory={(catId) => setSelectedCategoryId(catId)}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            favoriteIds={favoriteIds}
            onToggleFavorite={toggleFavorite}
            onlyFavorites={onlyFavorites}
            onToggleOnlyFavorites={() => setOnlyFavorites((v) => !v)}
            compareIds={compareIds}
            onToggleCompare={toggleCompare}
            recentIds={recentIds}
            onSelect={(comp) => {
              selectComponent(comp);
              setCatalogDisplayMode('viewer');
            }}
            onRefresh={() => checkLibraryUpdates(true)}
            isRefreshing={isRefreshing}
            onOpenAddModal={() => setShowAddModal(true)}
            onOpenDbModal={() => setShowDbModal(true)}
            onToggleCollapse={() => setIsSidebarCollapsed(true)}
            isOpenMobile={mobileMenuOpen}
            onCloseMobile={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Правая рабочая область */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-slate-50">
        {/* Компактный однорядный Top Bar (3 зоны) */}
        <header className="flex items-center justify-between gap-4 px-4 sm:px-5 h-12 bg-white border-b border-slate-200 shrink-0">
          {/* Зона 1: Контекст / хлебные крошки */}
          <div className="flex items-center gap-2.5 min-w-0">
            {workspaceTab === 'catalog' && !zenViewport && (
              <>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="lg:hidden p-1.5 -ml-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                  aria-label="Открыть каталог"
                >
                  <Menu className="w-5 h-5" />
                </button>
                {isSidebarCollapsed && (
                  <button
                    type="button"
                    onClick={() => setIsSidebarCollapsed(false)}
                    title="Развернуть панель каталога (Ctrl+B)"
                    aria-label="Развернуть панель каталога"
                    className="hidden lg:inline-flex items-center gap-1.5 px-2 py-1 -ml-1 rounded-lg text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 hover:text-slate-900 transition-colors cursor-pointer shrink-0"
                  >
                    <PanelLeftOpen className="w-3.5 h-3.5" />
                    <span>Каталог</span>
                  </button>
                )}
              </>
            )}

            {/* Мобильный переключатель вкладок (на десктопе перенесено в Activity Rail) */}
            <div className="flex lg:hidden items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200/80 shrink-0">
              {(
                [
                  { id: 'catalog', label: 'Каталог' },
                  { id: 'studio', label: 'Студия' },
                  { id: 'schemes', label: 'Схемы' },
                  { id: 'cad-viewer', label: 'CAD' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setWorkspaceTab(item.id)}
                  className={`px-2 py-1 text-[11px] font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                    workspaceTab === item.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {workspaceTab === 'catalog' ? (
              <div className="hidden sm:flex items-center gap-2 min-w-0">
                <span className="text-xs font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
                  RuBIM
                </span>
                <span className="text-slate-300">/</span>
                {catalogDisplayMode === 'grid' ? (
                  <div className="flex items-center gap-1 text-xs text-slate-600 truncate">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategoryId('__all__');
                        setCatalogDisplayMode('grid');
                      }}
                      className="hover:text-blue-600 transition-colors cursor-pointer shrink-0 font-medium"
                    >
                      Витрина
                    </button>
                    {activeCategoryOption &&
                      activeCategoryOption.path.map((segment, idx) => {
                        const targetId = activeCategoryOption.path.slice(0, idx + 1).join('/');
                        return (
                          <React.Fragment key={targetId}>
                            <ChevronRight className="w-3 h-3 text-slate-300 shrink-0" />
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCategoryId(targetId);
                                setCatalogDisplayMode('grid');
                              }}
                              className="hover:text-blue-600 transition-colors cursor-pointer truncate"
                            >
                              {segment}
                            </button>
                          </React.Fragment>
                        );
                      })}
                  </div>
                ) : activeComponent && activeCaps ? (
                  <div className="flex items-center gap-1.5 min-w-0 text-xs">
                    {activeComponent.categoryPath.map((segment, idx) => {
                      const targetId = activeComponent.categoryPath.slice(0, idx + 1).join('/');
                      return (
                        <React.Fragment key={targetId}>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCategoryId(targetId);
                              setCatalogDisplayMode('grid');
                            }}
                            className="hidden md:inline text-slate-500 hover:text-blue-600 transition-colors cursor-pointer truncate max-w-[140px]"
                          >
                            {segment}
                          </button>
                          <ChevronRight className="hidden md:inline w-3 h-3 text-slate-300 shrink-0" />
                        </React.Fragment>
                      );
                    })}
                    <span className="font-mono font-bold text-slate-900 whitespace-nowrap shrink-0">
                      {activeComponent.code}
                    </span>
                    {activeComponent.meta.title &&
                      activeComponent.meta.title !== activeComponent.code && (
                        <span className="hidden xl:inline text-slate-500 truncate max-w-[260px]">
                          · {activeComponent.meta.title}
                        </span>
                      )}
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="hidden sm:flex items-center gap-2 min-w-0">
                <span className="text-xs font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
                  RuBIM
                </span>
                <span className="text-slate-300">/</span>
                <span className="text-xs font-semibold text-slate-700 truncate">
                  {workspaceTab === 'studio'
                    ? 'Студия BIM-мастера (Revit C# & Archicad GDL)'
                    : workspaceTab === 'schemes'
                    ? 'Схемы ГОСТ (однолинейные и структурные)'
                    : 'Инспектор CAD / STEP сборок'}
                </span>
              </div>
            )}
          </div>

          {/* Зона 2: Переключатель Витрина / Вьювер */}
          {workspaceTab === 'catalog' && (
            <div className="hidden md:flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200/80 shrink-0">
              <button
                type="button"
                onClick={() => setCatalogDisplayMode('grid')}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  catalogDisplayMode === 'grid'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5 text-blue-600" />
                <span>Витрина</span>
              </button>
              <button
                type="button"
                onClick={() => setCatalogDisplayMode('viewer')}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  catalogDisplayMode === 'viewer'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Eye className="w-3.5 h-3.5 text-slate-600" />
                <span>Вьювер</span>
              </button>
            </div>
          )}

          {/* Зона 3: Командная палитра, сравнение, инспектор, экспорт */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowCommandPalette(true)}
              title="Поиск по библиотеке и быстрые команды (Ctrl+K)"
              className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <span className="hidden sm:inline text-slate-500">Команды и поиск</span>
              <kbd className="hidden md:inline-block px-1.5 py-0.5 text-[10px] font-mono text-slate-500 bg-white border border-slate-200 rounded">
                ⌘K
              </kbd>
            </button>

            {workspaceTab === 'catalog' && compareIds.length > 0 && (
              <button
                type="button"
                onClick={() => setShowCompareModal(true)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-indigo-800 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Scale className="w-3.5 h-3.5 text-indigo-600" />
                <span className="tabular-nums">Сравнить ({compareIds.length})</span>
              </button>
            )}

            {workspaceTab === 'catalog' &&
              catalogDisplayMode === 'viewer' &&
              activeComponent && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (zenViewport) setZenViewport(false);
                      setShowTestBench(true);
                      setTestBenchTab('ai');
                    }}
                    title="Открыть AI-ассистент RuBIM (Ctrl+J)"
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                      showTestBench && testBenchTab === 'ai' && !zenViewport
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">AI</span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={showTestBench}
                    onClick={() => {
                      if (zenViewport) setZenViewport(false);
                      setShowTestBench((v) => !v);
                    }}
                    title="Открыть или скрыть правый инженерный инспектор (QA, Параметры, Порты, Паспорт, AI)"
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                      showTestBench && !zenViewport
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <PanelRight className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">Инспектор</span>
                    {qaReport && (qaReport.warnCount > 0 || qaReport.failCount > 0) && (
                      <span className="font-mono text-[10px] tabular-nums opacity-80">
                        · {qaReport.warnCount + qaReport.failCount}
                      </span>
                    )}
                  </button>
                </>
              )}

            {workspaceTab === 'catalog' &&
              catalogDisplayMode === 'viewer' &&
              activeComponent && (
                <a
                  href={`/api/library/export?format=rubim&id=${encodeURIComponent(activeComponent.id)}${
                    rubimExportQuery ? `&${rubimExportQuery}` : ''
                  }`}
                  download={`${activeComponent.code}.rubim`}
                  title={`Скачать пакет ${activeComponent.code}.rubim для Revit и Archicad`}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Package className="w-3.5 h-3.5" />
                  <span>.rubim</span>
                </a>
              )}
          </div>
        </header>

        {workspaceTab === 'studio' ? (
          <BimStudioWorkspace
            library={library}
            selectedComponent={selectedComponent}
            existingCategories={existingCategoryNames}
            onLibraryUpdated={(updatedLibrary, focusId) => {
              setLibrary(updatedLibrary);
              if (focusId) {
                const target = updatedLibrary.components.find((c) => c.id === focusId);
                if (target) {
                  setSelectedId(target.id);
                  setDraftConnectors(target.connectors ?? []);
                } else {
                  setSelectedId(focusId);
                }
              }
            }}
            onOpenInCatalog={(comp) => {
              selectComponent(comp);
              setCatalogDisplayMode('viewer');
              setWorkspaceTab('catalog');
            }}
          />
        ) : workspaceTab === 'cad-viewer' ? (
          <CadConvertModal
            existingCategories={existingCategoryNames}
            onClose={() => setWorkspaceTab('catalog')}
            onSavedToLibrary={(newId, updatedLibrary) => {
              setLibrary(updatedLibrary);
              const created = updatedLibrary.components.find((c) => c.id === newId);
              if (created) {
                selectComponent(created);
              } else {
                setSelectedId(newId);
              }
              setWorkspaceTab('catalog');
            }}
          />
        ) : workspaceTab === 'schemes' ? (
          <SchemesWorkspace
            initialSchemes={schemes}
            libraryComponents={library.components}
            onSchemesChange={setSchemes}
            onOpenLibraryComponent={(code) => {
              const found = library.components.find((c) => c.code === code);
              if (found) selectComponent(found);
              setWorkspaceTab('catalog');
            }}
          />
        ) : catalogDisplayMode === 'grid' ? (
          <CatalogGridView
            components={gridFilteredComponents}
            selectedId={selectedComponent?.id ?? null}
            categoryLabel={activeCategoryOption ? activeCategoryOption.pathLabel : 'Все категории'}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            favoriteIds={favoriteIds}
            onToggleFavorite={toggleFavorite}
            compareIds={compareIds}
            onToggleCompare={toggleCompare}
            onOpenCompare={() => setShowCompareModal(true)}
            onOpenComponent={(comp) => {
              selectComponent(comp);
              setCatalogDisplayMode('viewer');
            }}
            onResetCategory={() => setSelectedCategoryId('__all__')}
            isFilteredCategory={effectiveCategoryId !== '__all__'}
          />
        ) : (
          <>
            {/* Сворачиваемая специализированная панель конфигуратора (рамки, лючки, свет, вентиляция) */}
            {showParametricDrawer && activeComponent && isParametricFrame && (
              <FrameConfiguratorBar
                state={frameState}
                connectors={effectiveConnectors}
                selectedConnectorId={selectedConnectorId}
                showConnectorOverlay={showConnectors || showFrameConnectorOverlay}
                onToggleConnectorOverlay={() => {
                  if (showConnectors) {
                    setShowConnectors(false);
                    setShowFrameConnectorOverlay(false);
                  } else {
                    setShowFrameConnectorOverlay((v) => !v);
                  }
                }}
                onSelectConnector={(id) => {
                  setSelectedConnectorId(id);
                  setShowFrameConnectorOverlay(true);
                }}
                onChange={handleFrameStateChange}
              />
            )}

            {showParametricDrawer && activeComponent && isParametricFloorBox && (
              <FloorBoxConfiguratorBar
                state={floorBoxState}
                connectors={effectiveConnectors}
                selectedConnectorId={selectedConnectorId}
                showConnectorOverlay={showConnectors || showFloorBoxConnectorOverlay}
                onToggleConnectorOverlay={() => {
                  if (showConnectors) {
                    setShowConnectors(false);
                    setShowFloorBoxConnectorOverlay(false);
                  } else {
                    setShowFloorBoxConnectorOverlay((v) => !v);
                  }
                }}
                onSelectConnector={(id) => {
                  setSelectedConnectorId(id);
                  setShowFloorBoxConnectorOverlay(true);
                }}
                onChange={handleFloorBoxStateChange}
              />
            )}

            {showParametricDrawer && activeComponent && isParametricLighting && (
              <LightingConfiguratorBar
                state={lightingState}
                connectors={effectiveConnectors}
                showConnectorOverlay={showConnectors || showLightingConnectorOverlay}
                onToggleConnectorOverlay={() => {
                  if (showConnectors) {
                    setShowConnectors(false);
                    setShowLightingConnectorOverlay(false);
                  } else {
                    setShowLightingConnectorOverlay((v) => !v);
                  }
                }}
                onChange={handleLightingStateChange}
              />
            )}

            {showParametricDrawer && activeComponent && isParametricSlotDiffuser && (
              <VentilationConfiguratorBar
                state={ventState}
                connectors={effectiveConnectors}
                showConnectorOverlay={showConnectors || showVentConnectorOverlay}
                onToggleConnectorOverlay={() => {
                  if (showConnectors) {
                    setShowConnectors(false);
                    setShowVentConnectorOverlay(false);
                  } else {
                    setShowVentConnectorOverlay((v) => !v);
                  }
                }}
                onChange={handleVentStateChange}
              />
            )}

            {showParametricDrawer && activeComponent && isParametricWaterOutlet && (
              <WaterOutletConfiguratorBar
                state={waterOutletState}
                connectors={effectiveConnectors}
                showConnectorOverlay={showConnectors || showWaterOutletConnectorOverlay}
                onToggleConnectorOverlay={() => {
                  if (showConnectors) {
                    setShowConnectors(false);
                    setShowWaterOutletConnectorOverlay(false);
                  } else {
                    setShowWaterOutletConnectorOverlay((v) => !v);
                  }
                }}
                onChange={handleWaterOutletStateChange}
              />
            )}

            {showParametricDrawer && activeComponent && isParametricManifold && (
              <ManifoldConfiguratorBar
                state={manifoldState}
                connectors={effectiveConnectors}
                showConnectorOverlay={showConnectors || showManifoldConnectorOverlay}
                onToggleConnectorOverlay={() => {
                  if (showConnectors) {
                    setShowConnectors(false);
                    setShowManifoldConnectorOverlay(false);
                  } else {
                    setShowManifoldConnectorOverlay((v) => !v);
                  }
                }}
                onChange={handleManifoldStateChange}
              />
            )}

        {/* Панель предпросмотра AI-черновика перед сохранением в библиотеку */}
        {aiPreviewDraft && (
          <div className="shrink-0 px-4 py-2 bg-blue-50 border-b border-blue-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <Sparkles className="w-4 h-4 text-blue-600 shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                  <span>
                    {aiPreviewDraft.action === 'create_new'
                      ? `Предпросмотр нового компонента: ${aiPreviewDraft.code}`
                      : `Предпросмотр правок: ${aiPreviewDraft.code}`}
                  </span>
                  {aiPreviewDraft.qaSummary && (
                    <span className="font-mono text-[11px] font-semibold text-blue-700 tabular-nums">
                      QA {aiPreviewDraft.qaSummary.passCount}/{aiPreviewDraft.qaSummary.totalChecks}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-600 truncate max-w-2xl">
                  {aiDraftSaveError ? (
                    <span className="text-red-700 font-semibold">{aiDraftSaveError}</span>
                  ) : (
                    aiPreviewDraft.changeSummary
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isAiDraftSaving}
                onClick={handleRejectAiDraft}
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Отклонить</span>
              </button>
              <button
                type="button"
                disabled={isAiDraftSaving}
                onClick={() => void handleApplyAiDraft()}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {isAiDraftSaving
                    ? 'Сохраняю...'
                    : 'Применить и сохранить в библиотеку'}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Главный вьюпорт с плавающим CAD HUD + Единый правый TestBenchPanel */}
        {activeComponent && activeCaps ? (
          <main className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
            <div className="relative flex-1 min-h-0 min-w-0 flex flex-col lg:flex-row overflow-hidden">
              {/* Плавающий верхний HUD выбора режима визуализации (УГО / 2D / 3D / Split) */}
              {availableModeCount > 1 && (
                <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
                  <div className="flex items-center p-1 bg-white/90 backdrop-blur-md rounded-lg border border-slate-200/90 shadow-xs">
                    {canShowUgoTab && (
                      <button
                        type="button"
                        onClick={() => setViewMode('ugo')}
                        className={`flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          effectiveViewMode === 'ugo'
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Workflow className="w-3 h-3" />
                        <span className="hidden sm:inline">УГО</span>
                      </button>
                    )}
                    {canShow2dTab && (
                      <button
                        type="button"
                        onClick={() => setViewMode('2d')}
                        className={`flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          effectiveViewMode === '2d'
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <FileCode2 className="w-3 h-3" />
                        <span>2D</span>
                      </button>
                    )}
                    {canShow3dTab && (
                      <button
                        type="button"
                        onClick={() => setViewMode('3d')}
                        className={`flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          effectiveViewMode === '3d'
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Box className="w-3 h-3" />
                        <span>3D</span>
                      </button>
                    )}
                    {canShowAllTab && (
                      <button
                        type="button"
                        onClick={() => setViewMode('all')}
                        className={`flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          effectiveViewMode === 'all'
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Columns2 className="w-3 h-3" />
                        <span className="hidden sm:inline">
                          {showUgoInSplit ? 'Все' : '2D+3D'}
                        </span>
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setZenViewport((v) => !v)}
                    title={zenViewport ? 'Вернуть боковые панели' : 'Развернуть сцену на весь экран'}
                    className="p-2 bg-white/90 backdrop-blur-md rounded-lg border border-slate-200/90 shadow-xs text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                  >
                    {zenViewport ? (
                      <Minimize2 className="w-3.5 h-3.5" />
                    ) : (
                      <Maximize2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              )}

              {/* Плавающий нижний HUD статуса модели и быстрого перехода к QA / Параметрам */}
              <div className="pointer-events-none absolute bottom-3 left-3 z-20 flex flex-wrap items-center gap-1.5">
                <div className="pointer-events-auto flex items-center gap-2.5 px-3 py-1.5 bg-white/90 backdrop-blur-md border border-slate-200/90 rounded-lg shadow-xs text-[11px]">
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {dims.width} × {dims.height} × {dims.depth} мм
                  </span>
                  {activeCaps.supportsDinModules && activeComponent.meta.modules && (
                    <>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono text-slate-600 tabular-nums">
                        {activeComponent.meta.modules} DIN
                      </span>
                    </>
                  )}
                  {activeCaps.supportsConnectors && (
                    <>
                      <span className="text-slate-300">·</span>
                      <button
                        type="button"
                        onClick={() => {
                          setZenViewport(false);
                          setShowTestBench(true);
                          setTestBenchTab('connectors');
                        }}
                        className="font-mono text-blue-700 hover:text-blue-800 font-semibold tabular-nums cursor-pointer"
                      >
                        {effectiveConnectors.length} порт.
                      </button>
                    </>
                  )}
                  {qaReport && (
                    <>
                      <span className="text-slate-300">·</span>
                      <button
                        type="button"
                        onClick={() => {
                          setZenViewport(false);
                          setShowTestBench(true);
                          setTestBenchTab('qa');
                        }}
                        className={`inline-flex items-center gap-1 font-semibold cursor-pointer ${
                          qaReport.status === 'pass'
                            ? 'text-emerald-700 hover:text-emerald-800'
                            : qaReport.status === 'fail'
                            ? 'text-red-700 hover:text-red-800'
                            : 'text-amber-700 hover:text-amber-800'
                        }`}
                      >
                        {qaReport.status === 'pass' ? (
                          <ShieldCheck className="w-3.5 h-3.5" />
                        ) : qaReport.status === 'fail' ? (
                          <ShieldAlert className="w-3.5 h-3.5" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {qaReport.status === 'pass'
                            ? 'BIM OK'
                            : `${qaReport.warnCount + qaReport.failCount} замеч.`}
                        </span>
                      </button>
                    </>
                  )}
                  {(flexIsActive || revitSanitizePreview) && (
                    <>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono text-blue-700 font-semibold">
                        {revitSanitizePreview ? 'Revit ≥0.85' : 'Flex'}
                      </span>
                    </>
                  )}
                </div>

                {(isParametricFrame ||
                  isParametricFloorBox ||
                  isParametricLighting ||
                  isParametricSlotDiffuser ||
                  isParametricWaterOutlet ||
                  isParametricManifold) && (
                  <button
                    type="button"
                    onClick={() => setShowParametricDrawer((v) => !v)}
                    className="pointer-events-auto flex items-center gap-1.5 px-2.5 py-1.5 bg-white/90 backdrop-blur-md border border-slate-200/90 rounded-lg shadow-xs text-[11px] font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
                  >
                    <Sliders className="w-3 h-3 text-blue-600" />
                    <span>{showParametricDrawer ? 'Скрыть панель' : 'Конфигуратор'}</span>
                  </button>
                )}
              </div>

              {effectiveViewMode === 'all' && (
                <>
                  {/* 3 вида: УГО + 2D слева, 3D справа */}
                  {showUgoInSplit && canShow2dTab && canShow3dTab && (
                    <>
                      <div className="h-1/2 lg:h-full lg:w-[44%] flex flex-col border-b lg:border-b-0 lg:border-r border-slate-200 min-h-0 min-w-0">
                        <section className="relative h-1/2 min-h-0 border-b border-slate-200">
                          <div className="absolute top-3 left-3 z-10 px-2.5 py-1 bg-white/95 border border-slate-200 rounded-md text-[11px] font-semibold text-slate-700 pointer-events-none">
                            {activeCaps.viewUgoLabel}
                          </div>
                          <ComponentUgoViewer
                            component={activeComponent}
                            connectors={effectiveConnectors}
                            showConnectors={showConnectorsOverlay}
                            selectedConnectorId={selectedConnectorId}
                            hoveredConnectorId={hoveredConnectorId}
                            onSelectConnector={(id) => setSelectedConnectorId(id)}
                            onHoverConnector={setHoveredConnectorId}
                          />
                        </section>
                        <section className="relative h-1/2 min-h-0">
                          <div className="absolute top-3 left-3 z-10 px-2.5 py-1 bg-white/95 border border-slate-200 rounded-md text-[11px] font-semibold text-slate-700 pointer-events-none">
                            {activeCaps.view2dLabel}
                          </div>
                          <Component2DViewer
                            component={activeComponent}
                            showConnectors={showConnectorsOverlay}
                            connectors={effectiveConnectors}
                            selectedConnectorId={selectedConnectorId}
                            hoveredConnectorId={hoveredConnectorId}
                            onSelectConnector={(id) => setSelectedConnectorId(id)}
                            onHoverConnector={setHoveredConnectorId}
                            onUpdateConnector2D={handleUpdateConnector2D}
                            pickMode2D={pickMode2D}
                            onPickPlace2D={handlePickPlace2D}
                            onCancelPickMode2D={() => setPickMode2D(false)}
                            aiPickMode={aiPickMode}
                            pickedElements={pickedSceneElements}
                            onPickElementForAi={handlePickElementForAi}
                            onCancelAiPickMode={() => setAiPickMode(false)}
                          />
                        </section>
                      </div>
                      <section className="relative h-1/2 lg:h-full lg:flex-1 min-h-0 min-w-0">
                        <Component3DViewer
                          component={activeComponent}
                          showConnectors={showConnectorsOverlay}
                          connectors={effectiveConnectors}
                          selectedConnectorId={selectedConnectorId}
                          hoveredConnectorId={hoveredConnectorId}
                          onSelectConnector={(id) => setSelectedConnectorId(id)}
                          onHoverConnector={setHoveredConnectorId}
                          pickMode3D={pickMode3D}
                          onPickPlace3D={handlePickPlace3D}
                          onCancelPickMode3D={() => setPickMode3D(false)}
                          parametricState={viewerParametricState}
                          revitDiffEnabled={revitSanitizePreview}
                          rawGeometrySpec={rawGeometryForDiff}
                          aiPickMode={aiPickMode}
                          pickedPartNodeIndices={picked3dNodeIndices}
                          pickedConnectorIds={pickedConnectorIds}
                          onPickElementForAi={handlePickElementForAi}
                          onCancelAiPickMode={() => setAiPickMode(false)}
                        />
                      </section>
                    </>
                  )}

                  {/* 2 вида без УГО (например, мебель / архитектура): 2D + 3D на всю высоту */}
                  {!showUgoInSplit && canShow2dTab && canShow3dTab && (
                    <>
                      <section className="relative h-1/2 lg:h-full lg:w-[45%] border-b lg:border-b-0 lg:border-r border-slate-200 min-h-0 min-w-0">
                        <div className="absolute top-3 left-3 z-10 px-2.5 py-1 bg-white/95 border border-slate-200 rounded-md text-[11px] font-semibold text-slate-700 pointer-events-none">
                          {activeCaps.view2dLabel}
                        </div>
                        <Component2DViewer
                          component={activeComponent}
                          showConnectors={showConnectorsOverlay}
                          connectors={effectiveConnectors}
                          selectedConnectorId={selectedConnectorId}
                          hoveredConnectorId={hoveredConnectorId}
                          onSelectConnector={(id) => setSelectedConnectorId(id)}
                          onHoverConnector={setHoveredConnectorId}
                          onUpdateConnector2D={handleUpdateConnector2D}
                          pickMode2D={pickMode2D}
                          onPickPlace2D={handlePickPlace2D}
                          onCancelPickMode2D={() => setPickMode2D(false)}
                          aiPickMode={aiPickMode}
                          pickedElements={pickedSceneElements}
                          onPickElementForAi={handlePickElementForAi}
                          onCancelAiPickMode={() => setAiPickMode(false)}
                        />
                      </section>
                      <section className="relative h-1/2 lg:h-full lg:flex-1 min-h-0 min-w-0">
                        <Component3DViewer
                          component={activeComponent}
                          showConnectors={showConnectorsOverlay}
                          connectors={effectiveConnectors}
                          selectedConnectorId={selectedConnectorId}
                          hoveredConnectorId={hoveredConnectorId}
                          onSelectConnector={(id) => setSelectedConnectorId(id)}
                          onHoverConnector={setHoveredConnectorId}
                          pickMode3D={pickMode3D}
                          onPickPlace3D={handlePickPlace3D}
                          onCancelPickMode3D={() => setPickMode3D(false)}
                          parametricState={viewerParametricState}
                          revitDiffEnabled={revitSanitizePreview}
                          rawGeometrySpec={rawGeometryForDiff}
                          aiPickMode={aiPickMode}
                          pickedPartNodeIndices={picked3dNodeIndices}
                          pickedConnectorIds={pickedConnectorIds}
                          onPickElementForAi={handlePickElementForAi}
                          onCancelAiPickMode={() => setAiPickMode(false)}
                        />
                      </section>
                    </>
                  )}

                  {/* УГО + 3D (если нет 2D чертежа) */}
                  {showUgoInSplit && !canShow2dTab && canShow3dTab && (
                    <>
                      <section className="relative h-1/2 lg:h-full lg:w-[44%] border-b lg:border-b-0 lg:border-r border-slate-200 min-h-0 min-w-0">
                        <div className="absolute top-3 left-3 z-10 px-2.5 py-1 bg-white/95 border border-slate-200 rounded-md text-[11px] font-semibold text-slate-700 pointer-events-none">
                          {activeCaps.viewUgoLabel}
                        </div>
                        <ComponentUgoViewer
                          component={activeComponent}
                          connectors={effectiveConnectors}
                          showConnectors={showConnectorsOverlay}
                          selectedConnectorId={selectedConnectorId}
                          hoveredConnectorId={hoveredConnectorId}
                          onSelectConnector={(id) => setSelectedConnectorId(id)}
                          onHoverConnector={setHoveredConnectorId}
                        />
                      </section>
                      <section className="relative h-1/2 lg:h-full lg:flex-1 min-h-0 min-w-0">
                        <Component3DViewer
                          component={activeComponent}
                          showConnectors={showConnectorsOverlay}
                          connectors={effectiveConnectors}
                          selectedConnectorId={selectedConnectorId}
                          hoveredConnectorId={hoveredConnectorId}
                          onSelectConnector={(id) => setSelectedConnectorId(id)}
                          onHoverConnector={setHoveredConnectorId}
                          pickMode3D={pickMode3D}
                          onPickPlace3D={handlePickPlace3D}
                          onCancelPickMode3D={() => setPickMode3D(false)}
                          parametricState={viewerParametricState}
                          revitDiffEnabled={revitSanitizePreview}
                          rawGeometrySpec={rawGeometryForDiff}
                          aiPickMode={aiPickMode}
                          pickedPartNodeIndices={picked3dNodeIndices}
                          pickedConnectorIds={pickedConnectorIds}
                          onPickElementForAi={handlePickElementForAi}
                          onCancelAiPickMode={() => setAiPickMode(false)}
                        />
                      </section>
                    </>
                  )}

                  {/* УГО + 2D (если нет 3D) */}
                  {showUgoInSplit && canShow2dTab && !canShow3dTab && (
                    <>
                      <section className="relative h-1/2 lg:h-full lg:w-1/2 border-b lg:border-b-0 lg:border-r border-slate-200 min-h-0 min-w-0">
                        <div className="absolute top-3 left-3 z-10 px-2.5 py-1 bg-white/95 border border-slate-200 rounded-md text-[11px] font-semibold text-slate-700 pointer-events-none">
                          {activeCaps.viewUgoLabel}
                        </div>
                        <ComponentUgoViewer
                          component={activeComponent}
                          connectors={effectiveConnectors}
                          showConnectors={showConnectorsOverlay}
                          selectedConnectorId={selectedConnectorId}
                          hoveredConnectorId={hoveredConnectorId}
                          onSelectConnector={(id) => setSelectedConnectorId(id)}
                          onHoverConnector={setHoveredConnectorId}
                        />
                      </section>
                      <section className="relative h-1/2 lg:h-full lg:w-1/2 min-h-0 min-w-0">
                        <div className="absolute top-3 left-3 z-10 px-2.5 py-1 bg-white/95 border border-slate-200 rounded-md text-[11px] font-semibold text-slate-700 pointer-events-none">
                          {activeCaps.view2dLabel}
                        </div>
                        <Component2DViewer
                          component={activeComponent}
                          showConnectors={showConnectorsOverlay}
                          connectors={effectiveConnectors}
                          selectedConnectorId={selectedConnectorId}
                          hoveredConnectorId={hoveredConnectorId}
                          onSelectConnector={(id) => setSelectedConnectorId(id)}
                          onHoverConnector={setHoveredConnectorId}
                          onUpdateConnector2D={handleUpdateConnector2D}
                          pickMode2D={pickMode2D}
                          onPickPlace2D={handlePickPlace2D}
                          onCancelPickMode2D={() => setPickMode2D(false)}
                          aiPickMode={aiPickMode}
                          pickedElements={pickedSceneElements}
                          onPickElementForAi={handlePickElementForAi}
                          onCancelAiPickMode={() => setAiPickMode(false)}
                        />
                      </section>
                    </>
                  )}
                </>
              )}

              {effectiveViewMode === 'ugo' && canShowUgoTab && (
                <section className="relative w-full h-full min-h-0 min-w-0">
                  <div className="absolute top-3 left-3 z-10 px-2.5 py-1 bg-white/95 border border-slate-200 rounded-md text-[11px] font-semibold text-slate-700 pointer-events-none">
                    {activeCaps.viewUgoLabel}
                  </div>
                  <ComponentUgoViewer
                    component={activeComponent}
                    connectors={effectiveConnectors}
                    showConnectors={showConnectorsOverlay}
                    selectedConnectorId={selectedConnectorId}
                    hoveredConnectorId={hoveredConnectorId}
                    onSelectConnector={(id) => setSelectedConnectorId(id)}
                    onHoverConnector={setHoveredConnectorId}
                  />
                </section>
              )}

              {effectiveViewMode === '2d' && canShow2dTab && (
                <section className="relative w-full h-full min-h-0 min-w-0">
                  <div className="absolute top-3 left-3 z-10 px-2.5 py-1 bg-white/95 border border-slate-200 rounded-md text-[11px] font-semibold text-slate-700 pointer-events-none">
                    {activeCaps.view2dLabel}
                  </div>
                  <Component2DViewer
                    component={activeComponent}
                    showConnectors={showConnectorsOverlay}
                    connectors={effectiveConnectors}
                    selectedConnectorId={selectedConnectorId}
                    hoveredConnectorId={hoveredConnectorId}
                    onSelectConnector={(id) => setSelectedConnectorId(id)}
                    onHoverConnector={setHoveredConnectorId}
                    onUpdateConnector2D={handleUpdateConnector2D}
                    pickMode2D={pickMode2D}
                    onPickPlace2D={handlePickPlace2D}
                    onCancelPickMode2D={() => setPickMode2D(false)}
                    aiPickMode={aiPickMode}
                    pickedElements={pickedSceneElements}
                    onPickElementForAi={handlePickElementForAi}
                    onCancelAiPickMode={() => setAiPickMode(false)}
                  />
                </section>
              )}

              {effectiveViewMode === '3d' && canShow3dTab && (
                <section className="relative w-full h-full min-h-0 min-w-0">
                  <Component3DViewer
                    component={activeComponent}
                    showConnectors={showConnectorsOverlay}
                    connectors={effectiveConnectors}
                    selectedConnectorId={selectedConnectorId}
                    hoveredConnectorId={hoveredConnectorId}
                    onSelectConnector={(id) => setSelectedConnectorId(id)}
                    onHoverConnector={setHoveredConnectorId}
                    pickMode3D={pickMode3D}
                    onPickPlace3D={handlePickPlace3D}
                    onCancelPickMode3D={() => setPickMode3D(false)}
                    parametricState={viewerParametricState}
                    revitDiffEnabled={revitSanitizePreview}
                    rawGeometrySpec={rawGeometryForDiff}
                    aiPickMode={aiPickMode}
                    pickedPartNodeIndices={picked3dNodeIndices}
                    pickedConnectorIds={pickedConnectorIds}
                    onPickElementForAi={handlePickElementForAi}
                    onCancelAiPickMode={() => setAiPickMode(false)}
                  />
                </section>
              )}
            </div>

            {/* Единый правый док TestBenchPanel (QA-тест | Параметры | Порты | Паспорт) */}
            {showTestBench && !zenViewport && qaReport && (
              <TestBenchPanel
                component={activeComponent}
                activeTab={testBenchTab}
                onChangeTab={(tab) => {
                  setTestBenchTab(tab);
                  if (tab === 'connectors') {
                    setShowConnectors(true);
                  } else {
                    setPickMode2D(false);
                    setPickMode3D(false);
                  }
                }}
                onClose={() => {
                  setPickMode2D(false);
                  setPickMode3D(false);
                  setShowTestBench(false);
                }}
                qaReport={qaReport}
                baseDims={baseDims}
                effectiveDims={dims}
                flexDims={flexDims}
                onChangeFlexDims={(nextDims) =>
                  setFlexDimsOverride({
                    componentId: baseComponent?.id ?? activeComponent.id,
                    dims: nextDims,
                  })
                }
                onResetFlexDims={() => setFlexDimsOverride(null)}
                revitSanitizePreview={revitSanitizePreview}
                onToggleRevitSanitizePreview={() => setRevitSanitizePreview((v) => !v)}
                onSyncAllConnectors2DTo3D={handleSyncAllConnectors2DTo3D}
                onFillMissingInwardOffsets={handleFillMissingInwardOffsets}
                showConnectorsOverlay={showConnectorsOverlay}
                onToggleConnectorsOverlay={() => {
                  setShowConnectors((v) => !v);
                  setPickMode2D(false);
                  setPickMode3D(false);
                }}
                connectors={effectiveConnectors}
                selectedConnectorId={selectedConnectorId}
                hoveredConnectorId={hoveredConnectorId}
                onSelectConnector={(id) => setSelectedConnectorId(id || null)}
                onHoverConnector={setHoveredConnectorId}
                onChangeConnectors={handleChangeConnectors}
                onSaveConnectors={handleSaveConnectors}
                onResetConnectors={handleResetConnectors}
                isSavingConnectors={isSavingConnectors}
                hasUnsavedConnectors={hasUnsavedConnectors}
                saveStatus={saveStatus}
                saveError={saveError}
                pickMode2D={pickMode2D}
                onTogglePickMode2D={() => {
                  setPickMode3D(false);
                  setPickMode2D((v) => !v);
                }}
                pickMode3D={pickMode3D}
                onTogglePickMode3D={() => {
                  setPickMode2D(false);
                  setPickMode3D((v) => !v);
                }}
                autoSync2D3D={autoSync2D3D}
                onToggleAutoSync={() => setAutoSync2D3D((v) => !v)}
                isParametricValve={isParametricValve}
                isParametricMixValve={isParametricMixValve}
                isParametricAngleValve={isParametricAngleValve}
                paramDn={paramDn}
                onParamDnChange={handleParamDnChange}
                paramMix={paramMix}
                onParamMixChange={setParamMix}
                paramPortMode={paramPortMode}
                onParamPortModeChange={setParamPortMode}
                paramHandleAngleDeg={paramHandleAngleDeg}
                onParamHandleAngleChange={setParamHandleAngleDeg}
                paramInwardOffset={paramInwardOffset}
                onParamInwardChange={handleParamInwardChange}
                showFlowArrows={showFlowArrows}
                onToggleFlowArrows={() => setShowFlowArrows((v) => !v)}
                frameConfig={isParametricFrame ? frameState : undefined}
                floorBoxConfig={isParametricFloorBox ? floorBoxState : undefined}
                lightingConfig={isParametricLighting ? lightingState : undefined}
                ventConfig={isParametricSlotDiffuser ? ventState : undefined}
                waterOutletConfig={isParametricWaterOutlet ? waterOutletState : undefined}
                manifoldConfig={isParametricManifold ? manifoldState : undefined}
                showParametricDrawer={showParametricDrawer}
                onToggleParametricDrawer={() => setShowParametricDrawer((v) => !v)}
                rubimExportQuery={rubimExportQuery}
                isFavorite={favoriteIds.has(activeComponent.id)}
                onToggleFavorite={() => toggleFavorite(activeComponent.id)}
                isInCompare={compareIds.includes(activeComponent.id)}
                onToggleCompare={() => toggleCompare(activeComponent.id)}
                onOpenCodeModal={() => setShowCodeModal(true)}
                onOpenInStudio={() => setWorkspaceTab('studio')}
                aiMessages={aiMessages}
                onAiSendPrompt={handleAiSendPrompt}
                onAiClearChat={() => setAiMessages([])}
                isAiSending={isAiSending}
                aiThinkingMode={aiThinkingMode}
                onAiChangeThinkingMode={setAiThinkingMode}
                aiAttachments={aiAttachments}
                onAiAddAttachments={(files) =>
                  setAiAttachments((prev) => [...prev, ...files].slice(0, 6))
                }
                onAiRemoveAttachment={(id) =>
                  setAiAttachments((prev) => prev.filter((a) => a.id !== id))
                }
                pickedSceneElements={pickedSceneElements}
                onRemovePickedElement={(id) =>
                  setPickedSceneElements((prev) => prev.filter((el) => el.id !== id))
                }
                onClearPickedElements={() => setPickedSceneElements([])}
                aiPickMode={aiPickMode}
                onToggleAiPickMode={() => {
                  setPickMode2D(false);
                  setPickMode3D(false);
                  setAiPickMode((v) => !v);
                }}
                aiPreviewDraft={aiPreviewDraft}
                onPreviewAiDraft={handlePreviewAiDraft}
                externalMcpServers={externalMcpServers}
                onOpenMcpHub={() => setShowMcpModal(true)}
              />
            )}
          </main>
        ) : (
          <main className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <p className="text-base font-bold text-slate-800">Каталог компонентов пуст</p>
            <p className="text-xs text-slate-500 mt-1.5 max-w-md">
              Добавьте папки категорий и компонентов в директорию{' '}
              <span className="font-mono text-slate-700">/library</span> или создайте новый элемент
              через кнопку в боковой панели.
            </p>
          </main>
        )}
          </>
        )}
      </div>

      {/* Модальное окно просмотра кода */}
      {showCodeModal && activeComponent && (
        <CodeInspectorModal
          component={activeComponent}
          onClose={() => setShowCodeModal(false)}
        />
      )}

      {/* Модальное окно добавления компонента */}
      {showAddModal && (
        <AddComponentModal
          existingCategories={existingCategoryNames}
          onClose={() => setShowAddModal(false)}
          onAdded={(newId, updatedLibrary) => {
            setLibrary(updatedLibrary);
            const created = updatedLibrary.components.find((c) => c.id === newId);
            if (created) {
              selectComponent(created);
            } else {
              setSelectedId(newId);
            }
          }}
        />
      )}

      {/* Модальное окно SQLite library.db (импорт / экспорт) */}
      {showDbModal && (
        <DbImportExportModal
          storageInfo={library.storageInfo}
          selectedComponent={selectedComponent}
          rubimExportQuery={rubimExportQuery}
          onClose={() => setShowDbModal(false)}
          onLibraryUpdated={(updatedLibrary) => {
            setLibrary(updatedLibrary);
            const stillExists = selectedComponent
              ? updatedLibrary.components.find((c) => c.id === selectedComponent.id)
              : null;
            if (stillExists) {
              setDraftConnectors(stillExists.connectors ?? []);
              setHasUnsavedConnectors(false);
            } else if (updatedLibrary.components[0]) {
              selectComponent(updatedLibrary.components[0]);
            } else {
              setSelectedId(null);
            }
            fetch('/api/schemes', { cache: 'no-store' })
              .then((res) => (res.ok ? res.json() : null))
              .then((data) => {
                if (data?.schemes) {
                  setSchemes(data.schemes);
                }
              })
              .catch(() => {});
          }}
        />
      )}
      {/* Модальное окно сравнения BIM-компонентов */}
      {showCompareModal && compareComponents.length > 0 && (
        <CompareModal
          components={compareComponents}
          onRemove={(id) =>
            setCompareIds((prev) => {
              const next = prev.filter((item) => item !== id);
              if (next.length === 0) setShowCompareModal(false);
              return next;
            })
          }
          onClear={() => {
            setCompareIds([]);
            setShowCompareModal(false);
          }}
          onOpenComponent={(comp) => {
            selectComponent(comp);
            setCatalogDisplayMode('viewer');
            setShowCompareModal(false);
          }}
          onClose={() => setShowCompareModal(false)}
        />
      )}
      {/* Командная палитра (Cmd+K / Ctrl+K) */}
      {showCommandPalette && (
        <CommandPalette
          isOpen={showCommandPalette}
          onClose={() => setShowCommandPalette(false)}
          components={library.components}
          categories={library.categories}
          activeComponent={activeComponent}
          actions={commandActions}
          onSelectComponent={(comp) => {
            selectComponent(comp);
            setWorkspaceTab('catalog');
            setCatalogDisplayMode('viewer');
          }}
          onSelectCategory={(categoryId) => {
            setSelectedCategoryId(categoryId);
            setWorkspaceTab('catalog');
            setCatalogDisplayMode('grid');
          }}
        />
      )}

      {/* Модальное окно MCP-интеграции и внешних серверов */}
      {showMcpModal && (
        <McpHubModal
          isOpen={showMcpModal}
          onClose={() => setShowMcpModal(false)}
          servers={externalMcpServers}
          onChangeServers={handleChangeExternalMcpServers}
        />
      )}
    </div>
  );
}
