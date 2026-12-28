'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Check,
  Copy,
  Download,
  FileCode2,
  Maximize2,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sliders,
  Trash2,
  Workflow,
  Wrench,
  Cable,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import type {
  ComponentConnector,
  ComponentDomain,
  ComponentMeta,
  DimensionsMm,
  Geometry3DSpec,
  LibraryComponent,
  LibraryScanResult,
  ParametricParameterDef,
  Primitive3DNode,
} from '@/lib/library-types';
import { createDefault3DJsonFromDimensions } from '@/lib/geometry3d-builder';
import { flexConnectorsForDimensions, flexGeometry3DSpec } from '@/lib/parametric-flex';
import { sanitizeGeometry3DForRevit, type RevitSanitizationReport } from '@/lib/revit-geometry-sanitizer';
import {
  buildReferencePlanesFromDims,
  generateDeclarative2DSvg,
  generateDeclarativeUgoSvg,
  STUDIO_TEMPLATE_PRESETS,
  type StudioTemplateDraft,
} from '@/lib/studio-templates';
import { DOMAIN_OPTIONS, resolveComponentCapabilities } from '@/lib/category-profiles';
import { directionFor2DSide, directionFor3DSide } from '@/lib/connectors-utils';
import type { ArchicadGdlBundle } from '@/lib/archicad-gdl-generator';
import type { RevitFamilyBlueprint } from '@/lib/revit-family-generator';
import Component3DViewer from './Component3DViewer';
import Component2DViewer from './Component2DViewer';
import ComponentUgoViewer from './ComponentUgoViewer';

interface BimStudioWorkspaceProps {
  library: LibraryScanResult;
  selectedComponent: LibraryComponent | null;
  existingCategories: string[];
  onLibraryUpdated: (updated: LibraryScanResult, selectId?: string) => void;
  onOpenInCatalog: (comp: LibraryComponent) => void;
}

type LeftTab = 'passport' | 'params' | 'nodes' | 'connectors';
type PreviewTab = '3d' | '2d' | 'ugo';
type CompilerTab = 'revit-cs' | 'archicad-gdl' | 'archicad-xml' | 'revit-fop' | 'json3d';

type PlaneKey = 'left' | 'right' | 'centerX' | 'back' | 'front' | 'top' | 'bottom' | 'centerZ';

const PLANE_LABELS: Array<{ key: PlaneKey; label: string }> = [
  { key: 'left', label: 'Лево (-X)' },
  { key: 'centerX', label: 'Центр X' },
  { key: 'right', label: 'Право (+X)' },
  { key: 'back', label: 'Спинка (Y=0)' },
  { key: 'front', label: 'Фасад (+Y)' },
  { key: 'top', label: 'Верх (-Z)' },
  { key: 'centerZ', label: 'Центр Z' },
  { key: 'bottom', label: 'Низ (+Z)' },
];

interface StudioCompileResponse {
  ok: boolean;
  revit: {
    blueprint: RevitFamilyBlueprint;
    sanitization: RevitSanitizationReport | null;
    sharedParametersTxt: string;
  };
  archicad: ArchicadGdlBundle;
}

function buildDraftFromComponent(comp: LibraryComponent): {
  mode: 'edit' | 'new';
  sourceId: string | null;
  code: string;
  category: string;
  meta: ComponentMeta;
  spec: Geometry3DSpec;
  connectors: ComponentConnector[];
  svg2d: string;
  svgUgo: string;
} {
  const dims = comp.meta.dimensionsMm ?? { width: 36, height: 85, depth: 67.5 };
  const baseSpec: Geometry3DSpec = comp.geometry3dJson
    ? JSON.parse(JSON.stringify(comp.geometry3dJson))
    : createDefault3DJsonFromDimensions(comp.code, dims, comp.meta.title, comp.meta.manufacturer);

  if (!baseSpec.parametricSchema) {
    baseSpec.parametricSchema = {
      version: 1,
      referencePlanes: buildReferencePlanesFromDims(baseSpec.dimensionsMm ?? dims),
      parameters: [
        {
          name: 'RuBIM_Width',
          label: 'Ширина (X)',
          valueType: 'length_mm',
          defaultValue: dims.width,
          role: 'overall_dimension',
        },
        {
          name: 'RuBIM_Height',
          label: 'Высота (Z)',
          valueType: 'length_mm',
          defaultValue: dims.height,
          role: 'overall_dimension',
        },
        {
          name: 'RuBIM_Depth',
          label: 'Глубина (Y)',
          valueType: 'length_mm',
          defaultValue: dims.depth,
          role: 'overall_dimension',
        },
      ],
    };
  }

  return {
    mode: 'edit',
    sourceId: comp.id,
    code: comp.code,
    category: comp.categoryPath.join(' / '),
    meta: JSON.parse(JSON.stringify(comp.meta ?? {})),
    spec: baseSpec,
    connectors: JSON.parse(JSON.stringify(comp.connectors ?? [])),
    svg2d:
      comp.svgContent ||
      generateDeclarative2DSvg(comp.code, comp.meta ?? {}, baseSpec, comp.connectors ?? []),
    svgUgo:
      comp.ugoSvgContent ||
      generateDeclarativeUgoSvg(comp.code, comp.meta?.domain ?? 'electrical'),
  };
}

function buildDraftFromTemplate(tpl: StudioTemplateDraft) {
  return {
    mode: 'new' as const,
    sourceId: null,
    code: tpl.code,
    category: tpl.category,
    meta: JSON.parse(JSON.stringify(tpl.meta)) as ComponentMeta,
    spec: JSON.parse(JSON.stringify(tpl.spec)) as Geometry3DSpec,
    connectors: JSON.parse(JSON.stringify(tpl.connectors)) as ComponentConnector[],
    svg2d: tpl.svg2d,
    svgUgo: tpl.svgUgo,
  };
}

