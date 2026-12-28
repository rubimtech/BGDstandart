import * as THREE from 'three';
import {
  type SlotDiffuserParametricState,
  getSlotGeometryLayout,
  resolveSlotDiffuserAerodynamics,
} from './parametric-ventilation';

export interface VentCfdController {
  rootGroup: THREE.Group;
  modelTransform: {
    position: THREE.Vector3;
    rotation: THREE.Euler;
  };
  tick: (delta: number) => void;
  dispose: () => void;
}

function velocityToColor(normV: number, isExhaust: boolean): THREE.Color {
  const c = new THREE.Color();
  const t = Math.max(0, Math.min(1, normV));
  if (isExhaust) {
    // Вытяжка: от спокойного синего (0.2 м/с) до насыщенного бирюзово-зелёного на входе
    if (t < 0.5) {
      c.lerpColors(new THREE.Color('#3b82f6'), new THREE.Color('#06b6d4'), t * 2);
    } else {
      c.lerpColors(new THREE.Color('#06b6d4'), new THREE.Color('#10b981'), (t - 0.5) * 2);
    }
    return c;
  }
  // Приток (шкала CFD: красный -> оранжевый -> жёлто-зелёный -> голубой -> синий)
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

function createParticleTexture(): THREE.CanvasTexture {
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
 * Строит 4 панели вокруг прямоугольного выреза (проёма) в плоскости XZ (потолок) или XY (стена).
 */
function buildPlaneWithCutoutXZ(
  totalW: number,
  totalD: number,
  holeMinX: number,
  holeMaxX: number,
  holeMinZ: number,
  holeMaxZ: number,
  yPos: number,
  thickness: number,
  mat: THREE.Material,
  edgeMat: THREE.LineBasicMaterial
): THREE.Group {
  const group = new THREE.Group();
  const minX = -totalW / 2;
  const maxX = totalW / 2;
  const minZ = -totalD / 2;
  const maxZ = totalD / 2;

  const rects: Array<[number, number, number, number]> = [
    [minX, maxX, minZ, holeMinZ], // Задняя полоса
    [minX, maxX, holeMaxZ, maxZ], // Передняя полоса
    [minX, holeMinX, holeMinZ, holeMaxZ], // Левая перемычка
    [holeMaxX, maxX, holeMinZ, holeMaxZ], // Правая перемычка
  ];

  for (const [x0, x1, z0, z1] of rects) {
    const w = x1 - x0;
    const d = z1 - z0;
    if (w <= 0.02 || d <= 0.02) continue;
    const geo = new THREE.BoxGeometry(w, thickness, d);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set((x0 + x1) / 2, yPos + thickness / 2, (z0 + z1) / 2);
    mesh.receiveShadow = true;
    group.add(mesh);

    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat);
    edges.position.copy(mesh.position);
    group.add(edges);
  }

  // Чёткая рамка самого выреза в потолке
  const holeW = holeMaxX - holeMinX;
  const holeD = holeMaxZ - holeMinZ;
  const framePts = [
    new THREE.Vector3(holeMinX, yPos, holeMinZ),
    new THREE.Vector3(holeMaxX, yPos, holeMinZ),
    new THREE.Vector3(holeMaxX, yPos, holeMaxZ),
    new THREE.Vector3(holeMinX, yPos, holeMaxZ),
    new THREE.Vector3(holeMinX, yPos, holeMinZ),
  ];
  group.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(framePts),
      new THREE.LineBasicMaterial({ color: 0x0284c7 })
    )
  );
  void holeW;
  void holeD;
  return group;
}

