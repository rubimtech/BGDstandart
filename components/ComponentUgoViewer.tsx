'use client';

import React, { useMemo, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, Maximize2, Grid, Download } from 'lucide-react';
import type { ComponentConnector, LibraryComponent } from '@/lib/library-types';
import { CONNECTOR_ROLE_META } from '@/lib/connectors-utils';

interface ComponentUgoViewerProps {
  component: LibraryComponent;
  connectors?: ComponentConnector[];
  showConnectors?: boolean;
  selectedConnectorId?: string | null;
  hoveredConnectorId?: string | null;
  onSelectConnector?: (id: string) => void;
  onHoverConnector?: (id: string | null) => void;
}

function extractUgoViewport(svgContent: string): {
  widthMm: number;
  heightMm: number;
  normalizedSvg: string;
} {
  const vbMatch = svgContent.match(/viewBox=["']([\d.\-]+)\s+([\d.\-]+)\s+([\d.]+)\s+([\d.]+)["']/i);
  const wMatch = svgContent.match(/\bwidth=["']([\d.]+)\s*(mm)?["']/i);
  const hMatch = svgContent.match(/\bheight=["']([\d.]+)\s*(mm)?["']/i);

  const widthMm = wMatch ? parseFloat(wMatch[1]) : vbMatch ? parseFloat(vbMatch[3]) : 64;
  const heightMm = hMatch ? parseFloat(hMatch[1]) : vbMatch ? parseFloat(vbMatch[4]) : 80;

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

export default function ComponentUgoViewer({
  component,
  connectors = [],
  showConnectors = false,
  selectedConnectorId = null,
  hoveredConnectorId = null,
  onSelectConnector,
  onHoverConnector,
}: ComponentUgoViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 });
  const [showGrid, setShowGrid] = useState(true);

  const svgInfo = useMemo(() => {
    if (!component.ugoSvgContent) return null;
    return extractUgoViewport(component.ugoSvgContent);
  }, [component.ugoSvgContent]);

  const [prevCompId, setPrevCompId] = useState(component.id);
  if (prevCompId !== component.id) {
    setPrevCompId(component.id);
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }

  const groupedPorts = useMemo(() => {
    const top: ComponentConnector[] = [];
    const bottom: ComponentConnector[] = [];
    const left: ComponentConnector[] = [];
    const right: ComponentConnector[] = [];

    for (const c of connectors) {
      const side = c.pos2d?.side ?? 'top';
      if (side === 'bottom') bottom.push(c);
      else if (side === 'left') left.push(c);
      else if (side === 'right') right.push(c);
      else top.push(c);
    }

    top.sort((a, b) => a.pos2d.x - b.pos2d.x);
    bottom.sort((a, b) => a.pos2d.x - b.pos2d.x);
    left.sort((a, b) => a.pos2d.y - b.pos2d.y);
    right.sort((a, b) => a.pos2d.y - b.pos2d.y);

    return { top, bottom, left, right };
  }, [connectors]);

  const activePort = useMemo(() => {
    const targetId = hoveredConnectorId ?? selectedConnectorId;
    if (!targetId) return null;
    return connectors.find((c) => c.id === targetId) ?? null;
  }, [connectors, hoveredConnectorId, selectedConnectorId]);

  const showPerimeterPins =
    connectors.length > 0 && (showConnectors || Boolean(hoveredConnectorId));

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setZoom((z) => Math.min(6, Math.max(0.35, +(z * factor).toFixed(2))));
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging) return;
    setPan({
      x: dragStartRef.current.panX + (e.clientX - dragStartRef.current.x),
      y: dragStartRef.current.panY + (e.clientY - dragStartRef.current.y),
    });
  };

  const handlePointerUp = () => setIsDragging(false);

  const handleDownloadUgo = () => {
    if (!component.ugoSvgContent) return;
    const blob = new Blob([component.ugoSvgContent], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${component.code}_GOST_UGO.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderPortChip = (c: ComponentConnector) => {
    const isSelected = c.id === selectedConnectorId;
    const isHovered = c.id === hoveredConnectorId;
    const roleColor = CONNECTOR_ROLE_META[c.role]?.colorHex ?? '#0891b2';
    return (
      <button
        key={c.id}
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onPointerEnter={() => onHoverConnector?.(c.id)}
        onPointerLeave={() => onHoverConnector?.(null)}
        onClick={(e) => {
          e.stopPropagation();
          onSelectConnector?.(c.id);
        }}
        title={`${c.label}${c.inwardOffsetMm !== undefined ? ` · заход ${c.inwardOffsetMm} мм` : ''}`}
        className={`flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-mono font-semibold tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
          isSelected
            ? 'bg-slate-900 border-blue-600 text-white shadow-xs'
            : isHovered
            ? 'bg-sky-50 border-sky-500 text-sky-900 shadow-xs'
            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
        }`}
      >
        <span
          className="w-1.5 h-1.5 rounded-xs shrink-0"
          style={{ backgroundColor: roleColor }}
        />
        <span>{c.label}</span>
        {(isSelected || isHovered) && c.inwardOffsetMm !== undefined && (
          <span className={isSelected ? 'text-sky-300' : 'text-sky-700'}>
            ↓{c.inwardOffsetMm}
          </span>
        )}
      </button>
    );
  };

  if (!svgInfo) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-slate-50 text-slate-500 p-6">
        <p className="text-sm font-semibold text-slate-700">
          УГО однолинейной схемы (ГОСТ ЕСКД) отсутствует
        </p>
        <p className="text-xs text-slate-500 mt-1 text-center max-w-sm">
          Поместите файл <span className="font-mono text-slate-700">ugo.svg</span> в папку{' '}
          <span className="font-mono text-slate-700">{component.relativePath}</span> для отображения
          схемного обозначения по ГОСТ 2.755 / 2.721.
        </p>
      </div>
    );
  }

  const pxPerMm = 3.8;
  const baseW = svgInfo.widthMm * pxPerMm;
  const baseH = svgInfo.heightMm * pxPerMm;

  return (
    <div className="relative w-full h-full overflow-hidden select-none bg-white">
      <div
        ref={containerRef}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className={`w-full h-full flex items-center justify-center ${
          showGrid ? 'cad-grid-bg' : 'bg-white'
        } ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
      >
        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
            transition: isDragging ? 'none' : 'transform 120ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
          className="relative flex flex-col items-center justify-center gap-1.5"
        >
          {/* Верхние выводы ГОСТ */}
          {showPerimeterPins && groupedPorts.top.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-1 max-w-full px-2">
              {groupedPorts.top.map(renderPortChip)}
            </div>
          )}

          <div className="flex items-center justify-center gap-1.5">
            {/* Левые выводы ГОСТ */}
            {showPerimeterPins && groupedPorts.left.length > 0 && (
              <div className="flex flex-col items-end justify-center gap-1">
                {groupedPorts.left.map(renderPortChip)}
              </div>
            )}

            <div className="relative flex items-center justify-center p-4 bg-white/90 border border-slate-200/80 rounded-lg shadow-xs">
              <div
                style={{ width: `${baseW}px`, height: `${baseH}px` }}
                className="[&_svg]:w-full [&_svg]:h-full [&_svg]:block"
                dangerouslySetInnerHTML={{ __html: svgInfo.normalizedSvg }}
              />
            </div>

            {/* Правые выводы ГОСТ */}
            {showPerimeterPins && groupedPorts.right.length > 0 && (
              <div className="flex flex-col items-start justify-center gap-1">
                {groupedPorts.right.map(renderPortChip)}
              </div>
            )}
          </div>

          {/* Нижние выводы ГОСТ */}
          {showPerimeterPins && groupedPorts.bottom.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-1 max-w-full px-2">
              {groupedPorts.bottom.map(renderPortChip)}
            </div>
          )}
        </div>
      </div>

      {/* Инфо-строка стандарта ЕСКД слева снизу */}
      <div className="absolute bottom-4 left-4 px-3 py-1.5 bg-white/95 border border-slate-200 rounded-lg text-[11px] font-mono text-slate-600 tabular-nums pointer-events-none shadow-xs">
        ГОСТ ЕСКД 2.755 · {Math.round(zoom * 100)}%
        {activePort &&
          ` · ${activePort.label}${
            activePort.inwardOffsetMm !== undefined ? ` (↓${activePort.inwardOffsetMm} мм)` : ''
          }`}
      </div>

      {/* Инструменты УГО справа снизу */}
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
        <button
          type="button"
          onClick={() => setShowGrid((v) => !v)}
          title="Сетка ЕСКД"
          className={`p-2 rounded-lg transition-colors cursor-pointer ${
            showGrid
              ? 'bg-blue-50 text-blue-700'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Grid className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleDownloadUgo}
          title="Скачать УГО SVG"
          className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

