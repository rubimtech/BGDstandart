import type * as THREE_NS from 'three';
import type { DimensionsMm, Geometry3DSpec, Material3DDef } from './library-types';

const DEG_TO_RAD = Math.PI / 180;

function createFaceCanvasTexture(
  THREE: typeof THREE_NS,
  opts: {
    bgColor?: string;
    accentColor?: string;
    title: string;
    subtitle?: string;
    badge?: string;
    footerText?: string;
  },
  aspectRatio: number
): THREE_NS.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = Math.max(128, Math.round(512 / Math.max(0.2, aspectRatio)));
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const w = canvas.width;
    const h = canvas.height;
    const accent = opts.accentColor || '#dc2626';

    ctx.fillStyle = opts.bgColor || '#f8fafc';
    ctx.fillRect(0, 0, w, h);

    // Акцентная верхняя полоса
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, w, Math.round(h * 0.08));

    // Заголовок / бренд
    ctx.fillStyle = accent;
    ctx.font = `900 ${Math.round(Math.min(54, w * 0.11))}px "Segoe UI", Arial, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(opts.title.slice(0, 18), 28, Math.round(h * 0.13));

    if (opts.subtitle) {
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.round(Math.min(36, w * 0.075))}px "Segoe UI", Arial, sans-serif`;
      ctx.fillText(opts.subtitle.slice(0, 24), 28, Math.round(h * 0.28));
    }

    if (opts.badge) {
      const bw = Math.min(w - 56, 220);
      const bh = 46;
      const by = Math.round(h * 0.45);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(28, by, bw, bh);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3;
      ctx.strokeRect(28, by, bw, bh);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 26px "Segoe UI", Arial, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText(opts.badge.slice(0, 14), 42, by + bh / 2 + 1);
    }

    if (opts.footerText) {
      ctx.fillStyle = '#475569';
      ctx.font = '600 22px monospace';
      ctx.textBaseline = 'bottom';
      ctx.fillText(opts.footerText.slice(0, 30), 28, h - 22);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function buildModelFrom3DJson(
  THREE: typeof THREE_NS,
  spec: Geometry3DSpec
): { group: THREE_NS.Group } {
  const group = new THREE.Group();
  group.name = spec.componentCode || 'Model3DJson';

  const materialMap = new Map<string, THREE_NS.MeshStandardMaterial>();
  const getMaterial = (key: string): THREE_NS.MeshStandardMaterial => {
    const existing = materialMap.get(key);
    if (existing) return existing;
    const def: Material3DDef | undefined = spec.materials?.[key];
    const mat = new THREE.MeshStandardMaterial({
      color: def?.color ?? '#f1f5f9',
      roughness: def?.roughness ?? 0.38,
      metalness: def?.metalness ?? 0.05,
      emissive: def?.emissive ? new THREE.Color(def.emissive) : new THREE.Color(0x000000),
      emissiveIntensity: def?.emissiveIntensity ?? 0,
    });
    materialMap.set(key, mat);
    return mat;
  };

  const getPartIndexFromMaterial = (matKey?: string): number | undefined => {
    if (!matKey) return undefined;
    const m = /^part_mat_(\d+)$/.exec(matKey);
    return m ? Number(m[1]) : undefined;
  };

  const nodes = spec.nodes ?? [];
  for (let nodeIndex = 0; nodeIndex < nodes.length; nodeIndex++) {
    const node = nodes[nodeIndex];
    const partIdx = getPartIndexFromMaterial('material' in node ? node.material : undefined);
    const matKey = 'material' in node ? node.material : 'faceLabel';
    const nodeLabel = node.name || `${node.type}_${nodeIndex}`;

    if (node.type === 'extrudeProfile') {
      if (!Array.isArray(node.points) || node.points.length < 3) continue;
      const axis = node.extrudeAxis;
      const toShapeXY = (uMm: number, vMm: number): [number, number] => {
        if (axis === 'x') return [-uMm / 10, vMm / 10];
        if (axis === 'y') return [uMm / 10, -vMm / 10];
        if (axis === 'z') return [uMm / 10, vMm / 10];
        // Обратная совместимость для существующих моделей без extrudeAxis
        return [uMm / 10, vMm / 10];
      };

      const shape = new THREE.Shape();
      node.points.forEach(([uMm, vMm], idx) => {
        const [sx, sy] = toShapeXY(uMm, vMm);
        if (idx === 0) shape.moveTo(sx, sy);
        else shape.lineTo(sx, sy);
      });
      shape.closePath();

      if (Array.isArray(node.holes)) {
        for (const holePts of node.holes) {
          if (!Array.isArray(holePts) || holePts.length < 3) continue;
          const hole = new THREE.Path();
          holePts.forEach(([uMm, vMm], idx) => {
            const [sx, sy] = toShapeXY(uMm, vMm);
            if (idx === 0) hole.moveTo(sx, sy);
            else hole.lineTo(sx, sy);
          });
          hole.closePath();
          shape.holes.push(hole);
        }
      }

      const depthU = Math.max(0.02, node.widthMm / 10);
      const bevelRaw = node.bevelMm ?? (axis ? 0 : 0.25);
      const bevelU = bevelRaw > 0 ? bevelRaw / 10 : 0;
      const geo = new THREE.ExtrudeGeometry(shape, {
        steps: 1,
        depth: depthU,
        bevelEnabled: bevelU > 0,
        bevelThickness: bevelU,
        bevelSize: bevelU,
        bevelSegments: bevelU > 0 ? 2 : 0,
      });

      if (axis === 'y') {
        geo.rotateX(-Math.PI / 2);
        geo.translate(0, -depthU / 2, 0);
      } else if (axis === 'z') {
        geo.translate(0, 0, -depthU / 2);
      } else {
        geo.rotateY(Math.PI / 2);
        geo.translate(-depthU / 2, 0, 0);
      }

      const mesh = new THREE.Mesh(geo, getMaterial(node.material));
      if (node.name) mesh.name = node.name;
      if (partIdx !== undefined) mesh.userData.partIndex = partIdx;
      mesh.userData.nodeIndex = nodeIndex;
      mesh.userData.nodeType = node.type;
      mesh.userData.nodeName = nodeLabel;
      mesh.userData.materialKey = matKey;
      if (node.positionMm) {
        mesh.position.set(
          node.positionMm[0] / 10,
          node.positionMm[1] / 10,
          node.positionMm[2] / 10
        );
      }
      mesh.castShadow = node.castShadow ?? true;
      mesh.receiveShadow = node.receiveShadow ?? true;
      group.add(mesh);
    } else if (node.type === 'box') {
      const [sx, sy, sz] = node.sizeMm;
      const [px, py, pz] = node.positionMm;
      const geo = new THREE.BoxGeometry(sx / 10, sy / 10, sz / 10);
      const mesh = new THREE.Mesh(geo, getMaterial(node.material));
      if (node.name) mesh.name = node.name;
      if (partIdx !== undefined) mesh.userData.partIndex = partIdx;
      mesh.userData.nodeIndex = nodeIndex;
      mesh.userData.nodeType = node.type;
      mesh.userData.nodeName = nodeLabel;
      mesh.userData.materialKey = matKey;
      mesh.position.set(px / 10, py / 10, pz / 10);
      if (node.rotationDeg) {
        mesh.rotation.set(
          node.rotationDeg[0] * DEG_TO_RAD,
          node.rotationDeg[1] * DEG_TO_RAD,
          node.rotationDeg[2] * DEG_TO_RAD
        );
      }
      mesh.castShadow = node.castShadow ?? true;
      mesh.receiveShadow = node.receiveShadow ?? true;
      group.add(mesh);
    } else if (node.type === 'cylinder') {
      const [px, py, pz] = node.positionMm;
      const geo = new THREE.CylinderGeometry(
        node.radiusTopMm / 10,
        node.radiusBottomMm / 10,
        node.heightMm / 10,
        node.radialSegments ?? 20
      );
      const mesh = new THREE.Mesh(geo, getMaterial(node.material));
      if (node.name) mesh.name = node.name;
      if (partIdx !== undefined) mesh.userData.partIndex = partIdx;
      mesh.userData.nodeIndex = nodeIndex;
      mesh.userData.nodeType = node.type;
      mesh.userData.nodeName = nodeLabel;
      mesh.userData.materialKey = matKey;
      mesh.position.set(px / 10, py / 10, pz / 10);
      if (node.rotationDeg) {
        mesh.rotation.set(
          node.rotationDeg[0] * DEG_TO_RAD,
          node.rotationDeg[1] * DEG_TO_RAD,
          node.rotationDeg[2] * DEG_TO_RAD
        );
      }
      mesh.castShadow = node.castShadow ?? true;
      mesh.receiveShadow = node.receiveShadow ?? true;
      group.add(mesh);
    } else if (node.type === 'faceLabel') {
      const [wMm, hMm] = node.sizeMm;
      const [px, py, pz] = node.positionMm;
      const tex = createFaceCanvasTexture(THREE, node, wMm / Math.max(1, hMm));
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.36,
        metalness: 0.02,
      });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(wMm / 10, hMm / 10), mat);
      if (node.name) plane.name = node.name;
      plane.userData.nodeIndex = nodeIndex;
      plane.userData.nodeType = node.type;
      plane.userData.nodeName = nodeLabel;
      plane.userData.materialKey = 'faceLabel';
      plane.rotation.x = -Math.PI / 2;
      plane.position.set(px / 10, py / 10, pz / 10);
      group.add(plane);
    }
  }

  return { group };
}

