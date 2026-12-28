'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  RotateCcw,
  Power,
  Ruler,
  Layers,
  Sliders,
  AlertTriangle,
  CheckCircle2,
  ToggleLeft,
  ToggleRight,
  ChevronDown,
  ChevronUp,
  GripHorizontal,
  Braces,
  Eye,
  ShieldCheck,
  Maximize2,
  Crosshair,
  Grid3x3,
  Waves,
  Cable,
} from 'lucide-react';
import type {
  ComponentConnector,
  ConnectorSide,
  Geometry3DSpec,
  LibraryComponent,
} from '@/lib/library-types';
import { CONNECTOR_ROLE_META, isPipeConnector } from '@/lib/connectors-utils';
import { buildModelFrom3DJson } from '@/lib/geometry3d-builder';
import {
  REVIT_MIN_CURVE_MM,
  inspectRevitDiffOverlays,
  sanitizeGeometry3DForRevit,
  type RevitSanitizationReport,
} from '@/lib/revit-geometry-sanitizer';
import { flexConnectorsForDimensions, flexGeometry3DSpec } from '@/lib/parametric-flex';
import type { PickedSceneElement } from '@/lib/ai-copilot-types';
import type { DirectPreviewMesh } from '@/lib/cad-client-preview';
import { resolveComponentCapabilities } from '@/lib/category-profiles';
import type { FrameParametricState } from '@/lib/parametric-frame';
import type { FloorBoxParametricState } from '@/lib/parametric-floor-box';
import type { LightingParametricState } from '@/lib/parametric-lighting';
import {
  type SlotDiffuserParametricState,
  resolveSlotDiffuserAerodynamics,
} from '@/lib/parametric-ventilation';
import type { WaterOutletParametricState } from '@/lib/parametric-water-outlet';
import type { ManifoldParametricState } from '@/lib/parametric-manifold';
import {
  buildVentilationCfdEnvironment,
  type VentCfdController,
} from '@/lib/ventilation-cfd-3d';
import type { SyncedOrbitCamera } from '@bgd/viewer-sdk';

export interface LegacyClockInfo {
  mode: 'deterministic-stepped' | 'static' | 'non-deterministic-unsupported';
  note: string;
  hasTick: boolean;
  usesNonDeterministicClock: boolean;
}

export interface LegacyCompareState {
  isPowered?: boolean;
  displayMode?: 'normal' | 'set' | 'all8';
  faultSim?: boolean;
  switchOn?: boolean;
  avrSource?: 'input1' | 'input2' | 'fault';
}

export interface Parametric3DState {
  dnSize?: number;
  mixPosition?: number;
  portMode?: 'L' | 'T';
  handleAngleDeg?: number;
  frameConfig?: FrameParametricState;
  floorBoxConfig?: FloorBoxParametricState;
  lightingConfig?: LightingParametricState;
  ventConfig?: SlotDiffuserParametricState;
  waterOutletConfig?: WaterOutletParametricState;
  manifoldConfig?: ManifoldParametricState;
}

export interface PickPlace3DHit {
  x: number;
  y: number;
  z: number;
  side: ConnectorSide;
  direction: { dx: number; dy: number; dz: number };
}

interface Component3DViewerProps {
  component: LibraryComponent;
  directMeshes?: DirectPreviewMesh[];
  showConnectors?: boolean;
  connectors?: ComponentConnector[];
  selectedConnectorId?: string | null;
  hoveredConnectorId?: string | null;
  onSelectConnector?: (id: string) => void;
  onHoverConnector?: (id: string | null) => void;
  parametricState?: Parametric3DState;
  pickMode3D?: boolean;
  onPickPlace3D?: (hit: PickPlace3DHit) => void;
  onCancelPickMode3D?: () => void;
  hiddenPartIndices?: number[];
  selectedPartIndex?: number | null;
  partInspectMode?: boolean;
  onSelectPart?: (partIndex: number) => void;
  onCancelPartInspectMode?: () => void;
  revitDiffEnabled?: boolean;
  rawGeometrySpec?: Geometry3DSpec | null;
  aiPickMode?: boolean;
  pickedPartNodeIndices?: number[];
  pickedConnectorIds?: string[];
  onPickElementForAi?: (picked: PickedSceneElement) => void;
  onCancelAiPickMode?: () => void;
  deterministicTimeSec?: number;
  syncedCamera?: SyncedOrbitCamera | null;
  onCameraChange?: (cam: SyncedOrbitCamera) => void;
  onLegacyClockInfo?: (info: LegacyClockInfo) => void;
  compareState?: LegacyCompareState;
}

interface DynamicModelHandle {
  group: THREE.Group;
  dimensionsGroup?: THREE.Group;
  updateState?: (state: Record<string, unknown>) => void;
  tick?: (delta: number) => void;
}

function createDinRailGroup(widthUnits: number): THREE.Group {
  const railLength = Math.max(12, widthUnits + 4.5);
  const railGroup = new THREE.Group();
  railGroup.name = 'DIN_Rail_TS35';

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xb8c2cc,
    roughness: 0.28,
    metalness: 0.85,
  });

  // Профиль DIN-рейки TS 35×7.5 (ширина 3.5 ед., высота 0.75 ед., полки 0.45 ед.)
  const shape = new THREE.Shape();
  shape.moveTo(-1.75, 0.75);
  shape.lineTo(-1.35, 0.75);
  shape.lineTo(-1.35, 0.14);
  shape.lineTo(1.35, 0.14);
  shape.lineTo(1.35, 0.75);
  shape.lineTo(1.75, 0.75);
  shape.lineTo(1.75, 0.62);
  shape.lineTo(1.22, 0.62);
  shape.lineTo(1.22, 0.0);
  shape.lineTo(-1.22, 0.0);
  shape.lineTo(-1.22, 0.62);
  shape.lineTo(-1.75, 0.62);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: railLength,
    bevelEnabled: false,
  });
  geo.rotateY(Math.PI / 2);
  geo.translate(-railLength / 2, 0.02, 0);

  const railMesh = new THREE.Mesh(geo, steelMat);
  railMesh.castShadow = true;
  railMesh.receiveShadow = true;
  railGroup.add(railMesh);

  // Перфорация на спинке DIN-рейки
  const slotMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.7,
  });
  const slotCount = Math.floor(railLength / 1.4);
  const startX = -((slotCount - 1) * 1.4) / 2;
  for (let i = 0; i < slotCount; i++) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.04, 0.48), slotMat);
    slot.position.set(startX + i * 1.4, 0.16, 0);
    railGroup.add(slot);
  }

  return railGroup;
}

function createAutoDimensionsFromBox(group: THREE.Group, dimsMm?: { width: number; height: number; depth: number }): THREE.Group {
  const box = new THREE.Box3().setFromObject(group);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const wMm = dimsMm?.width ?? +(size.x * 10).toFixed(1);
  const hMm = dimsMm?.height ?? +(size.z * 10).toFixed(1);
  const dMm = dimsMm?.depth ?? +(size.y * 10).toFixed(1);

  const dimGroup = new THREE.Group();
  const dimMat = new THREE.LineBasicMaterial({ color: 0x2563eb });

  const mkLabel = (text: string) => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const cx = c.getContext('2d');
    if (cx) {
      cx.fillStyle = 'rgba(255, 255, 255, 0.96)';
      cx.beginPath();
      cx.roundRect(10, 8, 236, 48, 12);
      cx.fill();
      cx.strokeStyle = '#2563eb';
      cx.lineWidth = 3;
      cx.stroke();
      cx.fillStyle = '#1e3a8a';
      cx.font = 'bold 25px Arial, sans-serif';
      cx.textAlign = 'center';
      cx.fillText(text, 128, 41);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
    sprite.scale.set(2.1, 0.52, 1);
    return sprite;
  };

  // Ширина (X)
  const wZ = box.max.z + 0.9;
  const wPts = [
    new THREE.Vector3(box.min.x, 0.1, box.max.z + 0.3),
    new THREE.Vector3(box.min.x, 0.1, wZ),
    new THREE.Vector3(box.max.x, 0.1, wZ),
    new THREE.Vector3(box.max.x, 0.1, box.max.z + 0.3),
  ];
  dimGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(wPts), dimMat));
  const lblW = mkLabel(`${wMm} мм`);
  lblW.position.set(center.x, 0.45, wZ);
  dimGroup.add(lblW);

  // Высота по DIN (Z)
  const hX = box.max.x + 0.9;
  const hPts = [
    new THREE.Vector3(box.max.x + 0.3, 0.1, box.min.z),
    new THREE.Vector3(hX, 0.1, box.min.z),
    new THREE.Vector3(hX, 0.1, box.max.z),
    new THREE.Vector3(box.max.x + 0.3, 0.1, box.max.z),
  ];
  dimGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(hPts), dimMat));
  const lblH = mkLabel(`${hMm} мм`);
  lblH.position.set(hX + 0.3, 0.45, center.z);
  dimGroup.add(lblH);

  // Глубина (Y)
  const dPts = [
    new THREE.Vector3(box.max.x + 0.3, box.min.y, box.min.z),
    new THREE.Vector3(hX, box.min.y, box.min.z),
    new THREE.Vector3(hX, box.max.y, box.min.z),
    new THREE.Vector3(box.max.x + 0.3, box.max.y, box.min.z),
  ];
  dimGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(dPts), dimMat));
  const lblD = mkLabel(`${dMm} мм`);
  lblD.position.set(hX + 0.35, center.y, box.min.z);
  dimGroup.add(lblD);

  dimGroup.visible = false;
  return dimGroup;
}

function buildFallbackModelFromSvg(component: LibraryComponent): DynamicModelHandle {
  const dims = component.meta.dimensionsMm ?? { width: 36, height: 85, depth: 67.5 };
  const W = Math.max(1.2, dims.width / 10);
  const L = Math.max(2.0, dims.height / 10);
  const D = Math.max(1.5, dims.depth / 10);
  const halfL = L / 2;

  const group = new THREE.Group();
  group.name = component.code;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.38,
    metalness: 0.04,
  });

  const profile = new THREE.Shape();
  profile.moveTo(-halfL + 0.14, 0.22);
  profile.lineTo(-halfL, 1.1);
  profile.lineTo(-halfL, Math.min(D - 1.5, 4.9));
  profile.lineTo(-Math.min(halfL * 0.55, 2.25), Math.min(D - 1.3, 5.1));
  profile.lineTo(-Math.min(halfL * 0.55, 2.25), D);
  profile.lineTo(Math.min(halfL * 0.55, 2.25), D);
  profile.lineTo(Math.min(halfL * 0.55, 2.25), Math.min(D - 1.3, 5.1));
  profile.lineTo(halfL, Math.min(D - 1.5, 4.9));
  profile.lineTo(halfL, 1.1);
  profile.lineTo(halfL - 0.14, 0.22);
  profile.lineTo(1.75, 0.22);
  profile.lineTo(1.75, 0.85);
  profile.lineTo(-1.75, 0.85);
  profile.lineTo(-1.75, 0.22);
  profile.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(profile, {
    steps: 1,
    depth: W,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  bodyGeo.rotateY(Math.PI / 2);
  bodyGeo.translate(-W / 2, 0, 0);

  const mesh = new THREE.Mesh(bodyGeo, bodyMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  // Рендерим SVG прямо на лицевую плоскость
  if (component.svgContent) {
    const svgBlob = new Blob([component.svgContent], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = Math.round((512 * L) / W);
    const ctx = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;

    const facePlane = new THREE.Mesh(
      new THREE.PlaneGeometry(W - 0.06, L - 0.1),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 })
    );
    facePlane.rotation.x = -Math.PI / 2;
    facePlane.position.set(0, D + 0.03, 0);
    group.add(facePlane);

    img.onload = () => {
      if (ctx) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        tex.needsUpdate = true;
      }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  }

  return { group };
}

function evaluateDynamic3DModule(code: string): DynamicModelHandle {
  // Поддержка ES module `export default function ...` и CommonJS / простых функций
  let transformed = code
    .replace(/export\s+default\s+function\s*([a-zA-Z0-9_$]*)/, 'const __exportedModel = function $1')
    .replace(/export\s+default\s+/, 'const __exportedModel = ');

  if (!transformed.includes('__exportedModel')) {
    const fnMatch = transformed.match(/function\s+([a-zA-Z0-9_$]+)\s*\(\s*THREE/);
    if (fnMatch) {
      transformed += `\nconst __exportedModel = ${fnMatch[1]};`;
    }
  }

  const factory = new Function(
    'THREE',
    `
    "use strict";
    const module = { exports: {} };
    const exports = module.exports;
    ${transformed}
    if (typeof __exportedModel === 'function') return __exportedModel(THREE);
    if (typeof module.exports === 'function') return module.exports(THREE);
    if (typeof createModel === 'function') return createModel(THREE);
    throw new Error('В файле 3d.js не найдена функция createModel(THREE)');
    `
  );

  const result = factory(THREE);
  if (result instanceof THREE.Group || result?.isObject3D) {
    return { group: result as THREE.Group };
  }
  if (result && result.group) {
    return result as DynamicModelHandle;
  }
  throw new Error('3D-модель должна возвращать THREE.Group или { group }');
}

function buildModelFromDirectMeshes(
  meshes: DirectPreviewMesh[],
  code: string
): DynamicModelHandle {
  const group = new THREE.Group();
  group.name = code;
  const totalTris = meshes.reduce((acc, m) => acc + m.triangleCount, 0);
  const enableShadows = totalTris <= 100000;

  for (const m of meshes) {
    const posUnits = new Float32Array(m.positionsMm.length);
    for (let i = 0; i < m.positionsMm.length; i++) {
      posUnits[i] = m.positionsMm[i] / 10;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(posUnits, 3));
    if (m.indices.length > 0) {
      geo.setIndex(new THREE.BufferAttribute(m.indices, 1));
    }
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: m.colorHex || '#94a3b8',
      roughness: 0.36,
      metalness: 0.25,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = m.name;
    mesh.userData.partIndex = m.partIndex;
    mesh.castShadow = enableShadows;
    mesh.receiveShadow = enableShadows;
    group.add(mesh);
  }

  return { group };
}

function disposeObject3D(root: THREE.Object3D) {
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh || (obj as THREE.Line).isLine || (obj as THREE.Sprite).isSprite) {
      const renderable = obj as THREE.Mesh;
      renderable.geometry?.dispose?.();
      const mats = Array.isArray(renderable.material)
        ? renderable.material
        : [renderable.material];
      mats.forEach((m) => {
        if (!m) return;
        const std = m as THREE.MeshStandardMaterial;
        std.map?.dispose?.();
        std.emissiveMap?.dispose?.();
        std.normalMap?.dispose?.();
        m.dispose?.();
      });
    }
  });
}

