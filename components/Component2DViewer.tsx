'use client';

import React, { useMemo, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, Maximize2, Grid, Ruler, Magnet, X } from 'lucide-react';
import type {
  ComponentConnector,
  ConnectorSide2D,
  LibraryComponent,
} from '@/lib/library-types';
import { CONNECTOR_ROLE_META, isPipeConnector } from '@/lib/connectors-utils';

import type { PickedSceneElement } from '@/lib/ai-copilot-types';

interface Component2DViewerProps {
  component: LibraryComponent;
  showConnectors?: boolean;
  connectors?: ComponentConnector[];
  selectedConnectorId?: string | null;
  hoveredConnectorId?: string | null;
  onSelectConnector?: (id: string) => void;
  onHoverConnector?: (id: string | null) => void;
  onUpdateConnector2D?: (
    id: string,
    next2d: { x: number; y: number; side?: ConnectorSide2D }
  ) => void;
  pickMode2D?: boolean;
  onPickPlace2D?: (coords: { x: number; y: number; side: ConnectorSide2D }) => void;
  onCancelPickMode2D?: () => void;
  aiPickMode?: boolean;
  pickedElements?: PickedSceneElement[];
  onPickElementForAi?: (picked: PickedSceneElement) => void;
  onCancelAiPickMode?: () => void;
}

