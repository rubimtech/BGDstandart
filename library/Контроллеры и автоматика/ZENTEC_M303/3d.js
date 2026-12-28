/**
 * Интерактивная 3D-модель универсального программируемого контроллера Zentec M303 (72 × 126,5 × 61 мм)
 * С графическим ЖК-дисплеем 45×23 мм и демо-меню.
 */
function createZentecFaceTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 480;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

  ctx.fillStyle = '#1e293b';
  ctx.font = 'italic bold 24px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Programmable logic controller', canvas.width / 2, 52);

  // Метки кнопок слева и справа
  ctx.font = 'bold 28px Arial, sans-serif';
  ctx.fillText('<<', 58, 92);
  ctx.fillText('>>', 58, 178);
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillText('ESC', 58, 265);

  ctx.font = 'bold 28px Arial, sans-serif';
  ctx.fillText('>>', canvas.width - 58, 92);
  ctx.fillText('<<', canvas.width - 58, 178);
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillText('ENT', canvas.width - 58, 265);

  // Логотип Zentec под экраном
  const lx = canvas.width / 2 - 90;
  const ly = 415;
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(lx, ly - 8, 18, Math.PI, 0);
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(lx, ly - 8, 24, Math.PI, 0);
  ctx.stroke();

  ctx.font = 'bold 40px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Zen tec', lx + 34, ly + 4);

  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillStyle = '#475569';
  ctx.fillText('M303', canvas.width - 102, ly + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function drawZentecLcdMenu(canvas, state) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const isPowered = state?.isPowered !== false;
  const mode = state?.displayMode || 'normal';
  const faultSim = Boolean(state?.faultSim);

  if (!isPowered) {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('LCD OFF', w / 2, h / 2 + 6);
    return;
  }

  // Классическая сине-голубая STN-подсветка
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#dbeafe');
  grad.addColorStop(1, '#bfdbfe');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#1e3a8a';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  // Верхняя строка статуса
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(6, 6, w - 12, 34);
  ctx.fillStyle = '#eff6ff';
  ctx.font = 'bold 18px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('ZENTEC M303', 14, 29);
  ctx.textAlign = 'right';
  ctx.fillText(faultSim ? 'ERR!' : 'RUN  18:30', w - 14, 29);

  if (faultSim) {
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(14, 52, w - 28, 128);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('! АВАРИЯ СИСТЕМЫ !', w / 2, 92);
    ctx.font = 'bold 18px monospace';
    ctx.fillText('UI05: ОБРЫВ ДАТЧИКА', w / 2, 128);
    ctx.fillText('Q1..Q8 -> СТОП', w / 2, 160);
  } else if (mode === 'set') {
    const rows = [
      'UI01:  22.5 C   Q1: ON',
      'UI02:  48.0 %   Q2: ON',
      'UI03:  1024 Pa  Q3: OFF',
      'RS485: 9600/8N1 ETH:UP',
    ];
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'left';
    rows.forEach((line, idx) => {
      const y = 66 + idx * 32;
      if (idx === 0) {
        ctx.fillStyle = '#1e3a8a';
        ctx.fillRect(10, y - 22, w - 20, 28);
        ctx.fillStyle = '#eff6ff';
      } else {
        ctx.fillStyle = '#0f172a';
      }
      ctx.fillText(line, 16, y);
    });
  } else if (mode === 'all8') {
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('ТЕСТ ЖК-ЭКРАНА 128x64', w / 2, 74);
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#1e3a8a' : '#60a5fa';
      ctx.fillRect(24 + i * 29, 94, 24, 32);
    }
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 17px monospace';
    ctx.fillText('КНОПКИ: OK   ПОРТЫ: OK', w / 2, 158);
  } else {
    // Главное демо-меню
    const menu = [
      '> 1. Состояние I/O (24)',
      '  2. Реле и выходы Q1-8',
      '  3. Уставки климата',
      '  4. Сеть RS-485 / ETH',
    ];
    ctx.font = 'bold 19px monospace';
    ctx.textAlign = 'left';
    menu.forEach((item, idx) => {
      const y = 66 + idx * 32;
      if (idx === 0) {
        ctx.fillStyle = '#1e3a8a';
        ctx.fillRect(10, y - 22, w - 20, 28);
        ctx.fillStyle = '#eff6ff';
      } else {
        ctx.fillStyle = '#0f172a';
      }
      ctx.fillText(item, 16, y);
    });
  }

  // Нижняя строка подсказки кнопок
  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(6, h - 32, w - 12, 26);
  ctx.fillStyle = '#eff6ff';
  ctx.font = 'bold 15px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('[ESC] Назад', 14, h - 13);
  ctx.textAlign = 'right';
  ctx.fillText('[ENT] Выбор', w - 14, h - 13);
}

