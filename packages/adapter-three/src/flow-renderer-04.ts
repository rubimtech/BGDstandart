import * as THREE from 'three';
import type { BehaviorRuntimeState, IrFlowV04 } from '@bgd/core';

export interface FlowRenderState {
  visible: boolean;
  playing: boolean;
  direction: 'supply' | 'exhaust' | 'bidirectional' | 'internal';
  jetMode: 'coanda' | 'angled' | 'vertical' | 'spread';
  mountingContext: 'isolated' | 'ceiling' | 'wall';
  velocityMs: number;
  throw02M: number;
  flowId: string;
}

export interface ThreeFlowsV04Controller {
  group: THREE.Group;
  updateFromRuntime: (runtime: BehaviorRuntimeState) => void;
  setTime: (elapsedSec: number) => void;
  tick: (deltaSec: number) => void;
  getStates: () => FlowRenderState[];
  dispose: () => void;
}

function velocityToColor(
  normV: number,
  colorScale: IrFlowV04['field']['colorScale']
): THREE.Color {
  const c = new THREE.Color();
  const t = Math.max(0, Math.min(1, normV));
  if (colorScale === 'cfd-exhaust') {
    if (t < 0.5) {
      c.lerpColors(new THREE.Color('#3b82f6'), new THREE.Color('#06b6d4'), t * 2);
    } else {
      c.lerpColors(new THREE.Color('#06b6d4'), new THREE.Color('#10b981'), (t - 0.5) * 2);
    }
    return c;
  }
  if (colorScale === 'thermal') {
    c.lerpColors(new THREE.Color('#38bdf8'), new THREE.Color('#ef4444'), t);
    return c;
  }
  if (colorScale === 'mono') {
    return new THREE.Color('#0284c7');
  }
  // CFD supply scale: red -> orange -> lime -> cyan -> blue
  if (t > 0.72) {
    c.lerpColors(new THREE.Color('#f97316'), new THREE.Color('#ef4444'), (t - 0.72) / 0.28);
  } else if (t > 0.45) {
    c.lerpColors(new THREE.Color('#84cc16'), new THREE.Color('#f97316'), (t - 0.45) / 0.27);
  } else if (t > 0.22) {
    c.lerpColors(new THREE.Color('#06b6d4'), new THREE.Color('#84cc16'), (t - 0.22) / 0.23);
  } else {
    c.lerpColors(new THREE.Color('#3b82f6'), new THREE.Color('#06b6d4'), t / 0.22);
  }
  return c;
}

function createSoftParticleTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.85)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds 4 panels around a rectangular cutout opening in canonical BGD Z-up space.
 * Plane sits in XY at given Z, or in XZ at given Y.
 */
function buildCutoutPlaneXY(
  totalW: number,
  totalD: number,
  holeMinX: number,
  holeMaxX: number,
  holeMinY: number,
  holeMaxY: number,
  zPos: number,
  thickness: number,
  mat: THREE.Material,
  edgeMat: THREE.LineBasicMaterial,
  geos: THREE.BufferGeometry[],
  mats: THREE.Material[]
): THREE.Group {
  const g = new THREE.Group();
  const minX = -totalW / 2;
  const maxX = totalW / 2;
  const minY = -totalD / 2;
  const maxY = totalD / 2;

  const rects: Array<[number, number, number, number]> = [
    [minX, maxX, minY, holeMinY],
    [minX, maxX, holeMaxY, maxY],
    [minX, holeMinX, holeMinY, holeMaxY],
    [holeMaxX, maxX, holeMinY, holeMaxY],
  ];

  for (const [x0, x1, y0, y1] of rects) {
    const w = x1 - x0;
    const d = y1 - y0;
    if (w <= 1 || d <= 1) continue;
    const geo = new THREE.BoxGeometry(w, d, thickness);
    geos.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, zPos + thickness / 2);
    g.add(mesh);

    const edgeGeo = new THREE.EdgesGeometry(geo);
    geos.push(edgeGeo);
    const edges = new THREE.LineSegments(edgeGeo, edgeMat);
    edges.position.copy(mesh.position);
    g.add(edges);
  }

  const frameGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(holeMinX, holeMinY, zPos - 0.5),
    new THREE.Vector3(holeMaxX, holeMinY, zPos - 0.5),
    new THREE.Vector3(holeMaxX, holeMaxY, zPos - 0.5),
    new THREE.Vector3(holeMinX, holeMaxY, zPos - 0.5),
    new THREE.Vector3(holeMinX, holeMinY, zPos - 0.5),
  ]);
  const frameMat = new THREE.LineBasicMaterial({ color: 0x0284c7 });
  geos.push(frameGeo);
  mats.push(frameMat);
  g.add(new THREE.Line(frameGeo, frameMat));
  return g;
}

