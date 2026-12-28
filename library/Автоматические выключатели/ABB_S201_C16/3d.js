/**
 * 3D-модель автоматического выключателя ABB S201 C16 (1P, 17.5 × 85 × 69 мм)
 */
function createAbbFaceTexture(THREE, isOn) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 640;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f4f6f8';
  ctx.fillRect(0, 0, 256, 640);

  // Логотип ABB
  ctx.fillStyle = '#dc2626';
  ctx.font = '900 48px "Segoe UI", Arial, sans-serif';
  ctx.fillText('ABB', 24, 66);

  ctx.fillStyle = '#334155';
  ctx.font = 'bold 28px "Segoe UI", Arial, sans-serif';
  ctx.fillText('S201', 24, 110);

  ctx.fillStyle = '#0f172a';
  ctx.font = '900 36px "Segoe UI", Arial, sans-serif';
  ctx.fillText('C16', 24, 160);

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 180, 96, 36);
  ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
  ctx.fillText('6000', 40, 207);

  ctx.fillStyle = '#475569';
  ctx.font = '20px "Segoe UI", Arial, sans-serif';
  ctx.fillText('~230/400V', 135, 62);

  // Индикатор положения контактов
  ctx.fillStyle = isOn ? '#dc2626' : '#16a34a';
  ctx.fillRect(92, 248, 72, 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(isOn ? 'I-ON' : 'O-OFF', 128, 272);

  // Поле маркировки
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(22, 520, 212, 86);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2;
  ctx.strokeRect(22, 520, 212, 86);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export default function createModel(THREE) {
  const W = 1.75;
  const L = 8.5;
  const halfL = L / 2;
  const group = new THREE.Group();
  group.name = 'ABB_S201_C16';

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.35, metalness: 0.04 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.88 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.3, metalness: 0.82 });

  const profile = new THREE.Shape();
  profile.moveTo(-halfL + 0.14, 0.22);
  profile.lineTo(-halfL, 1.1);
  profile.lineTo(-halfL, 4.95);
  profile.lineTo(-2.25, 5.15);
  profile.lineTo(-2.25, 6.82);
  profile.lineTo(-2.12, 6.9);
  profile.lineTo(2.12, 6.9);
  profile.lineTo(2.25, 6.82);
  profile.lineTo(2.25, 5.15);
  profile.lineTo(halfL, 4.95);
  profile.lineTo(halfL, 1.1);
  profile.lineTo(halfL - 0.14, 0.22);
  profile.lineTo(1.75, 0.22);
  profile.lineTo(1.75, 0.85);
  profile.lineTo(-1.75, 0.85);
  profile.lineTo(-1.75, 0.22);
  profile.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(profile, {
    steps: 1, depth: W, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 2
  });
  bodyGeo.rotateY(Math.PI / 2);
  bodyGeo.translate(-W / 2, 0, 0);

  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // Нижняя DIN-защелка
  const latch = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.18, 0.45), darkMat);
  latch.position.set(0, 0.12, halfL + 0.12);
  group.add(latch);

  // Лицевая графика
  const faceMat = new THREE.MeshStandardMaterial({
    map: createAbbFaceTexture(THREE, true),
    roughness: 0.35
  });
  const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.06, 4.44), faceMat);
  facePlane.rotation.x = -Math.PI / 2;
  facePlane.position.set(0, 6.926, 0);
  group.add(facePlane);

  // Тумблер (рычаг включения)
  const leverPivot = new THREE.Group();
  leverPivot.position.set(0, 6.9, 0.2);

  const leverArm = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.45, 0.36), darkMat);
  leverArm.position.set(0, 0.35, 0);
  leverArm.castShadow = true;
  leverPivot.add(leverArm);

  const leverTip = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.24, 0.56), darkMat);
  leverTip.position.set(0, 0.62, 0);
  leverTip.castShadow = true;
  leverPivot.add(leverTip);

  leverPivot.rotation.x = -0.35; // Включено вверх
  group.add(leverPivot);

  // Клеммные винты и зажимы
  [-3.4, 3.4].forEach((sz) => {
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.12, 20), steelMat);
    screw.position.set(0, 5.05, sz);
    group.add(screw);
  });

  [-halfL + 0.04, halfL - 0.04].forEach((tz) => {
    const port = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.15, 0.14), darkMat);
    port.position.set(0, 2.65, tz);
    group.add(port);

    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.8, 0.1), brassMat);
    clamp.position.set(0, 2.55, tz * 0.985);
    group.add(clamp);
  });

  const dimensionsGroup = new THREE.Group();
  dimensionsGroup.visible = false;
  const dimMat = new THREE.LineBasicMaterial({ color: 0x2563eb });
  const createLabel = (txt) => {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 64;
    const cx = c.getContext('2d');
    cx.fillStyle = 'rgba(255,255,255,0.95)';
    cx.beginPath(); cx.roundRect(12, 8, 232, 48, 12); cx.fill();
    cx.strokeStyle = '#2563eb'; cx.lineWidth = 3; cx.stroke();
    cx.fillStyle = '#1e40af'; cx.font = 'bold 26px Arial'; cx.textAlign = 'center';
    cx.fillText(txt, 128, 41);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true }));
    s.scale.set(2.0, 0.5, 1);
    return s;
  };
  const wPts = [
    new THREE.Vector3(-W/2, 0.1, halfL + 0.5),
    new THREE.Vector3(-W/2, 0.1, halfL + 1.1),
    new THREE.Vector3(W/2, 0.1, halfL + 1.1),
    new THREE.Vector3(W/2, 0.1, halfL + 0.5)
  ];
  dimensionsGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(wPts), dimMat));
  const lW = createLabel('17,5 мм'); lW.position.set(0, 0.45, halfL + 1.1); dimensionsGroup.add(lW);

  const lPts = [
    new THREE.Vector3(W/2 + 0.4, 0.1, -halfL),
    new THREE.Vector3(W/2 + 1.0, 0.1, -halfL),
    new THREE.Vector3(W/2 + 1.0, 0.1, halfL),
    new THREE.Vector3(W/2 + 0.4, 0.1, halfL)
  ];
  dimensionsGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(lPts), dimMat));
  const lL = createLabel('85 мм'); lL.position.set(W/2 + 1.3, 0.45, 0); dimensionsGroup.add(lL);

  return {
    group,
    dimensionsGroup,
    updateState(state) {
      const isOn = state.switchOn !== undefined ? state.switchOn : true;
      leverPivot.rotation.x = isOn ? -0.38 : 0.42;
      if (faceMat.map) faceMat.map.dispose();
      faceMat.map = createAbbFaceTexture(THREE, isOn);
      faceMat.needsUpdate = true;
    }
  };
}
