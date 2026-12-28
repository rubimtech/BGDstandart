import * as THREE from 'three';
import { ADDITION, Brush, Evaluator, INTERSECTION, SUBTRACTION } from 'three-bvh-csg';
import {
  BGD_LIMITS,
  compileBgd,
  makeDefinitionKey,
  normalizeNumber,
  type BehaviorRuntimeState,
  type BgdCanonicalIR,
  type BgdDiagnostic,
  type IrGeometryNode,
  type IrMaterial,
  type IrProfileLoop,
  type ResolvedAssemblyEntry,
  type Vec3,
} from '@bgd/core';
import type {
  AdapterBuildReport,
  AdapterOutputMetrics,
  BgdAdapter,
  BoundingBoxMm,
  VolumeEstimate,
} from '@bgd/adapter-sdk';
import { bgdToThreeVec3, THREE_ADAPTER_CAPABILITIES } from './coords';
import {
  attachKinematicsController,
  buildDecalsGroup,
  buildFlowsController,
  type ThreeFlowsController,
  type ThreeKinematicsController,
} from './effects-03';
import {
  buildDisplaysController,
  type DisplayHitResult,
  type ThreeDisplaysController,
} from './display-renderer';
import {
  buildFlowsV04Controller,
  type ThreeFlowsV04Controller,
} from './flow-renderer-04';
import {
  buildEdgeFeatureGeometry,
  buildHelixGeometry,
  buildLoftGeometry,
  buildRevolveGeometry,
  buildSweepGeometry,
  cloneCircularPattern,
} from './geometry-05';

export interface ThreeConnectorTransform {
  id: string;
  label?: string;
  domain: string;
  shape: 'round' | 'rect';
  bgdOrigin: Vec3;
  bgdDirection: Vec3;
  threeOrigin: Vec3;
  threeDirection: Vec3;
  threeUp?: Vec3;
  diameter?: number;
  width?: number;
  height?: number;
  inwardOffsetMm: number;
}

export interface ThreeBuildArtifact {
  /** Root group oriented in Three.js Y-up space via rotation.x = -PI/2 */
  rootGroup: THREE.Group;
  /** Inner canonical BGD Z-up group holding output meshes (useful for Z-up tests & raycasts) */
  geometryGroup: THREE.Group;
  /** Output meshes keyed by output node ID */
  outputMeshes: Map<string, THREE.Mesh[]>;
  /** Transformed connector descriptors in both BGD and Three.js coordinates */
  connectors: ThreeConnectorTransform[];
  /** Declarative decals group (labels/displays on faces) */
  decalsGroup: THREE.Group;
  /** Declarative vector displays controller (BGD 0.4.0) */
  displays: ThreeDisplaysController | null;
  /** Declarative kinematics controller */
  kinematics: ThreeKinematicsController | null;
  /** Declarative flows/CFD particle controller (v0.3 compat) */
  flows: ThreeFlowsController | null;
  /** Declarative 4-layer flows controller (BGD 0.4.0) */
  flowsV04: ThreeFlowsV04Controller | null;
  /** True when the artifact contains auto-animated joints or flow previews */
  hasAnimation: boolean;
  /** Advances kinematic animations and flow particle systems */
  tick(elapsedSec: number, deltaSec: number): void;
  /** Deterministic jump to explicit elapsedSec for comparison snapshots */
  setTime(elapsedSec: number): void;
  /** Applies runtime behavior state (visibility, material overrides, joints, displays, flows) */
  applyBehaviorState(ir: BgdCanonicalIR, runtime: BehaviorRuntimeState): void;
  /** Hit-tests interactive buttons on 3D vector displays */
  hitTestDisplay(mesh: THREE.Object3D, uv: THREE.Vector2): DisplayHitResult | null;
  /** Overrides a specific kinematic joint value (deg for revolute, mm for prismatic) */
  setJointValue(jointId: string, value: number): void;
  /** Releases all geometries and materials owned by this artifact */
  dispose(): void;
}

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function createEmptyBounds(): BoundingBoxMm {
  return { min: [0, 0, 0], max: [0, 0, 0], size: [0, 0, 0] };
}

/**
 * Normalizes a BufferGeometry for reliable three-bvh-csg evaluation:
 * - non-indexed
 * - valid float32 position, normal, uv attributes
 * - removes extraneous attributes that cause attribute-mismatch errors in CSG
 */
