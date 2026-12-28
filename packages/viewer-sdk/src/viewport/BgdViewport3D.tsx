'use client';

import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Box,
  Compass,
  Grid3x3,
  Hexagon,
  Maximize2,
  Pause,
  Play,
  Plug,
  RotateCcw,
  TriangleAlert,
} from 'lucide-react';
import type { ThreeBuildArtifact, ThreeConnectorTransform } from '@bgd/adapter-three';

export type CameraPreset = 'iso' | 'front' | 'right' | 'top';
export type ProjectionMode = 'perspective' | 'orthographic';

/** Scale-independent orbit camera state for synchronized comparison across mm/cm viewports */
export interface SyncedOrbitCamera {
  direction: [number, number, number];
  distanceRatio: number;
  projection: ProjectionMode;
  senderId: string;
  seq: number;
}

export interface BgdViewport3DHandle {
  fitToObject: (immediate?: boolean) => void;
  resetCamera: () => void;
  setPreset: (preset: CameraPreset) => void;
}

export interface BgdViewport3DProps {
  artifact: ThreeBuildArtifact | null;
  fitKey?: string | number;
  selectedOutputId?: string | null;
  onSelectOutput?: (outputId: string | null) => void;
  onDisplayButtonEvent?: (event: string) => void;
  syncedCamera?: SyncedOrbitCamera | null;
  onCameraChange?: (camera: SyncedOrbitCamera) => void;
  viewportBg?: string;
  compact?: boolean;
  staleBanner?: string | null;
  errorOverlay?: string | null;
}

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function checkWebGlAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.5);
    grad.addColorStop(0, 'rgba(15, 23, 42, 0.22)');
    grad.addColorStop(0.6, 'rgba(15, 23, 42, 0.08)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildAxisLabelSprite(text: string, color: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.font = 'bold 34px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(text, 32, 32);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.userData = { disposeTexture: tex };
  return sprite;
}

/**
 * Builds canonical Z-up axes displayed inside the Three.js Y-up scene:
 * BGD +X (right, red), BGD +Y (depth into scene, green -> Three -Z), BGD +Z (up, blue -> Three +Y).
 */
function createBgdAxesHelper(length: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'BGD_Axes_ZUp';

  const makeAxis = (dir: THREE.Vector3, colorHex: number, label: string, labelColor: string): void => {
    const end = dir.clone().multiplyScalar(length);
    const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), end]);
    const lineMat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 });
    group.add(new THREE.Line(lineGeo, lineMat));

    const coneGeo = new THREE.ConeGeometry(length * 0.032, length * 0.11, 12);
    const coneMat = new THREE.MeshBasicMaterial({ color: colorHex });
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.copy(end);
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    group.add(cone);

    const sprite = buildAxisLabelSprite(label, labelColor);
    sprite.position.copy(dir.clone().multiplyScalar(length * 1.15));
    sprite.scale.setScalar(length * 0.18);
    group.add(sprite);
  };

  makeAxis(new THREE.Vector3(1, 0, 0), 0xdc2626, 'X', '#dc2626');
  makeAxis(new THREE.Vector3(0, 0, -1), 0x16a34a, 'Y', '#16a34a');
  makeAxis(new THREE.Vector3(0, 1, 0), 0x2563eb, 'Z', '#2563eb');
  return group;
}

