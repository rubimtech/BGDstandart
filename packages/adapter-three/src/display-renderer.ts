import * as THREE from 'three';
import {
  evaluateDisplayViewModel,
  type BehaviorRuntimeState,
  type BgdCanonicalIR,
  type BgdDisplayElementDef,
  type IrDisplay,
} from '@bgd/core';

const SEVEN_SEG_MAP: Record<string, readonly number[]> = {
  '0': [1, 1, 1, 1, 1, 1, 0],
  '1': [0, 1, 1, 0, 0, 0, 0],
  '2': [1, 1, 0, 1, 1, 0, 1],
  '3': [1, 1, 1, 1, 0, 0, 1],
  '4': [0, 1, 1, 0, 0, 1, 1],
  '5': [1, 0, 1, 1, 0, 1, 1],
  '6': [1, 0, 1, 1, 1, 1, 1],
  '7': [1, 1, 1, 0, 0, 0, 0],
  '8': [1, 1, 1, 1, 1, 1, 1],
  '9': [1, 1, 1, 1, 0, 1, 1],
  '-': [0, 0, 0, 0, 0, 0, 1],
  'E': [1, 0, 0, 1, 1, 1, 1],
  'r': [0, 0, 0, 0, 1, 0, 1],
  'F': [1, 0, 0, 0, 1, 1, 1],
  'o': [0, 0, 1, 1, 1, 0, 1],
  'n': [0, 0, 1, 0, 1, 0, 1],
  ' ': [0, 0, 0, 0, 0, 0, 0],
};

