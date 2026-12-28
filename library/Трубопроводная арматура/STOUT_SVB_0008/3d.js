/**
 * 3D-модель углового полнопроходного шарового крана STOUT SVB-0008 (DN15–DN25)
 * с соединением «американка» и ручкой «бабочка».
 * Масштаб: 1 ед. = 10 мм.
 * Единая система координат din_center_x_back_y_center_z:
 * - X: -L/2 .. +L/2 (лево = наруж. сгон «американка» PIPE_UNION)
 * - Y: 0 .. depth (глубина сзади вперёд; ось патрубков на Y = depth / 20)
 * - Z: -H_total/2 (верх ручки «бабочка») .. +H_total/2 (низ внутр. резьбы PIPE_BODY)
 */

const ANGLE_VALVE_SPECS = {
  15: {
    dn: 15,
    thread: '1/2"',
    l: 11.2,
    l1: 14.9,
    E: 33.7,
    N: 15.9,
    L: 60.4,
    L2: 63,
    H: 42,
    H1: 27.5,
    boreD: 15,
    sw: 25,
    kvs: '15.7',
    pn: '50 бар',
  },
  20: {
    dn: 20,
    thread: '3/4"',
    l: 13.0,
    l1: 16.0,
    E: 36.1,
    N: 20.1,
    L: 66.7,
    L2: 63,
    H: 46,
    H1: 35,
    boreD: 20,
    sw: 31,
    kvs: '26.5',
    pn: '50 бар',
  },
  25: {
    dn: 25,
    thread: '1"',
    l: 15.0,
    l1: 14.0,
    E: 45.7,
    N: 24.8,
    L: 79.9,
    L2: 73,
    H: 53,
    H1: 43.5,
    boreD: 25,
    sw: 38,
    kvs: '41.5',
    pn: '40 бар',
  },
};

function createNickelBumpTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 9500; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const shade = Math.floor(108 + Math.random() * 54);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(x, y, 1.4, 1.4);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function createThreadTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 16) {
      ctx.fillStyle = '#475569';
      ctx.fillRect(0, y, 256, 7);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(0, y + 7, 256, 5);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createBodyStampTexture(THREE, spec) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(canvas);

  const grad = ctx.createRadialGradient(220, 190, 30, 256, 256, 260);
  grad.addColorStop(0, '#e2e8f0');
  grad.addColorStop(0.55, '#cbd5e1');
  grad.addColorStop(1, '#94a3b8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  const cx = 256;
  ctx.save();
  ctx.translate(cx, 128);
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 10;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 6;
    const px = Math.cos(a) * 52;
    const py = Math.sin(a) * 52;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = '#334155';
  ctx.font = '900 54px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('S', 0, 3);
  ctx.restore();

  ctx.fillStyle = '#1e293b';
  ctx.font = '900 72px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(spec.thread, cx, 245);

  ctx.fillStyle = '#334155';
  ctx.font = '800 54px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`PN${spec.pn.replace(/\D/g, '')}`, cx, 326);

  ctx.fillStyle = '#475569';
  ctx.font = 'bold 34px "Segoe UI", Arial, sans-serif';
  ctx.fillText('CW617N · ITALY', cx, 396);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createRoundedHexGeometry(THREE, circumRadius, length, cornerRadius, chamferSize, boreRadius) {
  const shape = new THREE.Shape();
  const r = circumRadius;
  const cr = Math.min(cornerRadius, r * 0.25);
  const distToCenter = r - cr;

  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i;
    const vx = Math.cos(a) * distToCenter;
    const vy = Math.sin(a) * distToCenter;
    const startA = a - Math.PI / 6;
    const endA = a + Math.PI / 6;
    if (i === 0) {
      shape.moveTo(vx + Math.cos(startA) * cr, vy + Math.sin(startA) * cr);
    }
    shape.absarc(vx, vy, cr, startA, endA, false);
  }
  shape.closePath();

  if (boreRadius > 0.05) {
    const hole = new THREE.Path();
    hole.absarc(0, 0, boreRadius, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }

  const extrudeDepth = Math.max(0.1, length - chamferSize * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelThickness: chamferSize,
    bevelSize: chamferSize * 0.82,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -extrudeDepth / 2);
  return geo;
}

function disposeChildren(parent) {
  while (parent.children.length > 0) {
    const child = parent.children[0];
    parent.remove(child);
    child.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if (m.map) m.map.dispose();
          if (m.bumpMap) m.bumpMap.dispose();
          m.dispose();
        });
      }
    });
  }
}