interface FlowParticle {
  curveIdx: number;
  baseT: number;
  speed: number;
  lateralMm: number;
}

interface BuiltFlowInstance {
  spec: IrFlowV04;
  container: THREE.Group;
  curves: THREE.CatmullRomCurve3[];
  particles: FlowParticle[];
  particlePoints: THREE.Points | null;
  lastKey: string;
  state: FlowRenderState;
  ownedGeos: THREE.BufferGeometry[];
  ownedMats: THREE.Material[];
}

/**
 * General 4-layer BGD 0.4.0 Flow Renderer (canonical Z-up coordinate system, units mm).
 * Renders multi-slice streamlines, semi-transparent velocity plume ribbons,
 * deterministic velocity-attenuated particles, and optional mounting cutout planes.
 */
export function buildFlowsV04Controller(flows: IrFlowV04[]): ThreeFlowsV04Controller {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'BGD_Flows_V04';
  const sharedParticleTex = createSoftParticleTexture();
  const instances: BuiltFlowInstance[] = [];
  let currentElapsedSec = 0;

  const clearInstance = (inst: BuiltFlowInstance): void => {
    for (const g of inst.ownedGeos) g.dispose();
    for (const m of inst.ownedMats) m.dispose();
    inst.ownedGeos = [];
    inst.ownedMats = [];
    inst.container.clear();
    inst.curves = [];
    inst.particles = [];
    inst.particlePoints = null;
  };

  const rebuildInstance = (inst: BuiltFlowInstance): void => {
    clearInstance(inst);
    const { spec, state } = inst;
    if (!state.visible) return;

    const lenMm = Math.max(80, spec.topology.slotLengthMm);
    const widthMm = Math.max(18, spec.model.grilleWidthMm);
    const isExhaust = state.direction === 'exhaust';
    const colorScale: IrFlowV04['field']['colorScale'] = isExhaust
      ? 'cfd-exhaust'
      : spec.field.colorScale;

    const origin = new THREE.Vector3(
      spec.topology.origin[0],
      spec.topology.origin[1],
      spec.topology.origin[2]
    );
    const throwMm = Math.min(2600, Math.max(950, state.throw02M * 440));
    const sliceCount = Math.max(1, Math.min(8, spec.field.slices));

    // Compute x offsets along slot length
    const xOffsets: number[] = [];
    if (sliceCount === 1) {
      xOffsets.push(origin.x);
    } else {
      const span = Math.max(120, lenMm - 120);
      for (let i = 0; i < sliceCount; i += 1) {
        const f = -0.38 + (0.76 * i) / (sliceCount - 1);
        xOffsets.push(origin.x + f * span);
      }
    }

    // 1. Optional architectural mounting context (ceiling / wall slab with cutout)
    if (spec.visualization.showMountingContext && state.mountingContext !== 'isolated') {
      const gklMat = new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        roughness: 0.78,
        metalness: 0.02,
        transparent: true,
        opacity: 0.52,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const gklEdgeMat = new THREE.LineBasicMaterial({
        color: 0x94a3b8,
        transparent: true,
        opacity: 0.65,
      });
      inst.ownedMats.push(gklMat, gklEdgeMat);

      if (state.mountingContext === 'ceiling') {
        const slabW = Math.max(lenMm + 1400, 2400);
        const slabD = Math.max(throwMm * 1.45, 2200);
        const slab = buildCutoutPlaneXY(
          slabW,
          slabD,
          origin.x - lenMm / 2,
          origin.x + lenMm / 2,
          origin.y - widthMm / 2,
          origin.y + widthMm / 2,
          origin.z,
          24,
          gklMat,
          gklEdgeMat,
          inst.ownedGeos,
          inst.ownedMats
        );
        inst.container.add(slab);
      } else if (state.mountingContext === 'wall') {
        // Vertical backing wall in XZ plane plus ceiling lip overhead for Coanda effect
        const slabW = Math.max(lenMm + 1400, 2400);
        const slabD = Math.max(throwMm * 1.2, 2000);
        const wallGeo = new THREE.BoxGeometry(slabW, 24, 1400);
        inst.ownedGeos.push(wallGeo);
        const wallMesh = new THREE.Mesh(wallGeo, gklMat);
        wallMesh.position.set(origin.x, origin.y + widthMm / 2 + 12, origin.z - 500);
        inst.container.add(wallMesh);

        const ceilGeo = new THREE.BoxGeometry(slabW, slabD, 24);
        inst.ownedGeos.push(ceilGeo);
        const ceilMesh = new THREE.Mesh(ceilGeo, gklMat);
        ceilMesh.position.set(origin.x, origin.y - slabD / 2, origin.z + 220);
        inst.container.add(ceilMesh);
      }
    }

    // 2. Multi-slice streamline curves (in canonical Z-up mm)
    const curves: THREE.CatmullRomCurve3[] = [];
    const dirs = spec.topology.isShadow ? [-1] : [-1, 1];
    const axis = new THREE.Vector3(spec.topology.axis[0], spec.topology.axis[1], spec.topology.axis[2]).normalize();
    const isInternalPipe = state.direction === 'internal';

    if (isInternalPipe) {
      curves.push(
        new THREE.CatmullRomCurve3([
          origin.clone(),
          origin.clone().addScaledVector(axis, 240),
        ])
      );
    } else if (isExhaust) {
      const branches = [-1, 0, 1];
      for (const bx of xOffsets) {
        for (const dSign of branches) {
          curves.push(
            new THREE.CatmullRomCurve3([
              new THREE.Vector3(bx, origin.y + dSign * (throwMm * 0.45), origin.z - 680),
              new THREE.Vector3(bx, origin.y + dSign * 220, origin.z - 340),
              new THREE.Vector3(bx, origin.y + dSign * 55, origin.z - 120),
              new THREE.Vector3(bx, origin.y, origin.z - 8),
            ])
          );
        }
      }
    } else if (state.jetMode === 'vertical') {
      const slots = Math.max(1, spec.topology.slotsCount);
      const slotOffsetsY = slots > 1 ? [-0.22, 0.22] : [0];
      for (const bx of xOffsets) {
        for (const sy of slotOffsetsY) {
          const y0 = origin.y + sy * widthMm;
          curves.push(
            new THREE.CatmullRomCurve3([
              new THREE.Vector3(bx, y0, origin.z - 8),
              new THREE.Vector3(bx, y0 + sy * 140, origin.z - 380),
              new THREE.Vector3(bx, y0 + sy * 280, origin.z - 820),
              new THREE.Vector3(bx, y0 + sy * 420, origin.z - Math.min(1600, throwMm * 0.85)),
            ])
          );
        }
      }
    } else if (state.jetMode === 'angled' || state.jetMode === 'spread') {
      for (const bx of xOffsets) {
        for (const dSign of dirs) {
          curves.push(
            new THREE.CatmullRomCurve3([
              new THREE.Vector3(bx, origin.y, origin.z - 8),
              new THREE.Vector3(bx, origin.y + dSign * 240, origin.z - 220),
              new THREE.Vector3(bx, origin.y + dSign * (throwMm * 0.48), origin.z - 520),
              new THREE.Vector3(bx, origin.y + dSign * (throwMm * 0.78), origin.z - 900),
            ])
          );
        }
      }
    } else {
      // Coanda ceiling-attached jet along ±Y with gentle detachment drop
      for (const bx of xOffsets) {
        for (const dSign of dirs) {
          curves.push(
            new THREE.CatmullRomCurve3([
              new THREE.Vector3(bx, origin.y, origin.z - 8),
              new THREE.Vector3(bx, origin.y + dSign * 180, origin.z - 36),
              new THREE.Vector3(bx, origin.y + dSign * (throwMm * 0.42), origin.z - 56),
              new THREE.Vector3(bx, origin.y + dSign * (throwMm * 0.74), origin.z - 120),
              new THREE.Vector3(bx, origin.y + dSign * throwMm, origin.z - 360),
            ])
          );
        }
      }
    }
    inst.curves = curves;

    // 3. Streamlines + volumetric semi-transparent velocity plume ribbons
    const segs = 28;
    const halfSpanX = isInternalPipe ? 12 : Math.max(85, (lenMm - 80) / (sliceCount * 2.1));

    for (const curve of curves) {
      const pts = curve.getPoints(segs);
      const colors: number[] = [];
      for (let i = 0; i <= segs; i += 1) {
        const t = i / segs;
        const velNorm = isExhaust ? 0.12 + 0.88 * Math.pow(t, 1.5) : Math.pow(1 - t, 1.15);
        const col = velocityToColor(velNorm, colorScale);
        colors.push(col.r, col.g, col.b);
      }

      if (spec.visualization.showStreamlines) {
        const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
        lineGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        const lineMat = new THREE.LineBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: Math.min(0.95, spec.visualization.opacity),
        });
        inst.ownedGeos.push(lineGeo);
        inst.ownedMats.push(lineMat);
        inst.container.add(new THREE.Line(lineGeo, lineMat));
      }

      if (spec.visualization.showPlumeRibbons && !isInternalPipe) {
        const plumePos: number[] = [];
        const plumeCol: number[] = [];
        const plumeIdx: number[] = [];
        for (let i = 0; i <= segs; i += 1) {
          const t = i / segs;
          const p = pts[i];
          const spreadFactor = isExhaust ? 1.5 - t * 0.7 : 0.72 + t * 0.75;
          const hw = halfSpanX * spreadFactor;
          const velNorm = isExhaust ? 0.12 + 0.88 * Math.pow(t, 1.5) : Math.pow(1 - t, 1.15);
          const col = velocityToColor(velNorm, colorScale);

          plumePos.push(p.x - hw, p.y, p.z);
          plumePos.push(p.x + hw, p.y, p.z);
          plumeCol.push(col.r, col.g, col.b);
          plumeCol.push(col.r, col.g, col.b);

          if (i < segs) {
            const base = i * 2;
            plumeIdx.push(base, base + 1, base + 2);
            plumeIdx.push(base + 1, base + 3, base + 2);
          }
        }
        const plumeGeo = new THREE.BufferGeometry();
        plumeGeo.setAttribute('position', new THREE.Float32BufferAttribute(plumePos, 3));
        plumeGeo.setAttribute('color', new THREE.Float32BufferAttribute(plumeCol, 3));
        plumeGeo.setIndex(plumeIdx);
        plumeGeo.computeVertexNormals();
        const plumeMat = new THREE.MeshBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0.24 * spec.visualization.opacity,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        inst.ownedGeos.push(plumeGeo);
        inst.ownedMats.push(plumeMat);
        const plumeMesh = new THREE.Mesh(plumeGeo, plumeMat);
        plumeMesh.renderOrder = 3;
        inst.container.add(plumeMesh);
      }
    }

    // 4. Deterministic seeded particles along streamlines
    if (spec.visualization.showParticles && curves.length > 0) {
      const particlesPerCurve = isInternalPipe ? 18 : 14;
      const total = curves.length * particlesPerCurve;
      const posArr = new Float32Array(total * 3);
      const colArr = new Float32Array(total * 3);

      for (let cIdx = 0; cIdx < curves.length; cIdx += 1) {
        for (let p = 0; p < particlesPerCurve; p += 1) {
          const baseT = (p / particlesPerCurve + ((cIdx * 0.17 + (spec.visualization.seed % 17) * 0.03) % 1)) % 1;
          inst.particles.push({
            curveIdx: cIdx,
            baseT,
            speed: (0.28 + 0.07 * (p % 3)) * Math.max(0.65, Math.min(1.75, state.velocityMs / 2.6)),
            lateralMm: ((p % 5) - 2) * (isInternalPipe ? 6 : 22),
          });
        }
      }

      const ptsGeo = new THREE.BufferGeometry();
      ptsGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      ptsGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
      const ptsMat = new THREE.PointsMaterial({
        size: isInternalPipe ? 12 : 34,
        ...(sharedParticleTex ? { map: sharedParticleTex } : {}),
        vertexColors: true,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        sizeAttenuation: true,
      });
      inst.ownedGeos.push(ptsGeo);
      inst.ownedMats.push(ptsMat);
      const pts = new THREE.Points(ptsGeo, ptsMat);
      pts.renderOrder = 6;
      inst.container.add(pts);
      inst.particlePoints = pts;
    }
  };

  const updateParticlePositions = (elapsedSec: number): void => {
    const tmp = new THREE.Vector3();
    for (const inst of instances) {
      if (!inst.particlePoints || inst.particles.length === 0 || inst.curves.length === 0) continue;
      const posAttr = inst.particlePoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const colAttr = inst.particlePoints.geometry.getAttribute('color') as THREE.BufferAttribute;
      const isExhaust = inst.state.direction === 'exhaust';
      const colorScale: IrFlowV04['field']['colorScale'] = isExhaust
        ? 'cfd-exhaust'
        : inst.spec.field.colorScale;

      for (let i = 0; i < inst.particles.length; i += 1) {
        const pt = inst.particles[i];
        const u = ((pt.baseT + elapsedSec * pt.speed) % 1 + 1) % 1;
        const curvedU = isExhaust ? Math.pow(u, 0.85) : 1 - Math.pow(1 - u, 1.35);
        inst.curves[pt.curveIdx].getPointAt(curvedU, tmp);
        posAttr.setXYZ(i, tmp.x + pt.lateralMm, tmp.y, tmp.z);

        const velNorm = isExhaust
          ? 0.12 + 0.88 * Math.pow(curvedU, 1.5)
          : Math.pow(1 - curvedU, 1.15);
        const col = velocityToColor(velNorm, colorScale);
        colAttr.setXYZ(i, col.r, col.g, col.b);
      }
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
    }
  };

  for (const spec of flows) {
    const container = new THREE.Group();
    container.name = `BGD_FlowV04_${spec.id}`;
    rootGroup.add(container);

    const state: FlowRenderState = {
      visible: true,
      playing: true,
      direction: spec.topology.direction,
      jetMode: spec.model.jetMode,
      mountingContext: spec.model.mountingContext,
      velocityMs: spec.model.velocityMs ?? 2.4,
      throw02M: spec.model.throw02M ?? Math.max(1.8, (spec.model.velocityMs ?? 2.4) * 1.15),
      flowId: spec.id,
    };

    const inst: BuiltFlowInstance = {
      spec,
      container,
      curves: [],
      particles: [],
      particlePoints: null,
      lastKey: '',
      state,
      ownedGeos: [],
      ownedMats: [],
    };
    instances.push(inst);
    rebuildInstance(inst);
    inst.lastKey = `${state.visible}|${state.direction}|${state.jetMode}|${state.mountingContext}|${state.velocityMs}`;
  }
  updateParticlePositions(0);

  return {
    group: rootGroup,
    updateFromRuntime: (runtime: BehaviorRuntimeState) => {
      let changed = false;
      for (const inst of instances) {
        const s = inst.spec;
        const dirRaw = s.topology.directionSignal ? runtime.signals[s.topology.directionSignal] : undefined;
        const jetRaw = s.model.jetModeSignal ? runtime.signals[s.model.jetModeSignal] : undefined;
        const mntRaw = s.model.mountingContextSignal ? runtime.signals[s.model.mountingContextSignal] : undefined;
        const playRaw = s.visualization.playSignal ? runtime.signals[s.visualization.playSignal] : undefined;
        const velRaw = s.model.velocitySignal ? runtime.signals[s.model.velocitySignal] : undefined;
        const showRaw = runtime.signals.showFlow;

        const nextDir =
          dirRaw === 'supply' || dirRaw === 'exhaust' || dirRaw === 'bidirectional' || dirRaw === 'internal'
            ? dirRaw
            : s.topology.direction;
        const nextJet =
          jetRaw === 'coanda' || jetRaw === 'angled' || jetRaw === 'vertical' || jetRaw === 'spread'
            ? jetRaw
            : s.model.jetMode;
        const nextMount =
          mntRaw === 'isolated' || mntRaw === 'ceiling' || mntRaw === 'wall'
            ? mntRaw
            : s.model.mountingContext;
        const nextVel = typeof velRaw === 'number' && Number.isFinite(velRaw) ? velRaw : (s.model.velocityMs ?? 2.4);
        const nextVisible = showRaw !== undefined ? Boolean(showRaw) : true;
        const nextPlaying = playRaw !== undefined ? Boolean(playRaw) : true;

        inst.state = {
          flowId: s.id,
          visible: nextVisible,
          playing: nextPlaying,
          direction: nextDir,
          jetMode: nextJet,
          mountingContext: nextMount,
          velocityMs: nextVel,
          throw02M: s.model.throw02M ?? Math.max(1.8, nextVel * 1.15),
        };
        const nextKey = `${nextVisible}|${nextDir}|${nextJet}|${nextMount}|${nextVel}`;
        if (nextKey !== inst.lastKey) {
          inst.lastKey = nextKey;
          rebuildInstance(inst);
          changed = true;
        }
      }
      if (changed) updateParticlePositions(currentElapsedSec);
    },
    setTime: (elapsedSec: number) => {
      currentElapsedSec = elapsedSec;
      updateParticlePositions(currentElapsedSec);
    },
    tick: (deltaSec: number) => {
      if (instances.some((i) => i.state.playing && i.state.visible)) {
        currentElapsedSec += Math.min(0.08, Math.max(0, deltaSec));
        updateParticlePositions(currentElapsedSec);
      }
    },
    getStates: () => instances.map((i) => ({ ...i.state })),
    dispose: () => {
      for (const inst of instances) clearInstance(inst);
      sharedParticleTex?.dispose();
      rootGroup.clear();
      instances.length = 0;
    },
  };
}
