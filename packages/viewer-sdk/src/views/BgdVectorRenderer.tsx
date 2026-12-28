'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Grid3x3, Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import type { BehaviorRuntimeState, Ir2DPrimitive, IrPin2D, IrSymbol, IrView2D } from '@bgd/core';

export interface BgdVectorRendererProps {
  title: string;
  subtitle?: string;
  widthMm: number;
  heightMm: number;
  viewBox: [number, number, number, number];
  primitives: Ir2DPrimitive[];
  pins?: IrPin2D[];
  insertionPoint?: [number, number];
  /** Explicit provenance badge distinguishing authored 2D from 3D projection */
  sourceKind?: 'authored-2d' | 'projected-2d' | 'authored-symbol';
  /** Optional live runtime state synchronized with 3D viewport */
  runtimeState?: BehaviorRuntimeState | null;
}

function renderPrimitive(p: Ir2DPrimitive, idx: number): React.ReactNode {
  const common = {
    stroke: p.stroke ?? '#0f172a',
    strokeWidth: p.strokeWidth ?? undefined,
    strokeDasharray: p.strokeDasharray ?? undefined,
    strokeLinecap: p.strokeLinecap ?? undefined,
    strokeLinejoin: p.strokeLinejoin ?? undefined,
    fill: p.fill ?? 'none',
    opacity: p.opacity ?? undefined,
    transform: p.transform ?? undefined,
  };

  switch (p.kind) {
    case 'line':
      return <line key={idx} x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} {...common} />;
    case 'rect':
      return (
        <rect
          key={idx}
          x={p.x}
          y={p.y}
          width={p.width}
          height={p.height}
          rx={p.rx}
          ry={p.ry}
          {...common}
        />
      );
    case 'circle':
      return <circle key={idx} cx={p.cx} cy={p.cy} r={p.r} {...common} />;
    case 'ellipse':
      return <ellipse key={idx} cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} {...common} />;
    case 'polygon':
      return (
        <polygon
          key={idx}
          points={p.points.map(([x, y]) => `${x},${y}`).join(' ')}
          {...common}
        />
      );
    case 'polyline':
      return (
        <polyline
          key={idx}
          points={p.points.map(([x, y]) => `${x},${y}`).join(' ')}
          {...common}
        />
      );
    case 'path':
      return <path key={idx} d={p.d} {...common} />;
    case 'text': {
      const textTransform =
        p.rotationDeg !== undefined
          ? `rotate(${p.rotationDeg} ${p.x} ${p.y})${p.transform ? ` ${p.transform}` : ''}`
          : p.transform;
      return (
        <text
          key={idx}
          x={p.x}
          y={p.y}
          fontSize={p.fontSize ?? 3.5}
          textAnchor={p.textAnchor ?? 'start'}
          dominantBaseline={p.dominantBaseline ?? 'auto'}
          fontWeight={p.fontWeight}
          fontFamily={p.fontFamily ?? 'system-ui, -apple-system, sans-serif'}
          fill={p.fill ?? '#0f172a'}
          stroke={p.stroke}
          strokeWidth={p.strokeWidth}
          opacity={p.opacity}
          transform={textTransform}
        >
          {p.text}
        </text>
      );
    }
    default:
      return null;
  }
}