export default function createModel(THREE) {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'STOUT_SVB_0008_Root';

  const dimensionsGroup = new THREE.Group();
  dimensionsGroup.name = 'STOUT_SVB_0008_Dimensions';
  dimensionsGroup.visible = false;

  const nickelBumpTex = createNickelBumpTexture(THREE);
  const threadTex = createThreadTexture(THREE);

  let currentDn = 20;
  let currentAngleDeg = 0;
  let currentXray = false;
  let currentWireframe = false;

  let handlePivot = null;
  let ballPivot = null;
  let currentRad = 0;
  let targetRad = 0;

  function buildValveForDn(dn) {
    disposeChildren(rootGroup);
    disposeChildren(dimensionsGroup);

    const spec = ANGLE_VALVE_SPECS[dn] || ANGLE_VALVE_SPECS[20];
    const W = spec.L / 10;
    const Htotal = (spec.H + spec.H1) / 10;
    const D = (spec.L2 + 2) / 10;

    const halfW = W / 2;
    const halfH = Htotal / 2;
    const cx = spec.E / 10 - halfW;
    const py = D / 2;
    const cz = spec.H1 / 10 - halfH;

    const boreR = spec.boreD / 20;
    const malePipeR = (spec.boreD * 0.5 + 3.2) / 10;
    const bodyR = (spec.N * 0.96) / 10;
    const swCircumR = (spec.sw / (2 * Math.cos(Math.PI / 6))) / 10;
    const unionNutR = Math.max(swCircumR * 1.04, (spec.boreD * 0.78) / 10);

    const valveGroup = new THREE.Group();
    valveGroup.position.set(cx, py, cz);

    const nickelBodyMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.34,
      metalness: 0.86,
      bumpMap: nickelBumpTex,
      bumpScale: 0.012,
      transparent: currentXray,
      opacity: currentXray ? 0.32 : 1.0,
      depthWrite: !currentXray,
      wireframe: currentWireframe,
    });

    const nickelMachinedMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.2,
      metalness: 0.92,
      transparent: currentXray,
      opacity: currentXray ? 0.35 : 1.0,
      depthWrite: !currentXray,
      wireframe: currentWireframe,
    });

    const threadMat = new THREE.MeshStandardMaterial({
      map: threadTex,
      roughness: 0.28,
      metalness: 0.86,
      side: THREE.DoubleSide,
      wireframe: currentWireframe,
    });

    const chromeBallMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.1,
      metalness: 0.96,
      wireframe: currentWireframe,
    });

    const ptfeSeatMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.45,
      metalness: 0.02,
      wireframe: currentWireframe,
    });

    const blackHandleMat = new THREE.MeshStandardMaterial({
      color: 0x1b1d22,
      roughness: 0.36,
      metalness: 0.14,
      wireframe: currentWireframe,
    });

    const chromeHardwareMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.18,
      metalness: 0.94,
      wireframe: currentWireframe,
    });

    const darkBoreMat = new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      side: THREE.DoubleSide,
    });

    // 1. Сферически-цилиндрический корпус шаровой камеры + маркировка [S] STOUT
    const chamberMesh = new THREE.Mesh(
      new THREE.SphereGeometry(bodyR, 36, 28),
      nickelBodyMat
    );
    chamberMesh.scale.set(1.02, 0.94, 1.04);
    chamberMesh.castShadow = true;
    chamberMesh.receiveShadow = true;
    chamberMesh.userData.isValveShell = true;
    valveGroup.add(chamberMesh);

    const stampTex = createBodyStampTexture(THREE, spec);
    const stampMat = new THREE.MeshStandardMaterial({
      map: stampTex,
      roughness: 0.32,
      metalness: 0.72,
      transparent: currentXray,
      opacity: currentXray ? 0.3 : 1.0,
      wireframe: currentWireframe,
    });
    const stampR = bodyR * 0.72;
    const frontStamp = new THREE.Mesh(new THREE.CircleGeometry(stampR, 32), stampMat);
    frontStamp.position.set(0.08, bodyR * 0.94 + 0.015, 0);
    frontStamp.rotation.x = -Math.PI / 2;
    frontStamp.userData.isValveShell = true;
    valveGroup.add(frontStamp);

    // 2. Внутренний полнопроходной шар + сёдла PTFE (видны в X-Ray разрезе)
    const seatGeo = new THREE.TorusGeometry(boreR * 1.06, boreR * 0.14, 12, 32);
    const leftSeat = new THREE.Mesh(seatGeo, ptfeSeatMat);
    leftSeat.rotation.y = Math.PI / 2;
    leftSeat.position.x = -boreR * 1.15;
    valveGroup.add(leftSeat);

    const bottomSeat = new THREE.Mesh(seatGeo, ptfeSeatMat);
    bottomSeat.position.z = boreR * 1.15;
    valveGroup.add(bottomSeat);

    ballPivot = new THREE.Group();
    const ballR = boreR * 1.32;
    const ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(ballR, 32, 24),
      chromeBallMat
    );
    ballPivot.add(ballMesh);

    const boreChannelMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.5,
      metalness: 0.25,
    });
    const leftHoleDisk = new THREE.Mesh(
      new THREE.CylinderGeometry(boreR * 0.88, boreR * 0.88, 0.08, 24),
      boreChannelMat
    );
    leftHoleDisk.rotation.z = Math.PI / 2;
    leftHoleDisk.position.x = -ballR * 0.95;
    ballPivot.add(leftHoleDisk);

    const rightHoleDisk = new THREE.Mesh(
      new THREE.CylinderGeometry(boreR * 0.88, boreR * 0.88, 0.08, 24),
      boreChannelMat
    );
    rightHoleDisk.rotation.z = Math.PI / 2;
    rightHoleDisk.position.x = ballR * 0.95;
    ballPivot.add(rightHoleDisk);

    ballPivot.rotation.z = currentRad;
    valveGroup.add(ballPivot);

    // 3. Левый патрубок с разборным соединением «американка» (от -X к 0)
    const branchDistLeft = spec.E / 10;
    const nippleLen = (spec.l1 + 2.5) / 10;
    const nutW = Math.min(1.15, Math.max(0.65, (spec.E - (spec.l1 + 2.5)) * 0.055));
    const nippleStart = -branchDistLeft;
    const nutCenterX = nippleStart + nippleLen - 0.12 + nutW / 2;
    const neckStart = nippleStart + nippleLen - 0.12 + nutW;
    const neckLen = Math.max(0.35, -neckStart);

    const nippleGeo = new THREE.CylinderGeometry(
      malePipeR,
      malePipeR,
      nippleLen,
      28,
      1,
      true
    );
    nippleGeo.rotateZ(Math.PI / 2);
    const nippleMesh = new THREE.Mesh(nippleGeo, nickelBodyMat);
    nippleMesh.position.x = nippleStart + nippleLen / 2;
    nippleMesh.castShadow = true;
    nippleMesh.userData.isValveShell = true;
    valveGroup.add(nippleMesh);

    const nippleFace = new THREE.Mesh(
      new THREE.RingGeometry(boreR, malePipeR, 32),
      nickelMachinedMat
    );
    nippleFace.rotation.y = -Math.PI / 2;
    nippleFace.position.x = nippleStart;
    valveGroup.add(nippleFace);

    const nippleBoreWall = new THREE.Mesh(
      new THREE.CylinderGeometry(boreR, boreR, nippleLen + nutW, 24, 1, true),
      darkBoreMat
    );
    nippleBoreWall.rotation.z = Math.PI / 2;
    nippleBoreWall.position.x = nippleStart + (nippleLen + nutW) / 2;
    valveGroup.add(nippleBoreWall);

    const extPitch = 0.15;
    const extTurns = Math.floor((spec.l1 / 10 - 0.15) / extPitch);
    const extRingGeo = new THREE.TorusGeometry(malePipeR * 1.01, 0.032, 8, 28);
    extRingGeo.rotateY(Math.PI / 2);
    for (let t = 0; t < extTurns; t++) {
      const ring = new THREE.Mesh(extRingGeo, nickelMachinedMat);
      ring.position.x = nippleStart + 0.14 + t * extPitch;
      valveGroup.add(ring);
    }

    const nutGeo = createRoundedHexGeometry(
      THREE,
      unionNutR,
      nutW,
      unionNutR * 0.14,
      0.06,
      malePipeR * 0.95
    );
    nutGeo.rotateY(Math.PI / 2);
    const nutMesh = new THREE.Mesh(nutGeo, nickelMachinedMat);
    nutMesh.position.x = nutCenterX;
    nutMesh.castShadow = true;
    nutMesh.receiveShadow = true;
    nutMesh.userData.isValveShell = true;
    valveGroup.add(nutMesh);

    const leftNeckGeo = new THREE.CylinderGeometry(
      malePipeR * 1.12,
      malePipeR * 1.15,
      neckLen + 0.18,
      28
    );
    leftNeckGeo.rotateZ(Math.PI / 2);
    const leftNeckMesh = new THREE.Mesh(leftNeckGeo, nickelBodyMat);
    leftNeckMesh.position.x = neckStart + neckLen / 2;
    leftNeckMesh.castShadow = true;
    leftNeckMesh.userData.isValveShell = true;
    valveGroup.add(leftNeckMesh);

    // 4. Нижний патрубок корпуса (внутр. резьба G/Rp + шестигранник SW)
    const branchDistBottom = spec.H / 10;
    const hexH = Math.min(1.4, (spec.l + 1.5) / 10);
    const neckBotStart = bodyR * 0.45;
    const neckBotEnd = branchDistBottom - hexH;
    const neckBotH = Math.max(0.35, neckBotEnd - neckBotStart + 0.15);

    const botNeckGeo = new THREE.CylinderGeometry(
      malePipeR * 1.08,
      malePipeR * 1.12,
      neckBotH,
      28
    );
    botNeckGeo.rotateX(Math.PI / 2);
    const botNeckMesh = new THREE.Mesh(botNeckGeo, nickelBodyMat);
    botNeckMesh.position.z = (neckBotStart + neckBotEnd) / 2;
    botNeckMesh.castShadow = true;
    botNeckMesh.userData.isValveShell = true;
    valveGroup.add(botNeckMesh);

    const botHexGeo = createRoundedHexGeometry(
      THREE,
      swCircumR,
      hexH,
      swCircumR * 0.14,
      0.065,
      boreR * 1.04
    );
    const botHexMesh = new THREE.Mesh(botHexGeo, nickelMachinedMat);
    botHexMesh.position.z = branchDistBottom - hexH / 2;
    botHexMesh.castShadow = true;
    botHexMesh.receiveShadow = true;
    botHexMesh.userData.isValveShell = true;
    valveGroup.add(botHexMesh);

    const botFaceRing = new THREE.Mesh(
      new THREE.RingGeometry(boreR * 1.03, swCircumR * 0.86, 32),
      nickelMachinedMat
    );
    botFaceRing.position.z = branchDistBottom + 0.002;
    valveGroup.add(botFaceRing);

    const intBoreDepth = spec.l / 10 + 0.3;
    const intBoreMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(boreR * 1.04, boreR * 1.04, intBoreDepth, 28, 1, true),
      threadMat
    );
    intBoreMesh.rotation.x = Math.PI / 2;
    intBoreMesh.position.z = branchDistBottom - intBoreDepth / 2;
    valveGroup.add(intBoreMesh);

    const intPitch = 0.15;
    const intTurns = Math.floor((spec.l / 10 - 0.18) / intPitch);
    const intRingGeo = new THREE.TorusGeometry(boreR * 1.0, 0.032, 8, 28);
    for (let t = 0; t < intTurns; t++) {
      const ring = new THREE.Mesh(intRingGeo, nickelMachinedMat);
      ring.position.z = branchDistBottom - 0.14 - t * intPitch;
      valveGroup.add(ring);
    }

    // 5. Верхний шток (вдоль -Z) и поворотная ручка «бабочка» (верх на Z = -spec.H1/10)
    const branchDistTop = spec.H1 / 10;
    const stemTopDist = bodyR * 0.85;
    const collarH = 0.46;
    const collarCenterZ = -(stemTopDist + collarH / 2);

    const stemCollarMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.6, 0.66, collarH, 24),
      nickelMachinedMat
    );
    stemCollarMesh.rotation.x = Math.PI / 2;
    stemCollarMesh.position.z = collarCenterZ;
    stemCollarMesh.userData.isValveShell = true;
    valveGroup.add(stemCollarMesh);

    const stemShaftMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.26, branchDistTop - 0.25, 16),
      chromeHardwareMat
    );
    stemShaftMesh.rotation.x = Math.PI / 2;
    stemShaftMesh.position.z = -(branchDistTop - 0.25) / 2;
    valveGroup.add(stemShaftMesh);

    // Поворотный узел ручки «бабочка» (вращается вокруг оси Z от 0° до 90°)
    handlePivot = new THREE.Group();
    const wingBottomDist = stemTopDist + collarH;
    const wingTopDist = branchDistTop - 0.22;
    const wingH = Math.max(0.55, wingTopDist - wingBottomDist);
    const wingMidZ = -(wingBottomDist + wingTopDist) / 2;
    handlePivot.position.z = wingMidZ;

    const wingHalfSpan = Math.min(spec.L2 / 20, (spec.L - spec.E) / 10 - 0.04);
    const wingShape = new THREE.Shape();
    const wh = wingH / 2;
    const innerW = 0.72;
    wingShape.moveTo(-innerW, -wh);
    wingShape.lineTo(innerW, -wh);
    wingShape.lineTo(wingHalfSpan * 0.92, wh - 0.28);
    wingShape.quadraticCurveTo(wingHalfSpan, wh, wingHalfSpan * 0.82, wh);
    wingShape.lineTo(0.65, wh * 0.25);
    wingShape.lineTo(-0.65, wh * 0.25);
    wingShape.lineTo(-wingHalfSpan * 0.82, wh);
    wingShape.quadraticCurveTo(-wingHalfSpan, wh, -wingHalfSpan * 0.92, wh - 0.28);
    wingShape.closePath();

    if (wingHalfSpan > 1.8 && wingH > 0.75) {
      [-1, 1].forEach((dir) => {
        const slotHole = new THREE.Path();
        const x1 = dir * 1.15;
        const x2 = dir * (wingHalfSpan * 0.76);
        const xa = Math.min(x1, x2);
        const xb = Math.max(x1, x2);
        slotHole.moveTo(xa, -wh * 0.22);
        slotHole.lineTo(xb, wh * 0.05);
        slotHole.lineTo(xb, wh * 0.48);
        slotHole.lineTo(xa, wh * 0.14);
        slotHole.closePath();
        wingShape.holes.push(slotHole);
      });
    }

    const wingThick = 0.72;
    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      steps: 1,
      depth: wingThick - 0.08,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    wingGeo.translate(0, 0, -(wingThick - 0.08) / 2);
    wingGeo.rotateX(-Math.PI / 2);

    const wingMesh = new THREE.Mesh(wingGeo, blackHandleMat);
    wingMesh.castShadow = true;
    wingMesh.receiveShadow = true;
    handlePivot.add(wingMesh);

    const hubMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.66, 0.62, wingH * 0.96, 24),
      blackHandleMat
    );
    hubMesh.rotation.x = Math.PI / 2;
    hubMesh.castShadow = true;
    handlePivot.add(hubMesh);

    const washerMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 0.12, 20),
      chromeHardwareMat
    );
    washerMesh.rotation.x = Math.PI / 2;
    washerMesh.position.z = -wh - 0.04;
    handlePivot.add(washerMesh);

    const topNutMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.3, 0.2, 6),
      chromeHardwareMat
    );
    topNutMesh.rotation.x = Math.PI / 2;
    topNutMesh.position.z = -wh - 0.16;
    handlePivot.add(topNutMesh);

    handlePivot.rotation.z = currentRad;
    valveGroup.add(handlePivot);
    rootGroup.add(valveGroup);

    // 6. 3D-размерные линии по паспорту SVB-0008 (L, E, N, H, H1, SW, G)
    const dimsSub = new THREE.Group();
    dimsSub.position.set(cx, py, cz);

    const createDimLabel = (text) => {
      const c = document.createElement('canvas');
      c.width = 280;
      c.height = 68;
      const g = c.getContext('2d');
      if (g) {
        g.fillStyle = 'rgba(255, 255, 255, 0.95)';
        g.beginPath();
        g.roundRect(8, 8, 264, 52, 12);
        g.fill();
        g.strokeStyle = '#0284c7';
        g.lineWidth = 3;
        g.stroke();
        g.fillStyle = '#0369a1';
        g.font = 'bold 24px "Segoe UI", Arial, sans-serif';
        g.textAlign = 'center';
        g.fillText(text, 140, 42);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
      sprite.scale.set(2.4, 0.58, 1);
      return sprite;
    };

    const dimMat = new THREE.LineBasicMaterial({ color: 0x0284c7 });

    const lPts = [
      new THREE.Vector3(-branchDistLeft, 0, branchDistBottom + 0.2),
      new THREE.Vector3(-branchDistLeft, 0, branchDistBottom + 1.1),
      new THREE.Vector3(W - branchDistLeft, 0, branchDistBottom + 1.1),
      new THREE.Vector3(W - branchDistLeft, 0, branchDistBottom + 0.2),
    ];
    dimsSub.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(lPts), dimMat));
    const lblL = createDimLabel(`L = ${spec.L} мм`);
    lblL.position.set(W / 2 - branchDistLeft, 0, branchDistBottom + 1.45);
    dimsSub.add(lblL);

    const hPts = [
      new THREE.Vector3(spec.N / 10 + 0.5, 0, -branchDistTop),
      new THREE.Vector3(spec.N / 10 + 1.5, 0, -branchDistTop),
      new THREE.Vector3(spec.N / 10 + 1.5, 0, branchDistBottom),
      new THREE.Vector3(spec.N / 10 + 0.5, 0, branchDistBottom),
    ];
    dimsSub.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(hPts), dimMat));
    const lblH = createDimLabel(`H=${spec.H} / H1=${spec.H1}`);
    lblH.position.set(spec.N / 10 + 2.6, 0, (branchDistBottom - branchDistTop) / 2);
    dimsSub.add(lblH);

    const lblThread = createDimLabel(`G ${spec.thread} · SW=${spec.sw}`);
    lblThread.position.set(-branchDistLeft - 1.2, 0, -boreR - 0.8);
    dimsSub.add(lblThread);

    dimensionsGroup.add(dimsSub);
  }

  buildValveForDn(currentDn);

  return {
    group: rootGroup,
    dimensionsGroup,
    updateState(state) {
      const nextDn = typeof state.dnSize === 'number' ? state.dnSize : currentDn;
      const nextAngle =
        typeof state.handleAngleDeg === 'number'
          ? Math.max(0, Math.min(90, state.handleAngleDeg))
          : currentAngleDeg;
      const nextXray = typeof state.xrayMode === 'boolean' ? state.xrayMode : currentXray;
      const nextWire = typeof state.wireframe === 'boolean' ? state.wireframe : currentWireframe;

      currentAngleDeg = nextAngle;
      targetRad = (currentAngleDeg * Math.PI) / 180;

      const dnChanged = nextDn !== currentDn;
      const xrayChanged = nextXray !== currentXray;
      const wireChanged = nextWire !== currentWireframe;

      currentDn = nextDn;
      currentXray = nextXray;
      currentWireframe = nextWire;

      if (dnChanged) {
        buildValveForDn(currentDn);
        return;
      }

      if (xrayChanged || wireChanged) {
        rootGroup.traverse((child) => {
          if (child.isMesh && child.material) {
            const mats = Array.isArray(child.material) ? child.material : [child.material];
            mats.forEach((m) => {
              if (xrayChanged && child.userData.isValveShell) {
                m.transparent = currentXray;
                m.opacity = currentXray ? 0.32 : 1.0;
                m.depthWrite = !currentXray;
                m.needsUpdate = true;
              }
              if (wireChanged && 'wireframe' in m) {
                m.wireframe = currentWireframe;
              }
            });
          }
        });
      }
    },
    tick(delta) {
      const step = Math.min(1, delta * 14);
      currentRad += (targetRad - currentRad) * step;
      if (handlePivot) handlePivot.rotation.z = currentRad;
      if (ballPivot) ballPivot.rotation.z = currentRad;
    },
  };
}
