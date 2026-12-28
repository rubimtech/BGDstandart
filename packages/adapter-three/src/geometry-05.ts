import * as THREE from 'three';
import type {
  BgdCanonicalIR,
  BgdDiagnostic,
  IrGeometryNode,
  IrProfileLoop,
  Vec2,
  Vec3,
} from '@bgd/core';

/**
 * Resamples a closed 2D polygon contour to `targetCount` vertices
 * parameterized by arc length, preserving consistent CCW winding.
 */
function resampleClosedContour(pts: Vec2[], targetCount: number): Vec2[] {
  const n = pts.length;
  if (n === 0) return [];
  const cumLen: number[] = [0];
  let total = 0;
  for (let i = 0; i < n; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    total += Math.hypot(b[0] - a[0], b[1] - a[1]);
    cumLen.push(total);
  }
  if (total < 1e-9) return pts.slice(0, targetCount);

  const out: Vec2[] = [];
  for (let k = 0; k < targetCount; k += 1) {
    const d = (k / targetCount) * total;
    let seg = 0;
    while (seg < n - 1 && cumLen[seg + 1] < d) seg += 1;
    const segLen = Math.max(1e-9, cumLen[seg + 1] - cumLen[seg]);
    const t = Math.max(0, Math.min(1, (d - cumLen[seg]) / segLen));
    const a = pts[seg];
    const b = pts[(seg + 1) % n];
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}

/**
 * Builds a closed solid mesh for a `revolve` node (full 360° or capped partial angle)
 * around arbitrary axisOrigin / axisDirection.
 * Local profile (x, y) maps to (radius, heightAlongAxis).
 */
export function buildRevolveGeometry(
  node: Extract<IrGeometryNode, { op: 'revolve' }>,
  profile: IrProfileLoop,
  normalizeForCsg: (g: THREE.BufferGeometry) => THREE.BufferGeometry
): THREE.BufferGeometry {
  const angleRad = THREE.MathUtils.degToRad(node.angleDeg);
  const segs = Math.max(8, node.segments);
  const isFull = node.angleDeg >= 359.99;

  // Profile outerPoints form a closed CCW loop in (r, z) plane.
  // Build solid of revolution directly with verified outward normals.
  const loop = profile.outerPoints;
  const m = loop.length;
  const phiSteps = isFull ? segs : segs;
  const positions: number[] = [];

  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): void => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };

  const ringPoint = (ptIdx: number, phiIdx: number): THREE.Vector3 => {
    const [r, z] = loop[ptIdx % m];
    const phi = isFull
      ? ((phiIdx % phiSteps) / phiSteps) * Math.PI * 2
      : (phiIdx / phiSteps) * angleRad;
    return new THREE.Vector3(r * Math.cos(phi), r * Math.sin(phi), z);
  };

  for (let i = 0; i < phiSteps; i += 1) {
    const nextI = isFull ? (i + 1) % phiSteps : i + 1;
    for (let j = 0; j < m; j += 1) {
      const nextJ = (j + 1) % m;
      const p00 = ringPoint(j, i);
      const p10 = ringPoint(j, nextI);
      const p11 = ringPoint(nextJ, nextI);
      const p01 = ringPoint(nextJ, i);
      // With CCW outer loop in (r, z) and increasing phi around +Z:
      // (p10 - p00) x (p01 - p00) points outward.
      pushTri(p00, p10, p11);
      pushTri(p00, p11, p01);
    }
  }

  // Cap open ends for partial revolves (< 360°) using 2D triangulation of the profile
  if (!isFull) {
    const contour2d = loop.map(([x, y]) => new THREE.Vector2(x, y));
    const tris = THREE.ShapeUtils.triangulateShape(contour2d, []);
    // Start cap at phi = 0 (outward normal = -Y)
    for (const [i0, i1, i2] of tris) {
      const a = ringPoint(i0, 0);
      const b = ringPoint(i2, 0);
      const c = ringPoint(i1, 0);
      pushTri(a, b, c);
    }
    // End cap at phi = angleRad (outward normal = +tangent)
    for (const [i0, i1, i2] of tris) {
      const a = ringPoint(i0, phiSteps);
      const b = ringPoint(i1, phiSteps);
      const c = ringPoint(i2, phiSteps);
      pushTri(a, b, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();

  // Transform local +Z revolution axis to node.axisDirection & translate to node.axisOrigin
  const targetAxis = new THREE.Vector3(...node.axisDirection).normalize();
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), targetAxis);
  const mat = new THREE.Matrix4().compose(
    new THREE.Vector3(...node.axisOrigin),
    quat,
    new THREE.Vector3(1, 1, 1)
  );
  geo.applyMatrix4(mat);

  return normalizeForCsg(geo);
}