function buildPlaneWithCutoutXY(
  totalW: number,
  totalH: number,
  holeMinX: number,
  holeMaxX: number,
  holeMinY: number,
  holeMaxY: number,
  zPos: number,
  thickness: number,
  mat: THREE.Material,
  edgeMat: THREE.LineBasicMaterial
): THREE.Group {
  const group = new THREE.Group();
  const minX = -totalW / 2;
  const maxX = totalW / 2;
  const minY = 0;
  const maxY = totalH;

  const rects: Array<[number, number, number, number]> = [
    [minX, maxX, holeMaxY, maxY], // Верхняя перемычка до потолка
    [minX, maxX, minY, holeMinY], // Нижняя часть стены
    [minX, holeMinX, holeMinY, holeMaxY], // Левая часть
    [holeMaxX, maxX, holeMinY, holeMaxY], // Правая часть
  ];

  for (const [x0, x1, y0, y1] of rects) {
    const w = x1 - x0;
    const h = y1 - y0;
    if (w <= 0.02 || h <= 0.02) continue;
    const geo = new THREE.BoxGeometry(w, h, thickness);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, zPos - thickness / 2);
    mesh.receiveShadow = true;
    group.add(mesh);

    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat);
    edges.position.copy(mesh.position);
    group.add(edges);
  }

  const framePts = [
    new THREE.Vector3(holeMinX, holeMinY, zPos + 0.02),
    new THREE.Vector3(holeMaxX, holeMinY, zPos + 0.02),
    new THREE.Vector3(holeMaxX, holeMaxY, zPos + 0.02),
    new THREE.Vector3(holeMinX, holeMaxY, zPos + 0.02),
    new THREE.Vector3(holeMinX, holeMinY, zPos + 0.02),
  ];
  group.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(framePts),
      new THREE.LineBasicMaterial({ color: 0x0284c7 })
    )
  );
  return group;
}

interface StreamParticle {
  curveIdx: number;
  t: number;
  speed: number;
  lateralOffset: number;
}

