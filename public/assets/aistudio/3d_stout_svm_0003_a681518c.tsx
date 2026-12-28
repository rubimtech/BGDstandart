import React, { useEffect, useRef, useState } from 'react';
import {
  RotateCcw,
  Ruler,
  Layers,
  Eye,
  Sliders,
  Droplets,
  Info
} from 'lucide-react';

/**
 * Загрузчик библиотеки Three.js (r128) через CDN
 */
const loadThreeScript = () => {
  return new Promise((resolve, reject) => {
    if (window.THREE) {
      resolve(window.THREE);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
    script.async = true;
    script.onload = () => resolve(window.THREE);
    script.onerror = (err) => reject(err);
    document.head.appendChild(script);
  });
};

/**
 * Паспортные размеры клапана STOUT SVM-0003 (Таблица из п. 5 технического паспорта)
 * Все размеры переведены в масштаб 1 ед. = 10 мм
 */
const VALVE_SPECS = {
  15: { dn: 15, thread: '1/2"', H: 72, H1: 28, H2: 35, L: 80, kvs: '2.5 м³/ч' },
  20: { dn: 20, thread: '3/4"', H: 72, H1: 28, H2: 35, L: 80, kvs: '6.3 м³/ч' },
  25: { dn: 25, thread: '1"', H: 72, H1: 28, H2: 35, L: 82, kvs: '10.0 м³/ч' },
  32: { dn: 32, thread: '1 1/4"', H: 74, H1: 28, H2: 37, L: 85, kvs: '16.0 м³/ч' },
  40: { dn: 40, thread: '1 1/2"', H: 80, H1: 28, H2: 42, L: 116, kvs: '25.0 м³/ч' },
  50: { dn: 50, thread: '2"', H: 80, H1: 28, H2: 43, L: 125, kvs: '40.0 м³/ч' }
};

/**
 * Генератор процедурной текстуры пескоструйной литой латуни (bump + микрозерно)
 */
function createCastBrassMicroTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 14000; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const shade = Math.floor(95 + Math.random() * 75);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

/**
 * Генератор текстуры внутренней резьбы латунного патрубка
 */
function createBrassThreadTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#7c5d20';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 16) {
    ctx.fillStyle = '#3b2908';
    ctx.fillRect(0, y, 256, 7);
    ctx.fillStyle = '#ebd082';
    ctx.fillRect(0, y + 7, 256, 5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Генератор текстуры металлической шкалы 0–10 с логотипом STOUT и надписью MADE IN ITALY
 */
function createScalePlateTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');

  // Матовый алюминий / сталь пластины шкалы
  const grad = ctx.createLinearGradient(0, 0, 1024, 1024);
  grad.addColorStop(0, '#e2e6ea');
  grad.addColorStop(0.5, '#cfd5dc');
  grad.addColorStop(1, '#bcc3cc');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 1024);

  // Мелкая шлифовка металла
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 1024; i += 6) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(1024, i);
    ctx.stroke();
  }

  const cx = 512;
  const cy = 512;

  // Черный дуговой сектор шкалы 0..10 (слева и спереди как на фото)
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 415, Math.PI * 0.55, Math.PI * 1.15);
  ctx.arc(cx, cy, 275, Math.PI * 1.15, Math.PI * 0.55, true);
  ctx.closePath();
  ctx.fillStyle = '#181a1d';
  ctx.fill();
  ctx.restore();

  // Деления и цифры 0, 1, 3, 5, 7, 9, 10 по дуге
  const marks = [
    { val: '0', angle: Math.PI * 1.11 },
    { val: '1', angle: Math.PI * 1.02 },
    { val: '3', angle: Math.PI * 0.91 },
    { val: '5', angle: Math.PI * 0.80 },
    { val: '7', angle: Math.PI * 0.70 },
    { val: '9', angle: Math.PI * 0.61 },
    { val: '10', angle: Math.PI * 0.56 }
  ];

  // Белые риски шкалы (от 0 до 10)
  for (let step = 0; step <= 10; step++) {
    const a = Math.PI * 1.11 - (step / 10) * (Math.PI * 0.55);
    const rIn = 282;
    const rOut = step % 2 === 0 || step === 1 || step === 9 ? 314 : 300;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = step % 5 === 0 ? 6 : 4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
    ctx.lineTo(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
    ctx.stroke();
  }

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 46px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  marks.forEach((m) => {
    const rText = 362;
    const tx = cx + Math.cos(m.angle) * rText;
    const ty = cy + Math.sin(m.angle) * rText;
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(m.angle + Math.PI / 2);
    ctx.fillText(m.val, 0, 0);
    ctx.restore();
  });

  // Стрелка направления открытия (внизу справа от шкалы)
  ctx.save();
  ctx.strokeStyle = '#181a1d';
  ctx.fillStyle = '#181a1d';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(cx, cy, 360, Math.PI * 0.34, Math.PI * 0.49);
  ctx.stroke();

  const arrowA = Math.PI * 0.33;
  const ax = cx + Math.cos(arrowA) * 360;
  const ay = cy + Math.sin(arrowA) * 360;
  ctx.translate(ax, ay);
  ctx.rotate(arrowA + Math.PI / 2);
  ctx.beginPath();
  ctx.moveTo(0, -28);
  ctx.lineTo(24, 18);
  ctx.lineTo(-24, 18);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Логотип STOUT в верхнем правом углу пластины
  ctx.save();
  ctx.translate(820, 210);
  ctx.strokeStyle = '#181a1d';
  ctx.lineWidth = 10;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 6;
    const px = Math.cos(a) * 68;
    const py = Math.sin(a) * 68;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();

  ctx.font = '900 54px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#181a1d';
  ctx.fillText('S', 0, 4);
  ctx.restore();

  // Надпись MADE IN ITALY вдоль правого края пластины
  ctx.save();
  ctx.translate(905, 560);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#181a1d';
  ctx.font = 'bold 34px "Segoe UI", Arial, sans-serif';
  ctx.fillText('MADE IN ITALY', 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 8;
  return tex;
}

export default function App() {
  const mountRef = useRef(null);
  const stateRef = useRef({
    cameraAngle: { theta: 0.46, phi: 0.94, radius: 16.5 },
    targetAngle: { theta: 0.46, phi: 0.94, radius: 16.5 },
    isDragging: false,
    prevMouse: { x: 0, y: 0 },
    knobPivot: null,
    rotorPivot: null,
    targetKnobAngle: 0,
    currentKnobAngle: 0,
    dimensionsGroup: null,
    valveGroup: null
  });

  const [dnSize, setDnSize] = useState(20);
  const [mixPosition, setMixPosition] = useState(5); // Положение шкалы 0..10
  const [showDimensions, setShowDimensions] = useState(false);
  const [xrayMode, setXrayMode] = useState(false);
  const [wireframe, setWireframe] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  const spec = VALVE_SPECS[dnSize];

  // Обновление угла поворота рукоятки и внутреннего секторного затвора по шкале 0..10
  useEffect(() => {
    // На шкале 0..10 ход составляет ~90 градусов (PI/2)
    const normalized = (mixPosition - 5) / 10;
    stateRef.current.targetKnobAngle = -normalized * (Math.PI * 0.55);
  }, [mixPosition]);

  // Показ / скрытие 3D-размерных линий H, H1, H2, L, G
  useEffect(() => {
    if (stateRef.current.dimensionsGroup) {
      stateRef.current.dimensionsGroup.visible = showDimensions;
    }
  }, [showDimensions]);

  // Режим разреза / прозрачности корпуса (для просмотра поворотного затвора)
  useEffect(() => {
    const group = stateRef.current.valveGroup;
    if (!group) return;
    group.traverse((child) => {
      if (child.isMesh && child.userData.isBrassBody && child.material) {
        child.material.transparent = xrayMode;
        child.material.opacity = xrayMode ? 0.34 : 1.0;
        child.material.needsUpdate = true;
      }
    });
  }, [xrayMode, dnSize]);

  // Каркасный режим (Wireframe)
  useEffect(() => {
    const group = stateRef.current.valveGroup;
    if (!group) return;
    group.traverse((child) => {
      if (child.isMesh && child.material) {
        child.material.wireframe = wireframe;
      }
    });
  }, [wireframe, dnSize]);

  // Построение 3D-модели клапана STOUT SVM-0003 по таблице размеров и фото
  useEffect(() => {
    let animationFrameId;
    let renderer;
    let scene;
    let camera;

    const init = async () => {
      try {
        const THREE = await loadThreeScript();
        if (!mountRef.current) return;

        const width = mountRef.current.clientWidth;
        const height = mountRef.current.clientHeight;

        scene = new THREE.Scene();
        scene.background = new THREE.Color(0xf1f5f9);

        camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 1000);

        renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
        renderer.setSize(width, height);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.outputEncoding = THREE.sRGBEncoding;
        mountRef.current.innerHTML = '';
        mountRef.current.appendChild(renderer.domElement);

        // Студийное освещение для реалистичного блика латуни и черной пластиковой ручки
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.72);
        scene.add(ambientLight);

        const keyLight = new THREE.DirectionalLight(0xfffbeb, 0.85);
        keyLight.position.set(12, 18, 14);
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.width = 2048;
        keyLight.shadow.mapSize.height = 2048;
        keyLight.shadow.camera.near = 2;
        keyLight.shadow.camera.far = 45;
        const d = 10;
        keyLight.shadow.camera.left = -d;
        keyLight.shadow.camera.right = d;
        keyLight.shadow.camera.top = d;
        keyLight.shadow.camera.bottom = -d;
        keyLight.shadow.bias = -0.0005;
        scene.add(keyLight);

        const fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.45);
        fillLight.position.set(-14, 10, -12);
        scene.add(fillLight);

        const bottomRimLight = new THREE.DirectionalLight(0xfef3c7, 0.35);
        bottomRimLight.position.set(0, -10, 10);
        scene.add(bottomRimLight);

        // =========================================================================
        // ПАРАМЕТРЫ ИЗ ПАСПОРТНОЙ ТАБЛИЦЫ (1 ЕД. = 10 ММ)
        // =========================================================================
        const s = VALVE_SPECS[dnSize];
        const L = s.L / 10;
        const H = s.H / 10;
        const H1 = s.H1 / 10;
        const H2 = s.H2 / 10;

        // Радиус патрубка пропорционально DN
        const portOuterR = 1.25 + (dnSize - 15) * 0.026;
        const portInnerR = portOuterR * 0.68;
        const bodyRadius = portOuterR * 1.15;
        const bodyBottomY = -portOuterR * 1.05;

        // Плоскость тени под нижним торцом клапана
        const floor = new THREE.Mesh(
          new THREE.PlaneGeometry(55, 55),
          new THREE.ShadowMaterial({ opacity: 0.14 })
        );
        floor.rotation.x = -Math.PI / 2;
        floor.position.y = bodyBottomY - 0.02;
        floor.receiveShadow = true;
        scene.add(floor);

        const valveGroup = new THREE.Group();
        stateRef.current.valveGroup = valveGroup;

        // Материалы
        const castBumpTex = createCastBrassMicroTexture(THREE);

        const brassCastMat = new THREE.MeshStandardMaterial({
          color: 0xc89b3c,
          roughness: 0.56,
          metalness: 0.76,
          bumpMap: castBumpTex,
          bumpScale: 0.018,
          transparent: xrayMode,
          opacity: xrayMode ? 0.34 : 1.0
        });

        const brassMachinedMat = new THREE.MeshStandardMaterial({
          color: 0xdfb658,
          roughness: 0.24,
          metalness: 0.88,
          transparent: xrayMode,
          opacity: xrayMode ? 0.34 : 1.0
        });

        const brassThreadRingMat = new THREE.MeshStandardMaterial({
          color: 0xe6c165,
          roughness: 0.22,
          metalness: 0.9
        });

        const threadTex = createBrassThreadTexture(THREE);
        const threadMat = new THREE.MeshStandardMaterial({
          map: threadTex,
          roughness: 0.28,
          metalness: 0.84,
          side: THREE.DoubleSide
        });

        const blackKnobMat = new THREE.MeshStandardMaterial({
          color: 0x18191c,
          roughness: 0.34,
          metalness: 0.08
        });

        const chromeSteelMat = new THREE.MeshStandardMaterial({
          color: 0xe2e8f0,
          roughness: 0.2,
          metalness: 0.92
        });

        // 1. ЦЕНТРАЛЬНАЯ ЛИТАЯ ЛАТУННАЯ КАМЕРА КЛАПАНА (ось патрубков проходит через Y = 0)
        const chamberHeight = H2 - bodyBottomY - 0.36;
        const chamberGeo = new THREE.CylinderGeometry(
          bodyRadius,
          bodyRadius * 0.98,
          chamberHeight,
          36
        );
        const chamberMesh = new THREE.Mesh(chamberGeo, brassCastMat);
        chamberMesh.position.y = bodyBottomY + chamberHeight / 2;
        chamberMesh.castShadow = true;
        chamberMesh.receiveShadow = true;
        chamberMesh.userData.isBrassBody = true;
        valveGroup.add(chamberMesh);

        // Нижняя проточенная заглушка / дно камеры
        const bottomCap = new THREE.Mesh(
          new THREE.CylinderGeometry(bodyRadius * 0.95, bodyRadius * 0.88, 0.14, 36),
          brassMachinedMat
        );
        bottomCap.position.y = bodyBottomY + 0.05;
        bottomCap.userData.isBrassBody = true;
        valveGroup.add(bottomCap);

        // 2. ТРИ РЕЗЬБОВЫХ ПАТРУБКА С ФАСКАМИ НА ШЕСТИГРАННЫХ ГАЙКАХ И 3D-РЕЗЬБОЙ G
        const buildHexPort = (lengthFromCenter, rotY) => {
          const portGroup = new THREE.Group();
          portGroup.rotation.y = rotY;

          const hexLen = Math.min(1.48, lengthFromCenter * 0.40);
          const neckLen = Math.max(0.2, lengthFromCenter - hexLen);
          const hexStartX = lengthFromCenter - hexLen;

          // Литая шейка от центральной камеры к шестиграннику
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

          // Скругленный шестигранный контур гайки с центральным отверстием под резьбу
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
              hexShape.moveTo(
                cx + Math.cos(startAngle) * cornerR,
                cy + Math.sin(startAngle) * cornerR
              );
            }
            hexShape.absarc(cx, cy, cornerR, startAngle, endAngle, false);
          }
          hexShape.closePath();

          // Вырезаем сквозное отверстие в шестиграннике под трубную резьбу
          const boreHolePath = new THREE.Path();
          boreHolePath.absarc(0, 0, portInnerR * 1.03, 0, Math.PI * 2, true);
          hexShape.holes.push(boreHolePath);

          // Экструдируем шестигранную гайку со снятой фаской (bevel) по краям
          const chamferSize = 0.085;
          const hexGeo = new THREE.ExtrudeGeometry(hexShape, {
            steps: 1,
            depth: hexLen - chamferSize * 2,
            bevelEnabled: true,
            bevelThickness: chamferSize,
            bevelSize: chamferSize * 0.85,
            bevelSegments: 3
          });
          hexGeo.rotateY(Math.PI / 2);
          hexGeo.translate(hexStartX + chamferSize, 0, 0);

          const hexMesh = new THREE.Mesh(hexGeo, brassCastMat);
          hexMesh.castShadow = true;
          hexMesh.receiveShadow = true;
          hexMesh.userData.isBrassBody = true;
          portGroup.add(hexMesh);

          // Токарная блестящая фаска на торце гайки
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

          // Внутренняя заходная фаска резьбы (45 градусов у входа трубы)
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

          // Внутренняя гильза канала с резьбовой текстурой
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

          // Настоящие 3D-витки внутренней трубной резьбы G (объемные кольца по глубине)
          const threadPitch = 0.14;
          const numThreads = Math.floor((boreDepth - 0.25) / threadPitch);
          const threadTubeR = 0.036;
          const singleTurnGeo = new THREE.TorusGeometry(
            portInnerR * 0.985,
            threadTubeR,
            10,
            36
          );
          singleTurnGeo.rotateY(Math.PI / 2);

          for (let t = 0; t < numThreads; t++) {
            const turnMesh = new THREE.Mesh(singleTurnGeo, brassThreadRingMat);
            turnMesh.position.x = lengthFromCenter - 0.16 - t * threadPitch;
            portGroup.add(turnMesh);
          }

          // Глубокая внутренняя полость перед затвором
          const darkBore = new THREE.Mesh(
            new THREE.CircleGeometry(portInnerR * 1.01, 28),
            new THREE.MeshBasicMaterial({ color: 0x1a1306 })
          );
          darkBore.rotation.y = Math.PI / 2;
          darkBore.position.x = lengthFromCenter - boreDepth + 0.02;
          portGroup.add(darkBore);

          return portGroup;
        };

        // Левый патрубок (-X), Правый патрубок (+X), Центральный смешанный патрубок (+Z)
        const halfL = L / 2;
        valveGroup.add(buildHexPort(halfL, 0)); // Правый (+X)
        valveGroup.add(buildHexPort(halfL, Math.PI)); // Левый (-X)
        valveGroup.add(buildHexPort(halfL * 0.94, -Math.PI / 2)); // Передний (+Z)

        // 3. ВНУТРЕННИЙ ПОВОРОТНЫЙ СЕКТОРНЫЙ ЗАТВОР (виден в портах и в режиме X-Ray)
        const rotorPivot = new THREE.Group();
        stateRef.current.rotorPivot = rotorPivot;

        const rotorDrum = new THREE.Mesh(
          new THREE.CylinderGeometry(
            portInnerR * 0.96,
            portInnerR * 0.96,
            portInnerR * 1.85,
            24,
            1,
            false,
            0,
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

        valveGroup.add(rotorPivot);

        // 4. МОНОЛИТНЫЙ КВАДРАТНЫЙ ФЛАНЕЦ С 4 ПЛАВНЫМИ ПРОУШИНАМИ И СКВОЗНЫМИ РЕЗЬБОВЫМИ ОТВЕРСТИЯМИ
        const flangeThickness = 0.36;
        const flangeW = 4.65;
        const fw = flangeW / 2;
        const earOffset = fw + 0.34;
        const earOuterR = 0.56;
        const earHoleR = 0.27;

        const flangeGroup = new THREE.Group();
        flangeGroup.position.y = H2 - flangeThickness / 2;

        // Строим единый контур квадратной плиты + 4 диагональных ушка
        const flangeShape = new THREE.Shape();
        const earCenters = [
          [-earOffset, -earOffset],
          [earOffset, -earOffset],
          [earOffset, earOffset],
          [-earOffset, earOffset]
        ];

        // Верхняя грань (-Z)
        flangeShape.moveTo(-fw + 0.55, -fw);
        flangeShape.lineTo(fw - 0.55, -fw);

        // Правое верхнее ушко (+X, -Z)
        flangeShape.absarc(
          earCenters[1][0],
          earCenters[1][1],
          earOuterR,
          -Math.PI * 0.72,
          Math.PI * 0.22,
          false
        );
        flangeShape.lineTo(fw, fw - 0.55);

        // Правое нижнее ушко (+X, +Z)
        flangeShape.absarc(
          earCenters[2][0],
          earCenters[2][1],
          earOuterR,
          -Math.PI * 0.22,
          Math.PI * 0.72,
          false
        );
        flangeShape.lineTo(-fw + 0.55, fw);

        // Левое нижнее ушко (-X, +Z)
        flangeShape.absarc(
          earCenters[3][0],
          earCenters[3][1],
          earOuterR,
          Math.PI * 0.28,
          Math.PI * 1.22,
          false
        );
        flangeShape.lineTo(-fw, -fw + 0.55);

        // Левое верхнее ушко (-X, -Z)
        flangeShape.absarc(
          earCenters[0][0],
          earCenters[0][1],
          earOuterR,
          Math.PI * 0.78,
          Math.PI * 1.72,
          false
        );
        flangeShape.closePath();

        // Вырезаем 4 реальных сквозных крепежных отверстия в проушинах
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
          bevelSegments: 2
        });
        plateGeo.rotateX(Math.PI / 2);
        plateGeo.translate(0, flangeThickness / 2 - 0.03, 0);

        const plateMesh = new THREE.Mesh(plateGeo, brassCastMat);
        plateMesh.castShadow = true;
        plateMesh.receiveShadow = true;
        plateMesh.userData.isBrassBody = true;
        flangeGroup.add(plateMesh);

        // Внутренняя резьба M6 и зенковка внутри каждого из 4 крепежных отверстий
        const earThreadRingGeo = new THREE.TorusGeometry(earHoleR * 0.96, 0.022, 8, 24);
        earThreadRingGeo.rotateX(Math.PI / 2);

        earCenters.forEach(([ex, ez]) => {
          // Стенка отверстия с резьбовой текстурой
          const holeWall = new THREE.Mesh(
            new THREE.CylinderGeometry(
              earHoleR * 1.01,
              earHoleR * 1.01,
              flangeThickness,
              24,
              1,
              true
            ),
            threadMat
          );
          holeWall.position.set(ex, 0, ez);
          flangeGroup.add(holeWall);

          // Зенковка сверху ушка
          const topChamfer = new THREE.Mesh(
            new THREE.RingGeometry(earHoleR * 0.98, earHoleR * 1.24, 24),
            brassMachinedMat
          );
          topChamfer.rotation.x = -Math.PI / 2;
          topChamfer.position.set(ex, flangeThickness / 2 + 0.002, ez);
          flangeGroup.add(topChamfer);

          // 3 витка резьбы M6 внутри каждого ушка
          [-0.08, 0, 0.08].forEach((ty) => {
            const tRing = new THREE.Mesh(earThreadRingGeo, brassThreadRingMat);
            tRing.position.set(ex, ty, ez);
            flangeGroup.add(tRing);
          });
        });

        valveGroup.add(flangeGroup);

        // 5. МЕТАЛЛИЧЕСКАЯ ПЛАСТИНА СО ШКАЛОЙ 0–10, ЛОГОТИПОМ STOUT И ВИНТАМИ
        const scaleTex = createScalePlateTexture(THREE);
        const scaleMat = new THREE.MeshStandardMaterial({
          map: scaleTex,
          roughness: 0.28,
          metalness: 0.72
        });

        const scalePlane = new THREE.Mesh(new THREE.PlaneGeometry(4.32, 4.32), scaleMat);
        scalePlane.rotation.x = -Math.PI / 2;
        scalePlane.position.y = H2 + 0.035;
        scalePlane.receiveShadow = true;
        valveGroup.add(scalePlane);

        // Два крепежных винта с крестовым шлицем, фиксирующих пластину шкалы
        const screwPositions = [
          [1.25, 0.35],
          [-1.25, -0.35]
        ];
        screwPositions.forEach(([sx, sz]) => {
          const screwHead = new THREE.Mesh(
            new THREE.CylinderGeometry(0.18, 0.18, 0.14, 16),
            chromeSteelMat
          );
          screwHead.position.set(sx, H2 + 0.08, sz);
          valveGroup.add(screwHead);
        });

        // Шейка штока между шкалой и черной ручкой
        const neckCollar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.95, 1.05, 0.42, 24),
          blackKnobMat
        );
        neckCollar.position.y = H2 + 0.22;
        valveGroup.add(neckCollar);

        // 6. ПОВОРОТНАЯ РЕБРИСТАЯ ЧЕРНАЯ РУКОЯТКА СО ВСТРОЕННЫМ УКАЗАТЕЛЕМ (верх на Y = H)
        const knobPivot = new THREE.Group();
        knobPivot.position.y = H2 + 0.42;
        stateRef.current.knobPivot = knobPivot;

        const knobH = H - (H2 + 0.42); // доводит верхнюю точку ровно до H
        const knobBottomR = 1.24;
        const knobTopR = 1.04;

        // Основной конический корпус ручки
        const knobBody = new THREE.Mesh(
          new THREE.CylinderGeometry(knobTopR, knobBottomR, knobH - 0.12, 36),
          blackKnobMat
        );
        knobBody.position.y = (knobH - 0.12) / 2;
        knobBody.castShadow = true;
        knobPivot.add(knobBody);

        // Скругленная верхняя фаска ручки
        const knobTopCap = new THREE.Mesh(
          new THREE.CylinderGeometry(knobTopR * 0.86, knobTopR, 0.14, 36),
          blackKnobMat
        );
        knobTopCap.position.y = knobH - 0.07;
        knobPivot.add(knobTopCap);

        // Углубление и крепежный винт сверху в центре ручки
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

        // Крестовой шлиц винта ручки
        const slot1 = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.07, 0.07),
          new THREE.MeshBasicMaterial({ color: 0x334155 })
        );
        slot1.position.y = knobH + 0.012;
        slot1.rotation.y = 0.4;
        knobPivot.add(slot1);

        const slot2 = new THREE.Mesh(
          new THREE.BoxGeometry(0.07, 0.07, 0.42),
          new THREE.MeshBasicMaterial({ color: 0x334155 })
        );
        slot2.position.y = knobH + 0.012;
        slot2.rotation.y = 0.4;
        knobPivot.add(slot2);

        // 12 продольных эргономичных ребер захвата вокруг ручки
        const numRibs = 12;
        for (let r = 0; r < numRibs; r++) {
          const angle = (r / numRibs) * Math.PI * 2;
          const ribGeo = new THREE.CylinderGeometry(0.11, 0.13, knobH - 0.34, 12);
          const ribMesh = new THREE.Mesh(ribGeo, blackKnobMat);
          const avgR = (knobBottomR + knobTopR) / 2 - 0.02;
          ribMesh.position.set(
            Math.cos(angle) * avgR,
            (knobH - 0.14) / 2,
            Math.sin(angle) * avgR
          );
          ribMesh.rotation.z = Math.cos(angle) * 0.07;
          ribMesh.rotation.x = -Math.sin(angle) * 0.07;
          ribMesh.castShadow = true;
          knobPivot.add(ribMesh);
        }

        // Выступающий треугольный указатель на юбке ручки (направлен на шкалу 0–10)
        const pointerShape = new THREE.Shape();
        pointerShape.moveTo(0, -0.22);
        pointerShape.lineTo(-0.48, 0);
        pointerShape.lineTo(0, 0.22);
        pointerShape.closePath();

        const pointerGeo = new THREE.ExtrudeGeometry(pointerShape, {
          steps: 1,
          depth: 0.28,
          bevelEnabled: true,
          bevelThickness: 0.02,
          bevelSize: 0.02,
          bevelSegments: 2
        });
        pointerGeo.rotateX(Math.PI / 2);
        const pointerMesh = new THREE.Mesh(pointerGeo, blackKnobMat);
        // Поворачиваем так, чтобы при положении 5 указатель смотрел на отметку 5 шкалы
        const initAngle = Math.PI * 0.80;
        pointerMesh.rotation.y = -initAngle + Math.PI;
        pointerMesh.position.set(
          Math.cos(initAngle) * (knobBottomR - 0.05),
          0.26,
          Math.sin(initAngle) * (knobBottomR - 0.05)
        );
        knobPivot.add(pointerMesh);

        valveGroup.add(knobPivot);
        scene.add(valveGroup);

        // =========================================================================
        // 3D-РАЗМЕРНЫЕ ЛИНИИ ПО ПАСПОРТНОЙ ТАБЛИЦЕ (L, H, H1, H2, G)
        // =========================================================================
        const dimensionsGroup = new THREE.Group();
        dimensionsGroup.visible = showDimensions;
        stateRef.current.dimensionsGroup = dimensionsGroup;

        const createDimLabel = (text) => {
          const c = document.createElement('canvas');
          c.width = 280;
          c.height = 68;
          const cx = c.getContext('2d');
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

          const tex = new THREE.CanvasTexture(c);
          const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
          sprite.scale.set(2.4, 0.58, 1);
          return sprite;
        };

        const dimMat = new THREE.LineBasicMaterial({ color: 0x0284c7, linewidth: 2 });

        // 1. Монтажная длина L
        const lPts = [
          new THREE.Vector3(-halfL, bodyBottomY - 0.2, 0),
          new THREE.Vector3(-halfL, bodyBottomY - 1.1, 0),
          new THREE.Vector3(-halfL, bodyBottomY - 0.9, 0),
          new THREE.Vector3(halfL, bodyBottomY - 0.9, 0),
          new THREE.Vector3(halfL, bodyBottomY - 1.1, 0),
          new THREE.Vector3(halfL, bodyBottomY - 0.2, 0)
        ];
        dimensionsGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(lPts), dimMat));
        const lblL = createDimLabel(`L = ${s.L} мм`);
        lblL.position.set(0, bodyBottomY - 1.35, 0);
        dimensionsGroup.add(lblL);

        // 2. Высота H (от оси патрубков Y=0 до верха ручки Y=H)
        const hPts = [
          new THREE.Vector3(halfL + 0.4, 0, 0),
          new THREE.Vector3(halfL + 1.8, 0, 0),
          new THREE.Vector3(halfL + 1.6, 0, 0),
          new THREE.Vector3(halfL + 1.6, H, 0),
          new THREE.Vector3(halfL + 1.8, H, 0),
          new THREE.Vector3(0, H, 0)
        ];
        dimensionsGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(hPts), dimMat));
        const lblH = createDimLabel(`H = ${s.H} мм`);
        lblH.position.set(halfL + 2.35, H / 2, 0);
        dimensionsGroup.add(lblH);

        // 3. Высота H2 (от оси патрубков Y=0 до верха фланца Y=H2)
        const h2Pts = [
          new THREE.Vector3(-halfL - 0.4, 0, 0),
          new THREE.Vector3(-halfL - 1.6, 0, 0),
          new THREE.Vector3(-halfL - 1.4, 0, 0),
          new THREE.Vector3(-halfL - 1.4, H2, 0),
          new THREE.Vector3(-halfL - 1.6, H2, 0),
          new THREE.Vector3(-2.3, H2, 0)
        ];
        dimensionsGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(h2Pts), dimMat));
        const lblH2 = createDimLabel(`H2 = ${s.H2} мм`);
        lblH2.position.set(-halfL - 2.35, H2 / 2, 0);
        dimensionsGroup.add(lblH2);

        // 4. Высота ручки H1 (от Y=H2 до Y=H)
        const h1Pts = [
          new THREE.Vector3(-halfL - 1.4, H2, 0),
          new THREE.Vector3(-halfL - 1.4, H, 0),
          new THREE.Vector3(-halfL - 1.6, H, 0),
          new THREE.Vector3(-1.0, H, 0)
        ];
        dimensionsGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(h1Pts), dimMat));
        const lblH1 = createDimLabel(`H1 = ${s.H1} мм`);
        lblH1.position.set(-halfL - 2.35, H2 + H1 / 2 + 0.15, 0);
        dimensionsGroup.add(lblH1);

        // 5. Присоединительная резьба G
        const lblG = createDimLabel(`Резьба G ${s.thread}`);
        lblG.position.set(halfL + 1.45, -portOuterR - 0.65, 0);
        dimensionsGroup.add(lblG);

        scene.add(dimensionsGroup);
        setIsLoaded(true);

        // =========================================================================
        // ЦИКЛ АНИМАЦИИ
        // =========================================================================
        const animate = () => {
          animationFrameId = requestAnimationFrame(animate);

          const st = stateRef.current;
          st.cameraAngle.theta += (st.targetAngle.theta - st.cameraAngle.theta) * 0.1;
          st.cameraAngle.phi += (st.targetAngle.phi - st.cameraAngle.phi) * 0.1;
          st.cameraAngle.radius += (st.targetAngle.radius - st.cameraAngle.radius) * 0.1;

          // Плавное вращение рукоятки и внутреннего секторного затвора
          st.currentKnobAngle += (st.targetKnobAngle - st.currentKnobAngle) * 0.16;
          if (st.knobPivot) st.knobPivot.rotation.y = st.currentKnobAngle;
          if (st.rotorPivot) st.rotorPivot.rotation.y = st.currentKnobAngle;

          const { theta, phi, radius } = st.cameraAngle;
          const targetY = 1.8;

          camera.position.x = radius * Math.sin(phi) * Math.sin(theta);
          camera.position.y = targetY + radius * Math.cos(phi);
          camera.position.z = radius * Math.sin(phi) * Math.cos(theta);
          camera.lookAt(0, targetY, 0);

          renderer.render(scene, camera);
        };

        animate();

        const handleResize = () => {
          if (!mountRef.current || !renderer || !camera) return;
          const nw = mountRef.current.clientWidth;
          const nh = mountRef.current.clientHeight;
          camera.aspect = nw / nh;
          camera.updateProjectionMatrix();
          renderer.setSize(nw, nh);
        };

        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
      } catch (err) {
        console.error('Ошибка инициализации 3D STOUT SVM-0003:', err);
      }
    };

    init();

    return () => {
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
      if (renderer) renderer.dispose();
    };
  }, [dnSize]);

  // Управление камерой мышью и тач-жестами
  const handlePointerDown = (e) => {
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    stateRef.current.isDragging = true;
    stateRef.current.prevMouse = { x: clientX, y: clientY };
  };

  const handlePointerMove = (e) => {
    if (!stateRef.current.isDragging) return;
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;

    const dx = clientX - stateRef.current.prevMouse.x;
    const dy = clientY - stateRef.current.prevMouse.y;
    stateRef.current.prevMouse = { x: clientX, y: clientY };

    stateRef.current.targetAngle.theta -= dx * 0.008;
    stateRef.current.targetAngle.phi = Math.max(
      0.12,
      Math.min(Math.PI / 2 + 0.15, stateRef.current.targetAngle.phi - dy * 0.008)
    );
  };

  const handlePointerUp = () => {
    stateRef.current.isDragging = false;
  };

  const handleWheel = (e) => {
    e.preventDefault();
    stateRef.current.targetAngle.radius = Math.max(
      9,
      Math.min(28, stateRef.current.targetAngle.radius + e.deltaY * 0.01)
    );
  };

  const setPresetView = (view) => {
    const t = stateRef.current.targetAngle;
    if (view === 'iso') {
      t.theta = 0.46;
      t.phi = 0.94;
      t.radius = 16.5;
    } else if (view === 'front') {
      t.theta = 0;
      t.phi = Math.PI / 2 - 0.02;
      t.radius = 16.0;
    } else if (view === 'top') {
      t.theta = 0;
      t.phi = 0.16;
      t.radius = 15.5;
    }
  };

  return (
    <div className="flex flex-col w-full h-screen bg-slate-100 text-slate-800 overflow-hidden select-none font-sans">
      {/* Верхняя панель управления */}
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-white border-b border-slate-200 shadow-sm z-10">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-[#0066b3] text-white font-black text-base shadow">
            S
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-bold text-slate-900">
                STOUT SVM-0003 — 3-ходовой смесительный клапан
              </h1>
              <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                DN{dnSize} • G {spec.thread}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Габариты: L = {spec.L} мм • H = {spec.H} мм • H1 = {spec.H1} мм • H2 = {spec.H2} мм • Kvs = {spec.kvs}
            </p>
          </div>
        </div>

        {/* Выбор номинального диаметра DN15..DN50 и ракурсов */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg mr-1">
            {[15, 20, 25, 32, 40, 50].map((dn) => (
              <button
                key={dn}
                onClick={() => setDnSize(dn)}
                className={`px-2 py-1 text-xs font-bold rounded-md transition cursor-pointer ${
                  dnSize === dn
                    ? 'bg-[#0066b3] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                DN{dn}
              </button>
            ))}
          </div>

          <button
            onClick={() => setPresetView('iso')}
            className="px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
          >
            Изометрия
          </button>
          <button
            onClick={() => setPresetView('front')}
            className="px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
          >
            Чертеж (Вид спереди)
          </button>
          <button
            onClick={() => setPresetView('top')}
            className="px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
          >
            Шкала 0–10
          </button>
        </div>
      </header>

      {/* 3D Холст */}
      <div className="relative flex-1 w-full h-full">
        <div
          ref={mountRef}
          onMouseDown={handlePointerDown}
          onMouseMove={handlePointerMove}
          onMouseUp={handlePointerUp}
          onMouseLeave={handlePointerUp}
          onTouchStart={handlePointerDown}
          onTouchMove={handlePointerMove}
          onTouchEnd={handlePointerUp}
          onWheel={handleWheel}
          className="w-full h-full cursor-grab active:cursor-grabbing"
        />

        {!isLoaded && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-100/80 backdrop-blur-sm">
            <div className="flex items-center gap-3 px-5 py-3 bg-white rounded-xl shadow-md border border-slate-200">
              <div className="w-5 h-5 border-2 border-[#0066b3] border-t-transparent rounded-full animate-spin" />
              <span className="text-sm font-medium text-slate-700">Загрузка 3D STOUT SVM-0003...</span>
            </div>
          </div>
        )}

        {/* Паспортная карточка типоразмера */}
        <div className="hidden sm:flex flex-col gap-1.5 absolute top-4 left-4 p-3.5 bg-white/92 backdrop-blur-md rounded-xl border border-slate-200 shadow-sm max-w-xs pointer-events-none">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
            <Info className="w-4 h-4 text-[#0066b3]" />
            <span>Паспортные данные (DN{dnSize}):</span>
          </div>
          <div className="text-[11px] text-slate-600 leading-relaxed">
            Резьба патрубков: <b>G {spec.thread}"</b> (внутренняя) <br />
            Монтажная длина L: <b>{spec.L} мм</b> • Высота H: <b>{spec.H} мм</b> <br />
            Материал корпуса: <b>Латунь CW617N (Made in Italy)</b>
          </div>
        </div>

        {/* Нижняя панель интерактивного управления */}
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 flex flex-wrap items-center justify-center gap-2.5 px-4 py-2.5 bg-white/95 backdrop-blur-md rounded-2xl border border-slate-200 shadow-lg">
          {/* Регулятор шкалы 0..10 */}
          <div className="flex items-center gap-2 px-2.5 py-1 bg-slate-100 rounded-xl">
            <Sliders className="w-4 h-4 text-[#0066b3]" />
            <span className="text-xs font-semibold text-slate-700">Шкала:</span>
            <input
              type="range"
              min="0"
              max="10"
              step="0.5"
              value={mixPosition}
              onChange={(e) => setMixPosition(Number(e.target.value))}
              className="w-24 sm:w-32 accent-[#0066b3] cursor-pointer"
            />
            <span className="w-7 text-xs font-black text-slate-900 text-center">
              {mixPosition}
            </span>
          </div>

          {/* Прозрачный корпус (разрез затвора) */}
          <button
            onClick={() => setXrayMode((prev) => !prev)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              xrayMode
                ? 'bg-amber-500 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Eye className="w-4 h-4" />
            <span>Разрез затвора</span>
          </button>

          {/* Габаритные размеры */}
          <button
            onClick={() => setShowDimensions((prev) => !prev)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              showDimensions
                ? 'bg-[#0066b3] text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Ruler className="w-4 h-4" />
            <span>Размеры</span>
          </button>

          {/* Сетка (Wireframe) */}
          <button
            onClick={() => setWireframe((prev) => !prev)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              wireframe
                ? 'bg-slate-800 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Сетка</span>
          </button>

          {/* Сброс камеры */}
          <button
            onClick={() => setPresetView('iso')}
            title="Сбросить ракурс"
            className="flex items-center justify-center p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}