export function BgdVectorRenderer({
  title,
  subtitle,
  widthMm,
  heightMm,
  viewBox,
  primitives,
  pins = [],
  insertionPoint,
  sourceKind = 'authored-2d',
  runtimeState = null,
}: BgdVectorRendererProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [showGrid, setShowGrid] = useState(true);
  const [showPins, setShowPins] = useState(true);
  const dragRef = useRef<{ active: boolean; x: number; y: number; px: number; py: number }>({
    active: false,
    x: 0,
    y: 0,
    px: 0,
    py: 0,
  });

  const [vx, vy, vw, vh] = viewBox;
  const maxSpan = Math.max(vw, vh, 10);
  const pinRadius = Math.max(0.9, maxSpan * 0.016);

  const renderedPrimitives = useMemo(
    () => primitives.map((p, idx) => renderPrimitive(p, idx)),
    [primitives]
  );

  const handleReset = (): void => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-slate-50">
      {/* Subtle header readout */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-1.5 text-xs">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate font-semibold text-slate-900">{title}</span>
          <span
            data-bgd-vector-source={sourceKind}
            className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600"
          >
            {sourceKind === 'authored-symbol' ? 'authored-ugo' : sourceKind}
          </span>
          {runtimeState && (
            <span
              data-bgd-vector-state={runtimeState.state}
              className="shrink-0 rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-blue-800"
            >
              {runtimeState.state}
            </span>
          )}
          {subtitle && <span className="truncate font-mono text-[11px] text-slate-500">{subtitle}</span>}
        </div>
        <span className="shrink-0 whitespace-nowrap font-mono text-[11px] tabular-nums text-slate-500">
          {widthMm} × {heightMm} мм · {primitives.length} прим.
          {pins.length > 0 ? ` · ${pins.length} выв.` : ''}
        </span>
      </div>

      {/* Interactive pan/zoom canvas */}
      <div
        className="relative flex-1 cursor-grab overflow-hidden active:cursor-grabbing"
        onWheel={(e) => {
          e.preventDefault();
          const factor = e.deltaY < 0 ? 1.15 : 0.87;
          setZoom((z) => Math.max(0.25, Math.min(8, z * factor)));
        }}
        onPointerDown={(e) => {
          dragRef.current = { active: true, x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
          (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!dragRef.current.active) return;
          setPan({
            x: dragRef.current.px + (e.clientX - dragRef.current.x),
            y: dragRef.current.py + (e.clientY - dragRef.current.y),
          });
        }}
        onPointerUp={() => {
          dragRef.current.active = false;
        }}
        style={{
          backgroundImage: showGrid
            ? 'linear-gradient(to right, rgba(148,163,184,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.18) 1px, transparent 1px)'
            : undefined,
          backgroundSize: showGrid ? '24px 24px' : undefined,
        }}
      >
        <div
          className="flex h-full w-full items-center justify-center p-8"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
          }}
        >
          <div className="rounded border border-slate-200 bg-white p-4 shadow-xs">
            <svg
              viewBox={`${vx} ${vy} ${vw} ${vh}`}
              className="max-h-[65vh] max-w-[65vw]"
              style={{
                width: `${Math.min(560, Math.max(240, vw * 3.6))}px`,
                height: 'auto',
              }}
              role="img"
              aria-label={title}
            >
              {renderedPrimitives}

              {insertionPoint && (
                <g>
                  <line
                    x1={insertionPoint[0] - pinRadius * 1.8}
                    y1={insertionPoint[1]}
                    x2={insertionPoint[0] + pinRadius * 1.8}
                    y2={insertionPoint[1]}
                    stroke="#1d4ed8"
                    strokeWidth={pinRadius * 0.25}
                  />
                  <line
                    x1={insertionPoint[0]}
                    y1={insertionPoint[1] - pinRadius * 1.8}
                    x2={insertionPoint[0]}
                    y2={insertionPoint[1] + pinRadius * 1.8}
                    stroke="#1d4ed8"
                    strokeWidth={pinRadius * 0.25}
                  />
                </g>
              )}

              {showPins &&
                pins.map((pin) => (
                  <g key={pin.id}>
                    <circle
                      cx={pin.x}
                      cy={pin.y}
                      r={pinRadius}
                      fill="#ffffff"
                      stroke="#d97706"
                      strokeWidth={pinRadius * 0.35}
                    />
                    <circle cx={pin.x} cy={pin.y} r={pinRadius * 0.35} fill="#d97706" />
                  </g>
                ))}
            </svg>
          </div>
        </div>
      </div>

      {/* Quiet bottom toolbar */}
      <div className="pointer-events-auto absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs shadow-sm">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.25, z * 0.85))}
          title="Отдалить"
          className="rounded p-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <span className="min-w-[42px] text-center font-mono text-[11px] tabular-nums text-slate-600">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(8, z * 1.18))}
          title="Приблизить"
          className="rounded p-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={handleReset}
          title="Сбросить вид"
          className="rounded p-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
        <div className="mx-1 h-4 w-px bg-slate-200" />
        <button
          type="button"
          onClick={() => setShowGrid((v) => !v)}
          className={`inline-flex items-center gap-1 whitespace-nowrap rounded px-2 py-1 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
            showGrid ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Grid3x3 className="h-3.5 w-3.5" />
          <span>Сетка</span>
        </button>
        {pins.length > 0 && (
          <button
            type="button"
            onClick={() => setShowPins((v) => !v)}
            className={`whitespace-nowrap rounded px-2 py-1 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              showPins ? 'bg-amber-50 text-amber-800' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Выводы
          </button>
        )}
      </div>
    </div>
  );
}

export function BgdView2DPanel({
  view,
  runtimeState = null,
}: {
  view: IrView2D;
  runtimeState?: BehaviorRuntimeState | null;
}) {
  const labels: Record<IrView2D['name'], string> = {
    front: '2D вид спереди (BGD)',
    top: '2D вид сверху (BGD)',
    side: '2D вид сбоку (BGD)',
    plan: '2D план (BGD)',
  };
  return (
    <BgdVectorRenderer
      title={labels[view.name]}
      widthMm={view.widthMm}
      heightMm={view.heightMm}
      viewBox={view.viewBox}
      primitives={view.primitives}
      pins={view.pins}
      sourceKind="authored-2d"
      runtimeState={runtimeState}
    />
  );
}

export function BgdSymbolPanel({
  symbol,
  runtimeState = null,
}: {
  symbol: IrSymbol;
  runtimeState?: BehaviorRuntimeState | null;
}) {
  return (
    <BgdVectorRenderer
      title={symbol.label || `УГО ${symbol.standard.toUpperCase()}`}
      subtitle={[symbol.standard.toUpperCase(), symbol.code].filter(Boolean).join(' · ')}
      widthMm={symbol.widthMm}
      heightMm={symbol.heightMm}
      viewBox={symbol.viewBox}
      primitives={symbol.primitives}
      pins={symbol.pins}
      insertionPoint={symbol.insertionPoint}
      sourceKind="authored-symbol"
      runtimeState={runtimeState}
    />
  );
}
