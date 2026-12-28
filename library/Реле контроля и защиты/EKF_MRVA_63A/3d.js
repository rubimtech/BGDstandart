/**
 * 3D-модель реле напряжения и тока EKF MRVA 63A (Three.js)
 * Габариты: 89 × 85 × 67,5 мм (масштаб 1 ед. = 10 мм)
 */
function drawSevenSegmentDigit(ctx, x, y, w, h, char, color = '#ffffff') {
  const segMap = {
    '0': [1, 1, 1, 1, 1, 1, 0],
    '1': [0, 1, 1, 0, 0, 0, 0],
    '2': [1, 1, 0, 1, 1, 0, 1],
    '3': [1, 1, 1, 1, 0, 0, 1],
    '4': [0, 1, 1, 0, 0, 1, 1],
    '5': [1, 0, 1, 1, 0, 1, 1],
    '6': [1, 0, 1, 1, 1, 1, 1],
    '7': [1, 1, 1, 0, 0, 0, 0],
    '8': [1, 1, 1, 1, 1, 1, 1],
    '9': [1, 1, 1, 1, 0, 1, 1],
    '-': [0, 0, 0, 0, 0, 0, 1],
    'E': [1, 0, 0, 1, 1, 1, 1],
    'r': [0, 0, 0, 0, 1, 0, 1],
    ' ': [0, 0, 0, 0, 0, 0, 0]
  };

  const segments = segMap[char] || segMap[' '];
  const t = Math.max(3, w * 0.16);
  const halfH = h / 2;
  const skew = -w * 0.08;

  const drawSeg = (x1, y1, x2, y2, active) => {
    ctx.save();
    ctx.transform(1, 0, skew / h, 1, x, y);
    ctx.fillStyle = active ? color : 'rgba(255, 255, 255, 0.07)';
    ctx.beginPath();
    if (Math.abs(y1 - y2) < 1) {
      ctx.moveTo(x1 + t * 0.5, y1);
      ctx.lineTo(x1 + t, y1 - t * 0.5);
      ctx.lineTo(x2 - t, y1 - t * 0.5);
      ctx.lineTo(x2 - t * 0.5, y1);
      ctx.lineTo(x2 - t, y1 + t * 0.5);
      ctx.lineTo(x1 + t, y1 + t * 0.5);
    } else {
      ctx.moveTo(x1, y1 + t * 0.5);
      ctx.lineTo(x1 + t * 0.5, y1 + t);
      ctx.lineTo(x1 + t * 0.5, y2 - t);
      ctx.lineTo(x1, y2 - t * 0.5);
      ctx.lineTo(x1 - t * 0.5, y2 - t);
      ctx.lineTo(x1 - t * 0.5, y1 + t);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  drawSeg(2, 2, w - 2, 2, segments[0]);
  drawSeg(w - 2, 2, w - 2, halfH, segments[1]);
  drawSeg(w - 2, halfH, w - 2, h - 2, segments[2]);
  drawSeg(2, h - 2, w - 2, h - 2, segments[3]);
  drawSeg(2, halfH, 2, h - 2, segments[4]);
  drawSeg(2, 2, 2, halfH, segments[5]);
  drawSeg(2, halfH, w - 2, halfH, segments[6]);
}

function createEkfFaceplateTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 520;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f4f6f8';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const lx = 105;
  const ly = 26;
  ctx.fillStyle = '#d9262e';
  ctx.fillRect(lx, ly, 42, 42);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(lx + 9, ly + 33);
  ctx.lineTo(lx + 9, ly + 9);
  ctx.moveTo(lx + 9, ly + 33);
  ctx.lineTo(lx + 22, ly + 9);
  ctx.moveTo(lx + 9, ly + 33);
  ctx.lineTo(lx + 33, ly + 17);
  ctx.moveTo(lx + 9, ly + 33);
  ctx.lineTo(lx + 35, ly + 30);
  ctx.stroke();

  ctx.fillStyle = '#334155';
  ctx.font = '900 34px "Segoe UI", Arial, sans-serif';
  ctx.fillText('EKF', lx + 52, ly + 33);

  ctx.fillStyle = '#475569';
  ctx.font = '800 22px "Segoe UI", Arial, sans-serif';
  ctx.fillText('MRVA 63A', lx, 492);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createEkfTerminalMarkingTexture(THREE, isTop) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3;
  for (let i = 1; i <= 3; i++) {
    const x = (canvas.width / 4) * i;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }

  const labels = isTop
    ? ['N', 'L1 OUT', 'L2', 'L3']
    : ['N', 'L1 IN', 'L2', 'L3'];
  const hasArrow = [false, true, true, true];

  ctx.fillStyle = '#334155';
  ctx.font = 'bold 42px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';

  labels.forEach((lbl, idx) => {
    const cx = (canvas.width / 4) * (idx + 0.5);
    const ty = isTop ? 205 : 85;
    ctx.fillText(lbl, cx, ty);

    if (hasArrow[idx]) {
      const ax = cx + 82;
      const ay = isTop ? 105 : 162;
      ctx.strokeStyle = '#334155';
      ctx.fillStyle = '#334155';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(ax, ay + 24);
      ctx.lineTo(ax, ay - 16);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(ax, ay - 26);
      ctx.lineTo(ax - 11, ay - 8);
      ctx.lineTo(ax + 11, ay - 8);
      ctx.closePath();
      ctx.fill();
    }
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function drawMrvaLcd(canvas, telemetry, isPowered, mode) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = isPowered ? '#141518' : '#23252a';
  ctx.fillRect(0, 0, w, h);

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, 'rgba(255,255,255,0.06)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.0)');
  grad.addColorStop(1, 'rgba(255,255,255,0.03)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  if (!isPowered) return;

  const phases = [
    { name: 'L1', v: telemetry.v1, a: telemetry.a1, x: 32 },
    { name: 'L2', v: telemetry.v2, a: telemetry.a2, x: 238 },
    { name: 'L3', v: telemetry.v3, a: telemetry.a3, x: 444 }
  ];

  phases.forEach((p, idx) => {
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(p.x + 12, 54);
    ctx.lineTo(p.x + 26, 54);
    ctx.quadraticCurveTo(p.x + 34, 54, p.x + 37, 34);
    ctx.quadraticCurveTo(p.x + 40, 54, p.x + 48, 54);
    ctx.lineTo(p.x + 60, 54);
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
    ctx.fillText(p.name, p.x + 70, 56);

    if (idx === 2 && mode === 'set') {
      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 21px "Segoe UI", Arial, sans-serif';
      ctx.fillText('SET', p.x + 112, 56);
    }

    const vStr = String(Math.round(p.v)).padStart(3, ' ');
    for (let d = 0; d < 3; d++) {
      drawSevenSegmentDigit(ctx, p.x + d * 46, 78, 38, 74, vStr[d], '#ffffff');
    }

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'italic bold 28px "Segoe UI", Arial, sans-serif';
    ctx.fillText('V', p.x + 144, 150);

    if (idx === 2) {
      ctx.fillStyle = telemetry.relayClosed ? '#e2e8f0' : '#ef4444';
      ctx.font = 'bold 22px "Segoe UI", Arial, sans-serif';
      ctx.fillText('S', p.x + 147, 206);
    }

    const aFixed = p.a.toFixed(1).padStart(4, ' ');
    drawSevenSegmentDigit(ctx, p.x, 180, 38, 74, aFixed[0], '#ffffff');
    drawSevenSegmentDigit(ctx, p.x + 46, 180, 38, 74, aFixed[1], '#ffffff');

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(p.x + 88, 249, 4.5, 0, Math.PI * 2);
    ctx.fill();

    drawSevenSegmentDigit(ctx, p.x + 96, 180, 38, 74, aFixed[3], '#ffffff');

    ctx.fillStyle = '#ef4444';
    ctx.font = 'italic bold 28px "Segoe UI", Arial, sans-serif';
    ctx.fillText('A', p.x + 144, 252);
  });
}

export default function createModel(THREE) {
  const W = 8.9;
  const L = 8.5;
  const halfL = L / 2;

  const deviceGroup = new THREE.Group();
  deviceGroup.name = 'EKF_MRVA_63A';

  const whiteBodyMat = new THREE.MeshStandardMaterial({
    color: 0xf4f6f8,
    roughness: 0.36,
    metalness: 0.04
  });

  const seamMat = new THREE.MeshStandardMaterial({
    color: 0xb0b7c3,
    roughness: 0.5
  });

  const darkCharcoalMat = new THREE.MeshStandardMaterial({
    color: 0x1e2024,
    roughness: 0.5
  });

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.24,
    metalness: 0.88
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.3,
    metalness: 0.82
  });

  // 1. Профиль боковой проекции
  const profile = new THREE.Shape();
  profile.moveTo(-halfL + 0.14, 0.22);
  profile.lineTo(-halfL, 1.15);
  profile.lineTo(-halfL, 5.15);
  profile.lineTo(-2.25, 5.25);
  profile.lineTo(-2.25, 6.68);
  profile.lineTo(-2.12, 6.75);
  profile.lineTo(2.12, 6.75);
  profile.lineTo(2.25, 6.68);
  profile.lineTo(2.25, 5.25);
  profile.lineTo(halfL, 5.15);
  profile.lineTo(halfL, 1.15);
  profile.lineTo(halfL - 0.14, 0.22);
  profile.lineTo(1.75, 0.22);
  profile.lineTo(1.75, 0.85);
  profile.lineTo(-1.75, 0.85);
  profile.lineTo(-1.75, 0.22);
  profile.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(profile, {
    steps: 1,
    depth: W,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2
  });
  bodyGeo.rotateY(Math.PI / 2);
  bodyGeo.translate(-W / 2, 0, 0);

  const bodyMesh = new THREE.Mesh(bodyGeo, whiteBodyMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  deviceGroup.add(bodyMesh);

  // Перегородки 4 клеммных ячеек
  for (let i = 1; i <= 3; i++) {
    const xPos = -W / 2 + (W / 4) * i;
    const topSep = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.25, 2.0), seamMat);
    topSep.position.set(xPos, 4.6, -3.25);
    deviceGroup.add(topSep);

    const botSep = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.25, 2.0), seamMat);
    botSep.position.set(xPos, 4.6, 3.25);
    deviceGroup.add(botSep);
  }

  // Вентиляционные прорези
  [-2.2, 0, 2.2].forEach((vx) => {
    [-0.12, 0, 0.12].forEach((vz) => {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.04), darkCharcoalMat);
      vent.position.set(vx, 6.1, -2.26 + vz * 0.2);
      deviceGroup.add(vent);
    });
  });

  // Защелки DIN-рейки
  [-2.35, 2.35].forEach((lx) => {
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.2, 0.52), whiteBodyMat);
    latch.position.set(lx, 0.12, halfL + 0.16);
    latch.castShadow = true;
    deviceGroup.add(latch);

    const latchSlot = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.2), seamMat);
    latchSlot.position.set(lx, 0.12, halfL + 0.24);
    deviceGroup.add(latchSlot);
  });

  // 2. Лицевая панель
  const faceTex = createEkfFaceplateTexture(THREE);
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    roughness: 0.35,
    metalness: 0.04
  });
  const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.08, 4.44), faceMat);
  facePlane.rotation.x = -Math.PI / 2;
  facePlane.position.set(0, 6.782, 0);
  deviceGroup.add(facePlane);

  // 3. ЖК-дисплей
  const lcdCanvas = document.createElement('canvas');
  lcdCanvas.width = 640;
  lcdCanvas.height = 330;
  const defaultTelemetry = {
    v1: 230, v2: 230, v3: 230,
    a1: 16.0, a2: 16.0, a3: 16.0,
    relayClosed: true
  };
  drawMrvaLcd(lcdCanvas, defaultTelemetry, true, 'normal');

  const lcdTexture = new THREE.CanvasTexture(lcdCanvas);
  lcdTexture.colorSpace = THREE.SRGBColorSpace;
  lcdTexture.anisotropy = 8;

  const lcdMat = new THREE.MeshStandardMaterial({
    map: lcdTexture,
    roughness: 0.14,
    metalness: 0.1,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: lcdTexture,
    emissiveIntensity: 0.55
  });

  const lcdMesh = new THREE.Mesh(new THREE.PlaneGeometry(6.05, 3.36), lcdMat);
  lcdMesh.rotation.x = -Math.PI / 2;
  lcdMesh.position.set(-0.32, 6.792, 0.08);
  deviceGroup.add(lcdMesh);

  // 4. Кнопки управления
  const btnGroup = new THREE.Group();
  const btnFrame = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.06, 3.36), seamMat);
  btnFrame.position.set(3.48, 6.786, 0.08);
  btnGroup.add(btnFrame);

  const btnSymbols = ['▲', '▼', 'M', '⏻'];
  btnSymbols.forEach((sym, idx) => {
    const bz = -1.12 + idx * 0.8;
    const bc = document.createElement('canvas');
    bc.width = 128;
    bc.height = 128;
    const bx = bc.getContext('2d');
    bx.fillStyle = '#ef4444';
    bx.fillRect(0, 0, 128, 128);
    bx.fillStyle = '#ffffff';
    bx.font = 'bold 58px "Segoe UI", Arial, sans-serif';
    bx.textAlign = 'center';
    bx.textBaseline = 'middle';
    bx.fillText(sym, 64, 68);

    const bTex = new THREE.CanvasTexture(bc);
    bTex.colorSpace = THREE.SRGBColorSpace;
    const bMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.16, 0.60),
      new THREE.MeshStandardMaterial({ map: bTex, roughness: 0.32 })
    );
    bMesh.position.set(3.48, 6.84, bz);
    bMesh.castShadow = true;
    btnGroup.add(bMesh);
  });
  deviceGroup.add(btnGroup);

  // 5. Маркировка и силовые клеммы
  const topMarkTex = createEkfTerminalMarkingTexture(THREE, true);
  const topMarkPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(W - 0.1, 1.92),
    new THREE.MeshStandardMaterial({ map: topMarkTex, roughness: 0.4 })
  );
  topMarkPlane.rotation.x = -Math.PI / 2;
  topMarkPlane.position.set(0, 5.21, -3.22);
  deviceGroup.add(topMarkPlane);

  const botMarkTex = createEkfTerminalMarkingTexture(THREE, false);
  const botMarkPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(W - 0.1, 1.92),
    new THREE.MeshStandardMaterial({ map: botMarkTex, roughness: 0.4 })
  );
  botMarkPlane.rotation.x = -Math.PI / 2;
  botMarkPlane.position.set(0, 5.21, 3.22);
  deviceGroup.add(botMarkPlane);

  const createScrew = () => {
    const g = new THREE.Group();
    const well = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.08, 24), darkCharcoalMat);
    g.add(well);

    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.12, 24), steelMat);
    head.position.y = 0.02;
    g.add(head);

    const s1 = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.14, 0.08), darkCharcoalMat);
    s1.position.y = 0.03;
    s1.rotation.y = 0.45;
    g.add(s1);

    const s2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.44), darkCharcoalMat);
    s2.position.y = 0.03;
    s2.rotation.y = 0.45;
    g.add(s2);

    return g;
  };

  for (let col = 0; col < 4; col++) {
    const cx = -W / 2 + (W / 4) * (col + 0.5);

    const topScrew = createScrew();
    topScrew.position.set(cx, 5.22, -3.45);
    deviceGroup.add(topScrew);

    const botScrew = createScrew();
    botScrew.position.set(cx, 5.22, 3.45);
    deviceGroup.add(botScrew);

    [-halfL + 0.04, halfL - 0.04].forEach((tz) => {
      const portRecess = new THREE.Mesh(
        new THREE.BoxGeometry(1.18, 1.25, 0.16),
        darkCharcoalMat
      );
      portRecess.position.set(cx, 2.75, tz);
      deviceGroup.add(portRecess);

      const brassClamp = new THREE.Mesh(
        new THREE.BoxGeometry(1.02, 0.88, 0.12),
        brassMat
      );
      brassClamp.position.set(cx, 2.65, tz * 0.985);
      deviceGroup.add(brassClamp);
    });
  }

  // 6. 3D размерные линии (89 × 85 × 45 × 67,5 мм)
  const dimensionsGroup = new THREE.Group();
  dimensionsGroup.visible = false;

  const createDimLabel = (text) => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const cx = c.getContext('2d');
    cx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    cx.beginPath();
    cx.roundRect(10, 8, 236, 48, 12);
    cx.fill();
    cx.strokeStyle = '#d9262e';
    cx.lineWidth = 3;
    cx.stroke();

    cx.fillStyle = '#991b1b';
    cx.font = 'bold 26px "Segoe UI", Arial, sans-serif';
    cx.textAlign = 'center';
    cx.fillText(text, 128, 41);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
    sprite.scale.set(2.2, 0.55, 1);
    return sprite;
  };

  const dimMat = new THREE.LineBasicMaterial({ color: 0xd9262e });
  const halfW = W / 2;

  const wPts = [
    new THREE.Vector3(-halfW, 0.1, halfL + 0.5),
    new THREE.Vector3(-halfW, 0.1, halfL + 1.3),
    new THREE.Vector3(-halfW, 0.1, halfL + 1.1),
    new THREE.Vector3(halfW, 0.1, halfL + 1.1),
    new THREE.Vector3(halfW, 0.1, halfL + 1.3),
    new THREE.Vector3(halfW, 0.1, halfL + 0.5)
  ];
  dimensionsGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(wPts), dimMat));
  const lbl89 = createDimLabel('89 мм');
  lbl89.position.set(0, 0.45, halfL + 1.1);
  dimensionsGroup.add(lbl89);

  const h85Pts = [
    new THREE.Vector3(halfW + 0.3, 0.1, -halfL),
    new THREE.Vector3(halfW + 1.2, 0.1, -halfL),
    new THREE.Vector3(halfW + 1.0, 0.1, -halfL),
    new THREE.Vector3(halfW + 1.0, 0.1, halfL),
    new THREE.Vector3(halfW + 1.2, 0.1, halfL),
    new THREE.Vector3(halfW + 0.3, 0.1, halfL)
  ];
  dimensionsGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(h85Pts), dimMat));
  const lbl85 = createDimLabel('85 мм');
  lbl85.position.set(halfW + 1.25, 0.45, 0);
  dimensionsGroup.add(lbl85);

  const h45Pts = [
    new THREE.Vector3(-halfW - 0.2, 6.75, -2.25),
    new THREE.Vector3(-halfW - 1.0, 6.75, -2.25),
    new THREE.Vector3(-halfW - 0.8, 6.75, -2.25),
    new THREE.Vector3(-halfW - 0.8, 6.75, 2.25),
    new THREE.Vector3(-halfW - 1.0, 6.75, 2.25),
    new THREE.Vector3(-halfW - 0.2, 6.75, 2.25)
  ];
  dimensionsGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(h45Pts), dimMat));
  const lbl45 = createDimLabel('45 мм');
  lbl45.position.set(-halfW - 1.05, 7.05, 0);
  dimensionsGroup.add(lbl45);

  const d67Pts = [
    new THREE.Vector3(halfW + 0.3, 0, -2.25),
    new THREE.Vector3(halfW + 1.2, 0, -2.25),
    new THREE.Vector3(halfW + 1.0, 0, -2.25),
    new THREE.Vector3(halfW + 1.0, 6.75, -2.25),
    new THREE.Vector3(halfW + 1.2, 6.75, -2.25),
    new THREE.Vector3(halfW + 0.3, 6.75, -2.25)
  ];
  dimensionsGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(d67Pts), dimMat));
  const lbl67 = createDimLabel('67,5 мм');
  lbl67.position.set(halfW + 1.3, 3.38, -2.25);
  dimensionsGroup.add(lbl67);

  return {
    group: deviceGroup,
    dimensionsGroup,
    updateState(state) {
      const telemetry = state.telemetry || defaultTelemetry;
      const isPowered = state.isPowered !== undefined ? state.isPowered : true;
      const mode = state.displayMode || 'normal';
      drawMrvaLcd(lcdCanvas, telemetry, isPowered, mode);
      lcdTexture.needsUpdate = true;
    }
  };
}