export function createDefault3DJsonFromDimensions(
  code: string,
  dims: DimensionsMm,
  title?: string,
  manufacturer?: string
): Geometry3DSpec {
  const w = dims.width || 36;
  const h = dims.height || 85;
  const d = dims.depth || 67.5;
  const halfH = h / 2;
  const frontShoulder = Math.min(d - 15, 49.5);
  const faceHalfH = Math.min(halfH * 0.55, 22.5);

  return {
    version: 1,
    units: 'mm',
    coordinateSystem: 'din_center_x_back_y_center_z',
    componentCode: code,
    dimensionsMm: { width: w, height: h, depth: d },
    materials: {
      body: { color: '#f1f5f9', roughness: 0.38, metalness: 0.04 },
      dark: { color: '#1e293b', roughness: 0.48, metalness: 0.05 },
      steel: { color: '#cbd5e1', roughness: 0.25, metalness: 0.88 },
    },
    nodes: [
      {
        type: 'extrudeProfile',
        name: 'din_housing',
        material: 'body',
        widthMm: w,
        bevelMm: 0.25,
        points: [
          [-halfH + 1.4, 2.2],
          [-halfH, 11],
          [-halfH, frontShoulder],
          [-faceHalfH, frontShoulder + 2],
          [-faceHalfH, d],
          [faceHalfH, d],
          [faceHalfH, frontShoulder + 2],
          [halfH, frontShoulder],
          [halfH, 11],
          [halfH - 1.4, 2.2],
          [17.5, 2.2],
          [17.5, 8.5],
          [-17.5, 8.5],
          [-17.5, 2.2],
        ],
      },
      {
        type: 'faceLabel',
        name: 'front_plate',
        sizeMm: [Math.max(8, w - 1), Math.max(12, faceHalfH * 2 - 2)],
        positionMm: [0, d + 0.3, 0],
        bgColor: '#f8fafc',
        accentColor: '#2563eb',
        title: manufacturer || code,
        subtitle: title || code,
      },
    ],
  };
}
