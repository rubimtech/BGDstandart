/**
 * Интерактивная 3D-модель многоканального счётчика электроэнергии Wiren Board WB-MAP12E (106 × 90 × 58 мм)
 */
function createWbMap12eFaceTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 420;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#9ca3af';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

  // Зелёный логотип wb
  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.arc(62, 62, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('wb', 62, 72);

  // Левая колонка меток светодиодов (S, CF1..CF4)
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 21px Arial, sans-serif';
  const ledLabels = ['S', 'CF1', 'CF2', 'CF3', 'CF4'];
  ledLabels.forEach((lbl, idx) => {
    ctx.fillText(lbl, 62, 165 + idx * 45);
  });

  // Заголовок и характеристики
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.fillText('Multi-Channel', 155, 76);
  ctx.fillText('Energy Meter', 155, 114);

  ctx.font = 'bold 40px Arial, sans-serif';
  ctx.fillText('WB-MAP12E', 155, 174);

  ctx.fillStyle = '#334155';
  ctx.font = 'bold 19px Arial, sans-serif';
  ctx.fillText('RS-485 Modbus RTU', 155, 224);
  ctx.fillText('4 Three Phase Circuits', 155, 250);

  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillStyle = '#0f172a';
  ctx.fillText('3x230/400V', 155, 296);
  ctx.fillText('1-50(62,5) mA', 155, 324);
  ctx.fillText('kW, kWh, PH', 155, 352);
  ctx.fillText('CL. 0,5S', 155, 380);

  // Схема подключения на лицевой панели (L1, L2, L3, N, PE -> ТТ)
  const busLabels = ['L1', 'L2', 'L3', 'N', 'PE'];
  const busStartX = 520;
  const busEndX = 935;
  busLabels.forEach((lbl, idx) => {
    const y = 58 + idx * 28;
    ctx.fillStyle = '#ea580c';
    ctx.font = 'bold 18px Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(lbl, busStartX - 10, y + 6);

    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(busStartX, y);
    ctx.lineTo(busEndX, y);
    ctx.stroke();

    // Стрелка на конце линии
    ctx.beginPath();
    ctx.moveTo(busEndX - 10, y - 5);
    ctx.lineTo(busEndX, y);
    ctx.lineTo(busEndX - 10, y + 5);
    ctx.stroke();
  });

  // Вертикальная надпись LOAD
  ctx.save();
  ctx.translate(966, 114);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#ea580c';
  ctx.font = 'bold 19px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LOAD', 0, 0);
  ctx.restore();

  // Точки отводов напряжения PE, N, L3, L2, L1
  const tapXs = [542, 578, 614, 650, 686];
  const tapBusIdx = [4, 3, 2, 1, 0];
  const tapNames = ['PE', 'N', 'L3', 'L2', 'L1'];
  tapXs.forEach((tx, idx) => {
    const by = 58 + tapBusIdx[idx] * 28;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tx, by);
    ctx.lineTo(tx, 232);
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(tx, by, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#16a34a';
    ctx.beginPath();
    ctx.arc(tx, 232, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ea580c';
    ctx.font = 'bold 16px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(tapNames[idx], tx, 254);
  });

  // 3 катушки трансформаторов тока (3- 3+, 2- 2+, 1- 1+)
  const ctCenters = [748, 804, 860];
  const ctBusIdx = [2, 1, 0];
  const ctLabels = [
    ['3-', '3+'],
    ['2-', '2+'],
    ['1-', '1+'],
  ];
  ctCenters.forEach((cx, idx) => {
    const by = 58 + ctBusIdx[idx] * 28;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - 11, by - 11, 22, 22);

    ctx.beginPath();
    ctx.moveTo(cx - 9, by + 11);
    ctx.lineTo(cx - 9, 232);
    ctx.moveTo(cx + 9, by + 11);
    ctx.lineTo(cx + 9, 232);
    ctx.stroke();

    ctx.fillStyle = '#16a34a';
    ctx.beginPath();
    ctx.arc(cx - 9, 232, 4, 0, Math.PI * 2);
    ctx.arc(cx + 9, 232, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ea580c';
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(ctLabels[idx][0], cx - 10, 254);
    ctx.fillText(ctLabels[idx][1], cx + 11, 254);
  });

  // Нижний блок знаков сертификации и MODBUS / 9-28V
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CE', 654, 344);

  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(746, 326, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillText('MODBUS', 746, 372);

  ctx.font = 'bold 18px Arial, sans-serif';
  ctx.fillText('9-28V', 824, 312);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(824, 336, 14, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ea580c';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillText('V IN', 824, 372);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.strokeRect(884, 300, 92, 80);
  ctx.fillStyle = '#475569';
  ctx.font = 'bold 16px Arial, sans-serif';
  ctx.fillText('Slave ID', 930, 328);
  ctx.fillStyle = '#db2777';
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.fillText('18', 930, 366);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export default function createModel(THREE) {
  const W = 10.6;
  const H = 9.0;
  const D = 5.8;
  const halfH = H / 2;
  const group = new THREE.Group();
  group.name = 'WB_MAP12E';

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.42, metalness: 0.04 });
  const sideMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.48, metalness: 0.04 });
  const latchMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.5, metalness: 0.08 });
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.36, metalness: 0.04 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.05 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.88 });
  const pcbMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.5, metalness: 0.06 });

  const ledGreenMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    roughness: 0.2,
    emissive: new THREE.Color(0x16a34a),
    emissiveIntensity: 1.0,
  });
  const ledAmberMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    roughness: 0.2,
    emissive: new THREE.Color(0xca8a04),
    emissiveIntensity: 0.85,
  });

  // Основной корпус по габаритному чертежу (26 / 49 / 58 мм)
  const shape = new THREE.Shape();
  shape.moveTo(-4.35, 0.22);
  shape.lineTo(-halfH, 1.0);
  shape.lineTo(-halfH, 2.6);
  shape.lineTo(-3.1, 2.6);
  shape.lineTo(-3.1, 4.9);
  shape.lineTo(-2.25, 4.9);
  shape.lineTo(-2.25, D);
  shape.lineTo(2.25, D);
  shape.lineTo(2.25, 4.9);
  shape.lineTo(3.1, 4.9);
  shape.lineTo(3.1, 2.6);
  shape.lineTo(halfH, 2.6);
  shape.lineTo(halfH, 1.0);
  shape.lineTo(4.35, 0.22);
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

  // Боковые щёчки и перегородки карманов
  for (const sx of [-5.175, 5.175]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.4, 9.0), sideMat);
    cheek.position.set(sx, 3.3, 0);
    group.add(cheek);
  }
  const topDiv = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.4, 1.4), sideMat);
  topDiv.position.set(-0.1, 3.3, -3.8);
  const botDiv = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.4, 1.4), sideMat);
  botDiv.position.set(-0.1, 3.3, 3.8);
  group.add(topDiv, botDiv);

  // DIN-защёлка
  const latch = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.45, 0.34), latchMat);
  latch.position.set(0.6, 0.52, 4.62);
  group.add(latch);

  // Зелёный 5-контактный клеммник напряжения (PE, N, L3, L2, L1)
  const acBlock = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.22, 1.02), greenMat);
  acBlock.position.set(-2.5, 3.21, -3.65);
  acBlock.castShadow = true;
  group.add(acBlock);

  // Цветовые маркеры фаз на передней стенке 5-pin разъёма
  const acColors = [0x16a34a, 0x2563eb, 0xdc2626, 0x15803d, 0xeab308];
  const acXs = [-3.65, -3.142, -2.634, -2.126, -1.618];
  acXs.forEach((ax, i) => {
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.24, 0.06),
      new THREE.MeshStandardMaterial({ color: acColors[i], roughness: 0.4 })
    );
    strip.position.set(ax, 3.55, -3.12);
    group.add(strip);
  });

  // 4 шестиконтактных клеммника ТТ (CT1, CT2 сверху; CT4, CT3 снизу) и 4-пиновый блок RS-485/V+
  const blocks = [
    { x: 1.32, z: -3.65, w: 2.36 },
    { x: 3.76, z: -3.65, w: 2.36 },
    { x: -3.73, z: 3.65, w: 1.64 },
    { x: 1.32, z: 3.65, w: 2.36 },
    { x: 3.76, z: 3.65, w: 2.36 },
  ];
  for (const b of blocks) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(b.w, 1.1, 0.92), greenMat);
    m.position.set(b.x, 3.15, b.z);
    m.castShadow = true;
    group.add(m);
  }

  // Плата и 5 купольных светодиодов снизу (S, CF1..CF4)
  const pcb = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.2, 1.0), pcbMat);
  pcb.position.set(-1.35, 2.7, 3.7);
  group.add(pcb);

  const ledXs = [-2.25, -1.8, -1.35, -0.9, -0.45];
  ledXs.forEach((lx, i) => {
    const dome = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.65, 16),
      i === 0 ? ledGreenMat : ledAmberMat
    );
    dome.position.set(lx, 3.05, 3.65);
    group.add(dome);
  });

  // Функция добавления клеммного винта
  const addScrew = (x, y, z, r = 0.115) => {
    const sg = new THREE.Group();
    sg.position.set(x, y, z);
    const well = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.26, r * 1.26, 0.06, 16), darkMat);
    well.position.y = -0.02;
    const head = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.09, 16), steelMat);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(r * 1.4, 0.03, 0.035), darkMat);
    slot.position.y = 0.045;
    slot.rotation.y = Math.PI / 5;
    sg.add(well, head, slot);
    group.add(sg);
  };

  for (const x of acXs) addScrew(x, 3.84, -3.7, 0.14);

  const ctXs = [
    0.3675, 0.7485, 1.1295, 1.5105, 1.8915, 2.2725,
    2.8075, 3.1885, 3.5695, 3.9505, 4.3315, 4.7125,
  ];
  for (const x of ctXs) {
    addScrew(x, 3.72, -3.7);
    addScrew(x, 3.72, 3.7);
  }

  for (const x of [-4.3015, -3.9205, -3.5395, -3.1585]) {
    addScrew(x, 3.72, 3.7);
  }

  // Лицевая накладка
  const facePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(9.96, 4.16),
    new THREE.MeshStandardMaterial({
      map: createWbMap12eFaceTexture(THREE),
      roughness: 0.35,
      metalness: 0.03,
    })
  );
  facePlane.rotation.x = -Math.PI / 2;
  facePlane.position.set(0, D + 0.025, 0);
  group.add(facePlane);

  return {
    group,
    updateState(state) {
      const isPowered = state?.power !== false;
      ledGreenMat.emissiveIntensity = isPowered ? 1.15 : 0.06;
      ledAmberMat.emissiveIntensity = isPowered ? 0.9 : 0.05;
    },
  };
}
