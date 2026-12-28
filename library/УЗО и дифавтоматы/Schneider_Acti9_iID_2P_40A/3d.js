/**
 * 3D-модель УЗО Schneider Acti 9 iID 2P 40A 30mA (36 × 85 × 73.5 мм)
 */
function createSchneiderFace(THREE, isOn) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 640;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 512, 640);

  ctx.fillStyle = '#16a34a';
  ctx.fillRect(0, 0, 512, 26);

  ctx.fillStyle = '#15803d';
  ctx.font = 'bold 34px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Schneider', 28, 78);

  ctx.fillStyle = '#334155';
  ctx.font = 'bold 28px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Acti 9 iID', 28, 120);

  ctx.fillStyle = '#0f172a';
  ctx.font = '900 36px "Segoe UI", Arial, sans-serif';
  ctx.fillText('40A  30mA', 28, 174);

  ctx.fillStyle = '#475569';
  ctx.font = '24px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Тип A · ~230V', 28, 214);

  // Окошко VisiSafe
  ctx.fillStyle = isOn ? '#dc2626' : '#16a34a';
  ctx.fillRect(340, 250, 96, 40);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px Arial';
  ctx.textAlign = 'center';
  ctx.fillText(isOn ? 'I-ON' : 'O-OFF', 388, 278);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export default function createModel(THREE) {
  const W = 3.6;
  const L = 8.5;
  const halfL = L / 2;
  const group = new THREE.Group();
  group.name = 'Schneider_Acti9_iID_2P_40A';

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.34 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45 });
  const blueBtnMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.3 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.88 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.3, metalness: 0.82 });

  const profile = new THREE.Shape();
  profile.moveTo(-halfL + 0.14, 0.22);
  profile.lineTo(-halfL, 1.15);
  profile.lineTo(-halfL, 5.1);
  profile.lineTo(-2.25, 5.25);
  profile.lineTo(-2.25, 7.25);
  profile.lineTo(-2.12, 7.35);
  profile.lineTo(2.12, 7.35);
  profile.lineTo(2.25, 7.25);
  profile.lineTo(2.25, 5.25);
  profile.lineTo(halfL, 5.1);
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

  const faceMat = new THREE.MeshStandardMaterial({ map: createSchneiderFace(THREE, true), roughness: 0.32 });
  const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.08, 4.44), faceMat);
  facePlane.rotation.x = -Math.PI / 2;
  facePlane.position.set(0, 7.38, 0);
  group.add(facePlane);

  // Кнопка Test (T)
  const testBtn = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 0.7), blueBtnMat);
  testBtn.position.set(-0.9, 7.42, 0.15);
  testBtn.castShadow = true;
  group.add(testBtn);

  // Рычаг УЗО
  const leverPivot = new THREE.Group();
  leverPivot.position.set(0.9, 7.35, 0.35);
  const leverArm = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.45, 0.35), darkMat);
  leverArm.position.set(0, 0.35, 0);
  leverArm.castShadow = true;
  leverPivot.add(leverArm);
  const leverTip = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.22, 0.56), darkMat);
  leverTip.position.set(0, 0.62, 0);
  leverTip.castShadow = true;
  leverPivot.add(leverTip);
  leverPivot.rotation.x = -0.35;
  group.add(leverPivot);

  [-0.9, 0.9].forEach((cx) => {
    [-3.4, 3.4].forEach((sz) => {
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.12, 20), steelMat);
      screw.position.set(cx, 5.18, sz);
      group.add(screw);
    });
    [-halfL + 0.04, halfL - 0.04].forEach((tz) => {
      const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.8, 0.12), brassMat);
      clamp.position.set(cx, 2.7, tz * 0.985);
      group.add(clamp);
    });
  });

  return {
    group,
    updateState(state) {
      const isOn = state.switchOn !== undefined ? state.switchOn : true;
      leverPivot.rotation.x = isOn ? -0.38 : 0.42;
      if (faceMat.map) faceMat.map.dispose();
      faceMat.map = createSchneiderFace(THREE, isOn);
      faceMat.needsUpdate = true;
    }
  };
}
