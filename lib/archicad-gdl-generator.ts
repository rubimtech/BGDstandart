import crypto from 'node:crypto';
import type {
  ComponentConnector,
  ComponentDomain,
  Geometry3DSpec,
  LibraryComponent,
  ParametricParameterDef,
  Primitive3DNode,
} from './library-types';
import { createDefault3DJsonFromDimensions } from './geometry3d-builder';
import { extractRevitDetail2DFromSvg, type RevitDetail2DCurvesSpec } from './svg-detail-extractor';
import { inferComponentDomain } from './connectors-utils';
import { resolveComponentCapabilities } from './category-profiles';

export interface ArchicadGdlBundle {
  componentCode: string;
  domain: ComponentDomain;
  gdlProfile: 'vertical_din_wall' | 'pipe_plan';
  masterScript: string;
  paramScript: string;
  script3d: string;
  script2d: string;
  propertiesScript: string;
  combinedGdl: string;
  lpXml: string;
  parametersCount: number;
  hotspotsCount: number;
}

function fmtM(mm: number): string {
  const val = mm * 0.001;
  return Number.isFinite(val) ? val.toFixed(5).replace(/\.?0+$/, (m) => (m === '.' ? '' : m)) || '0' : '0';
}

function fmtNum(n: number): string {
  return Number.isFinite(n) ? Number(n.toFixed(4)).toString() : '0';
}

function escapeGdlStr(str: string): string {
  return String(str || '').replace(/"/g, "'").replace(/[\r\n]+/g, ' ').trim();
}

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function deterministicGuid(seed: string): string {
  const hash = crypto.createHash('sha1').update(`RuBIM.Archicad.${seed}`, 'utf8').digest('hex');
  return [
    hash.slice(0, 8),
    hash.slice(8, 12),
    `5${hash.slice(13, 16)}`,
    `8${hash.slice(17, 20)}`,
    hash.slice(20, 32),
  ]
    .join('-')
    .toUpperCase();
}

function hexToRgb01(hex: string | undefined): [string, string, string] {
  const clean = (hex || '#cbd5e1').replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, 'c').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  return [
    (Number.isFinite(r) ? r : 0.8).toFixed(3),
    (Number.isFinite(g) ? g : 0.82).toFixed(3),
    (Number.isFinite(b) ? b : 0.85).toFixed(3),
  ];
}

function sanitizeGdlVarName(raw: string): string {
  const clean = raw
    .replace(/[^a-zA-Z0-9_]/g, '_')
    .replace(/^(\d)/, 'p_$1')
    .slice(0, 30);
  return clean || 'rubim_param';
}

function emit2DDetailBlock(
  lines: string[],
  detail: RevitDetail2DCurvesSpec | null,
  fallbackW: number,
  fallbackH: number,
  isUgo: boolean
) {
  if (!detail || (detail.polylines.length === 0 && detail.circles.length === 0)) {
    const hw = fmtM(fallbackW / 2);
    const hh = fmtM(fallbackH / 2);
    lines.push(`    RECT2 -${hw}, -${hh}, ${hw}, ${hh}`);
    if (isUgo) {
      lines.push(`    LINE2 -${hw}, -${hh}, ${hw}, ${hh}`);
    }
    return;
  }

  const vw = detail.viewBox.width || fallbackW;
  const vh = detail.viewBox.height || fallbackH;
  const toAcX = (x: number) => fmtM(x - vw / 2);
  const toAcY = (y: number) => fmtM(-(y - vh / 2));

  for (const poly of detail.polylines) {
    if (poly.points.length < 2) continue;
    const hasFill = Boolean(poly.fill && poly.fill !== 'none' && poly.fill !== 'transparent');
    if (poly.closed && poly.points.length >= 3) {
      const frameMask = hasFill ? 3 : 1; // 1=outline, 2=fill, 3=both
      const coords = poly.points
        .map(([px, py], idx) => `${toAcX(px)}, ${toAcY(py)}, ${idx === poly.points.length - 1 ? 1 : 1}`)
        .join(',\n        ');
      lines.push(`    POLY2_B ${poly.points.length}, ${frameMask}, 0, 1,`);
      lines.push(`        ${coords}`);
    } else {
      for (let i = 0; i < poly.points.length - 1; i++) {
        const [x1, y1] = poly.points[i];
        const [x2, y2] = poly.points[i + 1];
        lines.push(`    LINE2 ${toAcX(x1)}, ${toAcY(y1)}, ${toAcX(x2)}, ${toAcY(y2)}`);
      }
    }
  }

  for (const c of detail.circles) {
    lines.push(`    CIRCLE2 ${toAcX(c.cx)}, ${toAcY(c.cy)}, ${fmtM(c.r)}`);
  }

  for (const t of detail.texts.slice(0, 8)) {
    lines.push(`    TEXT2 ${toAcX(t.x)}, ${toAcY(t.y)}, "${escapeGdlStr(t.text)}"`);
  }
}

