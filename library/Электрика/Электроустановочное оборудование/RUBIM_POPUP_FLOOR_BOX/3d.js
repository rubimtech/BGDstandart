/**
 * Параметрическая 3D-модель выдвижного напольного блока под розетки Keystone и 2P+PE (4M / 8M / 12M).
 * Масштаб: 1 ед. = 10 мм.
 * Система координат RuBIM:
 * - X: ширина (-W/2 .. +W/2)
 * - Y: глубина от дна напольного короба вверх к уровню пола (0 .. 5.6 = короб, 5.6..6.0 = рамка, вверх > 6.0 = выдвинутая крышка)
 * - Z: от задней кромки (-H/2) к передней кромке с кнопками-защёлками (+H/2)
 */

const FINISH_PALETTES = {
  brushed_alu: {
    frame: 0xd4d8df,
    lid: 0xe2e8f0,
    cheek: 0xcbd5e1,
    bevel: 0x94a3b8,
    insert: 0xf8fafc,
    well: 0x1e293b,
    metalness: 0.72,
    roughness: 0.28,
  },
  graphite: {
    frame: 0x475569,
    lid: 0x526072,
    cheek: 0x334155,
    bevel: 0x1e293b,
    insert: 0x1e293b,
    well: 0x0f172a,
    metalness: 0.65,
    roughness: 0.34,
  },
  champagne: {
    frame: 0xddd6c7,
    lid: 0xe7e1d4,
    cheek: 0xc9bfa8,
    bevel: 0xa89f8d,
    insert: 0xfffdf8,
    well: 0x1e293b,
    metalness: 0.68,
    roughness: 0.3,
  },
  matte_black: {
    frame: 0x1e293b,
    lid: 0x273244,
    cheek: 0x172030,
    bevel: 0x0f172a,
    insert: 0x334155,
    well: 0x090d16,
    metalness: 0.45,
    roughness: 0.48,
  },
};

function createRoundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

function createWindowHole(cx, cy, w, h, r) {
  const p = new THREE.Path();
  const hw = w / 2;
  const hh = h / 2;
  p.moveTo(cx - hw + r, cy - hh);
  p.lineTo(cx + hw - r, cy - hh);
  p.quadraticCurveTo(cx + hw, cy - hh, cx + hw, cy - hh + r);
  p.lineTo(cx + hw, cy + hh - r);
  p.quadraticCurveTo(cx + hw, cy + hh, cx + hw - r, cy + hh);
  p.lineTo(cx - hw + r, cy + hh);
  p.quadraticCurveTo(cx - hw, cy + hh, cx - hw, cy + hh - r);
  p.lineTo(cx - hw, cy - hh + r);
  p.quadraticCurveTo(cx - hw, cy - hh, cx - hw + r, cy - hh);
  return p;
}

function createBadgeSprite(THREE, text, bgColor, borderColor, textColor) {
  const c = document.createElement('canvas');
  c.width = 280;
  c.height = 64;
  const cx = c.getContext('2d');
  if (cx) {
    cx.fillStyle = bgColor;
    cx.beginPath();
    cx.roundRect(6, 8, 268, 48, 12);
    cx.fill();
    cx.strokeStyle = borderColor;
    cx.lineWidth = 4;
    cx.stroke();
    cx.fillStyle = textColor;
    cx.font = 'bold 23px monospace';
    cx.textAlign = 'center';
    cx.textBaseline = 'middle';
    cx.fillText(text, 140, 33);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true })
  );
  sprite.scale.set(2.8, 0.62, 1);
  return sprite;
}

function disposeChildren(group) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    child.traverse((obj) => {
      if (obj.geometry && typeof obj.geometry.dispose === 'function') {
        obj.geometry.dispose();
      }
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if (m.map && typeof m.map.dispose === 'function') m.map.dispose();
          if (typeof m.dispose === 'function') m.dispose();
        });
      }
    });
  }
}

