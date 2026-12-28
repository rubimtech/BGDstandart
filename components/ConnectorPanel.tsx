'use client';

import React, { useState } from 'react';
import {
  Cable,
  Plus,
  Trash2,
  Save,
  Crosshair,
  Magnet,
  RefreshCw,
  Check,
  AlertCircle,
  X,
  Droplets,
  Zap,
  CopyPlus,
  FlipHorizontal2,
  Link2,
  RotateCcw,
  Wand2,
} from 'lucide-react';
import type {
  ComponentConnector,
  ComponentDomain,
  ConnectorClampType,
  ConnectorKind,
  ConnectorRole,
  ConnectorSide,
  ConnectorSide2D,
  DimensionsMm,
  PipeFlowDirection,
  PipeMedium,
} from '@/lib/library-types';
import {
  CONNECTOR_ROLE_META,
  ELECTRICAL_ROLES,
  PIPE_CLAMP_LABELS,
  PIPE_COLOR_PRESETS,
  PIPE_FLOW_LABELS,
  PIPE_MEDIUM_LABELS,
  PIPE_ROLES,
  WIRE_COLOR_PRESETS,
  directionFor2DSide,
  directionFor3DSide,
  duplicateConnectorWithStep,
  generatePresetConnectors,
  getConnectorInwardPoint2D,
  getConnectorInwardPoint3D,
  isPipeConnector,
  mirrorConnectorAcrossX,
  snapConnectorToFace,
  type ConnectorPresetId,
} from '@/lib/connectors-utils';

interface ConnectorPanelProps {
  componentCode: string;
  componentDomain?: ComponentDomain;
  dimensionsMm: DimensionsMm;
  connectors: ComponentConnector[];
  selectedId: string | null;
  hoveredId?: string | null;
  onSelect: (id: string) => void;
  onHover?: (id: string | null) => void;
  onChangeConnectors: (next: ComponentConnector[]) => void;
  onSave: () => Promise<void>;
  onReset?: () => void;
  isSaving: boolean;
  hasUnsavedChanges: boolean;
  saveStatus: 'idle' | 'saved' | 'error';
  saveError: string | null;
  pickMode2D: boolean;
  onTogglePickMode2D: () => void;
  pickMode3D?: boolean;
  onTogglePickMode3D?: () => void;
  autoSync2D3D?: boolean;
  onToggleAutoSync?: () => void;
  onClosePanel?: () => void;
  embedded?: boolean;
}

const SIDE_2D_LABELS: Record<ConnectorSide2D, string> = {
  top: 'Верх (Y=0)',
  bottom: 'Низ (Y=H)',
  left: 'Лево (X=0)',
  right: 'Право (X=W)',
};

const SIDE_3D_LABELS: Record<ConnectorSide, string> = {
  top: 'Верх (-Z)',
  bottom: 'Низ (+Z)',
  left: 'Лево (-X)',
  right: 'Право (+X)',
  front: 'Лицо (+Y)',
  back: 'Зад / DIN (-Y)',
};

const QUICK_FACE_CHIPS: { side: ConnectorSide; label: string }[] = [
  { side: 'top', label: 'Верх' },
  { side: 'bottom', label: 'Низ' },
  { side: 'left', label: 'Лево' },
  { side: 'right', label: 'Право' },
  { side: 'front', label: 'Лицо' },
  { side: 'back', label: 'Зад' },
];

const PRESET_OPTIONS: { id: ConnectorPresetId; label: string; desc: string }[] = [
  { id: 'elec_2_io', label: '2 клеммы (1 / 2)', desc: 'Ввод сверху · Вывод снизу' },
  { id: 'elec_4_2p', label: '4 клеммы (2P: 1,N / 2,N)', desc: 'Двухполюсный аппарат' },
  { id: 'elec_8_3pn', label: '8 клемм (3P+N)', desc: 'Трёхфазный ввод + нейтраль' },
  { id: 'pipe_2_inline', label: '2 патрубка (Линейный)', desc: 'Лево вход · Право выход' },
  { id: 'pipe_3_mixing', label: '3 патрубка (Смеситель)', desc: 'Гор./Хол. входы · Смеш. выход' },
];

type PanelTab = 'coords' | 'props' | 'table';

