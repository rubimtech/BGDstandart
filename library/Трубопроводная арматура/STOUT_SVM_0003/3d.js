/**
 * 3D-модель 3-ходового смесительного клапана STOUT SVM-0003 (DN15–DN50)
 * Масштаб: 1 ед. = 10 мм.
 * Ориентация:
 * - Дно корпуса на Y = 0
 * - Ось трубных патрубков: Y = pipeAxisYMm/10, Z = (centerY - svgHeightMm/2)/10
 * - Порты: Лево (-X) = MIX, Право (+X) = HOT, Верх (-Z) = COLD
 * - Шкала 0..10 и поворотная рукоятка сверху (+Y)
 */

const VALVE_SPECS = {
  15: { dn: 15, thread: '1/2"', H: 72, H1: 28, H2: 35, L: 80, kvs: '2.5' },
  20: { dn: 20, thread: '3/4"', H: 72, H1: 28, H2: 35, L: 80, kvs: '6.3' },
  25: { dn: 25, thread: '1"', H: 72, H1: 28, H2: 35, L: 82, kvs: '10.0' },
  32: { dn: 32, thread: '1 1/4"', H: 74, H1: 28, H2: 37, L: 85, kvs: '16.0' },
  40: { dn: 40, thread: '1 1/2"', H: 80, H1: 28, H2: 42, L: 116, kvs: '25.0' },
  50: { dn: 50, thread: '2"', H: 80, H1: 28, H2: 43, L: 125, kvs: '40.0' },
};

function createCastBrassMicroTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 12000; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const shade = Math.floor(95 + Math.random() * 75);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(x, y, 1.5, 1.5);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

function createBrassThreadTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#7c5d20';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 16) {
      ctx.fillStyle = '#3b2908';
      ctx.fillRect(0, y, 256, 7);
      ctx.fillStyle = '#ebd082';
      ctx.fillRect(0, y + 7, 256, 5);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createScalePlateTexture(THREE, spec) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(canvas);

  // Светло-алюминиевая основа пластины (как на фото STOUT SVM-0003)
  const grad = ctx.createLinearGradient(0, 0, 1024, 1024);
  grad.addColorStop(0, '#f1f5f9');
  grad.addColorStop(0.5, '#e2e8f0');
  grad.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 1024);

  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 1024; i += 6) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(1024, i);
    ctx.stroke();
  }

  const cx = 512;
  const cy = 512;

  // Внешнее кольцо и тонкая кайма
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, 455, 0, Math.PI * 2);
  ctx.stroke();

  // Верхне-правый сектор шкалы 10..0 (от -PI/2 сверху по часовой до 0 справа)
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 445, -Math.PI * 0.56, Math.PI * 0.06);
  ctx.arc(cx, cy, 315, Math.PI * 0.06, -Math.PI * 0.56, true);
  ctx.closePath();
  ctx.fillStyle = '#dde3ea';
  ctx.fill();
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  // Риски шкалы 0..10 (0 справа = 0 rad, 10 сверху = -PI/2 rad)
  for (let step = 0; step <= 10; step++) {
    const a = -(step / 10) * (Math.PI * 0.5);
    const rIn = 322;
    const rOut = step % 5 === 0 || step === 1 || step === 9 ? 358 : 344;
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = step % 5 === 0 ? 7 : 4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
    ctx.lineTo(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
    ctx.stroke();
  }

  const marks = [
    { val: '10', step: 10 },
    { val: '9', step: 9 },
    { val: '7', step: 7 },
    { val: '5', step: 5 },
    { val: '3', step: 3 },
    { val: '1', step: 1 },
    { val: '0', step: 0 },
  ];

  ctx.fillStyle = '#334155';
  ctx.font = 'bold 54px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  marks.forEach((m) => {
    const a = -(m.step / 10) * (Math.PI * 0.5);
    const rTxt = 398;
    const tx = cx + Math.cos(a) * rTxt;
    const ty = cy + Math.sin(a) * rTxt;
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillText(m.val, 0, 0);
    ctx.restore();
  });

  // Вертикальная надпись MADE IN ITALY и Kv слева (-X)
  ctx.save();
  ctx.translate(108, cy);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#475569';
  ctx.font = 'bold 34px "Segoe UI", Arial, sans-serif';
  ctx.fillText('MADE IN ITALY', 0, -22);
  ctx.font = 'bold 32px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`Kv ${spec.kvs} · DN${spec.dn}`, 0, 22);
  ctx.restore();

  // Логотип [S] STOUT на нижней полке (+Z)
  ctx.save();
  ctx.translate(cx - 105, 892);
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 8;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 6;
    const px = Math.cos(a) * 40;
    const py = Math.sin(a) * 40;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = '#475569';
  ctx.font = '900 40px "Segoe UI", Arial, sans-serif';
  ctx.fillText('S', 0, 2);
  ctx.restore();

  ctx.save();
  ctx.fillStyle = '#475569';
  ctx.font = '900 54px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('STOUT', cx - 35, 894);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function disposeChildren(THREE, parent) {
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
  rootGroup.name = 'STOUT_SVM_0003_Root';

  const dimensionsGroup = new THREE.Group();
  dimensionsGroup.name = 'STOUT_SVM_0003_Dimensions';
  dimensionsGroup.visible = false;

  const castBumpTex = createCastBrassMicroTexture(THREE);
  const threadTex = createBrassThreadTexture(THREE);

  let currentDn = 20;
  let currentMix = 5;
  let currentXray = false;
  let currentWireframe = false;

  let knobPivot = null;
  let rotorPivot = null;
  let currentKnobAngle = (currentMix / 10) * (Math.PI * 0.5);
  let targetKnobAngle = currentKnobAngle;

  function buildValveForDn(dn) {
    disposeChildren(THREE, rootGroup);
    disposeChildren(THREE, dimensionsGroup);

    const s = VALVE_SPECS[dn] || VALVE_SPECS[20];
    const L = s.L / 10;
    const H = s.H / 10;
    const H1 = s.H1 / 10;
    const H2 = s.H2 / 10;

    const portOuterR = 1.25 + (s.dn - 15) * 0.026;
    const portInnerR = portOuterR * 0.68;
    const bodyRadius = portOuterR * 1.15;
    const bodyBottomY = -portOuterR * 1.05;

    const topSpanMm = +(0.47 * s.L).toFixed(1);
    const svgHeightMm = +(topSpanMm + 32.5).toFixed(1);
    const pipeAxisYMm = +(portOuterR * 10 * 1.05).toFixed(1);
    const zOffset = (topSpanMm - svgHeightMm / 2) / 10;
    const yOffset = pipeAxisYMm / 10;

    const valveGroup = new THREE.Group();
    valveGroup.position.set(0, yOffset, zOffset);

    const brassCastMat = new THREE.MeshStandardMaterial({
      color: 0xc89b3c,
      roughness: 0.56,
      metalness: 0.76,
      bumpMap: castBumpTex,
      bumpScale: 0.018,
      transparent: currentXray,
      opacity: currentXray ? 0.34 : 1.0,
      wireframe: currentWireframe,
    });

    const brassMachinedMat = new THREE.MeshStandardMaterial({
      color: 0xdfb658,
      roughness: 0.24,
      metalness: 0.88,
      transparent: currentXray,
      opacity: currentXray ? 0.34 : 1.0,
      wireframe: currentWireframe,
    });

    const brassThreadRingMat = new THREE.MeshStandardMaterial({
      color: 0xe6c165,
      roughness: 0.22,
      metalness: 0.9,
      wireframe: currentWireframe,
    });

    const threadMat = new THREE.MeshStandardMaterial({
      map: threadTex,
      roughness: 0.28,
      metalness: 0.84,
      side: THREE.DoubleSide,
      wireframe: currentWireframe,
    });

    const blackKnobMat = new THREE.MeshStandardMaterial({
      color: 0x18191c,
      roughness: 0.34,
      metalness: 0.08,
      wireframe: currentWireframe,
    });

    const chromeSteelMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.2,
      metalness: 0.92,
      wireframe: currentWireframe,
    });

    // 1. Центральная литая латунная камера
    const chamberHeight = H2 - bodyBottomY - 0.36;
    const chamberMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(bodyRadius, bodyRadius * 0.98, chamberHeight, 36),
      brassCastMat
    );
    chamberMesh.position.y = bodyBottomY + chamberHeight / 2;
    chamberMesh.castShadow = true;
    chamberMesh.receiveShadow = true;
    chamberMesh.userData.isBrassBody = true;
    valveGroup.add(chamberMesh);

    const bottomCap = new THREE.Mesh(
      new THREE.CylinderGeometry(bodyRadius * 0.95, bodyRadius * 0.88, 0.14, 36),
      brassMachinedMat
    );
    bottomCap.position.y = bodyBottomY + 0.05;
    bottomCap.userData.isBrassBody = true;
    valveGroup.add(bottomCap);

    // 2. Три резьбовых патрубка с шестигранниками и резьбой G
    const buildHexPort = (lengthFromCenter, rotY) => {
      const portGroup = new THREE.Group();
      portGroup.rotation.y = rotY;

      const hexLen = Math.min(1.48, lengthFromCenter * 0.4);
      const neckLen = Math.max(0.2, lengthFromCenter - hexLen);
      const hexStartX = lengthFromCenter - hexLen;

      const neckGeo = new THREE.CylinderGeometry(
        portOuterR * 0.85,
        portOuterR * 0.91,
        neckLen + 0.22,
        28
      );
      neckGeo.rotateZ(Math.PI / 2);
      const neckMesh = new THREE.Mesh(neckGeo, brassCastMat);
      neckMesh.position.x = (neckLen - 0.1) / 2;
      neckMesh.castShadow = true;
      neckMesh.receiveShadow = true;
      neckMesh.userData.isBrassBody = true;
      portGroup.add(neckMesh);

      const hexShape = new THREE.Shape();
      const cornerR = portOuterR * 0.14;
      const distToVertex = portOuterR - cornerR;

      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        const cx = Math.cos(a) * distToVertex;
        const cy = Math.sin(a) * distToVertex;
        const startAngle = a - Math.PI / 6;
        const endAngle = a + Math.PI / 6;
        if (i === 0) {
          hexShape.moveTo(cx + Math.cos(startAngle) * cornerR, cy + Math.sin(startAngle) * cornerR);
        }
        hexShape.absarc(cx, cy, cornerR, startAngle, endAngle, false);
      }
      hexShape.closePath();

      const boreHolePath = new THREE.Path();
      boreHolePath.absarc(0, 0, portInnerR * 1.03, 0, Math.PI * 2, true);
      hexShape.holes.push(boreHolePath);

      const chamferSize = 0.085;
      const hexGeo = new THREE.ExtrudeGeometry(hexShape, {
        steps: 1,
        depth: hexLen - chamferSize * 2,
        bevelEnabled: true,
        bevelThickness: chamferSize,
        bevelSize: chamferSize * 0.85,
        bevelSegments: 3,
      });
      hexGeo.rotateY(Math.PI / 2);
      hexGeo.translate(hexStartX + chamferSize, 0, 0);

      const hexMesh = new THREE.Mesh(hexGeo, brassCastMat);
      hexMesh.castShadow = true;
      hexMesh.receiveShadow = true;
      hexMesh.userData.isBrassBody = true;
      portGroup.add(hexMesh);

      const chamferConeGeo = new THREE.CylinderGeometry(
        portOuterR * 0.86,
        portOuterR * 0.94,
        0.12,
        36,
        1,
        true
      );
      chamferConeGeo.rotateZ(-Math.PI / 2);
      const chamferConeMesh = new THREE.Mesh(chamferConeGeo, brassMachinedMat);
      chamferConeMesh.position.x = lengthFromCenter - 0.055;
      chamferConeMesh.userData.isBrassBody = true;
      portGroup.add(chamferConeMesh);

      const leadInChamferGeo = new THREE.CylinderGeometry(
        portInnerR * 1.08,
        portInnerR * 0.98,
        0.14,
        32,
        1,
        true
      );
      leadInChamferGeo.rotateZ(-Math.PI / 2);
      const leadInMesh = new THREE.Mesh(leadInChamferGeo, brassMachinedMat);
      leadInMesh.position.x = lengthFromCenter - 0.06;
      portGroup.add(leadInMesh);

      const boreDepth = hexLen + neckLen * 0.52;
      const boreGeo = new THREE.CylinderGeometry(
        portInnerR * 1.02,
        portInnerR * 1.02,
        boreDepth,
        36,
        1,
        true
      );
      boreGeo.rotateZ(Math.PI / 2);
      const boreMesh = new THREE.Mesh(boreGeo, threadMat);
      boreMesh.position.x = lengthFromCenter - boreDepth / 2;
      portGroup.add(boreMesh);

      const threadPitch = 0.14;
      const numThreads = Math.floor((boreDepth - 0.25) / threadPitch);
      const singleTurnGeo = new THREE.TorusGeometry(portInnerR * 0.985, 0.036, 10, 36);
      singleTurnGeo.rotateY(Math.PI / 2);

      for (let t = 0; t < numThreads; t++) {
        const turnMesh = new THREE.Mesh(singleTurnGeo, brassThreadRingMat);
        turnMesh.position.x = lengthFromCenter - 0.16 - t * threadPitch;
        portGroup.add(turnMesh);
      }

      const darkBore = new THREE.Mesh(
        new THREE.CircleGeometry(portInnerR * 1.01, 28),
        new THREE.MeshBasicMaterial({ color: 0x1a1306 })
      );
      darkBore.rotation.y = Math.PI / 2;
      darkBore.position.x = lengthFromCenter - boreDepth + 0.02;
      portGroup.add(darkBore);

      return portGroup;
    };

    const halfL = L / 2;
    valveGroup.add(buildHexPort(halfL, 0)); // Право (+X) HOT
    valveGroup.add(buildHexPort(halfL, Math.PI)); // Лево (-X) MIX
    valveGroup.add(buildHexPort(halfL * 0.94, Math.PI / 2)); // Верх (-Z) COLD

    // 3. Внутренний поворотный секторный затвор (виден в режиме разреза)
    rotorPivot = new THREE.Group();
    const rotorDrum = new THREE.Mesh(
      new THREE.CylinderGeometry(
        portInnerR * 0.96,
        portInnerR * 0.96,
        portInnerR * 1.85,
        24,
        1,
        false,
        Math.PI * 0.9,
        Math.PI * 1.15
      ),
      brassMachinedMat
    );
    rotorPivot.add(rotorDrum);

    const rotorShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, H2 + 0.6, 16),
      chromeSteelMat
    );
    rotorShaft.position.y = H2 / 2;
    rotorPivot.add(rotorShaft);
    rotorPivot.rotation.y = currentKnobAngle;
    valveGroup.add(rotorPivot);

    // 4. Монолитный квадратный фланец с 4 проушинами M6
    const flangeThickness = 0.36;
    const flangeW = 4.65;
    const fw = flangeW / 2;
    const earOffset = fw + 0.34;
    const earOuterR = 0.56;
    const earHoleR = 0.27;

    const flangeGroup = new THREE.Group();
    flangeGroup.position.y = H2 - flangeThickness / 2;

    const flangeShape = new THREE.Shape();
    const earCenters = [
      [-earOffset, -earOffset],
      [earOffset, -earOffset],
      [earOffset, earOffset],
      [-earOffset, earOffset],
    ];

    flangeShape.moveTo(-fw + 0.55, -fw);
    flangeShape.lineTo(fw - 0.55, -fw);
    flangeShape.absarc(earCenters[1][0], earCenters[1][1], earOuterR, -Math.PI * 0.72, Math.PI * 0.22, false);
    flangeShape.lineTo(fw, fw - 0.55);
    flangeShape.absarc(earCenters[2][0], earCenters[2][1], earOuterR, -Math.PI * 0.22, Math.PI * 0.72, false);
    flangeShape.lineTo(-fw + 0.55, fw);
    flangeShape.absarc(earCenters[3][0], earCenters[3][1], earOuterR, Math.PI * 0.28, Math.PI * 1.22, false);
    flangeShape.lineTo(-fw, -fw + 0.55);
    flangeShape.absarc(earCenters[0][0], earCenters[0][1], earOuterR, Math.PI * 0.78, Math.PI * 1.72, false);
    flangeShape.closePath();

    earCenters.forEach(([ex, ez]) => {
      const holePath = new THREE.Path();
      holePath.absarc(ex, ez, earHoleR, 0, Math.PI * 2, true);
      flangeShape.holes.push(holePath);
    });

    const plateGeo = new THREE.ExtrudeGeometry(flangeShape, {
      steps: 1,
      depth: flangeThickness - 0.06,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 2,
    });
    plateGeo.rotateX(Math.PI / 2);
    plateGeo.translate(0, flangeThickness / 2 - 0.03, 0);

    const plateMesh = new THREE.Mesh(plateGeo, brassCastMat);
    plateMesh.castShadow = true;
    plateMesh.receiveShadow = true;
    plateMesh.userData.isBrassBody = true;
    flangeGroup.add(plateMesh);

    const earThreadRingGeo = new THREE.TorusGeometry(earHoleR * 0.96, 0.022, 8, 24);
    earThreadRingGeo.rotateX(Math.PI / 2);

    earCenters.forEach(([ex, ez]) => {
      const holeWall = new THREE.Mesh(
        new THREE.CylinderGeometry(earHoleR * 1.01, earHoleR * 1.01, flangeThickness, 24, 1, true),
        threadMat
      );
      holeWall.position.set(ex, 0, ez);
      flangeGroup.add(holeWall);

      const topChamfer = new THREE.Mesh(
        new THREE.RingGeometry(earHoleR * 0.98, earHoleR * 1.24, 24),
        brassMachinedMat
      );
      topChamfer.rotation.x = -Math.PI / 2;
      topChamfer.position.set(ex, flangeThickness / 2 + 0.002, ez);
      flangeGroup.add(topChamfer);

      [-0.08, 0, 0.08].forEach((ty) => {
        const tRing = new THREE.Mesh(earThreadRingGeo, brassThreadRingMat);
        tRing.position.set(ex, ty, ez);
        flangeGroup.add(tRing);
      });
    });

    valveGroup.add(flangeGroup);

    // 5. Металлическая пластина шкалы 0–10, MADE IN ITALY, STOUT
    const scaleTex = createScalePlateTexture(THREE, s);
    const scaleMat = new THREE.MeshStandardMaterial({
      map: scaleTex,
      roughness: 0.3,
      metalness: 0.55,
      wireframe: currentWireframe,
    });

    const scalePlane = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 4.5), scaleMat);
    scalePlane.rotation.x = -Math.PI / 2;
    scalePlane.position.y = H2 + 0.035;
    scalePlane.receiveShadow = true;
    valveGroup.add(scalePlane);

    const neckCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.05, 0.42, 24),
      blackKnobMat
    );
    neckCollar.position.y = H2 + 0.22;
    valveGroup.add(neckCollar);

    // 6. Поворотная ребристая черная рукоятка с указателем (верх на Y = H)
    knobPivot = new THREE.Group();
    knobPivot.position.y = H2 + 0.42;

    const knobH = H - (H2 + 0.42);
    const knobBottomR = 1.24;
    const knobTopR = 1.04;

    const knobBody = new THREE.Mesh(
      new THREE.CylinderGeometry(knobTopR, knobBottomR, knobH - 0.12, 36),
      blackKnobMat
    );
    knobBody.position.y = (knobH - 0.12) / 2;
    knobBody.castShadow = true;
    knobPivot.add(knobBody);

    const knobTopCap = new THREE.Mesh(
      new THREE.CylinderGeometry(knobTopR * 0.86, knobTopR, 0.14, 36),
      blackKnobMat
    );
    knobTopCap.position.y = knobH - 0.07;
    knobPivot.add(knobTopCap);

    const topRecess = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.38, 0.04, 24),
      new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.6 })
    );
    topRecess.position.y = knobH - 0.01;
    knobPivot.add(topRecess);

    const topScrew = new THREE.Mesh(
      new THREE.CylinderGeometry(0.31, 0.31, 0.06, 24),
      chromeSteelMat
    );
    topScrew.position.y = knobH + 0.005;
    knobPivot.add(topScrew);

    const slotMat = new THREE.MeshBasicMaterial({ color: 0x334155 });
    const slot1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.07), slotMat);
    slot1.position.y = knobH + 0.012;
    slot1.rotation.y = 0.4;
    knobPivot.add(slot1);

    const slot2 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.42), slotMat);
    slot2.position.y = knobH + 0.012;
    slot2.rotation.y = 0.4;
    knobPivot.add(slot2);

    const numRibs = 12;
    for (let r = 0; r < numRibs; r++) {
      const angle = (r / numRibs) * Math.PI * 2;
      const ribGeo = new THREE.CylinderGeometry(0.11, 0.13, knobH - 0.34, 12);
      const ribMesh = new THREE.Mesh(ribGeo, blackKnobMat);
      const avgR = (knobBottomR + knobTopR) / 2 - 0.02;
      ribMesh.position.set(Math.cos(angle) * avgR, (knobH - 0.14) / 2, Math.sin(angle) * avgR);
      ribMesh.rotation.z = Math.cos(angle) * 0.07;
      ribMesh.rotation.x = -Math.sin(angle) * 0.07;
      ribMesh.castShadow = true;
      knobPivot.add(ribMesh);
    }

    // Выступающий указатель: при angle=0 смотрит вдоль +X (отметка 0), при +PI/2 смотрит вдоль -Z (отметка 10)
    const pointerShape = new THREE.Shape();
    pointerShape.moveTo(0, -0.2);
    pointerShape.lineTo(0.48, 0);
    pointerShape.lineTo(0, 0.2);
    pointerShape.closePath();

    const pointerGeo = new THREE.ExtrudeGeometry(pointerShape, {
      steps: 1,
      depth: 0.28,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    pointerGeo.rotateX(Math.PI / 2);
    const pointerMesh = new THREE.Mesh(pointerGeo, blackKnobMat);
    pointerMesh.position.set(knobBottomR - 0.05, 0.26, 0);
    knobPivot.add(pointerMesh);

    knobPivot.rotation.y = currentKnobAngle;
    valveGroup.add(knobPivot);
    rootGroup.add(valveGroup);

    // 7. 3D-размерные линии по паспорту (L, H, H1, H2, G)
    const dimsSub = new THREE.Group();
    dimsSub.position.set(0, yOffset, zOffset);

    const createDimLabel = (text) => {
      const c = document.createElement('canvas');
      c.width = 280;
      c.height = 68;
      const cx = c.getContext('2d');
      if (cx) {
        cx.fillStyle = 'rgba(255, 255, 255, 0.95)';
        cx.beginPath();
        cx.roundRect(8, 8, 264, 52, 12);
        cx.fill();
        cx.strokeStyle = '#0284c7';
        cx.lineWidth = 3;
        cx.stroke();
        cx.fillStyle = '#0369a1';
        cx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
        cx.textAlign = 'center';
        cx.fillText(text, 140, 42);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
      sprite.scale.set(2.4, 0.58, 1);
      return sprite;
    };

    const dimMat = new THREE.LineBasicMaterial({ color: 0x0284c7 });

    const lPts = [
      new THREE.Vector3(-halfL, bodyBottomY - 0.2, 0),
      new THREE.Vector3(-halfL, bodyBottomY - 1.1, 0),
      new THREE.Vector3(-halfL, bodyBottomY - 0.9, 0),
      new THREE.Vector3(halfL, bodyBottomY - 0.9, 0),
      new THREE.Vector3(halfL, bodyBottomY - 1.1, 0),
      new THREE.Vector3(halfL, bodyBottomY - 0.2, 0),
    ];
    dimsSub.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(lPts), dimMat));
    const lblL = createDimLabel(`L = ${s.L} мм`);
    lblL.position.set(0, bodyBottomY - 1.35, 0);
    dimsSub.add(lblL);

    const hPts = [
      new THREE.Vector3(halfL + 0.4, 0, 0),
      new THREE.Vector3(halfL + 1.8, 0, 0),
      new THREE.Vector3(halfL + 1.6, 0, 0),
      new THREE.Vector3(halfL + 1.6, H, 0),
      new THREE.Vector3(halfL + 1.8, H, 0),
      new THREE.Vector3(0, H, 0),
    ];
    dimsSub.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(hPts), dimMat));
    const lblH = createDimLabel(`H = ${s.H} мм`);
    lblH.position.set(halfL + 2.35, H / 2, 0);
    dimsSub.add(lblH);

    const h2Pts = [
      new THREE.Vector3(-halfL - 0.4, 0, 0),
      new THREE.Vector3(-halfL - 1.6, 0, 0),
      new THREE.Vector3(-halfL - 1.4, 0, 0),
      new THREE.Vector3(-halfL - 1.4, H2, 0),
      new THREE.Vector3(-halfL - 1.6, H2, 0),
      new THREE.Vector3(-2.3, H2, 0),
    ];
    dimsSub.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(h2Pts), dimMat));
    const lblH2 = createDimLabel(`H2 = ${s.H2} мм`);
    lblH2.position.set(-halfL - 2.35, H2 / 2, 0);
    dimsSub.add(lblH2);

    const h1Pts = [
      new THREE.Vector3(-halfL - 1.4, H2, 0),
      new THREE.Vector3(-halfL - 1.4, H, 0),
      new THREE.Vector3(-halfL - 1.6, H, 0),
      new THREE.Vector3(-1.0, H, 0),
    ];
    dimsSub.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(h1Pts), dimMat));
    const lblH1 = createDimLabel(`H1 = ${s.H1} мм`);
    lblH1.position.set(-halfL - 2.35, H2 + H1 / 2 + 0.15, 0);
    dimsSub.add(lblH1);

    const lblG = createDimLabel(`Резьба G ${s.thread}`);
    lblG.position.set(halfL + 1.45, -portOuterR - 0.65, 0);
    dimsSub.add(lblG);

    dimensionsGroup.add(dimsSub);
  }

  buildValveForDn(currentDn);

  return {
    group: rootGroup,
    dimensionsGroup,
    updateState(state) {
      const nextDn = typeof state.dnSize === 'number' ? state.dnSize : currentDn;
      const nextMix = typeof state.mixPosition === 'number' ? state.mixPosition : currentMix;
      const nextXray = typeof state.xrayMode === 'boolean' ? state.xrayMode : currentXray;
      const nextWire = typeof state.wireframe === 'boolean' ? state.wireframe : currentWireframe;

      currentMix = Math.max(0, Math.min(10, nextMix));
      targetKnobAngle = (currentMix / 10) * (Math.PI * 0.5);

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
              if (xrayChanged && child.userData.isBrassBody) {
                m.transparent = currentXray;
                m.opacity = currentXray ? 0.34 : 1.0;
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
      const step = Math.min(1, delta * 12);
      currentKnobAngle += (targetKnobAngle - currentKnobAngle) * step;
      if (knobPivot) knobPivot.rotation.y = currentKnobAngle;
      if (rotorPivot) rotorPivot.rotation.y = currentKnobAngle;
    },
  };
}
