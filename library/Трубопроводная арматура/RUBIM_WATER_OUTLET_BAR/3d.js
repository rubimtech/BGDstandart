/**
 * Процедурная 3D-модель параметрического узла водорозеток на монтажной Z-планке
 * Масштаб: 1 ед. = 10 мм.
 * Единая система координат din_center_x_back_y_center_z:
 * - X: -W/2 .. +W/2 (влево / вправо вдоль планки)
 * - Y: 0 .. depth (0 = стена, +Y = вылет вперёд)
 * - Z: -H/2 (верх) .. +H/2 (низ, отводы PEX и канализация)
 */

function createThreadTexture(THREE, baseColor, darkColor, lightColor) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 16) {
      ctx.fillStyle = darkColor;
      ctx.fillRect(0, y, 256, 7);
      ctx.fillStyle = lightColor;
      ctx.fillRect(0, y + 7, 256, 5);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createGalvanizedTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 600; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const w = 6 + Math.random() * 14;
      const h = 4 + Math.random() * 12;
      const shade = Math.floor(175 + Math.random() * 55);
      ctx.fillStyle = `rgba(${shade}, ${shade + 4}, ${shade + 10}, 0.45)`;
      ctx.fillRect(x, y, w, h);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createLabelPlateTexture(THREE, text, colorHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 80;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(6, 6, 244, 68, 14);
    ctx.fill();
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = colorHex;
    ctx.font = 'bold 36px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 42);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDimSprite(THREE, text) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const cx = c.getContext('2d');
  if (cx) {
    cx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    cx.beginPath();
    cx.roundRect(8, 8, 240, 48, 10);
    cx.fill();
    cx.strokeStyle = '#2563eb';
    cx.lineWidth = 3;
    cx.stroke();
    cx.fillStyle = '#1e3a8a';
    cx.font = 'bold 24px monospace';
    cx.textAlign = 'center';
    cx.textBaseline = 'middle';
    cx.fillText(text, 128, 34);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
  );
  sprite.scale.set(2.3, 0.56, 1);
  return sprite;
}

function addSlotHolePath(THREE, shape, cx, cz, rx, rz) {
  const p = new THREE.Path();
  if (rz <= rx) {
    const straight = Math.max(0.05, rx - rz);
    p.moveTo(cx - straight, cz - rz);
    p.lineTo(cx + straight, cz - rz);
    p.absarc(cx + straight, cz, rz, -Math.PI / 2, Math.PI / 2, false);
    p.lineTo(cx - straight, cz + rz);
    p.absarc(cx - straight, cz, rz, Math.PI / 2, (Math.PI * 3) / 2, false);
  } else {
    const straight = Math.max(0.05, rz - rx);
    p.moveTo(cx - rx, cz - straight);
    p.absarc(cx, cz - straight, rx, Math.PI, 0, false);
    p.lineTo(cx + rx, cz + straight);
    p.absarc(cx, cz + straight, rx, 0, Math.PI, false);
  }
  p.closePath();
  shape.holes.push(p);
}

function addCircleHolePath(THREE, shape, cx, cz, r) {
  const p = new THREE.Path();
  p.absarc(cx, cz, r, 0, Math.PI * 2, false);
  shape.holes.push(p);
}

function extrudePlateXZ(THREE, widthU, heightU, thicknessU, holesSetup) {
  const hw = widthU / 2;
  const hh = heightU / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  if (holesSetup) holesSetup(shape);

  const geo = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: thicknessU,
    bevelEnabled: false,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function createBarbedPexMesh(THREE, outerRadU, lengthU, mat) {
  const pts = [];
  const baseR = outerRadU * 0.92;
  const barbR = outerRadU * 1.04;
  const innerR = outerRadU * 0.68;

  pts.push(new THREE.Vector2(innerR, 0));
  pts.push(new THREE.Vector2(baseR * 0.92, 0));
  pts.push(new THREE.Vector2(barbR, lengthU * 0.14));
  pts.push(new THREE.Vector2(baseR * 0.88, lengthU * 0.18));
  pts.push(new THREE.Vector2(baseR, lengthU * 0.34));
  pts.push(new THREE.Vector2(barbR, lengthU * 0.4));
  pts.push(new THREE.Vector2(baseR * 0.88, lengthU * 0.44));
  pts.push(new THREE.Vector2(baseR, lengthU * 0.62));
  pts.push(new THREE.Vector2(barbR, lengthU * 0.68));
  pts.push(new THREE.Vector2(baseR * 0.88, lengthU * 0.72));
  pts.push(new THREE.Vector2(baseR, lengthU));
  pts.push(new THREE.Vector2(innerR, lengthU));

  const geo = new THREE.LatheGeometry(pts, 28);
  geo.rotateX(Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function normalizeState(rawConfig) {
  const cfg = rawConfig || {};
  const mode = cfg.mode === 'single_washer' ? 'single_washer' : 'dual';
  const hotOutletKind = cfg.hotOutletKind === 'pass_through' ? 'pass_through' : 'standard';
  const coldOutletKind = cfg.coldOutletKind === 'pass_through' ? 'pass_through' : 'standard';
  const centerSpacingMm =
    cfg.centerSpacingMm === 100 ? 100 : cfg.centerSpacingMm === 200 ? 200 : 150;
  const drainEnabled = mode === 'single_washer' ? true : cfg.drainEnabled !== false;
  const drainDn = cfg.drainDn === 32 ? 32 : cfg.drainDn === 50 ? 50 : 40;
  const pexSize = cfg.pexSize === '20x2.8' ? '20x2.8' : '16x2.2';
  return {
    mode,
    hotOutletKind,
    coldOutletKind,
    centerSpacingMm,
    drainEnabled,
    drainDn,
    pexSize,
  };
}

function disposeChildren(THREE, group) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    child.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if (m.map) m.map.dispose();
          m.dispose();
        });
      }
    });
  }
}

