import * as THREE from 'three';
import type { IrDecal, IrFlowSpec, IrKinematicJoint } from '@bgd/core';

export interface ThreeKinematicsController {
  joints: IrKinematicJoint[];
  tick: (elapsedSec: number) => void;
  setJointValue: (jointId: string, value: number) => void;
  dispose: () => void;
}

export interface ThreeFlowsController {
  group: THREE.Group;
  tick: (deltaSec: number) => void;
  dispose: () => void;
}

interface BoundJoint {
  def: IrKinematicJoint;
  pivotGroup: THREE.Group;
  axis: THREE.Vector3;
  basePos: THREE.Vector3;
  overrideValue: number | null;
}

function evalEasing01(tRaw: number, easing: 'sine' | 'linear' | 'pingpong'): number {
  const t = ((tRaw % 1) + 1) % 1;
  if (easing === 'linear') return t;
  if (easing === 'pingpong') return t < 0.5 ? t * 2 : 2 - t * 2;
  return 0.5 - 0.5 * Math.cos(t * Math.PI * 2);
}

/**
 * Wraps meshes matching each kinematic joint's nodeIds in pivot groups inside geometryGroup
 * (canonical right-handed Z-up coordinate system).
 */
export function attachKinematicsController(
  geometryGroup: THREE.Group,
  joints: IrKinematicJoint[]
): ThreeKinematicsController {
  const bound: BoundJoint[] = [];
  const createdGroups: THREE.Group[] = [];

  for (const joint of joints) {
    const targetIds = new Set(joint.nodeIds);
    const meshesToMove: THREE.Object3D[] = [];
    for (const child of geometryGroup.children) {
      const outId = child.userData?.bgdOutputId;
      if (typeof outId === 'string' && targetIds.has(outId)) {
        meshesToMove.push(child);
      }
    }
    if (meshesToMove.length === 0) continue;

    const pivotGroup = new THREE.Group();
    pivotGroup.name = `BGD_Joint_${joint.id}`;
    const pivotVec =
      joint.kind === 'revolute'
        ? new THREE.Vector3(joint.pivot[0], joint.pivot[1], joint.pivot[2])
        : new THREE.Vector3(0, 0, 0);
    pivotGroup.position.copy(pivotVec);
    geometryGroup.add(pivotGroup);
    createdGroups.push(pivotGroup);

    for (const obj of meshesToMove) {
      obj.position.sub(pivotVec);
      pivotGroup.add(obj);
    }

    const axis = new THREE.Vector3(joint.axis[0], joint.axis[1], joint.axis[2]).normalize();
    const bj: BoundJoint = {
      def: joint,
      pivotGroup,
      axis,
      basePos: pivotVec.clone(),
      overrideValue: null,
    };
    applyJointValue(bj, joint.kind === 'revolute' ? joint.valueDeg : joint.valueMm);
    bound.push(bj);
  }

  function applyJointValue(bj: BoundJoint, value: number): void {
    if (bj.def.kind === 'revolute') {
      const clamped = Math.max(bj.def.minDeg, Math.min(bj.def.maxDeg, value));
      bj.pivotGroup.quaternion.setFromAxisAngle(bj.axis, THREE.MathUtils.degToRad(clamped));
    } else {
      const clamped = Math.max(bj.def.minMm, Math.min(bj.def.maxMm, value));
      bj.pivotGroup.position.copy(bj.basePos).addScaledVector(bj.axis, clamped);
    }
  }

  return {
    joints,
    tick: (elapsedSec: number) => {
      for (const bj of bound) {
        if (bj.overrideValue !== null) {
          applyJointValue(bj, bj.overrideValue);
          continue;
        }
        if (!bj.def.autoAnimate) continue;
        const phase = evalEasing01(elapsedSec / Math.max(0.4, bj.def.periodSec), bj.def.easing);
        if (bj.def.kind === 'revolute') {
          const deg = bj.def.minDeg + (bj.def.maxDeg - bj.def.minDeg) * phase;
          applyJointValue(bj, deg);
        } else {
          const mm = bj.def.minMm + (bj.def.maxMm - bj.def.minMm) * phase;
          applyJointValue(bj, mm);
        }
      }
    },
    setJointValue: (jointId: string, value: number) => {
      for (const bj of bound) {
        if (bj.def.id === jointId) {
          bj.overrideValue = value;
          applyJointValue(bj, value);
        }
      }
    },
    dispose: () => {
      createdGroups.length = 0;
      bound.length = 0;
    },
  };
}