export default function createModel(THREE) {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'RUBIM_POPUP_FLOOR_BOX';
  const dimensionsGroup = new THREE.Group();
  dimensionsGroup.name = 'RUBIM_POPUP_FLOOR_BOX_DIMS';

  let currentConfig = {
    baysCount: 2,
    lidOpen: true,
    floorType: 'screed',
    finish: 'brushed_alu',
    slots: [
      'keystone_2x_rj45',
      'power_schuko',
      'keystone_2x_rj45',
      'power_schuko',
      'keystone_2x_rj45',
      'power_schuko',
    ],
  };
  let currentXray = false;
  let currentWireframe = false;

  let bayPivots = [];
  let targetLidAngle = 0.78;
  let currentLidAngle = 0.78;

  function buildSlotModule(slotType, palette, mats) {
    const modGroup = new THREE.Group();
    const { insertMat, recessMat, darkMat, brassMat, chromeMat, redMat, greenMat, blueMat, violetMat, tealMat } = mats;

    // Рамка слота 45×45 мм (4.4 × 4.4 ед., толщ. 0.36 ед.)
    const facePlate = new THREE.Mesh(
      new THREE.BoxGeometry(4.36, 4.36, 0.34),
      insertMat
    );
    facePlate.castShadow = true;
    facePlate.receiveShadow = true;
    modGroup.add(facePlate);

    // Внутренний разделительный кантик
    const innerRim = new THREE.Mesh(
      new THREE.BoxGeometry(4.46, 4.46, 0.14),
      recessMat
    );
    innerRim.position.z = -0.14;
    modGroup.add(innerRim);

    if (slotType === 'power_schuko' || slotType === 'power_schuko_ups') {
      const isUps = slotType === 'power_schuko_ups';
      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(1.78, 1.78, 0.42, 32),
        isUps ? redMat : recessMat
      );
      cup.rotation.x = Math.PI / 2;
      cup.position.z = 0.04;
      modGroup.add(cup);

      const cupFloor = new THREE.Mesh(
        new THREE.CylinderGeometry(1.52, 1.52, 0.1, 32),
        isUps ? redMat : insertMat
      );
      cupFloor.rotation.x = Math.PI / 2;
      cupFloor.position.z = 0.22;
      modGroup.add(cupFloor);

      // Отверстия фаза/ноль и центр. винт
      [-0.82, 0.82].forEach((dx) => {
        const hole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.22, 0.18, 14),
          darkMat
        );
        hole.rotation.x = Math.PI / 2;
        hole.position.set(dx, 0, 0.26);
        modGroup.add(hole);
      });
      const centerScrew = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 0.12, 14),
        chromeMat
      );
      centerScrew.rotation.x = Math.PI / 2;
      centerScrew.position.set(0, 0, 0.26);
      modGroup.add(centerScrew);

      // Скобы заземления верх/низ
      [-1.58, 1.58].forEach((dy) => {
        const clip = new THREE.Mesh(
          new THREE.BoxGeometry(0.26, 0.44, 0.34),
          brassMat
        );
        clip.position.set(0, dy, 0.28);
        modGroup.add(clip);
      });
    } else if (slotType === 'power_usb_ac') {
      const bezel = new THREE.Mesh(
        new THREE.BoxGeometry(2.9, 2.5, 0.22),
        recessMat
      );
      bezel.position.z = 0.14;
      modGroup.add(bezel);

      const usbA = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.48, 0.2), darkMat);
      usbA.position.set(0, 0.48, 0.24);
      modGroup.add(usbA);

      const usbC = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.34, 0.2), darkMat);
      usbC.position.set(0, -0.45, 0.24);
      modGroup.add(usbC);

      const led = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.12, 0.18, 12),
        greenMat
      );
      led.rotation.x = Math.PI / 2;
      led.position.set(1.0, 0.85, 0.24);
      modGroup.add(led);
    } else if (slotType === 'keystone_blank') {
      const plug = new THREE.Mesh(
        new THREE.BoxGeometry(3.6, 3.6, 0.14),
        recessMat
      );
      plug.position.z = 0.14;
      modGroup.add(plug);
    } else {
      // Модули Keystone (1 или 2 наклонных окна со шторками как на фото!)
      const single = slotType === 'keystone_1x_rj45' || slotType === 'keystone_tv_f';
      const xPositions = single ? [0] : [-0.96, 0.96];

      xPositions.forEach((kx, kIdx) => {
        // Наклонная шторка Keystone со ступенькой снизу
        const shutterFrame = new THREE.Mesh(
          new THREE.BoxGeometry(1.56, 2.05, 0.32),
          recessMat
        );
        shutterFrame.position.set(kx, 0.05, 0.14);
        modGroup.add(shutterFrame);

        const shutterDoor = new THREE.Mesh(
          new THREE.BoxGeometry(1.28, 1.56, 0.18),
          insertMat
        );
        shutterDoor.position.set(kx, 0.08, 0.3);
        shutterDoor.rotation.x = 0.22; // характерный наклон шторок Keystone как на фото!
        shutterDoor.castShadow = true;
        modGroup.add(shutterDoor);

        // Козырёк/язычок снизу шторки
        const lip = new THREE.Mesh(
          new THREE.BoxGeometry(1.28, 0.16, 0.26),
          insertMat
        );
        lip.position.set(kx, -0.68, 0.34);
        modGroup.add(lip);

        // Цветовая маркировка типа порта Keystone внутри
        let portColorMat = darkMat;
        if (slotType === 'keystone_2x_hdmi' || (slotType === 'keystone_rj45_hdmi' && kIdx === 1)) {
          portColorMat = brassMat;
        } else if (slotType === 'keystone_usbc_rj45' && kIdx === 0) {
          portColorMat = blueMat;
        } else if (slotType === 'keystone_audio') {
          portColorMat = kIdx === 0 ? redMat : darkMat;
        } else if (slotType === 'keystone_tv_f') {
          portColorMat = tealMat;
        } else if (slotType === 'keystone_fiber_lc') {
          portColorMat = violetMat;
        }

        const portIcon = new THREE.Mesh(
          new THREE.BoxGeometry(0.76, 0.22, 0.12),
          portColorMat
        );
        portIcon.position.set(kx, 0.72, 0.28);
        modGroup.add(portIcon);

        if (slotType === 'keystone_audio' || slotType === 'keystone_tv_f') {
          const jackCollar = new THREE.Mesh(
            new THREE.CylinderGeometry(0.32, 0.36, 0.35, 16),
            portColorMat
          );
          jackCollar.rotation.x = Math.PI / 2;
          jackCollar.position.set(kx, 0.0, 0.36);
          modGroup.add(jackCollar);
        }
      });
    }

    return modGroup;
  }

  function buildFloorBox(cfg) {
    disposeChildren(rootGroup);
    disposeChildren(dimensionsGroup);
    bayPivots = [];

    const baysCount = Math.max(1, Math.min(3, cfg.baysCount || 2));
    const palette = FINISH_PALETTES[cfg.finish] || FINISH_PALETTES.brushed_alu;

    const Wmm = 156 + (baysCount - 1) * 112;
    const Hmm = 128;
    const wellDepthMm = 56;
    const W = Wmm / 10;
    const H = Hmm / 10;
    const floorY = wellDepthMm / 10; // 5.6
    const bayPitch = 11.2;
    const totalBaysSpan = (baysCount - 1) * bayPitch;
    const firstBayX = -totalBaysSpan / 2;

    const frameMat = new THREE.MeshStandardMaterial({
      color: palette.frame,
      roughness: palette.roughness,
      metalness: palette.metalness,
      transparent: currentXray,
      opacity: currentXray ? 0.35 : 1.0,
      wireframe: currentWireframe,
    });
    const lidMat = new THREE.MeshStandardMaterial({
      color: palette.lid,
      roughness: Math.max(0.18, palette.roughness - 0.05),
      metalness: Math.min(0.85, palette.metalness + 0.06),
      transparent: currentXray,
      opacity: currentXray ? 0.42 : 1.0,
      wireframe: currentWireframe,
    });
    const cheekMat = new THREE.MeshStandardMaterial({
      color: palette.cheek,
      roughness: 0.32,
      metalness: 0.68,
      transparent: currentXray,
      opacity: currentXray ? 0.52 : 1.0,
      wireframe: currentWireframe,
    });
    const insertMat = new THREE.MeshStandardMaterial({
      color: palette.insert,
      roughness: 0.24,
      metalness: 0.04,
      wireframe: currentWireframe,
    });
    const recessMat = new THREE.MeshStandardMaterial({
      color: palette.bevel,
      roughness: 0.42,
      metalness: 0.12,
      wireframe: currentWireframe,
    });
    const wellMat = new THREE.MeshStandardMaterial({
      color: palette.well,
      roughness: 0.58,
      metalness: 0.22,
      transparent: currentXray,
      opacity: currentXray ? 0.48 : 1.0,
      wireframe: currentWireframe,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.2 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.86 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.88 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.12 });
    const greenMat = new THREE.MeshStandardMaterial({
      color: 0x16a34a,
      emissive: 0x22c55e,
      emissiveIntensity: 0.45,
      roughness: 0.2,
    });
    const blueMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3, metalness: 0.1 });
    const violetMat = new THREE.MeshStandardMaterial({ color: 0x7c3aed, roughness: 0.3, metalness: 0.1 });
    const tealMat = new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.3, metalness: 0.1 });

    const mats = {
      insertMat,
      recessMat,
      darkMat,
      brassMat,
      chromeMat,
      redMat,
      greenMat,
      blueMat,
      violetMat,
      tealMat,
    };

    // 0. Полупрозрачная плита пола (для наглядности уровня чистого пола vs заглублённого короба)
    const floorSlice = new THREE.Mesh(
      new THREE.BoxGeometry(W + 4.4, 0.3, H + 4.4),
      new THREE.MeshStandardMaterial({
        color: cfg.floorType === 'raised_floor' ? 0xdbeafe : 0xe2e8f0,
        roughness: 0.85,
        transparent: true,
        opacity: currentXray ? 0.12 : 0.28,
        depthWrite: false,
        wireframe: currentWireframe,
      })
    );
    floorSlice.position.set(0, floorY - 0.15, 0);
    floorSlice.userData.isWallSlice = true;
    rootGroup.add(floorSlice);

    // 1. Напольный монтажный короб под полом (Y = 0 .. 5.6)
    const wellW = W - 2.0;
    const wellH = H - 2.2;
    const wellGroup = new THREE.Group();

    // Дно + 4 стенки короба (открыт сверху!)
    const wallT = 0.24;
    const bottomPlate = new THREE.Mesh(new THREE.BoxGeometry(wellW, wallT, wellH), wellMat);
    bottomPlate.position.set(0, wallT / 2, 0);
    wellGroup.add(bottomPlate);

    const wallBack = new THREE.Mesh(new THREE.BoxGeometry(wellW, floorY, wallT), wellMat);
    wallBack.position.set(0, floorY / 2, -wellH / 2 + wallT / 2);
    wellGroup.add(wallBack);

    const wallFront = new THREE.Mesh(new THREE.BoxGeometry(wellW, floorY, wallT), wellMat);
    wallFront.position.set(0, floorY / 2, wellH / 2 - wallT / 2);
    wellGroup.add(wallFront);

    const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(wallT, floorY, wellH - wallT * 2), wellMat);
    wallLeft.position.set(-wellW / 2 + wallT / 2, floorY / 2, 0);
    wellGroup.add(wallLeft);

    const wallRight = new THREE.Mesh(new THREE.BoxGeometry(wallT, floorY, wellH - wallT * 2), wellMat);
    wallRight.position.set(wellW / 2 - wallT / 2, floorY / 2, 0);
    wellGroup.add(wallRight);

    if (cfg.floorType === 'raised_floor') {
      // Поворотные прижимные лапки для фальшпола
      [-1, 1].forEach((sideSign) => {
        [-wellH * 0.25, wellH * 0.25].forEach((zOff) => {
          const clampWing = new THREE.Mesh(
            new THREE.BoxGeometry(0.95, 0.35, 1.4),
            chromeMat
          );
          clampWing.position.set(sideSign * (wellW / 2 + 0.42), floorY - 2.4, zOff);
          wellGroup.add(clampWing);

          const screw = new THREE.Mesh(
            new THREE.CylinderGeometry(0.14, 0.14, 2.5, 10),
            brassMat
          );
          screw.position.set(sideSign * (wellW / 2 + 0.32), floorY - 1.2, zOff);
          wellGroup.add(screw);
        });
      });
    } else {
      // Выштамповки Ø20/25 мм под гофру на задней стенке стяжечного короба
      for (let b = 0; b < baysCount; b++) {
        const bx = firstBayX + b * bayPitch;
        [-2.2, 2.2].forEach((dx) => {
          const ko = new THREE.Mesh(
            new THREE.CylinderGeometry(0.95, 0.95, 0.18, 20),
            chromeMat
          );
          ko.rotation.x = Math.PI / 2;
          ko.position.set(bx + dx, 2.2, -wellH / 2 - 0.04);
          wellGroup.add(ko);
        });
      }
    }
    rootGroup.add(wellGroup);

    // 2. Внешняя низкопрофильная рамка со скруглениями и фаской (уровень пола Y = 5.6..6.05)
    const bezelShape = createRoundedRectShape(W, H, 1.0);
    for (let b = 0; b < baysCount; b++) {
      const bx = firstBayX + b * bayPitch;
      bezelShape.holes.push(createWindowHole(bx, 0.15, 9.8, 6.2, 0.32));
    }

    const bezelGeo = new THREE.ExtrudeGeometry(bezelShape, {
      steps: 1,
      depth: 0.26,
      bevelEnabled: true,
      bevelThickness: 0.16,
      bevelSize: 0.18,
      bevelSegments: 3,
    });
    bezelGeo.rotateX(-Math.PI / 2);
    const bezelMesh = new THREE.Mesh(bezelGeo, frameMat);
    bezelMesh.position.set(0, floorY + 0.02, 0);
    bezelMesh.castShadow = true;
    bezelMesh.receiveShadow = true;
    rootGroup.add(bezelMesh);

    // 3. Построение каждого отсека: риски-кнопки на рамке + поворотный выдвижной блок
    targetLidAngle = cfg.lidOpen ? 0.78 : 0.0;
    const initAngle = currentLidAngle;

    for (let b = 0; b < baysCount; b++) {
      const bx = firstBayX + b * bayPitch;

      // 3 характерные горизонтальные риски защёлки на передней кромке рамки (как на фото!)
      [0, 0.34, 0.68].forEach((dz, rIdx) => {
        const groove = new THREE.Mesh(
          new THREE.BoxGeometry(1.75 - rIdx * 0.22, 0.08, 0.14),
          recessMat
        );
        groove.position.set(bx, floorY + 0.42, H / 2 - 1.95 + dz);
        rootGroup.add(groove);
      });

      // Тёмный отбойник/порожек по краю колодца
      const wellCollar = new THREE.Mesh(
        new THREE.BoxGeometry(9.6, 0.35, 6.0),
        darkMat
      );
      wellCollar.position.set(bx, floorY - 0.18, -0.15);
      rootGroup.add(wellCollar);

      // Шарнирная точка у заднего края окна лючка (ось вращения по X!)
      const pivot = new THREE.Group();
      pivot.position.set(bx, floorY + 0.28, -3.0);
      pivot.rotation.x = initAngle;

      // А) Верхняя откидная крышка с выемкой под палец
      const lidShape = createRoundedRectShape(9.65, 5.95, 0.28);
      const lidGeo = new THREE.ExtrudeGeometry(lidShape, {
        steps: 1,
        depth: 0.22,
        bevelEnabled: true,
        bevelThickness: 0.06,
        bevelSize: 0.06,
        bevelSegments: 2,
      });
      lidGeo.rotateX(-Math.PI / 2);
      const lidMesh = new THREE.Mesh(lidGeo, lidMat);
      lidMesh.position.set(0, 0.0, 2.95);
      lidMesh.castShadow = true;
      lidMesh.receiveShadow = true;
      pivot.add(lidMesh);

      // Выемка-язычок защёлки по центру передней кромки крышки (как на фото)
      const latchNotch = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 0.24, 0.36),
        darkMat
      );
      latchNotch.position.set(0, -0.02, 5.75);
      pivot.add(latchNotch);

      // Б) Боковые треугольные щёки выдвижной каретки с крепежными винтами (как на фото!)
      const cheekShape = new THREE.Shape();
      cheekShape.moveTo(0, 0);
      cheekShape.lineTo(5.6, 0);
      cheekShape.lineTo(5.6, -4.1);
      cheekShape.closePath();

      const cheekGeo = new THREE.ExtrudeGeometry(cheekShape, {
        steps: 1,
        depth: 0.24,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.03,
        bevelSegments: 1,
      });
      cheekGeo.rotateY(-Math.PI / 2);

      [-4.65, 4.65].forEach((sideX) => {
        const cheek = new THREE.Mesh(cheekGeo, cheekMat);
        cheek.position.set(sideX + 0.12, -0.1, 0.15);
        cheek.castShadow = true;
        pivot.add(cheek);

        // Два маленьких винта Torx/крест на щеке (как на фото!)
        [
          [0.08, -0.45, 5.18],
          [0.08, -2.55, 5.18],
        ].forEach(([dx, dy, dz]) => {
          const screw = new THREE.Mesh(
            new THREE.CylinderGeometry(0.16, 0.16, 0.12, 12),
            chromeMat
          );
          screw.rotation.z = Math.PI / 2;
          screw.position.set(sideX + (sideX > 0 ? dx : -dx), dy, dz);
          pivot.add(screw);
        });
      });

      // В) Внутренний наклонный держатель модулей 45×45 (смотрит вперёд под углом)
      const carrier = new THREE.Group();
      carrier.position.set(0, -2.1, 5.45);

      const carrierBox = new THREE.Mesh(
        new THREE.BoxGeometry(9.2, 4.15, 0.55),
        darkMat
      );
      carrierBox.position.z = -0.35;
      carrier.add(carrierBox);

      // Два слота 45×45 мм внутри отсека
      const slot0Type = (cfg.slots && cfg.slots[b * 2]) || 'keystone_2x_rj45';
      const slot1Type = (cfg.slots && cfg.slots[b * 2 + 1]) || 'power_schuko';

      const modLeft = buildSlotModule(slot0Type, palette, mats);
      modLeft.position.set(-2.26, 0, -0.05);
      carrier.add(modLeft);

      const modRight = buildSlotModule(slot1Type, palette, mats);
      modRight.position.set(2.26, 0, -0.05);
      carrier.add(modRight);

      pivot.add(carrier);
      rootGroup.add(pivot);
      bayPivots.push(pivot);
    }

    // 4. Размерные линии и бейдж подобранного короба
    const dimMat = new THREE.LineBasicMaterial({ color: 0x2563eb });
    const zDim = H / 2 + 1.1;
    dimensionsGroup.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(-W / 2, floorY, H / 2 + 0.2),
          new THREE.Vector3(-W / 2, floorY, zDim),
          new THREE.Vector3(W / 2, floorY, zDim),
          new THREE.Vector3(W / 2, floorY, H / 2 + 0.2),
        ]),
        dimMat
      )
    );
    const wSprite = createBadgeSprite(
      THREE,
      `Лючок ${baysCount * 4}M · ${Wmm}×${Hmm} мм`,
      '#ffffff',
      '#2563eb',
      '#1e3a8a'
    );
    wSprite.position.set(0, floorY + 0.5, zDim + 0.45);
    dimensionsGroup.add(wSprite);

    const boxCode = `${cfg.floorType === 'raised_floor' ? 'КНФ' : 'КНП'}-${baysCount * 4}M`;
    const boxSprite = createBadgeSprite(
      THREE,
      `Короб ${boxCode} (${wellDepthMm} мм)`,
      '#fff7ed',
      '#ea580c',
      '#9a3412'
    );
    boxSprite.position.set(0, -0.8, 0);
    dimensionsGroup.add(boxSprite);
  }

  buildFloorBox(currentConfig);

  return {
    group: rootGroup,
    dimensionsGroup,
    updateState(state) {
      const nextXray = typeof state.xrayMode === 'boolean' ? state.xrayMode : currentXray;
      const nextWire = typeof state.wireframe === 'boolean' ? state.wireframe : currentWireframe;
      const nextCfg = state.floorBoxConfig || currentConfig;

      const structuralChanged =
        nextCfg.baysCount !== currentConfig.baysCount ||
        nextCfg.floorType !== currentConfig.floorType ||
        nextCfg.finish !== currentConfig.finish ||
        JSON.stringify(nextCfg.slots) !== JSON.stringify(currentConfig.slots) ||
        nextXray !== currentXray ||
        nextWire !== currentWireframe;

      const nextLid = typeof nextCfg.lidOpen === 'boolean' ? nextCfg.lidOpen : currentConfig.lidOpen;
      targetLidAngle = nextLid ? 0.78 : 0.0;

      currentConfig = {
        ...currentConfig,
        ...nextCfg,
        slots: Array.isArray(nextCfg.slots) ? [...nextCfg.slots] : currentConfig.slots,
      };
      currentXray = nextXray;
      currentWireframe = nextWire;

      if (structuralChanged) {
        buildFloorBox(currentConfig);
      }
    },
    tick(delta) {
      if (bayPivots.length === 0) return;
      const diff = targetLidAngle - currentLidAngle;
      if (Math.abs(diff) > 0.002) {
        currentLidAngle += diff * Math.min(1, Math.max(0.14, delta * 9));
        for (const p of bayPivots) {
          p.rotation.x = currentLidAngle;
        }
      }
    },
  };
}