export function createModel(THREE) {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'RUBIM_WATER_OUTLET_BAR';
  const dimensionsGroup = new THREE.Group();
  dimensionsGroup.name = 'RUBIM_WATER_OUTLET_BAR_DIMS';
  dimensionsGroup.visible = false;

  const galvTex = createGalvanizedTexture(THREE);
  const threadTex = createThreadTexture(THREE, '#92600a', '#451a03', '#fbbf24');
  const m8ThreadTex = createThreadTexture(THREE, '#cbd5e1', '#64748b', '#f8fafc');

  let currentKey = '';
  let currentXray = false;
  let currentWireframe = false;

  function applyVisualFlags() {
    rootGroup.traverse((child) => {
      if (!child.isMesh) return;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((m) => {
        if (!m) return;
        if ('wireframe' in m) {
          m.wireframe = currentWireframe;
        }
        if (child.userData && child.userData.xrayHousing) {
          m.transparent = currentXray;
          m.opacity = currentXray ? 0.34 : 1.0;
          m.depthWrite = !currentXray;
          m.needsUpdate = true;
        }
      });
    });
  }

  function rebuild(cfg) {
    disposeChildren(THREE, rootGroup);
    disposeChildren(THREE, dimensionsGroup);

    const s = normalizeState(cfg);
    const hasPassThrough =
      s.mode === 'dual'
        ? s.hotOutletKind === 'pass_through' || s.coldOutletKind === 'pass_through'
        : s.coldOutletKind === 'pass_through';
    const pexBottomY2d = hasPassThrough ? 70 : 66;
    const widthMm = s.mode === 'single_washer' ? 210 : s.centerSpacingMm + 150;
    const heightMm =
      s.mode === 'single_washer' ? 165 : s.drainEnabled ? 165 : pexBottomY2d;
    const depthMm = s.mode === 'single_washer' || s.drainEnabled ? 68 : 54;
    const halfH = heightMm / 2;

    const railWidthMm = s.mode === 'single_washer' ? 136 : s.centerSpacingMm + 150;
    const railCenterXMm = s.mode === 'single_washer' ? 37 : 0;
    const railHeightMm = 40;
    const railZ = (20 - halfH) / 10;
    const standoffY = 2.2;
    const flangeY = 0.22;
    const outletFrontY = 5.4;
    const pipeAxisY = 1.6;
    const pexR = s.pexSize === '20x2.8' ? 0.82 : 0.66;

    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xd0d7e0,
      map: galvTex,
      roughness: 0.3,
      metalness: 0.88,
    });
    const screwMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.2,
      metalness: 0.94,
    });
    const studMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      map: m8ThreadTex,
      roughness: 0.25,
      metalness: 0.9,
    });
    const brassBodyMat = new THREE.MeshStandardMaterial({
      color: 0xd4a13e,
      roughness: 0.34,
      metalness: 0.86,
    });
    const brassMachinedMat = new THREE.MeshStandardMaterial({
      color: 0xe6b84c,
      roughness: 0.22,
      metalness: 0.92,
    });
    const threadMat = new THREE.MeshStandardMaterial({
      color: 0xc28a24,
      map: threadTex,
      roughness: 0.38,
      metalness: 0.82,
    });
    const boreDarkMat = new THREE.MeshStandardMaterial({
      color: 0x261606,
      roughness: 0.78,
      metalness: 0.2,
    });
    const ppGreyMat = new THREE.MeshStandardMaterial({
      color: 0x8f99a6,
      roughness: 0.42,
      metalness: 0.05,
    });
    const rubberMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.82,
      metalness: 0.04,
    });
    const absWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.24,
      metalness: 0.04,
    });
    const yellowPlugMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.32,
      metalness: 0.04,
    });

    const railGroup = new THREE.Group();
    const wingW = s.mode === 'single_washer' ? 2.8 : 3.9;
    const stepX = 0.55;
    const bridgeW = railWidthMm / 10 - wingW * 2 - stepX * 2;
    const thick = 0.2;
    const railH = railHeightMm / 10;
    const rcX = railCenterXMm / 10;

    const leftWingGeo = extrudePlateXZ(THREE, wingW, railH, thick, (sh) => {
      addSlotHolePath(THREE, sh, 0, 0, 0.7, 0.4);
      addCircleHolePath(THREE, sh, 0.95, 0.95, 0.22);
      addCircleHolePath(THREE, sh, -0.95, -0.95, 0.22);
    });
    const leftWing = new THREE.Mesh(leftWingGeo, steelMat);
    leftWing.position.set(rcX - railWidthMm / 20 + wingW / 2, standoffY - thick, railZ);
    leftWing.castShadow = true;
    leftWing.receiveShadow = true;
    railGroup.add(leftWing);

    const rightWingGeo = extrudePlateXZ(THREE, wingW, railH, thick, (sh) => {
      addSlotHolePath(THREE, sh, 0, 0, 0.7, 0.4);
      addCircleHolePath(THREE, sh, -0.95, 0.95, 0.22);
      addCircleHolePath(THREE, sh, 0.95, -0.95, 0.22);
    });
    const rightWing = new THREE.Mesh(rightWingGeo, steelMat);
    rightWing.position.set(rcX + railWidthMm / 20 - wingW / 2, standoffY - thick, railZ);
    rightWing.castShadow = true;
    rightWing.receiveShadow = true;
    railGroup.add(rightWing);

    const stepDepth = standoffY - thick;
    const diagLen = Math.hypot(stepX, stepDepth);
    const diagAngle = Math.atan2(stepDepth, stepX);

    const leftStep = new THREE.Mesh(new THREE.BoxGeometry(diagLen, thick, railH), steelMat);
    leftStep.position.set(
      rcX - railWidthMm / 20 + wingW + stepX / 2,
      thick / 2 + stepDepth / 2,
      railZ
    );
    leftStep.rotation.z = -diagAngle;
    leftStep.castShadow = true;
    railGroup.add(leftStep);

    const rightStep = new THREE.Mesh(new THREE.BoxGeometry(diagLen, thick, railH), steelMat);
    rightStep.position.set(
      rcX + railWidthMm / 20 - wingW - stepX / 2,
      thick / 2 + stepDepth / 2,
      railZ
    );
    rightStep.rotation.z = diagAngle;
    rightStep.castShadow = true;
    railGroup.add(rightStep);

    const bridgeGeo = extrudePlateXZ(THREE, bridgeW, railH, thick, (sh) => {
      const slotSpan = bridgeW - 2.2;
      const count = Math.max(3, Math.floor(slotSpan / 3.0) + 1);
      for (let i = 0; i < count; i++) {
        const sx = count === 1 ? 0 : -slotSpan / 2 + (i * slotSpan) / (count - 1);
        addSlotHolePath(THREE, sh, sx, 0, 0.34, 0.72);
        if (sx + 1.1 < bridgeW / 2 - 0.5) {
          addCircleHolePath(THREE, sh, sx + 1.1, 1.15, 0.18);
          addCircleHolePath(THREE, sh, sx + 1.1, -1.15, 0.18);
        }
      }
    });
    const bridge = new THREE.Mesh(bridgeGeo, steelMat);
    bridge.position.set(rcX, 0, railZ);
    bridge.castShadow = true;
    bridge.receiveShadow = true;
    railGroup.add(bridge);

    rootGroup.add(railGroup);

    function buildBrassOutlet(cxU, kind, medium) {
      const outletGrp = new THREE.Group();
      const matBody = brassBodyMat.clone();
      const pexLenU = (pexBottomY2d - 20) / 10;

      if (kind === 'pass_through') {
        const crescentShape = new THREE.Shape();
        crescentShape.absarc(0, 0, 2.55, 0, Math.PI * 2, false);
        addCircleHolePath(THREE, crescentShape, -1.8, 0.15, 0.28);
        addCircleHolePath(THREE, crescentShape, 1.8, 0.15, 0.28);
        addCircleHolePath(THREE, crescentShape, 0, 1.4, 0.26);
        addCircleHolePath(THREE, crescentShape, 0, -1.4, 0.26);
        const fGeo = new THREE.ExtrudeGeometry(crescentShape, {
          steps: 1,
          depth: 0.32,
          bevelEnabled: true,
          bevelThickness: 0.04,
          bevelSize: 0.04,
          bevelSegments: 2,
        });
        fGeo.rotateX(-Math.PI / 2);
        const flange = new THREE.Mesh(fGeo, matBody);
        flange.position.set(cxU, flangeY, railZ);
        flange.castShadow = true;
        flange.userData.xrayHousing = true;
        outletGrp.add(flange);
      } else {
        const earShape = new THREE.Shape();
        earShape.moveTo(-1.8, -0.75);
        earShape.lineTo(1.8, -0.75);
        earShape.absarc(1.8, 0, 0.75, -Math.PI / 2, Math.PI / 2, false);
        earShape.lineTo(-1.8, 0.75);
        earShape.absarc(-1.8, 0, 0.75, Math.PI / 2, (Math.PI * 3) / 2, false);
        addCircleHolePath(THREE, earShape, -1.8, 0, 0.27);
        addCircleHolePath(THREE, earShape, 1.8, 0, 0.27);
        const earGeo = new THREE.ExtrudeGeometry(earShape, {
          steps: 1,
          depth: 0.3,
          bevelEnabled: true,
          bevelThickness: 0.04,
          bevelSize: 0.04,
          bevelSegments: 2,
        });
        earGeo.rotateX(-Math.PI / 2);
        const flange = new THREE.Mesh(earGeo, matBody);
        flange.position.set(cxU, flangeY, railZ);
        flange.castShadow = true;
        flange.userData.xrayHousing = true;
        outletGrp.add(flange);
      }

      for (const bx of [-1.8, 1.8]) {
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.55, 14), screwMat);
        bolt.position.set(cxU + bx, flangeY + 0.12, railZ + (kind === 'pass_through' ? -0.15 : 0));
        bolt.castShadow = true;
        outletGrp.add(bolt);
      }

      const bodyLen = outletFrontY - flangeY;
      const frontCylinder = new THREE.Mesh(
        new THREE.CylinderGeometry(1.26, 1.38, bodyLen, 28),
        matBody
      );
      frontCylinder.position.set(cxU, flangeY + bodyLen / 2, railZ);
      frontCylinder.castShadow = true;
      frontCylinder.receiveShadow = true;
      frontCylinder.userData.xrayHousing = true;
      outletGrp.add(frontCylinder);

      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(1.06, 0.2, 12, 28),
        brassMachinedMat
      );
      rim.rotation.x = Math.PI / 2;
      rim.position.set(cxU, outletFrontY - 0.06, railZ);
      outletGrp.add(rim);

      const innerThread = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 0.95, 1.1, 24, 1, true),
        threadMat
      );
      innerThread.position.set(cxU, outletFrontY - 0.58, railZ);
      outletGrp.add(innerThread);

      const boreFloor = new THREE.Mesh(
        new THREE.CylinderGeometry(0.92, 0.92, 0.2, 20),
        boreDarkMat
      );
      boreFloor.position.set(cxU, outletFrontY - 1.15, railZ);
      outletGrp.add(boreFloor);

      const tagHex = medium === 'hot' ? '#dc2626' : '#0284c7';
      const tagText = medium === 'hot' ? 'ГВС' : 'ХВС';
      const tagPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(1.75, 0.58),
        new THREE.MeshBasicMaterial({
          map: createLabelPlateTexture(THREE, tagText, tagHex),
          transparent: true,
        })
      );
      tagPlane.rotation.x = -Math.PI / 2;
      tagPlane.position.set(cxU, flangeY + 0.36, railZ - 1.45);
      outletGrp.add(tagPlane);

      if (kind === 'pass_through') {
        const legTopZ = railZ + 2.85;
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(cxU - 2.0, pipeAxisY, legTopZ),
          new THREE.Vector3(cxU - 1.75, pipeAxisY, railZ + 1.05),
          new THREE.Vector3(cxU, pipeAxisY, railZ + 0.15),
          new THREE.Vector3(cxU + 1.75, pipeAxisY, railZ + 1.05),
          new THREE.Vector3(cxU + 2.0, pipeAxisY, legTopZ),
        ]);
        const uTube = new THREE.Mesh(
          new THREE.TubeGeometry(curve, 28, pexR * 1.18, 18, false),
          matBody
        );
        uTube.castShadow = true;
        uTube.userData.xrayHousing = true;
        outletGrp.add(uTube);

        const bridgeNeck = new THREE.Mesh(
          new THREE.CylinderGeometry(1.18, 1.24, Math.max(0.4, pipeAxisY - flangeY), 22),
          matBody
        );
        bridgeNeck.position.set(cxU, (flangeY + pipeAxisY) / 2, railZ);
        bridgeNeck.userData.xrayHousing = true;
        outletGrp.add(bridgeNeck);

        const barbLen = pexLenU - 2.85;
        for (const dx of [-2.0, 2.0]) {
          const collar = new THREE.Mesh(
            new THREE.CylinderGeometry(pexR + 0.25, pexR + 0.25, 0.35, 22),
            brassMachinedMat
          );
          collar.rotation.x = Math.PI / 2;
          collar.position.set(cxU + dx, pipeAxisY, legTopZ - 0.15);
          outletGrp.add(collar);

          const barb = createBarbedPexMesh(THREE, pexR, barbLen, brassMachinedMat);
          barb.position.set(cxU + dx, pipeAxisY, legTopZ);
          outletGrp.add(barb);
        }
      } else {
        const elbowSphere = new THREE.Mesh(
          new THREE.SphereGeometry(1.22, 20, 16),
          matBody
        );
        elbowSphere.position.set(cxU, pipeAxisY, railZ);
        elbowSphere.userData.xrayHousing = true;
        outletGrp.add(elbowSphere);

        const legStartZ = railZ + 2.2;
        const neck = new THREE.Mesh(
          new THREE.CylinderGeometry(0.95, 1.08, 2.2, 20),
          matBody
        );
        neck.rotation.x = Math.PI / 2;
        neck.position.set(cxU, pipeAxisY, railZ + 1.1);
        neck.userData.xrayHousing = true;
        outletGrp.add(neck);

        const collar = new THREE.Mesh(
          new THREE.CylinderGeometry(pexR + 0.25, pexR + 0.25, 0.35, 22),
          brassMachinedMat
        );
        collar.rotation.x = Math.PI / 2;
        collar.position.set(cxU, pipeAxisY, legStartZ - 0.1);
        outletGrp.add(collar);

        const barbLen = pexLenU - 2.2;
        const barb = createBarbedPexMesh(THREE, pexR, barbLen, brassMachinedMat);
        barb.position.set(cxU, pipeAxisY, legStartZ);
        outletGrp.add(barb);
      }

      return outletGrp;
    }

    if (s.mode === 'dual') {
      const hotX = -s.centerSpacingMm / 20;
      const coldX = s.centerSpacingMm / 20;
      rootGroup.add(buildBrassOutlet(hotX, s.hotOutletKind, 'hot'));
      rootGroup.add(buildBrassOutlet(coldX, s.coldOutletKind, 'cold'));

      if (s.drainEnabled) {
        const pipeR = s.drainDn / 20;
        const pipeY = 3.4;
        const elbowZ = (62 - halfH) / 10;
        const clampZ = (112 - halfH) / 10;
        const bottomZ = halfH / 10;

        const dropStrap = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.2, 9.6), steelMat);
        dropStrap.position.set(0, 0.1, (72 - halfH) / 10);
        dropStrap.castShadow = true;
        rootGroup.add(dropStrap);

        const strapBolt = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.45, 14), screwMat);
        strapBolt.position.set(0, 0.25, (30 - halfH) / 10);
        rootGroup.add(strapBolt);

        const studLen = Math.max(0.45, pipeY - pipeR - 0.25 - 0.2);
        const stud = new THREE.Mesh(
          new THREE.CylinderGeometry(0.4, 0.4, studLen, 16),
          studMat
        );
        stud.position.set(0, 0.2 + studLen / 2, clampZ);
        stud.castShadow = true;
        rootGroup.add(stud);

        const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.35, 6), screwMat);
        nut.position.set(0, 0.38, clampZ);
        rootGroup.add(nut);

        const clampRubber = new THREE.Mesh(
          new THREE.CylinderGeometry(pipeR + 0.28, pipeR + 0.28, 1.2, 28, 1, true),
          rubberMat
        );
        clampRubber.rotation.x = Math.PI / 2;
        clampRubber.position.set(0, pipeY, clampZ);
        rootGroup.add(clampRubber);

        const clampSteel = new THREE.Mesh(
          new THREE.TorusGeometry(pipeR + 0.32, 0.16, 10, 28),
          screwMat
        );
        clampSteel.position.set(0, pipeY, clampZ);
        rootGroup.add(clampSteel);

        for (const side of [-1, 1]) {
          const ear = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.55, 0.85), screwMat);
          ear.position.set(side * (pipeR + 0.58), pipeY, clampZ);
          rootGroup.add(ear);

          const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.15, 12), screwMat);
          bolt.position.set(side * (pipeR + 0.72), pipeY, clampZ);
          rootGroup.add(bolt);
        }

        const elbowCurve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(0, pipeY, elbowZ + 1.2),
          new THREE.Vector3(0, pipeY, elbowZ),
          new THREE.Vector3(0, pipeY + 1.9, elbowZ)
        );
        const elbowTube = new THREE.Mesh(
          new THREE.TubeGeometry(elbowCurve, 18, pipeR + 0.15, 24, false),
          ppGreyMat
        );
        elbowTube.castShadow = true;
        rootGroup.add(elbowTube);

        const frontMouth = new THREE.Mesh(
          new THREE.CylinderGeometry(pipeR + 0.28, pipeR + 0.24, 0.9, 24),
          ppGreyMat
        );
        frontMouth.position.set(0, pipeY + 1.95, elbowZ);
        rootGroup.add(frontMouth);

        const sealRing = new THREE.Mesh(
          new THREE.TorusGeometry(pipeR + 0.04, 0.14, 10, 24),
          rubberMat
        );
        sealRing.rotation.x = Math.PI / 2;
        sealRing.position.set(0, pipeY + 2.38, elbowZ);
        rootGroup.add(sealRing);

        const boreHole = new THREE.Mesh(
          new THREE.CylinderGeometry(pipeR - 0.14, pipeR - 0.14, 0.4, 22),
          rubberMat
        );
        boreHole.position.set(0, pipeY + 2.28, elbowZ);
        rootGroup.add(boreHole);

        const pipeTopZ = elbowZ + 0.9;
        const pipeLen = Math.max(2, bottomZ - pipeTopZ);
        const riser = new THREE.Mesh(
          new THREE.CylinderGeometry(pipeR, pipeR, pipeLen, 26),
          ppGreyMat
        );
        riser.rotation.x = Math.PI / 2;
        riser.position.set(0, pipeY, pipeTopZ + pipeLen / 2);
        riser.castShadow = true;
        riser.receiveShadow = true;
        rootGroup.add(riser);

        const bottomSocket = new THREE.Mesh(
          new THREE.CylinderGeometry(pipeR + 0.26, pipeR + 0.24, 1.5, 26),
          ppGreyMat
        );
        bottomSocket.rotation.x = Math.PI / 2;
        bottomSocket.position.set(0, pipeY, bottomZ - 0.75);
        rootGroup.add(bottomSocket);
      }
    } else {
      const coldX = 3.7;
      const siphonX = -6.5;
      rootGroup.add(buildBrassOutlet(coldX, s.coldOutletKind, 'cold'));

      const boxShape = new THREE.Shape();
      const bw = 2.95;
      const bh = 4.05;
      const br = 0.55;
      boxShape.moveTo(-bw + br, -bh);
      boxShape.lineTo(bw - br, -bh);
      boxShape.absarc(bw - br, -bh + br, br, -Math.PI / 2, 0, false);
      boxShape.lineTo(bw, bh - br);
      boxShape.absarc(bw - br, bh - br, br, 0, Math.PI / 2, false);
      boxShape.lineTo(-bw + br, bh);
      boxShape.absarc(-bw + br, bh - br, br, Math.PI / 2, Math.PI, false);
      boxShape.lineTo(-bw, -bh + br);
      boxShape.absarc(-bw + br, -bh + br, br, Math.PI, (Math.PI * 3) / 2, false);

      const boxGeo = new THREE.ExtrudeGeometry(boxShape, {
        steps: 1,
        depth: 4.2,
        bevelEnabled: true,
        bevelThickness: 0.18,
        bevelSize: 0.16,
        bevelSegments: 3,
      });
      boxGeo.rotateX(-Math.PI / 2);
      const siphonCenterZ = (49 - halfH) / 10;
      const siphonBox = new THREE.Mesh(boxGeo, absWhiteMat);
      siphonBox.position.set(siphonX, 0.2, siphonCenterZ);
      siphonBox.castShadow = true;
      siphonBox.receiveShadow = true;
      siphonBox.userData.xrayHousing = true;
      rootGroup.add(siphonBox);

      const portZ = (52 - halfH) / 10;
      const bezel = new THREE.Mesh(
        new THREE.CylinderGeometry(1.52, 1.56, 1.15, 28),
        absWhiteMat
      );
      bezel.position.set(siphonX, 4.95, portZ);
      bezel.castShadow = true;
      rootGroup.add(bezel);

      const plugBody = new THREE.Mesh(
        new THREE.CylinderGeometry(1.16, 1.2, 1.45, 28),
        yellowPlugMat
      );
      plugBody.position.set(siphonX, 5.95, portZ);
      plugBody.castShadow = true;
      rootGroup.add(plugBody);

      const plugCap = new THREE.Mesh(
        new THREE.CylinderGeometry(1.26, 1.22, 0.35, 28),
        yellowPlugMat
      );
      plugCap.position.set(siphonX, 6.62, portZ);
      rootGroup.add(plugCap);

      const pipeR = s.drainDn / 20;
      const pipeY = 3.2;
      const adapterZ = (90 - halfH) / 10;
      const adapter = new THREE.Mesh(
        new THREE.CylinderGeometry(pipeR + 0.32, pipeR + 0.28, 1.4, 24),
        absWhiteMat
      );
      adapter.rotation.x = Math.PI / 2;
      adapter.position.set(siphonX, pipeY, adapterZ);
      rootGroup.add(adapter);

      const bottomZ = halfH / 10;
      const drainLen = Math.max(2, bottomZ - (adapterZ + 0.6));
      const drainPipe = new THREE.Mesh(
        new THREE.CylinderGeometry(pipeR, pipeR, drainLen, 26),
        ppGreyMat
      );
      drainPipe.rotation.x = Math.PI / 2;
      drainPipe.position.set(siphonX, pipeY, adapterZ + 0.6 + drainLen / 2);
      drainPipe.castShadow = true;
      rootGroup.add(drainPipe);

      const bottomSocket = new THREE.Mesh(
        new THREE.CylinderGeometry(pipeR + 0.24, pipeR + 0.24, 1.4, 26),
        ppGreyMat
      );
      bottomSocket.rotation.x = Math.PI / 2;
      bottomSocket.position.set(siphonX, pipeY, bottomZ - 0.7);
      rootGroup.add(bottomSocket);
    }

    const dimMat = new THREE.LineBasicMaterial({ color: 0x2563eb });
    const railLeftU = rcX - railWidthMm / 20;
    const railRightU = rcX + railWidthMm / 20;
    const dimTopZ = railZ - railH / 2 - 1.2;

    dimensionsGroup.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(railLeftU, 0.2, railZ - railH / 2 - 0.2),
          new THREE.Vector3(railLeftU, 0.2, dimTopZ),
          new THREE.Vector3(railRightU, 0.2, dimTopZ),
          new THREE.Vector3(railRightU, 0.2, railZ - railH / 2 - 0.2),
        ]),
        dimMat
      )
    );
    const lblA = createDimSprite(THREE, `a=${railWidthMm} мм`);
    lblA.position.set(rcX, 0.45, dimTopZ - 0.35);
    dimensionsGroup.add(lblA);

    const dimRightX = railRightU + 1.0;
    dimensionsGroup.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(railRightU + 0.2, 0.2, railZ - railH / 2),
          new THREE.Vector3(dimRightX, 0.2, railZ - railH / 2),
          new THREE.Vector3(dimRightX, 0.2, railZ + railH / 2),
          new THREE.Vector3(railRightU + 0.2, 0.2, railZ + railH / 2),
        ]),
        dimMat
      )
    );
    const lblB = createDimSprite(THREE, `b=${railHeightMm} мм`);
    lblB.position.set(dimRightX + 1.4, 0.45, railZ);
    dimensionsGroup.add(lblB);

    if (s.mode === 'dual') {
      const eZ = railZ + railH / 2 + 1.4;
      const hx = -s.centerSpacingMm / 20;
      const cx = s.centerSpacingMm / 20;
      dimensionsGroup.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(hx, outletFrontY, railZ),
            new THREE.Vector3(hx, outletFrontY, eZ),
            new THREE.Vector3(cx, outletFrontY, eZ),
            new THREE.Vector3(cx, outletFrontY, railZ),
          ]),
          dimMat
        )
      );
      const lblE = createDimSprite(THREE, `e=${s.centerSpacingMm} мм`);
      lblE.position.set(0, outletFrontY + 0.3, eZ + 0.4);
      dimensionsGroup.add(lblE);
    }

    const dX = railRightU + 1.0;
    dimensionsGroup.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(dX, 0, railZ),
          new THREE.Vector3(dX, outletFrontY, railZ),
        ]),
        dimMat
      )
    );
    const lblD = createDimSprite(THREE, `c=22 · d=54 / ${depthMm} мм`);
    lblD.position.set(dX + 1.5, outletFrontY / 2, railZ);
    dimensionsGroup.add(lblD);

    applyVisualFlags();
  }

  rebuild(null);

  return {
    group: rootGroup,
    dimensionsGroup,
    updateState(state) {
      if (!state) return;
      if (state.xrayMode !== undefined) {
        currentXray = Boolean(state.xrayMode);
      }
      if (state.wireframe !== undefined) {
        currentWireframe = Boolean(state.wireframe);
      }
      if (state.waterOutletConfig) {
        const nextKey = JSON.stringify(normalizeState(state.waterOutletConfig));
        if (nextKey !== currentKey) {
          currentKey = nextKey;
          rebuild(state.waterOutletConfig);
          return;
        }
      }
      applyVisualFlags();
    },
  };
}