/**
 * Computes deterministic parallel-transport (rotation-minimizing) frames along a 3D polyline.
 */
function computeParallelTransportFrames(points: Vec3[]): Array<{
  origin: THREE.Vector3;
  tangent: THREE.Vector3;
  normal: THREE.Vector3;
  binormal: THREE.Vector3;
}> {
  const n = points.length;
  const vecs = points.map((p) => new THREE.Vector3(...p));
  const tangents: THREE.Vector3[] = [];
  for (let i = 0; i < n; i += 1) {
    if (i === 0) {
      tangents.push(new THREE.Vector3().subVectors(vecs[1], vecs[0]).normalize());
    } else if (i === n - 1) {
      tangents.push(new THREE.Vector3().subVectors(vecs[n - 1], vecs[n - 2]).normalize());
    } else {
      const t0 = new THREE.Vector3().subVectors(vecs[i], vecs[i - 1]).normalize();
      const t1 = new THREE.Vector3().subVectors(vecs[i + 1], vecs[i]).normalize();
      const avg = t0.add(t1);
      tangents.push(avg.lengthSq() > 1e-10 ? avg.normalize() : t1);
    }
  }

  const ref = Math.abs(tangents[0].z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
  const n0 = new THREE.Vector3().crossVectors(tangents[0], ref).normalize();
  const b0 = new THREE.Vector3().crossVectors(tangents[0], n0).normalize();

  const frames = [{ origin: vecs[0], tangent: tangents[0], normal: n0, binormal: b0 }];
  for (let i = 1; i < n; i += 1) {
    const prev = frames[i - 1];
    const t = tangents[i];
    const q = new THREE.Quaternion().setFromUnitVectors(prev.tangent, t);
    const normal = prev.normal.clone().applyQuaternion(q).normalize();
    const binormal = new THREE.Vector3().crossVectors(t, normal).normalize();
    frames.push({ origin: vecs[i], tangent: t, normal, binormal });
  }
  return frames;
}

/**
 * Builds a closed solid mesh for a `sweep` node with optional holes and deterministic
 * parallel-transport framing + triangulated start/end caps.
 */
export function buildSweepGeometry(
  node: Extract<IrGeometryNode, { op: 'sweep' }>,
  profile: IrProfileLoop,
  normalizeForCsg: (g: THREE.BufferGeometry) => THREE.BufferGeometry
): THREE.BufferGeometry {
  const frames = computeParallelTransportFrames(node.pathPoints);
  const twistTotalRad = THREE.MathUtils.degToRad(node.twistDeg);
  const positions: number[] = [];

  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): void => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };

  const mapPoint = (pt: Vec2, frameIdx: number): THREE.Vector3 => {
    const f = frames[frameIdx];
    const frac = frames.length > 1 ? frameIdx / (frames.length - 1) : 0;
    const twist = twistTotalRad * frac;
    const ct = Math.cos(twist);
    const st = Math.sin(twist);
    const u = pt[0] * ct - pt[1] * st;
    const v = pt[0] * st + pt[1] * ct;
    return f.origin
      .clone()
      .addScaledVector(f.normal, u)
      .addScaledVector(f.binormal, v);
  };

  // Side walls for outer loop (CCW) and inner holes (CW -> inward normals automatically)
  const stitchLoop = (loopPts: Vec2[]): void => {
    const m = loopPts.length;
    for (let i = 0; i < frames.length - 1; i += 1) {
      for (let j = 0; j < m; j += 1) {
        const jNext = (j + 1) % m;
        const p00 = mapPoint(loopPts[j], i);
        const p01 = mapPoint(loopPts[jNext], i);
        const p11 = mapPoint(loopPts[jNext], i + 1);
        const p10 = mapPoint(loopPts[j], i + 1);
        pushTri(p00, p01, p11);
        pushTri(p00, p11, p10);
      }
    }
  };

  stitchLoop(profile.outerPoints);
  for (const hole of profile.holes) {
    stitchLoop(hole.points);
  }

  // Triangulated start & end caps supporting holes!
  const outerVec2 = profile.outerPoints.map(([x, y]) => new THREE.Vector2(x, y));
  const holeVec2s = profile.holes.map((h) => h.points.map(([x, y]) => new THREE.Vector2(x, y)));
  const flatPts: Vec2[] = [
    ...profile.outerPoints,
    ...profile.holes.flatMap((h) => h.points),
  ];
  const capTris = THREE.ShapeUtils.triangulateShape(outerVec2, holeVec2s);

  // Start cap (normal opposes tangent)
  for (const [i0, i1, i2] of capTris) {
    pushTri(mapPoint(flatPts[i0], 0), mapPoint(flatPts[i2], 0), mapPoint(flatPts[i1], 0));
  }
  // End cap (normal aligns with tangent)
  const lastIdx = frames.length - 1;
  for (const [i0, i1, i2] of capTris) {
    pushTri(mapPoint(flatPts[i0], lastIdx), mapPoint(flatPts[i1], lastIdx), mapPoint(flatPts[i2], lastIdx));
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return normalizeForCsg(geo);
}