function normalizeGeometryForCsg(input: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = input.index ? input.toNonIndexed() : input.clone();
  if (!geo.getAttribute('position')) {
    throw new Error('Geometry missing position attribute');
  }
  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }
  const posCount = geo.getAttribute('position').count;
  if (!geo.getAttribute('uv')) {
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(posCount * 2), 2));
  }
  for (const attrName of Object.keys(geo.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
      geo.deleteAttribute(attrName);
    }
  }
  geo.clearGroups();
  return geo;
}

function computeTriangleCount(geo: THREE.BufferGeometry): number {
  if (geo.index) return Math.floor(geo.index.count / 3);
  const pos = geo.getAttribute('position');
  return pos ? Math.floor(pos.count / 3) : 0;
}

function computeVertexCount(geo: THREE.BufferGeometry): number {
  const pos = geo.getAttribute('position');
  return pos ? pos.count : 0;
}

export function computeBoundsForGeometries(geos: THREE.BufferGeometry[]): BoundingBoxMm {
  if (geos.length === 0) return createEmptyBounds();
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  let hasAny = false;
  for (const geo of geos) {
    geo.computeBoundingBox();
    if (geo.boundingBox && !geo.boundingBox.isEmpty()) {
      tmp.copy(geo.boundingBox);
      if (!hasAny) {
        box.copy(tmp);
        hasAny = true;
      } else {
        box.union(tmp);
      }
    }
  }
  if (!hasAny) return createEmptyBounds();
  const min: Vec3 = [normalizeNumber(box.min.x), normalizeNumber(box.min.y), normalizeNumber(box.min.z)];
  const max: Vec3 = [normalizeNumber(box.max.x), normalizeNumber(box.max.y), normalizeNumber(box.max.z)];
  const size: Vec3 = [
    normalizeNumber(max[0] - min[0]),
    normalizeNumber(max[1] - min[1]),
    normalizeNumber(max[2] - min[2]),
  ];
  return { min, max, size };
}

function quantizeVertexKey(x: number, y: number, z: number): string {
  // 0.005 mm tolerance for pairing CSG split edges during closed-mesh check
  const scale = 200;
  return `${Math.round(x * scale)},${Math.round(y * scale)},${Math.round(z * scale)}`;
}

/**
 * Estimates signed tetrahedron volume for triangle mesh(es) and checks whether
 * boundary half-edges balance out (indicator of a closed oriented manifold mesh).
 */
export function estimateMeshVolumeMm3(geos: THREE.BufferGeometry[]): VolumeEstimate {
  if (geos.length === 0) {
    return {
      volumeMm3: null,
      volumeCm3: null,
      isClosedEstimate: false,
      method: 'signed-tetrahedron-mesh',
      note: 'No geometry triangles available.',
    };
  }

  let totalSignedVol = 0;
  const edgeBalance = new Map<string, number>();
  let totalTriangles = 0;

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const cross = new THREE.Vector3();

  for (const geo of geos) {
    const pos = geo.getAttribute('position');
    if (!pos) continue;
    const index = geo.index;
    const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);
    totalTriangles += triCount;

    for (let t = 0; t < triCount; t += 1) {
      const i0 = index ? index.getX(t * 3) : t * 3;
      const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

      a.fromBufferAttribute(pos, i0);
      b.fromBufferAttribute(pos, i1);
      c.fromBufferAttribute(pos, i2);

      // Ignore degenerate zero-area triangles emitted occasionally at CSG seams
      cross.subVectors(b, a).cross(tmpVec.subVectors(c, a));
      if (cross.lengthSq() < 1e-10) continue;

      cross.crossVectors(b, c);
      totalSignedVol += a.dot(cross) / 6;

      // Track undirected edge balance using lexicographic ordering
      const ka = quantizeVertexKey(a.x, a.y, a.z);
      const kb = quantizeVertexKey(b.x, b.y, b.z);
      const kc = quantizeVertexKey(c.x, c.y, c.z);
      const edges: Array<[string, string]> = [
        [ka, kb],
        [kb, kc],
        [kc, ka],
      ];
      for (const [u, v] of edges) {
        if (u === v) continue;
        const key = u < v ? `${u}|${v}` : `${v}|${u}`;
        const sign = u < v ? 1 : -1;
        edgeBalance.set(key, (edgeBalance.get(key) ?? 0) + sign);
      }
    }
  }

  let openEdges = 0;
  for (const val of edgeBalance.values()) {
    if (val !== 0) openEdges += 1;
  }

  // Note: CSG outputs can produce T-junction vertices that fail strict vertex-key matching
  // while still having an accurate signed volume; we report closed status honestly.
  const isClosed = totalTriangles >= 4 && openEdges === 0;
  const volMm3 = normalizeNumber(Math.abs(totalSignedVol));
  const volCm3 = normalizeNumber(volMm3 / 1000);

  return {
    volumeMm3: volMm3,
    volumeCm3: volCm3,
    isClosedEstimate: isClosed,
    method: 'signed-tetrahedron-mesh',
    note: isClosed
      ? 'Closed oriented triangle mesh approximation (depends on tessellation).'
      : `Approximation only: ${openEdges} unmatched half-edge(s) detected (e.g. CSG T-junctions or open shell).`,
  };
}