function buildConnectorMarkersGroup(connectors: ThreeConnectorTransform[], modelSpan: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'BGD_Connectors';
  const denseFactor = connectors.length > 12 ? 0.48 : connectors.length > 6 ? 0.72 : 1;
  const arrowLen = Math.max(10, Math.min(120, modelSpan * 0.16 * denseFactor));
  const baseDisk = Math.max(1.6, Math.min(9, modelSpan * 0.018 * denseFactor));

  for (const c of connectors) {
    const origin = new THREE.Vector3(...c.threeOrigin);
    const dir = new THREE.Vector3(...c.threeDirection).normalize();
    const color =
      c.domain === 'hvac'
        ? 0x0284c7
        : c.domain === 'plumbing'
          ? 0x0d9488
          : c.domain === 'electrical'
            ? 0xd97706
            : 0x4f46e5;

    const marker = new THREE.Group();
    marker.position.copy(origin);

    const dotRadius =
      c.shape === 'round' && c.diameter
        ? Math.min(baseDisk, Math.max(1.2, c.diameter * 0.32))
        : baseDisk;

    // Origin sphere
    const dot = new THREE.Mesh(
      new THREE.SphereGeometry(dotRadius, 14, 10),
      new THREE.MeshBasicMaterial({ color })
    );
    marker.add(dot);

    // Port silhouette ring or rectangular frame perpendicular to direction
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    if (c.shape === 'round' && c.diameter) {
      const ring = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(
          Array.from({ length: 24 }, (_, i) => {
            const t = (i / 24) * Math.PI * 2;
            return new THREE.Vector3(Math.cos(t) * (c.diameter! / 2), Math.sin(t) * (c.diameter! / 2), 0);
          })
        ),
        new THREE.LineBasicMaterial({ color })
      );
      ring.quaternion.copy(quat);
      marker.add(ring);
    } else if (c.shape === 'rect' && c.width && c.height) {
      const hw = c.width / 2;
      const hh = c.height / 2;
      const frame = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(-hw, -hh, 0),
          new THREE.Vector3(hw, -hh, 0),
          new THREE.Vector3(hw, hh, 0),
          new THREE.Vector3(-hw, hh, 0),
        ]),
        new THREE.LineBasicMaterial({ color })
      );
      const upVec = c.threeUp ? new THREE.Vector3(...c.threeUp).normalize() : new THREE.Vector3(0, 1, 0);
      const rightVec = new THREE.Vector3().crossVectors(upVec, dir).normalize();
      const mat4 = new THREE.Matrix4().makeBasis(rightVec, upVec, dir);
      frame.quaternion.setFromRotationMatrix(mat4);
      marker.add(frame);
    }

    // Direction arrow
    const arrow = new THREE.ArrowHelper(
      dir,
      new THREE.Vector3(0, 0, 0),
      arrowLen,
      color,
      arrowLen * 0.28,
      arrowLen * 0.13
    );
    marker.add(arrow);
    group.add(marker);
  }

  return group;
}

function disposeGroup(group: THREE.Object3D): void {
  group.traverse((obj) => {
    const anyObj = obj as THREE.Mesh & { geometry?: THREE.BufferGeometry; material?: THREE.Material | THREE.Material[] };
    if (anyObj.geometry) anyObj.geometry.dispose();
    if (anyObj.material) {
      const mats = Array.isArray(anyObj.material) ? anyObj.material : [anyObj.material];
      for (const m of mats) {
        if ('map' in m && m.map instanceof THREE.Texture) m.map.dispose();
        m.dispose();
      }
    }
    if (obj.userData?.disposeTexture instanceof THREE.Texture) {
      obj.userData.disposeTexture.dispose();
    }
  });
  group.clear();
}

const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _pointer = new THREE.Vector2();

