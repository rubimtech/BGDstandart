/**
 * 3D-модель 3-полюсного автомата EKF ВА47-29 C25 (54 × 85 × 69 мм)
 */
function createEkf3pFace(THREE, isOn) {
  const c = document.createElement('canvas');
  c.width = 768; c.height = 640;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f4f6f8';
  ctx.fillRect(0, 0, 768, 640);

  // Логотип EKF
  ctx.fillStyle = '#d9262e';
  ctx.fillRect(36, 30, 44, 44);
  ctx.fillStyle = '#1e293b';
  ctx.font = '900 40px "Segoe UI", Arial, sans-serif';
  ctx.fillText('EKF', 92, 66);

  ctx.fillStyle = '#475569';
  ctx.font = 'bold 28px "Segoe UI", Arial, sans-serif';
  ctx.fillText('ВА47-29', 36, 118);

  ctx.fillStyle = '#0f172a';
  ctx.font = '900 42px "Segoe UI", Arial, sans-serif';
  ctx.fillText('C25', 36, 174);

  ctx.fillStyle = '#475569';
  ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('400V~  4500A', 732, 62);

  // 3 окошка индикации
  [128, 384, 640].forEach((cx) => {
    ctx.fillStyle = isOn ? '#dc2626' : '#16a34a';
    ctx.fillRect(cx - 32, 240, 64, 30);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px Arial';
    ctx.textAlign = 'center';
    ctx.fillText(isOn ? 'ON' : 'OFF', cx, 261);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export default function createModel(THREE) {
  const W = 5.4;
  const L = 8.5;
  const halfL = L / 2;
  const group = new THREE.Group();
  group.name = 'EKF_VA47_29_3P_C25';

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.36 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xd9262e, roughness: 0.32 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.88 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.3, metalness: 0.82 });
  const seamMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.5 });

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
    steps: 1, depth: W, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2
  });
  bodyGeo.rotateY(Math.PI / 2);
  bodyGeo.translate(-W / 2, 0, 0);

  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // Перегородки 3 полюсов
  [-0.9, 0.9].forEach((px) => {
    const sTop = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.25, 2.0), seamMat);
    sTop.position.set(px, 4.5, -3.25);
    group.add(sTop);
    const sBot = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.25, 2.0), seamMat);
    sBot.position.set(px, 4.5, 3.25);
    group.add(sBot);
  });

  // Лицевая панель
  const faceMat = new THREE.MeshStandardMaterial({ map: createEkf3pFace(THREE, true), roughness: 0.35 });
  const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.08, 4.44), faceMat);
  facePlane.rotation.x = -Math.PI / 2;
  facePlane.position.set(0, 6.93, 0);
  group.add(facePlane);

  // Общий 3-полюсный рычаг
  const leverPivot = new THREE.Group();
  leverPivot.position.set(0, 6.9, 0.2);

  [-1.8, 0, 1.8].forEach((lx) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.45, 0.34), darkMat);
    arm.position.set(lx, 0.35, 0);
    arm.castShadow = true;
    leverPivot.add(arm);
  });

  const bar = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.24, 0.56), darkMat);
  bar.position.set(0, 0.62, 0);
  bar.castShadow = true;
  leverPivot.add(bar);

  const redInsert = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.26, 0.58), redMat);
  redInsert.position.set(0, 0.63, 0);
  leverPivot.add(redInsert);

  leverPivot.rotation.x = -0.35;
  group.add(leverPivot);

  // Клеммы
  [-1.8, 0, 1.8].forEach((cx) => {
    [-3.4, 3.4].forEach((sz) => {
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.12, 20), steelMat);
      screw.position.set(cx, 5.05, sz);
      group.add(screw);
    });
    [-halfL + 0.04, halfL - 0.04].forEach((tz) => {
      const port = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.15, 0.14), darkMat);
      port.position.set(cx, 2.65, tz);
      group.add(port);
      const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.8, 0.1), brassMat);
      clamp.position.set(cx, 2.55, tz * 0.985);
      group.add(clamp);
    });
  });

  return {
    group,
    updateState(state) {
      const isOn = state.switchOn !== undefined ? state.switchOn : true;
      leverPivot.rotation.x = isOn ? -0.38 : 0.42;
      if (faceMat.map) faceMat.map.dispose();
      faceMat.map = createEkf3pFace(THREE, isOn);
      faceMat.needsUpdate = true;
    }
  };
}