const tmpVec = new THREE.Vector3();

function buildProfileShape(profile: IrProfileLoop): THREE.Shape {
  const shape = new THREE.Shape();
  const outer = profile.outerPoints;
  shape.moveTo(outer[0][0], outer[0][1]);
  for (let i = 1; i < outer.length; i += 1) {
    shape.lineTo(outer[i][0], outer[i][1]);
  }
  shape.closePath();

  for (const hole of profile.holes) {
    const path = new THREE.Path();
    path.moveTo(hole.points[0][0], hole.points[0][1]);
    for (let i = 1; i < hole.points.length; i += 1) {
      path.lineTo(hole.points[i][0], hole.points[i][1]);
    }
    path.closePath();
    shape.holes.push(path);
  }
  return shape;
}

function createPrimitiveGeometry(
  node: IrGeometryNode,
  ir: BgdCanonicalIR
): THREE.BufferGeometry[] {
  switch (node.op) {
    case 'box': {
      const geo = new THREE.BoxGeometry(node.width, node.depth, node.height);
      // Canonical BGD: centered in X, Y; bottom at Z = 0
      geo.translate(0, 0, node.height / 2);
      return [normalizeGeometryForCsg(geo)];
    }
    case 'cylinder': {
      const geo = new THREE.CylinderGeometry(
        node.radius,
        node.radius,
        node.height,
        node.radialSegments,
        1,
        false
      );
      // Three.js cylinder axis is +Y; rotate +90° around X -> +Z, then shift bottom to Z = 0
      geo.rotateX(Math.PI / 2);
      geo.translate(0, 0, node.height / 2);
      return [normalizeGeometryForCsg(geo)];
    }
    case 'extrude': {
      const profile = ir.profiles[node.profileId];
      if (!profile) {
        throw new Error(`Missing evaluated profile '${node.profileId}'`);
      }
      const shape = buildProfileShape(profile);
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: node.height,
        bevelEnabled: false,
        curveSegments: node.curveSegments,
        steps: 1,
      });
      return [normalizeGeometryForCsg(geo)];
    }
    default:
      return [];
  }
}

function cloneAndTranslate(geos: THREE.BufferGeometry[], offset: Vec3): THREE.BufferGeometry[] {
  return geos.map((g) => {
    const c = g.clone();
    c.translate(offset[0], offset[1], offset[2]);
    return c;
  });
}

function cloneAndRotate(
  geos: THREE.BufferGeometry[],
  axis: Vec3,
  angleDeg: number,
  pivot: Vec3
): THREE.BufferGeometry[] {
  const axisVec = new THREE.Vector3(axis[0], axis[1], axis[2]).normalize();
  const rad = THREE.MathUtils.degToRad(angleDeg);
  const toOrigin = new THREE.Matrix4().makeTranslation(-pivot[0], -pivot[1], -pivot[2]);
  const rot = new THREE.Matrix4().makeRotationAxis(axisVec, rad);
  const fromOrigin = new THREE.Matrix4().makeTranslation(pivot[0], pivot[1], pivot[2]);
  const matrix = new THREE.Matrix4().multiplyMatrices(fromOrigin, rot).multiply(toOrigin);

  return geos.map((g) => {
    const c = g.clone();
    c.applyMatrix4(matrix);
    c.computeVertexNormals();
    return c;
  });
}

function runCsgBinary(
  evaluator: Evaluator,
  targetGeo: THREE.BufferGeometry,
  toolGeo: THREE.BufferGeometry,
  op: typeof SUBTRACTION | typeof ADDITION | typeof INTERSECTION
): THREE.BufferGeometry {
  const brushA = new Brush(normalizeGeometryForCsg(targetGeo));
  brushA.updateMatrixWorld();
  const brushB = new Brush(normalizeGeometryForCsg(toolGeo));
  brushB.updateMatrixWorld();

  const result = evaluator.evaluate(brushA, brushB, op);
  const outGeo = normalizeGeometryForCsg(result.geometry);
  result.geometry.dispose();
  brushA.geometry.dispose();
  brushB.geometry.dispose();
  return outGeo;
}

