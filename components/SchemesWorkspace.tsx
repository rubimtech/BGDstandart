'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  Plus,
  Save,
  Download,
  Trash2,
  Link2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  FileCode2,
  Stamp,
  Palette,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Grid3X3,
  Network,
  Zap,
} from 'lucide-react';
import type { LibraryComponent } from '@/lib/library-types';
import type {
  SchemeEdge,
  SchemeKind,
  SchemeLineKind,
  SchemeNode,
  SchemeRecord,
} from '@/lib/scheme-types';
import {
  SCHEME_LINE_META,
  SCHEME_SYMBOL_PALETTE,
  type SchemePaletteTemplate,
} from '@/lib/scheme-presets';
import { buildSchemeSvgMarkup } from '@/lib/scheme-svg-renderer';

interface SchemesWorkspaceProps {
  initialSchemes: SchemeRecord[];
  libraryComponents: LibraryComponent[];
  onSchemesChange?: (schemes: SchemeRecord[]) => void;
  onOpenLibraryComponent?: (componentCode: string) => void;
}

function renderInteractiveNodeSymbol(
  node: SchemeNode,
  isSelected: boolean,
  isConnectSource: boolean
) {
  const w = node.width || 116;
  const selRing =
    isSelected || isConnectSource ? (
      <rect
        x={node.symbol === 'busbar_block' ? -w / 2 - 6 : -66}
        y={-32}
        width={node.symbol === 'busbar_block' ? w + 12 : 132}
        height={64}
        rx={7}
        fill="none"
        stroke={isConnectSource ? '#059669' : '#2563eb'}
        strokeWidth={2}
        strokeDasharray="5 3"
      />
    ) : null;

  switch (node.symbol) {
    case 'input_source':
      return (
        <>
          {selRing}
          <rect
            x={-56}
            y={-20}
            width={112}
            height={40}
            rx={4}
            fill="#eff6ff"
            stroke="#1d4ed8"
            strokeWidth={1.8}
          />
          <line x1={0} y1={20} x2={0} y2={26} stroke="#1d4ed8" strokeWidth={2.2} />
          <circle cx={0} cy={-8} r={4} fill="#1d4ed8" />
          <text
            x={0}
            y={7}
            fontSize={10.5}
            fontWeight="bold"
            fill="#1e3a8a"
            textAnchor="middle"
          >
            {node.designation}
          </text>
        </>
      );

    case 'breaker_3p':
    case 'breaker_1p': {
      const col = node.symbol === 'breaker_3p' ? '#dc2626' : '#0f766e';
      const fill = node.symbol === 'breaker_3p' ? '#fef2f2' : '#f0fdfa';
      return (
        <>
          {selRing}
          <rect x={-26} y={-26} width={52} height={52} rx={4} fill={fill} stroke={col} strokeWidth={1.6} />
          <line x1={0} y1={-26} x2={0} y2={-11} stroke={col} strokeWidth={2} />
          <line x1={0} y1={11} x2={0} y2={26} stroke={col} strokeWidth={2} />
          <line x1={-3.5} y1={-14} x2={3.5} y2={-8} stroke={col} strokeWidth={1.8} />
          <line x1={3.5} y1={-14} x2={-3.5} y2={-8} stroke={col} strokeWidth={1.8} />
          <line x1={0} y1={11} x2={-10} y2={-9} stroke={col} strokeWidth={2.2} strokeLinecap="round" />
          {node.symbol === 'breaker_3p' && (
            <>
              <line x1={-13} y1={-3} x2={-7} y2={-1} stroke="#dc2626" strokeWidth={1.2} />
              <line x1={-13} y1={1} x2={-7} y2={3} stroke="#dc2626" strokeWidth={1.2} />
            </>
          )}
          <text x={32} y={-4} fontSize={11} fontWeight="bold" fill={col}>
            {node.designation}
          </text>
          <text x={32} y={9} fontSize={9.2} fill="#334155">
            {node.rating || ''}
          </text>
        </>
      );
    }

    case 'rcd':
      return (
        <>
          {selRing}
          <rect x={-28} y={-26} width={56} height={52} rx={4} fill="#f0fdf4" stroke="#16a34a" strokeWidth={1.6} />
          <line x1={0} y1={-26} x2={0} y2={-11} stroke="#16a34a" strokeWidth={2} />
          <line x1={0} y1={11} x2={0} y2={26} stroke="#16a34a" strokeWidth={2} />
          <line x1={0} y1={11} x2={-10} y2={-9} stroke="#16a34a" strokeWidth={2.2} />
          <ellipse cx={0} cy={4} rx={11} ry={4.5} fill="none" stroke="#15803d" strokeWidth={1.4} />
          <text x={34} y={-4} fontSize={11} fontWeight="bold" fill="#15803d">
            {node.designation}
          </text>
          <text x={34} y={9} fontSize={9.2} fill="#334155">
            {node.rating || ''}
          </text>
        </>
      );

    case 'relay_voltage':
    case 'avr_controller': {
      const col = node.symbol === 'avr_controller' ? '#7c3aed' : '#ea580c';
      const fill = node.symbol === 'avr_controller' ? '#f5f3ff' : '#fff7ed';
      return (
        <>
          {selRing}
          <rect x={-48} y={-24} width={96} height={48} rx={5} fill={fill} stroke={col} strokeWidth={1.8} />
          <text x={0} y={-4} fontSize={11} fontWeight="bold" fill={col} textAnchor="middle">
            {node.designation}
          </text>
          <text x={0} y={10} fontSize={8.8} fill="#334155" textAnchor="middle">
            {(node.rating || node.title).slice(0, 20)}
          </text>
        </>
      );
    }

    case 'contactor':
      return (
        <>
          {selRing}
          <rect x={-28} y={-24} width={56} height={48} rx={4} fill="#fffbeb" stroke="#b45309" strokeWidth={1.6} />
          <line x1={0} y1={-24} x2={0} y2={-10} stroke="#b45309" strokeWidth={2} />
          <line x1={0} y1={10} x2={0} y2={24} stroke="#b45309" strokeWidth={2} />
          <line x1={0} y1={10} x2={-9} y2={-9} stroke="#b45309" strokeWidth={2.1} />
          <rect x={-18} y={-7} width={9} height={14} fill="none" stroke="#b45309" strokeWidth={1.3} />
          <text x={34} y={-4} fontSize={11} fontWeight="bold" fill="#92400e">
            {node.designation}
          </text>
          <text x={34} y={9} fontSize={9.2} fill="#334155">
            {node.rating || ''}
          </text>
        </>
      );

    case 'busbar_block': {
      const halfW = w / 2;
      return (
        <>
          {selRing}
          <rect
            x={-halfW}
            y={-22}
            width={w}
            height={44}
            rx={4}
            fill="#fffbeb"
            stroke="#d97706"
            strokeWidth={1.5}
            strokeDasharray="5 3"
          />
          <line x1={-halfW + 12} y1={-12} x2={halfW - 12} y2={-12} stroke="#2563eb" strokeWidth={3} />
          <line x1={-halfW + 12} y1={-4} x2={halfW - 12} y2={-4} stroke="#b45309" strokeWidth={3} />
          <line x1={-halfW + 12} y1={4} x2={halfW - 12} y2={4} stroke="#1e293b" strokeWidth={3} />
          <line x1={-halfW + 12} y1={12} x2={halfW - 12} y2={12} stroke="#dc2626" strokeWidth={3} />
          <text x={-halfW + 12} y={-26} fontSize={10.5} fontWeight="bold" fill="#92400e">
            {node.designation} · {node.title}
          </text>
        </>
      );
    }

    case 'neutral_bus':
      return (
        <>
          {selRing}
          <rect x={-56} y={-18} width={112} height={36} rx={4} fill="#eff6ff" stroke="#2563eb" strokeWidth={1.6} />
          <line x1={-42} y1={-2} x2={42} y2={-2} stroke="#2563eb" strokeWidth={3.2} />
          <line x1={-42} y1={6} x2={42} y2={6} stroke="#16a34a" strokeWidth={2.4} strokeDasharray="6 3" />
          <text x={0} y={-22} fontSize={10} fontWeight="bold" fill="#1d4ed8" textAnchor="middle">
            {node.designation} (N/PE)
          </text>
        </>
      );

    case 'load_power':
    case 'load_light': {
      const col = node.symbol === 'load_light' ? '#ca8a04' : '#334155';
      return (
        <>
          {selRing}
          <rect x={-58} y={-22} width={116} height={44} rx={6} fill="#ffffff" stroke={col} strokeWidth={1.6} />
          <text x={0} y={-4} fontSize={10.5} fontWeight="bold" fill={col} textAnchor="middle">
            {node.designation}
          </text>
          <text x={0} y={10} fontSize={9} fill="#475569" textAnchor="middle">
            {node.title.slice(0, 19)}
          </text>
        </>
      );
    }

    default: {
      const blockW = node.width ? Math.min(node.width, 360) : 154;
      const half = blockW / 2;
      const styles: Record<string, { bg: string; stroke: string }> = {
        rack_cabinet: { bg: '#f1f5f9', stroke: '#1e293b' },
        switch_poe: { bg: '#e0f2fe', stroke: '#0284c7' },
        nvr_server: { bg: '#e0e7ff', stroke: '#4338ca' },
        access_controller: { bg: '#fef3c7', stroke: '#d97706' },
        fire_panel: { bg: '#fee2e2', stroke: '#dc2626' },
        ip_camera: { bg: '#f0f9ff', stroke: '#0284c7' },
        wifi_ap: { bg: '#f0fdfa', stroke: '#0d9488' },
        card_reader: { bg: '#fffbeb', stroke: '#d97706' },
        fire_sensor: { bg: '#fef2f2', stroke: '#dc2626' },
        workstation: { bg: '#f8fafc', stroke: '#475569' },
      };
      const st = styles[node.symbol] || { bg: '#f8fafc', stroke: '#334155' };
      return (
        <>
          {selRing}
          <rect x={-half} y={-26} width={blockW} height={52} rx={6} fill={st.bg} stroke={st.stroke} strokeWidth={1.8} />
          <rect x={-half} y={-26} width={6} height={52} rx={2} fill={st.stroke} />
          <text x={0} y={-6} fontSize={10.5} fontWeight="bold" fill={st.stroke} textAnchor="middle">
            {node.designation} — {node.title.slice(0, 24)}
          </text>
          <text x={0} y={11} fontSize={9} fill="#334155" textAnchor="middle">
            {node.rating || ''}
          </text>
        </>
      );
    }
  }
}

