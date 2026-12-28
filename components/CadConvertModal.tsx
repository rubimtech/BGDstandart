'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Upload,
  FileCode2,
  CheckCircle2,
  AlertTriangle,
  Save,
  Copy,
  Check,
  RefreshCw,
  Box,
  Layers,
  Cable,
  Activity,
  Plus,
  Trash2,
  Wand2,
  Crosshair,
  Eye,
  EyeOff,
  Search,
  SlidersHorizontal,
  Focus,
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import type { CadAxisPreset, CadConversionResult } from '@/lib/cad-converter';
import {
  buildClientAssemblyPreview,
  prepareClientMeshesForSave,
  type ClientAssemblyPreviewBundle,
  type RawOcctWorkerMesh,
} from '@/lib/cad-client-preview';
import type {
  ComponentConnector,
  ComponentDomain,
  ConnectorRole,
  ConnectorSide2D,
  LibraryComponent,
  LibraryScanResult,
} from '@/lib/library-types';
import {
  CONNECTOR_ROLE_META,
  ELECTRICAL_ROLES,
  PIPE_ROLES,
  directionFor2DSide,
  directionFor3DSide,
  generatePresetConnectors,
  isPipeConnector,
} from '@/lib/connectors-utils';
import {
  CATEGORY_PROFILES,
  DOMAIN_OPTIONS,
  RECOMMENDED_CATEGORY_PRESETS,
  inferDomainFromCategoryPath,
  isNonDinElectricalSubcategory,
  normalizeComponentDomain,
  parseCategoryPath,
} from '@/lib/category-profiles';
import Component3DViewer, { type PickPlace3DHit } from './Component3DViewer';
import Component2DViewer from './Component2DViewer';

interface CadConvertModalProps {
  existingCategories: string[];
  onClose: () => void;
  onSavedToLibrary: (newId: string, updatedLibrary: LibraryScanResult) => void;
}

const CHUNK_SIZE_BYTES = 4 * 1024 * 1024; // 4 МБ на фрагмент (ниже лимита 32 МБ HTTP-прокси)

function isClientOcctFormat(filename: string): 'step' | 'iges' | 'brep' | null {
  const ext = filename.toLowerCase().split('.').pop() || '';
  if (ext === 'step' || ext === 'stp') return 'step';
  if (ext === 'iges' || ext === 'igs') return 'iges';
  if (ext === 'brep') return 'brep';
  return null;
}

const AXIS_QUICK_OPTIONS = [
  { id: 'auto', label: 'Авто' },
  { id: 'cad_z_up_to_rubim_vertical', label: 'Z-up → DIN' },
  { id: 'cad_z_up_front_plus_y', label: 'Фасад +Y' },
  { id: 'cad_y_up_to_rubim_vertical', label: 'Y-up GLB' },
  { id: 'cad_z_up_to_rubim_pipe_plan', label: 'Трубы XY' },
  { id: 'identity', label: 'Как есть' },
];

const SCALE_QUICK_OPTIONS = [
  { value: '', label: 'Авто' },
  { value: '1', label: '×1 мм' },
  { value: '10', label: '×10 см' },
  { value: '1000', label: '×1000 м' },
  { value: '25.4', label: '×25.4 in' },
];

