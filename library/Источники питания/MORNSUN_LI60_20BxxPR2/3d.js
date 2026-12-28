/**
 * Интерактивная 3D-модель импульсного блока питания MORNSUN LI60-20BxxPR2 (52 × 90 × 58 мм)
 * Построена в масштабе 1 ед. = 10 мм по габаритному чертежу Left View / Front View.
 */
function createMornsunFaceTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 448;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#1f2226';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#374151';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 48px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MORNSUN®', 256, 78);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 30px monospace';
  ctx.fillText('LI60-20B24PR2', 256, 132);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '22px Arial, sans-serif';
  ctx.fillText('IN: 100-240V~ 1.2A 50/60Hz', 256, 178);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '18px Arial, sans-serif';
  ctx.fillText('(85-264VAC / 120-370VDC)', 256, 208);

  ctx.fillStyle = '#93c5fd';
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.fillText('OUT: 24V ⎓ / 2.5A (60W)', 256, 254);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 42px Arial, sans-serif';
  ctx.fillText('CE', 135, 336);
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.fillText('UK', 256, 316);
  ctx.fillText('CA', 256, 342);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(334, 306, 78, 34);
  ctx.font = 'bold 19px Arial, sans-serif';
  ctx.fillText('RoHS', 373, 330);

  ctx.fillStyle = '#9ca3af';
  ctx.font = '18px monospace';
  ctx.fillText('24-12 AWG | Max 0.4 N·m', 256, 384);

  ctx.fillStyle = '#e5e7eb';
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillText('1 AC(L)', 86, 424);
  ctx.fillText('2 AC(N)', 186, 424);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export default function createModel(THREE) {
  const W = 5.2;
  const H = 9.0;
  const D = 5.8;
  const halfH = H / 2; // 4.5
  const group = new THREE.Group();
  group.name = 'MORNSUN_LI60_20BxxPR2';

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x1c1f24,
    roughness: 0.52,
    metalness: 0.05,
  });
  const wellMat = new THREE.MeshStandardMaterial({
    color: 0x0b0f17,
    roughness: 0.65,
    metalness: 0.04,
  });
  const collarMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.48,
    metalness: 0.08,
  });
  const latchMat = new THREE.MeshStandardMaterial({
    color: 0x374151,
    roughness: 0.48,
    metalness: 0.06,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.22,
    metalness: 0.88,
  });
  const trimmerMat = new THREE.MeshStandardMaterial({
    color: 0xd1d5db,
    roughness: 0.3,
    metalness: 0.68,
  });
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    roughness: 0.2,
    metalness: 0.05,
    emissive: new THREE.Color(0x16a34a),
    emissiveIntensity: 1.1,
  });

  // Ступенчатый корпус с плоскими клеммными полками (y = 4.2 ед. = 42 мм)
  const shape = new THREE.Shape();
  shape.moveTo(-4.45, 0.22);
  shape.lineTo(-halfH, 1.0);
  shape.lineTo(-halfH, 3.431);
  shape.lineTo(-3.88, 3.431);
  shape.lineTo(-3.88, 4.2);
  shape.lineTo(-2.24, 4.2);
  shape.lineTo(-2.24, D);
  shape.lineTo(2.24, D);
  shape.lineTo(2.24, 4.2);
  shape.lineTo(3.88, 4.2);
  shape.lineTo(3.88, 3.431);
  shape.lineTo(halfH, 3.431);
  shape.lineTo(halfH, 1.0);
  shape.lineTo(4.45, 0.22);
  shape.lineTo(1.75, 0.22);
  shape.lineTo(1.75, 0.85);
  shape.lineTo(-1.75, 0.85);
  shape.lineTo(-1.75, 0.22);
  shape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: W,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  bodyGeo.rotateY(Math.PI / 2);
  bodyGeo.translate(-W / 2, 0, 0);

  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // Нижняя выдвижная защёлка DIN-рейки TS35
  const latch = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.45, 0.34), latchMat);
  latch.position.set(0, 0.52, 4.62);
  latch.castShadow = true;
  group.add(latch);

  // Вентиляционные прорези на верхнем и нижнем уступах (y = 3.43 ед.)
  for (let i = 0; i < 16; i++) {
    const vx = -2.25 + i * 0.3;
    const slotTop = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.45), wellMat);
    slotTop.position.set(vx, 3.46, -4.18);
    group.add(slotTop);

    const slotBot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.46), wellMat);
    slotBot.position.set(vx, 3.46, 4.18);
    group.add(slotBot);
  }

  // Клеммные колодки на полке y = 4.20 .. 4.62 ед.
  const dcBlock = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, 0.68), wellMat);
  dcBlock.position.set(0.4, 4.41, -3.14);
  dcBlock.castShadow = true;
  group.add(dcBlock);

  const acBlock = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.42, 0.76), wellMat);
  acBlock.position.set(-1.4, 4.41, 3.0);
  acBlock.castShadow = true;
  group.add(acBlock);

  // Межклеммные перегородки
  for (const xDiv of [-0.6, -0.1, 0.4, 0.9, 1.4]) {
    const divDc = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.48, 0.68), bodyMat);
    divDc.position.set(xDiv, 4.45, -3.14);
    group.add(divDc);
  }
  const divAc = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.76), bodyMat);
  divAc.position.set(-1.4, 4.45, 3.0);
  group.add(divAc);

  // Винты клемм (отчётливо видимые сверху на клеммниках, y = 4.64 ед.)
  const addScrew = (x, z, r) => {
    const screwGroup = new THREE.Group();
    screwGroup.position.set(x, 4.64, z);
    const well = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 1.26, r * 1.26, 0.08, 20),
      collarMat
    );
    well.position.y = -0.02;
    const head = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.14, 20), steelMat);
    const slot1 = new THREE.Mesh(new THREE.BoxGeometry(r * 1.28, 0.04, r * 0.25), wellMat);
    slot1.position.y = 0.07;
    const slot2 = new THREE.Mesh(new THREE.BoxGeometry(r * 0.25, 0.04, r * 1.28), wellMat);
    slot2.position.y = 0.07;
    screwGroup.add(well, head, slot1, slot2);
    group.add(screwGroup);
  };

  // AC вход (1, 2)
  addScrew(-1.9, 3.0, 0.215);
  addScrew(-0.9, 3.0, 0.215);
  // DC выход (6, 5, 4, 3)
  addScrew(-0.35, -3.14, 0.155);
  addScrew(0.15, -3.14, 0.155);
  addScrew(0.65, -3.14, 0.155);
  addScrew(1.15, -3.14, 0.155);

  // Потенциометр ADJ (слева на верхней полке)
  const adjWell = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 18), collarMat);
  adjWell.position.set(-1.88, 4.28, -3.14);
  const adjBase = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.22, 18), trimmerMat);
  adjBase.position.set(-1.88, 4.31, -3.14);
  const adjSlotH = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.05), wellMat);
  adjSlotH.position.set(-1.88, 4.43, -3.14);
  const adjSlotV = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.22), wellMat);
  adjSlotV.position.set(-1.88, 4.43, -3.14);
  group.add(adjWell, adjBase, adjSlotH, adjSlotV);

  // Зелёный индикатор DC ON (справа на верхней полке)
  const ledMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.2, 16), ledMat);
  ledMesh.position.set(1.85, 4.3, -3.14);
  group.add(ledMesh);

  // Передняя панель с шелкографией
  const facePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(5.05, 4.38),
    new THREE.MeshStandardMaterial({
      map: createMornsunFaceTexture(THREE),
      roughness: 0.42,
      metalness: 0.04,
    })
  );
  facePlane.rotation.x = -Math.PI / 2;
  facePlane.position.set(0, D + 0.03, 0);
  group.add(facePlane);

  return {
    group,
    updateState(state) {
      const isPowered = state?.power !== false;
      ledMat.emissiveIntensity = isPowered ? 1.15 : 0.05;
      ledMat.color.setHex(isPowered ? 0x22c55e : 0x064e3b);
    },
  };
}