export function buildVentilationCfdEnvironment(
  state: SlotDiffuserParametricState
): VentCfdController {
  const layout = getSlotGeometryLayout(state);
  const aero = resolveSlotDiffuserAerodynamics(state);
  const rootGroup = new THREE.Group();
  rootGroup.name = '__ventilation_cfd_environment__';

  const lenU = layout.lengthMm / 10;
  const grilleW_U = layout.grilleBodyWidthZ / 10;
  const depthU = layout.totalDepthY / 10;
  const plenumCenterZ_U = layout.plenumCenterZ / 10;
  const plenumCenterX_U = layout.plenumCenterX / 10;
  const isExhaust = state.airflowMode === 'exhaust';
  const viewMode = state.viewPlacement3d;

  // Масштабированная длина струи в единицах 3D-сцены (согласовано с 1–2 м решёткой)
  const throwScaleU = Math.min(26, Math.max(9.5, aero.throwDistance02M * 4.4));

  const modelPosition = new THREE.Vector3(0, 0, 0);
  const modelRotation = new THREE.Euler(0, 0, 0);

  const ceilingY = 16;
  const wallMountY = 13.4;

  const gklMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.78,
    metalness: 0.02,
    transparent: true,
    opacity: 0.56,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const gklEdgeMat = new THREE.LineBasicMaterial({
    color: 0x94a3b8,
    transparent: true,
    opacity: 0.7,
  });

  // 1. Архитектурное окружение: В потолке / В стене
  if (viewMode === 'ceiling') {
    modelRotation.set(Math.PI, 0, 0);
    modelPosition.set(-plenumCenterX_U, ceilingY + depthU, 0);

    // После поворота around X на PI: local (x, y, z) -> world (x + pos.x, ceilingY + depthU - y, -z)
    const worldGrilleCenterZ = -plenumCenterZ_U;
    const roomW = Math.max(lenU + 16, 28);
    const roomD = Math.max(throwScaleU * 1.45, 28);

    const ceilingSlab = buildPlaneWithCutoutXZ(
      roomW,
      roomD,
      -lenU / 2,
      lenU / 2,
      worldGrilleCenterZ - grilleW_U / 2,
      worldGrilleCenterZ + grilleW_U / 2,
      ceilingY,
      0.26,
      gklMat,
      gklEdgeMat
    );
    rootGroup.add(ceilingSlab);

    // Опорные угловые стойки помещения (визуальная привязка высоты от пола Y=0 до потолка Y=ceilingY)
    const postMat = new THREE.LineBasicMaterial({
      color: 0xcbd5e1,
      transparent: true,
      opacity: 0.6,
    });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const pts = [
          new THREE.Vector3((sx * roomW) / 2, 0, (sz * roomD) / 2),
          new THREE.Vector3((sx * roomW) / 2, ceilingY, (sz * roomD) / 2),
        ];
        rootGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), postMat));
      }
    }

    // Контур пола обслуживаемой зоны
    const floorPts = [
      new THREE.Vector3(-roomW / 2, 0.02, -roomD / 2),
      new THREE.Vector3(roomW / 2, 0.02, -roomD / 2),
      new THREE.Vector3(roomW / 2, 0.02, roomD / 2),
      new THREE.Vector3(-roomW / 2, 0.02, roomD / 2),
      new THREE.Vector3(-roomW / 2, 0.02, -roomD / 2),
    ];
    rootGroup.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(floorPts),
        new THREE.LineBasicMaterial({ color: 0x94a3b8 })
      )
    );
  } else if (viewMode === 'wall') {
    modelRotation.set(Math.PI / 2, 0, 0);
    modelPosition.set(-plenumCenterX_U, wallMountY, -depthU);

    // После поворота around X на +PI/2: local (x, y, z) -> world (x + pos.x, wallMountY - z, y - depthU)
    const worldGrilleCenterY = wallMountY - plenumCenterZ_U;
    const roomW = Math.max(lenU + 16, 28);
    const roomD = Math.max(throwScaleU * 1.25, 24);

    // Фрагмент стены с вырезом под решётку на Z = 0
    const wallSlab = buildPlaneWithCutoutXY(
      roomW,
      ceilingY,
      -lenU / 2,
      lenU / 2,
      worldGrilleCenterY - grilleW_U / 2,
      worldGrilleCenterY + grilleW_U / 2,
      0,
      0.3,
      gklMat,
      gklEdgeMat
    );
    rootGroup.add(wallSlab);

    // Примыкающая плита потолка на Y = ceilingY (Z = 0 .. roomD) для наглядности эффекта Коанда
    const ceilGeo = new THREE.BoxGeometry(roomW, 0.25, roomD);
    const ceilMesh = new THREE.Mesh(ceilGeo, gklMat);
    ceilMesh.position.set(0, ceilingY + 0.125, roomD / 2);
    rootGroup.add(ceilMesh);
    const ceilEdges = new THREE.LineSegments(new THREE.EdgesGeometry(ceilGeo), gklEdgeMat);
    ceilEdges.position.copy(ceilMesh.position);
    rootGroup.add(ceilEdges);

    // Контур пола помещения (Z = 0 .. roomD)
    const floorPts = [
      new THREE.Vector3(-roomW / 2, 0.02, 0),
      new THREE.Vector3(roomW / 2, 0.02, 0),
      new THREE.Vector3(roomW / 2, 0.02, roomD),
      new THREE.Vector3(-roomW / 2, 0.02, roomD),
      new THREE.Vector3(-roomW / 2, 0.02, 0),
    ];
    rootGroup.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(floorPts),
        new THREE.LineBasicMaterial({ color: 0x94a3b8 })
      )
    );
  }

  // 2. CFD Визуализация настила струи / потока воздуха
  const curves: THREE.CatmullRomCurve3[] = [];
  const particles: StreamParticle[] = [];
  let particlePoints: THREE.Points | null = null;
  let particleTexture: THREE.CanvasTexture | null = null;

  if (state.showCfdJet) {
    const xSlices = lenU >= 14 ? [-0.38, -0.13, 0.13, 0.38] : [-0.32, 0, 0.32];
    const xOffsets = xSlices.map((f) => f * (lenU - 1.2));

    if (viewMode === 'ceiling') {
      const worldGrilleCenterZ = -plenumCenterZ_U;
      if (isExhaust) {
        // Вытяжка: плавный сбор воздуха из помещения вверх в щели
        const dirBranches = [-1, 0, 1];
        for (const bx of xOffsets) {
          for (const dSign of dirBranches) {
            const zStart = worldGrilleCenterZ + dSign * (throwScaleU * 0.45);
            const curve = new THREE.CatmullRomCurve3([
              new THREE.Vector3(bx, ceilingY - 6.8, zStart),
              new THREE.Vector3(bx, ceilingY - 3.6, worldGrilleCenterZ + dSign * 2.2),
              new THREE.Vector3(bx, ceilingY - 1.3, worldGrilleCenterZ + dSign * 0.55),
              new THREE.Vector3(bx, ceilingY - 0.1, worldGrilleCenterZ),
            ]);
            curves.push(curve);
          }
        }
      } else if (state.jetMode === 'vertical') {
        // Вертикальная струя вниз
        const slotOffsetsZ = layout.slotsCount > 1 ? [-0.22, 0.22] : [0];
        for (const bx of xOffsets) {
          for (const sz of slotOffsetsZ) {
            const z0 = worldGrilleCenterZ + sz * grilleW_U;
            const curve = new THREE.CatmullRomCurve3([
              new THREE.Vector3(bx, ceilingY - 0.1, z0),
              new THREE.Vector3(bx, ceilingY - 3.8, z0 + sz * 1.4),
              new THREE.Vector3(bx, ceilingY - 8.2, z0 + sz * 2.8),
              new THREE.Vector3(bx, Math.max(1.8, ceilingY - throwScaleU * 0.85), z0 + sz * 4.2),
            ]);
            curves.push(curve);
          }
        }
      } else if (state.jetMode === 'angled') {
        // Веерная подача под углом ~35°
        const dirs = layout.isShadow ? [1] : [-1, 1];
        for (const bx of xOffsets) {
          for (const dSign of dirs) {
            const curve = new THREE.CatmullRomCurve3([
              new THREE.Vector3(bx, ceilingY - 0.1, worldGrilleCenterZ),
              new THREE.Vector3(bx, ceilingY - 2.3, worldGrilleCenterZ + dSign * 2.4),
              new THREE.Vector3(bx, ceilingY - 5.4, worldGrilleCenterZ + dSign * (throwScaleU * 0.48)),
              new THREE.Vector3(bx, ceilingY - 9.0, worldGrilleCenterZ + dSign * (throwScaleU * 0.78)),
            ]);
            curves.push(curve);
          }
        }
      } else {
        // Настил струи по потолку (эффект Коанда)
        const dirs = layout.isShadow ? [1] : [-1, 1];
        for (const bx of xOffsets) {
          for (const dSign of dirs) {
            const curve = new THREE.CatmullRomCurve3([
              new THREE.Vector3(bx, ceilingY - 0.08, worldGrilleCenterZ),
              new THREE.Vector3(bx, ceilingY - 0.36, worldGrilleCenterZ + dSign * 1.8),
              new THREE.Vector3(bx, ceilingY - 0.55, worldGrilleCenterZ + dSign * (throwScaleU * 0.42)),
              new THREE.Vector3(bx, ceilingY - 1.15, worldGrilleCenterZ + dSign * (throwScaleU * 0.74)),
              new THREE.Vector3(bx, ceilingY - 3.6, worldGrilleCenterZ + dSign * throwScaleU),
            ]);
            curves.push(curve);
          }
        }
      }
    } else if (viewMode === 'wall') {
      const worldGrilleCenterY = wallMountY - plenumCenterZ_U;
      if (isExhaust) {
        // Вытяжка из верхней зоны в настенную решётку
        for (const bx of xOffsets) {
          for (const dy of [-1.2, 0.6]) {
            const curve = new THREE.CatmullRomCurve3([
              new THREE.Vector3(bx, Math.min(ceilingY - 0.8, worldGrilleCenterY + dy * 1.8), throwScaleU * 0.48),
              new THREE.Vector3(bx, worldGrilleCenterY + dy * 0.7, throwScaleU * 0.24),
              new THREE.Vector3(bx, worldGrilleCenterY, 1.4),
              new THREE.Vector3(bx, worldGrilleCenterY, 0.1),
            ]);
            curves.push(curve);
          }
        }
      } else if (state.jetMode === 'vertical') {
        // Свободная струя из стены под углом вниз
        for (const bx of xOffsets) {
          const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(bx, worldGrilleCenterY, 0.1),
            new THREE.Vector3(bx, worldGrilleCenterY - 0.8, 2.8),
            new THREE.Vector3(bx, worldGrilleCenterY - 3.2, throwScaleU * 0.46),
            new THREE.Vector3(bx, Math.max(2.0, worldGrilleCenterY - 6.8), throwScaleU * 0.85),
          ]);
          curves.push(curve);
        }
      } else {
        // Настенный приток с настилом струи вдоль потолка (Коанда!)
        for (const bx of xOffsets) {
          const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(bx, worldGrilleCenterY, 0.1),
            new THREE.Vector3(bx, Math.min(ceilingY - 0.55, worldGrilleCenterY + 1.4), 2.3),
            new THREE.Vector3(bx, ceilingY - 0.48, throwScaleU * 0.38),
            new THREE.Vector3(bx, ceilingY - 0.9, throwScaleU * 0.72),
            new THREE.Vector3(bx, ceilingY - 3.3, throwScaleU),
          ]);
          curves.push(curve);
        }
      }
    } else {
      // Отдельный вид прибора: наглядная CFD-струя прямо от лицевой поверхности решётки (+Y)
      const faceY = depthU;
      const dirs = layout.isShadow ? [1] : [-1, 1];
      for (const bx of xOffsets) {
        if (isExhaust) {
          const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(bx, faceY + 5.8, plenumCenterZ_U),
            new THREE.Vector3(bx, faceY + 2.8, plenumCenterZ_U),
            new THREE.Vector3(bx, faceY + 0.1, plenumCenterZ_U),
          ]);
          curves.push(curve);
        } else if (state.jetMode === 'vertical') {
          const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(bx, faceY + 0.1, plenumCenterZ_U),
            new THREE.Vector3(bx, faceY + 3.5, plenumCenterZ_U),
            new THREE.Vector3(bx, faceY + 7.5, plenumCenterZ_U),
          ]);
          curves.push(curve);
        } else {
          for (const dSign of dirs) {
            const curve = new THREE.CatmullRomCurve3([
              new THREE.Vector3(bx, faceY + 0.08, plenumCenterZ_U),
              new THREE.Vector3(bx, faceY + 0.55, plenumCenterZ_U + dSign * 1.8),
              new THREE.Vector3(bx, faceY + 1.1, plenumCenterZ_U + dSign * (throwScaleU * 0.45)),
              new THREE.Vector3(bx, faceY + 2.5, plenumCenterZ_U + dSign * (throwScaleU * 0.78)),
            ]);
            curves.push(curve);
          }
        }
      }
    }

    // Отрисовка полупрозрачных цветных CFD-оболочек (шлейфа скорости) и линий тока
    const segs = 28;
    for (const curve of curves) {
      const pts = curve.getPoints(segs);
      const colors: number[] = [];
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const velNorm = isExhaust ? 0.12 + 0.88 * Math.pow(t, 1.5) : Math.pow(1 - t, 1.15);
        const col = velocityToColor(velNorm, isExhaust);
        colors.push(col.r, col.g, col.b);
      }

      // Линия тока
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      lineGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      const lineMat = new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.85,
      });
      rootGroup.add(new THREE.Line(lineGeo, lineMat));

      // Полупрозрачная объёмная лента/шлейф скорости вдоль траектории
      const plumePos: number[] = [];
      const plumeCol: number[] = [];
      const plumeIdx: number[] = [];
      const halfSpanX = Math.max(0.9, (lenU - 0.8) / (xOffsets.length * 2.1));

      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const p = pts[i];
        const spreadFactor = isExhaust ? 1.5 - t * 0.7 : 0.72 + t * 0.75;
        const hw = halfSpanX * spreadFactor;
        const velNorm = isExhaust ? 0.12 + 0.88 * Math.pow(t, 1.5) : Math.pow(1 - t, 1.15);
        const col = velocityToColor(velNorm, isExhaust);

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
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const plumeMesh = new THREE.Mesh(plumeGeo, plumeMat);
      plumeMesh.renderOrder = 3;
      rootGroup.add(plumeMesh);
    }

    // Анимированные CFD-частицы потока воздуха
    const particlesPerCurve = 16;
    const totalParticles = curves.length * particlesPerCurve;
    const posArr = new Float32Array(totalParticles * 3);
    const colArr = new Float32Array(totalParticles * 3);

    for (let cIdx = 0; cIdx < curves.length; cIdx++) {
      for (let p = 0; p < particlesPerCurve; p++) {
        const t = (p / particlesPerCurve + (cIdx * 0.17) % 1) % 1;
        particles.push({
          curveIdx: cIdx,
          t,
          speed: (0.28 + 0.08 * (p % 3)) * Math.max(0.65, Math.min(1.75, aero.slotVelocityMs / 2.8)),
          lateralOffset: ((p % 5) - 2) * 0.24,
        });
      }
    }

    const updateParticlesBuffers = () => {
      const tmpPt = new THREE.Vector3();
      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        curves[pt.curveIdx].getPointAt(pt.t, tmpPt);
        posArr[i * 3] = tmpPt.x + pt.lateralOffset;
        posArr[i * 3 + 1] = tmpPt.y;
        posArr[i * 3 + 2] = tmpPt.z;

        const velNorm = isExhaust
          ? 0.12 + 0.88 * Math.pow(pt.t, 1.5)
          : Math.pow(1 - pt.t, 1.15);
        const col = velocityToColor(velNorm, isExhaust);
        colArr[i * 3] = col.r;
        colArr[i * 3 + 1] = col.g;
        colArr[i * 3 + 2] = col.b;
      }
    };
    updateParticlesBuffers();

    const ptsGeo = new THREE.BufferGeometry();
    ptsGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    ptsGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
    particleTexture = createParticleTexture();
    const ptsMat = new THREE.PointsMaterial({
      size: 0.42,
      map: particleTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    particlePoints = new THREE.Points(ptsGeo, ptsMat);
    particlePoints.renderOrder = 6;
    rootGroup.add(particlePoints);
  }

  const tick = (delta: number) => {
    if (!particlePoints || particles.length === 0) return;
    const posAttr = particlePoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const colAttr = particlePoints.geometry.getAttribute('color') as THREE.BufferAttribute;
    const tmpPt = new THREE.Vector3();

    for (let i = 0; i < particles.length; i++) {
      const pt = particles[i];
      // Локальная скорость частиц затухает по длине приточной струи и ускоряется к вытяжной решётке
      const localRate = isExhaust ? 0.45 + 1.15 * pt.t : 1.35 * (1 - 0.65 * pt.t);
      pt.t = (pt.t + delta * pt.speed * localRate) % 1;

      curves[pt.curveIdx].getPointAt(pt.t, tmpPt);
      posAttr.setXYZ(i, tmpPt.x + pt.lateralOffset, tmpPt.y, tmpPt.z);

      const velNorm = isExhaust
        ? 0.12 + 0.88 * Math.pow(pt.t, 1.5)
        : Math.pow(1 - pt.t, 1.15);
      const col = velocityToColor(velNorm, isExhaust);
      colAttr.setXYZ(i, col.r, col.g, col.b);
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  };

  const dispose = () => {
    particleTexture?.dispose();
    rootGroup.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = mesh.material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    });
  };

  return {
    rootGroup,
    modelTransform: {
      position: modelPosition,
      rotation: modelRotation,
    },
    tick,
    dispose,
  };
}