export function generateArchicadGdlBundle(
  comp: LibraryComponent,
  overrideSpec?: Geometry3DSpec | null,
  overrideConnectors?: ComponentConnector[]
): ArchicadGdlBundle {
  const domain = inferComponentDomain(comp);
  const caps = resolveComponentCapabilities(comp);
  const isWallVerticalEquipment =
    caps.profile.revitCategoryHint === 'OST_MechanicalEquipment' ||
    Boolean(comp.meta?.mounting && /настенн|wall|вертик/i.test(comp.meta.mounting));
  const gdlProfile: ArchicadGdlBundle['gdlProfile'] =
    domain === 'hydraulic' && !isWallVerticalEquipment ? 'pipe_plan' : 'vertical_din_wall';

  const dims = overrideSpec?.dimensionsMm ?? comp.meta.dimensionsMm ?? {
    width: 36,
    height: 85,
    depth: 67.5,
  };
  const spec: Geometry3DSpec =
    overrideSpec ??
    comp.geometry3dJson ??
    createDefault3DJsonFromDimensions(comp.code, dims, comp.meta.title, comp.meta.manufacturer);
  const connectors = overrideConnectors ?? comp.connectors ?? [];

  const isPipePlan = gdlProfile === 'pipe_plan';
  const pipeAxisY = connectors[0]?.pos3d?.y ?? dims.depth * 0.4;
  const pipeAxisZ = 0;

  const baseW = dims.width || 36;
  const baseH = dims.height || 85;
  const baseD = dims.depth || 67.5;

  // --- 1. Master Script ---
  const masterLines: string[] = [
    `! ============================================================================`,
    `! RuBIM Declarative Component -> Archicad GDL Master Script`,
    `! Component: ${comp.code} (${escapeGdlStr(comp.meta.title || comp.code)})`,
    `! Domain: ${domain} | Profile: ${gdlProfile}`,
    `! Coordinate source: din_center_x_back_y_center_z (mm -> m * 0.001)`,
    `! ============================================================================`,
    ``,
    `_sx = A / ${fmtM(baseW)}`,
    isPipePlan
      ? `_sy = B / ${fmtM(baseH)}`
      : `_sy = B / ${fmtM(baseD)}`,
    isPipePlan
      ? `_sz = ZZYZX / ${fmtM(baseD)}`
      : `_sz = ZZYZX / ${fmtM(baseH)}`,
    `IF ABS(_sx) < 0.0001 THEN _sx = 1`,
    `IF ABS(_sy) < 0.0001 THEN _sy = 1`,
    `IF ABS(_sz) < 0.0001 THEN _sz = 1`,
  ];

  // --- 2. Parameter Script ---
  const customParams: ParametricParameterDef[] = spec.parametricSchema?.parameters ?? [];
  const paramLines: string[] = [
    `! RuBIM Parameter Script — Параметрические ограничения и типоразмеры`,
    `VALUES "A" RANGE [${fmtM(Math.max(5, baseW * 0.2))}, ${fmtM(baseW * 6)}]`,
    `VALUES "B" RANGE [${fmtM(Math.max(5, (isPipePlan ? baseH : baseD) * 0.2))}, ${fmtM((isPipePlan ? baseH : baseD) * 6)}]`,
    `VALUES "ZZYZX" RANGE [${fmtM(Math.max(5, (isPipePlan ? baseD : baseH) * 0.2))}, ${fmtM((isPipePlan ? baseD : baseH) * 6)}]`,
    `VALUES "rubim_inward_mm" RANGE [0, 0.1]`,
  ];

  if (comp.meta.parametricSpec?.kind === 'three_way_mixing_valve') {
    paramLines.push(`VALUES "rubim_dn" 15, 20, 25, 32, 40, 50`);
    paramLines.push(`VALUES "rubim_mix_pos" RANGE [0, 10] STEP 1`);
    paramLines.push(`VALUES "rubim_port_mode" "L-port", "T-port"`);
  } else if (comp.meta.parametricSpec?.kind === 'angle_ball_valve_union') {
    paramLines.push(`VALUES "rubim_dn" 15, 20, 25`);
    paramLines.push(`VALUES "rubim_handle_angle" RANGE [0, 90] STEP 5`);
  }

  for (const p of customParams) {
    const varName = sanitizeGdlVarName(p.name);
    if (p.valueType === 'integer') {
      paramLines.push(`! ${escapeGdlStr(p.label)} (${varName})`);
    }
  }

  // --- 3. 3D Script ---
  const script3dLines: string[] = [
    `! RuBIM 3D Script — Автотрансляция декларативных примитивов 3d.json`,
    `! Профиль осей: ${isPipePlan ? 'Трубопроводная арматура в плане (Z=0 ось трубы)' : 'Вертикальный прибор / стена / DIN-рейка (-Z_rubim -> +Z_gdl)'}`,
    ``,
  ];

  // Материалы
  for (const [matKey, matDef] of Object.entries(spec.materials ?? {})) {
    const [r, g, b] = hexToRgb01(matDef.color);
    const matName = `RUBIM_MAT_${sanitizeGdlVarName(matKey).toUpperCase()}`;
    script3dLines.push(`DEFINE MATERIAL "${matName}" 2, ${r}, ${g}, ${b}`);
  }
  script3dLines.push(``);
  script3dLines.push(`MUL _sx, _sy, _sz`);

  const emitCoordTransform = (xMm: number, yMm: number, zMm: number): [string, string, string] => {
    if (isPipePlan) {
      return [
        fmtM(xMm),
        fmtM(-(zMm - pipeAxisZ)),
        fmtM(yMm - pipeAxisY),
      ];
    }
    return [fmtM(xMm), fmtM(yMm), fmtM(-zMm)];
  };

  const emitNode = (node: Primitive3DNode, idx: number) => {
    const nodeName = node.name ? escapeGdlStr(node.name) : `node_${idx + 1}`;
    script3dLines.push(`! --- ${nodeName} (${node.type}) ---`);

    if ('material' in node && node.material) {
      script3dLines.push(
        `MATERIAL "RUBIM_MAT_${sanitizeGdlVarName(node.material).toUpperCase()}"`
      );
    }

    if (node.type === 'box') {
      const [sx, sy, sz] = node.sizeMm;
      const [px, py, pz] = node.positionMm;
      const [ax, ay, az] = emitCoordTransform(px, py, pz);
      script3dLines.push(`ADD ${ax}, ${ay}, ${az}`);
      if (node.rotationDeg && node.rotationDeg.some((r) => Math.abs(r) > 0.01)) {
        const [rx, ry, rz] = node.rotationDeg;
        if (Math.abs(rx) > 0.01) script3dLines.push(`ROTX ${fmtNum(rx)}`);
        if (Math.abs(ry) > 0.01) script3dLines.push(`ROTY ${fmtNum(ry)}`);
        if (Math.abs(rz) > 0.01) script3dLines.push(`ROTZ ${fmtNum(rz)}`);
      }
      if (isPipePlan) {
        script3dLines.push(`ADD -${fmtM(sx / 2)}, -${fmtM(sz / 2)}, -${fmtM(sy / 2)}`);
        script3dLines.push(`BLOCK ${fmtM(sx)}, ${fmtM(sz)}, ${fmtM(sy)}`);
        script3dLines.push(`DEL 1`);
      } else {
        script3dLines.push(`ADD -${fmtM(sx / 2)}, -${fmtM(sy / 2)}, -${fmtM(sz / 2)}`);
        script3dLines.push(`BLOCK ${fmtM(sx)}, ${fmtM(sy)}, ${fmtM(sz)}`);
        script3dLines.push(`DEL 1`);
      }
      const rotCount =
        node.rotationDeg?.filter((r) => Math.abs(r) > 0.01).length ?? 0;
      script3dLines.push(`DEL ${1 + rotCount}`);
    } else if (node.type === 'cylinder') {
      const [px, py, pz] = node.positionMm;
      const [ax, ay, az] = emitCoordTransform(px, py, pz);
      const segs = node.radialSegments ?? 24;
      script3dLines.push(`RESOL ${segs}`);
      script3dLines.push(`ADD ${ax}, ${ay}, ${az}`);
      if (node.rotationDeg && node.rotationDeg.some((r) => Math.abs(r) > 0.01)) {
        const [rx, ry, rz] = node.rotationDeg;
        if (Math.abs(rx) > 0.01) script3dLines.push(`ROTX ${fmtNum(rx)}`);
        if (Math.abs(ry) > 0.01) script3dLines.push(`ROTY ${fmtNum(ry)}`);
        if (Math.abs(rz) > 0.01) script3dLines.push(`ROTZ ${fmtNum(rz)}`);
      }
      // В RuBIM ось цилиндра до поворота = +Y; в GDL = +Z
      if (!isPipePlan) {
        script3dLines.push(`ROTX -90`);
      }
      script3dLines.push(`ADDZ -${fmtM(node.heightMm / 2)}`);
      if (Math.abs(node.radiusTopMm - node.radiusBottomMm) < 0.05) {
        script3dLines.push(`CYLIND ${fmtM(node.heightMm)}, ${fmtM(node.radiusTopMm)}`);
      } else {
        script3dLines.push(
          `CONE ${fmtM(node.heightMm)}, ${fmtM(node.radiusBottomMm)}, ${fmtM(node.radiusTopMm)}, 90, 90`
        );
      }
      const rotCount =
        node.rotationDeg?.filter((r) => Math.abs(r) > 0.01).length ?? 0;
      script3dLines.push(`DEL ${2 + (isPipePlan ? 0 : 1) + rotCount}`);
    } else if (node.type === 'extrudeProfile') {
      const axis = node.extrudeAxis ?? 'x';
      const totalPts =
        node.points.length + (node.holes?.reduce((acc, h) => acc + h.length, 0) ?? 0);
      const pos = node.positionMm ?? [0, 0, 0];
      const [ax, ay, az] = emitCoordTransform(pos[0], pos[1], pos[2]);
      script3dLines.push(`ADD ${ax}, ${ay}, ${az}`);
      if (axis === 'x') {
        script3dLines.push(isPipePlan ? `ROTY 90` : `ROTY 90`);
        script3dLines.push(`ADDZ -${fmtM(node.widthMm / 2)}`);
      } else if (axis === 'y') {
        if (!isPipePlan) script3dLines.push(`ROTX -90`);
        script3dLines.push(`ADDZ -${fmtM(node.widthMm / 2)}`);
      } else {
        script3dLines.push(`ADDZ -${fmtM(node.widthMm / 2)}`);
      }

      script3dLines.push(`PRISM_ ${totalPts}, ${fmtM(node.widthMm)},`);
      node.points.forEach(([u, v], pIdx) => {
        const isLastOuter = pIdx === node.points.length - 1;
        const hasHoles = Boolean(node.holes && node.holes.length > 0);
        const mask = isLastOuter ? (hasHoles ? -1 : -1) : 15;
        const comma = isLastOuter && !hasHoles ? '' : ',';
        script3dLines.push(`    ${fmtM(u)}, ${fmtM(v)}, ${mask}${comma}`);
      });
      if (node.holes && node.holes.length > 0) {
        node.holes.forEach((hole, hIdx) => {
          const isLastHole = hIdx === node.holes!.length - 1;
          hole.forEach(([hu, hv], hpIdx) => {
            const isLastPt = hpIdx === hole.length - 1;
            const mask = isLastPt ? -1 : 15;
            const comma = isLastHole && isLastPt ? '' : ',';
            script3dLines.push(`    ${fmtM(hu)}, ${fmtM(hv)}, ${mask}${comma}`);
          });
        });
      }
      script3dLines.push(`DEL ${axis === 'z' ? 2 : 3}`);
    } else if (node.type === 'faceLabel') {
      const [wMm, hMm] = node.sizeMm;
      const [px, py, pz] = node.positionMm;
      const [ax, ay, az] = emitCoordTransform(px, py, pz);
      script3dLines.push(`! Лицевая маркировка: ${escapeGdlStr(node.title)}`);
      script3dLines.push(`ADD ${ax}, ${ay}, ${az}`);
      script3dLines.push(`ADD -${fmtM(wMm / 2)}, -0.0002, -${fmtM(hMm / 2)}`);
      script3dLines.push(`BLOCK ${fmtM(wMm)}, 0.0004, ${fmtM(hMm)}`);
      script3dLines.push(`DEL 2`);
    }
  };

  (spec.nodes ?? []).forEach(emitNode);

  // Hotspots & MEP Connections (включая inwardOffsetMm)
  let hotspotsCount = 0;
  if (connectors.length > 0) {
    script3dLines.push(``);
    script3dLines.push(`! --- Коннекторы RuBIM (Внешняя грань + точка захода inwardOffsetMm) ---`);
    connectors.forEach((c, idx) => {
      const inward = c.inwardOffsetMm ?? 0;
      const [ox, oy, oz] = emitCoordTransform(c.pos3d.x, c.pos3d.y, c.pos3d.z);
      const dir = c.pos3d.direction;
      const effX = c.pos3d.x - dir.dx * inward;
      const effY = c.pos3d.y - dir.dy * inward;
      const effZ = c.pos3d.z - dir.dz * inward;
      const [ix, iy, iz] = emitCoordTransform(effX, effY, effZ);

      const baseUnid = (idx + 1) * 10;
      script3dLines.push(
        `! Порт ${c.id} (${escapeGdlStr(c.label)}) · ${c.connectorKind || 'electrical'} · inward=${inward} мм`
      );
      script3dLines.push(`HOTSPOT ${ox}, ${oy}, ${oz}, ${baseUnid + 1}`);
      hotspotsCount++;
      if (inward > 0.01) {
        script3dLines.push(`HOTSPOT ${ix}, ${iy}, ${iz}, ${baseUnid + 2}  ! точка захода трубы/жилы (-${inward} мм)`);
        hotspotsCount++;
      }
    });
  }

  script3dLines.push(`DEL 1  ! end MUL _sx, _sy, _sz`);

  // --- 4. 2D Script (Fine 2d.svg vs Coarse УГО по GLOB_SCALE / bShowUgo) ---
  const detail2d = extractRevitDetail2DFromSvg(comp.svgContent, baseW, baseH);
  const detailUgo = extractRevitDetail2DFromSvg(comp.ugoSvgContent, 32, 32);

  const script2dLines: string[] = [
    `! RuBIM 2D Script — Переключение 2D-чертежа (2d.svg) и УГО ГОСТ (ugo.svg) по MVO / GLOB_SCALE`,
    `PEN 1`,
    `IF bShowUgo OR GLOB_SCALE >= 50 THEN`,
    `    ! === УГО ГОСТ (Coarse / Схема) ===`,
  ];
  emit2DDetailBlock(script2dLines, detailUgo, 32, 32, true);
  script2dLines.push(`ELSE`);
  script2dLines.push(`    ! === Детальный чертёж 2d.svg (Fine, мм -> м) ===`);
  script2dLines.push(`    MUL2 _sx, _sy`);
  emit2DDetailBlock(script2dLines, detail2d, baseW, baseH, false);
  script2dLines.push(`    DEL 1`);
  script2dLines.push(`ENDIF`);

  if (connectors.length > 0) {
    script2dLines.push(``);
    script2dLines.push(`! 2D Hotspots коннекторов`);
    connectors.forEach((c, idx) => {
      const vw = detail2d?.viewBox.width || baseW;
      const vh = detail2d?.viewBox.height || baseH;
      const hx = fmtM((c.pos2d?.x ?? vw / 2) - vw / 2);
      const hy = fmtM(-((c.pos2d?.y ?? vh / 2) - vh / 2));
      script2dLines.push(`HOTSPOT2 ${hx}, ${hy}, ${100 + idx}  ! ${c.id}`);
    });
  }

  // --- 5. Properties / Schedule Script ---
  const defaultInward = connectors[0]?.inwardOffsetMm ?? 12;
  const propertiesLines: string[] = [
    `! RuBIM Properties Script — Спецификация и заход inwardOffsetMm`,
    `COMPONENT "${escapeGdlStr(comp.meta.title || comp.code)}", 1, "шт"`,
    `DESCRIPTOR "${escapeGdlStr(comp.meta.manufacturer || 'RuBIM')} · ${escapeGdlStr(comp.code)}"`,
  ];

  // --- 6. LP_XMLConverter XML ---
  const mainGuid = deterministicGuid(`${comp.id}.Main`);
  const paramXmlRows: string[] = [
    `        <Boolean Name="bShowUgo"><Description><![CDATA["Показывать УГО ГОСТ"]]></Description><Value>0</Value></Boolean>`,
    `        <String Name="rubim_code"><Description><![CDATA["Код RuBIM"]]></Description><Value><![CDATA["${escapeGdlStr(comp.code)}"]]></Value></String>`,
    `        <String Name="rubim_mfr"><Description><![CDATA["Производитель"]]></Description><Value><![CDATA["${escapeGdlStr(comp.meta.manufacturer || '')}"]]></Value></String>`,
    `        <String Name="rubim_article"><Description><![CDATA["Артикул"]]></Description><Value><![CDATA["${escapeGdlStr(comp.meta.article || '')}"]]></Value></String>`,
    `        <String Name="rubim_domain"><Description><![CDATA["Домен RuBIM"]]></Description><Value><![CDATA["${domain}"]]></Value></String>`,
    `        <Length Name="rubim_inward_mm"><Description><![CDATA["Глубина захода внутрь (мм)"]]></Description><Value>${fmtM(defaultInward)}</Value></Length>`,
  ];

  if (comp.meta.parametricSpec?.kind === 'three_way_mixing_valve') {
    paramXmlRows.push(
      `        <Integer Name="rubim_dn"><Description><![CDATA["Условный проход DN"]]></Description><Value>${comp.meta.parametricSpec.defaultDn ?? 20}</Value></Integer>`,
      `        <Integer Name="rubim_mix_pos"><Description><![CDATA["Позиция регулятора (0..10)"]]></Description><Value>${comp.meta.parametricSpec.defaultMixPosition ?? 5}</Value></Integer>`,
      `        <String Name="rubim_port_mode"><Description><![CDATA["Режим порта (L / T)"]]></Description><Value><![CDATA["L-port"]]></Value></String>`
    );
  } else if (comp.meta.parametricSpec?.kind === 'angle_ball_valve_union') {
    paramXmlRows.push(
      `        <Integer Name="rubim_dn"><Description><![CDATA["Условный проход DN"]]></Description><Value>${comp.meta.parametricSpec.defaultDn ?? 20}</Value></Integer>`,
      `        <Angle Name="rubim_handle_angle"><Description><![CDATA["Угол поворота бабочки (°)"]]></Description><Value>${comp.meta.parametricSpec.defaultHandleAngleDeg ?? 0}</Value></Angle>`,
      `        <String Name="rubim_pn"><Description><![CDATA["Номинальное давление PN"]]></Description><Value><![CDATA["${comp.meta.parametricSpec.defaultDn === 25 ? '40 бар' : '50 бар'}"]]></Value></String>`
    );
  }

  for (const p of customParams) {
    const varName = sanitizeGdlVarName(p.name);
    const desc = escapeGdlStr(p.label || p.name);
    if (p.valueType === 'length_mm') {
      const v = typeof p.defaultValue === 'number' ? p.defaultValue : parseFloat(String(p.defaultValue)) || 0;
      paramXmlRows.push(
        `        <Length Name="${varName}"><Description><![CDATA["${desc}"]]></Description><Value>${fmtM(v)}</Value></Length>`
      );
    } else if (p.valueType === 'integer') {
      const v = typeof p.defaultValue === 'number' ? Math.round(p.defaultValue) : parseInt(String(p.defaultValue), 10) || 0;
      paramXmlRows.push(
        `        <Integer Name="${varName}"><Description><![CDATA["${desc}"]]></Description><Value>${v}</Value></Integer>`
      );
    } else if (p.valueType === 'angle_deg') {
      const v = typeof p.defaultValue === 'number' ? p.defaultValue : parseFloat(String(p.defaultValue)) || 0;
      paramXmlRows.push(
        `        <Angle Name="${varName}"><Description><![CDATA["${desc}"]]></Description><Value>${v}</Value></Angle>`
      );
    } else {
      paramXmlRows.push(
        `        <String Name="${varName}"><Description><![CDATA["${desc}"]]></Description><Value><![CDATA["${escapeGdlStr(String(p.defaultValue))}"]]></Value></String>`
      );
    }
  }

  const masterScript = masterLines.join('\n');
  const paramScript = paramLines.join('\n');
  const script3d = script3dLines.join('\n');
  const script2d = script2dLines.join('\n');
  const propertiesScript = propertiesLines.join('\n');

  const combinedGdl = [
    `! ############################################################################`,
    `! ARCHICAD GDL BUNDLE: ${comp.code}`,
    `! ############################################################################`,
    ``,
    `! [MASTER SCRIPT]`,
    masterScript,
    ``,
    `! [PARAMETER SCRIPT]`,
    paramScript,
    ``,
    `! [3D SCRIPT]`,
    script3d,
    ``,
    `! [2D SCRIPT]`,
    script2d,
    ``,
    `! [PROPERTIES SCRIPT]`,
    propertiesScript,
  ].join('\n');

  const lpXml = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<Symbol IsArchivable="false" IsPlaceable="true" MainGUID="${mainGuid}" MigrationValue="Normal" Owner="1196638531" Signature="1196644685" Version="43">`,
    `  <Ancestry SubType="ModelElement" MainGUID="F938E33A-329D-4A36-BE3E-85E126820996"/>`,
    `  <CalledMacros/>`,
    `  <ParamSection SectVersion="27" SectionFlags="0" SubIdent="0">`,
    `    <ParamSectHeader>`,
    `      <AutoHotspots>false</AutoHotspots>`,
    `      <StatBits><STBit_FixSize/></StatBits>`,
    `      <WDLeftRight>0</WDLeftRight>`,
    `      <WDTB>0</WDTB>`,
    `      <FixSize>false</FixSize>`,
    `      <A>${fmtM(baseW)}</A>`,
    `      <B>${fmtM(isPipePlan ? baseH : baseD)}</B>`,
    `      <ZZYZX>${fmtM(isPipePlan ? baseD : baseH)}</ZZYZX>`,
    `    </ParamSectHeader>`,
    `    <Parameters>`,
    ...paramXmlRows,
    `    </Parameters>`,
    `  </ParamSection>`,
    `  <Script_1D SectVersion="20" SectionFlags="0" SubIdent="0"><![CDATA[${masterScript}]]></Script_1D>`,
    `  <Script_VL SectVersion="20" SectionFlags="0" SubIdent="0"><![CDATA[${paramScript}]]></Script_VL>`,
    `  <Script_3D SectVersion="20" SectionFlags="0" SubIdent="0"><![CDATA[${script3d}]]></Script_3D>`,
    `  <Script_2D SectVersion="20" SectionFlags="0" SubIdent="0"><![CDATA[${script2d}]]></Script_2D>`,
    `  <Script_PR SectVersion="20" SectionFlags="0" SubIdent="0"><![CDATA[${propertiesScript}]]></Script_PR>`,
    `  <Comment SectVersion="20" SectionFlags="0" SubIdent="0"><![CDATA[Generated by RuBIM Studio for ${escapeXml(comp.code)} (${comp.categoryPath.join(' / ')})]]></Comment>`,
    `</Symbol>`,
  ].join('\n');

  return {
    componentCode: comp.code,
    domain,
    gdlProfile,
    masterScript,
    paramScript,
    script3d,
    script2d,
    propertiesScript,
    combinedGdl,
    lpXml,
    parametersCount: 6 + customParams.length,
    hotspotsCount,
  };
}