/**
 * Builds a closed solid mesh for a `loft` node (representative subset: outer contour resampling,
 * optional matching single central hole support via hollow tube walls when both sections share hole count).
 */
export function buildLoftGeometry(
  node: Extract<IrGeometryNode, { op: 'loft' }>,
  ir: BgdCanonicalIR,
  normalizeForCsg: (g: THREE.BufferGeometry) => THREE.BufferGeometry
): THREE.BufferGeometry {
  const sampleCount = 48;
  const sectionRings: THREE.Vector3[][] = [];
  const sectionHoleRings: THREE.Vector3[][] = [];
  const allHaveOneHole = node.sections.every((s) => (ir.profiles[s.profileId]?.holes.length ?? 0) === 1);

  const mapSectionPoints = (
    pts: Vec2[],
    origin: Vec3,
    normal: Vec3,
    rotationDeg: number
  ): THREE.Vector3[] => {
    const nVec = new THREE.Vector3(...normal).normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), nVec);
    const rotZ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), THREE.MathUtils.degToRad(rotationDeg));
    quat.multiply(rotZ);
    const orig = new THREE.Vector3(...origin);
    return pts.map(([x, y]) => new THREE.Vector3(x, y, 0).applyQuaternion(quat).add(orig));
  };

  for (const sec of node.sections) {
    const prof = ir.profiles[sec.profileId];
    if (!prof) continue;
    const resampled = resampleClosedContour(prof.outerPoints, sampleCount);
    sectionRings.push(mapSectionPoints(resampled, sec.origin, sec.normal, sec.rotationDeg));
    if (allHaveOneHole) {
      const hResampled = resampleClosedContour(prof.holes[0].points, sampleCount);
      sectionHoleRings.push(mapSectionPoints(hResampled, sec.origin, sec.normal, sec.rotationDeg));
    }
  }

  const positions: number[] = [];
  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): void => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };

  // Side walls between consecutive sections
  for (let s = 0; s < sectionRings.length - 1; s += 1) {
    const r0 = sectionRings[s];
    const r1 = sectionRings[s + 1];
    for (let j = 0; j < sampleCount; j += 1) {
      const jn = (j + 1) % sampleCount;
      pushTri(r0[j], r0[jn], r1[jn]);
      pushTri(r0[j], r1[jn], r1[j]);
    }
    if (allHaveOneHole) {
      const h0 = sectionHoleRings[s];
      const h1 = sectionHoleRings[s + 1];
      for (let j = 0; j < sampleCount; j += 1) {
        const jn = (j + 1) % sampleCount;
        // CW hole points naturally produce inward-facing normals with same winding
        pushTri(h0[j], h0[jn], h1[jn]);
        pushTri(h0[j], h1[jn], h1[j]);
      }
    }
  }

  if (node.closed && sectionRings.length >= 2) {
    // Cap bottom & top (annulus strip when hollow, fan when solid)
    const capSection = (secIdx: number, flip: boolean): void => {
      const outer = sectionRings[secIdx];
      if (allHaveOneHole) {
        const inner = sectionHoleRings[secIdx];
        for (let j = 0; j < sampleCount; j += 1) {
          const jn = (j + 1) % sampleCount;
          if (flip) {
            pushTri(outer[j], inner[j], inner[jn]);
            pushTri(outer[j], inner[jn], outer[jn]);
          } else {
            pushTri(outer[j], outer[jn], inner[jn]);
            pushTri(outer[j], inner[jn], inner[j]);
          }
        }
      } else {
        const center = new THREE.Vector3();
        for (const p of outer) center.add(p);
        center.multiplyScalar(1 / outer.length);
        for (let j = 0; j < sampleCount; j += 1) {
          const jn = (j + 1) % sampleCount;
          if (flip) pushTri(center, outer[jn], outer[j]);
          else pushTri(center, outer[j], outer[jn]);
        }
      }
    };
    capSection(0, true);
    capSection(sectionRings.length - 1, false);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return normalizeForCsg(geo);
}

