/**
 * Параметрическая 3D-модель электроустановочной рамки 1–5 постов (и 45×45 модулей 1–8M)
 * с поддержкой серий Systeme Electric, Legrand, Voltum, Werkel и подбором подрозетников.
 * Масштаб: 1 ед. = 10 мм.
 * Система координат RuBIM:
 * - X: ширина (-W/2 .. +W/2)
 * - Y: глубина от тыльной плоскости самого глубокого подрозетника (0 .. totalDepth/10)
 * - Z: высота (-H/2 .. +H/2)
 */

const FRAME_COLORS = {
  white: { face: 0xf8fafc, bevel: 0xe2e8f0, insert: 0xffffff, accent: 0x94a3b8 },
  ivory: { face: 0xfaf5e8, bevel: 0xe6dcc5, insert: 0xfefcf6, accent: 0xa89f8d },
  silver: { face: 0xcbd5e1, bevel: 0x94a3b8, insert: 0xe2e8f0, accent: 0x64748b },
  anthracite: { face: 0x334155, bevel: 0x1e293b, insert: 0x475569, accent: 0x0f172a },
};

const ROUND_RETRO_SERIES = new Set([
  'werkel_retro_vintage',
  'werkel_favorit_runda',
  'werkel_legend',
]);

const MODULAR_45_SERIES = new Set(['se_multidesk_w45', 'leg_mosaic']);
const VOLTUM_73_SERIES = new Set(['vol_s70', 'vol_s70_metal']);
const METAL_SERIES = new Set([
  'se_atlas_design_antique',
  'vol_s70_metal',
  'werkel_alumax',
  'werkel_aluminium',
  'werkel_platinum',
  'werkel_hammer',
]);
const GLASS_FRAMELESS_SERIES = new Set(['se_infinity', 'se_art_gallery']);

const SWITCH_MODULES = new Set([
  'switch_1g',
  'switch_2g',
  'switch_3g',
  'switch_4',
  'switch_ip44',
  'switch_glow',
  'switch_load_ind',
  'switch_pass',
  'switch_pass_2g',
  'switch_pass_glow',
  'switch_cross',
  'switch_cross_2g',
  'switch_2pole',
  'switch_3pole',
  'switch_contactless',
  'switch_bus',
  'panel_scene',
  'switch_touch',
  'switch_smart',
  'push_1g',
  'push_2g',
  'button_bell',
  'button_cord',
  'button_bell_glow',
  'card_switch',
  'switch_keycard_delay',
  'dimmer',
  'dimmer_push',
  'dimmer_1_10v',
  'dimmer_smart',
  'blinds_switch',
  'timer',
  'thermostat',
  'thermostat_smart',
  'motion_sensor',
  'fan_ctrl',
]);

function createRoundedPlateShape(w, h, r) {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const rad = Math.min(r, hw - 0.05, hh - 0.05);
  s.moveTo(-hw + rad, -hh);
  s.lineTo(hw - rad, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + rad);
  s.lineTo(hw, hh - rad);
  s.quadraticCurveTo(hw, hh, hw - rad, hh);
  s.lineTo(-hw + rad, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - rad);
  s.lineTo(-hw, -hh + rad);
  s.quadraticCurveTo(-hw, -hh, -hw + rad, -hh);
  return s;
}

function createWindowHolePath(cx, cz, size, r) {
  const p = new THREE.Path();
  const hs = size / 2;
  p.moveTo(cx - hs + r, cz - hs);
  p.lineTo(cx + hs - r, cz - hs);
  p.quadraticCurveTo(cx + hs, cz - hs, cx + hs, cz - hs + r);
  p.lineTo(cx + hs, cz + hs - r);
  p.quadraticCurveTo(cx + hs, cz + hs, cx + hs - r, cz + hs);
  p.lineTo(cx - hs + r, cz + hs);
  p.quadraticCurveTo(cx - hs, cz + hs, cx - hs, cz + hs - r);
  p.lineTo(cx - hs, cz - hs + r);
  p.quadraticCurveTo(cx - hs, cz - hs, cx - hs + r, cz - hs);
  return p;
}

function createBadgeSprite(THREE, text, bgColor, borderColor, textColor) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const cx = c.getContext('2d');
  if (cx) {
    cx.fillStyle = bgColor;
    cx.beginPath();
    cx.roundRect(6, 8, 244, 48, 12);
    cx.fill();
    cx.strokeStyle = borderColor;
    cx.lineWidth = 4;
    cx.stroke();
    cx.fillStyle = textColor;
    cx.font = 'bold 24px monospace';
    cx.textAlign = 'center';
    cx.textBaseline = 'middle';
    cx.fillText(text, 128, 33);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true })
  );
  sprite.scale.set(2.3, 0.56, 1);
  return sprite;
}

function disposeChildren(group) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    child.traverse((obj) => {
      if (obj.geometry && typeof obj.geometry.dispose === 'function') {
        obj.geometry.dispose();
      }
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if (m.map && typeof m.map.dispose === 'function') m.map.dispose();
          if (typeof m.dispose === 'function') m.dispose();
        });
      }
    });
  }
}