export default function SchemesWorkspace({
  initialSchemes,
  libraryComponents,
  onSchemesChange,
  onOpenLibraryComponent,
}: SchemesWorkspaceProps) {
  const [schemes, setSchemes] = useState<SchemeRecord[]>(initialSchemes);
  const [activeId, setActiveId] = useState<string>(initialSchemes[0]?.id ?? '');
  const [filterType, setFilterType] = useState<'all' | SchemeKind>('all');

  const activeSaved = useMemo(
    () => schemes.find((s) => s.id === activeId) ?? schemes[0] ?? null,
    [schemes, activeId]
  );

  const [draft, setDraft] = useState<SchemeRecord | null>(() => activeSaved);
  const [prevActiveId, setPrevActiveId] = useState<string>(activeSaved?.id ?? '');
  if ((activeSaved?.id ?? '') !== prevActiveId) {
    setPrevActiveId(activeSaved?.id ?? '');
    setDraft(activeSaved);
  }

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [connectMode, setConnectMode] = useState(false);
  const [connectFromId, setConnectFromId] = useState<string | null>(null);
  const [newLineKind, setNewLineKind] = useState<SchemeLineKind>('power_1p');

  const [zoom, setZoom] = useState(1);
  const [showGrid, setShowGrid] = useState(true);
  const [showStamp, setShowStamp] = useState(true);
  const [showLegend, setShowLegend] = useState(true);

  const [hasUnsaved, setHasUnsaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragStateRef = useRef<{ nodeId: string; offsetX: number; offsetY: number } | null>(null);
  const nextSeqRef = useRef<number>(100);

  const filteredSchemes = useMemo(() => {
    if (filterType === 'all') return schemes;
    return schemes.filter((s) => s.schemeType === filterType);
  }, [schemes, filterType]);

  const updateDraft = (updater: (prev: SchemeRecord) => SchemeRecord) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      setHasUnsaved(true);
      setSaveMsg(null);
      return next;
    });
  };

  const selectScheme = (s: SchemeRecord) => {
    setActiveId(s.id);
    setDraft(s);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setConnectMode(false);
    setConnectFromId(null);
    setHasUnsaved(false);
    setSaveMsg(null);
  };

  const handleCreateNewScheme = (kind: SchemeKind) => {
    const num = schemes.length + 1;
    let seq = nextSeqRef.current++;
    let newId = `SCH_${num}_${seq}`;
    const existing = new Set(schemes.map((s) => s.id));
    while (existing.has(newId)) {
      seq = nextSeqRef.current++;
      newId = `SCH_${num}_${seq}`;
    }
    const created: SchemeRecord = {
      id: newId,
      code: kind === 'single_line_power' ? `ЭОМ-Щ-${num}` : `СС-СХ-${num}`,
      title:
        kind === 'single_line_power'
          ? `Новый щит №${num} (Однолинейная ГОСТ в цвете)`
          : `Новая слаботочная схема №${num}`,
      schemeType: kind,
      standard:
        kind === 'single_line_power'
          ? 'ГОСТ 2.702 / ГОСТ 21.613 (цветная)'
          : 'ГОСТ 21.408 / СП 6 (цветная)',
      voltageSystem:
        kind === 'single_line_power'
          ? '3~ 400/230 В, TN-C-S'
          : 'Ethernet PoE+ · ВОЛС · RS-485',
      sheetNumber: 'Лист 1',
      designer: 'Инженер',
      nodes: [],
      edges: [],
      updatedAt: new Date().toISOString(),
    };
    setSchemes((prev) => [created, ...prev]);
    setActiveId(created.id);
    setDraft(created);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setHasUnsaved(true);
    setNewLineKind(kind === 'weak_current_structural' ? 'utp_poe' : 'power_1p');
  };

  const handleSaveScheme = async () => {
    if (!draft) return;
    setIsSaving(true);
    setSaveMsg(null);
    try {
      const res = await fetch('/api/schemes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Ошибка сохранения схемы');
      if (Array.isArray(data.schemes)) {
        setSchemes(data.schemes);
        onSchemesChange?.(data.schemes);
        const saved = (data.schemes as SchemeRecord[]).find((item) => item.id === draft.id);
        if (saved) setDraft(saved);
      }
      setHasUnsaved(false);
      setSaveMsg({ type: 'ok', text: 'Схема сохранена в library.db' });
    } catch (err) {
      setSaveMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Не удалось сохранить схему',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteScheme = async (id: string) => {
    try {
      const res = await fetch(`/api/schemes?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Ошибка удаления');
      if (Array.isArray(data.schemes)) {
        setSchemes(data.schemes);
        onSchemesChange?.(data.schemes);
        if (data.schemes[0]) {
          selectScheme(data.schemes[0]);
        } else {
          setDraft(null);
          setActiveId('');
        }
      }
    } catch (err) {
      setSaveMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Не удалось удалить схему',
      });
    }
  };

  const handleAddNodeFromPalette = (tpl: SchemePaletteTemplate) => {
    if (!draft) return;
    const count = draft.nodes.length + 1;
    let seq = nextSeqRef.current++;
    let nodeId = `node_${count}_${seq}`;
    const existing = new Set(draft.nodes.map((n) => n.id));
    while (existing.has(nodeId)) {
      seq = nextSeqRef.current++;
      nodeId = `node_${count}_${seq}`;
    }
    const newNode: SchemeNode = {
      id: nodeId,
      symbol: tpl.symbol,
      componentCode: tpl.defaultComponentCode,
      designation: `${tpl.defaultDesignation}${count}`,
      title: tpl.defaultTitle,
      rating: tpl.defaultRating,
      x: 220 + ((count * 70) % 680),
      y: 160 + ((count * 60) % 440),
      width: tpl.symbol === 'busbar_block' ? 520 : undefined,
    };
    updateDraft((prev) => ({
      ...prev,
      nodes: [...prev.nodes, newNode],
    }));
    setSelectedNodeId(newNode.id);
    setSelectedEdgeId(null);
  };

  const handleExportSvg = () => {
    if (!draft) return;
    const markup = buildSchemeSvgMarkup(draft, { showStamp, showLegend });
    const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${draft.code.replace(/[^a-zA-Z0-9а-яА-Я_.-]/g, '_')}_gost_color.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    if (!draft) return;
    const blob = new Blob([JSON.stringify(draft, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${draft.code.replace(/[^a-zA-Z0-9а-яА-Я_.-]/g, '_')}.scheme.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const svgClientToCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
    return {
      x: ((clientX - rect.left) / rect.width) * 1120,
      y: ((clientY - rect.top) / rect.height) * 820,
    };
  };

  const handleNodePointerDown = (e: React.PointerEvent, node: SchemeNode) => {
    e.stopPropagation();

    if (connectMode) {
      if (!connectFromId) {
        setConnectFromId(node.id);
        setSelectedNodeId(node.id);
        setSelectedEdgeId(null);
      } else if (connectFromId === node.id) {
        setConnectFromId(null);
      } else {
        let seq = nextSeqRef.current++;
        let edgeId = `edge_${draft ? draft.edges.length + 1 : 1}_${seq}`;
        const existing = new Set(draft?.edges.map((ed) => ed.id) ?? []);
        while (existing.has(edgeId)) {
          seq = nextSeqRef.current++;
          edgeId = `edge_${draft ? draft.edges.length + 1 : 1}_${seq}`;
        }
        const newEdge: SchemeEdge = {
          id: edgeId,
          fromNodeId: connectFromId,
          toNodeId: node.id,
          lineKind: newLineKind,
          label:
            SCHEME_LINE_META[newLineKind].category === 'weak'
              ? SCHEME_LINE_META[newLineKind].shortLabel
              : 'ВВГнг(А)-LS 3×2,5',
        };
        updateDraft((prev) => ({
          ...prev,
          edges: [...prev.edges, newEdge],
        }));
        setConnectFromId(null);
        setConnectMode(false);
        setSelectedEdgeId(newEdge.id);
        setSelectedNodeId(null);
      }
      return;
    }

    setSelectedNodeId(node.id);
    setSelectedEdgeId(null);
    const pt = svgClientToCoords(e.clientX, e.clientY);
    dragStateRef.current = {
      nodeId: node.id,
      offsetX: node.x - pt.x,
      offsetY: node.y - pt.y,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent) => {
    const drag = dragStateRef.current;
    if (!drag || !draft) return;
    const pt = svgClientToCoords(e.clientX, e.clientY);
    const rawX = pt.x + drag.offsetX;
    const rawY = pt.y + drag.offsetY;
    const snappedX = showGrid ? Math.round(rawX / 10) * 10 : Math.round(rawX);
    const snappedY = showGrid ? Math.round(rawY / 10) * 10 : Math.round(rawY);
    const clampedX = Math.max(60, Math.min(1060, snappedX));
    const clampedY = Math.max(50, Math.min(760, snappedY));

    updateDraft((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) =>
        n.id === drag.nodeId ? { ...n, x: clampedX, y: clampedY } : n
      ),
    }));
  };

  const handleCanvasPointerUp = () => {
    dragStateRef.current = null;
  };

  const selectedNode = useMemo(
    () => draft?.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [draft, selectedNodeId]
  );

  const selectedEdge = useMemo(
    () => draft?.edges.find((e) => e.id === selectedEdgeId) ?? null,
    [draft, selectedEdgeId]
  );

  const nodeMap = useMemo(
    () => new Map((draft?.nodes ?? []).map((n) => [n.id, n])),
    [draft]
  );

  const usedLineKinds = useMemo(
    () => Array.from(new Set((draft?.edges ?? []).map((e) => e.lineKind))),
    [draft]
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden bg-slate-50">
      {/* Левая колонка: список схем из library.db */}
      <aside className="w-full lg:w-[280px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col max-h-[34vh] lg:max-h-full">
        <div className="px-4 py-3 border-b border-slate-200 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Схемы в library.db ({schemes.length})
            </h2>
          </div>
          <div className="grid grid-cols-3 gap-1 p-0.5 bg-slate-100 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => setFilterType('all')}
              className={`py-1 text-[11px] font-semibold rounded-md cursor-pointer transition-colors ${
                filterType === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Все
            </button>
            <button
              type="button"
              onClick={() => setFilterType('single_line_power')}
              className={`py-1 text-[11px] font-semibold rounded-md cursor-pointer transition-colors ${
                filterType === 'single_line_power'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              Щиты 1-л
            </button>
            <button
              type="button"
              onClick={() => setFilterType('weak_current_structural')}
              className={`py-1 text-[11px] font-semibold rounded-md cursor-pointer transition-colors ${
                filterType === 'weak_current_structural'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              Слаботоч.
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filteredSchemes.map((s) => {
            const isActive = s.id === draft?.id;
            const isWeak = s.schemeType === 'weak_current_structural';
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => selectScheme(s)}
                className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-blue-50/90 border-blue-200 text-blue-950'
                    : 'bg-white border-transparent hover:bg-slate-100/80 text-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="flex items-center gap-1.5 font-mono text-xs font-bold text-slate-900 truncate">
                    {isWeak ? (
                      <Network className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                    ) : (
                      <Zap className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    )}
                    <span className="truncate">{s.code}</span>
                  </span>
                  <span className="text-[10px] font-mono text-slate-400 tabular-nums shrink-0">
                    {s.nodes.length} узл.
                  </span>
                </div>
                <p className="text-xs font-medium text-slate-700 mt-0.5 line-clamp-2">
                  {s.title}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5 truncate">{s.voltageSystem}</p>
              </button>
            );
          })}
        </div>

        <div className="p-2.5 border-t border-slate-200 bg-slate-50 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => handleCreateNewScheme('single_line_power')}
            className="flex items-center justify-center gap-1 px-2 py-2 rounded-lg text-[11px] font-semibold bg-white border border-slate-200 hover:bg-slate-100 text-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-blue-600" />
            <span>Щит (1-лин.)</span>
          </button>
          <button
            type="button"
            onClick={() => handleCreateNewScheme('weak_current_structural')}
            className="flex items-center justify-center gap-1 px-2 py-2 rounded-lg text-[11px] font-semibold bg-white border border-slate-200 hover:bg-slate-100 text-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-sky-600" />
            <span>Слаботоч.</span>
          </button>
        </div>
      </aside>

      {/* Центр: цветной чертёж ГОСТ ЕСКД + верхний тулбар */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
        {draft ? (
          <>
            {/* Тулбар редактора схемы */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-white border-b border-slate-200 shrink-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleSaveScheme}
                  disabled={isSaving}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    hasUnsaved
                      ? 'bg-blue-600 hover:bg-blue-700 text-white'
                      : 'bg-slate-900 hover:bg-slate-800 text-white'
                  }`}
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSaving ? 'Сохранение...' : hasUnsaved ? 'Сохранить в DB *' : 'Сохранено в DB'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setConnectMode((v) => !v);
                    setConnectFromId(null);
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                    connectMode
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>
                    {connectMode
                      ? connectFromId
                        ? 'Выберите 2-й узел...'
                        : 'Выберите 1-й узел...'
                      : 'Соединить линией'}
                  </span>
                </button>

                {connectMode && (
                  <select
                    value={newLineKind}
                    onChange={(e) => setNewLineKind(e.target.value as SchemeLineKind)}
                    className="px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  >
                    {Object.entries(SCHEME_LINE_META).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => setShowGrid((v) => !v)}
                  title="Сетка привязки 10 мм"
                  className={`p-1.5 rounded-lg border cursor-pointer ${
                    showGrid
                      ? 'bg-blue-50 border-blue-200 text-blue-700'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  <Grid3X3 className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setShowLegend((v) => !v)}
                  title="Легенда цветов ГОСТ"
                  className={`p-1.5 rounded-lg border cursor-pointer ${
                    showLegend
                      ? 'bg-blue-50 border-blue-200 text-blue-700'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  <Palette className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setShowStamp((v) => !v)}
                  title="Штамп ГОСТ (Основная надпись)"
                  className={`p-1.5 rounded-lg border cursor-pointer ${
                    showStamp
                      ? 'bg-blue-50 border-blue-200 text-blue-700'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  <Stamp className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {saveMsg && (
                  <span
                    className={`flex items-center gap-1 text-xs font-medium ${
                      saveMsg.type === 'ok' ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {saveMsg.type === 'ok' ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5" />
                    )}
                    <span>{saveMsg.text}</span>
                  </span>
                )}

                <div className="flex items-center gap-0.5 px-1 py-0.5 bg-slate-100 rounded-lg border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.55, +(z - 0.15).toFixed(2)))}
                    className="p-1 text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[11px] font-mono tabular-nums px-1 text-slate-700">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(2.0, +(z + 0.15).toFixed(2)))}
                    className="p-1 text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom(1)}
                    className="p-1 text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleExportSvg}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 hover:bg-slate-100 text-slate-800 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-blue-600" />
                  <span>SVG (ГОСТ в цвете)</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportJson}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 hover:bg-slate-100 text-slate-800 cursor-pointer whitespace-nowrap"
                >
                  <FileCode2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>JSON</span>
                </button>
              </div>
            </div>

            {/* Область чертежа */}
            <div
              className="flex-1 overflow-auto bg-slate-200/70 p-4 flex items-start justify-center select-none"
              onClick={() => {
                setSelectedNodeId(null);
                setSelectedEdgeId(null);
              }}
            >
              <div
                style={{ width: `${Math.round(1120 * zoom)}px` }}
                className="bg-white shadow-lg border border-slate-300 shrink-0"
              >
                <svg
                  ref={svgRef}
                  viewBox="0 0 1120 820"
                  className="w-full h-auto block font-sans"
                  onPointerMove={handleCanvasPointerMove}
                  onPointerUp={handleCanvasPointerUp}
                  onPointerLeave={handleCanvasPointerUp}
                >
                  <defs>
                    <pattern id="gostGrid10" width="20" height="20" patternUnits="userSpaceOnUse">
                      <path
                        d="M 20 0 L 0 0 0 20"
                        fill="none"
                        stroke="#e2e8f0"
                        strokeWidth="0.7"
                      />
                    </pattern>
                  </defs>

                  <rect x={0} y={0} width={1120} height={820} fill="#ffffff" />
                  {showGrid && <rect x={14} y={14} width={1092} height={792} fill="url(#gostGrid10)" />}

                  {/* Внешняя рамка чертежа ГОСТ */}
                  <rect x={14} y={14} width={1092} height={792} fill="none" stroke="#0f172a" strokeWidth={1.6} />

                  {/* Цветные соединительные линии (ортогональная трассировка) */}
                  {draft.edges.map((edge) => {
                    const from = nodeMap.get(edge.fromNodeId);
                    const to = nodeMap.get(edge.toNodeId);
                    if (!from || !to) return null;
                    const meta = SCHEME_LINE_META[edge.lineKind] || SCHEME_LINE_META.power_1p;
                    const x1 = from.x;
                    const y1 = from.y + 22;
                    const x2 = to.x;
                    const y2 = to.y - 24;
                    const midY = Math.round((y1 + y2) / 2);
                    const d =
                      Math.abs(x1 - x2) < 4
                        ? `M ${x1},${y1} L ${x2},${y2}`
                        : `M ${x1},${y1} L ${x1},${midY} L ${x2},${midY} L ${x2},${y2}`;
                    const isEdgeSelected = edge.id === selectedEdgeId;
                    const infoText = [edge.label, edge.loadKw, edge.currentA]
                      .filter(Boolean)
                      .join(' · ');
                    const tickX = Math.abs(x1 - x2) < 4 ? x1 : x2;
                    const tickY = (midY + y2) / 2;

                    return (
                      <g
                        key={edge.id}
                        className="cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedEdgeId(edge.id);
                          setSelectedNodeId(null);
                        }}
                      >
                        {/* Невидимая широкая зона клика */}
                        <path d={d} fill="none" stroke="transparent" strokeWidth={14} />
                        {isEdgeSelected && (
                          <path d={d} fill="none" stroke="#93c5fd" strokeWidth={meta.strokeWidth + 6} />
                        )}
                        <path
                          d={d}
                          fill="none"
                          stroke={meta.color}
                          strokeWidth={meta.strokeWidth}
                          strokeDasharray={meta.dashArray}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        {meta.phaseTicks > 0 &&
                          Array.from({ length: meta.phaseTicks }).map((_, idx) => {
                            const offset = (idx - (meta.phaseTicks - 1) / 2) * 4;
                            return (
                              <line
                                key={idx}
                                x1={tickX - 5}
                                y1={tickY + offset + 3}
                                x2={tickX + 5}
                                y2={tickY + offset - 3}
                                stroke={meta.color}
                                strokeWidth={1.3}
                              />
                            );
                          })}
                        {infoText && (
                          <text
                            x={Math.round((x1 + x2) / 2) + 8}
                            y={midY - 5}
                            fontSize={8.5}
                            fontWeight={600}
                            fill={meta.color}
                          >
                            {infoText}
                          </text>
                        )}
                      </g>
                    );
                  })}

                  {/* Аппараты и блоки на схеме */}
                  {draft.nodes.map((node) => (
                    <g
                      key={node.id}
                      transform={`translate(${node.x}, ${node.y})`}
                      className={connectMode ? 'cursor-crosshair' : 'cursor-move'}
                      onPointerDown={(e) => handleNodePointerDown(e, node)}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {renderInteractiveNodeSymbol(
                        node,
                        node.id === selectedNodeId,
                        node.id === connectFromId
                      )}
                    </g>
                  ))}

                  {/* Легенда условных цветов ГОСТ */}
                  {showLegend && usedLineKinds.length > 0 && (
                    <g transform="translate(26, 22)" className="pointer-events-none">
                      <rect
                        x={0}
                        y={0}
                        width={238}
                        height={22 + usedLineKinds.length * 16}
                        rx={4}
                        fill="#ffffff"
                        fillOpacity={0.94}
                        stroke="#cbd5e1"
                        strokeWidth={1}
                      />
                      <text x={10} y={14} fontSize={9.2} fontWeight="bold" fill="#0f172a">
                        УСЛОВНЫЕ ЦВЕТА ЛИНИЙ (ГОСТ)
                      </text>
                      {usedLineKinds.map((kind, idx) => {
                        const m = SCHEME_LINE_META[kind];
                        const ly = 28 + idx * 16;
                        return (
                          <g key={kind}>
                            <line
                              x1={10}
                              y1={ly}
                              x2={34}
                              y2={ly}
                              stroke={m.color}
                              strokeWidth={m.strokeWidth}
                              strokeDasharray={m.dashArray}
                            />
                            <text x={42} y={ly + 3} fontSize={8.5} fill="#334155">
                              {m.label}
                            </text>
                          </g>
                        );
                      })}
                    </g>
                  )}

                  {/* Основная надпись (Штамп ГОСТ ЕСКД / СПДС) */}
                  {showStamp && (
                    <g transform="translate(690, 734)" className="pointer-events-none">
                      <rect x={0} y={0} width={410} height={66} fill="#ffffff" stroke="#0f172a" strokeWidth={1.4} />
                      <line x1={0} y1={22} x2={410} y2={22} stroke="#0f172a" strokeWidth={0.9} />
                      <line x1={0} y1={44} x2={410} y2={44} stroke="#0f172a" strokeWidth={0.9} />
                      <line x1={120} y1={0} x2={120} y2={66} stroke="#0f172a" strokeWidth={0.9} />
                      <line x1={335} y1={22} x2={335} y2={66} stroke="#0f172a" strokeWidth={0.9} />
                      <text x={8} y={15} fontSize={10} fontWeight="bold" fill="#0f172a">
                        {draft.code}
                      </text>
                      <text x={128} y={15} fontSize={10} fontWeight="bold" fill="#1e293b">
                        {draft.title.slice(0, 38)}
                      </text>
                      <text x={8} y={37} fontSize={8.5} fill="#475569">
                        Разраб.: {draft.designer}
                      </text>
                      <text x={128} y={37} fontSize={8.5} fill="#334155">
                        {draft.standard}
                      </text>
                      <text x={372} y={37} fontSize={9} fontWeight="bold" fill="#0f172a" textAnchor="middle">
                        {draft.sheetNumber}
                      </text>
                      <text x={8} y={58} fontSize={8.5} fill="#475569">
                        Система:
                      </text>
                      <text x={128} y={58} fontSize={9} fontWeight={600} fill="#1d4ed8">
                        {draft.voltageSystem}
                      </text>
                      <text x={372} y={58} fontSize={8.5} fill="#475569" textAnchor="middle">
                        ЕСКД
                      </text>
                    </g>
                  )}
                </svg>
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <p className="text-sm font-bold text-slate-800">Нет выбранной схемы</p>
            <p className="text-xs text-slate-500 mt-1">
              Создайте новую однолинейную или слаботочную схему в панели слева.
            </p>
          </div>
        )}
      </div>

      {/* Правая панель: свойства схемы / узла / линии и палитра элементов */}
      {draft && (
        <aside className="w-full lg:w-[310px] shrink-0 bg-white border-t lg:border-t-0 lg:border-l border-slate-200 flex flex-col max-h-[38vh] lg:max-h-full overflow-hidden">
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* Свойства выбранного узла */}
            {selectedNode ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-blue-700">
                    Элемент схемы
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      updateDraft((prev) => ({
                        ...prev,
                        nodes: prev.nodes.filter((n) => n.id !== selectedNode.id),
                        edges: prev.edges.filter(
                          (e) =>
                            e.fromNodeId !== selectedNode.id && e.toNodeId !== selectedNode.id
                        ),
                      }));
                      setSelectedNodeId(null);
                    }}
                    className="flex items-center gap-1 text-[11px] font-semibold text-red-600 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Удалить</span>
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Позиция (ГОСТ)
                  </label>
                  <input
                    type="text"
                    value={selectedNode.designation}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        nodes: prev.nodes.map((n) =>
                          n.id === selectedNode.id ? { ...n, designation: e.target.value } : n
                        ),
                      }))
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Наименование
                  </label>
                  <input
                    type="text"
                    value={selectedNode.title}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        nodes: prev.nodes.map((n) =>
                          n.id === selectedNode.id ? { ...n, title: e.target.value } : n
                        ),
                      }))
                    }
                    className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Номинал / параметры
                  </label>
                  <input
                    type="text"
                    value={selectedNode.rating || ''}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        nodes: prev.nodes.map((n) =>
                          n.id === selectedNode.id ? { ...n, rating: e.target.value } : n
                        ),
                      }))
                    }
                    className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Аппарат из library.db
                  </label>
                  <div className="flex gap-1.5">
                    <select
                      value={selectedNode.componentCode || ''}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          nodes: prev.nodes.map((n) =>
                            n.id === selectedNode.id
                              ? { ...n, componentCode: e.target.value || undefined }
                              : n
                          ),
                        }))
                      }
                      className="flex-1 min-w-0 px-2 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                    >
                      <option value="">— Без привязки —</option>
                      {libraryComponents.map((c) => (
                        <option key={c.id} value={c.code}>
                          {c.code}
                        </option>
                      ))}
                    </select>
                    {selectedNode.componentCode && onOpenLibraryComponent && (
                      <button
                        type="button"
                        onClick={() => onOpenLibraryComponent(selectedNode.componentCode!)}
                        title="Открыть компонент в 2D/3D каталоге"
                        className="p-1.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 hover:bg-blue-100 cursor-pointer shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : selectedEdge ? (
              /* Свойства выбранной линии */
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-blue-700">
                    Линия / Кабель
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      updateDraft((prev) => ({
                        ...prev,
                        edges: prev.edges.filter((e) => e.id !== selectedEdge.id),
                      }));
                      setSelectedEdgeId(null);
                    }}
                    className="flex items-center gap-1 text-[11px] font-semibold text-red-600 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Удалить</span>
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Тип линии и цвет ГОСТ
                  </label>
                  <select
                    value={selectedEdge.lineKind}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        edges: prev.edges.map((ed) =>
                          ed.id === selectedEdge.id
                            ? { ...ed, lineKind: e.target.value as SchemeLineKind }
                            : ed
                        ),
                      }))
                    }
                    className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  >
                    {Object.entries(SCHEME_LINE_META).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Марка кабеля / линия
                  </label>
                  <input
                    type="text"
                    value={selectedEdge.label || ''}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        edges: prev.edges.map((ed) =>
                          ed.id === selectedEdge.id ? { ...ed, label: e.target.value } : ed
                        ),
                      }))
                    }
                    className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Мощность (кВт)
                    </label>
                    <input
                      type="text"
                      value={selectedEdge.loadKw || ''}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          edges: prev.edges.map((ed) =>
                            ed.id === selectedEdge.id ? { ...ed, loadKw: e.target.value } : ed
                          ),
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Ток (А)
                    </label>
                    <input
                      type="text"
                      value={selectedEdge.currentA || ''}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          edges: prev.edges.map((ed) =>
                            ed.id === selectedEdge.id ? { ...ed, currentA: e.target.value } : ed
                          ),
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>
            ) : (
              /* Параметры самой схемы (для штампа ГОСТ) */
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Параметры штампа ГОСТ
                  </h3>
                  {schemes.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteScheme(draft.id)}
                      className="text-[11px] font-semibold text-red-600 hover:text-red-700 cursor-pointer"
                    >
                      Удалить схему
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Шифр
                    </label>
                    <input
                      type="text"
                      value={draft.code}
                      onChange={(e) => updateDraft((p) => ({ ...p, code: e.target.value }))}
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Лист
                    </label>
                    <input
                      type="text"
                      value={draft.sheetNumber}
                      onChange={(e) =>
                        updateDraft((p) => ({ ...p, sheetNumber: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Наименование схемы
                  </label>
                  <input
                    type="text"
                    value={draft.title}
                    onChange={(e) => updateDraft((p) => ({ ...p, title: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Сеть / подсистемы
                  </label>
                  <input
                    type="text"
                    value={draft.voltageSystem}
                    onChange={(e) =>
                      updateDraft((p) => ({ ...p, voltageSystem: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
            )}

            {/* Палитра добавления элементов на схему */}
            <div className="pt-3 border-t border-slate-200 space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Добавить элемент на схему
              </h4>
              <div className="grid grid-cols-2 gap-1.5">
                {SCHEME_SYMBOL_PALETTE.filter((tpl) =>
                  draft.schemeType === 'weak_current_structural'
                    ? tpl.category === 'weak'
                    : tpl.category === 'power'
                ).map((tpl) => (
                  <button
                    key={tpl.symbol}
                    type="button"
                    onClick={() => handleAddNodeFromPalette(tpl)}
                    className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-white hover:border-blue-300 text-left text-[11px] font-medium text-slate-800 transition-colors cursor-pointer"
                  >
                    <span
                      className="w-2 h-2 rounded-xs shrink-0"
                      style={{ backgroundColor: tpl.color }}
                    />
                    <span className="truncate">{tpl.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