function drawSevenSegChar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  char: string,
  color: string,
  dimColor: string,
  skewRatio: number
): void {
  const segs = SEVEN_SEG_MAP[char] ?? SEVEN_SEG_MAP[' '];
  const t = Math.max(2.5, w * 0.16);
  const halfH = h / 2;

  const drawSeg = (x1: number, y1: number, x2: number, y2: number, active: boolean) => {
    ctx.save();
    ctx.transform(1, 0, skewRatio, 1, x, y);
    ctx.fillStyle = active ? color : dimColor;
    ctx.beginPath();
    if (Math.abs(y1 - y2) < 1) {
      ctx.moveTo(x1 + t * 0.5, y1);
      ctx.lineTo(x1 + t, y1 - t * 0.5);
      ctx.lineTo(x2 - t, y1 - t * 0.5);
      ctx.lineTo(x2 - t * 0.5, y1);
      ctx.lineTo(x2 - t, y1 + t * 0.5);
      ctx.lineTo(x1 + t, y1 + t * 0.5);
    } else {
      ctx.moveTo(x1, y1 + t * 0.5);
      ctx.lineTo(x1 + t * 0.5, y1 + t);
      ctx.lineTo(x1 + t * 0.5, y2 - t);
      ctx.lineTo(x1, y2 - t * 0.5);
      ctx.lineTo(x1 - t * 0.5, y2 - t);
      ctx.lineTo(x1 - t * 0.5, y1 + t);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  drawSeg(2, 2, w - 2, 2, segs[0] === 1);
  drawSeg(w - 2, 2, w - 2, halfH, segs[1] === 1);
  drawSeg(w - 2, halfH, w - 2, h - 2, segs[2] === 1);
  drawSeg(2, h - 2, w - 2, h - 2, segs[3] === 1);
  drawSeg(2, halfH, 2, h - 2, segs[4] === 1);
  drawSeg(2, 2, 2, halfH, segs[5] === 1);
  drawSeg(2, halfH, w - 2, halfH, segs[6] === 1);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  if (rad <= 0) {
    ctx.rect(x, y, w, h);
    return;
  }
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export interface DisplayHitResult {
  displayId: string;
  buttonId: string;
  event?: string;
}

export interface ThreeDisplaysController {
  group: THREE.Group;
  update: (ir: BgdCanonicalIR, runtime: BehaviorRuntimeState, force?: boolean) => void;
  hitTest: (mesh: THREE.Object3D, uv: THREE.Vector2) => DisplayHitResult | null;
  dispose: () => void;
}

interface MountedDisplay {
  def: IrDisplay;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  material: THREE.MeshStandardMaterial;
  mesh: THREE.Mesh;
  lastSignature: string;
  lastRenderMs: number;
}

/**
 * General, data-driven vector display renderer for BGD 0.4.0 IrDisplay[].
 * Zero device-specific branches; works purely from declarative elements.
 */
export function buildDisplaysController(displays: IrDisplay[]): ThreeDisplaysController {
  const group = new THREE.Group();
  group.name = 'BGD_Displays';

  const mounted: MountedDisplay[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  if (typeof document !== 'undefined') {
    for (const def of displays) {
      const canvas = document.createElement('canvas');
      canvas.width = def.resolutionPx[0];
      canvas.height = def.resolutionPx[1];
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      textures.push(texture);

      const material = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: texture,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: texture,
        emissiveIntensity: def.emissiveIntensity,
        roughness: 0.22,
        metalness: 0.08,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      mats.push(material);

      const geo = new THREE.PlaneGeometry(def.widthMm, def.heightMm);
      geos.push(geo);

      const mesh = new THREE.Mesh(geo, material);
      mesh.name = `BGD_Display_${def.id}`;
      mesh.userData = { bgdDisplayId: def.id };
      mesh.position.set(def.position[0], def.position[1], def.position[2]);

      const normal = new THREE.Vector3(def.normal[0], def.normal[1], def.normal[2]).normalize();
      const rawUp = new THREE.Vector3(def.up[0], def.up[1], def.up[2]).normalize();
      const right = new THREE.Vector3().crossVectors(rawUp, normal);
      if (right.lengthSq() < 1e-6) {
        right.set(1, 0, 0);
      } else {
        right.normalize();
      }
      const up = new THREE.Vector3().crossVectors(normal, right).normalize();
      const basis = new THREE.Matrix4().makeBasis(right, up, normal);
      mesh.quaternion.setFromRotationMatrix(basis);

      group.add(mesh);
      mounted.push({
        def,
        canvas,
        ctx,
        texture,
        material,
        mesh,
        lastSignature: '',
        lastRenderMs: 0,
      });
    }
  }

  const renderElement = (
    ctx: CanvasRenderingContext2D,
    el: BgdDisplayElementDef,
    active: boolean,
    colorOverride: string | undefined,
    formattedValue: string | undefined,
    numericValue: number | undefined
  ): void => {
    ctx.save();
    if ('opacity' in el && el.opacity !== undefined) {
      ctx.globalAlpha = el.opacity;
    }

    switch (el.kind) {
      case 'rect': {
        drawRoundedRect(ctx, el.x, el.y, el.width, el.height, el.rx ?? 0);
        if (el.fill && el.fill !== 'none') {
          ctx.fillStyle = el.fill;
          ctx.fill();
        }
        if (el.stroke && el.stroke !== 'none') {
          ctx.strokeStyle = el.stroke;
          ctx.lineWidth = el.strokeWidth ?? 1;
          ctx.stroke();
        }
        break;
      }
      case 'line': {
        ctx.beginPath();
        ctx.moveTo(el.x1, el.y1);
        ctx.lineTo(el.x2, el.y2);
        ctx.strokeStyle = el.stroke ?? '#94a3b8';
        ctx.lineWidth = el.strokeWidth ?? 2;
        ctx.stroke();
        break;
      }
      case 'path': {
        if (typeof Path2D !== 'undefined') {
          const p = new Path2D(el.d);
          if (el.fill && el.fill !== 'none') {
            ctx.fillStyle = el.fill;
            ctx.fill(p);
          }
          if (el.stroke && el.stroke !== 'none') {
            ctx.strokeStyle = el.stroke;
            ctx.lineWidth = el.strokeWidth ?? 2;
            ctx.stroke(p);
          }
        }
        break;
      }
      case 'text': {
        const weight = el.fontWeight ?? '600';
        const style = el.fontStyle ?? 'normal';
        const size = el.fontSize ?? 24;
        const family = el.fontFamily ?? 'system-ui, -apple-system, "Segoe UI", Arial, sans-serif';
        ctx.font = `${style} ${weight} ${size}px ${family}`;
        ctx.fillStyle = colorOverride ?? el.color ?? '#e2e8f0';
        ctx.textAlign = el.align ?? 'left';
        ctx.textBaseline = el.baseline ?? 'alphabetic';
        const txt = formattedValue ?? el.text ?? '';
        ctx.fillText(txt, el.x, el.y);
        break;
      }
      case 'sevenSegment': {
        const col = colorOverride ?? el.color ?? '#ffffff';
        const dimCol = el.dimColor ?? 'rgba(255,255,255,0.07)';
        const skew = el.skewRatio ?? -0.08;
        const gap = el.gap ?? Math.max(4, Math.round(el.digitWidth * 0.2));
        const str = formattedValue ?? '---';
        let cursorX = el.x;
        for (let i = 0; i < str.length; i += 1) {
          const ch = str[i];
          if (ch === '.') {
            ctx.fillStyle = col;
            ctx.beginPath();
            ctx.arc(cursorX - gap * 0.15, el.y + el.digitHeight - 5, Math.max(2.5, el.digitWidth * 0.12), 0, Math.PI * 2);
            ctx.fill();
            cursorX += Math.max(6, gap * 0.7);
          } else {
            drawSevenSegChar(ctx, cursorX, el.y, el.digitWidth, el.digitHeight, ch, col, dimCol, skew);
            cursorX += el.digitWidth + gap;
          }
        }
        break;
      }
      case 'indicator': {
        const col = colorOverride ?? (active && el.activeColor ? el.activeColor : el.color ?? '#22c55e');
        ctx.beginPath();
        ctx.arc(el.x, el.y, el.radius, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
        if (active) {
          ctx.beginPath();
          ctx.arc(el.x, el.y, el.radius * 1.45, 0, Math.PI * 2);
          ctx.strokeStyle = col;
          ctx.globalAlpha = 0.35;
          ctx.lineWidth = Math.max(2, el.radius * 0.3);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        if (el.label) {
          ctx.fillStyle = '#e2e8f0';
          ctx.font = `700 ${Math.max(10, Math.round(el.radius * 1.1))}px system-ui, sans-serif`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(el.label, el.x + el.radius * 1.6, el.y);
        }
        break;
      }
      case 'bar': {
        drawRoundedRect(ctx, el.x, el.y, el.width, el.height, 3);
        ctx.fillStyle = el.bgColor ?? '#1e293b';
        ctx.fill();
        const span = Math.max(1e-6, el.max - el.min);
        const norm = Math.max(0, Math.min(1, ((numericValue ?? el.min) - el.min) / span));
        drawRoundedRect(ctx, el.x, el.y, el.width * norm, el.height, 3);
        ctx.fillStyle = colorOverride ?? el.fillColor ?? '#38bdf8';
        ctx.fill();
        break;
      }
      case 'graph': {
        drawRoundedRect(ctx, el.x, el.y, el.width, el.height, 3);
        ctx.fillStyle = el.bgColor ?? '#0f172a';
        ctx.fill();
        if (el.values.length >= 2) {
          const minV = Math.min(...el.values);
          const maxV = Math.max(...el.values);
          const span = Math.max(1e-6, maxV - minV);
          ctx.beginPath();
          for (let i = 0; i < el.values.length; i += 1) {
            const px = el.x + (i / (el.values.length - 1)) * el.width;
            const py = el.y + el.height - ((el.values[i] - minV) / span) * (el.height - 6) - 3;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.strokeStyle = el.stroke ?? '#22c55e';
          ctx.lineWidth = el.strokeWidth ?? 2.5;
          ctx.stroke();
        }
        break;
      }
      case 'button': {
        drawRoundedRect(ctx, el.x, el.y, el.width, el.height, el.rx ?? 6);
        ctx.fillStyle = el.fill ?? '#ef4444';
        ctx.fill();
        ctx.fillStyle = el.textColor ?? '#ffffff';
        ctx.font = `700 ${el.fontSize ?? Math.round(el.height * 0.45)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(el.label, el.x + el.width / 2, el.y + el.height / 2 + 1);
        break;
      }
    }
    ctx.restore();
  };

  const update = (ir: BgdCanonicalIR, runtime: BehaviorRuntimeState, force = false): void => {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    for (const m of mounted) {
      const vm = evaluateDisplayViewModel(ir, m.def, runtime);
      const minIntervalMs = 1000 / Math.max(0.2, m.def.updateHz);
      if (!force && vm.signature === m.lastSignature) continue;
      if (!force && m.lastSignature !== '' && now - m.lastRenderMs < minIntervalMs) continue;

      const { ctx, canvas } = m;
      ctx.fillStyle = vm.backgroundColor;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Subtle glass sheen gradient for backlit LCD displays
      if (m.def.emissiveIntensity > 0) {
        const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
        grad.addColorStop(0, 'rgba(255,255,255,0.06)');
        grad.addColorStop(0.5, 'rgba(255,255,255,0.0)');
        grad.addColorStop(1, 'rgba(255,255,255,0.03)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      for (const elVm of vm.elements) {
        renderElement(
          ctx,
          elVm.element,
          elVm.active,
          elVm.colorOverride,
          elVm.formattedValue,
          elVm.numericValue
        );
      }

      m.material.emissiveIntensity = vm.powered ? m.def.emissiveIntensity : 0;
      m.texture.needsUpdate = true;
      m.lastSignature = vm.signature;
      m.lastRenderMs = now;
    }
  };

  const hitTest = (mesh: THREE.Object3D, uv: THREE.Vector2): DisplayHitResult | null => {
    const dispId = mesh.userData?.bgdDisplayId;
    if (typeof dispId !== 'string') return null;
    const m = mounted.find((x) => x.def.id === dispId);
    if (!m) return null;
    const px = uv.x * m.canvas.width;
    const py = (1 - uv.y) * m.canvas.height;
    for (const el of m.def.elements) {
      if (el.kind !== 'button') continue;
      if (px >= el.x && px <= el.x + el.width && py >= el.y && py <= el.y + el.height) {
        return { displayId: dispId, buttonId: el.id, event: el.event };
      }
    }
    return null;
  };

  return {
    group,
    update,
    hitTest,
    dispose: () => {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const t of textures) t.dispose();
      group.clear();
      mounted.length = 0;
    },
  };
}