/**
 * Builds a beveled/chamfered mesh for supported source primitives (box, cylinder, extrude).
 * For complex boolean sources, returns the unmodified source and emits an explicit warning.
 */
export function buildEdgeFeatureGeometry(
  node: Extract<IrGeometryNode, { op: 'chamfer' | 'fillet' }>,
  ir: BgdCanonicalIR,
  sourceGeos: THREE.BufferGeometry[],
  normalizeForCsg: (g: THREE.BufferGeometry) => THREE.BufferGeometry,
  diagnostics: BgdDiagnostic[]
): THREE.BufferGeometry[] {
  const srcNode = ir.nodeMap[node.source];
  const isFillet = node.op === 'fillet';
  const bevelSegs = isFillet ? Math.max(2, node.segments) : 1;
  const s = node.size;

  if (srcNode?.op === 'cylinder') {
    const r = srcNode.radius;
    const h = srcNode.height;
    const radSegs = srcNode.radialSegments;
    const prof: THREE.Vector2[] = [];
    const doBot = node.edgeSelection === 'bottom' || node.edgeSelection === 'both' || node.edgeSelection === 'all-planar';
    const doTop = node.edgeSelection === 'top' || node.edgeSelection === 'both' || node.edgeSelection === 'all-planar';

    prof.push(new THREE.Vector2(0, 0));
    if (doBot) {
      prof.push(new THREE.Vector2(Math.max(0.05, r - s), 0));
      if (isFillet) {
        for (let k = 1; k < bevelSegs; k += 1) {
          const ang = -Math.PI / 2 + (k / bevelSegs) * (Math.PI / 2);
          prof.push(new THREE.Vector2(r - s + Math.cos(ang) * s, s + Math.sin(ang) * s));
        }
      }
      prof.push(new THREE.Vector2(r, s));
    } else {
      prof.push(new THREE.Vector2(r, 0));
    }

    if (doTop) {
      prof.push(new THREE.Vector2(r, h - s));
      if (isFillet) {
        for (let k = 1; k < bevelSegs; k += 1) {
          const ang = (k / bevelSegs) * (Math.PI / 2);
          prof.push(new THREE.Vector2(r - s + Math.cos(ang) * s, h - s + Math.sin(ang) * s));
        }
      }
      prof.push(new THREE.Vector2(Math.max(0.05, r - s), h));
    } else {
      prof.push(new THREE.Vector2(r, h));
    }
    prof.push(new THREE.Vector2(0, h));

    const lathe = new THREE.LatheGeometry(prof, radSegs);
    lathe.rotateX(Math.PI / 2);
    return [normalizeForCsg(lathe)];
  }

  if (srcNode?.op === 'box') {
    const hw = Math.max(0.1, srcNode.width / 2 - s);
    const hd = Math.max(0.1, srcNode.depth / 2 - s);
    const shape = new THREE.Shape();
    shape.moveTo(-hw, -hd);
    shape.lineTo(hw, -hd);
    shape.lineTo(hw, hd);
    shape.lineTo(-hw, hd);
    shape.closePath();
    const depth = Math.max(0.2, srcNode.height - 2 * s);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: s,
      bevelSize: s,
      bevelSegments: bevelSegs,
      steps: 1,
    });
    geo.translate(0, 0, s);
    return [normalizeForCsg(geo)];
  }

  if (srcNode?.op === 'extrude') {
    const profile = ir.profiles[srcNode.profileId];
    if (profile) {
      const shape = new THREE.Shape();
      const outer = profile.outerPoints;
      shape.moveTo(outer[0][0], outer[0][1]);
      for (let i = 1; i < outer.length; i += 1) shape.lineTo(outer[i][0], outer[i][1]);
      shape.closePath();
      for (const hole of profile.holes) {
        const path = new THREE.Path();
        path.moveTo(hole.points[0][0], hole.points[0][1]);
        for (let i = 1; i < hole.points.length; i += 1) path.lineTo(hole.points[i][0], hole.points[i][1]);
        path.closePath();
        shape.holes.push(path);
      }
      const effDepth = Math.max(0.2, srcNode.height - 2 * s);
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: effDepth,
        bevelEnabled: true,
        bevelThickness: s,
        bevelSize: s,
        bevelSegments: bevelSegs,
        curveSegments: srcNode.curveSegments,
        steps: 1,
      });
      geo.translate(0, 0, s);
      return [normalizeForCsg(geo)];
    }
  }

  // Honest fallback diagnostic for complex boolean mesh results
  diagnostics.push({
    code: 'MESH_FEATURE_FALLBACK',
    severity: 'warning',
    category: 'adapter',
    path: `/geometry/nodes/${node.id}`,
    message: `${node.op} '${node.id}' on complex source '${node.source}' is preserved as analytic intent only in the tessellated mesh adapter (requires BRep kernel in Stage 04).`,
    nodeId: node.id,
  });
  return sourceGeos.map((g) => g.clone());
}