function createDecalCanvasTexture(decal: IrDecal): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const aspect = Math.max(0.25, decal.width / Math.max(1, decal.height));
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = Math.max(128, Math.round(512 / aspect));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = decal.bgColor;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = decal.accentColor;
  ctx.fillRect(0, 0, w, Math.max(6, Math.round(h * 0.08)));

  if (decal.title) {
    ctx.fillStyle = decal.accentColor;
    ctx.font = `700 ${Math.round(Math.min(54, w * 0.1))}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(decal.title.slice(0, 24), 24, Math.round(h * 0.14));
  }

  if (decal.subtitle) {
    ctx.fillStyle = decal.textColor;
    ctx.font = `600 ${Math.round(Math.min(34, w * 0.07))}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(decal.subtitle.slice(0, 32), 24, Math.round(h * 0.34));
  }

  if (decal.badge) {
    const bw = Math.min(w - 48, 220);
    const bh = 42;
    const by = Math.round(h * 0.54);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(24, by, bw, bh);
    ctx.strokeStyle = decal.textColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(24, by, bw, bh);
    ctx.fillStyle = decal.textColor;
    ctx.font = '700 22px system-ui, -apple-system, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(decal.badge.slice(0, 18), 36, by + bh / 2);
  }

  if (decal.footerText) {
    ctx.fillStyle = '#475569';
    ctx.font = '600 20px ui-monospace, monospace';
    ctx.textBaseline = 'bottom';
    ctx.fillText(decal.footerText.slice(0, 36), 24, h - 18);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function buildDecalsGroup(decals: IrDecal[]): {
  group: THREE.Group;
  dispose: () => void;
} {
  const group = new THREE.Group();
  group.name = 'BGD_Decals';
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  for (const d of decals) {
    const geo = new THREE.PlaneGeometry(d.width, d.height);
    geos.push(geo);

    const tex = createDecalCanvasTexture(d);
    if (tex) textures.push(tex);
    const mat = new THREE.MeshStandardMaterial({
      color: tex ? 0xffffff : new THREE.Color(d.bgColor),
      ...(tex ? { map: tex } : {}),
      roughness: 0.4,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    mats.push(mat);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `BGD_Decal_${d.id}`;
    mesh.position.set(d.position[0], d.position[1], d.position[2]);

    const normal = new THREE.Vector3(d.normal[0], d.normal[1], d.normal[2]).normalize();
    const rawUp = new THREE.Vector3(d.up[0], d.up[1], d.up[2]).normalize();
    const right = new THREE.Vector3().crossVectors(rawUp, normal);
    if (right.lengthSq() < 1e-6) {
      right.set(1, 0, 0);
    } else {
      right.normalize();
    }
    const up = new THREE.Vector3().crossVectors(normal, right).normalize();
    const basis = new THREE.Matrix4().makeBasis(right, up, normal);
    mesh.quaternion.setFromRotationMatrix(basis);

    group.add(mesh);
  }

  return {
    group,
    dispose: () => {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const t of textures) t.dispose();
      group.clear();
    },
  };
}

interface FlowParticleSystem {
  spec: IrFlowSpec;
  positions: Float32Array;
  ages: Float32Array;
  seeds: Float32Array;
  attr: THREE.BufferAttribute;
  origin: THREE.Vector3;
  dir: THREE.Vector3;
  tangent: THREE.Vector3;
  side: THREE.Vector3;
  count: number;
  rangeMm: number;
  slotLen: number;
  slotW: number;
  speedMmSec: number;
}

export function buildFlowsController(flows: IrFlowSpec[]): ThreeFlowsController {
  const group = new THREE.Group();
  group.name = 'BGD_Flows';
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const systems: FlowParticleSystem[] = [];

  for (const spec of flows) {
    const count = spec.kind === 'pipe_flow' ? 60 : 180;
    const positions = new Float32Array(count * 3);
    const ages = new Float32Array(count);
    const seeds = new Float32Array(count);

    const origin = new THREE.Vector3(spec.origin[0], spec.origin[1], spec.origin[2]);
    const dir = new THREE.Vector3(spec.direction[0], spec.direction[1], spec.direction[2]).normalize();
    const refUp = Math.abs(dir.z) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    const tangent = new THREE.Vector3().crossVectors(refUp, dir).normalize();
    const side = new THREE.Vector3().crossVectors(dir, tangent).normalize();

    const slotLen = Math.max(40, spec.slotLengthMm ?? 600);
    const slotW = Math.max(12, spec.slotWidthMm ?? 40);
    const speedMmSec = Math.max(120, (spec.velocityMs ?? 2.2) * 180);
    const rangeMm = spec.kind === 'pipe_flow' ? 220 : Math.min(1800, Math.max(420, slotLen * 1.15));

    // Deterministic seeded distribution (no Math.random() for deterministic initial frame)
    for (let i = 0; i < count; i += 1) {
      ages[i] = i / count;
      seeds[i] = ((i * 73.137) % 100) / 100 - 0.5;
    }

    const geo = new THREE.BufferGeometry();
    const attr = new THREE.BufferAttribute(positions, 3);
    geo.setAttribute('position', attr);
    geos.push(geo);

    const mat = new THREE.PointsMaterial({
      color: new THREE.Color(spec.color),
      size: spec.kind === 'pipe_flow' ? 10 : 18,
      transparent: true,
      opacity: 0.72,
      sizeAttenuation: true,
      depthWrite: false,
    });
    mats.push(mat);

    const pts = new THREE.Points(geo, mat);
    pts.name = `BGD_Flow_${spec.id}`;
    group.add(pts);

    systems.push({
      spec,
      positions,
      ages,
      seeds,
      attr,
      origin,
      dir,
      tangent,
      side,
      count,
      rangeMm,
      slotLen,
      slotW,
      speedMmSec,
    });
  }

  const updatePositions = (deltaSec: number): void => {
    const dt = Math.min(0.08, Math.max(0, deltaSec));
    const tmp = new THREE.Vector3();

    for (const s of systems) {
      const step = (dt * s.speedMmSec) / s.rangeMm;
      for (let i = 0; i < s.count; i += 1) {
        let u = s.ages[i] + step;
        if (u > 1) u -= Math.floor(u);
        s.ages[i] = u;

        const along = s.spec.kind === 'intake' ? (1 - u) * s.rangeMm : u * s.rangeMm;
        const spread = s.spec.jetMode === 'spread' ? 0.34 : s.spec.jetMode === 'coanda' ? 0.16 : 0.12;
        const latOffset = s.seeds[i] * (s.slotLen * 0.86);
        const sideOffset =
          Math.sin(i * 1.93 + u * 5.0) * (s.slotW * 0.45 + along * spread * 0.45);
        const coandaDrop =
          s.spec.jetMode === 'coanda' && s.spec.kind === 'jet' ? -along * along * 0.00018 : 0;

        tmp
          .copy(s.origin)
          .addScaledVector(s.dir, along)
          .addScaledVector(s.tangent, latOffset)
          .addScaledVector(s.side, sideOffset);
        tmp.z += coandaDrop;

        const idx = i * 3;
        s.positions[idx] = tmp.x;
        s.positions[idx + 1] = tmp.y;
        s.positions[idx + 2] = tmp.z;
      }
      s.attr.needsUpdate = true;
    }
  };

  // Compute initial positions immediately so frame 0 renders valid particles
  updatePositions(0);

  return {
    group,
    tick: updatePositions,
    dispose: () => {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      group.clear();
      systems.length = 0;
    },
  };
}
