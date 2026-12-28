/**
 * 3D-модель контроллера АВР EKF AVR-3 (105 × 88 × 67.5 мм, 6 модулей DIN)
 */
function createAvrFaceTexture(THREE) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#f4f6f8';
  ctx.fillRect(0, 0, 1024, 512);

  // Рамка лицевой панели
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, 984, 472);

  // Логотип EKF
  ctx.fillStyle = '#d9262e';
  ctx.fillRect(52, 46, 38, 38);
  ctx.fillStyle = '#334155';
  ctx.font = '900 32px Arial';
  ctx.fillText('EKF', 102, 76);

  // Полосы серии
  ctx.fillStyle = '#64748b';
  ctx.fillRect(20, 102, 984, 18);
  ctx.fillStyle = '#475569';
  ctx.fillRect(20, 130, 984, 44);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px Arial';
  ctx.fillText('Контроллер AVR-3 / Automatic transfer relay AVR-3', 42, 161);

  // Подписи K3, K2, K1
  ctx.fillStyle = '#334155';
  ctx.font = 'bold 24px Arial';
  ctx.fillText('K3', 922, 82);
  ctx.fillText('K2', 922, 160);
  ctx.fillText('K1', 922, 238);

  // Подписи светодиодов вводов
  const cols = [445, 520, 595, 670];
  const row2 = ['A2', 'B2', 'C2', 'Al2'];
  const row1 = ['A1', 'B1', 'C1', 'Al1'];
  ctx.textAlign = 'center';
  ctx.font = 'bold 22px Arial';
  cols.forEach((x, idx) => {
    ctx.fillText(row2[idx], x, 240);
    ctx.fillText(row1[idx], x, 330);
  });

  // Подписи 4 регуляторов
  const dials = [
    { x: 132, lbl: 'Ton(min)' },
    { x: 298, lbl: 'Toff(s)' },
    { x: 785, lbl: 'Umin(V)' },
    { x: 932, lbl: 'Tp(s)' }
  ];
  dials.forEach((d) => {
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.arc(d.x, 370, 44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 22px Arial';
    ctx.fillText(d.lbl, d.x, 444);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createTerminalLabelsTex(THREE, labels) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, 1024, 160);
  ctx.fillStyle = '#334155';
  ctx.font = 'bold 34px Arial';
  ctx.textAlign = 'center';
  labels.forEach((lbl, idx) => {
    const x = (1024 / labels.length) * (idx + 0.5);
    ctx.fillText(lbl, x, 98);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export default function createModel(THREE) {
  const W = 10.5;
  const L = 8.8;
  const halfL = L / 2;
  const group = new THREE.Group();
  group.name = 'EKF_AVR_3';

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.36 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.3, metalness: 0.82 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.32 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.88 });

  const profile = new THREE.Shape();
  profile.moveTo(-halfL + 0.14, 0.22);
  profile.lineTo(-halfL, 1.15);
  profile.lineTo(-halfL, 5.15);
  profile.lineTo(-2.5, 5.25);
  profile.lineTo(-2.5, 6.68);
  profile.lineTo(-2.35, 6.75);
  profile.lineTo(2.35, 6.75);
  profile.lineTo(2.5, 6.68);
  profile.lineTo(2.5, 5.25);
  profile.lineTo(halfL, 5.15);
  profile.lineTo(halfL, 1.15);
  profile.lineTo(halfL - 0.14, 0.22);
  profile.lineTo(1.75, 0.22);
  profile.lineTo(1.75, 0.85);
  profile.lineTo(-1.75, 0.85);
  profile.lineTo(-1.75, 0.22);
  profile.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(profile, {
    steps: 1, depth: W, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2
  });
  bodyGeo.rotateY(Math.PI / 2);
  bodyGeo.translate(-W / 2, 0, 0);

  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // Лицевая графика
  const facePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(W - 0.1, 4.92),
    new THREE.MeshStandardMaterial({ map: createAvrFaceTexture(THREE), roughness: 0.35 })
  );
  facePlane.rotation.x = -Math.PI / 2;
  facePlane.position.set(0, 6.782, 0);
  group.add(facePlane);

  // Маркировка верхних (8) и нижних (9) клемм
  const topTex = createTerminalLabelsTex(THREE, ['A1', 'B1', 'C1', 'N', 'A2', 'B2', 'C2', 'N']);
  const topPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(W - 0.2, 1.6),
    new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.4 })
  );
  topPlane.rotation.x = -Math.PI / 2;
  topPlane.position.set(0, 5.21, -3.45);
  group.add(topPlane);

  const botTex = createTerminalLabelsTex(THREE, ['Uk1', 'Uk2', 'Uk3', '14', '11', '24', '21', '34', '31']);
  const botPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(W - 0.2, 1.6),
    new THREE.MeshStandardMaterial({ map: botTex, roughness: 0.4 })
  );
  botPlane.rotation.x = -Math.PI / 2;
  botPlane.position.set(0, 5.21, 3.45);
  group.add(botPlane);

  // Клеммные винты и торцевые туннельные входы
  for (let i = 0; i < 8; i++) {
    const x = -W / 2 + (W / 8) * (i + 0.5);
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.12, 18), steelMat);
    screw.position.set(x, 5.22, -3.85);
    group.add(screw);

    const port = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.86, 0.14), darkMat);
    port.position.set(x, 2.75, -halfL + 0.04);
    group.add(port);
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.56, 0.1), brassMat);
    clamp.position.set(x, 2.68, -halfL + 0.09);
    group.add(clamp);
  }
  for (let i = 0; i < 9; i++) {
    const x = -W / 2 + (W / 9) * (i + 0.5);
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 18), steelMat);
    screw.position.set(x, 5.22, 3.85);
    group.add(screw);

    const port = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.86, 0.14), darkMat);
    port.position.set(x, 2.75, halfL - 0.04);
    group.add(port);
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.56, 0.1), brassMat);
    clamp.position.set(x, 2.68, halfL - 0.09);
    group.add(clamp);
  }

  // 4 красных регулятора
  [-3.9, -2.2, 2.8, 4.3].forEach((dx) => {
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.14, 20), redMat);
    dial.position.set(dx, 6.82, 1.15);
    dial.castShadow = true;
    group.add(dial);
  });

  // Светодиоды вводов и реле
  const ledRow1 = [];
  const ledRow2 = [];
  const relayLeds = [];

  [-0.7, 0.05, 0.8, 1.55].forEach((lx) => {
    const m2 = new THREE.MeshStandardMaterial({ color: 0x16a34a, emissive: 0x000000 });
    const l2 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 14), m2);
    l2.position.set(lx, 6.8, 0.22);
    group.add(l2);
    ledRow2.push(m2);

    const m1 = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x000000 });
    const l1 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 14), m1);
    l1.position.set(lx, 6.8, 1.05);
    group.add(l1);
    ledRow1.push(m1);
  });

  [-1.7, -0.95, -0.2].forEach((rz) => {
    const rm = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x000000 });
    const rl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 14), rm);
    rl.position.set(3.9, 6.8, rz);
    group.add(rl);
    relayLeds.push(rm);
  });

  const applyAvrState = (mode) => {
    // mode: 'input1' | 'input2' | 'fault'
    const m = mode || 'input1';
    // Ввод 1 (A1, B1, C1, Al1)
    [0, 1, 2].forEach((i) => {
      const ok = m === 'input1';
      ledRow1[i].color.setHex(ok ? 0x22c55e : 0x14532d);
      ledRow1[i].emissive.setHex(ok ? 0x22c55e : 0x000000);
      ledRow1[i].emissiveIntensity = ok ? 0.9 : 0;
    });
    const al1 = m !== 'input1';
    ledRow1[3].color.setHex(al1 ? 0xef4444 : 0x450a0a);
    ledRow1[3].emissive.setHex(al1 ? 0xef4444 : 0x000000);
    ledRow1[3].emissiveIntensity = al1 ? 0.9 : 0;

    // Ввод 2 (A2, B2, C2, Al2)
    [0, 1, 2].forEach((i) => {
      const ok = m === 'input2';
      ledRow2[i].color.setHex(ok ? 0x22c55e : 0x14532d);
      ledRow2[i].emissive.setHex(ok ? 0x22c55e : 0x000000);
      ledRow2[i].emissiveIntensity = ok ? 0.9 : 0;
    });
    const al2 = m === 'fault';
    ledRow2[3].color.setHex(al2 ? 0xef4444 : 0x450a0a);
    ledRow2[3].emissive.setHex(al2 ? 0xef4444 : 0x000000);
    ledRow2[3].emissiveIntensity = al2 ? 0.9 : 0;

    // Реле K3, K2, K1
    const k1On = m === 'input1';
    const k2On = m === 'input2';
    relayLeds[2].emissive.setHex(k1On ? 0x22c55e : 0x000000);
    relayLeds[2].emissiveIntensity = k1On ? 0.9 : 0;
    relayLeds[1].emissive.setHex(k2On ? 0x22c55e : 0x000000);
    relayLeds[1].emissiveIntensity = k2On ? 0.9 : 0;
    relayLeds[0].emissive.setHex(m !== 'fault' ? 0x22c55e : 0x000000);
    relayLeds[0].emissiveIntensity = m !== 'fault' ? 0.6 : 0;
  };

  applyAvrState('input1');

  return {
    group,
    updateState(state) {
      applyAvrState(state.avrSource || 'input1');
    }
  };
}