/**
 * Builds a `helix` thread geometry:
 * - In `simplified` mode: clean nominal cylinder (fast web/BIM LOD).
 * - In `detailed` mode: core cylinder + helical swept ridge bounded safely under triangle budget.
 */
export function buildHelixGeometry(
  node: Extract<IrGeometryNode, { op: 'helix' }>,
  normalizeForCsg: (g: THREE.BufferGeometry) => THREE.BufferGeometry
): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const targetAxis = new THREE.Vector3(...node.axisDirection).normalize();
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), targetAxis);
  const mat = new THREE.Matrix4().compose(
    new THREE.Vector3(...node.axisOrigin),
    quat,
    new THREE.Vector3(1, 1, 1)
  );

  const coreR = node.representationMode === 'simplified' ? node.majorRadius : node.minorRadius;
  const core = new THREE.CylinderGeometry(coreR, coreR, node.length, 24, 1, false);
  core.rotateX(Math.PI / 2);
  core.translate(0, 0, node.length / 2);
  core.applyMatrix4(mat);
  out.push(normalizeForCsg(core));

  if (node.representationMode === 'detailed') {
    const dirSign = node.hand === 'left' ? -1 : 1;
    const totalSteps = Math.min(320, Math.max(24, Math.round(node.turns * node.segmentsPerTurn)));
    const curvePts: THREE.Vector3[] = [];
    const ridgeR = (node.majorRadius + node.minorRadius) / 2;
    const ridgeTubeR = Math.max(0.08, (node.majorRadius - node.minorRadius) * 0.55);
    for (let i = 0; i <= totalSteps; i += 1) {
      const t = i / totalSteps;
      const angle = dirSign * t * node.turns * Math.PI * 2;
      const z = t * node.length;
      curvePts.push(new THREE.Vector3(ridgeR * Math.cos(angle), ridgeR * Math.sin(angle), z));
    }
    const curve = new THREE.CatmullRomCurve3(curvePts);
    const tube = new THREE.TubeGeometry(curve, totalSteps, ridgeTubeR, 6, false);
    tube.applyMatrix4(mat);
    out.push(normalizeForCsg(tube));
  }

  return out;
}

/**
 * Clones source geometries in a circular pattern around axisOrigin/axisDirection.
 */
export function cloneCircularPattern(
  geos: THREE.BufferGeometry[],
  node: Extract<IrGeometryNode, { op: 'circularPattern' }>
): THREE.BufferGeometry[] {
  const result: THREE.BufferGeometry[] = [];
  const axis = new THREE.Vector3(...node.axisDirection).normalize();
  const origin = new THREE.Vector3(...node.axisOrigin);
  const toOrigin = new THREE.Matrix4().makeTranslation(-origin.x, -origin.y, -origin.z);
  const fromOrigin = new THREE.Matrix4().makeTranslation(origin.x, origin.y, origin.z);

  const stepDeg =
    node.count <= 1
      ? 0
      : node.includeEnd
        ? node.totalAngleDeg / (node.count - 1)
        : node.totalAngleDeg / node.count;

  for (let i = 0; i < node.count; i += 1) {
    const rad = THREE.MathUtils.degToRad(i * stepDeg);
    const rot = new THREE.Matrix4().makeRotationAxis(axis, rad);
    const m = new THREE.Matrix4().multiplyMatrices(fromOrigin, rot).multiply(toOrigin);
    for (const g of geos) {
      const c = g.clone();
      c.applyMatrix4(m);
      result.push(c);
    }
  }
  return result;
}