async function parseApiJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  if (!text.trim()) {
    throw new Error(`Пустой ответ сервера (HTTP ${res.status})`);
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    if (res.status === 413) {
      throw new Error('Размер одного HTTP-запроса превысил лимит прокси-сервера (HTTP 413).');
    }
    if (res.status === 502 || res.status === 504) {
      throw new Error(
        `Превышено время ожидания или лимит ответа при разборе крупной модели (HTTP ${res.status}).`
      );
    }
    if (/Starting Server\.\.\./i.test(text) || /^<!doctype html|^<html/i.test(text.trim())) {
      throw new Error(
        'Сервер перезапускался и не успел ответить. Повторите сохранение через пару секунд.'
      );
    }
    const cleanText = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180);
    throw new Error(
      `Сервер вернул некорректный ответ (HTTP ${res.status}, не JSON)${cleanText ? `: ${cleanText}` : ''}`
    );
  }
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} КБ`;
}

function filterSvg2dByHiddenParts(svg: string, hiddenIndices: number[]): string {
  if (!svg || hiddenIndices.length === 0) return svg;
  const hiddenSet = new Set(hiddenIndices);
  return svg.replace(
    /<g\b([^>]*\bdata-part-index="(\d+)"[^>]*)>/g,
    (full, attrs: string, idxStr: string) => {
      if (!hiddenSet.has(Number(idxStr))) return full;
      if (/\bdisplay=/.test(attrs)) return full;
      return `<g${attrs} display="none">`;
    }
  );
}

export default function CadConvertModal({
  existingCategories,
  onClose,
  onSavedToLibrary,
}: CadConvertModalProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const initialCategory = existingCategories[0] || 'Импортированные из CAD';
  const [category, setCategory] = useState(initialCategory);
  const [domain, setDomain] = useState<ComponentDomain>(
    () => inferDomainFromCategoryPath(parseCategoryPath(initialCategory, '')) || 'electrical'
  );
  const [axisPreset, setAxisPreset] = useState('auto');
  const [unitScale, setUnitScale] = useState('');
  const [defaultDepthMm, setDefaultDepthMm] = useState('67.5');
  const [defaultInwardOffsetMm, setDefaultInwardOffsetMm] = useState('12');
  const [applyAnchors, setApplyAnchors] = useState(true);

  const activeProfile = CATEGORY_PROFILES[domain] ?? CATEGORY_PROFILES.generic;
  const supportsConnectors = activeProfile.supportsConnectors;
  const parsedCategoryPath = useMemo(() => parseCategoryPath(category), [category]);
  const supportsDinModules =
    domain === 'electrical' && !isNonDinElectricalSubcategory(parsedCategoryPath);
  const categorySuggestions = useMemo(() => {
    const merged = new Set<string>(existingCategories);
    for (const preset of RECOMMENDED_CATEGORY_PRESETS) {
      merged.add(preset.pathLabel);
    }
    return Array.from(merged);
  }, [existingCategories]);

  const [isConverting, setIsConverting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [progressPct, setProgressPct] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [result, setResult] = useState<CadConversionResult | null>(null);
  const [clientBundle, setClientBundle] = useState<ClientAssemblyPreviewBundle | null>(null);
  const rawOcctRef = useRef<{
    fileKey: string;
    fmt: 'step' | 'iges' | 'brep';
    meshes: RawOcctWorkerMesh[];
    linearDeflection: number;
    angularDeflection: number;
    fileSizeMb: number;
  } | null>(null);
  const activeWorkerRef = useRef<Worker | null>(null);

  const [cacheId, setCacheId] = useState<string | null>(null);
  const [cachedParseSignature, setCachedParseSignature] = useState<string | null>(null);
  const [paramsCollapsed, setParamsCollapsed] = useState(false);
  const [showPartsSidebar, setShowPartsSidebar] = useState(true);

  useEffect(() => {
    return () => {
      activeWorkerRef.current?.terminate();
      activeWorkerRef.current = null;
    };
  }, []);

  // Состояние инспектора деталей сборки (STEP/IGES/OBJ/GLB)
  const [hiddenPartIndices, setHiddenPartIndices] = useState<number[]>([]);
  const [selectedPartIndex, setSelectedPartIndex] = useState<number | null>(null);
  const [partInspectMode, setPartInspectMode] = useState(true);
  const [partSearch, setPartSearch] = useState('');
  const [partSort, setPartSort] = useState<'order' | 'sizeDesc' | 'sizeAsc' | 'trisDesc'>('order');
  const [smallThresholdMm, setSmallThresholdMm] = useState('5');
  const [recenterOnVisible, setRecenterOnVisible] = useState(true);
  const partRowRefs = useRef<Record<number, HTMLDivElement | null>>({});

  const [draftConnectors, setDraftConnectors] = useState<ComponentConnector[]>([]);
  const [selectedConnId, setSelectedConnId] = useState<string | null>(null);
  const [pickMode2D, setPickMode2D] = useState(false);
  const [pickMode3D, setPickMode3D] = useState(false);

  const [activeTab, setActiveTab] = useState<
    'preview3d' | 'preview2d' | 'connectors' | 'diagnostics'
  >('preview3d');
  const [copiedJson, setCopiedJson] = useState(false);

  const currentParseSignature = useMemo(() => {
    if (!selectedFile) return '';
    return [
      selectedFile.name,
      selectedFile.size,
      selectedFile.lastModified,
      domain,
      axisPreset,
      unitScale.trim(),
      defaultDepthMm.trim(),
      defaultInwardOffsetMm.trim(),
      supportsConnectors && applyAnchors ? '1' : '0',
    ].join('|');
  }, [
    selectedFile,
    domain,
    axisPreset,
    unitScale,
    defaultDepthMm,
    defaultInwardOffsetMm,
    supportsConnectors,
    applyAnchors,
  ]);

  const canSaveFromCache = Boolean(
    result &&
      (cacheId || clientBundle) &&
      cachedParseSignature === currentParseSignature
  );

  const indexedParts = useMemo(() => {
    if (!result) return [];
    return result.diagnostics.parts.map((part, idx) => ({
      partIndex: typeof part.partIndex === 'number' ? part.partIndex : idx,
      part,
      maxExtentMm: Math.max(part.boundsMm.size[0], part.boundsMm.size[1], part.boundsMm.size[2]),
    }));
  }, [result]);

  const meshParts = useMemo(
    () => indexedParts.filter((item) => item.part.kind === 'mesh'),
    [indexedParts]
  );

  const hiddenSet = useMemo(() => new Set(hiddenPartIndices), [hiddenPartIndices]);

  const visibleMeshParts = useMemo(
    () => meshParts.filter((item) => !hiddenSet.has(item.partIndex)),
    [meshParts, hiddenSet]
  );

  const visibleTrianglesCount = useMemo(
    () => visibleMeshParts.reduce((acc, item) => acc + (item.part.triangleCount || 0), 0),
    [visibleMeshParts]
  );

  const visibleDimsMm = useMemo(() => {
    if (!result) return null;
    if (meshParts.length === 0 || hiddenPartIndices.length === 0) {
      return result.diagnostics.normalizedDimensionsMm;
    }
    if (visibleMeshParts.length === 0) {
      return { width: 0, height: 0, depth: 0 };
    }
    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let maxZ = -Infinity;
    for (const { part } of visibleMeshParts) {
      if (part.boundsMm.min[0] < minX) minX = part.boundsMm.min[0];
      if (part.boundsMm.min[1] < minY) minY = part.boundsMm.min[1];
      if (part.boundsMm.min[2] < minZ) minZ = part.boundsMm.min[2];
      if (part.boundsMm.max[0] > maxX) maxX = part.boundsMm.max[0];
      if (part.boundsMm.max[1] > maxY) maxY = part.boundsMm.max[1];
      if (part.boundsMm.max[2] > maxZ) maxZ = part.boundsMm.max[2];
    }
    return {
      width: +(maxX - minX).toFixed(2),
      height: +(maxZ - minZ).toFixed(2),
      depth: +(maxY - minY).toFixed(2),
    };
  }, [result, meshParts.length, hiddenPartIndices.length, visibleMeshParts]);

  const displayedPartsList = useMemo(() => {
    const q = partSearch.trim().toLowerCase();
    const filtered = q
      ? indexedParts.filter((item) => item.part.name.toLowerCase().includes(q))
      : [...indexedParts];

    if (partSort === 'sizeDesc') {
      filtered.sort((a, b) => b.maxExtentMm - a.maxExtentMm);
    } else if (partSort === 'sizeAsc') {
      filtered.sort((a, b) => a.maxExtentMm - b.maxExtentMm);
    } else if (partSort === 'trisDesc') {
      filtered.sort((a, b) => (b.part.triangleCount || 0) - (a.part.triangleCount || 0));
    }
    return filtered;
  }, [indexedParts, partSearch, partSort]);

  const selectedPartEntry = useMemo(
    () =>
      selectedPartIndex !== null
        ? indexedParts.find((item) => item.partIndex === selectedPartIndex) ?? null
        : null,
    [indexedParts, selectedPartIndex]
  );

  // Прокручиваем список деталей при клике на деталь в 3D
  useEffect(() => {
    if (selectedPartIndex === null) return;
    const el = partRowRefs.current[selectedPartIndex];
    if (el) {
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [selectedPartIndex]);

  // Клавиша Delete / Backspace скрывает выбранную деталь сборки
  useEffect(() => {
    if (!result || meshParts.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        selectedPartIndex !== null &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        setHiddenPartIndices((prev) =>
          prev.includes(selectedPartIndex) ? prev : [...prev, selectedPartIndex]
        );
        setSelectedPartIndex(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [result, meshParts.length, selectedPartIndex]);

  const handleSelectFile = (f: File | null) => {
    activeWorkerRef.current?.terminate();
    activeWorkerRef.current = null;
    rawOcctRef.current = null;
    setClientBundle(null);
    setSelectedFile(f);
    setResult(null);
    setCacheId(null);
    setCachedParseSignature(null);
    setParamsCollapsed(false);
    setHiddenPartIndices([]);
    setSelectedPartIndex(null);
    setPartSearch('');
    setDraftConnectors([]);
    setSelectedConnId(null);
    setPickMode2D(false);
    setPickMode3D(false);
    setError(null);
    if (f) {
      const cleaned = f.name
        .replace(/\.[^.]+$/, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '');
      setCode(cleaned || 'CAD_MODEL');
    }
  };

  const previewComponent: LibraryComponent | null = useMemo(() => {
    if (!result) return null;
    const rc = result.rubimComponent;
    const filteredSvg = filterSvg2dByHiddenParts(rc.svg2d, hiddenPartIndices);
    const catPath = parseCategoryPath(category.trim() || result.category);
    const effectiveConnectors = supportsConnectors ? draftConnectors : [];
    const effectiveUgo = activeProfile.supportsUgo ? rc.svgUgo : null;
    return {
      id: rc.id,
      code: code.trim() || rc.code,
      categoryPath: catPath,
      relativePath: `library/${catPath.join('/')}/${code.trim() || rc.code}`,
      files: [],
      has2d: Boolean(filteredSvg),
      hasUgo: Boolean(effectiveUgo),
      has3d: Boolean(rc.code3dJs || rc.geometry3dJson),
      has3dJson: Boolean(rc.geometry3dJson),
      hasConnectors: effectiveConnectors.length > 0,
      svgContent: filteredSvg,
      ugoSvgContent: effectiveUgo,
      code3dContent: rc.code3dJs,
      geometry3dContent: JSON.stringify(rc.geometry3dJson, null, 2),
      geometry3dJson: rc.geometry3dJson,
      connectors: effectiveConnectors,
      meta: {
        ...rc.meta,
        domain,
        dinRail: supportsDinModules,
      },
    };
  }, [
    result,
    code,
    category,
    domain,
    supportsConnectors,
    supportsDinModules,
    activeProfile.supportsUgo,
    draftConnectors,
    hiddenPartIndices,
  ]);

  const parseOcctInBrowserWorker = async (
    file: File,
    fmt: 'step' | 'iges' | 'brep'
  ): Promise<{
    meshes: RawOcctWorkerMesh[];
    linearDeflection: number;
    angularDeflection: number;
    fileSizeMb: number;
  }> => {
    setProgressText(`Чтение файла в память браузера (${formatFileSize(file.size)})...`);
    const arrayBuffer = await file.arrayBuffer();

    return await new Promise((resolve, reject) => {
      activeWorkerRef.current?.terminate();
      const worker = new Worker('/occt/cad-worker.js');
      activeWorkerRef.current = worker;

      worker.onmessage = (ev: MessageEvent) => {
        const msg = ev.data || {};
        if (msg.type === 'progress') {
          setProgressText(String(msg.text || 'Обработка OpenCASCADE WASM...'));
          return;
        }
        if (msg.type === 'result') {
          worker.terminate();
          if (activeWorkerRef.current === worker) activeWorkerRef.current = null;
          resolve({
            meshes: msg.meshes as RawOcctWorkerMesh[],
            linearDeflection: Number(msg.linearDeflection) || 0.01,
            angularDeflection: Number(msg.angularDeflection) || 0.75,
            fileSizeMb: Number(msg.fileSizeMb) || file.size / (1024 * 1024),
          });
          return;
        }
        if (msg.type === 'error') {
          worker.terminate();
          if (activeWorkerRef.current === worker) activeWorkerRef.current = null;
          reject(new Error(String(msg.error || 'Ошибка OpenCASCADE WebAssembly')));
        }
      };

      worker.onerror = (err) => {
        worker.terminate();
        if (activeWorkerRef.current === worker) activeWorkerRef.current = null;
        reject(new Error(err.message || 'Сбой фонового потока OpenCASCADE WASM'));
      };

      worker.postMessage(
        { format: fmt, buffer: arrayBuffer, filename: file.name },
        [arrayBuffer]
      );
    });
  };

  const saveClientBundleToLibrary = async (
    bundle: ClientAssemblyPreviewBundle,
    excludedIndices: number[],
    connectorsOverride?: ComponentConnector[]
  ) => {
    if (!selectedFile) return;
    const prepared = prepareClientMeshesForSave({
      directMeshes: bundle.directMeshes,
      excludedPartIndices: excludedIndices,
      recenterOnVisible,
    });

    const visibleCount = bundle.directMeshes.length - prepared.excludedCount;
    setProgressText(
      prepared.excludedCount > 0
        ? `Сохранение видимых деталей (${visibleCount}/${bundle.directMeshes.length}) в library.db...`
        : 'Сохранение оптимизированной геометрии в library.db и /library...'
    );

    const parsedInward = parseFloat(defaultInwardOffsetMm.trim());
    const res = await fetch('/api/convert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'save-client-meshes',
        fmt: bundle.fmt,
        filename: selectedFile.name,
        code: code.trim() || undefined,
        title: title.trim() || undefined,
        category: category.trim() || undefined,
        domain,
        preset: bundle.preset,
        unitScale: bundle.unitScale,
        rawBoundsSourceUnits: bundle.rawBoundsSourceUnits,
        sourceUnitNote: bundle.sourceUnitNote,
        baseWarnings: bundle.baseWarnings,
        defaultInwardOffsetMm: Number.isFinite(parsedInward) ? parsedInward : undefined,
        connectors: supportsConnectors ? (connectorsOverride ?? draftConnectors) : [],
        recenterShiftMm: prepared.recenterShiftMm,
        excludedCount: prepared.excludedCount,
        meshes: prepared.meshes,
      }),
    });

    type SaveClientResponse = CadConversionResult & {
      ok?: boolean;
      error?: string;
      savedToLibrary?: boolean;
      library?: LibraryScanResult;
    };
    const data = await parseApiJson<SaveClientResponse>(res);
    if (!res.ok || data.ok === false) {
      throw new Error(data.error || 'Не удалось сохранить модель в библиотеку');
    }
    if (data.savedToLibrary && data.library) {
      onSavedToLibrary(data.rubimComponent.id, data.library);
      onClose();
    }
  };

  const runParse = async (overrideOptions?: {
    axisPreset?: string;
    unitScale?: string;
    saveAfter?: boolean;
    preserveCustomConnectors?: ComponentConnector[];
    excludedPartIndices?: number[];
  }) => {
    if (!selectedFile) {
      setError('Выберите файл (.dxf, .step, .stp, .iges, .obj, .stl, .glb, .gltf или .svg)');
      return;
    }

    const effAxis = overrideOptions?.axisPreset ?? axisPreset;
    const effScale = overrideOptions?.unitScale ?? unitScale;
    const saveAfter = overrideOptions?.saveAfter ?? false;
    const excludedForSave = overrideOptions?.excludedPartIndices ?? [];

    if (saveAfter) setIsSaving(true);
    else setIsConverting(true);
    setError(null);
    setProgressText(null);
    setProgressPct(null);

    try {
      const clientOcctFmt = isClientOcctFormat(selectedFile.name);
      if (clientOcctFmt) {
        const fileKey = `${selectedFile.name}|${selectedFile.size}|${selectedFile.lastModified}`;
        const wasAlreadyCached = rawOcctRef.current?.fileKey === fileKey;
        let rawCache = wasAlreadyCached ? rawOcctRef.current : null;

        if (!rawCache) {
          const parsed = await parseOcctInBrowserWorker(selectedFile, clientOcctFmt);
          rawCache = {
            fileKey,
            fmt: clientOcctFmt,
            ...parsed,
          };
          rawOcctRef.current = rawCache;
        } else {
          setProgressText('Пересчёт ориентации и масштаба из кэша браузера...');
        }

        const parsedScale = parseFloat(effScale.trim());
        const unitScaleOpt =
          Number.isFinite(parsedScale) && parsedScale > 0 ? parsedScale : undefined;
        const parsedInward = parseFloat(defaultInwardOffsetMm.trim());
        const inwardOpt =
          Number.isFinite(parsedInward) && parsedInward >= 0 ? parsedInward : undefined;

        const bundle = buildClientAssemblyPreview({
          rawMeshes: rawCache.meshes,
          fmt: clientOcctFmt,
          filename: selectedFile.name,
          linearDeflection: rawCache.linearDeflection,
          angularDeflection: rawCache.angularDeflection,
          fileSizeMb: rawCache.fileSizeMb,
          code: code.trim() || undefined,
          title: title.trim() || undefined,
          category: category.trim() || undefined,
          domain,
          axisPreset: effAxis as CadAxisPreset,
          unitScale: unitScaleOpt,
          defaultInwardOffsetMm: inwardOpt,
          applyAnchorConnectors: supportsConnectors && applyAnchors,
        });

        setClientBundle(bundle);
        setCacheId(null);
        setResult(bundle.result);

        if (!saveAfter) {
          if (!wasAlreadyCached) {
            setHiddenPartIndices([]);
            setSelectedPartIndex(null);
          }
          setPartInspectMode(true);
          setParamsCollapsed(true);
        }

        const newSig = [
          selectedFile.name,
          selectedFile.size,
          selectedFile.lastModified,
          domain,
          effAxis,
          effScale.trim(),
          defaultDepthMm.trim(),
          defaultInwardOffsetMm.trim(),
          supportsConnectors && applyAnchors ? '1' : '0',
        ].join('|');
        setCachedParseSignature(newSig);

        const nextConns =
          overrideOptions?.preserveCustomConnectors ??
          (wasAlreadyCached && result ? draftConnectors : bundle.result.rubimComponent.connectors) ??
          [];
        setDraftConnectors(nextConns);
        setSelectedConnId(nextConns[0]?.id ?? null);

        if (saveAfter) {
          await saveClientBundleToLibrary(bundle, excludedForSave, nextConns);
        }
        return;
      }

      setClientBundle(null);

      type ConvertApiResponse = CadConversionResult & {
        ok?: boolean;
        error?: string;
        cacheId?: string;
        savedToLibrary?: boolean;
        library?: LibraryScanResult;
      };

      let data: ConvertApiResponse;

      if (selectedFile.size > CHUNK_SIZE_BYTES) {
        const uploadId = `cad_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        const totalChunks = Math.ceil(selectedFile.size / CHUNK_SIZE_BYTES);

        for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
          const pct = Math.round(((chunkIndex + 1) / totalChunks) * 100);
          setProgressPct(pct);
          setProgressText(`Загрузка частей файла: ${chunkIndex + 1}/${totalChunks} (${pct}%)`);
          const start = chunkIndex * CHUNK_SIZE_BYTES;
          const end = Math.min(selectedFile.size, start + CHUNK_SIZE_BYTES);
          const chunkBlob = selectedFile.slice(start, end);

          const chunkFd = new FormData();
          chunkFd.append('action', 'upload-chunk');
          chunkFd.append('uploadId', uploadId);
          chunkFd.append('chunkIndex', String(chunkIndex));
          chunkFd.append('totalChunks', String(totalChunks));
          chunkFd.append('chunk', chunkBlob, `${selectedFile.name}.part${chunkIndex}`);

          const chunkRes = await fetch('/api/convert', { method: 'POST', body: chunkFd });
          const chunkJson = await parseApiJson<{ ok?: boolean; error?: string }>(chunkRes);
          if (!chunkRes.ok || chunkJson.ok === false) {
            throw new Error(
              chunkJson.error || `Ошибка загрузки фрагмента ${chunkIndex + 1}/${totalChunks}`
            );
          }
        }

        setProgressPct(null);
        setProgressText('Разбор CAD-геометрии и извлечение примитивов...');
        const finalizeRes = await fetch('/api/convert', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'finalize-upload',
            uploadId,
            totalChunks,
            filename: selectedFile.name,
            code: code.trim() || undefined,
            title: title.trim() || undefined,
            category: category.trim() || undefined,
            domain,
            axisPreset: effAxis,
            unitScale: effScale.trim() || undefined,
            defaultDepthMm: defaultDepthMm.trim() || undefined,
            defaultInwardOffsetMm: defaultInwardOffsetMm.trim() || undefined,
            applyAnchorConnectors: supportsConnectors && applyAnchors,
            excludedPartIndices: saveAfter ? excludedForSave : undefined,
            recenterOnVisible,
            saveToLibrary: saveAfter && !overrideOptions?.preserveCustomConnectors,
          }),
        });
        data = await parseApiJson<ConvertApiResponse>(finalizeRes);
        if (!finalizeRes.ok || data.ok === false) {
          throw new Error(data.error || 'Ошибка конвертации CAD-файла');
        }
      } else {
        setProgressText('Разбор CAD-геометрии и проекций...');
        const fd = new FormData();
        fd.append('file', selectedFile);
        if (code.trim()) fd.append('code', code.trim());
        if (title.trim()) fd.append('title', title.trim());
        if (category.trim()) fd.append('category', category.trim());
        fd.append('domain', domain);
        fd.append('axisPreset', effAxis);
        if (effScale.trim()) fd.append('unitScale', effScale.trim());
        if (defaultDepthMm.trim()) fd.append('defaultDepthMm', defaultDepthMm.trim());
        if (defaultInwardOffsetMm.trim()) fd.append('defaultInwardOffsetMm', defaultInwardOffsetMm.trim());
        fd.append('applyAnchorConnectors', supportsConnectors && applyAnchors ? 'true' : 'false');
        if (saveAfter && excludedForSave.length > 0) {
          fd.append('excludedPartIndices', JSON.stringify(excludedForSave));
          fd.append('recenterOnVisible', recenterOnVisible ? 'true' : 'false');
        }
        fd.append(
          'saveToLibrary',
          saveAfter && !overrideOptions?.preserveCustomConnectors ? 'true' : 'false'
        );

        const res = await fetch('/api/convert', { method: 'POST', body: fd });
        data = await parseApiJson<ConvertApiResponse>(res);
        if (!res.ok || data.ok === false) {
          throw new Error(data.error || 'Ошибка конвертации CAD-файла');
        }
      }

      if (saveAfter && overrideOptions?.preserveCustomConnectors && data.cacheId) {
        const saveRes = await fetch('/api/convert', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'save-cached',
            cacheId: data.cacheId,
            code: code.trim() || undefined,
            title: title.trim() || undefined,
            category: category.trim() || undefined,
            domain,
            connectors: supportsConnectors ? overrideOptions.preserveCustomConnectors : [],
            excludedPartIndices: excludedForSave,
            recenterOnVisible,
          }),
        });
        const savedData = await parseApiJson<ConvertApiResponse>(saveRes);
        if (!saveRes.ok || savedData.ok === false) {
          throw new Error(savedData.error || 'Не удалось сохранить модель в библиотеку');
        }
        data = savedData;
      }

      setResult(data as CadConversionResult);
      setCacheId(data.cacheId ?? null);
      if (!saveAfter) {
        setHiddenPartIndices([]);
        setSelectedPartIndex(null);
        setPartInspectMode(data.diagnostics.parts.some((p) => p.kind === 'mesh'));
        setParamsCollapsed(true);
      }

      const newSig = [
        selectedFile.name,
        selectedFile.size,
        selectedFile.lastModified,
        domain,
        effAxis,
        effScale.trim(),
        defaultDepthMm.trim(),
        defaultInwardOffsetMm.trim(),
        supportsConnectors && applyAnchors ? '1' : '0',
      ].join('|');
      setCachedParseSignature(newSig);

      const nextConns = supportsConnectors
        ? overrideOptions?.preserveCustomConnectors ?? data.rubimComponent.connectors ?? []
        : [];
      setDraftConnectors(nextConns);
      setSelectedConnId(nextConns[0]?.id ?? null);

      if (saveAfter && data.savedToLibrary && data.library) {
        onSavedToLibrary(data.rubimComponent.id, data.library);
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка конвертации');
    } finally {
      setIsConverting(false);
      setIsSaving(false);
      setProgressText(null);
      setProgressPct(null);
    }
  };

  const handleSaveToLibrary = async () => {
    if (!selectedFile) {
      setError('Выберите файл для сохранения в библиотеку.');
      return;
    }
    if (meshParts.length > 0 && visibleMeshParts.length === 0) {
      setError('Все детали сборки скрыты. Включите видимость хотя бы одной детали перед сохранением.');
      return;
    }

    if (canSaveFromCache && clientBundle) {
      setIsSaving(true);
      setError(null);
      try {
        await saveClientBundleToLibrary(clientBundle, hiddenPartIndices, draftConnectors);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Ошибка сохранения');
      } finally {
        setIsSaving(false);
        setProgressText(null);
      }
      return;
    }

    if (canSaveFromCache && cacheId) {
      setIsSaving(true);
      setError(null);
      setProgressText(
        hiddenPartIndices.length > 0
          ? `Пересборка видимых деталей (${visibleMeshParts.length}/${meshParts.length}) и сохранение в library.db...`
          : 'Сохранение в library.db и /library (из кэша)...'
      );
      try {
        const res = await fetch('/api/convert', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'save-cached',
            cacheId,
            code: code.trim() || undefined,
            title: title.trim() || undefined,
            category: category.trim() || undefined,
            domain,
            connectors: supportsConnectors ? draftConnectors : [],
            excludedPartIndices: hiddenPartIndices,
            recenterOnVisible,
          }),
        });
        const data = await parseApiJson<
          CadConversionResult & {
            ok?: boolean;
            cacheExpired?: boolean;
            error?: string;
            savedToLibrary?: boolean;
            library?: LibraryScanResult;
          }
        >(res);

        if (res.status === 410 || data.cacheExpired) {
          setCacheId(null);
          await runParse({
            saveAfter: true,
            preserveCustomConnectors: draftConnectors,
            excludedPartIndices: hiddenPartIndices,
          });
          return;
        }

        if (!res.ok || data.ok === false) {
          throw new Error(data.error || 'Не удалось сохранить модель в библиотеку');
        }

        if (data.savedToLibrary && data.library) {
          onSavedToLibrary(data.rubimComponent.id, data.library);
          onClose();
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Ошибка сохранения');
      } finally {
        setIsSaving(false);
        setProgressText(null);
      }
      return;
    }

    await runParse({
      saveAfter: true,
      preserveCustomConnectors: result ? draftConnectors : undefined,
      excludedPartIndices: hiddenPartIndices,
    });
  };

  // Операции видимости деталей сборки
  const togglePartVisibility = (partIndex: number) => {
    setHiddenPartIndices((prev) =>
      prev.includes(partIndex) ? prev.filter((i) => i !== partIndex) : [...prev, partIndex]
    );
  };

  const hideSmallParts = (thresholdMm: number) => {
    if (!Number.isFinite(thresholdMm) || thresholdMm <= 0) return;
    const toHide = meshParts
      .filter((item) => item.maxExtentMm < thresholdMm)
      .map((item) => item.partIndex);
    if (toHide.length === 0) return;
    setHiddenPartIndices((prev) => Array.from(new Set([...prev, ...toHide])));
  };

  const isolatePart = (partIndex: number) => {
    const others = meshParts
      .map((item) => item.partIndex)
      .filter((idx) => idx !== partIndex);
    setHiddenPartIndices(others);
    setSelectedPartIndex(partIndex);
  };

  const invertPartsVisibility = () => {
    const nextHidden = meshParts
      .map((item) => item.partIndex)
      .filter((idx) => !hiddenSet.has(idx));
    setHiddenPartIndices(nextHidden);
  };

  const showAllParts = () => {
    setHiddenPartIndices([]);
  };

  const handleUpdateConnector2D = (
    id: string,
    next2d: { x: number; y: number; side?: ConnectorSide2D }
  ) => {
    const w = visibleDimsMm?.width || result?.diagnostics.normalizedDimensionsMm.width || 36;
    const h = visibleDimsMm?.height || result?.diagnostics.normalizedDimensionsMm.height || 85;
    setDraftConnectors((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const side = next2d.side ?? c.pos2d.side;
        return {
          ...c,
          pos2d: {
            ...c.pos2d,
            x: next2d.x,
            y: next2d.y,
            side,
            direction: next2d.side ? directionFor2DSide(next2d.side) : c.pos2d.direction,
          },
          pos3d: {
            ...c.pos3d,
            x: +((next2d.x - w / 2).toFixed(2)),
            z: +((next2d.y - h / 2).toFixed(2)),
            side,
            direction: directionFor3DSide(side),
          },
        };
      })
    );
  };

  const handlePickPlace2D = (coords: { x: number; y: number; side: ConnectorSide2D }) => {
    if (!selectedConnId) return;
    handleUpdateConnector2D(selectedConnId, coords);
    setPickMode2D(false);
  };

  const handlePickPlace3D = (hit: PickPlace3DHit) => {
    if (!selectedConnId) return;
    const w = visibleDimsMm?.width || result?.diagnostics.normalizedDimensionsMm.width || 36;
    const h = visibleDimsMm?.height || result?.diagnostics.normalizedDimensionsMm.height || 85;
    setDraftConnectors((prev) =>
      prev.map((c) => {
        if (c.id !== selectedConnId) return c;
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
            x: +((hit.x + w / 2).toFixed(2)),
            y: +((hit.z + h / 2).toFixed(2)),
            side: side2d,
            direction: directionFor2DSide(side2d),
          },
        };
      })
    );
    setPickMode3D(false);
  };

  const handleAddDraftConnector = () => {
    const dims = visibleDimsMm ??
      result?.diagnostics.normalizedDimensionsMm ?? {
        width: 36,
        height: 85,
        depth: 67.5,
      };
    const isHyd = domain === 'hydraulic';
    const idx = draftConnectors.length + 1;
    const id = isHyd ? `PIPE_${idx}` : `T${idx}`;
    const inward = parseFloat(defaultInwardOffsetMm) || (isHyd ? 13.5 : 10);
    const next: ComponentConnector = {
      id,
      connectorKind: isHyd ? 'pipe' : 'electrical',
      label: isHyd ? `G3/4" (${idx})` : id,
      role: isHyd ? 'pipe_supply' : 'universal',
      clampType: isHyd ? 'thread_female' : 'screw',
      pipeDiameterDn: isHyd ? 20 : undefined,
      pipeThread: isHyd ? 'G 3/4"' : undefined,
      flowDirection: isHyd ? 'inlet' : undefined,
      medium: isHyd ? 'hot_water' : undefined,
      inwardOffsetMm: inward,
      defaultWireColor: isHyd ? '#ef4444' : '#2563eb',
      pos2d: {
        x: +(dims.width / 2).toFixed(1),
        y: 0,
        side: 'top',
        direction: { dx: 0, dy: -1 },
      },
      pos3d: {
        x: 0,
        y: +(dims.depth * 0.4).toFixed(1),
        z: +(-dims.height / 2).toFixed(2),
        side: 'top',
        direction: { dx: 0, dy: 0, dz: -1 },
      },
    };
    setDraftConnectors((prev) => [...prev, next]);
    setSelectedConnId(next.id);
  };

  const handleCopyJson = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(
        JSON.stringify(
          {
            componentCode: code.trim() || result.componentCode,
            domain,
            excludedPartIndices: hiddenPartIndices,
            diagnostics: result.diagnostics,
            meta: result.rubimComponent.meta,
            connectors: draftConnectors,
            geometry3dJson: result.rubimComponent.geometry3dJson,
          },
          null,
          2
        )
      );
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const suggestedScaleFix = useMemo(() => {
    if (!result || result.diagnostics.checks.scaleLooksReasonableMm) return null;
    const d = result.diagnostics.normalizedDimensionsMm;
    const maxDim = Math.max(d.width, d.height, d.depth);
    const currentScale = result.diagnostics.appliedUnitScaleToMm || 1;
    if (maxDim < 3) {
      const next = +(currentScale * 1000).toFixed(3);
      return {
        label: `Увеличить ×1000 (исходник в метрах → масштаб ${next})`,
        value: String(next),
      };
    }
    if (maxDim > 2500) {
      const next = +(currentScale * 0.001).toFixed(6);
      return {
        label: `Уменьшить ×0.001 (масштаб ${next})`,
        value: String(next),
      };
    }
    return null;
  }, [result]);

  const noVisiblePartsLeft = meshParts.length > 0 && visibleMeshParts.length === 0;

  return (
    <div className="flex-1 min-h-0 w-full flex flex-col bg-white overflow-hidden">
      {/* Компактная верхняя панель вьювера CAD / STEP */}
      {result && previewComponent && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-1.5 border-b border-slate-200 bg-slate-50 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {indexedParts.length > 0 && (
              <button
                type="button"
                onClick={() => setShowPartsSidebar((v) => !v)}
                title={showPartsSidebar ? 'Скрыть панель деталей' : 'Показать панель деталей'}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer whitespace-nowrap ${
                  showPartsSidebar
                    ? 'bg-white border-slate-200 text-slate-800 hover:bg-slate-100'
                    : 'bg-blue-50 border-blue-200 text-blue-800 hover:bg-blue-100'
                }`}
              >
                {showPartsSidebar ? (
                  <PanelLeftClose className="w-3.5 h-3.5 text-slate-500" />
                ) : (
                  <PanelLeftOpen className="w-3.5 h-3.5 text-blue-600" />
                )}
                <span className="hidden sm:inline">Детали</span>
                <span className="font-mono text-[11px] tabular-nums text-slate-500">
                  {meshParts.length > 0
                    ? `${visibleMeshParts.length}/${meshParts.length}`
                    : indexedParts.length}
                </span>
              </button>
            )}

            <div className="flex items-center p-0.5 bg-slate-200/70 rounded-lg border border-slate-200/80">
              <button
                type="button"
                onClick={() => setActiveTab('preview3d')}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                  activeTab === 'preview3d'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                <span>3D Сборка</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('preview2d')}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                  activeTab === 'preview2d'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>2D Чертёж</span>
              </button>
              {supportsConnectors && (
                <button
                  type="button"
                  onClick={() => setActiveTab('connectors')}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer tabular-nums whitespace-nowrap transition-colors ${
                    activeTab === 'connectors'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Cable className="w-3.5 h-3.5" />
                  <span>Коннекторы ({draftConnectors.length})</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab('diagnostics')}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer tabular-nums whitespace-nowrap transition-colors ${
                  activeTab === 'diagnostics'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                <span>Диагностика ({result.diagnostics.partsCount})</span>
              </button>
            </div>

            {visibleDimsMm && (
              <div className="hidden xl:flex items-center gap-2 pl-2 text-[11px] font-mono text-slate-600 tabular-nums whitespace-nowrap">
                <span className="truncate max-w-[180px] text-slate-800 font-semibold">
                  {code || result.componentCode}
                </span>
                <span className="text-slate-300">·</span>
                <span>
                  {visibleDimsMm.width}×{visibleDimsMm.height}×{visibleDimsMm.depth} мм
                </span>
                <span className="text-slate-300">·</span>
                <span>{result.diagnostics.detectedFormat.toUpperCase()}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setParamsCollapsed((v) => !v)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border rounded-lg cursor-pointer whitespace-nowrap ${
                !paramsCollapsed
                  ? 'bg-blue-50 border-blue-200 text-blue-800'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{paramsCollapsed ? 'Файл и параметры' : 'Скрыть параметры'}</span>
              {paramsCollapsed ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => runParse()}
              disabled={!selectedFile || isConverting || isSaving}
              title="Переразобрать текущий файл с актуальными параметрами"
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isConverting ? 'animate-spin' : ''}`} />
              <span className="hidden md:inline">Переразобрать</span>
            </button>

            <button
              type="button"
              onClick={handleSaveToLibrary}
              disabled={!selectedFile || isSaving || isConverting || noVisiblePartsLeft}
              className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-lg cursor-pointer transition-colors whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              <span>
                {isSaving
                  ? 'Сохранение...'
                  : canSaveFromCache
                  ? meshParts.length > 0 && hiddenPartIndices.length > 0
                    ? `Сохранить (${visibleMeshParts.length}/${meshParts.length}) в library.db`
                    : 'Сохранить в library.db'
                  : 'Разобрать и сохранить'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Раскрытая панель выбора файла и параметров импорта */}
      {(!result || !paramsCollapsed) && (
        <div
          className={
            result
              ? 'px-4 sm:px-6 py-3.5 border-b border-slate-200 bg-slate-50 shrink-0 overflow-y-auto max-h-[42vh]'
              : 'flex-1 overflow-y-auto bg-slate-50/60 p-4 sm:p-8'
          }
        >
          <div className={result ? 'grid grid-cols-1 md:grid-cols-4 gap-3' : 'max-w-5xl mx-auto space-y-5'}>
            {!result && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
                    <FileCode2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-slate-900">
                      Полноэкранный вьювер сборок STEP / CAD
                    </h2>
                    <p className="text-xs text-slate-500">
                      STEP (.stp) · IGES · DXF · OBJ · STL · GLB/glTF · SVG — инспекция сборки и отключение лишних деталей до сохранения в базу
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  Вернуться в каталог
                </button>
              </div>
            )}

            <div className={result ? 'contents' : 'bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-4 gap-3.5'}>
              {/* Drag & Drop зона */}
              <div className="md:col-span-4">
                <label
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragOver(true);
                  }}
                  onDragLeave={() => setIsDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragOver(false);
                    const dropped = e.dataTransfer.files?.[0] || null;
                    if (dropped) handleSelectFile(dropped);
                  }}
                  className={`flex items-center justify-between gap-3 px-4 py-3 border-2 border-dashed rounded-xl cursor-pointer transition-colors ${
                    isDragOver
                      ? 'border-blue-600 bg-blue-50/70'
                      : 'border-slate-300 bg-white hover:border-blue-500'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200/70 flex items-center justify-center shrink-0">
                      <Upload className="w-4 h-4 text-blue-600" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold text-slate-800 truncate">
                        {selectedFile
                          ? selectedFile.name
                          : 'Перетащите STEP / CAD-файл сюда или нажмите для выбора'}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                        {selectedFile
                          ? `${formatFileSize(selectedFile.size)} · готов к разбору`
                          : '.step, .stp, .iges, .dxf, .obj, .stl, .glb, .gltf, .svg'}
                      </div>
                    </div>
                  </div>
                  <input
                    type="file"
                    accept=".dxf,.step,.stp,.iges,.igs,.brep,.obj,.stl,.glb,.gltf,.svg"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      if (f) handleSelectFile(f);
                    }}
                  />
                  <span className="px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg shrink-0 whitespace-nowrap">
                    {selectedFile ? 'Заменить файл' : 'Выбрать файл'}
                  </span>
                </label>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Код компонента (CODE)
                </label>
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Авто из имени файла"
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Наименование (Title)
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="По умолчанию = CODE"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Профиль категории
                </label>
                <select
                  value={domain}
                  onChange={(e) => {
                    const d = normalizeComponentDomain(e.target.value) ?? 'generic';
                    setDomain(d);
                    setDefaultInwardOffsetMm(d === 'hydraulic' ? '13.5' : '12');
                    if (!CATEGORY_PROFILES[d].supportsConnectors) {
                      setApplyAnchors(false);
                      setPickMode2D(false);
                      setPickMode3D(false);
                      if (activeTab === 'connectors') {
                        setActiveTab('preview3d');
                      }
                    } else {
                      setApplyAnchors(true);
                    }
                  }}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                >
                  {DOMAIN_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Категория / подкатегория (через «/»)
                </label>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setCategory(nextVal);
                    const inferred = inferDomainFromCategoryPath(parseCategoryPath(nextVal, ''));
                    if (inferred) {
                      setDomain(inferred);
                      if (!CATEGORY_PROFILES[inferred].supportsConnectors) {
                        setApplyAnchors(false);
                        setPickMode2D(false);
                        setPickMode3D(false);
                        if (activeTab === 'connectors') {
                          setActiveTab('preview3d');
                        }
                      }
                    }
                  }}
                  list="rubim-convert-categories"
                  placeholder="Электрика / Освещение или Мебель"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
                <datalist id="rubim-convert-categories">
                  {categorySuggestions.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>

              <div className="md:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Ориентация осей 3D
                </label>
                <select
                  value={axisPreset}
                  onChange={(e) => setAxisPreset(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                >
                  <option value="auto">Авто (по домену и формату)</option>
                  <option value="cad_z_up_to_rubim_vertical">Z-up CAD → DIN щит (X, -Y, -Z)</option>
                  <option value="cad_z_up_front_plus_y">Z-up CAD фасад +Y → DIN (X, Y, -Z)</option>
                  <option value="cad_y_up_to_rubim_vertical">Y-up GLB → DIN щит (X, Z, -Y)</option>
                  <option value="cad_z_up_to_rubim_pipe_plan">Трубы в плане XY, шток +Z (X, Z, -Y)</option>
                  <option value="identity">Без поворота (уже RuBIM)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Масштаб в мм
                </label>
                <div className="space-y-1">
                  <input
                    type="text"
                    value={unitScale}
                    onChange={(e) => setUnitScale(e.target.value)}
                    placeholder="Авто (1 / 10 / 1000)"
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                  <div className="flex flex-wrap gap-1">
                    {SCALE_QUICK_OPTIONS.map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setUnitScale(opt.value)}
                        className={`px-1.5 py-0.5 text-[10px] font-mono rounded border cursor-pointer ${
                          unitScale === opt.value
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Глубина 2D
                  </label>
                  <input
                    type="text"
                    value={defaultDepthMm}
                    onChange={(e) => setDefaultDepthMm(e.target.value)}
                    className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Заход (мм)
                  </label>
                  <input
                    type="text"
                    value={defaultInwardOffsetMm}
                    onChange={(e) => setDefaultInwardOffsetMm(e.target.value)}
                    className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="md:col-span-4 flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/70">
                {supportsConnectors ? (
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={applyAnchors}
                      onChange={(e) => setApplyAnchors(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>Автоматически предложить коннекторы из найденных отверстий и граней</span>
                  </label>
                ) : (
                  <span className="text-xs text-slate-500">
                    Для профиля «{activeProfile.shortLabel}» УГО и коннекторы отключены — импортируются только 2D и 3D геометрии.
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => runParse()}
                  disabled={!selectedFile || isConverting || isSaving}
                  className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg cursor-pointer transition-colors whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isConverting ? 'animate-spin' : ''}`} />
                  <span>
                    {isConverting
                      ? 'Разбор геометрии...'
                      : result
                      ? 'Переразобрать'
                      : 'Открыть во вьювере'}
                  </span>
                </button>
              </div>
            </div>

            {!result && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-slate-600">
                <div className="p-3.5 bg-white border border-slate-200 rounded-xl">
                  <div className="font-semibold text-slate-900 mb-1">1. Просмотр всей сборки</div>
                  Крупные производственные STEP-сборки загружаются сразу на весь экран с деревом деталей, поиском и фильтрацией по размеру.
                </div>
                <div className="p-3.5 bg-white border border-slate-200 rounded-xl">
                  <div className="font-semibold text-slate-900 mb-1">2. Исключение лишних узлов</div>
                  Скрывайте мелкие винты, шайбы, платы или вспомогательные кожухи по клику в 3D, клавишей Delete или по порогу &lt; N мм.
                </div>
                <div className="p-3.5 bg-white border border-slate-200 rounded-xl">
                  <div className="font-semibold text-slate-900 mb-1">3. Чистый импорт в базу</div>
                  Скрытые детали не попадают в итоговые 3D/2D файлы и library.db, а габарит и центр могут автоматически пересчитаться по видимым.
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Прогресс разбора или сохранения */}
      {progressText && (isConverting || isSaving) && (
        <div className="px-5 py-2 bg-blue-50 border-b border-blue-200 shrink-0 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-mono text-blue-800">
            <span>{progressText}</span>
            {progressPct !== null && <span className="tabular-nums font-bold">{progressPct}%</span>}
          </div>
          {progressPct !== null && (
            <div className="w-full h-1.5 bg-blue-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-600 transition-all duration-150"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          )}
        </div>
      )}

      {/* Ошибки */}
      {error && (
        <div className="mx-4 mt-2 flex items-start gap-2 p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 shrink-0">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Полноэкранное рабочее пространство вьювера сборки (Дерево деталей | 3D/2D/Коннекторы/Диагностика) */}
      {result && previewComponent && (
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* Левая колонка: Инспектор деталей сборки (полная высота экрана, сворачивается) */}
          {indexedParts.length > 0 && showPartsSidebar && (
            <aside className="w-full lg:w-[330px] xl:w-[360px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 bg-white flex flex-col max-h-[34vh] lg:max-h-none overflow-hidden">
              <div className="px-3.5 py-2 border-b border-slate-200 bg-slate-50/70 space-y-2 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">
                    Детали сборки
                  </span>
                  <span className="text-[11px] font-mono text-slate-600 tabular-nums">
                    {meshParts.length > 0
                      ? `${visibleMeshParts.length} / ${meshParts.length} · ${visibleTrianglesCount.toLocaleString('ru-RU')} треуг.`
                      : `${indexedParts.length} слоёв`}
                  </span>
                </div>

                {/* Поиск + сортировка */}
                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={partSearch}
                      onChange={(e) => setPartSearch(e.target.value)}
                      placeholder="Поиск детали..."
                      className="w-full pl-8 pr-2 py-1 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setPartSort((s) =>
                        s === 'order'
                          ? 'sizeDesc'
                          : s === 'sizeDesc'
                          ? 'sizeAsc'
                          : s === 'sizeAsc'
                          ? 'trisDesc'
                          : 'order'
                      )
                    }
                    title="Сортировка списка деталей"
                    className="flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-white border border-slate-200 rounded-lg hover:bg-slate-100 text-slate-700 cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <ArrowUpDown className="w-3 h-3 text-slate-500" />
                    <span>
                      {partSort === 'order'
                        ? 'Порядок'
                        : partSort === 'sizeDesc'
                        ? 'Крупные'
                        : partSort === 'sizeAsc'
                        ? 'Мелкие'
                        : 'Треуг.'}
                    </span>
                  </button>
                </div>

                {/* Массовые инструменты фильтрации мелких / ненужных деталей */}
                {meshParts.length > 0 && (
                  <div className="space-y-1.5 pt-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-slate-500 whitespace-nowrap">
                        Скрыть &lt;
                      </span>
                      <select
                        value={smallThresholdMm}
                        onChange={(e) => setSmallThresholdMm(e.target.value)}
                        className="px-1.5 py-0.5 text-[11px] font-mono bg-white border border-slate-200 rounded-md"
                      >
                        <option value="2">2 мм</option>
                        <option value="5">5 мм</option>
                        <option value="10">10 мм</option>
                        <option value="15">15 мм</option>
                        <option value="25">25 мм</option>
                        <option value="50">50 мм</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => hideSmallParts(parseFloat(smallThresholdMm))}
                        className="px-2 py-0.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md cursor-pointer whitespace-nowrap"
                      >
                        Скрыть мелкие
                      </button>
                      <button
                        type="button"
                        onClick={invertPartsVisibility}
                        className="px-2 py-0.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md cursor-pointer whitespace-nowrap"
                      >
                        Инверсия
                      </button>
                    </div>

                    {hiddenPartIndices.length > 0 && (
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-amber-700 font-medium tabular-nums">
                          Скрыто (не попадёт в базу): {hiddenPartIndices.length}
                        </span>
                        <button
                          type="button"
                          onClick={showAllParts}
                          className="flex items-center gap-1 text-blue-600 hover:text-blue-700 font-semibold cursor-pointer whitespace-nowrap"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Показать все</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Прокручиваемый список деталей */}
              <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
                {displayedPartsList.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    Детали по запросу не найдены
                  </div>
                ) : (
                  displayedPartsList.map(({ partIndex, part }) => {
                    const isHidden = hiddenSet.has(partIndex);
                    const isSelected = selectedPartIndex === partIndex;
                    return (
                      <div
                        key={partIndex}
                        ref={(el) => {
                          partRowRefs.current[partIndex] = el;
                        }}
                        className={`flex items-center justify-between gap-2 px-3 py-1.5 transition-colors ${
                          isSelected
                            ? 'bg-blue-50'
                            : isHidden
                            ? 'bg-slate-50/70 opacity-60'
                            : 'hover:bg-slate-50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPartIndex(partIndex);
                            if (activeTab !== 'preview3d') setActiveTab('preview3d');
                          }}
                          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-xs border border-slate-300 shrink-0"
                            style={{ backgroundColor: part.colorHex }}
                          />
                          <div className="min-w-0 flex-1">
                            <div
                              className={`text-[11px] font-mono truncate ${
                                isHidden
                                  ? 'line-through text-slate-400'
                                  : isSelected
                                  ? 'font-bold text-blue-900'
                                  : 'text-slate-800'
                              }`}
                            >
                              {part.name}
                            </div>
                            <div className="text-[10px] font-mono text-slate-400 tabular-nums truncate">
                              {part.boundsMm.size.join('×')} мм
                              {part.triangleCount ? ` · ${part.triangleCount} треуг.` : ''}
                            </div>
                          </div>
                        </button>

                        {part.kind === 'mesh' && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              title="Изолировать только эту деталь"
                              onClick={() => isolatePart(partIndex)}
                              className="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                            >
                              <Focus className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title={isHidden ? 'Показать деталь' : 'Скрыть деталь (исключить из базы)'}
                              onClick={() => togglePartVisibility(partIndex)}
                              className={`p-1 rounded cursor-pointer ${
                                isHidden
                                  ? 'text-slate-400 hover:text-slate-700 hover:bg-slate-200/70'
                                  : 'text-slate-700 hover:text-red-600 hover:bg-red-50'
                              }`}
                            >
                              {isHidden ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Нижняя опция пересчёта габарита */}
              {meshParts.length > 0 && (
                <div className="px-3.5 py-2 border-t border-slate-200 bg-slate-50 shrink-0">
                  <label className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={recenterOnVisible}
                      onChange={(e) => setRecenterOnVisible(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>Пересчитать габарит и центр по видимым деталям</span>
                  </label>
                </div>
              )}
            </aside>
          )}

          {/* Правая колонка: Полноэкранный вьювер 3D / 2D / Коннекторы / Диагностика */}
          <div className="flex-1 min-w-0 flex flex-col overflow-hidden bg-white">
            {/* Предупреждения масштаба или пустой сборки */}
            {noVisiblePartsLeft && (
              <div className="px-4 py-2 border-b border-red-200 flex items-center justify-between gap-2 bg-red-50 text-xs text-red-800 shrink-0">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>Все детали скрыты. Оставьте видимой хотя бы одну деталь для сохранения в базу.</span>
                </div>
                <button
                  type="button"
                  onClick={showAllParts}
                  className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                >
                  Показать все
                </button>
              </div>
            )}

            {suggestedScaleFix && !noVisiblePartsLeft && (
              <div className="px-4 py-2 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 bg-amber-50 text-xs text-amber-900 shrink-0">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Подозрительный габарит модели в мм. Возможно, исходник в других единицах.</span>
                </div>
                <button
                  type="button"
                  disabled={isConverting || isSaving}
                  onClick={() => {
                    setUnitScale(suggestedScaleFix.value);
                    runParse({ unitScale: suggestedScaleFix.value });
                  }}
                  className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                >
                  {suggestedScaleFix.label}
                </button>
              </div>
            )}

            {/* Вкладка 1: Полноценный 3D-вьювер сборки на всю область */}
            {activeTab === 'preview3d' && (
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-1.5 border-b border-slate-200 bg-white shrink-0">
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-[11px] font-semibold text-slate-500 mr-1">Оси:</span>
                    {AXIS_QUICK_OPTIONS.map((ax) => (
                      <button
                        key={ax.id}
                        type="button"
                        disabled={isConverting}
                        onClick={() => {
                          setAxisPreset(ax.id);
                          runParse({ axisPreset: ax.id });
                        }}
                        className={`px-2 py-1 text-[11px] font-medium rounded-md border cursor-pointer whitespace-nowrap ${
                          axisPreset === ax.id
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {ax.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {meshParts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setPickMode3D(false);
                          setPartInspectMode((v) => !v);
                        }}
                        className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md border cursor-pointer whitespace-nowrap ${
                          partInspectMode && !pickMode3D
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <Crosshair className="w-3.5 h-3.5" />
                        <span>Выбор детали в 3D</span>
                      </button>
                    )}

                    {supportsConnectors && draftConnectors.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!selectedConnId && draftConnectors[0]) {
                            setSelectedConnId(draftConnectors[0].id);
                          }
                          setPickMode3D((v) => !v);
                        }}
                        className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md border cursor-pointer whitespace-nowrap ${
                          pickMode3D
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <Cable className="w-3.5 h-3.5" />
                        <span>
                          {pickMode3D
                            ? 'Отмена 3D-клика'
                            : `Точка ${selectedConnId || draftConnectors[0]?.label} по 3D`}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Панель действий над выбранной в 3D деталью */}
                {selectedPartEntry && selectedPartEntry.part.kind === 'mesh' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-1.5 border-b border-blue-200 bg-blue-50 text-xs shrink-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-xs border border-slate-300 shrink-0"
                        style={{ backgroundColor: selectedPartEntry.part.colorHex }}
                      />
                      <span className="font-mono font-semibold text-blue-950 truncate max-w-[320px]">
                        {selectedPartEntry.part.name}
                      </span>
                      <span className="text-[11px] font-mono text-blue-700 tabular-nums whitespace-nowrap">
                        {selectedPartEntry.part.boundsMm.size.join('×')} мм
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          togglePartVisibility(selectedPartEntry.partIndex);
                          if (!hiddenSet.has(selectedPartEntry.partIndex)) {
                            setSelectedPartIndex(null);
                          }
                        }}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-blue-200 text-red-700 hover:bg-red-50 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                      >
                        {hiddenSet.has(selectedPartEntry.partIndex) ? (
                          <>
                            <Eye className="w-3 h-3" />
                            <span>Показать</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3 h-3" />
                            <span>Скрыть деталь (Del)</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => isolatePart(selectedPartEntry.partIndex)}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-blue-200 text-blue-800 hover:bg-blue-100 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                      >
                        <Focus className="w-3 h-3" />
                        <span>Изолировать</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedPartIndex(null)}
                        className="px-2 py-1 rounded-md text-slate-500 hover:text-slate-900 text-[11px] cursor-pointer"
                      >
                        Снять
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex-1 min-h-0 overflow-hidden bg-slate-100">
                  <Component3DViewer
                    component={previewComponent}
                    directMeshes={clientBundle?.directMeshes}
                    showConnectors={supportsConnectors && draftConnectors.length > 0}
                    connectors={supportsConnectors ? draftConnectors : []}
                    selectedConnectorId={selectedConnId}
                    onSelectConnector={setSelectedConnId}
                    pickMode3D={supportsConnectors && pickMode3D}
                    onPickPlace3D={handlePickPlace3D}
                    onCancelPickMode3D={() => setPickMode3D(false)}
                    hiddenPartIndices={hiddenPartIndices}
                    selectedPartIndex={selectedPartIndex}
                    partInspectMode={partInspectMode && !pickMode3D}
                    onSelectPart={(idx) => setSelectedPartIndex(idx)}
                    onCancelPartInspectMode={() => setPartInspectMode(false)}
                  />
                </div>
              </div>
            )}

            {/* Вкладка 2: Интерактивный 2D SVG предпросмотр на всю область */}
            {activeTab === 'preview2d' && (
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-1.5 border-b border-slate-200 bg-white text-xs shrink-0">
                  <span className="text-[11px] text-slate-500">
                    {supportsConnectors
                      ? 'Скрытые в дереве детали исключаются из проекции. Перетаскивайте точки коннекторов для привязки 2D ↔ 3D.'
                      : 'Скрытые в дереве детали исключаются из 2D-проекции.'}
                  </span>
                  {supportsConnectors && draftConnectors.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!selectedConnId && draftConnectors[0]) {
                          setSelectedConnId(draftConnectors[0].id);
                        }
                        setPickMode2D((v) => !v);
                      }}
                      className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md border cursor-pointer ${
                        pickMode2D
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Crosshair className="w-3.5 h-3.5" />
                      <span>{pickMode2D ? 'Отмена 2D-клика' : 'Клик 2D'}</span>
                    </button>
                  )}
                </div>

                <div className="flex-1 min-h-0 overflow-hidden bg-white">
                  <Component2DViewer
                    component={previewComponent}
                    showConnectors={supportsConnectors}
                    connectors={supportsConnectors ? draftConnectors : []}
                    selectedConnectorId={selectedConnId}
                    onSelectConnector={setSelectedConnId}
                    onUpdateConnector2D={handleUpdateConnector2D}
                    pickMode2D={supportsConnectors && pickMode2D}
                    onPickPlace2D={handlePickPlace2D}
                    onCancelPickMode2D={() => setPickMode2D(false)}
                  />
                </div>
              </div>
            )}

                {/* Вкладка 3: Редактор коннекторов до сохранения */}
                {supportsConnectors && activeTab === 'connectors' && (
                  <div className="flex-1 overflow-y-auto p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleAddDraftConnector}
                          className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Добавить точку</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const inward = parseFloat(defaultInwardOffsetMm) || 10;
                            const preset =
                              domain === 'hydraulic' ? 'pipe_3_mixing' : 'elec_4_2p';
                            const next = generatePresetConnectors(
                              preset,
                              visibleDimsMm ?? result.diagnostics.normalizedDimensionsMm,
                              inward
                            );
                            setDraftConnectors(next);
                            setSelectedConnId(next[0]?.id ?? null);
                          }}
                          className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer"
                        >
                          <Wand2 className="w-3.5 h-3.5 text-violet-600" />
                          <span>
                            {domain === 'hydraulic' ? 'Шаблон: 3 патрубка' : 'Шаблон: 4 клеммы'}
                          </span>
                        </button>
                        {draftConnectors.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const val = parseFloat(defaultInwardOffsetMm);
                              if (Number.isNaN(val)) return;
                              setDraftConnectors((prev) =>
                                prev.map((c) => ({ ...c, inwardOffsetMm: Math.max(0, val) }))
                              );
                            }}
                            className="px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg cursor-pointer"
                          >
                            Заход {defaultInwardOffsetMm} мм ко всем
                          </button>
                        )}
                      </div>

                      {draftConnectors.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setDraftConnectors([]);
                            setSelectedConnId(null);
                          }}
                          className="text-xs font-medium text-red-600 hover:text-red-700 cursor-pointer"
                        >
                          Очистить список
                        </button>
                      )}
                    </div>

                    {draftConnectors.length === 0 ? (
                      <div className="p-8 text-center bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-500">
                        Коннекторы не найдены или очищены. Добавьте точки вручную или выберите шаблон, чтобы модель сразу участвовала в трассировке Revit и схем.
                      </div>
                    ) : (
                      <div className="border border-slate-200 rounded-xl overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                            <tr>
                              <th className="px-2.5 py-2 font-semibold">ID</th>
                              <th className="px-2.5 py-2 font-semibold">Метка</th>
                              <th className="px-2.5 py-2 font-semibold">Назначение</th>
                              <th className="px-2.5 py-2 font-semibold">Грань</th>
                              <th className="px-2.5 py-2 font-semibold">3D (X, Y, Z) мм</th>
                              <th className="px-2.5 py-2 font-semibold">Заход (мм)</th>
                              <th className="px-2.5 py-2 font-semibold text-right">Действия</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {draftConnectors.map((c) => {
                              const isPipe = isPipeConnector(c);
                              const roleList = isPipe ? PIPE_ROLES : ELECTRICAL_ROLES;
                              return (
                                <tr
                                  key={c.id}
                                  onClick={() => setSelectedConnId(c.id)}
                                  className={
                                    selectedConnId === c.id ? 'bg-blue-50/50' : 'hover:bg-slate-50/70'
                                  }
                                >
                                  <td className="px-2.5 py-1.5">
                                    <input
                                      type="text"
                                      value={c.id}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        if (!val.trim()) return;
                                        setDraftConnectors((prev) =>
                                          prev.map((x) => (x.id === c.id ? { ...x, id: val } : x))
                                        );
                                        if (selectedConnId === c.id) setSelectedConnId(val);
                                      }}
                                      className="w-24 px-2 py-1 text-xs font-mono bg-white border border-slate-200 rounded"
                                    />
                                  </td>
                                  <td className="px-2.5 py-1.5">
                                    <input
                                      type="text"
                                      value={c.label}
                                      onChange={(e) =>
                                        setDraftConnectors((prev) =>
                                          prev.map((x) =>
                                            x.id === c.id ? { ...x, label: e.target.value } : x
                                          )
                                        )
                                      }
                                      className="w-24 px-2 py-1 text-xs font-mono bg-white border border-slate-200 rounded"
                                    />
                                  </td>
                                  <td className="px-2.5 py-1.5">
                                    <select
                                      value={c.role}
                                      onChange={(e) => {
                                        const role = e.target.value as ConnectorRole;
                                        setDraftConnectors((prev) =>
                                          prev.map((x) =>
                                            x.id === c.id
                                              ? {
                                                  ...x,
                                                  role,
                                                  connectorKind: role.startsWith('pipe_')
                                                    ? 'pipe'
                                                    : 'electrical',
                                                  defaultWireColor:
                                                    CONNECTOR_ROLE_META[role]?.defaultWireHex ??
                                                    x.defaultWireColor,
                                                }
                                              : x
                                          )
                                        );
                                      }}
                                      className="px-2 py-1 text-xs bg-white border border-slate-200 rounded"
                                    >
                                      {roleList.map((rk) => (
                                        <option key={rk} value={rk}>
                                          {CONNECTOR_ROLE_META[rk].shortLabel}
                                        </option>
                                      ))}
                                    </select>
                                  </td>
                                  <td className="px-2.5 py-1.5 font-mono text-slate-600">
                                    {c.pos3d.side}
                                  </td>
                                  <td className="px-2.5 py-1.5 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                                    ({c.pos3d.x}, {c.pos3d.y}, {c.pos3d.z})
                                  </td>
                                  <td className="px-2.5 py-1.5">
                                    <input
                                      type="number"
                                      step="0.5"
                                      min="0"
                                      value={c.inwardOffsetMm ?? 0}
                                      onChange={(e) => {
                                        const v = parseFloat(e.target.value);
                                        setDraftConnectors((prev) =>
                                          prev.map((x) =>
                                            x.id === c.id
                                              ? {
                                                  ...x,
                                                  inwardOffsetMm: Number.isNaN(v)
                                                    ? 0
                                                    : Math.max(0, v),
                                                }
                                              : x
                                          )
                                        );
                                      }}
                                      className="w-16 px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded text-right"
                                    />
                                  </td>
                                  <td className="px-2.5 py-1.5 text-right">
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        title="Указать точку на 3D"
                                        onClick={() => {
                                          setSelectedConnId(c.id);
                                          setPickMode3D(true);
                                          setActiveTab('preview3d');
                                        }}
                                        className="p-1 rounded border border-slate-200 text-blue-600 hover:bg-blue-50 cursor-pointer"
                                      >
                                        <Crosshair className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        title="Удалить точку"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setDraftConnectors((prev) =>
                                            prev.filter((x) => x.id !== c.id)
                                          );
                                        }}
                                        className="p-1 rounded border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {/* Вкладка 4: Диагностика и JSON */}
                {activeTab === 'diagnostics' && (
                  <div className="flex-1 overflow-y-auto p-4 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <div className="text-[11px] text-slate-400">Исходные единицы</div>
                        <div className="font-semibold text-slate-900 mt-0.5">
                          {result.diagnostics.detectedSourceUnit}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 mt-1 tabular-nums">
                          bbox: {result.diagnostics.rawBoundsSourceUnits.size.join(' × ')}
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <div className="text-[11px] text-slate-400">Габарит RuBIM (мм)</div>
                        <div className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                          {visibleDimsMm?.width ?? result.diagnostics.normalizedDimensionsMm.width} ×{' '}
                          {visibleDimsMm?.height ?? result.diagnostics.normalizedDimensionsMm.height} ×{' '}
                          {visibleDimsMm?.depth ?? result.diagnostics.normalizedDimensionsMm.depth} мм
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 mt-1 tabular-nums">
                          масштаб ×{result.diagnostics.appliedUnitScaleToMm}
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <div className="text-[11px] text-slate-400">Преобразование осей</div>
                        <div className="font-mono text-[11px] font-semibold text-slate-900 mt-0.5">
                          {result.diagnostics.appliedAxisPreset}
                        </div>
                        <div className="text-[10px] font-mono text-slate-500 mt-1">
                          {result.diagnostics.axisTransformFormula}
                        </div>
                      </div>
                    </div>

                    {result.diagnostics.parametricExtraction && (
                      <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 text-xs">
                        <div className="font-semibold text-blue-950 mb-1.5">
                          Извлечено для параметрического построения (Revit / Archicad · 3d.json):
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono text-[11px] text-blue-900 tabular-nums">
                          <div className="px-2.5 py-1.5 rounded-lg bg-white border border-blue-200">
                            <div className="text-[10px] text-slate-400">Выдавливания</div>
                            <div className="font-bold">{result.diagnostics.parametricExtraction.extrusions}</div>
                          </div>
                          <div className="px-2.5 py-1.5 rounded-lg bg-white border border-blue-200">
                            <div className="text-[10px] text-slate-400">Отверстия</div>
                            <div className="font-bold">{result.diagnostics.parametricExtraction.holesExtracted}</div>
                          </div>
                          <div className="px-2.5 py-1.5 rounded-lg bg-white border border-blue-200">
                            <div className="text-[10px] text-slate-400">Вращения</div>
                            <div className="font-bold">
                              {result.diagnostics.parametricExtraction.cylinders +
                                result.diagnostics.parametricExtraction.cones +
                                result.diagnostics.parametricExtraction.hexPrisms}
                            </div>
                          </div>
                          <div className="px-2.5 py-1.5 rounded-lg bg-white border border-blue-200">
                            <div className="text-[10px] text-slate-400">Боксы</div>
                            <div className="font-bold">{result.diagnostics.parametricExtraction.boxes}</div>
                          </div>
                          <div className="px-2.5 py-1.5 rounded-lg bg-white border border-blue-200">
                            <div className="text-[10px] text-slate-400">Параметров</div>
                            <div className="font-bold">{result.diagnostics.parametricExtraction.parametersGenerated}</div>
                          </div>
                        </div>
                      </div>
                    )}

                    {result.diagnostics.warnings.length > 0 ? (
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-1 text-xs text-amber-900">
                        {result.diagnostics.warnings.map((w, i) => (
                          <div key={i} className="flex items-start gap-2">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
                            <span>{w}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>
                          Габариты и система координат RuBIM (din_center_x_back_y_center_z) согласованы без предупреждений.
                        </span>
                      </div>
                    )}

                    <div className="relative">
                      <button
                        type="button"
                        onClick={handleCopyJson}
                        className="absolute top-2.5 right-2.5 flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
                      >
                        {copiedJson ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedJson ? 'Скопировано' : 'Копировать JSON'}</span>
                      </button>
                      <pre className="p-3 bg-slate-950 text-slate-100 rounded-xl text-[11px] font-mono overflow-auto max-h-[240px]">
                        {JSON.stringify(
                          {
                            componentCode: code.trim() || result.componentCode,
                            domain,
                            excludedPartIndices: hiddenPartIndices,
                            diagnostics: result.diagnostics,
                            meta: result.rubimComponent.meta,
                            connectors: draftConnectors,
                            geometry3dJson: result.rubimComponent.geometry3dJson,
                          },
                          null,
                          2
                        )}
                      </pre>
                    </div>
                  </div>
                )}
              </div>
            </div>
      )}
    </div>
  );
}