export default function Component3DViewer({
  component,
  directMeshes,
  showConnectors = false,
  connectors = [],
  selectedConnectorId = null,
  hoveredConnectorId = null,
  onSelectConnector,
  onHoverConnector,
  parametricState,
  pickMode3D = false,
  onPickPlace3D,
  onCancelPickMode3D,
  hiddenPartIndices = [],
  selectedPartIndex = null,
  partInspectMode = false,
  onSelectPart,
  onCancelPartInspectMode,
  revitDiffEnabled = false,
  rawGeometrySpec = null,
  aiPickMode = false,
  pickedPartNodeIndices = [],
  pickedConnectorIds = [],
  onPickElementForAi,
  onCancelAiPickMode,
  deterministicTimeSec,
  syncedCamera = null,
  onCameraChange,
  onLegacyClockInfo,
  compareState,
}: Component3DViewerProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const modelHandleRef = useRef<DynamicModelHandle | null>(null);
  const dinRailRef = useRef<THREE.Group | null>(null);
  const floorGridRef = useRef<THREE.GridHelper | null>(null);
  const dimsGroupRef = useRef<THREE.Group | null>(null);
  const connectorsGroupRef = useRef<THREE.Group | null>(null);
  const revitDiffGroupRef = useRef<THREE.Group | null>(null);
  const onSelectConnectorRef = useRef(onSelectConnector);
  const onHoverConnectorRef = useRef(onHoverConnector);
  const onPickPlace3DRef = useRef(onPickPlace3D);
  const pickMode3DRef = useRef(pickMode3D);
  const partInspectModeRef = useRef(partInspectMode);
  const onSelectPartRef = useRef(onSelectPart);
  const aiPickModeRef = useRef(aiPickMode);
  const onPickElementForAiRef = useRef(onPickElementForAi);
  const onCameraChangeRef = useRef(onCameraChange);
  const onLegacyClockInfoRef = useRef(onLegacyClockInfo);
  const cameraObjRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsObjRef = useRef<OrbitControls | null>(null);
  const maxSpanRef = useRef<number>(10);
  const centerRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const applyingExternalCamRef = useRef(false);
  const lastAppliedSeqRef = useRef<number>(-1);
  const localSenderIdRef = useRef('legacy-viewport');
  const localSeqRef = useRef(0);
  const deterministicTimeRef = useRef<number | undefined>(deterministicTimeSec);
  const componentIdRef = useRef(component.id);
  const active3DSpecRef = useRef<Geometry3DSpec | null>(null);
  const connectorsListRef = useRef<ComponentConnector[]>(connectors);
  const savedCameraRef = useRef<{
    componentId: string;
    pos: THREE.Vector3;
    target: THREE.Vector3;
    maxSpan?: number;
    viewKey?: string;
  } | null>(null);

  useEffect(() => {
    onSelectConnectorRef.current = onSelectConnector;
  }, [onSelectConnector]);
  useEffect(() => {
    onHoverConnectorRef.current = onHoverConnector;
  }, [onHoverConnector]);
  useEffect(() => {
    onPickPlace3DRef.current = onPickPlace3D;
  }, [onPickPlace3D]);
  useEffect(() => {
    pickMode3DRef.current = pickMode3D;
  }, [pickMode3D]);
  useEffect(() => {
    partInspectModeRef.current = partInspectMode;
  }, [partInspectMode]);
  useEffect(() => {
    onSelectPartRef.current = onSelectPart;
  }, [onSelectPart]);
  useEffect(() => {
    aiPickModeRef.current = aiPickMode;
  }, [aiPickMode]);
  useEffect(() => {
    onPickElementForAiRef.current = onPickElementForAi;
  }, [onPickElementForAi]);
  useEffect(() => {
    onCameraChangeRef.current = onCameraChange;
  }, [onCameraChange]);
  useEffect(() => {
    onLegacyClockInfoRef.current = onLegacyClockInfo;
  }, [onLegacyClockInfo]);
  useEffect(() => {
    deterministicTimeRef.current = deterministicTimeSec;
  }, [deterministicTimeSec]);
  useEffect(() => {
    componentIdRef.current = component.id;
  }, [component.id]);

  const [sceneVersion, setSceneVersion] = useState(0);

  const cameraStateRef = useRef<{
    targetPos: THREE.Vector3 | null;
    targetLook: THREE.Vector3 | null;
  }>({ targetPos: null, targetLook: null });

  const [isWebglLost, setIsWebglLost] = useState(false);
  const [modelError, setModelError] = useState<string | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);

  // Интерактивное состояние приборов
  const [isPowered, setIsPowered] = useState(true);
  const [displayMode, setDisplayMode] = useState<'normal' | 'set' | 'all8'>('normal');
  const [faultSim, setFaultSim] = useState(false);
  const [switchOn, setSwitchOn] = useState(true);
  const [avrSource, setAvrSource] = useState<'input1' | 'input2' | 'fault'>('input1');
  const compCaps = useMemo(() => resolveComponentCapabilities(component), [component]);
  const supportsDinRail = compCaps.supportsDinModules;

  const [xrayMode, setXrayMode] = useState(false);
  const [showDimensions, setShowDimensions] = useState(false);
  const [showDinRail, setShowDinRail] = useState(() => compCaps.supportsDinModules);
  const [showFloorGrid, setShowFloorGrid] = useState(
    () => compCaps.domain === 'furniture' || compCaps.domain === 'architecture' || compCaps.domain === 'generic'
  );
  const [wireframe, setWireframe] = useState(false);
  const [renderSource3D, setRenderSource3D] = useState<'auto' | 'js' | 'json'>('auto');

  // Превью Revit >= 0.85 мм и тест параметрики (Flex Test)
  const baseWidthMm =
    component.geometry3dJson?.dimensionsMm?.width ?? component.meta.dimensionsMm?.width ?? 36;
  const baseHeightMm =
    component.geometry3dJson?.dimensionsMm?.height ?? component.meta.dimensionsMm?.height ?? 85;
  const baseDepthMm =
    component.geometry3dJson?.dimensionsMm?.depth ?? component.meta.dimensionsMm?.depth ?? 67.5;

  const [revitPreview, setRevitPreview] = useState(false);
  const [showRevitDiff, setShowRevitDiff] = useState(false);
  const [sleevesMode, setSleevesMode] = useState<'auto' | 'on' | 'off'>('auto');
  const [showFlexPanel, setShowFlexPanel] = useState(false);
  const [flexDims, setFlexDims] = useState({
    widthMm: baseWidthMm,
    heightMm: baseHeightMm,
    depthMm: baseDepthMm,
  });
  const [appliedFlexDims, setAppliedFlexDims] = useState({
    widthMm: baseWidthMm,
    heightMm: baseHeightMm,
    depthMm: baseDepthMm,
  });

  useEffect(() => {
    const t = window.setTimeout(() => {
      setAppliedFlexDims(flexDims);
    }, 90);
    return () => window.clearTimeout(t);
  }, [flexDims]);

  const flexIsActive =
    Boolean(component.geometry3dJson) &&
    (Math.abs(appliedFlexDims.widthMm - baseWidthMm) > 0.05 ||
      Math.abs(appliedFlexDims.heightMm - baseHeightMm) > 0.05 ||
      Math.abs(appliedFlexDims.depthMm - baseDepthMm) > 0.05);

  const active3D = useMemo<{
    spec: Geometry3DSpec | null;
    report: RevitSanitizationReport | null;
    effectiveConnectors: ComponentConnector[];
  }>(() => {
    if (!component.geometry3dJson) {
      return {
        spec: null,
        report: null,
        effectiveConnectors: connectors,
      };
    }

    const baseDims = { width: baseWidthMm, height: baseHeightMm, depth: baseDepthMm };
    const flexedSpec = flexIsActive
      ? flexGeometry3DSpec(component.geometry3dJson, appliedFlexDims)
      : component.geometry3dJson;
    const flexedConns = flexIsActive
      ? flexConnectorsForDimensions(connectors, baseDims, appliedFlexDims)
      : connectors;

    if (revitPreview) {
      const sanitized = sanitizeGeometry3DForRevit(flexedSpec);
      return {
        spec: sanitized.spec,
        report: sanitized.report,
        effectiveConnectors: flexedConns,
      };
    }

    return {
      spec: flexedSpec,
      report: null,
      effectiveConnectors: flexedConns,
    };
  }, [
    component.geometry3dJson,
    connectors,
    flexIsActive,
    appliedFlexDims,
    baseWidthMm,
    baseHeightMm,
    baseDepthMm,
    revitPreview,
  ]);

  useEffect(() => {
    active3DSpecRef.current = active3D.spec ?? component.geometry3dJson ?? null;
    connectorsListRef.current = active3D.effectiveConnectors;
  }, [active3D, component.geometry3dJson]);

  const effective3DSource: 'direct' | 'js' | 'json' | 'svg' =
    (revitPreview || flexIsActive) && component.geometry3dJson
      ? 'json'
      : directMeshes && directMeshes.length > 0
      ? 'direct'
      : renderSource3D === 'json' && component.geometry3dJson
      ? 'json'
      : renderSource3D === 'js' && component.code3dContent
      ? 'js'
      : component.code3dContent
      ? 'js'
      : component.geometry3dJson
      ? 'json'
      : 'svg';

  const [telemetry, setTelemetry] = useState({
    v1: 230,
    v2: 230,
    v3: 230,
    a1: 16.0,
    a2: 16.0,
    a3: 16.0,
    relayClosed: true,
  });

  const features = component.meta.interactiveFeatures ?? [];
  const hasMrvaControls = features.includes('displayMode') || features.includes('power');
  const hasSwitchControl = features.includes('switchToggle');
  const hasAvrControls = features.includes('avrSource');
  const hasXrayControl = features.includes('xrayCut');

  // Сброс состояний симуляции при переключении компонента
  const [prevId, setPrevId] = useState(component.id);
  if (prevId !== component.id) {
    setPrevId(component.id);
    setIsPowered(true);
    setDisplayMode('normal');
    setFaultSim(false);
    setSwitchOn(true);
    setAvrSource('input1');
    setXrayMode(false);
    setShowDinRail(compCaps.supportsDinModules);
    setShowFloorGrid(
      compCaps.domain === 'furniture' ||
        compCaps.domain === 'architecture' ||
        compCaps.domain === 'generic'
    );
    setModelError(null);
    setRenderSource3D('auto');
    setRevitPreview(false);
    setShowRevitDiff(false);
    setSleevesMode('auto');
    setShowFlexPanel(false);
    const nextW =
      component.geometry3dJson?.dimensionsMm?.width ?? component.meta.dimensionsMm?.width ?? 36;
    const nextH =
      component.geometry3dJson?.dimensionsMm?.height ?? component.meta.dimensionsMm?.height ?? 85;
    const nextD =
      component.geometry3dJson?.dimensionsMm?.depth ?? component.meta.dimensionsMm?.depth ?? 67.5;
    setFlexDims({ widthMm: nextW, heightMm: nextH, depthMm: nextD });
    setAppliedFlexDims({ widthMm: nextW, heightMm: nextH, depthMm: nextD });
  }

  const effectiveShowSleeves =
    sleevesMode === 'on' || (sleevesMode === 'auto' && showConnectors);
  const effectiveRenderConnectorsOverlay =
    (showConnectors || effectiveShowSleeves) && active3D.effectiveConnectors.length > 0;

  const revitDiffData = useMemo(() => {
    const specForDiff = rawGeometrySpec ?? component.geometry3dJson;
    if (!specForDiff) return null;
    return inspectRevitDiffOverlays(specForDiff, REVIT_MIN_CURVE_MM);
  }, [rawGeometrySpec, component.geometry3dJson]);

  const effectiveShowRevitDiff = Boolean(
    (revitDiffEnabled || showRevitDiff || revitPreview) && revitDiffData
  );

  // Клавиатурное сокращение H для скрытия/показа панели
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key.toLowerCase() === 'h' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Детерминированные значения телеметрии / внешнего состояния сравнения (без setState в effect)
  const effectiveIsPowered = compareState?.isPowered ?? isPowered;
  const effectiveDisplayMode = compareState?.displayMode ?? displayMode;
  const effectiveFaultSim = compareState?.faultSim ?? faultSim;
  const effectiveSwitchOn = compareState?.switchOn ?? switchOn;
  const effectiveAvrSource = compareState?.avrSource ?? avrSource;

  const effectiveTelemetry = useMemo(() => {
    if (deterministicTimeSec === undefined) return telemetry;
    if (effectiveDisplayMode === 'all8') {
      return { v1: 888, v2: 888, v3: 888, a1: 88.8, a2: 88.8, a3: 88.8, relayClosed: true };
    }
    if (effectiveDisplayMode === 'set') {
      return { v1: 265, v2: 175, v3: 63, a1: 5.0, a2: 0.2, a3: 10.0, relayClosed: true };
    }
    if (effectiveFaultSim) {
      return { v1: 230, v2: 274, v3: 229, a1: 0.0, a2: 0.0, a3: 0.0, relayClosed: false };
    }
    return { v1: 230, v2: 230, v3: 230, a1: 16.0, a2: 16.0, a3: 16.0, relayClosed: true };
  }, [deterministicTimeSec, telemetry, effectiveDisplayMode, effectiveFaultSim]);

  // Живая телеметрия для реле напряжения (отключается в детерминированном режиме сравнения)
  useEffect(() => {
    if (!hasMrvaControls || !isPowered || deterministicTimeSec !== undefined) return;
    const timer = setInterval(() => {
      if (displayMode === 'all8') {
        setTelemetry({ v1: 888, v2: 888, v3: 888, a1: 88.8, a2: 88.8, a3: 88.8, relayClosed: true });
        return;
      }
      if (displayMode === 'set') {
        setTelemetry({ v1: 265, v2: 175, v3: 63, a1: 5.0, a2: 0.2, a3: 10.0, relayClosed: true });
        return;
      }
      if (faultSim) {
        setTelemetry({ v1: 230, v2: 274, v3: 229, a1: 0.0, a2: 0.0, a3: 0.0, relayClosed: false });
        return;
      }
      setTelemetry({
        v1: 229 + Math.floor(Math.random() * 3),
        v2: 230 + Math.floor(Math.random() * 3),
        v3: 229 + Math.floor(Math.random() * 3),
        a1: +(15.8 + Math.random() * 0.5).toFixed(1),
        a2: +(15.9 + Math.random() * 0.5).toFixed(1),
        a3: +(16.0 + Math.random() * 0.5).toFixed(1),
        relayClosed: true,
      });
    }, 850);
    return () => clearInterval(timer);
  }, [hasMrvaControls, isPowered, displayMode, faultSim, deterministicTimeSec]);

  // Передача состояния в 3D-модель
  const paramDn = parametricState?.dnSize;
  const paramMix = parametricState?.mixPosition;
  const paramPortMode = parametricState?.portMode;
  const paramHandleAngle = parametricState?.handleAngleDeg;
  const paramFrameConfig = parametricState?.frameConfig;
  const paramFloorBoxConfig = parametricState?.floorBoxConfig;
  const paramLightingConfig = parametricState?.lightingConfig;
  const paramVentConfig = parametricState?.ventConfig;
  const paramWaterOutletConfig = parametricState?.waterOutletConfig;
  const paramManifoldConfig = parametricState?.manifoldConfig;
  const paramFrameKey = paramFrameConfig ? JSON.stringify(paramFrameConfig) : '';
  const paramFloorBoxKey = paramFloorBoxConfig ? JSON.stringify(paramFloorBoxConfig) : '';
  const paramLightingKey = paramLightingConfig ? JSON.stringify(paramLightingConfig) : '';
  const paramVentKey = paramVentConfig ? JSON.stringify(paramVentConfig) : '';
  const paramWaterOutletKey = paramWaterOutletConfig
    ? JSON.stringify(paramWaterOutletConfig)
    : '';
  const paramManifoldKey = paramManifoldConfig ? JSON.stringify(paramManifoldConfig) : '';
  const jsonRebuildKey =
    effective3DSource === 'json'
      ? `${paramFrameKey}|${paramFloorBoxKey}|${paramLightingKey}|${paramVentKey}|${paramWaterOutletKey}|${paramManifoldKey}`
      : '';

  useEffect(() => {
    modelHandleRef.current?.updateState?.({
      telemetry: effectiveTelemetry,
      isPowered: effectiveIsPowered,
      displayMode: effectiveDisplayMode,
      faultSim: effectiveFaultSim,
      switchOn: effectiveSwitchOn,
      avrSource: effectiveAvrSource,
      xrayMode,
      wireframe,
      dnSize: paramDn,
      mixPosition: paramMix,
      portMode: paramPortMode,
      handleAngleDeg: paramHandleAngle,
      frameConfig: paramFrameConfig,
      floorBoxConfig: paramFloorBoxConfig,
      lightingConfig: paramLightingConfig,
      ventConfig: paramVentConfig,
      waterOutletConfig: paramWaterOutletConfig,
      manifoldConfig: paramManifoldConfig,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    effectiveTelemetry,
    effectiveIsPowered,
    effectiveDisplayMode,
    effectiveFaultSim,
    effectiveSwitchOn,
    effectiveAvrSource,
    xrayMode,
    wireframe,
    paramDn,
    paramMix,
    paramPortMode,
    paramHandleAngle,
    paramFrameKey,
    paramFloorBoxKey,
    paramLightingKey,
    paramVentKey,
    paramWaterOutletKey,
    paramManifoldKey,
  ]);

  // Переключение видимости размеров
  useEffect(() => {
    if (dimsGroupRef.current) {
      dimsGroupRef.current.visible = showDimensions;
    }
  }, [showDimensions]);

  // Переключение видимости DIN-рейки
  useEffect(() => {
    if (dinRailRef.current) {
      dinRailRef.current.visible = supportsDinRail && showDinRail;
    }
  }, [supportsDinRail, showDinRail]);

  // Переключение видимости координатной сетки основания
  const paramVentViewPlacement = paramVentConfig?.viewPlacement3d;
  useEffect(() => {
    if (floorGridRef.current) {
      floorGridRef.current.visible =
        showFloorGrid && (!paramVentViewPlacement || paramVentViewPlacement === 'isolated');
    }
  }, [showFloorGrid, paramVentViewPlacement]);

  // Режим каркаса (Wireframe)
  useEffect(() => {
    const group = modelHandleRef.current?.group;
    if (!group) return;
    group.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          if (m && 'wireframe' in m) {
            (m as THREE.MeshStandardMaterial).wireframe = wireframe;
          }
        });
      }
    });
  }, [wireframe, sceneVersion]);

  // Универсальный X-Ray / полупрозрачный корпус для инспекции внутренних клемм и гильз inwardOffsetMm
  useEffect(() => {
    const group = modelHandleRef.current?.group;
    if (!group || hasXrayControl) return;

    group.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return;
      const mesh = child as THREE.Mesh;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        if (!m) return;
        const mat = m as THREE.Material;
        if (!mat.userData.__origXrayState) {
          mat.userData.__origXrayState = {
            transparent: mat.transparent,
            opacity: mat.opacity,
            depthWrite: mat.depthWrite,
          };
        }
        const orig = mat.userData.__origXrayState as {
          transparent: boolean;
          opacity: number;
          depthWrite: boolean;
        };
        if (xrayMode) {
          mat.transparent = true;
          mat.opacity = mesh.geometry instanceof THREE.PlaneGeometry ? 0.22 : 0.26;
          mat.depthWrite = false;
          mat.needsUpdate = true;
        } else {
          mat.transparent = orig.transparent;
          mat.opacity = orig.opacity;
          mat.depthWrite = orig.depthWrite;
          mat.needsUpdate = true;
        }
      });
    });
  }, [xrayMode, hasXrayControl, sceneVersion]);

  // Мгновенное скрытие деталей сборки и подсветка выбранной детали (включая AI-чипы) без пересборки WebGL-сцены
  const pickedNodeKey = pickedPartNodeIndices.join(',');
  useEffect(() => {
    const group = modelHandleRef.current?.group;
    if (!group) return;
    const hiddenSet = new Set(hiddenPartIndices);
    const pickedSet = new Set(pickedPartNodeIndices);

    group.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return;
      const mesh = child as THREE.Mesh;
      const pIdx =
        typeof mesh.userData?.partIndex === 'number' ? (mesh.userData.partIndex as number) : null;
      const nIdx =
        typeof mesh.userData?.nodeIndex === 'number' ? (mesh.userData.nodeIndex as number) : null;
      if (pIdx !== null) {
        mesh.visible = !hiddenSet.has(pIdx);
      }

      const isStudioSelected =
        pIdx !== null && selectedPartIndex !== null && pIdx === selectedPartIndex;
      const isAiPicked =
        (nIdx !== null && pickedSet.has(nIdx)) ||
        (nIdx === null && pIdx !== null && pickedSet.has(pIdx));
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        if (!m || !('emissive' in m)) return;
        const std = m as THREE.MeshStandardMaterial;
        if (std.userData.__origEmissiveHex === undefined) {
          std.userData.__origEmissiveHex = std.emissive ? std.emissive.getHex() : 0x000000;
          std.userData.__origEmissiveIntensity = std.emissiveIntensity ?? 0;
        }
        if ((isStudioSelected || isAiPicked) && mesh.visible) {
          std.emissive.setHex(isAiPicked ? 0x0284c7 : 0x2563eb);
          std.emissiveIntensity = 0.42;
        } else {
          std.emissive.setHex(std.userData.__origEmissiveHex as number);
          std.emissiveIntensity = std.userData.__origEmissiveIntensity as number;
        }
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hiddenPartIndices, selectedPartIndex, pickedNodeKey, sceneVersion]);

  // Построение 3D-маркеров коннекторов и виртуальных гильз захода (inwardOffsetMm)
  useEffect(() => {
    const group = connectorsGroupRef.current;
    if (!group) return;

    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      disposeObject3D(child);
    }

    group.visible = effectiveRenderConnectorsOverlay;
    const renderConnectors = active3D.effectiveConnectors;
    if (!effectiveRenderConnectorsOverlay || renderConnectors.length === 0) return;

    const upVec = new THREE.Vector3(0, 1, 0);

    renderConnectors.forEach((conn) => {
      const roleMeta = CONNECTOR_ROLE_META[conn.role];
      const hexColor = roleMeta?.colorHex || '#0891b2';
      const color = new THREE.Color(hexColor);
      const isPipe = isPipeConnector(conn);
      const isInlet = isPipe && conn.flowDirection === 'inlet';

      const nodeGroup = new THREE.Group();
      nodeGroup.name = `connector_${conn.id}`;
      nodeGroup.userData.connectorId = conn.id;
      nodeGroup.position.set(
        conn.pos3d.x / 10,
        conn.pos3d.y / 10,
        conn.pos3d.z / 10
      );

      // Вектор выхода из коннектора
      const dir = new THREE.Vector3(
        conn.pos3d.direction.dx,
        conn.pos3d.direction.dy,
        conn.pos3d.direction.dz
      );
      if (dir.lengthSq() < 0.0001) {
        dir.set(0, 0, -1);
      } else {
        dir.normalize();
      }
      const quat = new THREE.Quaternion().setFromUnitVectors(upVec, dir);

      // Базовая сфера точки подключения
      const sphereMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.28,
        roughness: 0.25,
        metalness: 0.15,
      });
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(isPipe ? 0.2 : 0.145, 18, 14),
        sphereMat
      );
      sphere.userData.connectorId = conn.id;
      nodeGroup.add(sphere);

      // Кольцо выделения (select) и кольцо наведения (hover) — переключаются без перестройки сцены
      const selectRing = new THREE.Mesh(
        new THREE.TorusGeometry(isPipe ? 0.62 : 0.29, 0.038, 10, 28),
        new THREE.MeshBasicMaterial({ color: 0x2563eb, side: THREE.DoubleSide })
      );
      selectRing.quaternion.copy(quat);
      selectRing.rotateX(Math.PI / 2);
      selectRing.visible = false;
      selectRing.userData.connectorId = conn.id;
      nodeGroup.add(selectRing);

      const hoverRing = new THREE.Mesh(
        new THREE.TorusGeometry(isPipe ? 0.72 : 0.36, 0.042, 10, 28),
        new THREE.MeshBasicMaterial({ color: 0x0ea5e9, side: THREE.DoubleSide })
      );
      hoverRing.quaternion.copy(quat);
      hoverRing.rotateX(Math.PI / 2);
      hoverRing.visible = false;
      hoverRing.userData.connectorId = conn.id;
      nodeGroup.add(hoverRing);

      const arrowGroup = new THREE.Group();
      arrowGroup.quaternion.copy(quat);

      if (showConnectors) {
        // Трубное фланцевое кольцо на торце патрубка
        if (isPipe) {
          const pipeRingMat = new THREE.MeshStandardMaterial({
            color,
            emissive: color,
            emissiveIntensity: 0.22,
            roughness: 0.3,
            metalness: 0.4,
          });
          const pipeRing = new THREE.Mesh(
            new THREE.TorusGeometry(0.48, 0.055, 12, 28),
            pipeRingMat
          );
          pipeRing.quaternion.copy(quat);
          pipeRing.rotateX(Math.PI / 2);
          pipeRing.userData.connectorId = conn.id;
          nodeGroup.add(pipeRing);
        }

        const shaft = new THREE.Mesh(
          new THREE.CylinderGeometry(
            isPipe ? 0.055 : 0.038,
            isPipe ? 0.055 : 0.038,
            isPipe ? 0.85 : 0.65,
            12
          ),
          sphereMat
        );
        shaft.position.y = isPipe ? 0.48 : 0.34;
        shaft.userData.connectorId = conn.id;
        arrowGroup.add(shaft);

        const tip = new THREE.Mesh(
          new THREE.ConeGeometry(isPipe ? 0.16 : 0.11, isPipe ? 0.34 : 0.26, 14),
          sphereMat
        );
        if (isInlet) {
          tip.rotation.x = Math.PI;
          tip.position.y = 0.24;
        } else {
          tip.position.y = isPipe ? 0.98 : 0.76;
        }
        tip.userData.connectorId = conn.id;
        arrowGroup.add(tip);
      }

      // Виртуальная тестовая труба / жила провода (inwardOffsetMm внутрь + наружный тест-хвост)
      const hasExplicitInward = conn.inwardOffsetMm !== undefined;
      const inwardUnits = (hasExplicitInward ? Math.max(0, conn.inwardOffsetMm!) : 5.5) / 10;
      let sleeveMat: THREE.MeshStandardMaterial | null = null;

      if (effectiveShowSleeves) {
        const sleeveRadius = isPipe
          ? conn.pipeDiameterDn
            ? Math.min(0.65, Math.max(0.24, conn.pipeDiameterDn / 44))
            : 0.36
          : 0.11;

        if (inwardUnits > 0.005) {
          const boreLine = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([
              new THREE.Vector3(0, 0, 0),
              new THREE.Vector3(0, -inwardUnits, 0),
            ]),
            new THREE.LineBasicMaterial({ color: hasExplicitInward ? hexColor : '#f59e0b' })
          );
          arrowGroup.add(boreLine);

          sleeveMat = new THREE.MeshStandardMaterial({
            color: hasExplicitInward ? hexColor : '#f59e0b',
            emissive: hasExplicitInward ? color : new THREE.Color('#f59e0b'),
            emissiveIntensity: 0.16,
            transparent: true,
            opacity: 0.36,
            depthWrite: false,
            roughness: 0.28,
          });
          const sleeve = new THREE.Mesh(
            new THREE.CylinderGeometry(sleeveRadius, sleeveRadius, inwardUnits, 20),
            sleeveMat
          );
          sleeve.position.y = -inwardUnits / 2;
          sleeve.renderOrder = 4;
          sleeve.userData.connectorId = conn.id;
          arrowGroup.add(sleeve);

          // Для электрических клемм: медная жила внутри зажима
          if (!isPipe) {
            const copperCore = new THREE.Mesh(
              new THREE.CylinderGeometry(0.052, 0.052, inwardUnits + 0.18, 12),
              new THREE.MeshStandardMaterial({
                color: 0xd97706,
                metalness: 0.8,
                roughness: 0.25,
              })
            );
            copperCore.position.y = -(inwardUnits - 0.18) / 2;
            copperCore.userData.connectorId = conn.id;
            arrowGroup.add(copperCore);
          }

          // Упор / торцевое кольцо на глубине inwardOffsetMm
          const stopMat = hasExplicitInward
            ? sphereMat
            : new THREE.MeshStandardMaterial({
                color: 0xf59e0b,
                emissive: 0xf59e0b,
                emissiveIntensity: 0.4,
              });
          const stopDot = new THREE.Mesh(
            new THREE.SphereGeometry(isPipe ? 0.13 : 0.085, 14, 10),
            stopMat
          );
          stopDot.position.y = -inwardUnits;
          stopDot.userData.connectorId = conn.id;
          arrowGroup.add(stopDot);

          const stopRing = new THREE.Mesh(
            new THREE.TorusGeometry(isPipe ? sleeveRadius * 0.96 : 0.15, 0.028, 10, 24),
            stopMat
          );
          stopRing.rotation.x = Math.PI / 2;
          stopRing.position.y = -inwardUnits;
          stopRing.userData.connectorId = conn.id;
          arrowGroup.add(stopRing);
        }

        // Наружный тест-патрубок или изоляция провода (0 .. +0.78 ед.)
        const outerStubLen = isPipe ? 0.82 : 0.72;
        const outerStubMat = isPipe
          ? new THREE.MeshStandardMaterial({
              color: 0x64748b,
              metalness: 0.65,
              roughness: 0.28,
              transparent: true,
              opacity: 0.32,
              depthWrite: false,
            })
          : new THREE.MeshStandardMaterial({
              color: hexColor,
              roughness: 0.45,
              transparent: true,
              opacity: 0.45,
              depthWrite: false,
            });
        const outerStub = new THREE.Mesh(
          new THREE.CylinderGeometry(
            isPipe ? sleeveRadius * 1.05 : 0.115,
            isPipe ? sleeveRadius * 1.05 : 0.115,
            outerStubLen,
            18
          ),
          outerStubMat
        );
        outerStub.position.y = outerStubLen / 2 + (isPipe ? 0.02 : 0.18);
        outerStub.renderOrder = 3;
        outerStub.userData.connectorId = conn.id;
        arrowGroup.add(outerStub);
      }

      nodeGroup.add(arrowGroup);

      // Табличка-маркер с именем клеммы / патрубка и глубиной захода
      const shortName = conn.label.slice(0, isPipe ? 10 : 7);
      const depthSuffix =
        effectiveShowSleeves && hasExplicitInward
          ? ` ↓${conn.inwardOffsetMm}мм`
          : effectiveShowSleeves && !showConnectors
          ? ' ↓?мм'
          : '';
      const lblText = `${shortName}${depthSuffix}`;
      const lblCanvas = document.createElement('canvas');
      lblCanvas.width = lblText.length > 10 ? 276 : lblText.length > 6 ? 216 : 168;
      lblCanvas.height = 64;
      const lctx = lblCanvas.getContext('2d');
      if (lctx) {
        lctx.fillStyle = 'rgba(255,255,255,0.96)';
        lctx.beginPath();
        lctx.roundRect(6, 8, lblCanvas.width - 12, 48, 12);
        lctx.fill();
        lctx.strokeStyle = hexColor;
        lctx.lineWidth = 4;
        lctx.stroke();
        lctx.fillStyle = '#0f172a';
        lctx.font = 'bold 24px monospace';
        lctx.textAlign = 'center';
        lctx.textBaseline = 'middle';
        lctx.fillText(lblText, lblCanvas.width / 2, 33);
      }
      const lblTex = new THREE.CanvasTexture(lblCanvas);
      lblTex.colorSpace = THREE.SRGBColorSpace;
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: lblTex, transparent: true, depthTest: false })
      );
      sprite.position.copy(dir.clone().multiplyScalar(isPipe ? 1.48 : 1.16));
      sprite.position.y += 0.28;
      const baseScaleX = lblText.length > 10 ? 1.65 : lblText.length > 6 ? 1.28 : 0.96;
      const baseScaleY = 0.38;
      sprite.scale.set(baseScaleX, baseScaleY, 1);
      sprite.renderOrder = 10;
      sprite.userData.connectorId = conn.id;
      nodeGroup.add(sprite);

      nodeGroup.userData.renderRefs = {
        sphere,
        sphereMat,
        selectRing,
        hoverRing,
        sleeveMat,
        sprite,
        baseScaleX,
        baseScaleY,
      };

      group.add(nodeGroup);
    });
  }, [
    showConnectors,
    effectiveShowSleeves,
    effectiveRenderConnectorsOverlay,
    active3D.effectiveConnectors,
    sceneVersion,
  ]);

  // Мгновенное обновление выделения и hover-подсветки коннекторов в 3D без перестройки текстур
  const pickedConnKey = pickedConnectorIds.join(',');
  useEffect(() => {
    const group = connectorsGroupRef.current;
    if (!group) return;
    const pickedConnSet = new Set(pickedConnectorIds);

    group.children.forEach((child) => {
      const id = child.userData?.connectorId as string | undefined;
      const refs = child.userData?.renderRefs as
        | {
            sphere: THREE.Mesh;
            sphereMat: THREE.MeshStandardMaterial;
            selectRing: THREE.Mesh;
            hoverRing: THREE.Mesh;
            sleeveMat: THREE.MeshStandardMaterial | null;
            sprite: THREE.Sprite;
            baseScaleX: number;
            baseScaleY: number;
          }
        | undefined;
      if (!id || !refs) return;

      const isSelected = id === selectedConnectorId || pickedConnSet.has(id);
      const isHovered = id === hoveredConnectorId;

      refs.selectRing.visible = isSelected;
      refs.hoverRing.visible = isHovered && !isSelected;
      refs.sphere.scale.setScalar(isSelected ? 1.32 : isHovered ? 1.24 : 1);
      refs.sphereMat.emissiveIntensity = isSelected ? 0.85 : isHovered ? 0.72 : 0.28;
      if (refs.sleeveMat) {
        refs.sleeveMat.opacity = isSelected ? 0.62 : isHovered ? 0.54 : 0.36;
        refs.sleeveMat.emissiveIntensity = isSelected || isHovered ? 0.48 : 0.16;
      }
      const boost = isSelected ? 1.16 : isHovered ? 1.12 : 1;
      refs.sprite.scale.set(refs.baseScaleX * boost, refs.baseScaleY * boost, 1);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selectedConnectorId,
    hoveredConnectorId,
    pickedConnKey,
    effectiveRenderConnectorsOverlay,
    showConnectors,
    effectiveShowSleeves,
    sceneVersion,
  ]);

  // 3D-подсветка рёбер (< 0.85 мм) и проблемных узлов для допуска Revit ShortCurveTolerance
  useEffect(() => {
    const group = revitDiffGroupRef.current;
    if (!group) return;

    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      disposeObject3D(child);
    }

    group.visible = effectiveShowRevitDiff;
    if (!effectiveShowRevitDiff || !revitDiffData) return;

    const outerPts: number[] = [];
    const holePts: number[] = [];
    const pointCoords: [number, number, number][] = [];

    for (const edge of revitDiffData.shortEdges) {
      const targetArr = edge.isHole ? holePts : outerPts;
      targetArr.push(
        edge.p1Mm[0] / 10,
        edge.p1Mm[1] / 10,
        edge.p1Mm[2] / 10,
        edge.p2Mm[0] / 10,
        edge.p2Mm[1] / 10,
        edge.p2Mm[2] / 10
      );
      pointCoords.push(
        [edge.p1Mm[0] / 10, edge.p1Mm[1] / 10, edge.p1Mm[2] / 10],
        [edge.p2Mm[0] / 10, edge.p2Mm[1] / 10, edge.p2Mm[2] / 10]
      );
    }

    if (outerPts.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(outerPts, 3));
      const lines = new THREE.LineSegments(
        geo,
        new THREE.LineBasicMaterial({ color: 0xef4444, depthTest: false, transparent: true, opacity: 0.96 })
      );
      lines.renderOrder = 11;
      group.add(lines);
    }

    if (holePts.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(holePts, 3));
      const lines = new THREE.LineSegments(
        geo,
        new THREE.LineBasicMaterial({ color: 0xf59e0b, depthTest: false, transparent: true, opacity: 0.96 })
      );
      lines.renderOrder = 11;
      group.add(lines);
    }

    if (pointCoords.length > 0) {
      const capped = pointCoords.slice(0, 240);
      const dotGeo = new THREE.SphereGeometry(0.055, 8, 8);
      const dotMat = new THREE.MeshBasicMaterial({ color: 0xef4444, depthTest: false });
      const inst = new THREE.InstancedMesh(dotGeo, dotMat, capped.length);
      const dummy = new THREE.Object3D();
      capped.forEach(([x, y, z], idx) => {
        dummy.position.set(x, y, z);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
      });
      inst.computeBoundingSphere();
      inst.renderOrder = 12;
      group.add(inst);
    }

    const degToRad = Math.PI / 180;
    for (const box of revitDiffData.boxMarkers) {
      const colorHex = box.severity === 'dropped' ? 0xef4444 : 0xf59e0b;
      const boxGeo = new THREE.BoxGeometry(
        Math.max(0.08, box.sizeMm[0] / 10),
        Math.max(0.08, box.sizeMm[1] / 10),
        Math.max(0.08, box.sizeMm[2] / 10)
      );
      const edgesGeo = new THREE.EdgesGeometry(boxGeo);
      const wire = new THREE.LineSegments(
        edgesGeo,
        new THREE.LineBasicMaterial({ color: colorHex, depthTest: false })
      );
      const fill = new THREE.Mesh(
        boxGeo,
        new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.16,
          depthWrite: false,
          depthTest: false,
        })
      );
      const holder = new THREE.Group();
      holder.position.set(box.centerMm[0] / 10, box.centerMm[1] / 10, box.centerMm[2] / 10);
      if (box.rotationDeg) {
        holder.rotation.set(
          box.rotationDeg[0] * degToRad,
          box.rotationDeg[1] * degToRad,
          box.rotationDeg[2] * degToRad
        );
      }
      wire.renderOrder = 11;
      fill.renderOrder = 10;
      holder.add(fill);
      holder.add(wire);
      group.add(holder);
    }
  }, [effectiveShowRevitDiff, revitDiffData, sceneVersion]);

  const fallbackSvgDep = effective3DSource === 'svg' ? component.svgContent : null;

  // Инициализация Three.js сцены при смене компонента
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probeCanvas = document.createElement('canvas');
        const gl = probeCanvas.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = Math.max(container.clientWidth, 100);
    const height = Math.max(container.clientHeight, 100);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf1f5f9);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 800);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setIsWebglLost(true);
    };
    const onContextRestored = () => {
      setIsWebglLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // Студийная карта отражений для металлов
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    pmremGenerator.dispose();

    // 3-точечный свет (тёплый Key + прохладный Hemisphere Fill + Rim)
    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0xcbd5e1, 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffaf2, 1.35);
    keyLight.position.set(11, 18, 13);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 45;
    const d = 10;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.55);
    rimLight.position.set(-12, 10, -10);
    scene.add(rimLight);

    // Опорный стол с мягкой тенью
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 80),
      new THREE.ShadowMaterial({ opacity: 0.16 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.02;
    floor.receiveShadow = true;
    scene.add(floor);

    // Загрузка/сборка 3D-модели компонента (directMeshes / 3d.js / 3d.json / fallback SVG)
    let handle: DynamicModelHandle;
    let nextError: string | null = null;
    try {
      if (effective3DSource === 'direct' && directMeshes && directMeshes.length > 0) {
        handle = buildModelFromDirectMeshes(directMeshes, component.code);
      } else if (effective3DSource === 'json' && active3D.spec) {
        handle = buildModelFrom3DJson(THREE, active3D.spec);
      } else if (effective3DSource === 'js' && component.code3dContent) {
        handle = evaluateDynamic3DModule(component.code3dContent);
      } else if (active3D.spec) {
        handle = buildModelFrom3DJson(THREE, active3D.spec);
      } else {
        handle = buildFallbackModelFromSvg(component);
      }
    } catch (err) {
      nextError = err instanceof Error ? err.message : 'Ошибка сборки 3D-модели';
      handle = active3D.spec
        ? buildModelFrom3DJson(THREE, active3D.spec)
        : buildFallbackModelFromSvg(component);
    }
    let disposed = false;
    queueMicrotask(() => {
      if (!disposed) setModelError(nextError);
    });

    // Назначаем fallback partIndex для мешей, у которых он не указан явно
    let seqPartIdx = 0;
    handle.group.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        if (typeof mesh.userData?.partIndex !== 'number') {
          mesh.userData.partIndex = seqPartIdx;
        }
        seqPartIdx++;
      }
    });

    const modelMountGroup = new THREE.Group();
    modelMountGroup.name = '__model_mount_group__';
    modelHandleRef.current = handle;
    modelMountGroup.add(handle.group);

    let ventCfdController: VentCfdController | null = null;
    const activeVentViewKey = paramVentConfig ? paramVentConfig.viewPlacement3d : '';
    if (paramVentConfig) {
      ventCfdController = buildVentilationCfdEnvironment(paramVentConfig);
      modelMountGroup.position.copy(ventCfdController.modelTransform.position);
      modelMountGroup.rotation.copy(ventCfdController.modelTransform.rotation);
      scene.add(ventCfdController.rootGroup);
    }
    scene.add(modelMountGroup);

    // Группа 3D-маркеров коннекторов (внутри modelMountGroup, чтобы вращаться вместе со сборкой)
    const connectorsGroup = new THREE.Group();
    connectorsGroup.name = '__connectors_overlay__';
    connectorsGroup.visible = effectiveRenderConnectorsOverlay;
    connectorsGroupRef.current = connectorsGroup;
    modelMountGroup.add(connectorsGroup);

    // Группа 3D-подсветки коротких рёбер (< 0.85 мм) и проблемных узлов Revit ShortCurveTolerance
    const revitDiffGroup = new THREE.Group();
    revitDiffGroup.name = '__revit_diff_overlay__';
    revitDiffGroup.visible = effectiveShowRevitDiff;
    revitDiffGroupRef.current = revitDiffGroup;
    modelMountGroup.add(revitDiffGroup);

    modelMountGroup.updateMatrixWorld(true);

    // Габариты модели (и архитектурного окружения/CFD при его наличии) для подстройки камеры
    const bbox = new THREE.Box3().setFromObject(modelMountGroup);
    if (ventCfdController && (paramVentConfig?.viewPlacement3d !== 'isolated' || paramVentConfig?.showCfdJet)) {
      const envBox = new THREE.Box3().setFromObject(ventCfdController.rootGroup);
      if (!envBox.isEmpty()) bbox.union(envBox);
    }
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    bbox.getSize(size);
    bbox.getCenter(center);

    const maxSpan = Math.max(size.x, size.y, size.z, 5);
    camera.far = Math.max(400, maxSpan * 28);
    camera.updateProjectionMatrix();
    scene.fog = new THREE.FogExp2(0xf1f5f9, Math.min(0.012, 0.18 / maxSpan));

    // DIN-рейка TS 35×7.5 (только для модульной щитовой аппаратуры)
    const dinRail = createDinRailGroup(size.x);
    dinRail.visible = supportsDinRail && showDinRail;
    dinRailRef.current = dinRail;
    scene.add(dinRail);

    // Координатная сетка основания (шаг 100 мм / 10 ед. в сцене)
    const gridSpan = Math.max(40, Math.ceil((maxSpan * 2.5) / 10) * 10);
    const floorGrid = new THREE.GridHelper(
      gridSpan,
      Math.max(8, Math.round(gridSpan / 5)),
      0x94a3b8,
      0xcbd5e1
    );
    floorGrid.position.y = -0.015;
    floorGrid.visible = showFloorGrid && (!paramVentConfig || paramVentConfig.viewPlacement3d === 'isolated');
    floorGridRef.current = floorGrid;
    scene.add(floorGrid);

    // Размерные линии
    const dimsGroup =
      handle.dimensionsGroup ??
      createAutoDimensionsFromBox(handle.group, active3D.spec?.dimensionsMm ?? component.meta.dimensionsMm);
    dimsGroup.visible = showDimensions;
    dimsGroupRef.current = dimsGroup;
    modelMountGroup.add(dimsGroup);

    queueMicrotask(() => {
      if (!disposed) setSceneVersion((v) => v + 1);
    });

    // Контроллер камеры (при изменении только параметрики/Revit превью сохраняем текущий ракурс)
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.minDistance = Math.max(1.2, maxSpan * 0.14);
    controls.maxDistance = Math.max(48, maxSpan * 8);

    const baseDist =
      paramVentConfig && paramVentConfig.viewPlacement3d !== 'isolated'
        ? maxSpan * 1.48
        : maxSpan * 1.85;
    const savedCam = savedCameraRef.current;
    const canReuseSavedCam =
      savedCam &&
      savedCam.componentId === component.id &&
      (savedCam.viewKey ?? '') === activeVentViewKey &&
      (savedCam.maxSpan === undefined ||
        Math.abs(savedCam.maxSpan - maxSpan) / Math.max(1, savedCam.maxSpan) <= 0.35);
    if (canReuseSavedCam) {
      controls.target.copy(savedCam.target);
      camera.position.copy(savedCam.pos);
    } else if (paramVentConfig && paramVentConfig.viewPlacement3d !== 'isolated') {
      controls.target.copy(center);
      camera.position.set(
        center.x + baseDist * 0.52,
        center.y + baseDist * 0.24,
        center.z + baseDist * 0.86
      );
    } else {
      controls.target.copy(center);
      camera.position.set(
        center.x + baseDist * 0.45,
        center.y + baseDist * 0.65,
        center.z + baseDist * 0.72
      );
    }
    controls.update();

    controls.addEventListener('start', () => {
      cameraStateRef.current.targetPos = null;
      cameraStateRef.current.targetLook = null;
    });
    cameraObjRef.current = camera;
    controlsObjRef.current = controls;
    maxSpanRef.current = maxSpan;
    centerRef.current.copy(center);

    controls.addEventListener('change', () => {
      const cb = onCameraChangeRef.current;
      if (!cb || applyingExternalCamRef.current) return;
      const offset = camera.position.clone().sub(controls.target);
      const dist = offset.length();
      if (dist <= 1e-3 || maxSpan <= 1e-3) return;
      const dir = offset.divideScalar(dist);
      localSeqRef.current += 1;
      cb({
        direction: [dir.x, dir.y, dir.z],
        distanceRatio: dist / maxSpan,
        projection: 'perspective',
        senderId: localSenderIdRef.current,
        seq: localSeqRef.current,
      });
    });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Применяем текущее состояние прибора
    handle.updateState?.({
      telemetry: effectiveTelemetry,
      isPowered: effectiveIsPowered,
      displayMode: effectiveDisplayMode,
      faultSim: effectiveFaultSim,
      switchOn: effectiveSwitchOn,
      avrSource: effectiveAvrSource,
      xrayMode,
      wireframe,
      dnSize: paramDn,
      mixPosition: paramMix,
      portMode: paramPortMode,
      handleAngleDeg: paramHandleAngle,
      frameConfig: paramFrameConfig,
      floorBoxConfig: paramFloorBoxConfig,
      lightingConfig: paramLightingConfig,
      ventConfig: paramVentConfig,
      waterOutletConfig: paramWaterOutletConfig,
      manifoldConfig: paramManifoldConfig,
    });

    // Классификация часов legacy-модели и детерминированный шаг для сравнения
    const srcJs = component.code3dContent ?? '';
    const usesNonDetClock = /\b(Math\.random|Date\.now|performance\.now)\b/.test(srcJs);
    const hasTickFn = typeof handle.tick === 'function' || Boolean(ventCfdController);
    if (usesNonDetClock && hasTickFn) {
      onLegacyClockInfoRef.current?.({
        mode: 'non-deterministic-unsupported',
        note: 'Legacy 3d.js uses Math.random / Date.now / performance.now; exact time sync unsupported.',
        hasTick: hasTickFn,
        usesNonDeterministicClock: true,
      });
    } else if (hasTickFn) {
      onLegacyClockInfoRef.current?.({
        mode: 'deterministic-stepped',
        note: 'Legacy tick(dt) stepped deterministically at 60 Hz for comparison.',
        hasTick: true,
        usesNonDeterministicClock: false,
      });
    } else {
      onLegacyClockInfoRef.current?.({
        mode: 'static',
        note: 'Legacy model has no animation tick; state-driven / static geometry.',
        hasTick: false,
        usesNonDeterministicClock: usesNonDetClock,
      });
    }

    if (deterministicTimeSec !== undefined && hasTickFn && !usesNonDetClock) {
      const steps = Math.min(600, Math.max(0, Math.round(deterministicTimeSec * 60)));
      const fixedDt = 1 / 60;
      for (let i = 0; i < steps; i += 1) {
        handle.tick?.(fixedDt);
        ventCfdController?.tick(fixedDt);
      }
    }

    // Анимационный цикл с software-WebGL pacing
    let frameId = 0;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const delta = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      if (deterministicTimeRef.current === undefined) {
        handle.tick?.(delta);
        ventCfdController?.tick(delta);
      }

      const camGoal = cameraStateRef.current;
      if (camGoal.targetPos && camGoal.targetLook) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, camGoal.targetPos.x, 7, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, camGoal.targetPos.y, 7, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, camGoal.targetPos.z, 7, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, camGoal.targetLook.x, 7, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, camGoal.targetLook.y, 7, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, camGoal.targetLook.z, 7, delta);

        if (camera.position.distanceTo(camGoal.targetPos) < 0.03) {
          camGoal.targetPos = null;
          camGoal.targetLook = null;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const nw = Math.max(entry.contentRect.width, 100);
        const nh = Math.max(entry.contentRect.height, 100);
        camera.aspect = nw / nh;
        camera.updateProjectionMatrix();
        renderer.setSize(nw, nh);
      }
    });
    resizeObserver.observe(container);

    // Сохраняем базовую точку для пресетов камеры
    container.dataset.centerX = String(center.x);
    container.dataset.centerY = String(center.y);
    container.dataset.centerZ = String(center.z);
    container.dataset.baseDist = String(baseDist);

    // Raycaster: 3D click-to-place (pickMode3D), выбор коннектора или выбор детали сборки
    const raycaster = new THREE.Raycaster();
    const pointerDownPos = { x: 0, y: 0 };
    const isVisibleInTree = (obj: THREE.Object3D | null): boolean => {
      let cur: THREE.Object3D | null = obj;
      while (cur) {
        if (!cur.visible) return false;
        if (cur === handle.group) break;
        cur = cur.parent;
      }
      return true;
    };

    const onCanvasPointerDown = (e: PointerEvent) => {
      pointerDownPos.x = e.clientX;
      pointerDownPos.y = e.clientY;
    };
    const onCanvasPointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moved > 5) return;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      raycaster.setFromCamera(ndc, camera);

      if (aiPickModeRef.current && onPickElementForAiRef.current) {
        if (connectorsGroup.visible) {
          const connHits = raycaster.intersectObjects(connectorsGroup.children, true);
          if (connHits.length > 0) {
            let obj: THREE.Object3D | null = connHits[0].object;
            while (obj) {
              if (obj.userData?.connectorId) {
                const connId = String(obj.userData.connectorId);
                const conn = connectorsListRef.current.find((c) => c.id === connId);
                if (conn) {
                  onSelectConnectorRef.current?.(conn.id);
                  const connKind: 'electrical' | 'pipe' =
                    conn.connectorKind ?? (isPipeConnector(conn) ? 'pipe' : 'electrical');
                  onPickElementForAiRef.current({
                    kind: 'connector',
                    id: `conn:${conn.id}`,
                    componentId: componentIdRef.current,
                    connectorId: conn.id,
                    label: conn.label,
                    role: conn.role,
                    connectorKind: connKind,
                    inwardOffsetMm: conn.inwardOffsetMm,
                    pos2d: {
                      x: conn.pos2d.x,
                      y: conn.pos2d.y,
                      side: conn.pos2d.side,
                    },
                    pos3d: {
                      x: conn.pos3d.x,
                      y: conn.pos3d.y,
                      z: conn.pos3d.z,
                      side: conn.pos3d.side,
                    },
                    summary: `Порт ${conn.label} (${conn.role}), 3D(${conn.pos3d.x}, ${conn.pos3d.y}, ${conn.pos3d.z}) мм [${conn.pos3d.side}]${
                      conn.inwardOffsetMm !== undefined
                        ? `, inwardOffset=${conn.inwardOffsetMm} мм`
                        : ''
                    }`,
                  });
                  return;
                }
                break;
              }
              obj = obj.parent;
            }
          }
        }

        const modelHits = raycaster
          .intersectObjects(handle.group.children, true)
          .filter((h) => isVisibleInTree(h.object));
        if (modelHits.length > 0) {
          const hitMesh = modelHits[0].object as THREE.Mesh;
          let obj: THREE.Object3D | null = hitMesh;
          let nodeIndex: number | null = null;
          let partIndex: number | undefined;
          let nodeTypeMeta: 'box' | 'cylinder' | 'extrudeProfile' | 'faceLabel' | 'mesh' = 'mesh';
          let nodeNameMeta = hitMesh.name || '';
          let materialKeyMeta = '';

          while (obj && obj !== handle.group) {
            if (nodeIndex === null && typeof obj.userData?.nodeIndex === 'number') {
              nodeIndex = obj.userData.nodeIndex as number;
            }
            if (partIndex === undefined && typeof obj.userData?.partIndex === 'number') {
              partIndex = obj.userData.partIndex as number;
            }
            if (
              typeof obj.userData?.nodeType === 'string' &&
              (obj.userData.nodeType === 'box' ||
                obj.userData.nodeType === 'cylinder' ||
                obj.userData.nodeType === 'extrudeProfile' ||
                obj.userData.nodeType === 'faceLabel')
            ) {
              nodeTypeMeta = obj.userData.nodeType;
            }
            if (!nodeNameMeta && typeof obj.userData?.nodeName === 'string') {
              nodeNameMeta = obj.userData.nodeName;
            }
            if (!materialKeyMeta && typeof obj.userData?.materialKey === 'string') {
              materialKeyMeta = obj.userData.materialKey;
            }
            obj = obj.parent;
          }

          const resolvedNodeIndex = nodeIndex ?? partIndex ?? 0;
          const specNode = active3DSpecRef.current?.nodes?.[resolvedNodeIndex];
          const box = new THREE.Box3().setFromObject(hitMesh);
          const sizeVec = new THREE.Vector3();
          const centerVec = new THREE.Vector3();
          box.getSize(sizeVec);
          box.getCenter(centerVec);

          const sizeMm: [number, number, number] = [
            +(sizeVec.x * 10).toFixed(1),
            +(sizeVec.y * 10).toFixed(1),
            +(sizeVec.z * 10).toFixed(1),
          ];
          const positionMm: [number, number, number] = [
            +(centerVec.x * 10).toFixed(1),
            +(centerVec.y * 10).toFixed(1),
            +(centerVec.z * 10).toFixed(1),
          ];

          const firstMat = Array.isArray(hitMesh.material)
            ? hitMesh.material[0]
            : hitMesh.material;
          let colorHex: string | undefined;
          if (firstMat && 'color' in firstMat && (firstMat as THREE.MeshStandardMaterial).color) {
            colorHex = `#${(firstMat as THREE.MeshStandardMaterial).color.getHexString()}`;
          }

          const finalName =
            specNode?.name || nodeNameMeta || hitMesh.name || `Узел #${resolvedNodeIndex}`;
          const finalType = specNode?.type ?? nodeTypeMeta;
          const finalMatKey =
            (specNode && 'material' in specNode ? specNode.material : undefined) ??
            (materialKeyMeta || undefined);

          onPickElementForAiRef.current({
            kind: '3d_part',
            id: `3d:${componentIdRef.current}:${resolvedNodeIndex}`,
            componentId: componentIdRef.current,
            nodeIndex: resolvedNodeIndex,
            partIndex,
            name: finalName,
            nodeType: finalType,
            materialKey: finalMatKey,
            colorHex,
            sizeMm,
            positionMm,
            summary: `3D узел #${resolvedNodeIndex} «${finalName}» (${finalType}), ${sizeMm[0]}×${sizeMm[1]}×${sizeMm[2]} мм @ (${positionMm[0]}, ${positionMm[1]}, ${positionMm[2]})`,
          });
          return;
        }
      }

      if (pickMode3DRef.current) {
        const modelHits = raycaster
          .intersectObjects(handle.group.children, true)
          .filter((h) => isVisibleInTree(h.object));
        if (modelHits.length > 0) {
          const hit = modelHits[0];
          const normal = new THREE.Vector3(0, 0, -1);
          if (hit.face) {
            const normalMatrix = new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld);
            normal.copy(hit.face.normal).applyMatrix3(normalMatrix).normalize();
          }
          const ax = Math.abs(normal.x);
          const ay = Math.abs(normal.y);
          const az = Math.abs(normal.z);
          let side: ConnectorSide = 'top';
          if (ax >= ay && ax >= az) {
            side = normal.x >= 0 ? 'right' : 'left';
          } else if (ay >= ax && ay >= az) {
            side = normal.y >= 0 ? 'front' : 'back';
          } else {
            side = normal.z >= 0 ? 'bottom' : 'top';
          }
          onPickPlace3DRef.current?.({
            x: +(hit.point.x * 10).toFixed(2),
            y: +(hit.point.y * 10).toFixed(2),
            z: +(hit.point.z * 10).toFixed(2),
            side,
            direction: {
              dx: +normal.x.toFixed(3),
              dy: +normal.y.toFixed(3),
              dz: +normal.z.toFixed(3),
            },
          });
          return;
        }
      }

      if (connectorsGroup.visible) {
        const hits = raycaster.intersectObjects(connectorsGroup.children, true);
        if (hits.length > 0) {
          let obj: THREE.Object3D | null = hits[0].object;
          while (obj) {
            if (obj.userData?.connectorId) {
              onSelectConnectorRef.current?.(String(obj.userData.connectorId));
              return;
            }
            obj = obj.parent;
          }
        }
      }

      if (partInspectModeRef.current) {
        const modelHits = raycaster
          .intersectObjects(handle.group.children, true)
          .filter((h) => isVisibleInTree(h.object));
        if (modelHits.length > 0) {
          let obj: THREE.Object3D | null = modelHits[0].object;
          while (obj) {
            if (typeof obj.userData?.partIndex === 'number') {
              onSelectPartRef.current?.(obj.userData.partIndex as number);
              return;
            }
            obj = obj.parent;
          }
        }
      }
    };
    let lastHoverCheck = 0;
    let lastHoveredConnId: string | null = null;
    const hoverNdc = new THREE.Vector2();

    const onCanvasPointerMove = (e: PointerEvent) => {
      if (pickMode3DRef.current || partInspectModeRef.current) return;
      if (!connectorsGroup.visible) {
        if (lastHoveredConnId !== null) {
          lastHoveredConnId = null;
          renderer.domElement.style.cursor = '';
          onHoverConnectorRef.current?.(null);
        }
        return;
      }
      const now = performance.now();
      if (now - lastHoverCheck < 45) return;
      lastHoverCheck = now;

      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      hoverNdc.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      raycaster.setFromCamera(hoverNdc, camera);
      const hits = raycaster.intersectObjects(connectorsGroup.children, true);
      let nextHoverId: string | null = null;
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj) {
          if (obj.userData?.connectorId) {
            nextHoverId = String(obj.userData.connectorId);
            break;
          }
          obj = obj.parent;
        }
      }

      if (nextHoverId !== lastHoveredConnId) {
        lastHoveredConnId = nextHoverId;
        renderer.domElement.style.cursor = nextHoverId ? 'pointer' : '';
        onHoverConnectorRef.current?.(nextHoverId);
      }
    };

    const onCanvasPointerLeave = () => {
      if (lastHoveredConnId !== null) {
        lastHoveredConnId = null;
        renderer.domElement.style.cursor = '';
        onHoverConnectorRef.current?.(null);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onCanvasPointerDown);
    renderer.domElement.addEventListener('pointerup', onCanvasPointerUp);
    renderer.domElement.addEventListener('pointermove', onCanvasPointerMove);
    renderer.domElement.addEventListener('pointerleave', onCanvasPointerLeave);

    return () => {
      savedCameraRef.current = {
        componentId: component.id,
        pos: camera.position.clone(),
        target: controls.target.clone(),
        maxSpan,
        viewKey: activeVentViewKey,
      };
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onCanvasPointerDown);
      renderer.domElement.removeEventListener('pointerup', onCanvasPointerUp);
      renderer.domElement.removeEventListener('pointermove', onCanvasPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onCanvasPointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      ventCfdController?.dispose();
      disposeObject3D(handle.group);
      disposeObject3D(dinRail);
      floorGrid.geometry?.dispose?.();
      if (Array.isArray(floorGrid.material)) {
        floorGrid.material.forEach((m) => m.dispose?.());
      } else {
        floorGrid.material?.dispose?.();
      }
      floorGridRef.current = null;
      disposeObject3D(dimsGroup);
      disposeObject3D(connectorsGroup);
      connectorsGroupRef.current = null;
      disposeObject3D(revitDiffGroup);
      revitDiffGroupRef.current = null;
      envTexture.dispose();
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    component.id,
    component.code3dContent,
    component.geometry3dContent,
    directMeshes,
    fallbackSvgDep,
    effective3DSource,
    jsonRebuildKey,
    revitPreview,
    appliedFlexDims.widthMm,
    appliedFlexDims.heightMm,
    appliedFlexDims.depthMm,
    deterministicTimeSec,
  ]);

  // Применение синхронизированной камеры (из BGD viewport в /compare)
  useEffect(() => {
    if (!syncedCamera || syncedCamera.senderId === localSenderIdRef.current) return;
    if (syncedCamera.seq === lastAppliedSeqRef.current) return;
    const cam = cameraObjRef.current;
    const ctrl = controlsObjRef.current;
    if (!cam || !ctrl) return;
    lastAppliedSeqRef.current = syncedCamera.seq;
    applyingExternalCamRef.current = true;
    try {
      const dir = new THREE.Vector3(...syncedCamera.direction).normalize();
      const dist = Math.max(1.2, maxSpanRef.current * Math.max(0.25, Math.min(12, syncedCamera.distanceRatio)));
      cameraStateRef.current.targetPos = null;
      cameraStateRef.current.targetLook = null;
      ctrl.target.copy(centerRef.current);
      cam.position.copy(centerRef.current).addScaledVector(dir, dist);
      ctrl.update();
    } finally {
      applyingExternalCamRef.current = false;
    }
  }, [syncedCamera]);

  const setPresetView = (view: 'iso' | 'front' | 'side' | 'top' | 'fitVisible') => {
    const el = mountRef.current;
    if (!el) return;

    let cx = parseFloat(el.dataset.centerX || '0');
    let cy = parseFloat(el.dataset.centerY || '3');
    let cz = parseFloat(el.dataset.centerZ || '0');
    let dist = parseFloat(el.dataset.baseDist || '16');

    const group = modelHandleRef.current?.group;
    if (group && (view === 'fitVisible' || hiddenPartIndices.length > 0)) {
      const visBox = new THREE.Box3();
      let hasVis = false;
      group.traverse((child) => {
        if ((child as THREE.Mesh).isMesh && child.visible) {
          visBox.expandByObject(child);
          hasVis = true;
        }
      });
      if (hasVis && !visBox.isEmpty()) {
        const visSize = new THREE.Vector3();
        const visCenter = new THREE.Vector3();
        visBox.getSize(visSize);
        visBox.getCenter(visCenter);
        cx = visCenter.x;
        cy = visCenter.y;
        cz = visCenter.z;
        dist = Math.max(visSize.x, visSize.y, visSize.z, 3) * 1.85;
      }
    }

    const look = new THREE.Vector3(cx, cy, cz);
    let pos: THREE.Vector3;

    if (view === 'front') {
      pos = new THREE.Vector3(cx, cy + dist * 0.92, cz + dist * 0.25);
    } else if (view === 'side') {
      pos = new THREE.Vector3(cx + dist * 0.95, cy + dist * 0.2, cz);
    } else if (view === 'top') {
      pos = new THREE.Vector3(cx, cy + dist * 0.25, cz - dist * 0.95);
    } else {
      pos = new THREE.Vector3(cx + dist * 0.45, cy + dist * 0.65, cz + dist * 0.72);
    }

    cameraStateRef.current.targetLook = look;
    cameraStateRef.current.targetPos = pos;
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-slate-100 select-none">
      {/* Изолированный WebGL контейнер */}
      <div
        ref={mountRef}
        className={`w-full h-full ${
          pickMode3D || partInspectMode || aiPickMode
            ? 'cursor-crosshair'
            : 'cursor-grab active:cursor-grabbing'
        }`}
      />

      {/* Подсказка режима 3D Click-to-Place */}
      {pickMode3D && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-semibold shadow-md whitespace-nowrap">
          <Crosshair className="w-3.5 h-3.5 shrink-0" />
          <span>Клик по грани 3D-модели установит точку · Esc — отмена</span>
          {onCancelPickMode3D && (
            <button
              type="button"
              onClick={onCancelPickMode3D}
              className="ml-1 px-1.5 py-0.5 rounded bg-blue-700 hover:bg-blue-800 text-[11px] cursor-pointer"
            >
              Отмена
            </button>
          )}
        </div>
      )}

      {!pickMode3D && aiPickMode && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3 py-1.5 bg-sky-700 text-white rounded-lg text-xs font-semibold shadow-md whitespace-nowrap">
          <Crosshair className="w-3.5 h-3.5 shrink-0" />
          <span>Выбор 3D-детали или порта для AI-чата · Esc — готово</span>
          {onCancelAiPickMode && (
            <button
              type="button"
              onClick={onCancelAiPickMode}
              className="ml-1 px-1.5 py-0.5 rounded bg-sky-800 hover:bg-sky-900 text-[11px] cursor-pointer"
            >
              Готово
            </button>
          )}
        </div>
      )}

      {!pickMode3D && !aiPickMode && partInspectMode && (
        <div className="hidden md:flex absolute top-4 left-4 z-10 items-center gap-2 px-2.5 py-1.5 bg-slate-900/85 text-white rounded-lg text-[11px] font-medium shadow-sm whitespace-nowrap">
          <Crosshair className="w-3.5 h-3.5 text-blue-400 shrink-0" />
          <span>Клик по детали в 3D выделяет её</span>
          {onCancelPartInspectMode && (
            <button
              type="button"
              onClick={onCancelPartInspectMode}
              className="ml-1 px-1.5 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-[10px] cursor-pointer"
            >
              Выкл
            </button>
          )}
        </div>
      )}

      {/* Fallback при потере контекста WebGL */}
      {isWebglLost && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-100">
          <div className="p-6 bg-white border border-slate-200 rounded-xl text-center max-w-sm shadow-sm">
            <p className="text-sm font-bold text-slate-900">Контекст WebGL приостановлен</p>
            <p className="text-xs text-slate-500 mt-1">
              Выполняется восстановление 3D-рендера...
            </p>
          </div>
        </div>
      )}

      {/* Левый верхний статус (телеметрия, CFD-настил струи, ошибки или отчёт Revit ≥ 0.85 мм) */}
      {(hasMrvaControls || modelError || active3D.report || effectiveShowRevitDiff || paramVentConfig) && (
        <div className="hidden sm:flex flex-col gap-1.5 absolute top-4 left-4 z-10 pointer-events-none max-w-xs">
          {paramVentConfig && (paramVentConfig.showCfdJet || paramVentConfig.viewPlacement3d !== 'isolated') && (() => {
            const aero = resolveSlotDiffuserAerodynamics(paramVentConfig);
            const placeText =
              paramVentConfig.viewPlacement3d === 'wall'
                ? 'Монтаж в стене'
                : paramVentConfig.viewPlacement3d === 'ceiling'
                ? 'Монтаж в потолке'
                : 'Прибор / КСД';
            const jetText =
              paramVentConfig.airflowMode === 'exhaust'
                ? 'Вытяжка'
                : paramVentConfig.jetMode === 'coanda'
                ? 'Настил струи (Коанда)'
                : paramVentConfig.jetMode === 'angled'
                ? 'Веер 35°'
                : 'Вертикально вниз';
            return (
              <div className="flex flex-col gap-1.5 p-3 bg-white/95 border border-cyan-200 rounded-xl shadow-sm">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <Waves className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span>{placeText} · {jetText}</span>
                </div>
                {paramVentConfig.showCfdJet && (
                  <>
                    <div className="space-y-0.5">
                      <div
                        className="h-2 w-full rounded-sm"
                        style={{
                          background:
                            paramVentConfig.airflowMode === 'exhaust'
                              ? 'linear-gradient(90deg, #3b82f6 0%, #06b6d4 55%, #10b981 100%)'
                              : 'linear-gradient(90deg, #3b82f6 0%, #06b6d4 28%, #84cc16 55%, #f97316 80%, #ef4444 100%)',
                        }}
                      />
                      <div className="flex justify-between text-[10px] font-mono text-slate-500 tabular-nums">
                        <span>0.2 м/с</span>
                        <span>{(aero.slotVelocityMs * 0.5).toFixed(1)} м/с</span>
                        <span>{aero.slotVelocityMs} м/с</span>
                      </div>
                    </div>
                    <div className="text-[11px] font-mono text-slate-700 tabular-nums">
                      L₀.₂ = <b>{aero.throwDistance02M} м</b> · L₀.₅ = <b>{aero.throwDistance05M} м</b> ·{' '}
                      <b>{aero.noiseDba} дБА</b>
                    </div>
                  </>
                )}
              </div>
            );
          })()}

          {(hasMrvaControls || modelError) && (
            <div className="flex flex-col gap-1 p-3 bg-white/95 border border-slate-200 rounded-xl shadow-sm">
              {modelError && (
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Авто-3D из SVG ({modelError})</span>
                </div>
              )}
              {hasMrvaControls && (
                <>
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    {telemetry.relayClosed && isPowered ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>Нагрузка подключена (Контакт S)</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                        <span>
                          {isPowered ? 'АВАРИЯ L2: 274 В (Реле разомкнуто)' : 'Питание отключено'}
                        </span>
                      </>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-600 leading-relaxed tabular-nums">
                    L1: <b>{isPowered ? `${telemetry.v1}В / ${telemetry.a1.toFixed(1)}А` : '—'}</b> · L2:{' '}
                    <b>{isPowered ? `${telemetry.v2}В / ${telemetry.a2.toFixed(1)}А` : '—'}</b> · L3:{' '}
                    <b>{isPowered ? `${telemetry.v3}В / ${telemetry.a3.toFixed(1)}А` : '—'}</b>
                  </div>
                </>
              )}
            </div>
          )}

          {(active3D.report || (effectiveShowRevitDiff && revitDiffData)) && (
            <div
              className={`flex flex-col gap-1 p-3 rounded-xl shadow-sm border ${
                revitDiffData && revitDiffData.totalIssues > 0
                  ? 'bg-amber-50/95 border-amber-300'
                  : 'bg-emerald-50/95 border-emerald-300'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <ShieldCheck
                  className={`w-4 h-4 shrink-0 ${
                    revitDiffData && revitDiffData.totalIssues > 0
                      ? 'text-amber-600'
                      : 'text-emerald-600'
                  }`}
                />
                <span>Revit ShortCurve ≥ {REVIT_MIN_CURVE_MM} мм</span>
              </div>
              {revitDiffData && (
                <div className="text-[11px] text-slate-800 font-mono tabular-nums">
                  Коротких рёбер: {Math.ceil(revitDiffData.shortEdges.length / 2)} · Сжато/удалено узлов:{' '}
                  {revitDiffData.boxMarkers.length}
                </div>
              )}
              {active3D.report && (
                <div className="text-[10px] text-amber-900 leading-snug">
                  Узлов: {active3D.report.originalNodesCount} → {active3D.report.revitNodesCount} ·{' '}
                  {active3D.report.notes[0]}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Ракурсы камеры справа сверху */}
      <div className="absolute top-4 right-4 z-10 flex items-center gap-1 p-1 bg-white/95 border border-slate-200 rounded-xl shadow-sm">
        <button
          type="button"
          onClick={() => setPresetView('iso')}
          className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
        >
          Изометрия
        </button>
        <button
          type="button"
          onClick={() => setPresetView('front')}
          className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
        >
          Фасад
        </button>
        <button
          type="button"
          onClick={() => setPresetView('side')}
          className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
        >
          Сбоку
        </button>
        <button
          type="button"
          onClick={() => setPresetView('top')}
          className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
        >
          План
        </button>
        {hiddenPartIndices.length > 0 && (
          <button
            type="button"
            onClick={() => setPresetView('fitVisible')}
            title="Сфокусировать камеру только на видимых деталях"
            className="px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            По видимым
          </button>
        )}
      </div>

      {/* Сворачиваемый нижний док управления 3D + Панель Flex Test */}
      <div
        className={`absolute left-1/2 -translate-x-1/2 z-10 flex flex-col items-center transition-transform duration-200 max-w-[94vw] ${
          dockCollapsed ? 'bottom-0 translate-y-[calc(100%-34px)]' : 'bottom-4 translate-y-0'
        }`}
      >
        {/* Поповер теста параметрики (Flex Test) */}
        {!dockCollapsed && showFlexPanel && component.geometry3dJson && (
          <div className="mb-2 w-[310px] sm:w-[350px] p-3 bg-white/95 border border-slate-200 rounded-2xl shadow-xl space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <Maximize2 className="w-3.5 h-3.5 text-violet-600" />
                <span>Тест параметрики (Flex Test)</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const reset = {
                    widthMm: baseWidthMm,
                    heightMm: baseHeightMm,
                    depthMm: baseDepthMm,
                  };
                  setFlexDims(reset);
                  setAppliedFlexDims(reset);
                }}
                className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                Сброс ({baseWidthMm}×{baseHeightMm}×{baseDepthMm})
              </button>
            </div>

            {(
              [
                {
                  key: 'widthMm' as const,
                  label: 'Ширина W (X)',
                  base: baseWidthMm,
                  min: Math.max(4, Math.round(baseWidthMm * 0.5)),
                  max: Math.round(baseWidthMm * 2.2),
                },
                {
                  key: 'heightMm' as const,
                  label: 'Высота H (Z)',
                  base: baseHeightMm,
                  min: Math.max(6, Math.round(baseHeightMm * 0.5)),
                  max: Math.round(baseHeightMm * 2.2),
                },
                {
                  key: 'depthMm' as const,
                  label: 'Глубина D (Y)',
                  base: baseDepthMm,
                  min: Math.max(4, Math.round(baseDepthMm * 0.5)),
                  max: Math.round(baseDepthMm * 2.2),
                },
              ]
            ).map((axis) => (
              <div key={axis.key} className="space-y-0.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-slate-600">{axis.label}</span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {flexDims[axis.key]} мм
                  </span>
                </div>
                <input
                  type="range"
                  min={axis.min}
                  max={axis.max}
                  step="0.5"
                  value={flexDims[axis.key]}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    if (!Number.isNaN(val)) {
                      setFlexDims((prev) => ({ ...prev, [axis.key]: val }));
                    }
                  }}
                  className="w-full accent-violet-600 cursor-pointer"
                />
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="flex items-center gap-1.5 px-3 py-1 bg-white/95 border border-b-0 border-slate-200 rounded-t-lg text-[11px] font-medium text-slate-600 hover:text-slate-900 shadow-xs cursor-pointer"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Панель 3D</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Свернуть</span>
            </>
          )}
        </button>

        <div className="flex flex-wrap items-center justify-center gap-1.5 px-2.5 py-2 bg-white/95 border border-slate-200 rounded-2xl shadow-lg">
          {/* Специфичные элементы управления для реле MRVA */}
          {hasMrvaControls && (
            <>
              <button
                type="button"
                onClick={() => setIsPowered((p) => !p)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  isPowered
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                <span>{isPowered ? 'Питание ВКЛ' : 'ВЫКЛ'}</span>
              </button>

              <button
                type="button"
                disabled={!isPowered}
                onClick={() =>
                  setDisplayMode((prev) =>
                    prev === 'normal' ? 'set' : prev === 'set' ? 'all8' : 'normal'
                  )
                }
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40"
              >
                <Sliders className="w-3.5 h-3.5 text-blue-600" />
                <span>
                  {displayMode === 'normal'
                    ? '230V / 16.0A'
                    : displayMode === 'set'
                    ? 'Уставки (SET)'
                    : 'Тест 888'}
                </span>
              </button>

              <button
                type="button"
                disabled={!isPowered}
                onClick={() => {
                  setDisplayMode('normal');
                  setFaultSim((f) => !f);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 ${
                  faultSim
                    ? 'bg-red-600 text-white hover:bg-red-700'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>{faultSim ? 'Сброс аварии' : 'Тест аварии'}</span>
              </button>
              <div className="w-px h-5 bg-slate-200 mx-0.5 hidden sm:block" />
            </>
          )}

          {/* Переключатель рычага для автоматов / УЗО / контакторов */}
          {hasSwitchControl && (
            <>
              <button
                type="button"
                onClick={() => setSwitchOn((s) => !s)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  switchOn
                    ? 'bg-red-600 text-white hover:bg-red-700'
                    : 'bg-emerald-600 text-white hover:bg-emerald-700'
                }`}
              >
                {switchOn ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
                <span>{switchOn ? 'ВКЛ (I)' : 'ОТКЛ (O)'}</span>
              </button>
              <div className="w-px h-5 bg-slate-200 mx-0.5 hidden sm:block" />
            </>
          )}

          {/* Переключатель вводов для контроллера АВР */}
          {hasAvrControls && (
            <>
              <button
                type="button"
                onClick={() =>
                  setAvrSource((prev) =>
                    prev === 'input1' ? 'input2' : prev === 'input2' ? 'fault' : 'input1'
                  )
                }
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  avrSource === 'fault'
                    ? 'bg-red-600 text-white hover:bg-red-700'
                    : avrSource === 'input2'
                    ? 'bg-amber-600 text-white hover:bg-amber-700'
                    : 'bg-emerald-600 text-white hover:bg-emerald-700'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>
                  {avrSource === 'input1'
                    ? 'АВР: Ввод 1 (K1)'
                    : avrSource === 'input2'
                    ? 'АВР: Резерв 2 (K2)'
                    : 'АВР: Авария вводов'}
                </span>
              </button>
              <div className="w-px h-5 bg-slate-200 mx-0.5 hidden sm:block" />
            </>
          )}

          {/* Универсальный X-Ray / Разрез затвора */}
          <button
            type="button"
            onClick={() => setXrayMode((v) => !v)}
            title={
              hasXrayControl
                ? 'Внутренний разрез корпуса и шарового/смесительного затвора'
                : 'Полупрозрачный корпус (X-Ray) для проверки гильз захода и внутренних клемм'
            }
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              xrayMode
                ? 'bg-amber-500 text-white hover:bg-amber-600'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{hasXrayControl ? 'Разрез затвора' : 'Рентген'}</span>
          </button>

          {active3D.effectiveConnectors.length > 0 && (
            <button
              type="button"
              onClick={() =>
                setSleevesMode((prev) => {
                  const isCurrentlyShown = prev === 'on' || (prev === 'auto' && showConnectors);
                  if (isCurrentlyShown) return 'off';
                  return showConnectors ? 'auto' : 'on';
                })
              }
              title="Показать/скрыть виртуальную трубу или жилу провода (inwardOffsetMm)"
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                effectiveShowSleeves
                  ? 'bg-cyan-600 text-white hover:bg-cyan-700'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Cable className="w-3.5 h-3.5" />
              <span>Гильзы</span>
            </button>
          )}

          {supportsDinRail && (
            <button
              type="button"
              onClick={() => setShowDinRail((v) => !v)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                showDinRail
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <GripHorizontal className="w-3.5 h-3.5" />
              <span>DIN-рейка</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowFloorGrid((v) => !v)}
            title="Показать координатную сетку основания"
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              showFloorGrid
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Grid3x3 className="w-3.5 h-3.5" />
            <span>Основание</span>
          </button>

          <button
            type="button"
            onClick={() => setShowDimensions((v) => !v)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              showDimensions
                ? 'bg-[#d9262e] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Ruler className="w-3.5 h-3.5" />
            <span>Размеры</span>
          </button>

          {component.geometry3dJson && component.code3dContent && (
            <button
              type="button"
              onClick={() =>
                setRenderSource3D(effective3DSource === 'json' ? 'js' : 'json')
              }
              title="Переключить источник 3D-геометрии (3d.js или декларативный 3d.json)"
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                effective3DSource === 'json'
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Braces className="w-3.5 h-3.5" />
              <span>{effective3DSource === 'json' ? '3D: JSON' : '3D: JS'}</span>
            </button>
          )}

          {(component.geometry3dJson || revitDiffData) && (
            <>
              <button
                type="button"
                onClick={() => setShowRevitDiff((v) => !v)}
                title="Подсветить в 3D рёбра и элементы меньше порога Revit 0.85 мм"
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  effectiveShowRevitDiff
                    ? 'bg-rose-600 text-white hover:bg-rose-700'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span className="tabular-nums">
                  Diff &lt;0.85
                  {revitDiffData && revitDiffData.totalIssues > 0
                    ? ` (${revitDiffData.totalIssues})`
                    : ''}
                </span>
              </button>

              {component.geometry3dJson && (
                <>
                  <button
                    type="button"
                    onClick={() => setRevitPreview((v) => !v)}
                    title="Предпросмотр 3D-модели после упрощения под допуск Revit (>= 0.85 мм)"
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      revitPreview
                        ? 'bg-amber-600 text-white hover:bg-amber-700'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Revit ≥ 0.85</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowFlexPanel((v) => !v)}
                    title="Проверить растяжение параметрических примитивов 3d.json и коннекторов"
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      showFlexPanel || flexIsActive
                        ? 'bg-violet-600 text-white hover:bg-violet-700'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Flex</span>
                  </button>
                </>
              )}
            </>
          )}

          <button
            type="button"
            onClick={() => setWireframe((v) => !v)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              wireframe
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Сетка</span>
          </button>

          <button
            type="button"
            onClick={() => setPresetView('iso')}
            title="Сбросить камеру"
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