function extractSvgViewport(svgContent: string): {
  widthMm: number;
  heightMm: number;
  normalizedSvg: string;
} {
  const vbMatch = svgContent.match(
    /viewBox=["']([\d.\-]+)\s+([\d.\-]+)\s+([\d.]+)\s+([\d.]+)["']/i
  );
  const wMatch = svgContent.match(/\bwidth=["']([\d.]+)\s*(mm)?["']/i);
  const hMatch = svgContent.match(/\bheight=["']([\d.]+)\s*(mm)?["']/i);

  const widthMm = wMatch ? parseFloat(wMatch[1]) : vbMatch ? parseFloat(vbMatch[3]) : 89;
  const heightMm = hMatch ? parseFloat(hMatch[1]) : vbMatch ? parseFloat(vbMatch[4]) : 85;

  let normalizedSvg = svgContent;
  if (!vbMatch) {
    normalizedSvg = normalizedSvg.replace(
      /<svg\b/i,
      `<svg viewBox="0 0 ${widthMm} ${heightMm}"`
    );
  }
  normalizedSvg = normalizedSvg
    .replace(/\bwidth=["'][^"']*["']/i, 'width="100%"')
    .replace(/\bheight=["'][^"']*["']/i, 'height="100%"');

  return { widthMm, heightMm, normalizedSvg };
}

function inferNearestEdge(
  x: number,
  y: number,
  w: number,
  h: number
): ConnectorSide2D {
  const dists: { side: ConnectorSide2D; d: number }[] = [
    { side: 'top', d: Math.abs(y) },
    { side: 'bottom', d: Math.abs(h - y) },
    { side: 'left', d: Math.abs(x) },
    { side: 'right', d: Math.abs(w - x) },
  ];
  dists.sort((a, b) => a.d - b.d);
  return dists[0].side;
}

function snapToNearestEdgeIfClose(
  x: number,
  y: number,
  w: number,
  h: number,
  thresholdMm = 2.5
): { x: number; y: number; snappedSide?: ConnectorSide2D } {
  const dists: { side: ConnectorSide2D; d: number }[] = [
    { side: 'top', d: Math.abs(y) },
    { side: 'bottom', d: Math.abs(h - y) },
    { side: 'left', d: Math.abs(x) },
    { side: 'right', d: Math.abs(w - x) },
  ];
  dists.sort((a, b) => a.d - b.d);
  const nearest = dists[0];
  if (nearest.d > thresholdMm) {
    return { x, y };
  }
  switch (nearest.side) {
    case 'top':
      return { x, y: 0, snappedSide: 'top' };
    case 'bottom':
      return { x, y: Math.round(h * 100) / 100, snappedSide: 'bottom' };
    case 'left':
      return { x: 0, y, snappedSide: 'left' };
    case 'right':
      return { x: Math.round(w * 100) / 100, y, snappedSide: 'right' };
  }
}

export default function Component2DViewer({
  component,
  showConnectors = false,
  connectors = [],
  selectedConnectorId = null,
  hoveredConnectorId = null,
  onSelectConnector,
  onHoverConnector,
  onUpdateConnector2D,
  pickMode2D = false,
  onPickPlace2D,
  onCancelPickMode2D,
  aiPickMode = false,
  pickedElements = [],
  onPickElementForAi,
  onCancelAiPickMode,
}: Component2DViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgBodyRef = useRef<HTMLDivElement>(null);
  const svgOverlayRef = useRef<SVGSVGElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDraggingCanvas, setIsDraggingCanvas] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 });

  const [draggingPinId, setDraggingPinId] = useState<string | null>(null);
  const pinDragStartRef = useRef({
    clientX: 0,
    clientY: 0,
    startX: 0,
    startY: 0,
  });

  const [showGrid, setShowGrid] = useState(true);
  const [showDimensions, setShowDimensions] = useState(true);
  const [magneticEdgeSnap, setMagneticEdgeSnap] = useState(true);
  const [cursorMm, setCursorMm] = useState<{ x: number; y: number } | null>(null);

  const svgInfo = useMemo(() => {
    if (!component.svgContent) return null;
    return extractSvgViewport(component.svgContent);
  }, [component.svgContent]);

  // Сброс панорамирования при смене компонента
  const [prevCompId, setPrevCompId] = useState(component.id);
  if (prevCompId !== component.id) {
    setPrevCompId(component.id);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setCursorMm(null);
  }

  const pxPerMm = 4.2;

  const clientToMm = (clientX: number, clientY: number) => {
    const svgEl = svgOverlayRef.current;
    if (!svgEl || !svgInfo) return null;
    const rect = svgEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const relX = (clientX - rect.left) / rect.width;
    const relY = (clientY - rect.top) / rect.height;
    return {
      x: Math.round(relX * svgInfo.widthMm * 10) / 10,
      y: Math.round(relY * svgInfo.heightMm * 10) / 10,
    };
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setZoom((z) => Math.min(6, Math.max(0.35, +(z * factor).toFixed(2))));
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (pickMode2D && showConnectors && svgInfo && onPickPlace2D) {
      const mm = clientToMm(e.clientX, e.clientY);
      if (mm) {
        let clampedX = Math.max(0, Math.min(svgInfo.widthMm, mm.x));
        let clampedY = Math.max(0, Math.min(svgInfo.heightMm, mm.y));
        if (magneticEdgeSnap && !e.altKey) {
          const snapped = snapToNearestEdgeIfClose(
            clampedX,
            clampedY,
            svgInfo.widthMm,
            svgInfo.heightMm,
            3.0
          );
          clampedX = snapped.x;
          clampedY = snapped.y;
        }
        const side = inferNearestEdge(clampedX, clampedY, svgInfo.widthMm, svgInfo.heightMm);
        onPickPlace2D({ x: clampedX, y: clampedY, side });
        return;
      }
    }

    setIsDraggingCanvas(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (showConnectors && svgInfo) {
      const mm = clientToMm(e.clientX, e.clientY);
      if (mm) {
        setCursorMm({
          x: Math.max(0, Math.min(svgInfo.widthMm, mm.x)),
          y: Math.max(0, Math.min(svgInfo.heightMm, mm.y)),
        });
      }
    }

    if (draggingPinId && onUpdateConnector2D && svgInfo) {
      const dxPx = e.clientX - pinDragStartRef.current.clientX;
      const dyPx = e.clientY - pinDragStartRef.current.clientY;
      const scale = pxPerMm * zoom;
      const snap = e.shiftKey ? 0.1 : e.ctrlKey || e.metaKey ? 1.0 : 0.5;
      const rawX = pinDragStartRef.current.startX + dxPx / scale;
      const rawY = pinDragStartRef.current.startY + dyPx / scale;
      const steppedX = Math.round(rawX / snap) * snap;
      const steppedY = Math.round(rawY / snap) * snap;
      let clampedX = Math.max(0, Math.min(svgInfo.widthMm, +(steppedX.toFixed(2))));
      let clampedY = Math.max(0, Math.min(svgInfo.heightMm, +(steppedY.toFixed(2))));
      let snappedSide: ConnectorSide2D | undefined;

      if (magneticEdgeSnap && !e.altKey) {
        const edge = snapToNearestEdgeIfClose(
          clampedX,
          clampedY,
          svgInfo.widthMm,
          svgInfo.heightMm,
          2.2
        );
        clampedX = edge.x;
        clampedY = edge.y;
        snappedSide = edge.snappedSide;
      }

      onUpdateConnector2D(draggingPinId, {
        x: clampedX,
        y: clampedY,
        side: snappedSide,
      });
      return;
    }

    if (!isDraggingCanvas) return;
    setPan({
      x: dragStartRef.current.panX + (e.clientX - dragStartRef.current.x),
      y: dragStartRef.current.panY + (e.clientY - dragStartRef.current.y),
    });
  };

  const emitAiConnectorPick = (c: ComponentConnector) => {
    if (!aiPickMode || !onPickElementForAi) return;
    const connKind: 'electrical' | 'pipe' =
      c.connectorKind ?? (isPipeConnector(c) ? 'pipe' : 'electrical');
    onPickElementForAi({
      kind: 'connector',
      id: `conn:${c.id}`,
      componentId: component.id,
      connectorId: c.id,
      label: c.label,
      role: c.role,
      connectorKind: connKind,
      inwardOffsetMm: c.inwardOffsetMm,
      pos2d: { x: c.pos2d.x, y: c.pos2d.y, side: c.pos2d.side },
      pos3d: { x: c.pos3d.x, y: c.pos3d.y, z: c.pos3d.z, side: c.pos3d.side },
      summary: `Порт ${c.label} (${c.role}), 2D(${c.pos2d.x}, ${c.pos2d.y}) мм [${c.pos2d.side}]${
        c.inwardOffsetMm !== undefined ? `, inwardOffset=${c.inwardOffsetMm} мм` : ''
      }`,
    });
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    const moved = Math.hypot(
      e.clientX - dragStartRef.current.x,
      e.clientY - dragStartRef.current.y
    );
    const wasDraggingPin = Boolean(draggingPinId);
    setIsDraggingCanvas(false);
    setDraggingPinId(null);

    if (aiPickMode && !pickMode2D && !wasDraggingPin && moved <= 5 && onPickElementForAi) {
      const target = e.target as Element | null;
      const bodyHost = svgBodyRef.current;
      const innerSvg = bodyHost?.querySelector('svg');
      if (target && bodyHost && innerSvg && bodyHost.contains(target)) {
        const pickedEl = target.closest(
          'rect,circle,ellipse,line,polygon,polyline,path,text'
        );
        if (pickedEl && innerSvg.contains(pickedEl)) {
          const allPrimitives = Array.from(
            innerSvg.querySelectorAll('rect,circle,ellipse,line,polygon,polyline,path,text')
          );
          const elementIndex = Math.max(0, allPrimitives.indexOf(pickedEl));
          const tagName = pickedEl.tagName.toLowerCase();
          const svgElementId = pickedEl.getAttribute('id') || undefined;
          const stroke = pickedEl.getAttribute('stroke') || undefined;
          const fill = pickedEl.getAttribute('fill') || undefined;
          const textSnippet = pickedEl.textContent?.trim().slice(0, 60) || undefined;

          let bboxMm = { x: 0, y: 0, width: 4, height: 4 };
          try {
            const box = (pickedEl as SVGGraphicsElement).getBBox();
            bboxMm = {
              x: +box.x.toFixed(2),
              y: +box.y.toFixed(2),
              width: +Math.max(0.5, box.width).toFixed(2),
              height: +Math.max(0.5, box.height).toFixed(2),
            };
          } catch {
            // fallback if getBBox unavailable
          }

          const outerSvgSnippet = pickedEl.outerHTML.slice(0, 320);
          onPickElementForAi({
            kind: '2d_element',
            id: `2d:${component.id}:${elementIndex}`,
            componentId: component.id,
            elementIndex,
            tagName,
            svgElementId,
            bboxMm,
            stroke,
            fill,
            textSnippet,
            outerSvgSnippet,
            summary: `2D <${tagName}> #${elementIndex}${
              svgElementId ? ` id="${svgElementId}"` : ''
            }${textSnippet ? ` «${textSnippet}»` : ''}, X:${bboxMm.x} Y:${bboxMm.y} (${bboxMm.width}×${bboxMm.height} мм)`,
          });
        }
      }
    }
  };

  if (!svgInfo) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-slate-50 text-slate-500 p-6">
        <p className="text-sm font-semibold text-slate-700">2D SVG-чертёж отсутствует</p>
        <p className="text-xs text-slate-500 mt-1 text-center max-w-sm">
          Поместите файл <span className="font-mono text-slate-700">2d.svg</span> в папку{' '}
          <span className="font-mono text-slate-700">{component.relativePath}</span>, чтобы включить 2D-визуализацию.
        </p>
      </div>
    );
  }

  const baseW = svgInfo.widthMm * pxPerMm;
  const baseH = svgInfo.heightMm * pxPerMm;
  const displayWidthMm = component.meta.dimensionsMm?.width ?? svgInfo.widthMm;
  const displayHeightMm = component.meta.dimensionsMm?.height ?? svgInfo.heightMm;

  return (
    <div className="relative w-full h-full overflow-hidden select-none bg-white">
      {/* Поле чертежа */}
      <div
        ref={containerRef}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          setIsDraggingCanvas(false);
          setDraggingPinId(null);
          setCursorMm(null);
        }}
        className={`w-full h-full flex items-center justify-center ${
          showGrid ? 'cad-grid-bg' : 'bg-slate-50'
        } ${
          (pickMode2D && showConnectors) || aiPickMode
            ? 'cursor-crosshair'
            : draggingPinId
            ? 'cursor-move'
            : isDraggingCanvas
            ? 'cursor-grabbing'
            : 'cursor-grab'
        }`}
      >
        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
            transition:
              isDraggingCanvas || draggingPinId
                ? 'none'
                : 'transform 120ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
          className="relative flex items-center justify-center"
        >
          {/* Размерная рамка по ГОСТ/CAD */}
          {showDimensions && (
            <>
              {/* Верхний размер ширины */}
              <div
                style={{ width: `${baseW}px`, top: showConnectors ? '-44px' : '-28px' }}
                className="absolute left-0 flex items-center justify-center pointer-events-none"
              >
                <div className="w-full h-px bg-red-500/80 relative flex items-center justify-center">
                  <span className="absolute left-0 -top-1.5 w-px h-3 bg-red-500/80" />
                  <span className="absolute right-0 -top-1.5 w-px h-3 bg-red-500/80" />
                  <span className="px-1.5 py-0.5 bg-white/95 border border-red-200 rounded text-[10px] font-mono font-semibold text-red-700 tabular-nums">
                    {displayWidthMm} мм
                  </span>
                </div>
              </div>

              {/* Правый размер высоты */}
              <div
                style={{ height: `${baseH}px`, right: showConnectors ? '-46px' : '-34px' }}
                className="absolute top-0 flex items-center justify-center pointer-events-none"
              >
                <div className="h-full w-px bg-red-500/80 relative flex items-center justify-center">
                  <span className="absolute top-0 -left-1.5 h-px w-3 bg-red-500/80" />
                  <span className="absolute bottom-0 -left-1.5 h-px w-3 bg-red-500/80" />
                  <span
                    style={{ writingMode: 'vertical-rl' }}
                    className="px-0.5 py-1.5 bg-white/95 border border-red-200 rounded text-[10px] font-mono font-semibold text-red-700 tabular-nums rotate-180"
                  >
                    {displayHeightMm} мм
                  </span>
                </div>
              </div>
            </>
          )}

          {/* Непосредственно SVG компонента */}
          <div
            style={{ width: `${baseW}px`, height: `${baseH}px` }}
            className="relative drop-shadow-sm [&_svg.component-base]:w-full [&_svg.component-base]:h-full [&_svg.component-base]:block"
          >
            <div
              ref={svgBodyRef}
              className="w-full h-full [&_svg]:w-full [&_svg]:h-full [&_svg]:block"
              dangerouslySetInnerHTML={{ __html: svgInfo.normalizedSvg }}
            />

            {/* Подсветка 2D SVG-примитивов, прикреплённых к AI-чату */}
            {pickedElements.some(
              (el) => el.kind === '2d_element' && el.componentId === component.id
            ) && (
              <svg
                viewBox={`0 0 ${svgInfo.widthMm} ${svgInfo.heightMm}`}
                className="absolute inset-0 w-full h-full overflow-visible pointer-events-none"
              >
                {pickedElements
                  .filter(
                    (el): el is Extract<PickedSceneElement, { kind: '2d_element' }> =>
                      el.kind === '2d_element' && el.componentId === component.id
                  )
                  .map((el) => (
                    <rect
                      key={el.id}
                      x={Math.max(0, el.bboxMm.x - 0.8)}
                      y={Math.max(0, el.bboxMm.y - 0.8)}
                      width={Math.max(2, el.bboxMm.width + 1.6)}
                      height={Math.max(2, el.bboxMm.height + 1.6)}
                      fill="rgba(2, 132, 199, 0.14)"
                      stroke="#0284c7"
                      strokeWidth={0.55}
                      strokeDasharray="1.4,0.8"
                      rx={0.5}
                    />
                  ))}
              </svg>
            )}

            {/* Интерактивный оверлей коннекторов (в миллиметровой системе координат 2d.svg) */}
            {showConnectors && (
              <svg
                ref={svgOverlayRef}
                viewBox={`0 0 ${svgInfo.widthMm} ${svgInfo.heightMm}`}
                className="absolute inset-0 w-full h-full overflow-visible pointer-events-none"
              >
                {/* Направляющий прицел при постановке кликом */}
                {pickMode2D && cursorMm && (
                  <g className="pointer-events-none" opacity="0.65">
                    <line
                      x1={cursorMm.x}
                      y1={0}
                      x2={cursorMm.x}
                      y2={svgInfo.heightMm}
                      stroke="#2563eb"
                      strokeWidth={0.28}
                      strokeDasharray="1,1"
                    />
                    <line
                      x1={0}
                      y1={cursorMm.y}
                      x2={svgInfo.widthMm}
                      y2={cursorMm.y}
                      stroke="#2563eb"
                      strokeWidth={0.28}
                      strokeDasharray="1,1"
                    />
                  </g>
                )}

                {connectors.map((c) => {
                  const isSelected = c.id === selectedConnectorId;
                  const isHovered = c.id === hoveredConnectorId;
                  const isHighlighted = isSelected || isHovered;
                  const roleMeta = CONNECTOR_ROLE_META[c.role];
                  const color = roleMeta?.colorHex || '#0891b2';
                  const isPipe = isPipeConnector(c);
                  const dx = c.pos2d.direction.dx || 0;
                  const dy = c.pos2d.direction.dy || 0;
                  const len = Math.hypot(dx, dy) || 1;
                  const ux = dx / len;
                  const uy = dy / len;

                  // Ось внутрь корпуса (параметрическое смещение inwardOffsetMm или дефолтная направляющая)
                  const hasExplicitInward = c.inwardOffsetMm !== undefined;
                  const inwardMm = hasExplicitInward
                    ? Math.max(0, c.inwardOffsetMm!)
                    : isPipe
                    ? 10
                    : 7.5;
                  const axisX2 = c.pos2d.x - ux * inwardMm;
                  const axisY2 = c.pos2d.y - uy * inwardMm;

                  // Внешняя стрелка: для трубного входа (inlet) направлена ВНУТРЬ к порту
                  const arrowOutLen = isPipe ? 8.2 : 5.2;
                  const arrowX2 = c.pos2d.x + ux * arrowOutLen;
                  const arrowY2 = c.pos2d.y + uy * arrowOutLen;
                  const perpX = -uy;
                  const perpY = ux;
                  const headLen = isPipe ? 2.1 : 1.6;
                  const headW = isPipe ? 1.25 : 0.9;
                  const isInlet = isPipe && c.flowDirection === 'inlet';

                  const tipX = isInlet ? c.pos2d.x + ux * 1.4 : arrowX2;
                  const tipY = isInlet ? c.pos2d.y + uy * 1.4 : arrowY2;
                  const tailX = isInlet ? arrowX2 : c.pos2d.x;
                  const tailY = isInlet ? arrowY2 : c.pos2d.y;
                  const arrowUx = isInlet ? -ux : ux;
                  const arrowUy = isInlet ? -uy : uy;
                  const tipBaseX = tipX - arrowUx * headLen;
                  const tipBaseY = tipY - arrowUy * headLen;

                  // Позиция подписи клеммы / патрубка
                  const lblX = c.pos2d.x + ux * (isPipe ? 12.2 : 7.4);
                  const lblY = c.pos2d.y + uy * (isPipe ? 12.2 : 7.4);
                  const badgeW = isPipe
                    ? Math.max(10.5, Math.min(18, c.label.length * 1.35 + 2.4))
                    : Math.max(7.2, Math.min(12.2, Math.min(8, c.label.length) * 1.28 + 1.8));
                  const depthText = `↓${inwardMm} мм`;
                  const depthBadgeW = Math.max(8.5, depthText.length * 1.15 + 1.8);

                  return (
                    <g
                      key={c.id}
                      className="pointer-events-auto"
                      onPointerEnter={() => onHoverConnector?.(c.id)}
                      onPointerLeave={() => onHoverConnector?.(null)}
                    >
                      {/* Ось подключения внутрь корпуса на величину inwardOffsetMm */}
                      {inwardMm > 0 && (
                        <>
                          {isHighlighted && (
                            <line
                              x1={c.pos2d.x}
                              y1={c.pos2d.y}
                              x2={axisX2}
                              y2={axisY2}
                              stroke={isSelected ? '#2563eb' : '#0ea5e9'}
                              strokeWidth={isPipe ? 2.1 : 1.5}
                              strokeLinecap="round"
                              opacity={0.22}
                              className="pointer-events-none"
                            />
                          )}
                          <line
                            x1={c.pos2d.x}
                            y1={c.pos2d.y}
                            x2={axisX2}
                            y2={axisY2}
                            stroke={color}
                            strokeWidth={isSelected ? 0.82 : isHovered ? 0.72 : 0.45}
                            strokeDasharray={hasExplicitInward ? '1.3,0.6' : '1.1,0.8'}
                            opacity={isHighlighted ? 0.98 : 0.78}
                            className="pointer-events-none"
                          />
                          {hasExplicitInward && (
                            <>
                              {/* Поперечный упор / точка окончания трубы или жилы */}
                              <line
                                x1={axisX2 - perpX * (isPipe ? 2.4 : 1.6)}
                                y1={axisY2 - perpY * (isPipe ? 2.4 : 1.6)}
                                x2={axisX2 + perpX * (isPipe ? 2.4 : 1.6)}
                                y2={axisY2 + perpY * (isPipe ? 2.4 : 1.6)}
                                stroke={color}
                                strokeWidth={isHighlighted ? 0.85 : 0.55}
                                strokeLinecap="round"
                                className="pointer-events-none"
                              />
                              <circle
                                cx={axisX2}
                                cy={axisY2}
                                r={isHighlighted ? 1.0 : 0.65}
                                fill="#ffffff"
                                stroke={color}
                                strokeWidth={isHighlighted ? 0.55 : 0.45}
                                className="pointer-events-none"
                              />
                              {isHighlighted && (
                                <g
                                  transform={`translate(${axisX2 - ux * 3.4}, ${axisY2 - uy * 3.4})`}
                                  className="pointer-events-none"
                                >
                                  <rect
                                    x={-depthBadgeW / 2}
                                    y={-1.45}
                                    width={depthBadgeW}
                                    height={2.9}
                                    rx={0.6}
                                    fill="#0f172a"
                                    stroke="#38bdf8"
                                    strokeWidth={0.25}
                                  />
                                  <text
                                    x={0}
                                    y={0.6}
                                    textAnchor="middle"
                                    fontFamily="JetBrains Mono, monospace"
                                    fontSize="1.65"
                                    fontWeight="700"
                                    fill="#f8fafc"
                                  >
                                    {depthText}
                                  </text>
                                </g>
                              )}
                            </>
                          )}
                        </>
                      )}

                      {/* Фланцевый воротник для трубного порта */}
                      {isPipe && (
                        <line
                          x1={c.pos2d.x - perpX * 4.2}
                          y1={c.pos2d.y - perpY * 4.2}
                          x2={c.pos2d.x + perpX * 4.2}
                          y2={c.pos2d.y + perpY * 4.2}
                          stroke={color}
                          strokeWidth={isHighlighted ? 1.35 : 1.15}
                          strokeLinecap="round"
                          className="pointer-events-none"
                        />
                      )}

                      {/* Белый контур стрелки выхода / входа */}
                      <line
                        x1={tailX}
                        y1={tailY}
                        x2={tipBaseX}
                        y2={tipBaseY}
                        stroke="#ffffff"
                        strokeWidth={isPipe ? 1.4 : 1.1}
                        strokeLinecap="round"
                        className="pointer-events-none"
                      />
                      {/* Стрелка выхода / потока */}
                      <line
                        x1={tailX}
                        y1={tailY}
                        x2={tipBaseX}
                        y2={tipBaseY}
                        stroke={color}
                        strokeWidth={isPipe ? (isHighlighted ? 0.95 : 0.75) : isHighlighted ? 0.72 : 0.55}
                        strokeLinecap="round"
                        className="pointer-events-none"
                      />
                      <polygon
                        points={`${tipX},${tipY} ${tipBaseX + perpX * headW},${tipBaseY + perpY * headW} ${tipBaseX - perpX * headW},${tipBaseY - perpY * headW}`}
                        fill={color}
                        stroke="#ffffff"
                        strokeWidth={0.22}
                        className="pointer-events-none"
                      />

                      {/* Подсветка выделенного или наведённого коннектора */}
                      {isHighlighted && (
                        <circle
                          cx={c.pos2d.x}
                          cy={c.pos2d.y}
                          r={isPipe ? (isSelected ? 3.8 : 3.5) : isSelected ? 3.1 : 2.9}
                          fill={isHovered && !isSelected ? '#0ea5e918' : 'none'}
                          stroke={isSelected ? '#2563eb' : '#0ea5e9'}
                          strokeWidth={isSelected ? 0.6 : 0.48}
                          strokeDasharray="1.1,0.7"
                          className="pointer-events-none"
                        />
                      )}

                      {/* Перетаскиваемая точка коннектора на грани (с pointer capture) */}
                      <circle
                        cx={c.pos2d.x}
                        cy={c.pos2d.y}
                        r={
                          isPipe
                            ? isSelected
                              ? 2.25
                              : isHovered
                              ? 2.05
                              : 1.8
                            : isSelected
                            ? 1.8
                            : isHovered
                            ? 1.65
                            : 1.45
                        }
                        fill={color}
                        stroke="#ffffff"
                        strokeWidth={0.48}
                        className="cursor-move"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          if (aiPickMode) {
                            onSelectConnector?.(c.id);
                            emitAiConnectorPick(c);
                            return;
                          }
                          try {
                            e.currentTarget.setPointerCapture(e.pointerId);
                          } catch {
                            // fallback if capture unavailable
                          }
                          onSelectConnector?.(c.id);
                          setDraggingPinId(c.id);
                          pinDragStartRef.current = {
                            clientX: e.clientX,
                            clientY: e.clientY,
                            startX: c.pos2d.x,
                            startY: c.pos2d.y,
                          };
                        }}
                        onPointerUp={(e) => {
                          try {
                            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                              e.currentTarget.releasePointerCapture(e.pointerId);
                            }
                          } catch {
                            // ignore
                          }
                          setDraggingPinId(null);
                        }}
                      />
                      <circle
                        cx={c.pos2d.x}
                        cy={c.pos2d.y}
                        r={isPipe ? 0.7 : 0.45}
                        fill="#ffffff"
                        className="pointer-events-none"
                      />

                      {/* Метка клеммы / трубного патрубка */}
                      <g
                        transform={`translate(${lblX}, ${lblY})`}
                        className="cursor-pointer"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onSelectConnector?.(c.id);
                          if (aiPickMode) {
                            emitAiConnectorPick(c);
                          }
                        }}
                      >
                        <rect
                          x={-badgeW / 2}
                          y={-1.8}
                          width={badgeW}
                          height={3.6}
                          rx={isPipe ? 1.1 : 0.6}
                          fill={isSelected ? '#1e293b' : isHovered ? '#e0f2fe' : '#ffffff'}
                          stroke={isSelected ? '#2563eb' : isHovered ? '#0284c7' : color}
                          strokeWidth={isSelected || isHovered ? 0.48 : 0.32}
                        />
                        <text
                          x={0}
                          y={0.75}
                          textAnchor="middle"
                          fontFamily="JetBrains Mono, monospace"
                          fontSize={isPipe ? '1.85' : '2.0'}
                          fontWeight="700"
                          fill={isSelected ? '#ffffff' : isHovered ? '#0369a1' : '#0f172a'}
                        >
                          {c.label.slice(0, isPipe ? 12 : 8)}
                        </text>
                      </g>
                    </g>
                  );
                })}
              </svg>
            )}
          </div>
        </div>
      </div>

      {/* Подсказка режима постановки точки кликом */}
      {showConnectors && pickMode2D && (
        <div className="absolute top-12 left-3 z-10 flex items-center gap-2 px-3 py-1.5 bg-blue-600 text-white rounded-md text-[11px] font-semibold shadow-sm">
          <span>
            Клик по чертежу установит точку · Esc — отмена
          </span>
          {onCancelPickMode2D && (
            <button
              type="button"
              onClick={onCancelPickMode2D}
              className="p-0.5 rounded hover:bg-blue-700 cursor-pointer"
              title="Отменить (Esc)"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Подсказка режима выбора 2D SVG-примитивов и коннекторов для AI-чата */}
      {!pickMode2D && aiPickMode && (
        <div className="absolute top-12 left-3 z-10 flex items-center gap-2 px-3 py-1.5 bg-sky-700 text-white rounded-md text-[11px] font-semibold shadow-sm">
          <span>Клик по элементу 2D SVG или порту добавит его в AI-чат · Esc</span>
          {onCancelAiPickMode && (
            <button
              type="button"
              onClick={onCancelAiPickMode}
              className="p-0.5 rounded hover:bg-sky-800 cursor-pointer"
              title="Завершить выбор"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Инфо-строка масштаба и координат слева снизу */}
      <div className="absolute bottom-4 left-4 px-3 py-1.5 bg-white/95 border border-slate-200 rounded-lg text-[11px] font-mono text-slate-600 tabular-nums pointer-events-none shadow-xs">
        2D · {Math.round(zoom * 100)}% · {displayWidthMm}×{displayHeightMm} мм
        {showConnectors && cursorMm && ` · X:${cursorMm.x.toFixed(1)} Y:${cursorMm.y.toFixed(1)}`}
        {showConnectors && !cursorMm && ` · Точек: ${connectors.length}`}
      </div>

      {/* Панель инструментов 2D справа снизу */}
      <div className="absolute bottom-4 right-4 flex items-center gap-1 p-1 bg-white/95 border border-slate-200 rounded-xl shadow-sm">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.35, +(z / 1.2).toFixed(2)))}
          title="Уменьшить"
          className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
          title="Сбросить масштаб"
          className="px-2 py-1.5 rounded-lg text-xs font-mono font-semibold text-slate-700 hover:bg-slate-100 tabular-nums cursor-pointer"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(6, +(z * 1.2).toFixed(2)))}
          title="Увеличить"
          className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <div className="w-px h-5 bg-slate-200 mx-0.5" />
        <button
          type="button"
          onClick={() => {
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
          title="По центру"
          className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
        {showConnectors && (
          <button
            type="button"
            onClick={() => setMagneticEdgeSnap((v) => !v)}
            title="Магнитная привязка пина к краям корпуса (удерживайте Alt чтобы отключить временно)"
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              magneticEdgeSnap
                ? 'bg-emerald-50 text-emerald-700'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Magnet className="w-4 h-4" />
          </button>
        )}
        <button
          type="button"
          onClick={() => setShowDimensions((v) => !v)}
          title="Габаритные размеры"
          className={`p-2 rounded-lg transition-colors cursor-pointer ${
            showDimensions
              ? 'bg-red-50 text-red-700'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Ruler className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setShowGrid((v) => !v)}
          title="Миллиметровая сетка"
          className={`p-2 rounded-lg transition-colors cursor-pointer ${
            showGrid
              ? 'bg-blue-50 text-blue-700'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Grid className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
