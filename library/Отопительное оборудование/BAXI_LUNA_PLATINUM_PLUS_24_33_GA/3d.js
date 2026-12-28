/**
 * 3D-модель настенного газового конденсационного котла BAXI LUNA PLATINUM+ 24–33 GA (Three.js)
 * Габариты корпуса: 450 × 763 × 345 мм (масштаб 1 ед. = 10 мм)
 * Система координат RuBIM: X [-22.5..22.5], Y [0..34.5] (от стены вперёд), Z [-38.15 (верх)..+38.15 (низ)]
 */
function drawBoilerLcd(canvas, isPowered, isFault) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = isPowered ? '#334155' : '#1e293b';
  ctx.fillRect(0, 0, w, h);

  if (!isPowered) {
    ctx.fillStyle = '#475569';
    ctx.font = 'bold 26px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('STANDBY', w / 2, h / 2);
    return;
  }

  // Подсветка ЖК-матрицы ThinkSystem/Siemens LMS
  ctx.fillStyle = isFault ? '#451a1a' : '#dbe7e4';
  ctx.fillRect(10, 10, w - 20, h - 20);

  ctx.fillStyle = isFault ? '#fecaca' : '#0f172a';
  ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(isFault ? 'ERR E119' : 'AUTO  OK', 26, 46);

  ctx.font = '900 72px "Segoe UI", Arial, sans-serif';
  ctx.fillText(isFault ? '0.4 bar' : '58 °C', 26, 134);

  ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = isFault ? '#fca5a5' : '#334155';
  ctx.fillText('ГВС: 45 °C   1.5 bar', 26, 186);

  // Значок пламени горелки
  if (!isFault) {
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.moveTo(w - 58, 138);
    ctx.quadraticCurveTo(w - 32, 105, w - 56, 72);
    ctx.quadraticCurveTo(w - 76, 108, w - 58, 138);
    ctx.fill();
  }
}

function createBaxiFasciaTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 300;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#d4d7dd';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Тонкая серебристая рамка
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);

  // Логотип модели на правом крыле панели
  ctx.fillStyle = '#64748b';
  ctx.font = '700 28px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('PLATINUM+', 735, 162);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createBaxiBadgeTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);

  ctx.fillStyle = '#475569';
  ctx.font = '900 84px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('BAXI', canvas.width / 2, canvas.height / 2 + 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export default function createModel(THREE) {
  const W = 45.0; // 450 мм
  const H = 76.3; // 763 мм
  const D = 34.5; // 345 мм

  const deviceGroup = new THREE.Group();
  deviceGroup.name = 'BAXI_LUNA_PLATINUM_PLUS_24_33_GA';

  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.34,
    metalness: 0.04,
  });

  const doorWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.28,
    metalness: 0.05,
  });

  const trimSeamMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    roughness: 0.45,
    metalness: 0.08,
  });

  const silverFasciaMat = new THREE.MeshStandardMaterial({
    color: 0xd4d7dd,
    roughness: 0.32,
    metalness: 0.25,
  });

  const lightBezelMat = new THREE.MeshStandardMaterial({
    color: 0xeff2f6,
    roughness: 0.3,
    metalness: 0.08,
  });

  const darkCharcoalMat = new THREE.MeshStandardMaterial({
    color: 0x1e2024,
    roughness: 0.48,
    metalness: 0.1,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.28,
    metalness: 0.85,
  });

  const pipeGreyMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.42,
    metalness: 0.15,
  });

  // 1. Основной корпус котла (боковая стенка по глубине Y: 0 .. 32.8 см)
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(W, 32.8, H), whiteMat);
  chassis.position.set(0, 16.4, 0);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  deviceGroup.add(chassis);

  // Лицевая дверь-кожух (Y: 32.8 .. 34.5 см)
  const frontDoor = new THREE.Mesh(new THREE.BoxGeometry(W - 0.3, 1.7, H - 0.2), doorWhiteMat);
  frontDoor.position.set(0, 33.65, 0);
  frontDoor.castShadow = true;
  frontDoor.receiveShadow = true;
  deviceGroup.add(frontDoor);

  // Фирменные вертикальные декоративные пазы передней двери
  [-15.2, 15.2].forEach((sx) => {
    const lineGroove = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 54.0), trimSeamMat);
    lineGroove.position.set(sx, 34.48, -6.5);
    deviceGroup.add(lineGroove);
  });

  // Шильдик BAXI над панелью управления
  const badgeGeo = new THREE.BoxGeometry(5.6, 0.25, 1.7);
  const badgeMesh = new THREE.Mesh(badgeGeo, silverFasciaMat);
  badgeMesh.position.set(0, 34.62, 17.6);
  deviceGroup.add(badgeMesh);

  const badgeTex = createBaxiBadgeTexture(THREE);
  const badgePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(5.4, 1.55),
    new THREE.MeshStandardMaterial({ map: badgeTex, roughness: 0.28, metalness: 0.3 })
  );
  badgePlane.rotation.x = -Math.PI / 2;
  badgePlane.position.set(0, 34.76, 17.6);
  deviceGroup.add(badgePlane);

  // 2. Нижняя панель управления LUNA PLATINUM+
  // Широкая серебристая вставка (Y: 34.3 .. 35.1)
  const fasciaBox = new THREE.Mesh(new THREE.BoxGeometry(27.6, 0.8, 7.6), silverFasciaMat);
  fasciaBox.position.set(0, 34.7, 24.4);
  fasciaBox.castShadow = true;
  deviceGroup.add(fasciaBox);

  const fasciaTex = createBaxiFasciaTexture(THREE);
  const fasciaPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(27.4, 7.4),
    new THREE.MeshStandardMaterial({ map: fasciaTex, roughness: 0.32, metalness: 0.2 })
  );
  fasciaPlane.rotation.x = -Math.PI / 2;
  fasciaPlane.position.set(0, 35.12, 24.4);
  deviceGroup.add(fasciaPlane);

  // Центральная белая трапециевидная рамка съёмного модуля управления
  const consolePocket = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.9, 8.2), lightBezelMat);
  consolePocket.position.set(0, 35.0, 24.6);
  consolePocket.castShadow = true;
  deviceGroup.add(consolePocket);

  // ЖК-дисплей контроллера
  const lcdCanvas = document.createElement('canvas');
  lcdCanvas.width = 512;
  lcdCanvas.height = 240;
  drawBoilerLcd(lcdCanvas, true, false);
  const lcdTex = new THREE.CanvasTexture(lcdCanvas);
  lcdTex.colorSpace = THREE.SRGBColorSpace;
  lcdTex.anisotropy = 8;

  const lcdMat = new THREE.MeshStandardMaterial({
    map: lcdTex,
    roughness: 0.16,
    metalness: 0.08,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: lcdTex,
    emissiveIntensity: 0.28,
  });
  const lcdPlane = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 3.6), lcdMat);
  lcdPlane.rotation.x = -Math.PI / 2;
  lcdPlane.position.set(0, 35.48, 22.8);
  deviceGroup.add(lcdPlane);

  // Поворотный регулятор (энкодер) и 2 кнопки по бокам
  const dialKnob = new THREE.Mesh(
    new THREE.CylinderGeometry(1.18, 1.24, 1.2, 24),
    lightBezelMat
  );
  dialKnob.position.set(0, 35.8, 26.6);
  dialKnob.castShadow = true;
  deviceGroup.add(dialKnob);

  [-2.35, 2.35].forEach((bx) => {
    const sideBtn = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.55, 0.72), silverFasciaMat);
    sideBtn.position.set(bx, 35.48, 26.6);
    deviceGroup.add(sideBtn);
  });

  // 3. Верхний коаксиальный дымоход Ø60/100 (центр X=0, Y=120 мм, Z=-381.5 мм)
  const flueBase = new THREE.Mesh(
    new THREE.CylinderGeometry(6.2, 6.2, 0.8, 24),
    lightBezelMat
  );
  flueBase.rotation.x = Math.PI / 2;
  flueBase.position.set(0, 12.0, -H / 2 - 0.4);
  deviceGroup.add(flueBase);

  const flueOuter = new THREE.Mesh(
    new THREE.CylinderGeometry(5.0, 5.0, 4.0, 24),
    lightBezelMat
  );
  flueOuter.rotation.x = Math.PI / 2;
  flueOuter.position.set(0, 12.0, -H / 2 - 2.0);
  flueOuter.castShadow = true;
  deviceGroup.add(flueOuter);

  const flueInner = new THREE.Mesh(
    new THREE.CylinderGeometry(3.0, 3.0, 4.6, 24),
    darkCharcoalMat
  );
  flueInner.rotation.x = Math.PI / 2;
  flueInner.position.set(0, 12.0, -H / 2 - 2.3);
  deviceGroup.add(flueInner);

  // Измерительные штуцеры на фланце дымохода (+X сторона)
  [-1.3, 1.3].forEach((dzPort) => {
    const portKnob = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.65, 1.4, 12),
      lightBezelMat
    );
    portKnob.rotation.x = Math.PI / 2;
    portKnob.position.set(4.8, 12.0 + dzPort, -H / 2 - 1.3);
    deviceGroup.add(portKnob);
  });

  // Верхний сапун / кабельный ввод (левая верхняя кромка)
  const topCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.65, 0.65, 1.5, 12),
    darkCharcoalMat
  );
  topCap.rotation.x = Math.PI / 2;
  topCap.position.set(-12.5, 11.5, -H / 2 - 0.75);
  deviceGroup.add(topCap);

  // 4. Нижняя группа гидравлических, газовых и конденсатного подключений (чертёж CG_2210)
  // A: Слив конденсата Ø22 (x = -183.5 мм, y = 168.5 мм)
  const pipeA = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 3.0, 16), pipeGreyMat);
  pipeA.rotation.x = Math.PI / 2;
  pipeA.position.set(-18.35, 16.85, H / 2 + 1.5);
  deviceGroup.add(pipeA);

  // Резьбовые штуцеры B, C, D, E, F
  const bottomPipes = [
    { x: -13.0, y: 13.0, r: 1.32, nutR: 1.8, len: 3.2 }, // B: Подача отопления G 3/4"
    { x: -6.5, y: 13.0, r: 1.05, nutR: 1.5, len: 3.0 },  // C: Выход ГВС G 1/2"
    { x: 0.0, y: 17.9, r: 1.32, nutR: 1.8, len: 3.4 },   // D: Газ G 3/4"
    { x: 6.5, y: 13.0, r: 1.05, nutR: 1.5, len: 3.0 },   // E: Вход ХВС G 1/2"
    { x: 13.0, y: 13.0, r: 1.32, nutR: 1.8, len: 3.2 },  // F: Обратка отопления G 3/4"
  ];

  bottomPipes.forEach((p) => {
    const nut = new THREE.Mesh(
      new THREE.CylinderGeometry(p.nutR, p.nutR, 1.0, 6),
      brassMat
    );
    nut.rotation.x = Math.PI / 2;
    nut.position.set(p.x, p.y, H / 2 + 0.5);
    deviceGroup.add(nut);

    const stub = new THREE.Mesh(
      new THREE.CylinderGeometry(p.r, p.r, p.len, 16),
      brassMat
    );
    stub.rotation.x = Math.PI / 2;
    stub.position.set(p.x, p.y, H / 2 + p.len * 0.5);
    deviceGroup.add(stub);
  });

  // 5. Размерные линии для 3D-просмотрщика (450 × 763 × 345 мм)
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
    cx.strokeStyle = '#0284c7';
    cx.lineWidth = 3;
    cx.stroke();
    cx.fillStyle = '#0369a1';
    cx.font = 'bold 26px "Segoe UI", Arial, sans-serif';
    cx.textAlign = 'center';
    cx.fillText(text, 128, 41);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
    sprite.scale.set(9.0, 2.25, 1);
    return sprite;
  };

  const dimMat = new THREE.LineBasicMaterial({ color: 0x0284c7 });
  const lblW = createDimLabel('450 мм');
  lblW.position.set(0, 1.5, H / 2 + 6.5);
  dimensionsGroup.add(lblW);
  dimensionsGroup.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-W / 2, 0.5, H / 2 + 4.5),
        new THREE.Vector3(W / 2, 0.5, H / 2 + 4.5),
      ]),
      dimMat
    )
  );

  const lblH = createDimLabel('763 мм');
  lblH.position.set(W / 2 + 7.5, 0.5, 0);
  dimensionsGroup.add(lblH);
  dimensionsGroup.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(W / 2 + 4.5, 0.5, -H / 2),
        new THREE.Vector3(W / 2 + 4.5, 0.5, H / 2),
      ]),
      dimMat
    )
  );

  const lblD = createDimLabel('345 мм');
  lblD.position.set(W / 2 + 7.5, D / 2, -H / 2 - 2);
  dimensionsGroup.add(lblD);
  dimensionsGroup.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(W / 2 + 4.5, 0, -H / 2),
        new THREE.Vector3(W / 2 + 4.5, D, -H / 2),
      ]),
      dimMat
    )
  );

  return {
    group: deviceGroup,
    dimensionsGroup,
    updateState(state) {
      const isPowered = state.isPowered !== undefined ? state.isPowered : true;
      const isFault = Boolean(state.fault);
      drawBoilerLcd(lcdCanvas, isPowered, isFault);
      lcdTex.needsUpdate = true;
    },
  };
}
