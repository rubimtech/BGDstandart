/**
 * Интерактивная 3D-модель программируемого контроллера Wiren Board 8 (106 × 90 × 58 мм)
 */
function createWb8FaceTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 420;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#9ca3af';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

  // Левый блок SIM и питания
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(195, 10);
  ctx.lineTo(195, 410);
  ctx.stroke();

  ctx.fillStyle = '#1f2937';
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('0,5 sec', 76, 105);
  ctx.fillText('open', 76, 232);
  ctx.fillText('cover', 76, 256);

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(120, 145, 58, 62);
  ctx.strokeRect(120, 255, 58, 62);
  ctx.font = 'bold 16px Arial, sans-serif';
  ctx.fillText('nano', 149, 173);
  ctx.fillText('SIM 1', 149, 193);
  ctx.fillText('nano', 149, 283);
  ctx.fillText('SIM 2', 149, 303);

  // Заголовок Wiren Board 8
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 82px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Wiren Board 8', 290, 142);

  ctx.fillStyle = '#334155';
  ctx.font = '32px Arial, sans-serif';
  ctx.fillText('Programmable Automation Controller', 294, 196);

  // Четыре иконки характеристик (Linux, x4, MODBUS, 1-Wire)
  const badges = [
    { x: 294, label: 'Linux' },
    { x: 414, label: 'x4 CPU' },
    { x: 534, label: 'MODBUS' },
    { x: 654, label: '1-Wire' },
  ];
  for (const b of badges) {
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.fillRect(b.x, 245, 96, 96);
    ctx.strokeRect(b.x, 245, 96, 96);

    ctx.fillStyle = b.label === 'MODBUS' ? '#d97706' : '#0f172a';
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.label, b.x + 48, 302);
  }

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
  group.name = 'WIREN_BOARD_8';

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.42, metalness: 0.04 });
  const sideMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.48, metalness: 0.04 });
  const latchMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.5, metalness: 0.08 });
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.36, metalness: 0.04 });
  const rj45Mat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.85 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.05 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.24, metalness: 0.88 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.88 });
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    roughness: 0.2,
    emissive: new THREE.Color(0x16a34a),
    emissiveIntensity: 1.0,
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
  topDiv.position.set(-0.2, 3.3, -3.8);
  const botDiv = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.4, 1.3), sideMat);
  botDiv.position.set(-0.6, 3.3, 3.85);
  group.add(topDiv, botDiv);

  // DIN-защёлка
  const latch = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.45, 0.34), latchMat);
  latch.position.set(-0.9, 0.52, 4.62);
  group.add(latch);

  // Порты RJ45 Ethernet 1 & 2
  for (const ex of [-2.73, -1.13]) {
    const cage = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.3, 1.26), rj45Mat);
    cage.position.set(ex, 3.25, -3.75);
    const hole = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.85, 0.3), darkMat);
    hole.position.set(ex, 3.35, -4.25);
    group.add(cage, hole);
  }

  // USB-A, USB-C и золотой SMA Wi-Fi
  const usbA = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.2, 1.02), rj45Mat);
  usbA.position.set(-4.54, 3.2, 3.73);
  const usbC = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.8, 0.76), darkMat);
  usbC.position.set(-3.82, 3.0, 3.73);
  const sma = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 1.0, 20), brassMat);
  sma.position.set(-2.88, 3.1, 3.72);
  group.add(usbA, usbC, sma);

  // Зелёные клеммные блоки
  const blocks = [
    { x: -4.28, z: -3.65, w: 1.2 },
    { x: 0.67, z: -3.65, w: 1.14 },
    { x: 1.89, z: -3.65, w: 1.14 },
    { x: 3.11, z: -3.65, w: 1.14 },
    { x: 4.33, z: -3.65, w: 1.14 },
    { x: -1.56, z: 3.65, w: 1.52 },
    { x: 0.36, z: 3.65, w: 1.52 },
    { x: 1.98, z: 3.65, w: 1.52 },
    { x: 3.6, z: 3.65, w: 1.52 },
  ];
  for (const b of blocks) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(b.w, 1.1, 0.92), greenMat);
    m.position.set(b.x, 3.15, b.z);
    m.castShadow = true;
    group.add(m);
  }

  // Все 31 клеммный винт
  const addScrew = (x, z) => {
    const sg = new THREE.Group();
    sg.position.set(x, 3.72, z);
    const well = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.06, 16), darkMat);
    well.position.y = -0.02;
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.09, 16), steelMat);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.035), darkMat);
    slot.position.y = 0.045;
    slot.rotation.y = Math.PI / 5;
    sg.add(well, head, slot);
    group.add(sg);
  };

  const topXs = [
    -4.67, -4.28, -3.89,
    0.3, 0.67, 1.04,
    1.52, 1.89, 2.26,
    2.74, 3.11, 3.48,
    3.96, 4.33, 4.7,
  ];
  const botXs = [
    -2.115, -1.745, -1.375, -1.005,
    -0.195, 0.175, 0.545, 0.915,
    1.425, 1.795, 2.165, 2.535,
    3.045, 3.415, 3.785, 4.155,
  ];
  for (const x of topXs) addScrew(x, -3.7);
  for (const x of botXs) addScrew(x, 3.7);

  // Лицевая накладка
  const facePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(9.96, 4.16),
    new THREE.MeshStandardMaterial({
      map: createWb8FaceTexture(THREE),
      roughness: 0.35,
      metalness: 0.03,
    })
  );
  facePlane.rotation.x = -Math.PI / 2;
  facePlane.position.set(0, D + 0.025, 0);
  group.add(facePlane);

  // Кнопка питания и светодиод
  const pwrBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.1, 18), darkMat);
  pwrBtn.position.set(-3.82, D + 0.04, -1.52);
  const led = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.09, 14), ledMat);
  led.position.set(-3.48, D + 0.04, -1.52);
  group.add(pwrBtn, led);

  return {
    group,
    updateState(state) {
      const isPowered = state?.power !== false;
      ledMat.emissiveIntensity = isPowered ? 1.15 : 0.06;
    },
  };
}