export default function createModel(THREE) {
  const W = 7.2;
  const D = 6.1;
  const group = new THREE.Group();
  group.name = 'ZENTEC_M303';

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4, metalness: 0.04 });
  const sideMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.04 });
  const latchMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.5, metalness: 0.08 });
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.38, metalness: 0.04 });
  const termMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.06 });
  const rj45Mat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.24, metalness: 0.85 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.05 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.88 });

  // Основной корпус (106 мм тело, ступеньки 27 / 47 / 61 мм)
  const shape = new THREE.Shape();
  shape.moveTo(-5.15, 0.22);
  shape.lineTo(-5.3, 1.0);
  shape.lineTo(-5.3, 2.7);
  shape.lineTo(-3.75, 2.7);
  shape.lineTo(-3.75, 4.7);
  shape.lineTo(-2.25, 4.7);
  shape.lineTo(-2.25, D);
  shape.lineTo(2.25, D);
  shape.lineTo(2.25, 4.7);
  shape.lineTo(3.75, 4.7);
  shape.lineTo(3.75, 2.7);
  shape.lineTo(5.3, 2.7);
  shape.lineTo(5.3, 1.0);
  shape.lineTo(5.15, 0.22);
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

  // Боковые щёчки и DIN-защёлка
  for (const sx of [-3.49, 3.49]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.6, 10.6), sideMat);
    cheek.position.set(sx, 3.4, 0);
    group.add(cheek);
  }
  const latch = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.45, 0.36), latchMat);
  latch.position.set(0, 0.52, 5.44);
  group.add(latch);

  // Верхний съёмный 10-пиновый блок реле (Q1..Q8)
  const relayBlock = new THREE.Mesh(new THREE.BoxGeometry(5.0, 1.1, 1.025), greenMat);
  relayBlock.position.set(0, 2.55, -5.8125);
  relayBlock.castShadow = true;
  group.add(relayBlock);

  // Гребёнки Universal inputs и Universal I/O pins
  const uiHeader = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.6, 0.55), termMat);
  uiHeader.position.set(0, 4.45, -3.475);
  const uioHeader = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.6, 0.55), termMat);
  uioHeader.position.set(0, 4.45, 3.475);
  group.add(uiHeader, uioHeader);

  // Нижний съёмный 8-пиновый блок (SUPPLY 24V + 2xRS-485) и Ethernet порт
  const botBlock = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.1, 1.025), greenMat);
  botBlock.position.set(-1.12, 2.55, 5.8125);
  botBlock.castShadow = true;
  const ethCage = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.3, 1.15), rj45Mat);
  ethCage.position.set(1.8, 2.5, 5.45);
  const ethHole = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.85, 0.3), darkMat);
  ethHole.position.set(1.8, 2.5, 5.95);
  group.add(botBlock, ethCage, ethHole);

  // Винты и контакты
  const addScrew = (x, y, z, r = 0.115) => {
    const sg = new THREE.Group();
    sg.position.set(x, y, z);
    const well = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.24, r * 1.24, 0.06, 14), darkMat);
    well.position.y = -0.02;
    const head = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.09, 14), steelMat);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(r * 1.4, 0.03, 0.035), darkMat);
    slot.position.y = 0.045;
    slot.rotation.y = Math.PI / 5;
    sg.add(well, head, slot);
    group.add(sg);
  };

  for (let i = 0; i < 10; i++) {
    addScrew(-2.16 + i * 0.48, 3.12, -5.815, 0.135);
  }
  for (let i = 0; i < 13; i++) {
    const px = -2.25 + i * 0.375;
    addScrew(px, 4.77, -3.475, 0.09);
    addScrew(px, 4.77, 3.475, 0.09);
  }
  for (let i = 0; i < 8; i++) {
    addScrew(-2.45 + i * 0.381, 3.12, 5.815, 0.115);
  }

  // Лицевая накладка
  const facePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(6.6, 4.1),
    new THREE.MeshStandardMaterial({
      map: createZentecFaceTexture(THREE),
      roughness: 0.36,
      metalness: 0.03,
    })
  );
  facePlane.rotation.x = -Math.PI / 2;
  facePlane.position.set(0, D + 0.025, 0);
  group.add(facePlane);

  // Рамка ЖК-дисплея 45×23 мм и экран с демо-меню
  const lcdBezel = new THREE.Mesh(new THREE.BoxGeometry(4.74, 0.12, 2.54), darkMat);
  lcdBezel.position.set(0, D + 0.04, -0.35);
  group.add(lcdBezel);

  const lcdCanvas = document.createElement('canvas');
  lcdCanvas.width = 512;
  lcdCanvas.height = 256;
  drawZentecLcdMenu(lcdCanvas, { isPowered: true, displayMode: 'normal', faultSim: false });
  const lcdTex = new THREE.CanvasTexture(lcdCanvas);
  lcdTex.colorSpace = THREE.SRGBColorSpace;
  lcdTex.anisotropy = 8;

  const lcdMat = new THREE.MeshStandardMaterial({
    map: lcdTex,
    roughness: 0.25,
    metalness: 0.04,
    emissive: new THREE.Color(0x93c5fd),
    emissiveMap: lcdTex,
    emissiveIntensity: 0.35,
  });
  const lcdScreen = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 2.3), lcdMat);
  lcdScreen.rotation.x = -Math.PI / 2;
  lcdScreen.position.set(0, D + 0.105, -0.35);
  group.add(lcdScreen);

  // 6 тактовых кнопок навигации
  for (const bx of [-2.88, 2.88]) {
    for (const bz of [-1.15, -0.35, 0.45]) {
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.22, 18), darkMat);
      btn.position.set(bx, D + 0.08, bz);
      group.add(btn);
    }
  }

  let prevKey = '';
  return {
    group,
    updateState(state) {
      const key = `${state?.isPowered !== false}-${state?.displayMode || 'normal'}-${Boolean(state?.faultSim)}`;
      if (key === prevKey) return;
      prevKey = key;
      drawZentecLcdMenu(lcdCanvas, state);
      lcdTex.needsUpdate = true;
      lcdMat.emissiveIntensity = state?.isPowered !== false ? 0.38 : 0.0;
    },
  };
}
