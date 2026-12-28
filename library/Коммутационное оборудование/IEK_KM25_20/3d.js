/**
 * 3D-модель модульного контактора IEK КМ25-20 (18 × 85 × 60 мм)
 */
function createIekFace(THREE, isEngaged) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 640;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 640);

  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(24, 30, 110, 44);
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 32px Arial';
  ctx.textAlign = 'center';
  ctx.fillText('IEK', 79, 63);

  ctx.textAlign = 'left';
  ctx.font = 'bold 30px Arial';
  ctx.fillText('КМ25-20', 24, 120);
  ctx.fillStyle = '#475569';
  ctx.font = '24px Arial';
  ctx.fillText('25A · 2NO', 24, 162);
  ctx.fillText('A1-A2 ~230V', 24, 196);

  // Окно индикации срабатывания
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(68, 280, 120, 72);
  ctx.fillStyle = isEngaged ? '#ef4444' : '#22c55e';
  ctx.fillRect(88, 296, 80, 40);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export default function createModel(THREE) {
  const W = 1.8;
  const L = 8.5;
  const halfL = L / 2;
  const group = new THREE.Group();
  group.name = 'IEK_KM25_20';

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.38 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.88 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.3, metalness: 0.82 });

  const profile = new THREE.Shape();
  profile.moveTo(-halfL + 0.14, 0.22);
  profile.lineTo(-halfL, 1.1);
  profile.lineTo(-halfL, 4.6);
  profile.lineTo(-2.25, 4.75);
  profile.lineTo(-2.25, 5.95);
  profile.lineTo(-2.12, 6.0);
  profile.lineTo(2.12, 6.0);
  profile.lineTo(2.25, 5.95);
  profile.lineTo(2.25, 4.75);
  profile.lineTo(halfL, 4.6);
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

  const faceMat = new THREE.MeshStandardMaterial({ map: createIekFace(THREE, true), roughness: 0.36 });
  const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.06, 4.42), faceMat);
  facePlane.rotation.x = -Math.PI / 2;
  facePlane.position.set(0, 6.03, 0);
  group.add(facePlane);

  // Индикатор-флажок выступающий
  const flagMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.12, 0.35),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.3 })
  );
  flagMesh.position.set(0, 6.06, 0);
  group.add(flagMesh);

  [-0.4, 0.4].forEach((cx) => {
    [-3.45, 3.45].forEach((sz) => {
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 18), steelMat);
      screw.position.set(cx, 4.7, sz);
      group.add(screw);
    });
    [-halfL + 0.04, halfL - 0.04].forEach((tz) => {
      const port = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.88, 0.14), darkMat);
      port.position.set(cx, 2.6, tz);
      group.add(port);
      const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.56, 0.1), brassMat);
      clamp.position.set(cx, 2.52, tz * 0.985);
      group.add(clamp);
    });
  });

  return {
    group,
    updateState(state) {
      const engaged = state.switchOn !== undefined ? state.switchOn : true;
      flagMesh.position.y = engaged ? 6.12 : 6.01;
      flagMesh.material.color.setHex(engaged ? 0xef4444 : 0x22c55e);
      if (faceMat.map) faceMat.map.dispose();
      faceMat.map = createIekFace(THREE, engaged);
      faceMat.needsUpdate = true;
    }
  };
}