export default function createModel(THREE) {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'RUBIM_EUI_FRAME_1_5P';
  const dimensionsGroup = new THREE.Group();
  dimensionsGroup.name = 'RUBIM_EUI_FRAME_DIMS';

  let currentConfig = {
    seriesId: 'rubim_universal',
    postsCount: 3,
    orientation: 'horizontal',
    installationType: 'hollow_wall',
    alwaysDeepForSwitches: true,
    baseBackboxDepthMm: 45,
    color: 'white',
    modules: ['switch_1g', 'switch_2g', 'socket_2p_pe', 'socket_2p_pe', 'rj45'],
  };
  let currentXray = false;
  let currentWireframe = false;

  function resolveBackboxDepth(mod, cfg) {
    const isSwitch = SWITCH_MODULES.has(mod);
    const isDeep = (isSwitch && cfg.alwaysDeepForSwitches) || cfg.baseBackboxDepthMm === 60;
    if (cfg.installationType === 'surface') {
      return { depthMm: isDeep ? 48 : 38, isDeep, isSwitch };
    }
    return { depthMm: isDeep ? 60 : 45, isDeep, isSwitch };
  }

  function getSeriesMetrics(seriesId) {
    if (MODULAR_45_SERIES.has(seriesId)) {
      return { pitchMm: 47, singleSpanMm: 64, windowMm: 45, boxDiameterMm: 60 };
    }
    if (VOLTUM_73_SERIES.has(seriesId)) {
      return { pitchMm: 74, singleSpanMm: 86, windowMm: 73.8, boxDiameterMm: 68 };
    }
    if (ROUND_RETRO_SERIES.has(seriesId)) {
      return { pitchMm: 71, singleSpanMm: 84, windowMm: 55, boxDiameterMm: 68 };
    }
    return { pitchMm: 71, singleSpanMm: 82, windowMm: 55, boxDiameterMm: 68 };
  }

  function buildFrame(cfg) {
    disposeChildren(rootGroup);
    disposeChildren(dimensionsGroup);

    const seriesId = cfg.seriesId || 'rubim_universal';
    const metrics = getSeriesMetrics(seriesId);
    const isRoundRetro = ROUND_RETRO_SERIES.has(seriesId);
    const isMetalSeries = METAL_SERIES.has(seriesId);
    const isGlassSeries = GLASS_FRAMELESS_SERIES.has(seriesId);

    const postsCount = Math.max(1, Math.min(8, cfg.postsCount || 3));
    const isHoriz = (cfg.orientation || 'horizontal') === 'horizontal';
    const palette = FRAME_COLORS[cfg.color] || FRAME_COLORS.white;
    const mods = [];
    for (let i = 0; i < postsCount; i++) {
      mods.push((cfg.modules && cfg.modules[i]) || 'socket_2p_pe');
    }

    const postInfos = mods.map((m, i) => ({
      index: i,
      mod: m,
      ...resolveBackboxDepth(m, cfg),
    }));

    const maxBoxDepthMm = postInfos.reduce((mx, p) => Math.max(mx, p.depthMm), 45);
    const wallY = maxBoxDepthMm / 10;
    const pitchU = metrics.pitchMm / 10;
    const spanU = metrics.singleSpanMm / 10;
    const winU = metrics.windowMm / 10;
    const longSpanMm = metrics.singleSpanMm + (postsCount - 1) * metrics.pitchMm;
    const Wmm = isHoriz ? longSpanMm : metrics.singleSpanMm;
    const Hmm = isHoriz ? metrics.singleSpanMm : longSpanMm;
    const W = Wmm / 10;
    const H = Hmm / 10;

    // Материалы
    const frameMat = new THREE.MeshStandardMaterial({
      color: palette.face,
      roughness: isGlassSeries ? 0.08 : isMetalSeries ? 0.22 : 0.25,
      metalness: isMetalSeries ? 0.72 : isGlassSeries ? 0.15 : 0.04,
      transparent: currentXray || isGlassSeries,
      opacity: currentXray ? 0.32 : isGlassSeries ? 0.88 : 1.0,
      wireframe: currentWireframe,
    });
    const insertMat = new THREE.MeshStandardMaterial({
      color: palette.insert,
      roughness: 0.24,
      metalness: 0.03,
      transparent: currentXray,
      opacity: currentXray ? 0.42 : 1.0,
      wireframe: currentWireframe,
    });
    const recessMat = new THREE.MeshStandardMaterial({
      color: palette.bevel,
      roughness: 0.42,
      metalness: 0.05,
      wireframe: currentWireframe,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.48,
      metalness: 0.25,
      wireframe: currentWireframe,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.28,
      metalness: 0.85,
      wireframe: currentWireframe,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.22,
      metalness: 0.88,
      wireframe: currentWireframe,
    });
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.55,
      roughness: 0.2,
    });
    const greenLedMat = new THREE.MeshStandardMaterial({
      color: 0x16a34a,
      emissive: 0x22c55e,
      emissiveIntensity: 0.45,
      roughness: 0.2,
    });
    const violetMat = new THREE.MeshStandardMaterial({
      color: 0x7c3aed,
      emissive: 0x7c3aed,
      emissiveIntensity: 0.35,
      roughness: 0.25,
    });
    const indigoGlowMat = new THREE.MeshStandardMaterial({
      color: 0x6366f1,
      emissive: 0x6366f1,
      emissiveIntensity: 0.65,
      roughness: 0.2,
    });
    const blueAccentMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.3,
      metalness: 0.1,
    });
    const redMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.35,
      metalness: 0.2,
    });
    const lcdMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x0369a1,
      emissiveIntensity: 0.45,
      roughness: 0.15,
      metalness: 0.2,
    });
    const fresnelMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.65,
      metalness: 0.02,
      transparent: true,
      opacity: currentXray ? 0.45 : 0.92,
      wireframe: currentWireframe,
    });
    const tealMat = new THREE.MeshStandardMaterial({
      color: 0x0891b2,
      roughness: 0.3,
      metalness: 0.15,
      wireframe: currentWireframe,
    });
    const amberGlowMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.65,
      roughness: 0.2,
    });

    // 1. Плоскость стены
    if (cfg.installationType !== 'surface') {
      const wallPlane = new THREE.Mesh(
        new THREE.BoxGeometry(W + 3.4, 0.25, H + 3.4),
        new THREE.MeshStandardMaterial({
          color: cfg.installationType === 'hollow_wall' ? 0xe2e8f0 : 0xcbd5e1,
          roughness: 0.85,
          transparent: true,
          opacity: currentXray ? 0.14 : 0.34,
          depthWrite: false,
          wireframe: currentWireframe,
        })
      );
      wallPlane.position.set(0, wallY - 0.125, 0);
      wallPlane.userData.isWallSlice = true;
      rootGroup.add(wallPlane);
    }

    // 2. Внешняя декоративная рамка
    const plateRadius = isRoundRetro ? Math.min(W, H) / 2 - 0.05 : isGlassSeries ? 0.18 : 0.52;
    const outerShape = createRoundedPlateShape(W, H, plateRadius);
    for (let i = 0; i < postsCount; i++) {
      const offsetUnits = (-((postsCount - 1) * pitchU) / 2) + i * pitchU;
      const px = isHoriz ? offsetUnits : 0;
      const pz = isHoriz ? 0 : offsetUnits;
      outerShape.holes.push(createWindowHolePath(px, -pz, winU, 0.24));
    }

    const plateGeo = new THREE.ExtrudeGeometry(outerShape, {
      steps: 1,
      depth: isGlassSeries ? 0.62 : 0.78,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.08,
      bevelSegments: 2,
    });
    plateGeo.rotateX(-Math.PI / 2);
    const plateMesh = new THREE.Mesh(plateGeo, frameMat);
    plateMesh.position.set(0, wallY, 0);
    plateMesh.castShadow = true;
    plateMesh.receiveShadow = true;
    rootGroup.add(plateMesh);

    // 3. Построение постов: подрозетники сзади + механизмы спереди
    for (let i = 0; i < postsCount; i++) {
      const info = postInfos[i];
      const offsetUnits = (-((postsCount - 1) * pitchU) / 2) + i * pitchU;
      const px = isHoriz ? offsetUnits : 0;
      const pz = isHoriz ? 0 : offsetUnits;
      const boxD = info.depthMm / 10;
      const boxCenterY = wallY - boxD / 2;
      const boxRad = metrics.boxDiameterMm / 20;

      // А) Подрозетник / накладная коробка
      if (cfg.installationType === 'surface') {
        const surfBox = new THREE.Mesh(
          new THREE.BoxGeometry(Math.min(7.6, spanU - 0.4), boxD, Math.min(7.6, spanU - 0.4)),
          new THREE.MeshStandardMaterial({
            color: palette.bevel,
            roughness: 0.35,
            metalness: 0.04,
            wireframe: currentWireframe,
          })
        );
        surfBox.position.set(px, boxCenterY, pz);
        surfBox.castShadow = true;
        surfBox.receiveShadow = true;
        rootGroup.add(surfBox);
      } else {
        const isHollow = cfg.installationType === 'hollow_wall';
        const boxColor = isHollow
          ? info.isDeep
            ? 0xc2410c
            : 0xf97316
          : info.isDeep
          ? 0x1d4ed8
          : 0x3b82f6;
        const boxMat = new THREE.MeshStandardMaterial({
          color: boxColor,
          roughness: 0.45,
          metalness: 0.05,
          wireframe: currentWireframe,
        });

        const cup = new THREE.Mesh(
          new THREE.CylinderGeometry(boxRad - 0.05, boxRad - 0.12, boxD, 32),
          boxMat
        );
        cup.position.set(px, boxCenterY, pz);
        cup.castShadow = true;
        cup.receiveShadow = true;
        rootGroup.add(cup);

        const flange = new THREE.Mesh(
          new THREE.CylinderGeometry(boxRad + 0.15, boxRad + 0.15, 0.22, 32),
          boxMat
        );
        flange.position.set(px, wallY - 0.11, pz);
        rootGroup.add(flange);

        const knockRing = new THREE.Mesh(
          new THREE.CylinderGeometry(1.0, 1.0, 0.08, 20),
          darkMat
        );
        knockRing.position.set(px, wallY - boxD - 0.01, pz);
        rootGroup.add(knockRing);

        if (isHollow) {
          [-1, 1].forEach((sideSign) => {
            const ear = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.85, 1.2), chromeMat);
            ear.position.set(px + sideSign * (boxRad + 0.05), wallY - 1.4, pz);
            rootGroup.add(ear);
          });
        }
      }

      // Табличка глубины подрозетника
      const depthBadge = createBadgeSprite(
        THREE,
        `P${i + 1}: ${info.depthMm}мм${info.isDeep ? ' ГЛУБ' : ''}`,
        info.isDeep ? '#fff7ed' : '#f8fafc',
        info.isDeep ? '#ea580c' : '#2563eb',
        info.isDeep ? '#9a3412' : '#1e3a8a'
      );
      depthBadge.position.set(
        isHoriz ? px : -5.6,
        wallY - boxD - 0.55,
        isHoriz ? 5.1 : pz
      );
      rootGroup.add(depthBadge);

      // Б) Лицевой механизм (масштабируется под winU)
      const s = winU / 5.5;
      const modGroup = new THREE.Group();
      modGroup.position.set(px, wallY, pz);
      modGroup.scale.set(s, 1, s);
      rootGroup.add(modGroup);

      const baseInsert = new THREE.Mesh(
        new THREE.BoxGeometry(5.42, 0.45, 5.42),
        insertMat
      );
      baseInsert.position.set(0, 0.72, 0);
      baseInsert.castShadow = true;
      baseInsert.receiveShadow = true;
      modGroup.add(baseInsert);

      const mod = info.mod;

      if (mod.startsWith('socket_') && mod !== 'socket_fo') {
        const hasBottomAddon =
          mod === 'socket_usb' ||
          mod === 'socket_rcd' ||
          mod === 'socket_timer' ||
          mod === 'socket_wifi' ||
          mod === 'socket_radio';
        const zOff = hasBottomAddon ? -0.45 : 0;
        const rWell = hasBottomAddon ? 1.85 : 2.12;

        if (mod === 'module_slot') {
          const adapterFrame = new THREE.Mesh(
            new THREE.BoxGeometry(4.9, 0.24, 4.9),
            tealMat
          );
          adapterFrame.position.set(0, 0.94, 0);
          modGroup.add(adapterFrame);
        }

        const well = new THREE.Mesh(
          new THREE.CylinderGeometry(rWell, rWell, 0.36, 32),
          recessMat
        );
        well.position.set(0, 0.88, zOff);
        modGroup.add(well);

        const innerFace = new THREE.Mesh(
          new THREE.CylinderGeometry(rWell - 0.25, rWell - 0.25, 0.08, 32),
          insertMat
        );
        innerFace.position.set(0, 1.03, zOff);
        modGroup.add(innerFace);

        [-0.95, 0.95].forEach((dx) => {
          const pinHole = new THREE.Mesh(
            new THREE.CylinderGeometry(0.24, 0.24, 0.14, 16),
            darkMat
          );
          pinHole.position.set(dx, 1.06, zOff);
          modGroup.add(pinHole);
          if (mod === 'socket_shutter') {
            const shutter = new THREE.Mesh(
              new THREE.BoxGeometry(0.42, 0.06, 0.44),
              chromeMat
            );
            shutter.position.set(dx, 1.08, zOff);
            modGroup.add(shutter);
          }
        });

        if (mod !== 'socket_1') {
          [-1, 1].forEach((dz) => {
            const clip = new THREE.Mesh(
              new THREE.BoxGeometry(0.28, 0.36, 0.42),
              brassMat
            );
            clip.position.set(0, 1.12, zOff + dz * (rWell - 0.18));
            modGroup.add(clip);
          });
        }

        if (mod === 'socket_usb') {
          const usbA = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.18, 0.44), darkMat);
          usbA.position.set(-0.8, 0.98, 1.9);
          modGroup.add(usbA);
          const usbC = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.18, 0.34), darkMat);
          usbC.position.set(0.8, 0.98, 1.9);
          modGroup.add(usbC);
        } else if (mod === 'socket_rcd') {
          const testBtn = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.26, 0.5), tealMat);
          testBtn.position.set(-0.6, 1.02, 1.9);
          modGroup.add(testBtn);
          const statusLed = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.18, 12), greenLedMat);
          statusLed.position.set(0.85, 1.02, 1.9);
          modGroup.add(statusLed);
        } else if (mod === 'socket_eject') {
          const ejectRing = new THREE.Mesh(
            new THREE.TorusGeometry(rWell + 0.08, 0.08, 8, 28),
            blueAccentMat
          );
          ejectRing.rotation.x = Math.PI / 2;
          ejectRing.position.set(0, 1.06, 0);
          modGroup.add(ejectRing);
        } else if (mod === 'socket_timer' || mod === 'socket_wifi' || mod === 'socket_radio') {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.2, 0.72), lcdMat);
          bar.position.set(0, 1.02, 1.85);
          modGroup.add(bar);
          const dot = new THREE.Mesh(
            new THREE.CylinderGeometry(0.14, 0.14, 0.22, 12),
            mod === 'socket_wifi' ? blueAccentMat : mod === 'socket_radio' ? amberGlowMat : greenLedMat
          );
          dot.position.set(1.0, 1.05, 1.85);
          modGroup.add(dot);
        } else if (mod === 'socket_glow' || mod === 'socket_smart') {
          const halo = new THREE.Mesh(
            new THREE.TorusGeometry(rWell + 0.06, 0.07, 8, 28),
            mod === 'socket_smart' ? indigoGlowMat : amberGlowMat
          );
          halo.rotation.x = Math.PI / 2;
          halo.position.set(0, 1.06, 0);
          modGroup.add(halo);
        } else if (mod === 'socket_ip44' || mod === 'socket_cover') {
          const hinge = new THREE.Mesh(
            new THREE.CylinderGeometry(0.22, 0.22, 2.8, 12),
            mod === 'socket_ip44' ? blueAccentMat : chromeMat
          );
          hinge.rotation.z = Math.PI / 2;
          hinge.position.set(0, 1.25, -2.35);
          modGroup.add(hinge);

          const lid = new THREE.Mesh(new THREE.BoxGeometry(4.95, 0.24, 4.95), insertMat);
          lid.position.set(0, 1.48, 0.05);
          lid.rotation.x = -0.18;
          lid.castShadow = true;
          modGroup.add(lid);
        }
      } else if (mod === 'usb_charger' || mod === 'usb_c' || mod === 'usb_a_a') {
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.24, 3.2), recessMat);
        bezel.position.set(0, 0.98, 0);
        modGroup.add(bezel);
        if (mod === 'usb_c') {
          const portC = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.22, 0.44), darkMat);
          portC.position.set(0, 1.08, 0);
          modGroup.add(portC);
        } else if (mod === 'usb_a_a') {
          [-0.55, 0.55].forEach((dz) => {
            const portA = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.22, 0.52), darkMat);
            portA.position.set(0, 1.08, dz);
            modGroup.add(portA);
            const tongue = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.24, 0.2), blueAccentMat);
            tongue.position.set(0, 1.09, dz);
            modGroup.add(tongue);
          });
        } else {
          const portA = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.22, 0.55), darkMat);
          portA.position.set(0, 1.08, -0.55);
          modGroup.add(portA);
          const tongue = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.24, 0.2), blueAccentMat);
          tongue.position.set(0, 1.09, -0.55);
          modGroup.add(tongue);
          const portC = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.22, 0.42), darkMat);
          portC.position.set(0, 1.08, 0.6);
          modGroup.add(portC);
        }
        const pdLed = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.14, 0.14, 12),
          greenLedMat
        );
        pdLed.position.set(0, 1.12, -1.2);
        modGroup.add(pdLed);
      } else if (
        mod === 'switch_touch' ||
        mod === 'switch_smart' ||
        mod === 'switch_contactless' ||
        mod === 'dimmer_smart'
      ) {
        const glassPlate = new THREE.Mesh(
          new THREE.BoxGeometry(5.1, 0.36, 5.1),
          insertMat
        );
        glassPlate.position.set(0, 1.1, 0);
        modGroup.add(glassPlate);

        const touchRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.85, 0.09, 10, 28),
          indigoGlowMat
        );
        touchRing.rotation.x = Math.PI / 2;
        touchRing.position.set(0, 1.3, 0);
        modGroup.add(touchRing);
      } else if (mod === 'switch_bus' || mod === 'panel_scene') {
        [-1.25, 1.25].forEach((dz) => {
          [-1.25, 1.25].forEach((dx) => {
            const tile = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.4, 2.2), insertMat);
            tile.position.set(dx, 1.12, dz);
            tile.castShadow = true;
            modGroup.add(tile);
          });
        });
        const busLed = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.18, 0.35), greenLedMat);
        busLed.position.set(0, 1.34, 0);
        modGroup.add(busLed);
      } else if (
        mod === 'switch_1g' ||
        mod === 'switch_ip44' ||
        mod === 'switch_glow' ||
        mod === 'switch_load_ind' ||
        mod === 'switch_2pole' ||
        mod === 'switch_3pole' ||
        mod === 'switch_pass' ||
        mod === 'switch_pass_glow' ||
        mod === 'switch_cross' ||
        mod === 'push_1g' ||
        mod === 'button_bell' ||
        mod === 'button_bell_glow' ||
        mod === 'button_cord' ||
        mod === 'dimmer_push'
      ) {
        const rocker = new THREE.Mesh(new THREE.BoxGeometry(4.85, 0.45, 4.85), insertMat);
        rocker.position.set(0, 1.12, 0);
        rocker.rotation.x = mod.startsWith('push') || mod === 'dimmer_push' ? 0.02 : 0.09;
        rocker.castShadow = true;
        modGroup.add(rocker);

        const indicator = new THREE.Mesh(
          new THREE.BoxGeometry(0.8, 0.14, 0.26),
          mod === 'switch_load_ind' || mod === 'switch_2pole' || mod === 'switch_3pole'
            ? redMat
            : mod === 'switch_ip44'
            ? blueAccentMat
            : mod === 'dimmer_push'
            ? violetMat
            : ledMat
        );
        indicator.position.set(0, 1.28, -1.45);
        modGroup.add(indicator);

        if (mod === 'switch_ip44') {
          const hinge = new THREE.Mesh(
            new THREE.CylinderGeometry(0.2, 0.2, 2.6, 12),
            blueAccentMat
          );
          hinge.rotation.z = Math.PI / 2;
          hinge.position.set(0, 1.35, -2.25);
          modGroup.add(hinge);
        }

        if (mod === 'button_cord') {
          const cordLine = new THREE.Mesh(
            new THREE.CylinderGeometry(0.11, 0.11, 2.8, 10),
            amberGlowMat
          );
          cordLine.rotation.x = Math.PI / 2;
          cordLine.position.set(0, 1.12, 2.95);
          modGroup.add(cordLine);

          const cordWeight = new THREE.Mesh(
            new THREE.CylinderGeometry(0.32, 0.42, 0.85, 14),
            insertMat
          );
          cordWeight.rotation.x = Math.PI / 2;
          cordWeight.position.set(0, 1.12, 4.35);
          modGroup.add(cordWeight);
        }
      } else if (
        mod === 'switch_2g' ||
        mod === 'switch_pass_2g' ||
        mod === 'switch_cross_2g' ||
        mod === 'push_2g' ||
        mod === 'blinds_switch'
      ) {
        [-1.25, 1.25].forEach((dx, kIdx) => {
          const halfRocker = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.45, 4.85), insertMat);
          halfRocker.position.set(dx, 1.12, 0);
          halfRocker.rotation.x =
            mod === 'push_2g' || mod === 'blinds_switch' ? 0.02 : kIdx === 0 ? 0.09 : -0.07;
          halfRocker.castShadow = true;
          modGroup.add(halfRocker);
        });
        if (mod === 'blinds_switch') {
          const arrowL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.4), indigoGlowMat);
          arrowL.position.set(-1.25, 1.38, 0);
          modGroup.add(arrowL);
          const arrowR = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.4), blueAccentMat);
          arrowR.position.set(1.25, 1.38, 0);
          modGroup.add(arrowR);
        }
      } else if (mod === 'switch_3g' || mod === 'switch_4') {
        const xs = mod === 'switch_4' ? [-1.8, -0.6, 0.6, 1.8] : [-1.62, 0, 1.62];
        const wK = mod === 'switch_4' ? 1.08 : 1.48;
        xs.forEach((dx, kIdx) => {
          const key = new THREE.Mesh(new THREE.BoxGeometry(wK, 0.45, 4.85), insertMat);
          key.position.set(dx, 1.12, 0);
          key.rotation.x = kIdx % 2 === 1 ? -0.07 : 0.08;
          key.castShadow = true;
          modGroup.add(key);
        });
      } else if (mod === 'card_switch' || mod === 'switch_keycard_delay') {
        const pocket = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.42, 3.8), recessMat);
        pocket.position.set(0, 1.02, 0.3);
        modGroup.add(pocket);
        const card = new THREE.Mesh(
          new THREE.BoxGeometry(3.2, 0.14, 4.1),
          new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.3 })
        );
        card.position.set(0, 1.32, -0.35);
        card.rotation.x = -0.14;
        modGroup.add(card);
        const cardLed = new THREE.Mesh(
          new THREE.BoxGeometry(0.6, 0.15, 0.2),
          mod === 'switch_keycard_delay' ? redMat : ledMat
        );
        cardLed.position.set(0, 1.26, 1.6);
        modGroup.add(cardLed);
      } else if (mod === 'dimmer' || mod === 'dimmer_1_10v' || mod === 'fan_ctrl') {
        const ring = new THREE.Mesh(
          new THREE.CylinderGeometry(1.9, 1.95, 0.28, 32),
          recessMat
        );
        ring.position.set(0, 1.0, 0);
        modGroup.add(ring);
        const knob = new THREE.Mesh(
          new THREE.CylinderGeometry(1.42, 1.58, 0.85, 32),
          insertMat
        );
        knob.position.set(0, 1.45, 0);
        knob.castShadow = true;
        modGroup.add(knob);
        const ptr = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 0.12, 0.9),
          mod === 'fan_ctrl' ? tealMat : violetMat
        );
        ptr.position.set(0.45, 1.88, -0.45);
        ptr.rotation.y = -Math.PI / 4;
        modGroup.add(ptr);
      } else if (mod === 'thermostat' || mod === 'thermostat_smart' || mod === 'timer') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(4.95, 0.52, 4.95), insertMat);
        body.position.set(0, 1.14, 0);
        modGroup.add(body);
        const screen = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 2.3), lcdMat);
        screen.position.set(0, 1.42, -0.65);
        modGroup.add(screen);
        [-1.15, 0, 1.15].forEach((bx) => {
          const btn = new THREE.Mesh(
            new THREE.BoxGeometry(0.9, 0.16, 0.75),
            bx === 0 ? greenLedMat : recessMat
          );
          btn.position.set(bx, 1.42, 1.2);
          modGroup.add(btn);
        });
      } else if (mod === 'motion_sensor') {
        const collar = new THREE.Mesh(
          new THREE.CylinderGeometry(1.85, 2.05, 0.36, 28),
          recessMat
        );
        collar.position.set(0, 1.08, 0);
        modGroup.add(collar);
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(1.52, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
          fresnelMat
        );
        dome.position.set(0, 1.24, 0);
        modGroup.add(dome);
      } else if (mod === 'audio_speaker') {
        [-0.95, 0.95].forEach((dx, bIdx) => {
          const collar = new THREE.Mesh(
            new THREE.CylinderGeometry(0.62, 0.68, 0.35, 20),
            bIdx === 0 ? redMat : darkMat
          );
          collar.position.set(dx, 1.06, 0);
          modGroup.add(collar);
          const postCap = new THREE.Mesh(
            new THREE.CylinderGeometry(0.42, 0.48, 0.65, 20),
            brassMat
          );
          postCap.position.set(dx, 1.48, 0);
          modGroup.add(postCap);
        });
      } else if (mod === 'mic') {
        const xlrCollar = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.32, 24), recessMat);
        xlrCollar.position.set(0, 1.1, 0);
        modGroup.add(xlrCollar);
        const xlrCore = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.22, 20), darkMat);
        xlrCore.position.set(0, 1.22, 0);
        modGroup.add(xlrCore);
        [[-0.3, -0.1], [0.3, -0.1], [0, 0.32]].forEach(([px0, pz0]) => {
          const p = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.18, 10), chromeMat);
          p.position.set(px0, 1.32, pz0);
          modGroup.add(p);
        });
      } else if (mod === 'tv' || mod === 'tv_fm' || mod === 'tv_sat' || mod === 'tv_fm_sat') {
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.24, 3.4), recessMat);
        bezel.position.set(0, 0.98, 0);
        modGroup.add(bezel);
        if (mod === 'tv') {
          const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.85, 20), chromeMat);
          sleeve.position.set(0, 1.38, 0);
          modGroup.add(sleeve);
        } else if (mod === 'tv_fm' || mod === 'tv_sat') {
          const sL = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.8, 20), chromeMat);
          sL.position.set(-1.0, 1.36, 0);
          modGroup.add(sL);
          const sR = new THREE.Mesh(
            new THREE.CylinderGeometry(0.52, 0.52, 0.85, mod === 'tv_sat' ? 6 : 20),
            mod === 'tv_sat' ? brassMat : chromeMat
          );
          sR.position.set(1.0, 1.38, 0);
          modGroup.add(sR);
        } else {
          [-1.0, 1.0].forEach((dx) => {
            const sT = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.78, 18), chromeMat);
            sT.position.set(dx, 1.36, -0.7);
            modGroup.add(sT);
          });
          const sB = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.85, 6), brassMat);
          sB.position.set(0, 1.38, 0.8);
          modGroup.add(sB);
        }
      } else if (mod === 'rj45' || mod === 'rj45_cat6a' || mod === 'rj45_keystone' || mod === 'rj11') {
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.24, 3.2), recessMat);
        bezel.position.set(0, 0.98, 0);
        modGroup.add(bezel);
        const jack = new THREE.Mesh(
          new THREE.BoxGeometry(mod === 'rj11' ? 1.2 : 1.6, 0.24, 1.3),
          mod === 'rj45_cat6a' ? chromeMat : darkMat
        );
        jack.position.set(0, 1.12, 0);
        modGroup.add(jack);
        if (mod === 'rj45_cat6a') {
          const inner = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.26, 1.0), darkMat);
          inner.position.set(0, 1.14, 0);
          modGroup.add(inner);
        }
      } else if (mod === 'rj45_2' || mod === 'rj11_rj45') {
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.24, 3.2), recessMat);
        bezel.position.set(0, 0.98, 0);
        modGroup.add(bezel);
        const jL = new THREE.Mesh(
          new THREE.BoxGeometry(mod === 'rj11_rj45' ? 1.1 : 1.35, 0.24, 1.2),
          darkMat
        );
        jL.position.set(-1.0, 1.12, 0);
        modGroup.add(jL);
        const jR = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.24, 1.2), darkMat);
        jR.position.set(1.0, 1.12, 0);
        modGroup.add(jR);
      } else if (mod === 'hdmi') {
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.24, 2.8), recessMat);
        bezel.position.set(0, 0.98, 0);
        modGroup.add(bezel);
        const port = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.24, 0.85), darkMat);
        port.position.set(0, 1.12, 0);
        modGroup.add(port);
        const tongue = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.26, 0.2), brassMat);
        tongue.position.set(0, 1.13, 0);
        modGroup.add(tongue);
      } else if (mod === 'socket_fo') {
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.24, 2.8), recessMat);
        bezel.position.set(0, 0.98, 0);
        modGroup.add(bezel);
        [-0.5, 0.5].forEach((dx) => {
          const coupler = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.28, 1.0), tealMat);
          coupler.position.set(dx, 1.14, 0);
          modGroup.add(coupler);
        });
      } else if (mod === 'wifi_ap' || mod === 'radio_fm') {
        const face = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.44, 4.9), insertMat);
        face.position.set(0, 1.12, 0);
        modGroup.add(face);
        const scr = new THREE.Mesh(
          new THREE.BoxGeometry(mod === 'wifi_ap' ? 1.6 : 3.2, 0.18, mod === 'wifi_ap' ? 0.3 : 1.6),
          mod === 'wifi_ap' ? blueAccentMat : lcdMat
        );
        scr.position.set(0, 1.34, -0.8);
        modGroup.add(scr);
        const lower = new THREE.Mesh(
          new THREE.BoxGeometry(mod === 'wifi_ap' ? 1.4 : 3.0, 0.18, mod === 'wifi_ap' ? 0.9 : 1.0),
          darkMat
        );
        lower.position.set(0, 1.32, 1.1);
        modGroup.add(lower);
      } else if (mod === 'combo_tv_lan' || mod === 'combo_usb_lan' || mod === 'combo_hdmi_usb') {
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.24, 3.2), recessMat);
        bezel.position.set(0, 0.98, 0);
        modGroup.add(bezel);
        if (mod === 'combo_tv_lan') {
          const tvS = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.78, 18), chromeMat);
          tvS.position.set(-1.05, 1.34, 0);
          modGroup.add(tvS);
          const lanJ = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.24, 1.2), darkMat);
          lanJ.position.set(1.0, 1.12, 0);
          modGroup.add(lanJ);
        } else if (mod === 'combo_usb_lan') {
          const uA = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.22, 0.5), darkMat);
          uA.position.set(-1.05, 1.12, -0.4);
          modGroup.add(uA);
          const uC = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 0.34), blueAccentMat);
          uC.position.set(-1.05, 1.12, 0.5);
          modGroup.add(uC);
          const lanJ = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.24, 1.2), darkMat);
          lanJ.position.set(1.0, 1.12, 0);
          modGroup.add(lanJ);
        } else {
          const hP = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.24, 0.75), darkMat);
          hP.position.set(-1.0, 1.12, 0);
          modGroup.add(hP);
          const hT = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.26, 0.2), brassMat);
          hT.position.set(-1.0, 1.13, 0);
          modGroup.add(hT);
          const uP = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.22, 0.5), darkMat);
          uP.position.set(1.05, 1.12, 0);
          modGroup.add(uP);
        }
      } else if (mod === 'buzzer') {
        const dome = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, 0.4, 24), recessMat);
        dome.position.set(0, 1.14, 0);
        modGroup.add(dome);
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.16, 16), amberGlowMat);
        ring.position.set(0, 1.32, 0);
        modGroup.add(ring);
      } else if (mod === 'night_light') {
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.24, 4.2), recessMat);
        bezel.position.set(0, 0.98, 0);
        modGroup.add(bezel);
        const diff = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.24, 1.2), amberGlowMat);
        diff.position.set(0, 1.14, -0.2);
        modGroup.add(diff);
      } else if (mod === 'cable_outlet') {
        const hood = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.55, 1.8), recessMat);
        hood.position.set(0, 1.2, 0.6);
        modGroup.add(hood);
        const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.6, 14), darkMat);
        cable.rotation.x = Math.PI / 2;
        cable.position.set(0, 1.14, 1.6);
        modGroup.add(cable);
      } else if (mod === 'special') {
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.24, 4.2), recessMat);
        bezel.position.set(0, 0.98, 0);
        modGroup.add(bezel);
        const badge = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.24, 1.4), blueAccentMat);
        badge.position.set(0, 1.14, 0);
        modGroup.add(badge);
      } else {
        // Заглушка (blank) — чистая ровная панель без отверстий
        const plate = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.32, 4.9), insertMat);
        plate.position.set(0, 1.06, 0);
        modGroup.add(plate);
      }
    }

    // 4. Размерные линии габаритов рамки и максимальной глубины
    const dimMat = new THREE.LineBasicMaterial({ color: 0x2563eb });
    const zDim = H / 2 + 1.1;
    dimensionsGroup.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(-W / 2, wallY, H / 2 + 0.2),
          new THREE.Vector3(-W / 2, wallY, zDim),
          new THREE.Vector3(W / 2, wallY, zDim),
          new THREE.Vector3(W / 2, wallY, H / 2 + 0.2),
        ]),
        dimMat
      )
    );
    const wSprite = createBadgeSprite(THREE, `W = ${Wmm} мм`, '#ffffff', '#2563eb', '#1e3a8a');
    wSprite.position.set(0, wallY + 0.4, zDim + 0.35);
    dimensionsGroup.add(wSprite);

    const xDim = W / 2 + 1.1;
    dimensionsGroup.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(W / 2 + 0.2, 0, -H / 2),
          new THREE.Vector3(xDim, 0, -H / 2),
          new THREE.Vector3(xDim, wallY, -H / 2),
          new THREE.Vector3(W / 2 + 0.2, wallY, -H / 2),
        ]),
        dimMat
      )
    );
    const dSprite = createBadgeSprite(
      THREE,
      `Подрозетник до ${maxBoxDepthMm} мм`,
      '#ffffff',
      '#2563eb',
      '#1e3a8a'
    );
    dSprite.position.set(xDim + 1.3, wallY / 2, -H / 2);
    dimensionsGroup.add(dSprite);
  }

  buildFrame(currentConfig);

  return {
    group: rootGroup,
    dimensionsGroup,
    updateState(state) {
      const nextXray = typeof state.xrayMode === 'boolean' ? state.xrayMode : currentXray;
      const nextWire = typeof state.wireframe === 'boolean' ? state.wireframe : currentWireframe;
      const nextCfg = state.frameConfig || currentConfig;

      const cfgChanged = JSON.stringify(nextCfg) !== JSON.stringify(currentConfig);
      const modeChanged = nextXray !== currentXray || nextWire !== currentWireframe;

      currentConfig = {
        ...currentConfig,
        ...nextCfg,
        modules: Array.isArray(nextCfg.modules) ? [...nextCfg.modules] : currentConfig.modules,
      };
      currentXray = nextXray;
      currentWireframe = nextWire;

      if (cfgChanged || modeChanged) {
        buildFrame(currentConfig);
      }
    },
  };
}