export const BgdViewport3D = React.forwardRef<BgdViewport3DHandle, BgdViewport3DProps>(
  function BgdViewport3D(
    {
      artifact,
      fitKey,
      selectedOutputId = null,
      onSelectOutput,
      onDisplayButtonEvent,
      syncedCamera = null,
      onCameraChange,
      viewportBg = '#eef2f6',
      compact = false,
      staleBanner = null,
      errorOverlay = null,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [webglStatus, setWebglStatus] = useState<'ok' | 'unavailable' | 'lost'>('ok');
    const [wireframe, setWireframe] = useState(false);
    const [showGrid, setShowGrid] = useState(true);
    const [showAxes, setShowAxes] = useState(true);
    const [showConnectors, setShowConnectors] = useState(true);
    const [projection, setProjection] = useState<ProjectionMode>('perspective');
    const [activePreset, setActivePreset] = useState<CameraPreset>('iso');
    const [animPlaying, setAnimPlaying] = useState(true);

    const sceneRef = useRef<{
      scene: THREE.Scene;
      renderer: THREE.WebGLRenderer;
      perspCam: THREE.PerspectiveCamera;
      orthoCam: THREE.OrthographicCamera;
      activeCam: THREE.PerspectiveCamera | THREE.OrthographicCamera;
      controls: OrbitControls;
      modelContainer: THREE.Group;
      connectorsContainer: THREE.Group;
      gridHelper: THREE.GridHelper;
      axesGroup: THREE.Group;
      shadowPlane: THREE.Mesh;
      requestRender: () => void;
      isSoftwareGl: boolean;
      bounds: THREE.Box3;
      span: number;
      transition: { active: boolean; pos: THREE.Vector3; look: THREE.Vector3 };
      activeArtifact: ThreeBuildArtifact | null;
      animElapsedSec: number;
      lastTickMs: number;
    } | null>(null);

    const lastFitKeyRef = useRef<string | number | undefined>(undefined);
    const onSelectOutputRef = useRef(onSelectOutput);
    const onDisplayButtonEventRef = useRef(onDisplayButtonEvent);
    const onCameraChangeRef = useRef(onCameraChange);
    const applyingExternalCamRef = useRef(false);
    const lastAppliedSeqRef = useRef<number>(-1);
    const localSenderIdRef = useRef('bgd-viewport');
    const localSeqRef = useRef(0);
    useEffect(() => {
      onDisplayButtonEventRef.current = onDisplayButtonEvent;
    }, [onDisplayButtonEvent]);
    useEffect(() => {
      onCameraChangeRef.current = onCameraChange;
    }, [onCameraChange]);
    const selectedOutputIdRef = useRef(selectedOutputId);
    const wireframeRef = useRef(wireframe);
    const animPlayingRef = useRef(animPlaying);
    const projectionRef = useRef<ProjectionMode>(projection);
    useEffect(() => {
      projectionRef.current = projection;
    }, [projection]);

    useEffect(() => {
      onSelectOutputRef.current = onSelectOutput;
    }, [onSelectOutput]);

    useEffect(() => {
      selectedOutputIdRef.current = selectedOutputId;
    }, [selectedOutputId]);

    useEffect(() => {
      wireframeRef.current = wireframe;
    }, [wireframe]);

    useEffect(() => {
      animPlayingRef.current = animPlaying;
      const ctx = sceneRef.current;
      if (!ctx) return;
      ctx.lastTickMs = performance.now();
      if (animPlaying && ctx.activeArtifact?.hasAnimation) {
        ctx.requestRender();
      }
    }, [animPlaying]);

    const applyCameraFit = useRef((preset: CameraPreset, immediate = false) => {
      const ctx = sceneRef.current;
      if (!ctx) return;
      const box = ctx.bounds;
      const center = new THREE.Vector3();
      const size = new THREE.Vector3();
      if (box.isEmpty()) {
        center.set(0, 60, 0);
        size.set(200, 120, 200);
      } else {
        box.getCenter(center);
        box.getSize(size);
      }
      const maxDim = Math.max(size.x, size.y, size.z, 60);
      const dist = maxDim * 1.95;

      const dirMap: Record<CameraPreset, THREE.Vector3> = {
        iso: new THREE.Vector3(1.0, 0.78, 1.05).normalize(),
        front: new THREE.Vector3(0, 0.05, 1).normalize(),
        right: new THREE.Vector3(1, 0.05, 0).normalize(),
        top: new THREE.Vector3(0, 1, 0.001).normalize(),
      };
      const desiredPos = center.clone().add(dirMap[preset].multiplyScalar(dist));

      // Update ortho frustum
      const container = mountRef.current;
      const w = container?.clientWidth || 800;
      const h = container?.clientHeight || 600;
      const aspect = w / Math.max(1, h);
      const frustum = maxDim * 1.45;
      ctx.orthoCam.left = (-frustum * aspect) / 2;
      ctx.orthoCam.right = (frustum * aspect) / 2;
      ctx.orthoCam.top = frustum / 2;
      ctx.orthoCam.bottom = -frustum / 2;
      ctx.orthoCam.near = Math.max(0.5, maxDim * 0.005);
      ctx.orthoCam.far = maxDim * 40;
      ctx.orthoCam.updateProjectionMatrix();

      ctx.perspCam.near = Math.max(0.5, maxDim * 0.005);
      ctx.perspCam.far = maxDim * 40;
      ctx.perspCam.updateProjectionMatrix();

      if (immediate || ctx.isSoftwareGl) {
        ctx.transition.active = false;
        ctx.activeCam.position.copy(desiredPos);
        ctx.controls.target.copy(center);
        ctx.controls.update();
        ctx.requestRender();
      } else {
        ctx.transition.pos.copy(desiredPos);
        ctx.transition.look.copy(center);
        ctx.transition.active = true;
        ctx.requestRender();
      }
    });

    // Expose imperative handle
    useImperativeHandle(
      ref,
      () => ({
        fitToObject: (immediate = false) => applyCameraFit.current(activePreset, immediate),
        resetCamera: () => {
          setActivePreset('iso');
          applyCameraFit.current('iso', false);
        },
        setPreset: (preset: CameraPreset) => {
          setActivePreset(preset);
          applyCameraFit.current(preset, false);
        },
      }),
      [activePreset]
    );

    // Initialize Three.js scene once
    useEffect(() => {
      const mount = mountRef.current;
      if (!mount) return;
      if (!checkWebGlAvailable()) {
        setWebglStatus('unavailable');
        return;
      }

      const isSoftwareGl = detectSoftwareGl();
      const width = Math.max(1, mount.clientWidth);
      const height = Math.max(1, mount.clientHeight);
      const aspect = width / height;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(viewportBg);

      const perspCam = new THREE.PerspectiveCamera(40, aspect, 1, 20000);
      perspCam.position.set(320, 260, 340);

      const frustum = 320;
      const orthoCam = new THREE.OrthographicCamera(
        (-frustum * aspect) / 2,
        (frustum * aspect) / 2,
        frustum / 2,
        -frustum / 2,
        1,
        20000
      );
      orthoCam.position.copy(perspCam.position);

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      mount.innerHTML = '';
      mount.appendChild(renderer.domElement);

      // Studio environment reflections for metallic/glass PBR materials
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmrem.dispose();

      // 3-point warm/cool studio lighting
      const hemi = new THREE.HemisphereLight(0xeef4ff, 0xcbd5e1, 0.9);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xfff8ef, 1.5);
      keyLight.position.set(420, 620, 380);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      keyLight.shadow.camera.left = -600;
      keyLight.shadow.camera.right = 600;
      keyLight.shadow.camera.top = 600;
      keyLight.shadow.camera.bottom = -600;
      keyLight.shadow.camera.near = 10;
      keyLight.shadow.camera.far = 2500;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0xc7dcff, 0.55);
      rimLight.position.set(-400, 260, -420);
      scene.add(rimLight);

      // Grid & Z-up axes
      const gridHelper = new THREE.GridHelper(1200, 24, 0x94a3b8, 0xd1dae6);
      gridHelper.position.y = -0.4;
      scene.add(gridHelper);

      const axesGroup = createBgdAxesHelper(140);
      axesGroup.position.y = 0.2;
      scene.add(axesGroup);

      // Soft contact shadow plane
      const shadowTex = createContactShadowTexture();
      const shadowPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(500, 500),
        new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.75 })
      );
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.y = -0.25;
      scene.add(shadowPlane);

      const modelContainer = new THREE.Group();
      modelContainer.name = 'BGD_ModelContainer';
      scene.add(modelContainer);

      const connectorsContainer = new THREE.Group();
      connectorsContainer.name = 'BGD_ConnectorsContainer';
      scene.add(connectorsContainer);

      const controls = new OrbitControls(perspCam, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.08;
      controls.screenSpacePanning = true;
      controls.maxDistance = 12000;
      controls.minDistance = 20;

      let frameId = 0;
      let renderBusy = false;
      let renderDirty = false;
      let disposed = false;

      const transition = { active: false, pos: new THREE.Vector3(), look: new THREE.Vector3() };

      const afterDraw = (cb: () => void): void => {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl.fenceSync !== 'function') {
          frameId = window.setTimeout(cb, 50);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = (): void => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 60);
          }
        };
        frameId = window.setTimeout(poll, 5);
      };

      const requestRender = (): void => {
        if (disposed) return;
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = requestAnimationFrame(() => {
          if (disposed) return;
          renderDirty = false;
          const ctx = sceneRef.current;
          if (!ctx) {
            renderBusy = false;
            return;
          }
          let keepGoing = false;
          if (ctx.transition.active) {
            const alpha = 0.22;
            ctx.activeCam.position.lerp(ctx.transition.pos, alpha);
            ctx.controls.target.lerp(ctx.transition.look, alpha);
            if (
              ctx.activeCam.position.distanceTo(ctx.transition.pos) < 0.8 &&
              ctx.controls.target.distanceTo(ctx.transition.look) < 0.8
            ) {
              ctx.activeCam.position.copy(ctx.transition.pos);
              ctx.controls.target.copy(ctx.transition.look);
              ctx.transition.active = false;
            } else {
              keepGoing = true;
            }
          }
          if (ctx.controls.update()) {
            keepGoing = true;
          }
          if (ctx.activeArtifact?.hasAnimation && animPlayingRef.current) {
            const nowMs = performance.now();
            const dtSec = Math.min(0.1, Math.max(0, (nowMs - ctx.lastTickMs) / 1000));
            ctx.lastTickMs = nowMs;
            ctx.animElapsedSec += dtSec;
            ctx.activeArtifact.tick(ctx.animElapsedSec, dtSec);
            keepGoing = true;
          } else {
            ctx.lastTickMs = performance.now();
          }
          renderer.render(scene, ctx.activeCam);

          const done = (): void => {
            renderBusy = false;
            if (renderDirty || keepGoing) requestRender();
          };
          if (isSoftwareGl) afterDraw(done);
          else done();
        });
      };

      controls.addEventListener('start', () => {
        transition.active = false;
      });
      controls.addEventListener('change', () => {
        requestRender();
        const cb = onCameraChangeRef.current;
        const ctx = sceneRef.current;
        if (!cb || !ctx || applyingExternalCamRef.current) return;
        const offset = ctx.activeCam.position.clone().sub(ctx.controls.target);
        const dist = offset.length();
        if (dist <= 1e-3 || ctx.span <= 1e-3) return;
        const dir = offset.divideScalar(dist);
        localSeqRef.current += 1;
        cb({
          direction: [dir.x, dir.y, dir.z],
          distanceRatio: dist / ctx.span,
          projection: projectionRef.current,
          senderId: localSenderIdRef.current,
          seq: localSeqRef.current,
        });
      });

      // Click selection (raycast only against modelContainer meshes)
      let downPos = { x: 0, y: 0 };
      const onPointerDown = (e: PointerEvent): void => {
        downPos = { x: e.clientX, y: e.clientY };
      };
      const onPointerUp = (e: PointerEvent): void => {
        if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 5) return;
        const ctx = sceneRef.current;
        if (!ctx) return;
        const rect = renderer.domElement.getBoundingClientRect();
        _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        _raycaster.setFromCamera(_pointer, ctx.activeCam);
        const hits = _raycaster.intersectObjects(ctx.modelContainer.children, true);
        if (hits.length > 0) {
          // Check interactive 3D display buttons first
          for (const h of hits) {
            if (h.uv && ctx.activeArtifact && h.object.userData?.bgdDisplayId) {
              const btnHit = ctx.activeArtifact.hitTestDisplay(h.object, h.uv);
              if (btnHit?.event && onDisplayButtonEventRef.current) {
                onDisplayButtonEventRef.current(btnHit.event);
                return;
              }
            }
          }
          if (!onSelectOutputRef.current) return;
          const outId = hits[0].object.userData?.bgdOutputId;
          onSelectOutputRef.current(typeof outId === 'string' ? outId : null);
        } else if (onSelectOutputRef.current) {
          onSelectOutputRef.current(null);
        }
      };
      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      const onContextLost = (e: Event): void => {
        e.preventDefault();
        setWebglStatus('lost');
      };
      const onContextRestored = (): void => {
        setWebglStatus('ok');
        requestRender();
      };
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

      sceneRef.current = {
        scene,
        renderer,
        perspCam,
        orthoCam,
        activeCam: perspCam,
        controls,
        modelContainer,
        connectorsContainer,
        gridHelper,
        axesGroup,
        shadowPlane,
        requestRender,
        isSoftwareGl,
        bounds: new THREE.Box3(),
        span: 200,
        transition,
        activeArtifact: null,
        animElapsedSec: 0,
        lastTickMs: performance.now(),
      };

      const resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry || !sceneRef.current) return;
        const nw = Math.max(1, Math.floor(entry.contentRect.width));
        const nh = Math.max(1, Math.floor(entry.contentRect.height));
        const asp = nw / nh;
        perspCam.aspect = asp;
        perspCam.updateProjectionMatrix();

        const fr = Math.max(120, sceneRef.current.span * 1.45);
        orthoCam.left = (-fr * asp) / 2;
        orthoCam.right = (fr * asp) / 2;
        orthoCam.top = fr / 2;
        orthoCam.bottom = -fr / 2;
        orthoCam.updateProjectionMatrix();

        renderer.setSize(nw, nh);
        requestRender();
      });
      resizeObserver.observe(mount);

      requestRender();

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        resizeObserver.disconnect();
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
        controls.dispose();
        disposeGroup(connectorsContainer);
        disposeGroup(axesGroup);
        gridHelper.geometry.dispose();
        if (Array.isArray(gridHelper.material)) gridHelper.material.forEach((m) => m.dispose());
        else gridHelper.material.dispose();
        shadowPlane.geometry.dispose();
        (shadowPlane.material as THREE.MeshBasicMaterial).dispose();
        shadowTex.dispose();
        envTex.dispose();
        renderer.dispose();
        sceneRef.current = null;
      };
    }, [viewportBg]);

    // Mount updated artifact without tearing down WebGL context
    useEffect(() => {
      const ctx = sceneRef.current;
      if (!ctx) return;

      ctx.modelContainer.clear();
      disposeGroup(ctx.connectorsContainer);
      ctx.activeArtifact = artifact;
      ctx.animElapsedSec = 0;
      ctx.lastTickMs = performance.now();

      if (!artifact) {
        ctx.bounds.makeEmpty();
        ctx.requestRender();
        return;
      }

      ctx.modelContainer.add(artifact.rootGroup);
      ctx.modelContainer.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(ctx.modelContainer);
      ctx.bounds.copy(box);

      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      if (!box.isEmpty()) {
        box.getSize(size);
        box.getCenter(center);
      } else {
        size.set(200, 100, 200);
        center.set(0, 50, 0);
      }
      const span = Math.max(size.x, size.y, size.z, 80);
      ctx.span = span;

      // Adapt ground contact shadow & grid scale to model size
      const groundScale = Math.max(1.6, span * 0.0085);
      ctx.shadowPlane.scale.set(groundScale, groundScale, 1);
      ctx.shadowPlane.position.set(center.x, box.min.y - 0.3, center.z);
      ctx.gridHelper.position.set(0, Math.min(0, box.min.y) - 0.6, 0);
      const gridScale = Math.max(0.5, span / 320);
      ctx.gridHelper.scale.set(gridScale, 1, gridScale);
      const axesScale = Math.max(0.35, span / 480);
      ctx.axesGroup.scale.setScalar(axesScale);

      // Build connector markers
      const cGroup = buildConnectorMarkersGroup(artifact.connectors, span);
      ctx.connectorsContainer.add(cGroup);

      // Apply current wireframe and selection highlight
      ctx.modelContainer.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          const mat = mesh.material as THREE.MeshStandardMaterial;
          if (mat && 'wireframe' in mat) {
            mat.wireframe = wireframeRef.current;
          }
          const isSelected = Boolean(
            selectedOutputIdRef.current && mesh.userData?.bgdOutputId === selectedOutputIdRef.current
          );
          if (mat && 'emissive' in mat) {
            mat.emissive.setHex(isSelected ? 0x1d4ed8 : 0x000000);
            mat.emissiveIntensity = isSelected ? 0.28 : 0;
          }
        }
      });

      // Fit only when fitKey changes (switching object), preserve camera during param tweaks
      if (fitKey !== undefined && fitKey !== lastFitKeyRef.current) {
        lastFitKeyRef.current = fitKey;
        applyCameraFit.current(activePreset, true);
      } else if (lastFitKeyRef.current === undefined) {
        lastFitKeyRef.current = fitKey ?? 'init';
        applyCameraFit.current(activePreset, true);
      } else {
        ctx.requestRender();
      }
    }, [artifact, fitKey, activePreset]);

    // Sync wireframe & selection highlight
    useEffect(() => {
      const ctx = sceneRef.current;
      if (!ctx) return;
      ctx.modelContainer.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          const mat = mesh.material as THREE.MeshStandardMaterial;
          if (mat && 'wireframe' in mat) mat.wireframe = wireframe;
          const isSelected = Boolean(selectedOutputId && mesh.userData?.bgdOutputId === selectedOutputId);
          if (mat && 'emissive' in mat) {
            mat.emissive.setHex(isSelected ? 0x1d4ed8 : 0x000000);
            mat.emissiveIntensity = isSelected ? 0.28 : 0;
          }
        }
      });
      ctx.requestRender();
    }, [wireframe, selectedOutputId]);

    // Sync visibility helpers
    useEffect(() => {
      const ctx = sceneRef.current;
      if (!ctx) return;
      ctx.gridHelper.visible = showGrid;
      ctx.axesGroup.visible = showAxes;
      ctx.connectorsContainer.visible = showConnectors;
      ctx.requestRender();
    }, [showGrid, showAxes, showConnectors]);

    // Apply external synchronized camera state with echo-loop guard
    useEffect(() => {
      if (!syncedCamera || syncedCamera.senderId === localSenderIdRef.current) return;
      if (syncedCamera.seq === lastAppliedSeqRef.current) return;
      const ctx = sceneRef.current;
      if (!ctx) return;
      lastAppliedSeqRef.current = syncedCamera.seq;
      applyingExternalCamRef.current = true;
      try {
        if (syncedCamera.projection !== projectionRef.current) {
          setProjection(syncedCamera.projection);
          const to = syncedCamera.projection === 'perspective' ? ctx.perspCam : ctx.orthoCam;
          ctx.activeCam = to;
          ctx.controls.object = to;
        }
        const center = new THREE.Vector3();
        if (ctx.bounds.isEmpty()) center.set(0, 60, 0);
        else ctx.bounds.getCenter(center);
        const dir = new THREE.Vector3(...syncedCamera.direction).normalize();
        const dist = Math.max(10, ctx.span * Math.max(0.25, Math.min(12, syncedCamera.distanceRatio)));
        ctx.transition.active = false;
        ctx.controls.target.copy(center);
        ctx.activeCam.position.copy(center).addScaledVector(dir, dist);
        ctx.controls.update();
        ctx.requestRender();
      } finally {
        applyingExternalCamRef.current = false;
      }
    }, [syncedCamera]);

    // Switch projection perspective <-> orthographic
    const handleToggleProjection = (mode: ProjectionMode): void => {
      setProjection(mode);
      const ctx = sceneRef.current;
      if (!ctx) return;
      const from = ctx.activeCam;
      const to = mode === 'perspective' ? ctx.perspCam : ctx.orthoCam;
      to.position.copy(from.position);
      to.quaternion.copy(from.quaternion);
      ctx.activeCam = to;
      ctx.controls.object = to;
      ctx.controls.update();
      ctx.requestRender();
    };

    const handlePresetClick = (preset: CameraPreset): void => {
      setActivePreset(preset);
      applyCameraFit.current(preset, false);
    };

    return (
      <div className="relative h-full w-full overflow-hidden bg-[#eef2f6]">
        {/* Isolated WebGL mount */}
        <div ref={mountRef} className="h-full w-full" aria-label="BGD 3D Viewport" />

        {/* Stale preview or WebGL fallback banner */}
        {staleBanner && (
          <div
            role="status"
            className="pointer-events-auto absolute top-3 left-1/2 z-20 flex max-w-[92%] -translate-x-1/2 items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900 shadow-sm"
          >
            <TriangleAlert className="h-3.5 w-3.5 shrink-0 text-amber-600" />
            <span className="truncate">{staleBanner}</span>
          </div>
        )}

        {errorOverlay && !artifact && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-slate-100/95 p-6 text-center">
            <TriangleAlert className="h-6 w-6 text-red-600" />
            <p className="max-w-md text-sm font-medium text-slate-900">Не удалось построить 3D-геометрию</p>
            <p className="max-w-md text-xs text-slate-600">{errorOverlay}</p>
          </div>
        )}

        {webglStatus !== 'ok' && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 bg-slate-100 p-6 text-center">
            <Box className="h-7 w-7 text-slate-500" />
            <p className="text-sm font-semibold text-slate-900">
              {webglStatus === 'lost' ? 'Контекст WebGL потерян' : 'WebGL недоступен в этой среде'}
            </p>
            <p className="max-w-sm text-xs text-slate-600">
              Параметры, структура графа, IR и диагностика продолжают работать в инспекторе.
            </p>
          </div>
        )}

        {/* Quiet bottom toolbar (solid background — zero backdrop-blur over WebGL) */}
        <div
          className={`pointer-events-auto absolute bottom-3 left-1/2 z-20 flex max-w-[96%] -translate-x-1/2 items-center gap-1 overflow-x-auto rounded-lg border border-slate-200 bg-white px-2 py-1.5 shadow-sm ${
            compact ? 'text-[11px]' : 'text-xs'
          }`}
        >
          {/* Camera presets */}
          <div className="flex items-center gap-0.5 pr-1.5 border-r border-slate-200">
            {(
              [
                ['iso', 'Изо'],
                ['front', 'Фронт'],
                ['right', 'Справа'],
                ['top', 'План'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => handlePresetClick(key)}
                className={`whitespace-nowrap shrink-0 rounded px-2 py-1 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  activePreset === key
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Projection toggle */}
          {!compact && (
            <div className="flex items-center gap-0.5 pr-1.5 border-r border-slate-200">
              <button
                type="button"
                onClick={() => handleToggleProjection('perspective')}
                className={`whitespace-nowrap shrink-0 rounded px-2 py-1 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  projection === 'perspective'
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Персп.
              </button>
              <button
                type="button"
                onClick={() => handleToggleProjection('orthographic')}
                className={`whitespace-nowrap shrink-0 rounded px-2 py-1 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  projection === 'orthographic'
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Орто
              </button>
            </div>
          )}

          {/* Display toggles */}
          <div className="flex items-center gap-0.5 pr-1.5 border-r border-slate-200">
            <button
              type="button"
              onClick={() => setWireframe((v) => !v)}
              title="Режим каркаса"
              className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded px-2 py-1 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                wireframe ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Hexagon className="h-3.5 w-3.5" />
              {!compact && <span>Каркас</span>}
            </button>
            <button
              type="button"
              onClick={() => setShowConnectors((v) => !v)}
              title="Показать/скрыть коннекторы"
              className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded px-2 py-1 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                showConnectors ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Plug className="h-3.5 w-3.5" />
              {!compact && <span>Порты</span>}
            </button>
            <button
              type="button"
              onClick={() => setShowGrid((v) => !v)}
              title="Сетка"
              className={`inline-flex items-center whitespace-nowrap shrink-0 rounded p-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                showGrid ? 'bg-slate-100 text-slate-900' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
              }`}
            >
              <Grid3x3 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowAxes((v) => !v)}
              title="Оси BGD (Z вверх)"
              className={`inline-flex items-center whitespace-nowrap shrink-0 rounded p-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                showAxes ? 'bg-slate-100 text-slate-900' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
              }`}
            >
              <Compass className="h-3.5 w-3.5" />
            </button>
            {artifact?.hasAnimation && (
              <button
                type="button"
                onClick={() => setAnimPlaying((v) => !v)}
                title={animPlaying ? 'Пауза анимации' : 'Воспроизвести анимацию'}
                className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded px-2 py-1 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  animPlaying ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {animPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {!compact && <span>{animPlaying ? 'Пауза' : 'Пуск'}</span>}
              </button>
            )}
          </div>

          {/* Camera actions */}
          <button
            type="button"
            onClick={() => applyCameraFit.current(activePreset, false)}
            title="Вписать в экран (F)"
            className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded px-2 py-1 font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span>Fit</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActivePreset('iso');
              applyCameraFit.current('iso', false);
            }}
            title="Сбросить камеру"
            className="inline-flex items-center whitespace-nowrap shrink-0 rounded p-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Quiet corner coordinate legend */}
        <div className="pointer-events-none absolute top-3 left-3 z-10 flex items-center gap-2 text-[11px] font-mono tabular-nums text-slate-500">
          <span>Z вверх · мм · град</span>
        </div>
      </div>
    );
  }
);