function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function BimStudioWorkspace({
  library,
  selectedComponent,
  existingCategories,
  onLibraryUpdated,
  onOpenInCatalog,
}: BimStudioWorkspaceProps) {
  const initialDraft = useMemo(
    () =>
      selectedComponent
        ? buildDraftFromComponent(selectedComponent)
        : buildDraftFromTemplate(STUDIO_TEMPLATE_PRESETS[0]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [draftMode, setDraftMode] = useState<'edit' | 'new'>(initialDraft.mode);
  const [sourceId, setSourceId] = useState<string | null>(initialDraft.sourceId);
  const [code, setCode] = useState<string>(initialDraft.code);
  const [category, setCategory] = useState<string>(initialDraft.category);
  const [meta, setMeta] = useState<ComponentMeta>(initialDraft.meta);
  const [spec, setSpec] = useState<Geometry3DSpec>(initialDraft.spec);
  const [connectors, setConnectors] = useState<ComponentConnector[]>(initialDraft.connectors);
  const [svg2d, setSvg2d] = useState<string>(initialDraft.svg2d);
  const [svgUgo, setSvgUgo] = useState<string>(initialDraft.svgUgo);

  const [leftTab, setLeftTab] = useState<LeftTab>('nodes');
  const [previewTab, setPreviewTab] = useState<PreviewTab>('3d');
  const [compilerTab, setCompilerTab] = useState<CompilerTab>('revit-cs');
  const [selectedNodeIdx, setSelectedNodeIdx] = useState<number>(0);

  // Flex test state
  const baseDims: DimensionsMm = useMemo(
    () => spec.dimensionsMm ?? meta.dimensionsMm ?? { width: 36, height: 85, depth: 67.5 },
    [spec.dimensionsMm, meta.dimensionsMm]
  );
  const [flexDims, setFlexDims] = useState<DimensionsMm>(baseDims);
  const [revitSanitizePreview, setRevitSanitizePreview] = useState(false);

  // Compile output state
  const [compiled, setCompiled] = useState<StudioCompileResponse | null>(null);
  const [isCompiling, setIsCompiling] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Save & convert state
  const [isSaving, setIsSaving] = useState(false);
  const [isConverting3dJs, setIsConverting3dJs] = useState(false);
  const [saveNotice, setSaveNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const sourceComponent = useMemo(
    () => (sourceId ? library.components.find((c) => c.id === sourceId) ?? null : null),
    [library.components, sourceId]
  );

  const loadComponentIntoStudio = useCallback((comp: LibraryComponent) => {
    const next = buildDraftFromComponent(comp);
    setDraftMode('edit');
    setSourceId(next.sourceId);
    setCode(next.code);
    setCategory(next.category);
    setMeta(next.meta);
    setSpec(next.spec);
    setConnectors(next.connectors);
    setSvg2d(next.svg2d);
    setSvgUgo(next.svgUgo);
    setFlexDims(next.spec.dimensionsMm ?? { width: 36, height: 85, depth: 67.5 });
    setSelectedNodeIdx(0);
    setSaveNotice(null);
  }, []);

  const loadTemplateIntoStudio = useCallback((tpl: StudioTemplateDraft) => {
    const next = buildDraftFromTemplate(tpl);
    setDraftMode('new');
    setSourceId(null);
    setCode(next.code);
    setCategory(next.category);
    setMeta(next.meta);
    setSpec(next.spec);
    setConnectors(next.connectors);
    setSvg2d(next.svg2d);
    setSvgUgo(next.svgUgo);
    setFlexDims(next.spec.dimensionsMm);
    setSelectedNodeIdx(0);
    setSaveNotice(null);
  }, []);

  const flexIsActive =
    Math.abs(flexDims.width - baseDims.width) > 0.05 ||
    Math.abs(flexDims.height - baseDims.height) > 0.05 ||
    Math.abs(flexDims.depth - baseDims.depth) > 0.05;

  const previewSpecAndConns = useMemo(() => {
    const flexed = flexIsActive
      ? flexGeometry3DSpec(spec, {
          widthMm: flexDims.width,
          heightMm: flexDims.height,
          depthMm: flexDims.depth,
        })
      : spec;
    const flexedConns = flexIsActive
      ? flexConnectorsForDimensions(connectors, baseDims, {
          widthMm: flexDims.width,
          heightMm: flexDims.height,
          depthMm: flexDims.depth,
        })
      : connectors;

    if (revitSanitizePreview) {
      const san = sanitizeGeometry3DForRevit(flexed);
      return {
        spec: san.spec,
        connectors: flexedConns,
        report: san.report,
      };
    }

    return {
      spec: flexed,
      connectors: flexedConns,
      report: sanitizeGeometry3DForRevit(flexed).report,
    };
  }, [spec, connectors, baseDims, flexDims, flexIsActive, revitSanitizePreview]);

  // Синтетический LibraryComponent для превью в 3D/2D/УГО вьюверах
  const previewComponent: LibraryComponent = useMemo(() => {
    const cleanCode = code.trim() || 'RUBIM_DRAFT';
    const catPath = category
      .split('/')
      .map((s) => s.trim())
      .filter(Boolean);
    return {
      id: sourceId ?? `__studio_draft__/${cleanCode}`,
      code: cleanCode,
      categoryPath: catPath.length > 0 ? catPath : ['Новые компоненты'],
      relativePath: `library/${(catPath.length > 0 ? catPath : ['Новые компоненты']).join('/')}/${cleanCode}`,
      files: [],
      has2d: Boolean(svg2d),
      hasUgo: Boolean(svgUgo),
      has3d: true,
      has3dJson: true,
      hasConnectors: previewSpecAndConns.connectors.length > 0,
      svgContent: svg2d,
      ugoSvgContent: svgUgo,
      code3dContent: null,
      geometry3dContent: JSON.stringify(previewSpecAndConns.spec, null, 2),
      geometry3dJson: previewSpecAndConns.spec,
      connectors: previewSpecAndConns.connectors,
      meta: {
        ...meta,
        dimensionsMm: previewSpecAndConns.spec.dimensionsMm,
      },
    };
  }, [code, category, sourceId, svg2d, svgUgo, previewSpecAndConns, meta]);

  // Автокомпиляция для Revit C# / Archicad GDL / LP_XML при изменении декларации
  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setIsCompiling(true);
      try {
        const res = await fetch('/api/studio/compile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code,
            category,
            meta: { ...meta, dimensionsMm: spec.dimensionsMm },
            geometry3dJson: spec,
            connectors,
            svgContent: svg2d,
            ugoSvgContent: svgUgo,
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as StudioCompileResponse;
        if (!cancelled && data.ok) {
          setCompiled(data);
        }
      } catch {
        // ignore transient compile error
      } finally {
        if (!cancelled) setIsCompiling(false);
      }
    }, 260);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [code, category, meta, spec, connectors, svg2d, svgUgo]);

  const updateBaseDimensions = (nextDims: DimensionsMm) => {
    const cleanDims: DimensionsMm = {
      width: Math.max(2, +Number(nextDims.width || 10).toFixed(2)),
      height: Math.max(2, +Number(nextDims.height || 10).toFixed(2)),
      depth: Math.max(2, +Number(nextDims.depth || 10).toFixed(2)),
    };
    setMeta((prev) => ({ ...prev, dimensionsMm: cleanDims }));
    setSpec((prev) => ({
      ...prev,
      dimensionsMm: cleanDims,
      parametricSchema: {
        version: 1,
        referencePlanes: buildReferencePlanesFromDims(cleanDims),
        parameters: prev.parametricSchema?.parameters ?? [],
      },
    }));
    setFlexDims(cleanDims);
  };

  const handleAddParam = () => {
    const nextIdx = (spec.parametricSchema?.parameters.length ?? 0) + 1;
    const newParam: ParametricParameterDef = {
      name: `RuBIM_Custom_${nextIdx}`,
      label: `Параметр ${nextIdx}`,
      valueType: 'length_mm',
      defaultValue: 20,
      isInstance: false,
      role: 'part_dimension',
    };
    setSpec((prev) => ({
      ...prev,
      parametricSchema: {
        version: 1,
        referencePlanes: prev.parametricSchema?.referencePlanes ?? buildReferencePlanesFromDims(baseDims),
        parameters: [...(prev.parametricSchema?.parameters ?? []), newParam],
      },
    }));
  };

  const handleUpdateParam = (idx: number, patch: Partial<ParametricParameterDef>) => {
    setSpec((prev) => {
      const list = [...(prev.parametricSchema?.parameters ?? [])];
      if (!list[idx]) return prev;
      list[idx] = { ...list[idx], ...patch };
      return {
        ...prev,
        parametricSchema: {
          version: 1,
          referencePlanes: prev.parametricSchema?.referencePlanes ?? buildReferencePlanesFromDims(baseDims),
          parameters: list,
        },
      };
    });
  };

  const handleDeleteParam = (idx: number) => {
    setSpec((prev) => {
      const list = [...(prev.parametricSchema?.parameters ?? [])];
      list.splice(idx, 1);
      return {
        ...prev,
        parametricSchema: {
          version: 1,
          referencePlanes: prev.parametricSchema?.referencePlanes ?? buildReferencePlanesFromDims(baseDims),
          parameters: list,
        },
      };
    });
  };

  const handleAddNode = (kind: 'box' | 'cylinder' | 'extrudeProfile') => {
    const firstMat = Object.keys(spec.materials ?? {})[0] || 'body';
    const nextNum = spec.nodes.length + 1;
    let newNode: Primitive3DNode;
    if (kind === 'cylinder') {
      newNode = {
        type: 'cylinder',
        name: `cylinder_${nextNum}`,
        material: firstMat,
        radiusTopMm: 8,
        radiusBottomMm: 8,
        heightMm: 20,
        radialSegments: 24,
        positionMm: [0, +(baseDims.depth / 2).toFixed(1), 0],
        rotationDeg: [0, 0, 0],
        paramBinding: {
          detectedKind: 'cylinder',
          confidence: 1,
          lockedPlanes: ['centerX', 'centerZ'],
        },
      };
    } else if (kind === 'extrudeProfile') {
      newNode = {
        type: 'extrudeProfile',
        name: `profile_${nextNum}`,
        material: firstMat,
        extrudeAxis: 'x',
        widthMm: Math.min(baseDims.width, 24),
        bevelMm: 0,
        points: [
          [-15, 2],
          [-15, 24],
          [15, 24],
          [15, 2],
        ],
        paramBinding: {
          detectedKind: 'extrusion',
          confidence: 1,
          lockedPlanes: ['left', 'right'],
        },
      };
    } else {
      newNode = {
        type: 'box',
        name: `block_${nextNum}`,
        material: firstMat,
        sizeMm: [Math.min(baseDims.width, 24), Math.min(baseDims.depth, 24), Math.min(baseDims.height, 24)],
        positionMm: [0, +(baseDims.depth / 2).toFixed(1), 0],
        paramBinding: {
          detectedKind: 'box',
          confidence: 1,
          lockedPlanes: ['centerX', 'centerZ'],
        },
      };
    }
    setSpec((prev) => ({
      ...prev,
      nodes: [...prev.nodes, newNode],
    }));
    setSelectedNodeIdx(spec.nodes.length);
  };

  const handleUpdateNode = (idx: number, nextNode: Primitive3DNode) => {
    setSpec((prev) => {
      const nextNodes = [...prev.nodes];
      nextNodes[idx] = nextNode;
      return { ...prev, nodes: nextNodes };
    });
  };

  const handleDeleteNode = (idx: number) => {
    setSpec((prev) => {
      const nextNodes = prev.nodes.filter((_, i) => i !== idx);
      return { ...prev, nodes: nextNodes };
    });
    setSelectedNodeIdx((prevIdx) => Math.max(0, Math.min(prevIdx, spec.nodes.length - 2)));
  };

  const toggleNodePlane = (idx: number, plane: PlaneKey) => {
    const node = spec.nodes[idx];
    if (!node || node.type === 'faceLabel') return;
    const current = node.paramBinding?.lockedPlanes ?? [];
    const nextPlanes = current.includes(plane)
      ? current.filter((p) => p !== plane)
      : [...current, plane];
    handleUpdateNode(idx, {
      ...node,
      paramBinding: {
        detectedKind:
          node.paramBinding?.detectedKind ??
          (node.type === 'cylinder'
            ? node.radialSegments === 6
              ? 'hex_prism'
              : 'cylinder'
            : node.type === 'extrudeProfile'
            ? 'extrusion'
            : 'box'),
        confidence: node.paramBinding?.confidence ?? 1,
        ...node.paramBinding,
        lockedPlanes: nextPlanes,
      },
    });
  };

  const handleAddConnector = () => {
    const isHyd = (meta.domain ?? 'electrical') === 'hydraulic';
    const nextNum = connectors.length + 1;
    const newConn: ComponentConnector = {
      id: isHyd ? `PORT_${nextNum}` : `TERM_${nextNum}`,
      connectorKind: isHyd ? 'pipe' : 'electrical',
      label: isHyd ? `Порт ${nextNum}` : `${nextNum}`,
      role: isHyd ? 'pipe_supply' : 'universal',
      clampType: isHyd ? 'thread_female' : 'screw',
      pipeDiameterDn: isHyd ? 20 : undefined,
      pipeThread: isHyd ? 'G 3/4"' : undefined,
      flowDirection: isHyd ? 'bidirectional' : undefined,
      medium: isHyd ? 'universal' : undefined,
      inwardOffsetMm: isHyd ? 13.5 : 12,
      defaultWireColor: isHyd ? '#0284c7' : '#2563eb',
      pos2d: {
        x: +(baseDims.width / 2).toFixed(1),
        y: 0,
        side: 'top',
        direction: directionFor2DSide('top'),
      },
      pos3d: {
        x: 0,
        y: +(baseDims.depth * 0.4).toFixed(1),
        z: +(-baseDims.height / 2).toFixed(1),
        side: 'top',
        direction: directionFor3DSide('top'),
      },
    };
    setConnectors((prev) => [...prev, newConn]);
  };

  const handleRegenerate2DSvg = () => {
    const nextSvg = generateDeclarative2DSvg(code, meta, spec, connectors);
    const nextUgo = generateDeclarativeUgoSvg(code, meta.domain ?? 'electrical');
    setSvg2d(nextSvg);
    setSvgUgo(nextUgo);
    setSaveNotice({ type: 'ok', text: '2D SVG и УГО ГОСТ обновлены по текущей 3D-декларации.' });
  };

  const handleRegenerateFromOriginal3DJs = async () => {
    const code3dContent = sourceComponent?.code3dContent;
    if (!code3dContent) {
      setSaveNotice({ type: 'err', text: 'У выбранного компонента нет исходного файла 3d.js.' });
      return;
    }
    setIsConverting3dJs(true);
    setSaveNotice(null);
    try {
      const res = await fetch('/api/studio/convert-3djs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: code.trim() || sourceComponent.code,
          meta,
          code3dContent,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.spec) {
        throw new Error(data.error || 'Не удалось упростить геометрию из 3d.js');
      }
      setSpec(data.spec as Geometry3DSpec);
      if (data.spec.dimensionsMm) {
        setFlexDims(data.spec.dimensionsMm);
      }
      setSelectedNodeIdx(0);
      const st = data.stats;
      setSaveNotice({
        type: 'ok',
        text: `3d.json сгенерирован из оригинала 3d.js (${st.sourceMeshes} мешей → ${st.outputNodes} BIM-примитивов, убрано микро/скрытых: ${st.droppedMicroMeshes + st.droppedOccludedMeshes}, объединено винтов: ${st.mergedConcentricCylinders}).`,
      });
    } catch (err) {
      setSaveNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Ошибка конвертации 3d.js → 3d.json',
      });
    } finally {
      setIsConverting3dJs(false);
    }
  };

  const handleSaveToLibrary = async (saveAsNew: boolean) => {
    const cleanCode = code.trim();
    if (!cleanCode) {
      setSaveNotice({ type: 'err', text: 'Укажите код компонента (CODE).' });
      return;
    }
    setIsSaving(true);
    setSaveNotice(null);

    const specToSave: Geometry3DSpec = {
      ...spec,
      componentCode: cleanCode,
      dimensionsMm: baseDims,
    };
    const metaToSave: ComponentMeta = {
      ...meta,
      dimensionsMm: baseDims,
    };

    try {
      if (!saveAsNew && draftMode === 'edit' && sourceId) {
        const res = await fetch('/api/library/component', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            componentId: sourceId,
            svgContent: svg2d,
            ugoSvgContent: svgUgo,
            geometry3dContent: JSON.stringify(specToSave, null, 2),
            meta: metaToSave,
            connectors,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Не удалось обновить компонент');
        if (data.library) {
          onLibraryUpdated(data.library, sourceId);
        }
        setSaveNotice({
          type: 'ok',
          text: `Декларация ${cleanCode} сохранена в library.db и /library — плагины Revit/Archicad уже видят изменения.`,
        });
      } else {
        const res = await fetch('/api/library', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            category: category.trim() || 'Новые компоненты',
            code: cleanCode,
            svgContent: svg2d,
            ugoSvgContent: svgUgo,
            geometry3dContent: JSON.stringify(specToSave, null, 2),
            meta: metaToSave,
            connectors,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Не удалось создать компонент');
        if (data.library) {
          onLibraryUpdated(data.library, data.id);
        }
        setDraftMode('edit');
        setSourceId(data.id);
        setSaveNotice({
          type: 'ok',
          text: `Новый параметрический компонент ${cleanCode} создан в library.db и готов к импорту в Revit/Archicad.`,
        });
      }
    } catch (err) {
      setSaveNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Ошибка сохранения в библиотеку',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const activeCodeText = useMemo(() => {
    if (compilerTab === 'json3d') {
      return JSON.stringify(spec, null, 2);
    }
    if (!compiled) {
      return '// Выполняется компиляция декларативной модели...';
    }
    if (compilerTab === 'revit-cs') return compiled.revit.blueprint.csharpCode;
    if (compilerTab === 'revit-fop') return compiled.revit.sharedParametersTxt;
    if (compilerTab === 'archicad-gdl') return compiled.archicad.combinedGdl;
    return compiled.archicad.lpXml;
  }, [compilerTab, compiled, spec]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(activeCodeText);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadCode = () => {
    const safe = (code.trim() || 'RuBIM_Component').replace(/[^a-zA-Z0-9_.-]/g, '_');
    if (compilerTab === 'revit-cs') downloadTextFile(`${safe}_FamilyBuilder.cs`, activeCodeText);
    else if (compilerTab === 'revit-fop') downloadTextFile(`RuBIM_SharedParameters.txt`, activeCodeText);
    else if (compilerTab === 'archicad-gdl') downloadTextFile(`${safe}.gdl`, activeCodeText);
    else if (compilerTab === 'archicad-xml') downloadTextFile(`${safe}.xml`, activeCodeText, 'application/xml;charset=utf-8');
    else downloadTextFile(`${safe}_3d.json`, activeCodeText, 'application/json;charset=utf-8');
  };

  const selectedNode = spec.nodes[selectedNodeIdx] ?? null;
  const activeCaps = resolveComponentCapabilities(previewComponent);

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-slate-50 overflow-hidden">
      {/* Верхняя панель Студии BIM-мастера */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-2.5 bg-white border-b border-slate-200 shrink-0">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-2">
            <Wrench className="w-4 h-4 text-blue-600 shrink-0" />
            <span className="text-sm font-bold text-slate-900 whitespace-nowrap">
              Студия BIM-мастера
            </span>
          </div>

          <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
            ·
          </span>

          {/* Выбор существующего компонента из декларативной библиотеки */}
          <select
            value={sourceId ?? '__new__'}
            onChange={(e) => {
              const val = e.target.value;
              if (val === '__new__') {
                loadTemplateIntoStudio(STUDIO_TEMPLATE_PRESETS[0]);
                return;
              }
              const found = library.components.find((c) => c.id === val);
              if (found) loadComponentIntoStudio(found);
            }}
            className="max-w-[260px] px-2.5 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            <option value="__new__">+ Новый компонент из шаблона</option>
            {library.components.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.meta.title || c.categoryPath[c.categoryPath.length - 1]}
              </option>
            ))}
          </select>

          {/* Быстрые шаблоны для создания нового семейства */}
          <div className="hidden xl:flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg border border-slate-200/80">
            {STUDIO_TEMPLATE_PRESETS.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => loadTemplateIntoStudio(tpl)}
                title={tpl.subtitle}
                className="px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-white hover:text-slate-900 rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {sourceComponent?.code3dContent && (
            <button
              type="button"
              disabled={isConverting3dJs}
              onClick={handleRegenerateFromOriginal3DJs}
              title="Автоматически упростить оригинальный Three.js (3d.js) в Revit-совместимый декларативный 3d.json"
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-amber-700 ${isConverting3dJs ? 'animate-spin' : ''}`}
              />
              <span>Из оригинала 3d.js</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleRegenerate2DSvg}
            title="Перерисовать 2d.svg и ugo.svg из декларативной 3D-геометрии и портов"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
            <span className="hidden md:inline">Синхронизировать 2D/УГО</span>
          </button>

          {draftMode === 'edit' && sourceId && (
            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSaveToLibrary(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5 text-blue-600" />
              <span>Сохранить как новый</span>
            </button>
          )}

          <button
            type="button"
            disabled={isSaving}
            onClick={() => handleSaveToLibrary(false)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            {isSaving ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>
              {draftMode === 'edit' && sourceId
                ? 'Сохранить в библиотеку'
                : 'Создать в библиотеке'}
            </span>
          </button>

          {sourceId && (
            <button
              type="button"
              onClick={() => {
                const found = library.components.find((c) => c.id === sourceId);
                if (found) onOpenInCatalog(found);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Открыть во вьювере</span>
            </button>
          )}
        </div>
      </div>

      {/* Уведомление сохранения */}
      {saveNotice && (
        <div
          className={`flex items-center justify-between gap-3 px-6 py-2 text-xs font-medium border-b shrink-0 ${
            saveNotice.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {saveNotice.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{saveNotice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setSaveNotice(null)}
            className="text-xs underline cursor-pointer shrink-0"
          >
            Скрыть
          </button>
        </div>
      )}

      {/* Основная 2-колоночная область: Декларативный конструктор (слева) | Превью + Компилятор Revit/Archicad (справа) */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Левая колонка: Декларативный редактор */}
        <section className="w-full lg:w-[460px] xl:w-[510px] shrink-0 h-1/2 lg:h-full bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col overflow-hidden">
          {/* Вкладки редактора */}
          <div className="flex items-center gap-1 p-1.5 bg-slate-100 border-b border-slate-200 shrink-0">
            {(
              [
                { id: 'passport', label: 'Паспорт', icon: FileCode2 },
                { id: 'nodes', label: `3D Узлы (${spec.nodes.length})`, icon: Box },
                {
                  id: 'params',
                  label: `Параметры (${spec.parametricSchema?.parameters.length ?? 0})`,
                  icon: Sliders,
                },
                { id: 'connectors', label: `Порты (${connectors.length})`, icon: Cable },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setLeftTab(t.id)}
                  className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    leftTab === t.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* Тело выбранной вкладки */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {leftTab === 'passport' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Код компонента (CODE)
                    </label>
                    <input
                      type="text"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Домен BIM (Revit / Archicad)
                    </label>
                    <select
                      value={meta.domain ?? 'electrical'}
                      onChange={(e) => {
                        const nextDomain = e.target.value as ComponentDomain;
                        setMeta((prev) => ({
                          ...prev,
                          domain: nextDomain,
                          dinRail: nextDomain === 'electrical' ? prev.dinRail : false,
                        }));
                      }}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-500"
                    >
                      {DOMAIN_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Наименование семейства / изделия
                    </label>
                    <input
                      type="text"
                      value={meta.title ?? ''}
                      onChange={(e) => setMeta((prev) => ({ ...prev, title: e.target.value }))}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Производитель
                    </label>
                    <input
                      type="text"
                      value={meta.manufacturer ?? ''}
                      onChange={(e) =>
                        setMeta((prev) => ({ ...prev, manufacturer: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Артикул
                    </label>
                    <input
                      type="text"
                      value={meta.article ?? ''}
                      onChange={(e) => setMeta((prev) => ({ ...prev, article: e.target.value }))}
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Категория библиотеки (через /)
                    </label>
                    <input
                      list="studio-category-list"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-500"
                    />
                    <datalist id="studio-category-list">
                      {existingCategories.map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                  </div>
                </div>

                {/* Опорные габариты и плоскость */}
                <div className="pt-3 border-t border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-slate-800">
                      Базовые габариты (мм) · Опорные плоскости
                    </h4>
                    <span className="text-[11px] font-mono text-slate-500">
                      {activeCaps.profile.revitCategoryHint}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Ширина W (X)</label>
                      <input
                        type="number"
                        step="0.5"
                        value={baseDims.width}
                        onChange={(e) =>
                          updateBaseDimensions({
                            ...baseDims,
                            width: parseFloat(e.target.value) || 10,
                          })
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Высота H (Z)</label>
                      <input
                        type="number"
                        step="0.5"
                        value={baseDims.height}
                        onChange={(e) =>
                          updateBaseDimensions({
                            ...baseDims,
                            height: parseFloat(e.target.value) || 10,
                          })
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Глубина D (Y)</label>
                      <input
                        type="number"
                        step="0.5"
                        value={baseDims.depth}
                        onChange={(e) =>
                          updateBaseDimensions({
                            ...baseDims,
                            depth: parseFloat(e.target.value) || 10,
                          })
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-900"
                      />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-slate-700 pt-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(meta.dinRail)}
                      onChange={(e) => setMeta((prev) => ({ ...prev, dinRail: e.target.checked }))}
                      className="rounded border-slate-300 text-blue-600"
                    />
                    <span>Монтаж на DIN-рейку TS35 (вертикальный профиль осей)</span>
                  </label>
                </div>

                {/* Палитра материалов */}
                <div className="pt-3 border-t border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-slate-800">Материалы 3D-модели</h4>
                    <button
                      type="button"
                      onClick={() => {
                        const key = `mat_${Object.keys(spec.materials ?? {}).length + 1}`;
                        setSpec((prev) => ({
                          ...prev,
                          materials: {
                            ...prev.materials,
                            [key]: { color: '#64748b', roughness: 0.4, metalness: 0.2 },
                          },
                        }));
                      }}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                    >
                      + Добавить материал
                    </button>
                  </div>
                  <div className="space-y-2">
                    {Object.entries(spec.materials ?? {}).map(([matKey, matDef]) => (
                      <div
                        key={matKey}
                        className="flex items-center gap-2 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      >
                        <input
                          type="color"
                          value={matDef.color}
                          onChange={(e) =>
                            setSpec((prev) => ({
                              ...prev,
                              materials: {
                                ...prev.materials,
                                [matKey]: { ...matDef, color: e.target.value },
                              },
                            }))
                          }
                          className="w-6 h-6 rounded border border-slate-300 cursor-pointer shrink-0"
                        />
                        <span className="font-mono font-semibold text-slate-800 min-w-[72px] truncate">
                          {matKey}
                        </span>
                        <label className="flex items-center gap-1 text-[11px] text-slate-500 ml-auto">
                          <span>Шер.</span>
                          <input
                            type="number"
                            min="0"
                            max="1"
                            step="0.05"
                            value={matDef.roughness ?? 0.4}
                            onChange={(e) =>
                              setSpec((prev) => ({
                                ...prev,
                                materials: {
                                  ...prev.materials,
                                  [matKey]: {
                                    ...matDef,
                                    roughness: parseFloat(e.target.value) || 0.4,
                                  },
                                },
                              }))
                            }
                            className="w-14 px-1.5 py-0.5 font-mono tabular-nums bg-white border border-slate-200 rounded"
                          />
                        </label>
                        <label className="flex items-center gap-1 text-[11px] text-slate-500">
                          <span>Мет.</span>
                          <input
                            type="number"
                            min="0"
                            max="1"
                            step="0.05"
                            value={matDef.metalness ?? 0.05}
                            onChange={(e) =>
                              setSpec((prev) => ({
                                ...prev,
                                materials: {
                                  ...prev.materials,
                                  [matKey]: {
                                    ...matDef,
                                    metalness: parseFloat(e.target.value) || 0,
                                  },
                                },
                              }))
                            }
                            className="w-14 px-1.5 py-0.5 font-mono tabular-nums bg-white border border-slate-200 rounded"
                          />
                        </label>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {leftTab === 'nodes' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800">
                    Декларативные 3D-примитивы ({spec.nodes.length})
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleAddNode('box')}
                      className="px-2 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md cursor-pointer"
                    >
                      + Блок
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddNode('cylinder')}
                      className="px-2 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md cursor-pointer"
                    >
                      + Цилиндр
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddNode('extrudeProfile')}
                      className="px-2 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md cursor-pointer"
                    >
                      + Профиль
                    </button>
                  </div>
                </div>

                {/* Список узлов */}
                <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
                  {spec.nodes.map((n, idx) => {
                    const isSel = idx === selectedNodeIdx;
                    const lockedCount =
                      n.type !== 'faceLabel' ? n.paramBinding?.lockedPlanes?.length ?? 0 : 0;
                    return (
                      <div
                        key={`${n.name || n.type}-${idx}`}
                        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                          isSel
                            ? 'bg-blue-50 border-blue-300 text-blue-950'
                            : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                        onClick={() => setSelectedNodeIdx(idx)}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="font-mono font-semibold truncate">
                            {n.name || `${n.type}_${idx + 1}`}
                          </span>
                          <span className="text-[11px] text-slate-500 shrink-0">{n.type}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {lockedCount > 0 && (
                            <span className="text-[10px] font-mono text-emerald-700">
                              {lockedCount} плоск.
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteNode(idx);
                            }}
                            title="Удалить узел"
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Редактор выбранного узла и его привязок к опорным плоскостям Revit/Archicad */}
                {selectedNode && (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900">
                        Свойства узла #{selectedNodeIdx + 1} ({selectedNode.type})
                      </span>
                      {'material' in selectedNode && (
                        <select
                          value={selectedNode.material}
                          onChange={(e) =>
                            handleUpdateNode(selectedNodeIdx, {
                              ...selectedNode,
                              material: e.target.value,
                            } as Primitive3DNode)
                          }
                          className="px-2 py-1 text-[11px] font-mono bg-white border border-slate-200 rounded-md"
                        >
                          {Object.keys(spec.materials ?? {}).map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Имя узла</label>
                      <input
                        type="text"
                        value={selectedNode.name ?? ''}
                        onChange={(e) =>
                          handleUpdateNode(selectedNodeIdx, {
                            ...selectedNode,
                            name: e.target.value,
                          })
                        }
                        className="w-full px-2 py-1 text-xs font-mono bg-white border border-slate-200 rounded-md"
                      />
                    </div>

                    {selectedNode.type === 'box' && (
                      <>
                        <div className="grid grid-cols-3 gap-2">
                          {(['X', 'Y', 'Z'] as const).map((ax, i) => (
                            <div key={ax}>
                              <label className="block text-[10px] text-slate-500 mb-0.5">
                                Размер {ax} (мм)
                              </label>
                              <input
                                type="number"
                                step="0.5"
                                value={selectedNode.sizeMm[i]}
                                onChange={(e) => {
                                  const next: [number, number, number] = [...selectedNode.sizeMm];
                                  next[i] = Math.max(0.5, parseFloat(e.target.value) || 1);
                                  handleUpdateNode(selectedNodeIdx, {
                                    ...selectedNode,
                                    sizeMm: next,
                                  });
                                }}
                                className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md"
                              />
                            </div>
                          ))}
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          {(['X', 'Y', 'Z'] as const).map((ax, i) => (
                            <div key={ax}>
                              <label className="block text-[10px] text-slate-500 mb-0.5">
                                Центр {ax} (мм)
                              </label>
                              <input
                                type="number"
                                step="0.5"
                                value={selectedNode.positionMm[i]}
                                onChange={(e) => {
                                  const next: [number, number, number] = [
                                    ...selectedNode.positionMm,
                                  ];
                                  next[i] = parseFloat(e.target.value) || 0;
                                  handleUpdateNode(selectedNodeIdx, {
                                    ...selectedNode,
                                    positionMm: next,
                                  });
                                }}
                                className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md"
                              />
                            </div>
                          ))}
                        </div>
                      </>
                    )}

                    {selectedNode.type === 'cylinder' && (
                      <>
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[10px] text-slate-500 mb-0.5">
                              R верх (мм)
                            </label>
                            <input
                              type="number"
                              step="0.5"
                              value={selectedNode.radiusTopMm}
                              onChange={(e) =>
                                handleUpdateNode(selectedNodeIdx, {
                                  ...selectedNode,
                                  radiusTopMm: Math.max(0.5, parseFloat(e.target.value) || 1),
                                })
                              }
                              className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-500 mb-0.5">
                              R низ (мм)
                            </label>
                            <input
                              type="number"
                              step="0.5"
                              value={selectedNode.radiusBottomMm}
                              onChange={(e) =>
                                handleUpdateNode(selectedNodeIdx, {
                                  ...selectedNode,
                                  radiusBottomMm: Math.max(0.5, parseFloat(e.target.value) || 1),
                                })
                              }
                              className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-500 mb-0.5">
                              Длина (мм)
                            </label>
                            <input
                              type="number"
                              step="0.5"
                              value={selectedNode.heightMm}
                              onChange={(e) =>
                                handleUpdateNode(selectedNodeIdx, {
                                  ...selectedNode,
                                  heightMm: Math.max(0.5, parseFloat(e.target.value) || 1),
                                })
                              }
                              className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md"
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          {(['X', 'Y', 'Z'] as const).map((ax, i) => (
                            <div key={ax}>
                              <label className="block text-[10px] text-slate-500 mb-0.5">
                                Центр {ax} (мм)
                              </label>
                              <input
                                type="number"
                                step="0.5"
                                value={selectedNode.positionMm[i]}
                                onChange={(e) => {
                                  const next: [number, number, number] = [
                                    ...selectedNode.positionMm,
                                  ];
                                  next[i] = parseFloat(e.target.value) || 0;
                                  handleUpdateNode(selectedNodeIdx, {
                                    ...selectedNode,
                                    positionMm: next,
                                  });
                                }}
                                className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md"
                              />
                            </div>
                          ))}
                        </div>
                        <div className="grid grid-cols-4 gap-2">
                          {(['Rx', 'Ry', 'Rz'] as const).map((rotLbl, i) => (
                            <div key={rotLbl}>
                              <label className="block text-[10px] text-slate-500 mb-0.5">
                                {rotLbl}°
                              </label>
                              <input
                                type="number"
                                step="15"
                                value={(selectedNode.rotationDeg ?? [0, 0, 0])[i]}
                                onChange={(e) => {
                                  const next: [number, number, number] = [
                                    ...(selectedNode.rotationDeg ?? [0, 0, 0]),
                                  ];
                                  next[i] = parseFloat(e.target.value) || 0;
                                  handleUpdateNode(selectedNodeIdx, {
                                    ...selectedNode,
                                    rotationDeg: next,
                                  });
                                }}
                                className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md"
                              />
                            </div>
                          ))}
                          <div>
                            <label className="block text-[10px] text-slate-500 mb-0.5">Грани</label>
                            <input
                              type="number"
                              min="3"
                              max="64"
                              value={selectedNode.radialSegments ?? 24}
                              onChange={(e) =>
                                handleUpdateNode(selectedNodeIdx, {
                                  ...selectedNode,
                                  radialSegments: Math.max(3, parseInt(e.target.value, 10) || 24),
                                })
                              }
                              className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md"
                            />
                          </div>
                        </div>
                      </>
                    )}

                    {selectedNode.type === 'extrudeProfile' && (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] text-slate-500 mb-0.5">
                            Ось выдавливания
                          </label>
                          <select
                            value={selectedNode.extrudeAxis ?? 'x'}
                            onChange={(e) =>
                              handleUpdateNode(selectedNodeIdx, {
                                ...selectedNode,
                                extrudeAxis: e.target.value as 'x' | 'y' | 'z',
                              })
                            }
                            className="w-full px-2 py-1 text-xs font-mono bg-white border border-slate-200 rounded-md"
                          >
                            <option value="x">X (ширина)</option>
                            <option value="y">Y (глубина)</option>
                            <option value="z">Z (высота)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-500 mb-0.5">
                            Глубина выдавл. (мм)
                          </label>
                          <input
                            type="number"
                            step="0.5"
                            value={selectedNode.widthMm}
                            onChange={(e) =>
                              handleUpdateNode(selectedNodeIdx, {
                                ...selectedNode,
                                widthMm: Math.max(0.9, parseFloat(e.target.value) || 1),
                              })
                            }
                            className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md"
                          />
                        </div>
                      </div>
                    )}

                    {/* Привязка к опорным плоскостям (lockedPlanes) */}
                    {selectedNode.type !== 'faceLabel' && (
                      <div className="pt-2 border-t border-slate-200">
                        <div className="text-[11px] font-semibold text-slate-700 mb-1.5">
                          Привязка к опорным плоскостям (Revit Alignment / Flex)
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {PLANE_LABELS.map((pl) => {
                            const active =
                              selectedNode.paramBinding?.lockedPlanes?.includes(pl.key) ?? false;
                            return (
                              <button
                                key={pl.key}
                                type="button"
                                onClick={() => toggleNodePlane(selectedNodeIdx, pl.key)}
                                className={`px-2 py-1 text-[11px] rounded-md border text-left transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-emerald-50 border-emerald-400 text-emerald-900 font-semibold'
                                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                                }`}
                              >
                                {pl.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {leftTab === 'params' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-slate-800">
                      Параметры семейства (FamilyManager / GDL)
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Автоматически попадают в ФОП Revit и скрипт PARAMETERS Archicad
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddParam}
                    className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Параметр</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {(spec.parametricSchema?.parameters ?? []).map((p, idx) => (
                    <div
                      key={`${p.name}-${idx}`}
                      className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={p.name}
                          onChange={(e) => handleUpdateParam(idx, { name: e.target.value })}
                          className="flex-1 px-2 py-1 text-xs font-mono font-semibold bg-white border border-slate-200 rounded-md"
                          placeholder="RuBIM_Param"
                        />
                        <button
                          type="button"
                          onClick={() => handleDeleteParam(idx)}
                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <input
                        type="text"
                        value={p.label}
                        onChange={(e) => handleUpdateParam(idx, { label: e.target.value })}
                        className="w-full px-2 py-1 text-xs bg-white border border-slate-200 rounded-md"
                        placeholder="Название параметра"
                      />
                      <div className="grid grid-cols-3 gap-2 text-[11px]">
                        <select
                          value={p.valueType}
                          onChange={(e) =>
                            handleUpdateParam(idx, {
                              valueType: e.target.value as ParametricParameterDef['valueType'],
                            })
                          }
                          className="px-2 py-1 bg-white border border-slate-200 rounded-md"
                        >
                          <option value="length_mm">Длина (мм)</option>
                          <option value="integer">Целое</option>
                          <option value="angle_deg">Угол (°)</option>
                          <option value="text">Текст</option>
                        </select>
                        <input
                          type={p.valueType === 'text' ? 'text' : 'number'}
                          value={p.defaultValue}
                          onChange={(e) =>
                            handleUpdateParam(idx, {
                              defaultValue:
                                p.valueType === 'text'
                                  ? e.target.value
                                  : parseFloat(e.target.value) || 0,
                            })
                          }
                          className="px-2 py-1 font-mono tabular-nums bg-white border border-slate-200 rounded-md"
                        />
                        <label className="flex items-center gap-1.5 text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(p.isInstance)}
                            onChange={(e) =>
                              handleUpdateParam(idx, { isInstance: e.target.checked })
                            }
                          />
                          <span>Экземпляр</span>
                        </label>
                      </div>
                    </div>
                  ))}
                  {(spec.parametricSchema?.parameters.length ?? 0) === 0 && (
                    <div className="p-4 text-center text-xs text-slate-500 border border-dashed border-slate-300 rounded-xl">
                      Нет пользовательских параметров. Нажмите «+ Параметр», чтобы задать размеры
                      или свойства семейства.
                    </div>
                  )}
                </div>
              </div>
            )}

            {leftTab === 'connectors' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-slate-800">
                      Порты и заход внутрь (inwardOffsetMm)
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Формула резки: L_cut = L_model + inwardA + inwardB
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddConnector}
                    className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Порт</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {connectors.map((c, idx) => (
                    <div
                      key={`${c.id}-${idx}`}
                      className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={c.id}
                          onChange={(e) => {
                            const next = [...connectors];
                            next[idx] = { ...c, id: e.target.value };
                            setConnectors(next);
                          }}
                          className="w-28 px-2 py-1 font-mono font-bold bg-white border border-slate-200 rounded-md"
                        />
                        <input
                          type="text"
                          value={c.label}
                          onChange={(e) => {
                            const next = [...connectors];
                            next[idx] = { ...c, label: e.target.value };
                            setConnectors(next);
                          }}
                          className="flex-1 px-2 py-1 bg-white border border-slate-200 rounded-md"
                        />
                        <button
                          type="button"
                          onClick={() => setConnectors(connectors.filter((_, i) => i !== idx))}
                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] text-slate-500 mb-0.5">Тип</label>
                          <select
                            value={c.connectorKind ?? 'electrical'}
                            onChange={(e) => {
                              const next = [...connectors];
                              next[idx] = {
                                ...c,
                                connectorKind: e.target.value as 'electrical' | 'pipe',
                              };
                              setConnectors(next);
                            }}
                            className="w-full px-1.5 py-1 text-[11px] bg-white border border-slate-200 rounded-md"
                          >
                            <option value="electrical">Электрика</option>
                            <option value="pipe">Труба/Воздух</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-500 mb-0.5">
                            Заход (мм)
                          </label>
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            value={c.inwardOffsetMm ?? 0}
                            onChange={(e) => {
                              const next = [...connectors];
                              next[idx] = {
                                ...c,
                                inwardOffsetMm: Math.max(0, parseFloat(e.target.value) || 0),
                              };
                              setConnectors(next);
                            }}
                            className="w-full px-2 py-1 text-[11px] font-mono tabular-nums bg-white border border-slate-200 rounded-md"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-500 mb-0.5">Грань 3D</label>
                          <select
                            value={c.pos3d.side}
                            onChange={(e) => {
                              const side = e.target.value as ComponentConnector['pos3d']['side'];
                              const next = [...connectors];
                              next[idx] = {
                                ...c,
                                pos3d: {
                                  ...c.pos3d,
                                  side,
                                  direction: directionFor3DSide(side),
                                },
                              };
                              setConnectors(next);
                            }}
                            className="w-full px-1.5 py-1 text-[11px] bg-white border border-slate-200 rounded-md"
                          >
                            <option value="top">Верх (-Z)</option>
                            <option value="bottom">Низ (+Z)</option>
                            <option value="left">Лево (-X)</option>
                            <option value="right">Право (+X)</option>
                            <option value="front">Фасад (+Y)</option>
                            <option value="back">Спинка (-Y)</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        {(['x', 'y', 'z'] as const).map((axis) => (
                          <div key={axis}>
                            <label className="block text-[10px] text-slate-500 mb-0.5">
                              3D {axis.toUpperCase()} (мм)
                            </label>
                            <input
                              type="number"
                              step="0.5"
                              value={c.pos3d[axis]}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value) || 0;
                                const next = [...connectors];
                                const nextPos3d = { ...c.pos3d, [axis]: val };
                                next[idx] = {
                                  ...c,
                                  pos3d: nextPos3d,
                                  pos2d: {
                                    ...c.pos2d,
                                    x: +(nextPos3d.x + baseDims.width / 2).toFixed(2),
                                    y: +(nextPos3d.z + baseDims.height / 2).toFixed(2),
                                  },
                                };
                                setConnectors(next);
                              }}
                              className="w-full px-2 py-1 text-[11px] font-mono tabular-nums bg-white border border-slate-200 rounded-md"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Правая часть: Живой тест параметрики + 3D/2D/УГО вьюпорт + Компилятор Revit/Archicad */}
        <section className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          {/* Полоса живого Flex-теста параметрики и проверки Revit >= 0.85 мм */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2 bg-slate-100/90 border-b border-slate-200 shrink-0 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                <Maximize2 className="w-3.5 h-3.5 text-blue-600" />
                <span>Тест параметрики (Flex):</span>
              </div>

              {(
                [
                  { key: 'width' as const, label: 'W', base: baseDims.width },
                  { key: 'height' as const, label: 'H', base: baseDims.height },
                  { key: 'depth' as const, label: 'D', base: baseDims.depth },
                ] as const
              ).map((ax) => (
                <div key={ax.key} className="flex items-center gap-1.5">
                  <span className="font-mono text-[11px] font-semibold text-slate-600">
                    {ax.label}
                  </span>
                  <input
                    type="range"
                    min={Math.max(4, Math.round(ax.base * 0.5))}
                    max={Math.round(ax.base * 2.2)}
                    step="1"
                    value={flexDims[ax.key]}
                    onChange={(e) =>
                      setFlexDims((prev) => ({
                        ...prev,
                        [ax.key]: parseFloat(e.target.value) || ax.base,
                      }))
                    }
                    className="w-20 accent-blue-600 cursor-pointer"
                  />
                  <span className="font-mono text-[11px] font-bold text-slate-900 tabular-nums w-12">
                    {flexDims[ax.key]}мм
                  </span>
                </div>
              ))}

              {flexIsActive && (
                <button
                  type="button"
                  onClick={() => setFlexDims(baseDims)}
                  className="flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-blue-700 bg-white border border-blue-200 rounded-md hover:bg-blue-50 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Сброс</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRevitSanitizePreview((v) => !v)}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors cursor-pointer ${
                  revitSanitizePreview
                    ? 'bg-amber-600 border-amber-600 text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Превью Revit ≥ 0.85 мм</span>
              </button>

              <div className="flex items-center p-0.5 bg-white border border-slate-200 rounded-lg">
                {(
                  [
                    { id: '3d', label: '3D', icon: Box },
                    { id: '2d', label: '2D', icon: FileCode2 },
                    { id: 'ugo', label: 'УГО', icon: Workflow },
                  ] as const
                ).map((vt) => {
                  const Icon = vt.icon;
                  return (
                    <button
                      key={vt.id}
                      type="button"
                      onClick={() => setPreviewTab(vt.id)}
                      className={`flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md cursor-pointer ${
                        previewTab === vt.id
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      <span>{vt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Вьюпорт + Нижняя панель сгенерированного BIM-кода (Revit / Archicad) */}
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="flex-1 min-h-[240px] relative overflow-hidden">
              {previewTab === '3d' && (
                <Component3DViewer
                  component={previewComponent}
                  showConnectors={true}
                  connectors={previewSpecAndConns.connectors}
                />
              )}
              {previewTab === '2d' && (
                <Component2DViewer
                  component={previewComponent}
                  showConnectors={true}
                  connectors={previewSpecAndConns.connectors}
                />
              )}
              {previewTab === 'ugo' && <ComponentUgoViewer component={previewComponent} />}
            </div>

            {/* Панель генерации нативного кода для плагинов Revit и Archicad */}
            <div className="h-[250px] shrink-0 border-t border-slate-200 bg-white flex flex-col overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-slate-50 border-b border-slate-200 shrink-0">
                <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
                  {(
                    [
                      { id: 'revit-cs', label: 'Revit C# API' },
                      { id: 'archicad-gdl', label: 'Archicad GDL' },
                      { id: 'archicad-xml', label: 'Archicad LP_XML' },
                      { id: 'revit-fop', label: 'ФОП Revit (.txt)' },
                      { id: 'json3d', label: 'Декларация 3d.json' },
                    ] as const
                  ).map((ct) => (
                    <button
                      key={ct.id}
                      type="button"
                      onClick={() => setCompilerTab(ct.id)}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        compilerTab === ct.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {ct.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 text-[11px]">
                  {compiled && (
                    <span className="hidden xl:inline text-slate-500 font-mono tabular-nums">
                      {compiled.revit.blueprint.builtInCategory} · GDL{' '}
                      {compiled.archicad.gdlProfile === 'pipe_plan' ? 'План трубы' : 'Стена/DIN'} ·{' '}
                      {isCompiling ? 'Компиляция...' : 'Готово'}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="flex items-center gap-1 px-2.5 py-1 font-semibold bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-md cursor-pointer whitespace-nowrap"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" />
                        <span>Скопировано</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Копировать</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadCode}
                    className="flex items-center gap-1 px-2.5 py-1 font-semibold bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-md cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3 h-3 text-blue-600" />
                    <span>Скачать файл</span>
                  </button>
                  {sourceId && (
                    <a
                      href={`/api/library/export?format=rubim&id=${encodeURIComponent(sourceId)}`}
                      download={`${code.trim() || 'component'}.rubim`}
                      className="flex items-center gap-1 px-2.5 py-1 font-semibold bg-amber-50 border border-amber-300 hover:bg-amber-100 text-amber-950 rounded-md whitespace-nowrap"
                    >
                      <Package className="w-3 h-3 text-amber-600" />
                      <span>.rubim (Revit+Archicad)</span>
                    </a>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-auto bg-slate-900 text-slate-100 p-3 text-[11px] font-mono leading-relaxed">
                <pre className="whitespace-pre">{activeCodeText}</pre>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