function buildDefaultMaterial(materialDef?: IrMaterial): THREE.MeshStandardMaterial {
  if (!materialDef) {
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color('#94a3b8'),
      roughness: 0.48,
      metalness: 0.18,
    });
  }
  const opacity = materialDef.opacity ?? 1;
  const isTransparent = opacity < 0.999;
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(materialDef.baseColor),
    roughness: materialDef.roughness,
    metalness: materialDef.metallic,
    transparent: isTransparent,
    opacity,
    depthWrite: !isTransparent,
  });
}

export function buildThreeArtifactFromIr(ir: BgdCanonicalIR): {
  artifact: ThreeBuildArtifact;
  report: AdapterBuildReport;
} {
  const start = nowMs();
  const diagnostics: BgdDiagnostic[] = [];
  const evaluator = new Evaluator();
  evaluator.useGroups = false;

  // Evaluate only nodes reachable from active outputs
  const needed = new Set<string>();
  const collectNeeded = (id: string): void => {
    if (needed.has(id)) return;
    needed.add(id);
    const n = ir.nodeMap[id];
    if (!n) return;
    for (const dep of n.dependsOn) collectNeeded(dep);
  };
  for (const outId of ir.outputs) collectNeeded(outId);

  const nodeGeos = new Map<string, THREE.BufferGeometry[]>();
  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];

  let estimatedTriSum = 0;

  for (const node of ir.nodes) {
    if (!needed.has(node.id)) continue;

    try {
      let resultGeos: THREE.BufferGeometry[] = [];

      if (node.op === 'box' || node.op === 'cylinder' || node.op === 'extrude') {
        resultGeos = createPrimitiveGeometry(node, ir);
      } else if (node.op === 'revolve') {
        const profile = ir.profiles[node.profileId];
        if (!profile) throw new Error(`Missing evaluated profile '${node.profileId}'`);
        resultGeos = [buildRevolveGeometry(node, profile, normalizeGeometryForCsg)];
      } else if (node.op === 'sweep') {
        const profile = ir.profiles[node.profileId];
        if (!profile) throw new Error(`Missing evaluated profile '${node.profileId}'`);
        resultGeos = [buildSweepGeometry(node, profile, normalizeGeometryForCsg)];
      } else if (node.op === 'loft') {
        resultGeos = [buildLoftGeometry(node, ir, normalizeGeometryForCsg)];
      } else if (node.op === 'helix') {
        resultGeos = buildHelixGeometry(node, normalizeGeometryForCsg);
      } else if (node.op === 'chamfer' || node.op === 'fillet') {
        const src = nodeGeos.get(node.source) ?? [];
        resultGeos = buildEdgeFeatureGeometry(node, ir, src, normalizeGeometryForCsg, diagnostics);
      } else if (node.op === 'circularPattern') {
        const src = nodeGeos.get(node.source) ?? [];
        resultGeos = cloneCircularPattern(src, node);
      } else if (node.op === 'translate') {
        const src = nodeGeos.get(node.source) ?? [];
        resultGeos = cloneAndTranslate(src, node.offset);
      } else if (node.op === 'rotate') {
        const src = nodeGeos.get(node.source) ?? [];
        resultGeos = cloneAndRotate(src, node.axis, node.angleDeg, node.pivot);
      } else if (node.op === 'linearPattern') {
        const src = nodeGeos.get(node.source) ?? [];
        const parts: THREE.BufferGeometry[] = [];
        for (let i = 0; i < node.count; i += 1) {
          const offset: Vec3 = [node.step[0] * i, node.step[1] * i, node.step[2] * i];
          parts.push(...cloneAndTranslate(src, offset));
        }
        resultGeos = parts;
      } else if (node.op === 'subtract') {
        const targets = nodeGeos.get(node.target) ?? [];
        const tools = nodeGeos.get(node.tool) ?? [];
        resultGeos = targets.map((tGeo) => {
          let current = tGeo.clone();
          for (const toolGeo of tools) {
            const next = runCsgBinary(evaluator, current, toolGeo, SUBTRACTION);
            current.dispose();
            current = next;
          }
          return current;
        });
      } else if (node.op === 'union') {
        const targets = nodeGeos.get(node.target) ?? [];
        const tools = nodeGeos.get(node.tool) ?? [];
        if (targets.length === 0) {
          resultGeos = tools.map((g) => g.clone());
        } else {
          // Sequentially union tools into first target while preserving disjoint secondary bodies
          const base = targets[0].clone();
          let current = base;
          for (let i = 1; i < targets.length; i += 1) {
            const next = runCsgBinary(evaluator, current, targets[i], ADDITION);
            current.dispose();
            current = next;
          }
          for (const toolGeo of tools) {
            const next = runCsgBinary(evaluator, current, toolGeo, ADDITION);
            current.dispose();
            current = next;
          }
          resultGeos = [current];
        }
      } else if (node.op === 'intersect') {
        const targets = nodeGeos.get(node.target) ?? [];
        const tools = nodeGeos.get(node.tool) ?? [];
        const intersected: THREE.BufferGeometry[] = [];
        for (const tGeo of targets) {
          for (const toolGeo of tools) {
            const res = runCsgBinary(evaluator, tGeo, toolGeo, INTERSECTION);
            if (computeTriangleCount(res) > 0) {
              intersected.push(res);
            } else {
              res.dispose();
            }
          }
        }
        resultGeos = intersected;
        if (intersected.length === 0) {
          diagnostics.push({
            code: 'EMPTY_INTERSECTION',
            severity: 'warning',
            category: 'adapter',
            path: '/geometry/nodes',
            message: `Intersection '${node.id}' produced empty geometry (operands do not overlap)`,
            nodeId: node.id,
          });
        }
      }

      for (const g of resultGeos) {
        ownedGeos.push(g);
        estimatedTriSum += computeTriangleCount(g);
      }
      if (estimatedTriSum > BGD_LIMITS.maxEstimatedTriangles) {
        diagnostics.push({
          code: 'TRIANGLE_BUDGET_WARNING',
          severity: 'warning',
          category: 'adapter',
          path: '/geometry/nodes',
          message: `Intermediate geometry triangles (${estimatedTriSum}) exceeded soft budget (${BGD_LIMITS.maxEstimatedTriangles})`,
          nodeId: node.id,
        });
      }

      nodeGeos.set(node.id, resultGeos);
    } catch (err) {
      diagnostics.push({
        code: 'CSG_OPERATION_FAILED',
        severity: 'error',
        category: 'adapter',
        path: '/geometry/nodes',
        message: `Failed to evaluate node '${node.id}' (${node.op}): ${err instanceof Error ? err.message : String(err)}`,
        nodeId: node.id,
      });
    }
  }

  // Assemble Three.js output group (kept in canonical Z-up inside geometryGroup; rootGroup rotates to Y-up)
  const rootGroup = new THREE.Group();
  rootGroup.name = `BGD_Root_${ir.object.id}`;
  rootGroup.rotation.x = -Math.PI / 2;

  const geometryGroup = new THREE.Group();
  geometryGroup.name = `BGD_Geometry_${ir.object.id}`;
  rootGroup.add(geometryGroup);

  const outputMeshes = new Map<string, THREE.Mesh[]>();
  const outputReports: AdapterOutputMetrics[] = [];
  const allOutputGeos: THREE.BufferGeometry[] = [];
  let totalTriangles = 0;
  let totalVertices = 0;

  for (const outId of ir.outputs) {
    const geos = nodeGeos.get(outId) ?? [];
    const matId = ir.outputMaterialMap[outId] ?? null;
    const matDef = matId ? ir.materials[matId] : undefined;
    const material = buildDefaultMaterial(matDef);
    ownedMats.push(material);

    const meshes: THREE.Mesh[] = [];
    let outTris = 0;
    let outVerts = 0;

    geos.forEach((geo, idx) => {
      const cloned = geo.clone();
      ownedGeos.push(cloned);
      cloned.computeBoundingBox();
      cloned.computeBoundingSphere();

      const mesh = new THREE.Mesh(cloned, material);
      mesh.name = geos.length > 1 ? `${outId}#${idx}` : outId;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData = {
        bgdOutputId: outId,
        bgdInstanceIndex: idx,
        bgdMaterialId: matId,
      };
      geometryGroup.add(mesh);
      meshes.push(mesh);
      allOutputGeos.push(cloned);

      outTris += computeTriangleCount(cloned);
      outVerts += computeVertexCount(cloned);
    });

    outputMeshes.set(outId, meshes);
    totalTriangles += outTris;
    totalVertices += outVerts;

    outputReports.push({
      outputId: outId,
      materialId: matId,
      triangleCount: outTris,
      vertexCount: outVerts,
      boundsMm: computeBoundsForGeometries(geos),
      volume: estimateMeshVolumeMm3(geos),
    });
  }

  // Transform connectors into both canonical BGD and Three.js Y-up space
  const connectors: ThreeConnectorTransform[] = ir.connectors.map((c) => ({
    id: c.id,
    ...(c.label ? { label: c.label } : {}),
    domain: c.domain,
    shape: c.shape,
    bgdOrigin: c.origin,
    bgdDirection: c.direction,
    threeOrigin: bgdToThreeVec3(c.origin),
    threeDirection: bgdToThreeVec3(c.direction),
    ...(c.shape === 'rect'
      ? { threeUp: bgdToThreeVec3(c.up), width: c.width, height: c.height }
      : { diameter: c.diameter }),
    inwardOffsetMm: c.inwardOffsetMm,
  }));

  const boundsMm = computeBoundsForGeometries(allOutputGeos);
  const volume = estimateMeshVolumeMm3(allOutputGeos);

  // Attach declarative decals, displays (0.4), kinematics, and flows (0.3/0.4) inside canonical Z-up geometryGroup
  const decalsRes = buildDecalsGroup(ir.decals ?? []);
  if ((ir.decals ?? []).length > 0) {
    geometryGroup.add(decalsRes.group);
  }

  const displays =
    (ir.displays ?? []).length > 0 ? buildDisplaysController(ir.displays) : null;
  if (displays) {
    geometryGroup.add(displays.group);
  }

  const kinematics =
    (ir.kinematics ?? []).length > 0
      ? attachKinematicsController(geometryGroup, ir.kinematics)
      : null;

  const useV04Flows = (ir.flowsV04 ?? []).length > 0;
  const flowsV04 = useV04Flows ? buildFlowsV04Controller(ir.flowsV04) : null;
  const flows = !useV04Flows && (ir.flows ?? []).length > 0 ? buildFlowsController(ir.flows) : null;
  if (flowsV04) {
    geometryGroup.add(flowsV04.group);
  } else if (flows) {
    geometryGroup.add(flows.group);
  }

  // Save original material values so runtime behavior overrides are reversible
  const originalMatStates = new Map<
    string,
    { color: number; emissive: number; emissiveIntensity: number; opacity: number; transparent: boolean }
  >();
  for (const [, meshes] of outputMeshes.entries()) {
    for (const mesh of meshes) {
      const matId = mesh.userData?.bgdMaterialId as string | null;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (matId && mat && !originalMatStates.has(matId)) {
        originalMatStates.set(matId, {
          color: mat.color.getHex(),
          emissive: mat.emissive.getHex(),
          emissiveIntensity: mat.emissiveIntensity,
          opacity: mat.opacity,
          transparent: mat.transparent,
        });
      }
    }
  }

  const hasAnimation =
    Boolean(kinematics?.joints.some((j) => j.autoAnimate)) ||
    Boolean(flowsV04) ||
    Boolean(flows) ||
    Boolean(ir.behavior?.telemetryTick);

  const tick = (elapsedSec: number, deltaSec: number): void => {
    kinematics?.tick(elapsedSec);
    flowsV04?.tick(deltaSec);
    flows?.tick(deltaSec);
  };

  const setTime = (elapsedSec: number): void => {
    kinematics?.tick(elapsedSec);
    flowsV04?.setTime(elapsedSec);
  };

  const applyBehaviorState = (activeIr: BgdCanonicalIR, runtime: BehaviorRuntimeState): void => {
    // 1. Node visibility overrides
    for (const [outId, meshes] of outputMeshes.entries()) {
      const vis = runtime.nodeVisibility[outId];
      for (const m of meshes) {
        if (vis !== undefined) m.visible = vis;
      }
    }
    // 2. Material overrides
    for (const [, meshes] of outputMeshes.entries()) {
      for (const m of meshes) {
        const matId = m.userData?.bgdMaterialId as string | null;
        if (!matId) continue;
        const mat = m.material as THREE.MeshStandardMaterial;
        const orig = originalMatStates.get(matId);
        const ov = runtime.materialOverrides[matId];
        if (!orig || !mat) continue;
        if (ov) {
          if (ov.baseColor) mat.color.set(ov.baseColor);
          if (ov.emissive) mat.emissive.set(ov.emissive);
          if (ov.emissiveIntensity !== undefined) mat.emissiveIntensity = ov.emissiveIntensity;
          if (ov.opacity !== undefined) {
            mat.opacity = ov.opacity;
            mat.transparent = ov.opacity < 0.999;
          }
        } else {
          mat.color.setHex(orig.color);
          mat.emissive.setHex(orig.emissive);
          mat.emissiveIntensity = orig.emissiveIntensity;
          mat.opacity = orig.opacity;
          mat.transparent = orig.transparent;
        }
      }
    }
    // 3. Joint targets
    for (const [jId, val] of Object.entries(runtime.jointTargets)) {
      kinematics?.setJointValue(jId, val);
    }
    // 4. Displays & 4-layer flows
    displays?.update(activeIr, runtime, false);
    flowsV04?.updateFromRuntime(runtime);
  };

  const hitTestDisplay = (mesh: THREE.Object3D, uv: THREE.Vector2): DisplayHitResult | null => {
    return displays ? displays.hitTest(mesh, uv) : null;
  };

  const setJointValue = (jointId: string, value: number): void => {
    kinematics?.setJointValue(jointId, value);
  };

  // Release intermediate (non-output) geometries immediately after building meshes
  const dispose = (): void => {
    kinematics?.dispose();
    displays?.dispose();
    flowsV04?.dispose();
    flows?.dispose();
    decalsRes.dispose();
    for (const g of ownedGeos) g.dispose();
    for (const m of ownedMats) m.dispose();
    rootGroup.clear();
    outputMeshes.clear();
  };

  const report: AdapterBuildReport = {
    adapterId: THREE_ADAPTER_CAPABILITIES.id,
    adapterVersion: THREE_ADAPTER_CAPABILITIES.version,
    irHash: ir.hash,
    geometryMode: THREE_ADAPTER_CAPABILITIES.geometryMode,
    buildTimeMs: normalizeNumber(nowMs() - start),
    outputCount: ir.outputs.length,
    totalTriangles,
    totalVertices,
    boundsMm,
    volume,
    outputs: outputReports,
    diagnostics,
  };

  return {
    artifact: {
      rootGroup,
      geometryGroup,
      outputMeshes,
      connectors,
      decalsGroup: decalsRes.group,
      displays,
      kinematics,
      flows,
      flowsV04,
      hasAnimation,
      tick,
      setTime,
      applyBehaviorState,
      hitTestDisplay,
      setJointValue,
      dispose,
    },
    report,
  };
}

