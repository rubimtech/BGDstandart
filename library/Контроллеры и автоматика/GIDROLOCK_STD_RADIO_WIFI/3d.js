/**
 * Интерактивная 3D-модель контроллера Gidrolock Standard Radio Wi-Fi (53 × 90 × 58 мм)
 */
function createGidrolockFaceTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 420;
  const ctx = canvas.getContext('2d');

  // Глубокий тёмно-синий градиент лицевой накладки
  const grad = ctx.createLinearGradient(0, 0, 512, 420);
  grad.addColorStop(0, '#0f1f33');
  grad.addColorStop(1, '#122b44');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 420);

  // Декоративные дуги радиоволн справа снизу
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
  ctx.lineWidth = 2.5;
  for (const r of [90, 130, 170, 210]) {
    ctx.beginPath();
    ctx.arc(440, 390, r, Math.PI, Math.PI * 1.55);
    ctx.stroke();
  }

  // Логотип Gidrolock
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 46px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Gidrolock', 32, 92);

  // Подписи светодиодов
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '18px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('питание', 324, 136);
  ctx.fillText('авария', 380, 62);
  ctx.fillText('wi-fi', 436, 136);

  // Название модели
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 28px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Standard Radio Wi-Fi', 32, 232);

  // Характеристики
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '20px Arial, sans-serif';
  ctx.fillText('• До 100 проводных датчиков', 32, 286);
  ctx.fillText('• До 21 беспроводных радиодатчиков', 32, 322);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export default function createModel(THREE) {
  const W = 5.3;
  const H = 9.0;
  const D = 5.8;
  const halfH = H / 2; // 4.5
  const group = new THREE.Group();
  group.name = 'GIDROLOCK_STD_RADIO_WIFI';

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.42,
    metalness: 0.04,
  });
  const sideCheekMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.48,
    metalness: 0.04,
  });
  const latchMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.5,
    metalness: 0.08,
  });
  const greenTermMat = new THREE.MeshStandardMaterial({
    color: 0x16a34a,
    roughness: 0.36,
    metalness: 0.04,
  });
  const blueTermMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.36,
    metalness: 0.04,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.55,
    metalness: 0.05,
  });
  const whiteBtnMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.35,
    metalness: 0.03,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.22,
    metalness: 0.88,
  });

  const ledPowerMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    roughness: 0.2,
    emissive: new THREE.Color(0x16a34a),
    emissiveIntensity: 1.0,
  });
  const ledAlarmMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.2,
    emissive: new THREE.Color(0xdc2626),
    emissiveIntensity: 0.1,
  });
  const ledWifiMat = new THREE.MeshStandardMaterial({
    color: 0x3b82f6,
    roughness: 0.2,
    emissive: new THREE.Color(0x2563eb),
    emissiveIntensity: 1.0,
  });

  // Основной ступенчатый корпус DIN
  const shape = new THREE.Shape();
  shape.moveTo(-4.35, 0.22);
  shape.lineTo(-halfH, 1.0);
  shape.lineTo(-halfH, 2.4);
  shape.lineTo(-3.14, 2.4);
  shape.lineTo(-3.14, 4.35);
  shape.lineTo(-2.15, 4.35);
  shape.lineTo(-2.15, D);
  shape.lineTo(2.15, D);
  shape.lineTo(2.15, 4.35);
  shape.lineTo(3.14, 4.35);
  shape.lineTo(3.14, 2.4);
  shape.lineTo(halfH, 2.4);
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

  // Боковые щёчки клеммных карманов
  for (const sx of [-2.54, 2.54]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.3, 9.0), sideCheekMat);
    cheek.position.set(sx, 3.05, 0);
    cheek.castShadow = true;
    group.add(cheek);
  }

  // Защёлка DIN-рейки снизу
  const latch = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.45, 0.34), latchMat);
  latch.position.set(0, 0.52, 4.62);
  group.add(latch);

  // Верхний зелёный 6-клеммный блок + кнопка RESET
  const topGreen = new THREE.Mesh(new THREE.BoxGeometry(3.12, 1.12, 0.82), greenTermMat);
  topGreen.position.set(-0.66, 2.96, -3.69);
  topGreen.castShadow = true;
  group.add(topGreen);

  const btnBase = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.62), whiteBtnMat);
  btnBase.position.set(1.52, 2.61, -3.71);
  const btnCap = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.24, 18), darkMat);
  btnCap.position.set(1.52, 2.92, -3.71);
  group.add(btnBase, btnCap);

  // Нижний синий 4-клеммный блок (датчики)
  const botBlue = new THREE.Mesh(new THREE.BoxGeometry(1.92, 1.12, 0.78), blueTermMat);
  botBlue.position.set(-1.24, 2.96, 3.65);
  botBlue.castShadow = true;
  group.add(botBlue);

  // Нижний зелёный 3-клеммный блок (реле NO/COM/NC)
  const botGreen = new THREE.Mesh(new THREE.BoxGeometry(1.56, 1.12, 0.78), greenTermMat);
  botGreen.position.set(1.41, 2.96, 3.65);
  botGreen.castShadow = true;
  group.add(botGreen);

  // Вспомогательная функция для винта с колодцем и шлицем
  const addScrew = (x, z, r) => {
    const sg = new THREE.Group();
    sg.position.set(x, 3.54, z);
    const well = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.25, r * 1.25, 0.08, 18), darkMat);
    well.position.y = -0.02;
    const head = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.12, 18), steelMat);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(r * 1.3, 0.03, r * 0.26), darkMat);
    slot.position.y = 0.06;
    slot.rotation.y = Math.PI / 4;
    sg.add(well, head, slot);
    group.add(sg);
  };

  for (const x of [-1.96, -1.44, -0.92, -0.4, 0.12, 0.64]) {
    addScrew(x, -3.69, 0.165);
  }
  for (const x of [-1.96, -1.48, -1.0, -0.52]) {
    addScrew(x, 3.65, 0.155);
  }
  for (const x of [0.89, 1.41, 1.93]) {
    addScrew(x, 3.65, 0.165);
  }

  // Тёмно-синяя лицевая панель с шелкографией
  const facePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(4.95, 4.0),
    new THREE.MeshStandardMaterial({
      map: createGidrolockFaceTexture(THREE),
      roughness: 0.38,
      metalness: 0.05,
    })
  );
  facePlane.rotation.x = -Math.PI / 2;
  facePlane.position.set(0, D + 0.025, -0.1);
  group.add(facePlane);

  // 3 светодиода на лицевой панели
  const ledPower = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.09, 16), ledPowerMat);
  ledPower.position.set(0.69, D + 0.04, -1.12);
  const ledAlarm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.09, 16), ledAlarmMat);
  ledAlarm.position.set(1.23, D + 0.04, -1.12);
  const ledWifi = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.09, 16), ledWifiMat);
  ledWifi.position.set(1.77, D + 0.04, -1.12);
  group.add(ledPower, ledAlarm, ledWifi);

  return {
    group,
    updateState(state) {
      const hasPower = state?.power !== false;
      const isFault = Boolean(state?.faultSim);
      ledPowerMat.emissiveIntensity = hasPower ? 1.1 : 0.05;
      ledWifiMat.emissiveIntensity = hasPower ? 1.0 : 0.05;
      ledAlarmMat.emissiveIntensity = hasPower && isFault ? 1.4 : 0.08;
    },
  };
}
