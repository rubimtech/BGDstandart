/**
 * 3D-модель шинного распределительного блока ШРБ-160 EKF PROxima (183 × 136 × 72 мм)
 * Построена по Рис. 1 (Сечение А-А) со ступенчатым расположением 4 шин и прозрачной крышкой
 */
function createShrbCoverLabelTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Полупрозрачная полоса маркировки на крышке
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.fillRect(0, 12, canvas.width, canvas.height - 24);

  // Красный квадрат логотипа EKF
  ctx.fillStyle = '#d9262e';
  ctx.fillRect(360, 26, 42, 42);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 22px Arial, sans-serif';
  ctx.fillText('E', 373, 55);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px Arial, sans-serif';
  ctx.fillText('EKF', 414, 59);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.fillText('160А · Ipk 20кА · Ui 690В', 630, 56);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 28px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ШИННЫЙ РАСПРЕДЕЛИТЕЛЬНЫЙ БЛОК ШРБ-160 EKF PROxima', 512, 126);

  ctx.fillStyle = '#334155';
  ctx.font = '600 21px monospace';
  ctx.fillText('4 × (1 × 16-35 мм² + 10 × 2,5-16 мм²)', 512, 162);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export default function createModel(THREE) {
  const W = 18.3;
  const H = 13.6;
  const D = 7.2;
  const halfH = H / 2; // 6.8
  const busWidth = 14.9;
  const group = new THREE.Group();
  group.name = 'EKF_SHRB_160';

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.42,
    metalness: 0.04,
  });
  const innerGrayMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.5,
    metalness: 0.04,
  });
  const yellowLatchMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.35,
    metalness: 0.06,
  });
  const blueCoverMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.28,
    metalness: 0.05,
    transparent: true,
    opacity: 0.88,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.26,
    metalness: 0.86,
  });
  const screwMat = new THREE.MeshStandardMaterial({
    color: 0xbfdbfe,
    roughness: 0.22,
    metalness: 0.88,
  });
  const slotMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.6,
  });

  // Боковые несущие щёчки корпуса (по Рис. 1 Сечение А-А)
  const sideShape = new THREE.Shape();
  sideShape.moveTo(-halfH, 0.25);
  sideShape.lineTo(-halfH, 5.2);
  sideShape.quadraticCurveTo(-halfH + 0.3, 6.9, -4.6, D);
  sideShape.lineTo(2.4, D);
  sideShape.quadraticCurveTo(halfH - 0.6, D - 0.3, halfH, 2.8);
  sideShape.lineTo(halfH, 0.25);
  sideShape.lineTo(1.75, 0.25);
  sideShape.lineTo(1.75, 0.88);
  sideShape.lineTo(-1.75, 0.88);
  sideShape.lineTo(-1.75, 0.25);
  sideShape.closePath();

  const cheekGeo = new THREE.ExtrudeGeometry(sideShape, {
    steps: 1,
    depth: 0.85,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  cheekGeo.rotateY(Math.PI / 2);

  const leftCheek = new THREE.Mesh(cheekGeo, frameMat);
  leftCheek.position.set(-busWidth / 2 - 0.85, 0, 0);
  leftCheek.castShadow = true;
  leftCheek.receiveShadow = true;
  group.add(leftCheek);

  const rightCheek = new THREE.Mesh(cheekGeo, frameMat);
  rightCheek.position.set(busWidth / 2, 0, 0);
  rightCheek.castShadow = true;
  rightCheek.receiveShadow = true;
  group.add(rightCheek);

  // Боковые монтажные ушки с овальными проушинами (полная ширина 183 мм -> +-9.15)
  [-busWidth / 2 - 1.25, busWidth / 2 + 1.25].forEach((earX) => {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.2, 4.6), frameMat);
    ear.position.set(earX, 0.6, 0.4);
    ear.castShadow = true;
    group.add(ear);

    const holeMarker = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.24, 0.7), slotMat);
    holeMarker.position.set(earX + (earX < 0 ? -0.02 : 0.02), 0.6, 0.2);
    group.add(holeMarker);
  });

  // Жёлтая защёлка DIN-рейки на левой боковине (как на фото)
  const yellowLatch = new THREE.Mesh(
    new THREE.CylinderGeometry(0.48, 0.48, 0.7, 18),
    yellowLatchMat
  );
  yellowLatch.rotation.z = Math.PI / 2;
  yellowLatch.position.set(-W / 2 + 0.65, 1.55, 1.9);
  yellowLatch.castShadow = true;
  group.add(yellowLatch);

  // Задняя соединительная стенка между боковинами
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(busWidth, 0.75, H - 0.8), innerGrayMat);
  backWall.position.set(0, 1.15, 0);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  group.add(backWall);

  // 4 ступенчатые шины (N, L1, L2, L3) под наклоном ~24 градуса как в Сечении А-А
  const tiers = [
    { name: 'N', z: -4.8, y: 2.35, isBlue: true },
    { name: 'L1', z: -2.35, y: 3.35, isBlue: false },
    { name: 'L2', z: 0.1, y: 4.35, isBlue: false },
    { name: 'L3', z: 2.55, y: 5.35, isBlue: false },
  ];

  tiers.forEach((tier) => {
    const tierGroup = new THREE.Group();
    tierGroup.name = `busbar_${tier.name}`;
    tierGroup.position.set(0, tier.y, tier.z);
    tierGroup.rotation.x = -0.42; // ступенчатый наклон (~24°)

    // Изолирующее основание яруса
    const holder = new THREE.Mesh(new THREE.BoxGeometry(busWidth, 1.35, 1.85), innerGrayMat);
    holder.position.set(0, -0.45, 0);
    holder.castShadow = true;
    holder.receiveShadow = true;
    tierGroup.add(holder);

    // Латунная токоведущая шина
    const bar = new THREE.Mesh(new THREE.BoxGeometry(busWidth - 0.3, 0.75, 1.05), brassMat);
    bar.position.set(0, 0.25, 0);
    bar.castShadow = true;
    tierGroup.add(bar);

    // Синяя изолирующая накладка на верхней шине N
    if (tier.isBlue) {
      const nHood = new THREE.Mesh(new THREE.BoxGeometry(busWidth - 0.2, 0.55, 0.72), blueCoverMat);
      nHood.position.set(0, 0.72, -0.58);
      tierGroup.add(nHood);
    }

    // 11 клеммных винтов и отверстий ввода провода на каждую шину
    for (let i = 0; i < 11; i++) {
      const sx = -6.5 + i * 1.3;
      const isCenterInput = i === 5;
      const r = isCenterInput ? 0.36 : 0.29;

      const screw = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.24, 16), screwMat);
      screw.position.set(sx, 0.72, 0.12);
      tierGroup.add(screw);

      // Крестовой шлиц винта
      const slot1 = new THREE.Mesh(new THREE.BoxGeometry(r * 1.3, 0.05, r * 0.28), slotMat);
      slot1.position.set(sx, 0.84, 0.12);
      tierGroup.add(slot1);
      const slot2 = new THREE.Mesh(new THREE.BoxGeometry(r * 0.28, 0.05, r * 1.3), slotMat);
      slot2.position.set(sx, 0.84, 0.12);
      tierGroup.add(slot2);

      // Отверстие ввода провода сверху торца шины
      const hole = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.82, r * 0.82, 0.18, 12),
        slotMat
      );
      hole.rotation.x = Math.PI / 2;
      hole.position.set(sx, 0.28, -0.52);
      tierGroup.add(hole);
    }

    group.add(tierGroup);
  });

  // Прозрачная откидная поликарбонатная крышка спереди
  const coverMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.14,
    metalness: 0.08,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const frontCover = new THREE.Mesh(
    new THREE.BoxGeometry(busWidth + 0.1, 0.22, H - 1.2),
    coverMat
  );
  frontCover.position.set(0, D - 0.15, -0.2);
  frontCover.rotation.x = 0.22;
  group.add(frontCover);

  // Ребра жесткости крышки (горизонтальные белёсые линии как на фото)
  [-3.2, -0.7, 1.8].forEach((rz, idx) => {
    const rib = new THREE.Mesh(
      new THREE.BoxGeometry(busWidth + 0.12, 0.14, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, transparent: true, opacity: 0.72 })
    );
    rib.position.set(0, D - 0.5 + idx * 0.55, rz);
    group.add(rib);
  });

  // Маркировка EKF PROxima на крышке
  const labelPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(14.0, 2.4),
    new THREE.MeshStandardMaterial({
      map: createShrbCoverLabelTexture(THREE),
      transparent: true,
      roughness: 0.3,
      depthWrite: false,
    })
  );
  labelPlane.rotation.x = -Math.PI / 2 + 0.22;
  labelPlane.position.set(0, D - 0.02, -0.8);
  group.add(labelPlane);

  return { group };
}