export default function ConnectorPanel({
  componentCode,
  componentDomain = 'electrical',
  dimensionsMm,
  connectors,
  selectedId,
  hoveredId = null,
  onSelect,
  onHover,
  onChangeConnectors,
  onSave,
  onReset,
  isSaving,
  hasUnsavedChanges,
  saveStatus,
  saveError,
  pickMode2D,
  onTogglePickMode2D,
  pickMode3D = false,
  onTogglePickMode3D,
  autoSync2D3D = true,
  onToggleAutoSync,
  onClosePanel,
  embedded = false,
}: ConnectorPanelProps) {
  const [activeTab, setActiveTab] = useState<PanelTab>('coords');
  const [showPresetMenu, setShowPresetMenu] = useState(false);

  const selected = connectors.find((c) => c.id === selectedId) ?? connectors[0] ?? null;
  const selectedIsPipe = selected ? isPipeConnector(selected) : false;

  const w = dimensionsMm.width || 36;
  const h = dimensionsMm.height || 85;

  const updateSelected = (updater: (prev: ComponentConnector) => ComponentConnector) => {
    if (!selected) return;
    onChangeConnectors(
      connectors.map((c) => (c.id === selected.id ? updater(c) : c))
    );
  };

  const apply2DUpdate = (
    updater: (prev: ComponentConnector['pos2d']) => ComponentConnector['pos2d']
  ) => {
    updateSelected((prev) => {
      const nextPos2d = updater(prev.pos2d);
      if (!autoSync2D3D) {
        return { ...prev, pos2d: nextPos2d };
      }
      const nextSide3d: ConnectorSide = nextPos2d.side;
      return {
        ...prev,
        pos2d: nextPos2d,
        pos3d: {
          ...prev.pos3d,
          x: +((nextPos2d.x - w / 2).toFixed(2)),
          z: +((nextPos2d.y - h / 2).toFixed(2)),
          side: nextSide3d,
          direction: directionFor3DSide(nextSide3d),
        },
      };
    });
  };

  const apply3DUpdate = (
    updater: (prev: ComponentConnector['pos3d']) => ComponentConnector['pos3d']
  ) => {
    updateSelected((prev) => {
      const nextPos3d = updater(prev.pos3d);
      if (!autoSync2D3D) {
        return { ...prev, pos3d: nextPos3d };
      }
      const nextSide2d: ConnectorSide2D =
        nextPos3d.side === 'top' ||
        nextPos3d.side === 'bottom' ||
        nextPos3d.side === 'left' ||
        nextPos3d.side === 'right'
          ? nextPos3d.side
          : prev.pos2d.side;
      return {
        ...prev,
        pos3d: nextPos3d,
        pos2d: {
          ...prev.pos2d,
          x: +((nextPos3d.x + w / 2).toFixed(2)),
          y: +((nextPos3d.z + h / 2).toFixed(2)),
          side: nextSide2d,
          direction: directionFor2DSide(nextSide2d),
        },
      };
    });
  };

  const handleAddConnector = () => {
    const usePipeDefault =
      componentDomain === 'hydraulic' || connectors.some((c) => isPipeConnector(c));
    const idx = connectors.length + 1;
    let newId = usePipeDefault ? `PIPE_${idx}` : `T${idx}`;
    while (connectors.some((c) => c.id === newId)) {
      newId = `${usePipeDefault ? 'PIPE' : 'T'}${idx}_${Math.floor(Math.random() * 90 + 10)}`;
    }
    const cx2d = +(w / 2).toFixed(1);
    const newConn: ComponentConnector = usePipeDefault
      ? {
          id: newId,
          connectorKind: 'pipe',
          label: `G 3/4" (${idx})`,
          terminalGroup: 'Магистраль',
          role: 'pipe_supply',
          clampType: 'thread_female',
          pipeDiameterDn: 20,
          pipeThread: 'G 3/4"',
          flowDirection: 'inlet',
          medium: 'hot_water',
          inwardOffsetMm: 13.5,
          defaultWireColor: '#dc2626',
          pos2d: {
            x: cx2d,
            y: 0,
            side: 'top',
            direction: { dx: 0, dy: -1 },
          },
          pos3d: {
            x: 0,
            y: +(dimensionsMm.depth * 0.5).toFixed(1),
            z: +(-h / 2).toFixed(2),
            side: 'top',
            direction: { dx: 0, dy: 0, dz: -1 },
          },
        }
      : {
          id: newId,
          connectorKind: 'electrical',
          label: newId,
          terminalGroup: '',
          role: 'universal',
          clampType: 'screw',
          wireSectionMinMm2: 0.75,
          wireSectionMaxMm2: 16,
          torqueNm: 2.0,
          inwardOffsetMm: 10,
          defaultWireColor: '#334155',
          pos2d: {
            x: cx2d,
            y: 0,
            side: 'top',
            direction: { dx: 0, dy: -1 },
          },
          pos3d: {
            x: 0,
            y: +(Math.min(dimensionsMm.depth * 0.45, 27)).toFixed(1),
            z: +(-h / 2).toFixed(2),
            side: 'top',
            direction: { dx: 0, dy: 0, dz: -1 },
          },
        };
    onChangeConnectors([...connectors, newConn]);
    onSelect(newConn.id);
  };

  const handleDuplicateSelected = () => {
    if (!selected) return;
    const copy = duplicateConnectorWithStep(selected, connectors, dimensionsMm);
    onChangeConnectors([...connectors, copy]);
    onSelect(copy.id);
  };

  const handleMirrorSelected = () => {
    if (!selected) return;
    updateSelected((prev) => mirrorConnectorAcrossX(prev, dimensionsMm));
  };

  const handleDeleteSelected = () => {
    if (!selected) return;
    const remaining = connectors.filter((c) => c.id !== selected.id);
    onChangeConnectors(remaining);
    onSelect(remaining[0]?.id ?? '');
  };

  const handleApplyPreset = (presetId: ConnectorPresetId) => {
    const generated = generatePresetConnectors(presetId, dimensionsMm);
    onChangeConnectors(generated);
    onSelect(generated[0]?.id ?? '');
    setShowPresetMenu(false);
  };

  const handleSnap2DToEdge = () => {
    if (!selected) return;
    const side = selected.pos2d.side;
    apply2DUpdate((prev2d) => {
      let x = prev2d.x;
      let y = prev2d.y;
      if (side === 'top') y = 0;
      else if (side === 'bottom') y = h;
      else if (side === 'left') x = 0;
      else if (side === 'right') x = w;
      return {
        ...prev2d,
        x,
        y,
        direction: directionFor2DSide(side),
      };
    });
  };

  const handleSync3DFrom2D = () => {
    if (!selected) return;
    updateSelected((prev) => {
      const nextSide = prev.pos2d.side;
      return {
        ...prev,
        pos3d: {
          ...prev.pos3d,
          x: +((prev.pos2d.x - w / 2).toFixed(2)),
          z: +((prev.pos2d.y - h / 2).toFixed(2)),
          side: nextSide,
          direction: directionFor3DSide(nextSide),
        },
      };
    });
  };

  const handleSync2DFrom3D = () => {
    if (!selected) return;
    updateSelected((prev) => {
      const nextSide: ConnectorSide2D =
        prev.pos3d.side === 'top' ||
        prev.pos3d.side === 'bottom' ||
        prev.pos3d.side === 'left' ||
        prev.pos3d.side === 'right'
          ? prev.pos3d.side
          : prev.pos2d.side;
      return {
        ...prev,
        pos2d: {
          ...prev.pos2d,
          x: +((prev.pos3d.x + w / 2).toFixed(2)),
          y: +((prev.pos3d.z + h / 2).toFixed(2)),
          side: nextSide,
          direction: directionFor2DSide(nextSide),
        },
      };
    });
  };

  const bodyContent = (
    <>
      {/* Заголовок */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-200 bg-slate-50/70 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Cable className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <h2 className="text-xs font-bold text-slate-900 truncate">
              Порты и клеммы
            </h2>
            <span className="text-[11px] font-mono text-slate-500 tabular-nums">
              · {connectors.length}
            </span>
          </div>
          {!embedded && (
            <p className="text-[11px] text-slate-500 font-mono truncate">{componentCode}</p>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0 relative">
          <button
            type="button"
            onClick={() => setShowPresetMenu((v) => !v)}
            title="Быстрая раскладка типовых клемм / патрубков"
            className="flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Wand2 className="w-3.5 h-3.5 text-violet-600" />
            <span>Шаблон</span>
          </button>
          <button
            type="button"
            onClick={handleAddConnector}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Точка</span>
          </button>
          {onClosePanel && (
            <button
              type="button"
              onClick={onClosePanel}
              title="Скрыть панель коннекторов"
              className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          {showPresetMenu && (
            <div className="absolute right-0 top-full mt-1.5 z-30 w-64 bg-white border border-slate-200 rounded-xl shadow-xl p-1.5 space-y-0.5">
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Типовые наборы ({w}×{h} мм)
              </div>
              {PRESET_OPTIONS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleApplyPreset(p.id)}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-slate-800">{p.label}</div>
                  <div className="text-[10px] text-slate-500">{p.desc}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Список точек */}
      <div className="max-h-36 overflow-y-auto border-b border-slate-200 p-2 bg-slate-50/40 space-y-1 shrink-0">
        {connectors.length === 0 ? (
          <div className="py-4 text-center text-xs text-slate-500">
            Точки не заданы. Выберите <span className="font-semibold text-slate-700">Шаблон</span> или нажмите <span className="font-semibold text-blue-600">+ Точка</span>.
          </div>
        ) : (
          connectors.map((c) => {
            const isActive = selected?.id === c.id;
            const isHovered = hoveredId === c.id;
            const meta = CONNECTOR_ROLE_META[c.role];
            const pipeFlag = isPipeConnector(c);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => onSelect(c.id)}
                onMouseEnter={() => onHover?.(c.id)}
                onMouseLeave={() => onHover?.(null)}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left border transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-blue-50 border-blue-300 text-slate-900'
                    : isHovered
                    ? 'bg-sky-50/70 border-sky-200 text-slate-900'
                    : 'bg-white border-slate-200/80 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    style={{ backgroundColor: meta?.colorHex || '#0891b2' }}
                    className={`w-2.5 h-2.5 shrink-0 ${pipeFlag ? 'rounded-full ring-1 ring-slate-300' : 'rounded-sm'}`}
                  />
                  <span className="font-mono text-xs font-bold truncate">{c.label}</span>
                  <span className="text-[10px] text-slate-400 font-mono truncate">
                    #{c.id}
                  </span>
                </div>
                <span className="text-[10px] font-mono text-slate-500 tabular-nums shrink-0">
                  {pipeFlag && c.pipeDiameterDn ? `DN${c.pipeDiameterDn} · ` : ''}
                  {c.inwardOffsetMm ? `-${c.inwardOffsetMm} · ` : ''}
                  ({c.pos2d.x},{c.pos2d.y})
                </span>
              </button>
            );
          })
        )}
      </div>

      {/* Панель быстрых операций и вкладок */}
      {selected && (
        <div className="px-3.5 pt-2.5 pb-2 border-b border-slate-200 bg-white space-y-2 shrink-0">
          <div className="flex items-center justify-between gap-1.5">
            {onToggleAutoSync ? (
              <button
                type="button"
                onClick={onToggleAutoSync}
                title="Автоматически пересчитывать 2D ↔ 3D при перемещении или правке координат"
                className={`flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                  autoSync2D3D
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Link2 className="w-3 h-3" />
                <span>Авто 2D↔3D</span>
              </button>
            ) : (
              <span className="text-[11px] font-mono text-slate-500 truncate">
                #{selected.id}
              </span>
            )}

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleDuplicateSelected}
                title="Дублировать коннектор со сдвигом по оси"
                className="flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-md whitespace-nowrap cursor-pointer"
              >
                <CopyPlus className="w-3 h-3 text-blue-600" />
                <span>Дубль</span>
              </button>
              <button
                type="button"
                onClick={handleMirrorSelected}
                title="Отразить симметрично по оси X"
                className="p-1 text-slate-700 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-md cursor-pointer"
              >
                <FlipHorizontal2 className="w-3.5 h-3.5 text-slate-600" />
              </button>
              <button
                type="button"
                onClick={handleDeleteSelected}
                title="Удалить выбранный коннектор"
                className="p-1 text-red-600 bg-red-50/70 border border-red-200/80 hover:bg-red-100 rounded-md cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1 p-0.5 bg-slate-100 rounded-lg border border-slate-200/80">
            <button
              type="button"
              onClick={() => setActiveTab('coords')}
              className={`py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                activeTab === 'coords'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Координаты
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('props')}
              className={`py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                activeTab === 'props'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Свойства
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('table')}
              className={`py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer tabular-nums ${
                activeTab === 'table'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Таблица ({connectors.length})
            </button>
          </div>
        </div>
      )}

      {/* Основная прокручиваемая область */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
        {selected ? (
          <>
            {activeTab === 'coords' && (
              <>
                {/* Быстрая привязка к граням корпуса */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-600">Привязать к грани</span>
                    <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                      {w}×{h}×{dimensionsMm.depth} мм
                    </span>
                  </div>
                  <div className="grid grid-cols-6 gap-1">
                    {QUICK_FACE_CHIPS.map((f) => {
                      const active = selected.pos3d.side === f.side;
                      return (
                        <button
                          key={f.side}
                          type="button"
                          onClick={() =>
                            updateSelected((p) =>
                              snapConnectorToFace(p, f.side, dimensionsMm, autoSync2D3D)
                            )
                          }
                          className={`py-1 text-[11px] font-semibold rounded-md border transition-colors cursor-pointer ${
                            active
                              ? 'bg-slate-900 border-slate-900 text-white'
                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {f.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2D SVG координаты */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      2D SVG (мм)
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={handleSnap2DToEdge}
                        title="Прижать координату к краю по текущей грани"
                        className="flex items-center gap-1 px-2 py-1 text-[10px] font-semibold bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-md whitespace-nowrap cursor-pointer"
                      >
                        <Magnet className="w-3 h-3 text-blue-600" />
                        <span>К краю</span>
                      </button>
                      <button
                        type="button"
                        onClick={onTogglePickMode2D}
                        title="Указать точку кликом на 2D-чертеже (Esc — отмена)"
                        className={`flex items-center gap-1 px-2 py-1 text-[10px] font-semibold rounded-md border whitespace-nowrap cursor-pointer ${
                          pickMode2D
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <Crosshair className="w-3 h-3" />
                        <span>{pickMode2D ? 'Отмена' : 'Клик 2D'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                        X (мм)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        value={selected.pos2d.x}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (Number.isNaN(v)) return;
                          apply2DUpdate((prev2d) => ({ ...prev2d, x: v }));
                        }}
                        className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                        Y (мм)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        value={selected.pos2d.y}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (Number.isNaN(v)) return;
                          apply2DUpdate((prev2d) => ({ ...prev2d, y: v }));
                        }}
                        className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                        Грань
                      </label>
                      <select
                        value={selected.pos2d.side}
                        onChange={(e) => {
                          const side = e.target.value as ConnectorSide2D;
                          apply2DUpdate((prev2d) => ({
                            ...prev2d,
                            side,
                            direction: directionFor2DSide(side),
                          }));
                        }}
                        className="w-full px-1.5 py-1 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                      >
                        {(Object.keys(SIDE_2D_LABELS) as ConnectorSide2D[]).map((s) => (
                          <option key={s} value={s}>
                            {SIDE_2D_LABELS[s]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* 3D координаты */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      3D Модель (мм)
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={handleSync2DFrom3D}
                        title="Скопировать 3D X/Z в 2D X/Y"
                        className="flex items-center gap-1 px-1.5 py-1 text-[10px] font-semibold bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-md whitespace-nowrap cursor-pointer"
                      >
                        <RefreshCw className="w-2.5 h-2.5 text-emerald-600" />
                        <span>3D→2D</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleSync3DFrom2D}
                        title="Скопировать 2D X/Y в 3D X/Z"
                        className="flex items-center gap-1 px-1.5 py-1 text-[10px] font-semibold bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-md whitespace-nowrap cursor-pointer"
                      >
                        <RefreshCw className="w-2.5 h-2.5 text-blue-600" />
                        <span>2D→3D</span>
                      </button>
                      {onTogglePickMode3D && (
                        <button
                          type="button"
                          onClick={onTogglePickMode3D}
                          title="Указать точку и нормаль кликом прямо по 3D-модели"
                          className={`flex items-center gap-1 px-2 py-1 text-[10px] font-semibold rounded-md border whitespace-nowrap cursor-pointer ${
                            pickMode3D
                              ? 'bg-blue-600 border-blue-600 text-white'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <Crosshair className="w-3 h-3" />
                          <span>{pickMode3D ? 'Отмена' : 'Клик 3D'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                        3D X (мм)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        value={selected.pos3d.x}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (Number.isNaN(v)) return;
                          apply3DUpdate((prev3d) => ({ ...prev3d, x: v }));
                        }}
                        className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                        3D Y (глуб.)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        value={selected.pos3d.y}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (Number.isNaN(v)) return;
                          apply3DUpdate((prev3d) => ({ ...prev3d, y: v }));
                        }}
                        className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                        3D Z (мм)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        value={selected.pos3d.z}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (Number.isNaN(v)) return;
                          apply3DUpdate((prev3d) => ({ ...prev3d, z: v }));
                        }}
                        className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5">
                    <div className="col-span-4">
                      <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                        {selectedIsPipe ? 'Ось трубы (Грань 3D)' : 'Выход провода (Грань 3D)'}
                      </label>
                      <select
                        value={selected.pos3d.side}
                        onChange={(e) => {
                          const side = e.target.value as ConnectorSide;
                          apply3DUpdate((prev3d) => ({
                            ...prev3d,
                            side,
                            direction: directionFor3DSide(side),
                          }));
                        }}
                        className="w-full px-2 py-1 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                      >
                        {(Object.keys(SIDE_3D_LABELS) as ConnectorSide[]).map((s) => (
                          <option key={s} value={s}>
                            {SIDE_3D_LABELS[s]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono text-slate-400">dx</label>
                      <input
                        type="number"
                        step="0.1"
                        value={selected.pos3d.direction.dx}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (Number.isNaN(v)) return;
                          updateSelected((p) => ({
                            ...p,
                            pos3d: {
                              ...p.pos3d,
                              direction: { ...p.pos3d.direction, dx: v },
                            },
                          }));
                        }}
                        className="w-full px-1.5 py-1 text-[11px] font-mono tabular-nums bg-white border border-slate-200 rounded"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono text-slate-400">dy</label>
                      <input
                        type="number"
                        step="0.1"
                        value={selected.pos3d.direction.dy}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (Number.isNaN(v)) return;
                          updateSelected((p) => ({
                            ...p,
                            pos3d: {
                              ...p.pos3d,
                              direction: { ...p.pos3d.direction, dy: v },
                            },
                          }));
                        }}
                        className="w-full px-1.5 py-1 text-[11px] font-mono tabular-nums bg-white border border-slate-200 rounded"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono text-slate-400">dz</label>
                      <input
                        type="number"
                        step="0.1"
                        value={selected.pos3d.direction.dz}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (Number.isNaN(v)) return;
                          updateSelected((p) => ({
                            ...p,
                            pos3d: {
                              ...p.pos3d,
                              direction: { ...p.pos3d.direction, dz: v },
                            },
                          }));
                        }}
                        className="w-full px-1.5 py-1 text-[11px] font-mono tabular-nums bg-white border border-slate-200 rounded"
                      />
                    </div>
                  </div>

                  {/* Смещение захода внутрь */}
                  <div className="pt-2.5 border-t border-slate-200/80 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] font-semibold text-slate-700">
                        {selectedIsPipe ? 'Заход трубы внутрь (мм)' : 'Заход провода в зажим (мм)'}
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const val = selected.inwardOffsetMm ?? 0;
                          onChangeConnectors(
                            connectors.map((c) => ({ ...c, inwardOffsetMm: val }))
                          );
                        }}
                        title="Применить это смещение внутрь ко всем коннекторам компонента"
                        className="px-2 py-0.5 text-[10px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded transition-colors cursor-pointer"
                      >
                        Ко всем
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min="0"
                        max="40"
                        step="0.5"
                        value={selected.inwardOffsetMm ?? 0}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          updateSelected((p) => ({
                            ...p,
                            inwardOffsetMm: Number.isNaN(v) ? 0 : v,
                          }));
                        }}
                        className="flex-1 accent-blue-600 cursor-pointer"
                      />
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.5"
                        value={selected.inwardOffsetMm ?? 0}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          updateSelected((p) => ({
                            ...p,
                            inwardOffsetMm: Number.isNaN(v) ? undefined : Math.max(0, v),
                          }));
                        }}
                        className="w-16 px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 text-right"
                      />
                    </div>

                    {(() => {
                      const eff2d = getConnectorInwardPoint2D(selected);
                      const eff3d = getConnectorInwardPoint3D(selected);
                      return (
                        <div className="px-2.5 py-1.5 bg-white border border-slate-200/80 rounded-lg text-[10px] font-mono text-slate-600 tabular-nums space-y-0.5">
                          <div className="text-slate-400">
                            Расчётная точка окончания ({selectedIsPipe ? 'труба' : 'провод'}):
                          </div>
                          <div>
                            2D: ({eff2d.x}, {eff2d.y}) · 3D: ({eff3d.x}, {eff3d.y}, {eff3d.z}) мм
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </>
            )}

            {activeTab === 'props' && (
              <div className="space-y-3">
                {/* Переключатель типа */}
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200/80">
                  <button
                    type="button"
                    onClick={() =>
                      updateSelected((p) => {
                        const nextRole: ConnectorRole = ELECTRICAL_ROLES.includes(p.role)
                          ? p.role
                          : 'universal';
                        return {
                          ...p,
                          connectorKind: 'electrical' as ConnectorKind,
                          role: nextRole,
                          clampType:
                            p.clampType === 'screw' ||
                            p.clampType === 'spring' ||
                            p.clampType === 'busbar' ||
                            p.clampType === 'lug'
                              ? p.clampType
                              : 'screw',
                        };
                      })
                    }
                    className={`flex items-center justify-center gap-1.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                      !selectedIsPipe
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Zap className="w-3 h-3 text-amber-500" />
                    <span>Электр. клемма</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateSelected((p) => {
                        const nextRole: ConnectorRole = PIPE_ROLES.includes(p.role)
                          ? p.role
                          : 'pipe_supply';
                        return {
                          ...p,
                          connectorKind: 'pipe' as ConnectorKind,
                          role: nextRole,
                          clampType:
                            p.clampType && p.clampType in PIPE_CLAMP_LABELS
                              ? p.clampType
                              : 'thread_female',
                          pipeDiameterDn: p.pipeDiameterDn ?? 20,
                          pipeThread: p.pipeThread ?? 'G 3/4"',
                          flowDirection: p.flowDirection ?? 'inlet',
                          medium: p.medium ?? 'hot_water',
                          defaultWireColor:
                            CONNECTOR_ROLE_META[nextRole]?.defaultWireHex ?? '#dc2626',
                        };
                      })
                    }
                    className={`flex items-center justify-center gap-1.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                      selectedIsPipe
                        ? 'bg-white text-sky-800 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Droplets className="w-3 h-3 text-sky-600" />
                    <span>Трубный порт</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                      ID (уникальный)
                    </label>
                    <input
                      type="text"
                      value={selected.id}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        if (!nextId.trim()) return;
                        const prevId = selected.id;
                        onChangeConnectors(
                          connectors.map((c) => (c.id === prevId ? { ...c, id: nextId } : c))
                        );
                        onSelect(nextId);
                      }}
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                      Маркировка (Label)
                    </label>
                    <input
                      type="text"
                      value={selected.label}
                      onChange={(e) =>
                        updateSelected((p) => ({ ...p, label: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                      {selectedIsPipe ? 'Назначение патрубка' : 'Назначение цепи'}
                    </label>
                    <select
                      value={selected.role}
                      onChange={(e) => {
                        const role = e.target.value as ConnectorRole;
                        const isPipeRole = role.startsWith('pipe_');
                        updateSelected((p) => ({
                          ...p,
                          connectorKind: isPipeRole ? 'pipe' : 'electrical',
                          role,
                          defaultWireColor:
                            CONNECTOR_ROLE_META[role]?.defaultWireHex ?? p.defaultWireColor,
                        }));
                      }}
                      className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                    >
                      {(selectedIsPipe ? PIPE_ROLES : ELECTRICAL_ROLES).map((roleKey) => (
                        <option key={roleKey} value={roleKey}>
                          {CONNECTOR_ROLE_META[roleKey].label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                      {selectedIsPipe ? 'Контур / Линия' : 'Полюс / Группа'}
                    </label>
                    <input
                      type="text"
                      value={selected.terminalGroup ?? ''}
                      placeholder={selectedIsPipe ? 'Котёл, Обратка...' : 'L1, N, K1...'}
                      onChange={(e) =>
                        updateSelected((p) => ({ ...p, terminalGroup: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                {selectedIsPipe ? (
                  <div className="space-y-2">
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                          Диаметр DN
                        </label>
                        <input
                          type="number"
                          step="5"
                          min="8"
                          max="300"
                          value={selected.pipeDiameterDn ?? ''}
                          onChange={(e) =>
                            updateSelected((p) => ({
                              ...p,
                              pipeDiameterDn:
                                e.target.value === '' ? undefined : parseInt(e.target.value, 10),
                            }))
                          }
                          className="w-full px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                          Резьба / Фланец
                        </label>
                        <input
                          type="text"
                          value={selected.pipeThread ?? ''}
                          placeholder='G 3/4"'
                          onChange={(e) =>
                            updateSelected((p) => ({ ...p, pipeThread: e.target.value }))
                          }
                          className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                          Присоединение
                        </label>
                        <select
                          value={
                            selected.clampType && selected.clampType in PIPE_CLAMP_LABELS
                              ? selected.clampType
                              : 'thread_female'
                          }
                          onChange={(e) =>
                            updateSelected((p) => ({
                              ...p,
                              clampType: e.target.value as ConnectorClampType,
                            }))
                          }
                          className="w-full px-1.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                        >
                          {Object.entries(PIPE_CLAMP_LABELS).map(([k, lbl]) => (
                            <option key={k} value={k}>
                              {lbl}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                          Направление потока
                        </label>
                        <select
                          value={selected.flowDirection ?? 'inlet'}
                          onChange={(e) =>
                            updateSelected((p) => ({
                              ...p,
                              flowDirection: e.target.value as PipeFlowDirection,
                            }))
                          }
                          className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                        >
                          {Object.entries(PIPE_FLOW_LABELS).map(([k, lbl]) => (
                            <option key={k} value={k}>
                              {lbl}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                          Среда / Теплоноситель
                        </label>
                        <select
                          value={selected.medium ?? 'hot_water'}
                          onChange={(e) =>
                            updateSelected((p) => ({
                              ...p,
                              medium: e.target.value as PipeMedium,
                            }))
                          }
                          className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                        >
                          {Object.entries(PIPE_MEDIUM_LABELS).map(([k, lbl]) => (
                            <option key={k} value={k}>
                              {lbl}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                        Мин. сечение (мм²)
                      </label>
                      <input
                        type="number"
                        step="0.25"
                        min="0.1"
                        value={selected.wireSectionMinMm2 ?? ''}
                        onChange={(e) =>
                          updateSelected((p) => ({
                            ...p,
                            wireSectionMinMm2:
                              e.target.value === '' ? undefined : parseFloat(e.target.value),
                          }))
                        }
                        className="w-full px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                        Макс. сечение (мм²)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min="0.5"
                        value={selected.wireSectionMaxMm2 ?? ''}
                        onChange={(e) =>
                          updateSelected((p) => ({
                            ...p,
                            wireSectionMaxMm2:
                              e.target.value === '' ? undefined : parseFloat(e.target.value),
                          }))
                        }
                        className="w-full px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                        Тип зажима
                      </label>
                      <select
                        value={selected.clampType ?? 'screw'}
                        onChange={(e) =>
                          updateSelected((p) => ({
                            ...p,
                            clampType: e.target.value as ConnectorClampType,
                          }))
                        }
                        className="w-full px-1.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                      >
                        <option value="screw">Винт</option>
                        <option value="spring">Пружина</option>
                        <option value="busbar">Шина</option>
                        <option value="lug">Наконечник</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                        Момент (Н·м)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        value={selected.torqueNm ?? ''}
                        onChange={(e) =>
                          updateSelected((p) => ({
                            ...p,
                            torqueNm:
                              e.target.value === '' ? undefined : parseFloat(e.target.value),
                          }))
                        }
                        className="w-full px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>
                )}

                {/* Цвет провода / потока */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-medium text-slate-600">
                      {selectedIsPipe ? 'Цвет трубы / потока' : 'Цвет провода по умолчанию'}
                    </label>
                    <span className="text-[10px] font-mono text-slate-500">
                      {selected.defaultWireColor || '#334155'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={selected.defaultWireColor || '#334155'}
                      onChange={(e) =>
                        updateSelected((p) => ({ ...p, defaultWireColor: e.target.value }))
                      }
                      className="w-7 h-7 rounded border border-slate-200 cursor-pointer shrink-0 p-0.5 bg-white"
                    />
                    <div className="flex flex-wrap items-center gap-1">
                      {(selectedIsPipe ? PIPE_COLOR_PRESETS : WIRE_COLOR_PRESETS).map((preset) => (
                        <button
                          key={preset.hex}
                          type="button"
                          title={preset.name}
                          onClick={() =>
                            updateSelected((p) => ({ ...p, defaultWireColor: preset.hex }))
                          }
                          style={{ backgroundColor: preset.hex }}
                          className={`w-5 h-5 rounded border cursor-pointer ${
                            selected.defaultWireColor === preset.hex
                              ? 'border-blue-600 ring-2 ring-blue-300'
                              : 'border-slate-300'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'table' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-600">
                    Массовая правка ({connectors.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const depthY = selected.pos3d.y;
                      onChangeConnectors(
                        connectors.map((c) => ({
                          ...c,
                          pos3d: { ...c.pos3d, y: depthY },
                        }))
                      );
                    }}
                    title="Выровнять глубину 3D Y у всех точек по выбранной"
                    className="px-2 py-0.5 text-[10px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
                  >
                    Выровнять Y ({selected.pos3d.y} мм)
                  </button>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="px-2 py-1.5 font-semibold">Метка</th>
                        <th className="px-2 py-1.5 font-semibold">Грань</th>
                        <th className="px-2 py-1.5 font-semibold text-right">Заход</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {connectors.map((c) => {
                        const isActive = c.id === selected.id;
                        return (
                          <tr
                            key={c.id}
                            onClick={() => onSelect(c.id)}
                            className={`cursor-pointer ${
                              isActive ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="px-2 py-1">
                              <input
                                type="text"
                                value={c.label}
                                onChange={(e) =>
                                  onChangeConnectors(
                                    connectors.map((x) =>
                                      x.id === c.id ? { ...x, label: e.target.value } : x
                                    )
                                  )
                                }
                                className="w-full px-1.5 py-0.5 text-[11px] font-mono bg-white border border-slate-200 rounded"
                              />
                            </td>
                            <td className="px-2 py-1 font-mono text-slate-600">
                              {c.pos3d.side}
                            </td>
                            <td className="px-2 py-1 text-right">
                              <input
                                type="number"
                                step="0.5"
                                min="0"
                                value={c.inwardOffsetMm ?? 0}
                                onChange={(e) => {
                                  const v = parseFloat(e.target.value);
                                  onChangeConnectors(
                                    connectors.map((x) =>
                                      x.id === c.id
                                        ? { ...x, inwardOffsetMm: Number.isNaN(v) ? 0 : Math.max(0, v) }
                                        : x
                                    )
                                  );
                                }}
                                className="w-14 px-1 py-0.5 text-[11px] font-mono tabular-nums text-right bg-white border border-slate-200 rounded"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="py-10 text-center text-xs text-slate-500">
            Выберите коннектор на 2D/3D-модели или добавьте новую точку подключения.
          </div>
        )}
      </div>

      {/* Подвал сохранения */}
      <div className="p-3 border-t border-slate-200 bg-slate-50 space-y-2 shrink-0">
        {saveStatus === 'error' && saveError && (
          <div className="flex items-center gap-1.5 p-2 text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-lg">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{saveError}</span>
          </div>
        )}

        <div className="flex items-center gap-2">
          {hasUnsavedChanges && onReset && (
            <button
              type="button"
              onClick={onReset}
              disabled={isSaving}
              title="Отменить несохранённые правки коннекторов"
              className="flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Сброс</span>
            </button>
          )}

          <button
            type="button"
            onClick={onSave}
            disabled={isSaving}
            className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
              saveStatus === 'saved' && !hasUnsavedChanges
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : hasUnsavedChanges
                ? 'bg-blue-600 text-white hover:bg-blue-700'
                : 'bg-slate-900 text-white hover:bg-slate-800'
            }`}
          >
            {isSaving ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Сохранение...</span>
              </>
            ) : saveStatus === 'saved' && !hasUnsavedChanges ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Сохранено</span>
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5" />
                <span>
                  {hasUnsavedChanges
                    ? 'Сохранить (Ctrl+S)'
                    : 'Сохранить в каталог'}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </>
  );

  if (embedded) {
    return <div className="flex-1 min-h-0 flex flex-col overflow-hidden">{bodyContent}</div>;
  }

  return (
    <aside className="w-full lg:w-[370px] xl:w-[390px] shrink-0 h-full bg-white border-t lg:border-t-0 lg:border-l border-slate-200 flex flex-col overflow-hidden">
      {bodyContent}
    </aside>
  );
}