/**
 * Builds a referenced BGD 0.4.0 assembly by compiling each unique definition ONCE
 * and instantiating meshes with per-instance transforms and semantic roles.
 * Missing definitions are reported explicitly (never replaced with fake solids).
 */
export function buildThreeAssemblyArtifactFromIr(
  rootIr: BgdCanonicalIR,
  resolvedDefinitions: Record<string, ResolvedAssemblyEntry>,
  depth = 0,
  maxDepth = BGD_LIMITS.maxAssemblyDepth,
  compiledCache = new Map<string, { artifact: ThreeBuildArtifact; ir: BgdCanonicalIR }>(),
  subArtifacts: ThreeBuildArtifact[] = [],
  instancePrefix = ''
): { artifact: ThreeBuildArtifact; report: AdapterBuildReport } {
  const base = buildThreeArtifactFromIr(rootIr);
  const { artifact, report } = base;
  const instances = rootIr.assembly?.instances ?? [];
  if (instances.length === 0) return base;

  let extraTris = 0;
  let extraVerts = 0;

  if (depth >= maxDepth) {
    report.diagnostics.push({
      code: 'DEPTH_LIMIT_EXCEEDED',
      severity: 'error',
      category: 'adapter',
      path: `/assembly`,
      message: `Recursive assembly build reached maxDepth=${maxDepth}.`,
    });
    return base;
  }

  for (const inst of instances) {
    const defKey = makeDefinitionKey(inst.definition.id, inst.definition.revision);
    const entry = resolvedDefinitions[defKey];
    const fullInstId = instancePrefix ? `${instancePrefix}/${inst.id}` : inst.id;
    if (!entry) {
      report.diagnostics.push({
        code: 'MISSING_DEPENDENCY',
        severity: 'error',
        category: 'adapter',
        path: `/assembly/instances/${fullInstId}`,
        message: `Cannot instantiate '${fullInstId}': missing definition '${defKey}'.`,
      });
      continue;
    }

    const sortedOverrides = Object.keys(inst.overrides ?? {})
      .sort()
      .reduce<Record<string, number | boolean | string>>((acc, k) => {
        acc[k] = inst.overrides[k];
        return acc;
      }, {});
    const cacheKey = `${defKey}|${inst.typeId ?? ''}|${JSON.stringify(sortedOverrides)}|${rootIr.activeRepresentation}`;
    let cached = compiledCache.get(cacheKey);
    if (!cached) {
      const compiled = compileBgd(entry.document, {
        typeId: inst.typeId,
        overrides: inst.overrides,
        representation: rootIr.activeRepresentation === 'default' ? undefined : rootIr.activeRepresentation,
      });
      if (!compiled.ok) {
        report.diagnostics.push(...compiled.diagnostics);
        continue;
      }
      const built = compiled.ir.assembly?.instances?.length
        ? buildThreeAssemblyArtifactFromIr(
            compiled.ir,
            resolvedDefinitions,
            depth + 1,
            maxDepth,
            compiledCache,
            subArtifacts,
            fullInstId
          )
        : buildThreeArtifactFromIr(compiled.ir);
      subArtifacts.push(built.artifact);
      cached = { artifact: built.artifact, ir: compiled.ir };
      compiledCache.set(cacheKey, cached);
    }

    const instGroup = new THREE.Group();
    instGroup.name = `BGD_Instance_${fullInstId}`;
    instGroup.userData = {
      bgdOutputId: fullInstId,
      bgdDefinitionId: inst.definition.id,
      bgdRevision: inst.definition.revision,
      bgdRole: inst.role,
    };
    instGroup.position.set(inst.translationMm[0], inst.translationMm[1], inst.translationMm[2]);
    instGroup.rotation.set(
      THREE.MathUtils.degToRad(inst.rotationDeg[0]),
      THREE.MathUtils.degToRad(inst.rotationDeg[1]),
      THREE.MathUtils.degToRad(inst.rotationDeg[2]),
      'XYZ'
    );

    const clonedMeshes: THREE.Mesh[] = [];
    for (const [subKey, meshes] of cached.artifact.outputMeshes.entries()) {
      for (const srcMesh of meshes) {
        const m = new THREE.Mesh(srcMesh.geometry, srcMesh.material);
        m.name = `${fullInstId}:${srcMesh.name || subKey}`;
        m.castShadow = true;
        m.receiveShadow = true;
        // Preserve nested transform relative to sub-assembly geometryGroup
        cached.artifact.geometryGroup.updateWorldMatrix(true, true);
        srcMesh.updateWorldMatrix(true, false);
        const relMat = new THREE.Matrix4();
        const invParent = new THREE.Matrix4().copy(cached.artifact.geometryGroup.matrixWorld).invert();
        relMat.multiplyMatrices(invParent, srcMesh.matrixWorld);
        m.applyMatrix4(relMat);
        m.userData = {
          bgdOutputId: fullInstId,
          bgdInstanceId: fullInstId,
          bgdMaterialId: srcMesh.userData?.bgdMaterialId ?? null,
        };
        instGroup.add(m);
        clonedMeshes.push(m);
        extraTris += computeTriangleCount(srcMesh.geometry);
        extraVerts += computeVertexCount(srcMesh.geometry);
      }
    }
    artifact.outputMeshes.set(inst.id, clonedMeshes);
    artifact.geometryGroup.add(instGroup);
  }

  // Recompute assembly bounds cleanly in canonical Z-up coordinates
  artifact.geometryGroup.updateMatrixWorld(true);
  const asmBox = new THREE.Box3().setFromObject(artifact.geometryGroup);
  if (!asmBox.isEmpty()) {
    report.boundsMm = {
      min: [normalizeNumber(asmBox.min.x), normalizeNumber(asmBox.min.y), normalizeNumber(asmBox.min.z)],
      max: [normalizeNumber(asmBox.max.x), normalizeNumber(asmBox.max.y), normalizeNumber(asmBox.max.z)],
      size: [
        normalizeNumber(asmBox.max.x - asmBox.min.x),
        normalizeNumber(asmBox.max.y - asmBox.min.y),
        normalizeNumber(asmBox.max.z - asmBox.min.z),
      ],
    };
  }
  report.outputCount = artifact.outputMeshes.size;
  report.totalTriangles += extraTris;
  report.totalVertices += extraVerts;

  if (depth === 0) {
    const origDispose = artifact.dispose;
    artifact.dispose = () => {
      for (const sub of subArtifacts) sub.dispose();
      origDispose();
    };
  }

  return { artifact, report };
}

export class ThreeBvhCsgAdapter implements BgdAdapter<ThreeBuildArtifact> {
  readonly capabilities = THREE_ADAPTER_CAPABILITIES;

  compile(ir: BgdCanonicalIR): {
    artifact: ThreeBuildArtifact;
    report: AdapterBuildReport;
  } {
    return buildThreeArtifactFromIr(ir);
  }
}
