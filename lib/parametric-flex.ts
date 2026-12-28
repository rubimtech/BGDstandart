import type {
  ComponentConnector,
  DimensionsMm,
  Geometry3DSpec,
  Primitive3DNode,
} from './library-types';

export interface ParametricFlexOverrides {
  widthMm?: number;
  heightMm?: number;
  depthMm?: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Пропорционально и с учётом paramBinding.lockedPlanes пересчитывает 3D-примитивы Geometry3DSpec
 * для интерактивного теста параметрики (Flex Test) в браузере до экспорта в .rubim / Revit.
 */
export function flexGeometry3DSpec(
  spec: Geometry3DSpec,
  overrides: ParametricFlexOverrides
): Geometry3DSpec {
  const baseDims = spec.dimensionsMm ?? { width: 36, height: 85, depth: 67.5 };
  const targetW = Math.max(1, overrides.widthMm ?? baseDims.width);
  const targetH = Math.max(1, overrides.heightMm ?? baseDims.height);
  const targetD = Math.max(1, overrides.depthMm ?? baseDims.depth);

  const sx = baseDims.width > 0.1 ? targetW / baseDims.width : 1;
  const sy = baseDims.depth > 0.1 ? targetD / baseDims.depth : 1;
  const sz = baseDims.height > 0.1 ? targetH / baseDims.height : 1;

  if (
    Math.abs(sx - 1) < 0.0005 &&
    Math.abs(sy - 1) < 0.0005 &&
    Math.abs(sz - 1) < 0.0005
  ) {
    return spec;
  }

  const dw = targetW - baseDims.width;
  const dd = targetD - baseDims.depth;
  const dh = targetH - baseDims.height;

  const mapPos = (pos: [number, number, number], locked?: string[]): [number, number, number] => {
    let x = pos[0] * sx;
    let y = pos[1] * sy;
    let z = pos[2] * sz;

    if (locked?.length) {
      if (locked.includes('left') && !locked.includes('right')) x = pos[0] - dw * 0.5;
      else if (locked.includes('right') && !locked.includes('left')) x = pos[0] + dw * 0.5;
      else if (locked.includes('centerX')) x = pos[0];

      if (locked.includes('back') && !locked.includes('front')) y = pos[1];
      else if (locked.includes('front') && !locked.includes('back')) y = pos[1] + dd;

      if (locked.includes('top') && !locked.includes('bottom')) z = pos[2] - dh * 0.5;
      else if (locked.includes('bottom') && !locked.includes('top')) z = pos[2] + dh * 0.5;
      else if (locked.includes('centerZ')) z = pos[2];
    }

    return [round2(x), round2(y), round2(z)];
  };

  const flexedNodes: Primitive3DNode[] = (spec.nodes ?? []).map((node) => {
    if (node.type === 'box') {
      const locked = node.paramBinding?.lockedPlanes;
      const keepFixed = locked && locked.length === 1;
      const nx =
        keepFixed && !locked.includes('left') && !locked.includes('right')
          ? node.sizeMm[0]
          : node.sizeMm[0] * sx;
      const ny =
        keepFixed && !locked.includes('back') && !locked.includes('front')
          ? node.sizeMm[1]
          : node.sizeMm[1] * sy;
      const nz =
        keepFixed && !locked.includes('top') && !locked.includes('bottom')
          ? node.sizeMm[2]
          : node.sizeMm[2] * sz;

      return {
        ...node,
        sizeMm: [round2(Math.max(0.9, nx)), round2(Math.max(0.9, ny)), round2(Math.max(0.9, nz))],
        positionMm: mapPos(node.positionMm, locked),
      };
    }

    if (node.type === 'cylinder') {
      const locked = node.paramBinding?.lockedPlanes;
      const rot = node.rotationDeg ?? [0, 0, 0];
      const alongX = Math.abs(rot[2]) > 45;
      const alongZ = Math.abs(rot[0]) > 45;
      const hScale = alongX ? sx : alongZ ? sz : sy;
      const rScale = alongX ? (sy + sz) * 0.5 : alongZ ? (sx + sy) * 0.5 : (sx + sz) * 0.5;

      return {
        ...node,
        radiusTopMm: round2(Math.max(0.85, node.radiusTopMm * rScale)),
        radiusBottomMm: round2(Math.max(0.85, node.radiusBottomMm * rScale)),
        heightMm: round2(Math.max(0.9, node.heightMm * hScale)),
        positionMm: mapPos(node.positionMm, locked),
      };
    }

    if (node.type === 'extrudeProfile') {
      const axis = node.extrudeAxis ?? 'x';
      const locked = node.paramBinding?.lockedPlanes;
      const scaleU = axis === 'x' ? sz : sx;
      const scaleV = axis === 'z' ? sy : axis === 'y' ? sz : sy;
      const scaleWidth = axis === 'y' ? sy : axis === 'z' ? sz : sx;

      const scaleLoop = (pts: [number, number][]): [number, number][] =>
        pts.map(([u, v]) => [round2(u * scaleU), round2(v * scaleV)]);

      return {
        ...node,
        widthMm: round2(Math.max(0.9, node.widthMm * scaleWidth)),
        points: scaleLoop(node.points),
        holes: node.holes ? node.holes.map(scaleLoop) : undefined,
        positionMm: node.positionMm ? mapPos(node.positionMm, locked) : undefined,
      };
    }

    if (node.type === 'faceLabel') {
      return {
        ...node,
        sizeMm: [round2(node.sizeMm[0] * sx), round2(node.sizeMm[1] * sz)],
        positionMm: [round2(node.positionMm[0] * sx), round2(node.positionMm[1] * sy), round2(node.positionMm[2] * sz)],
      };
    }

    return node;
  });

  return {
    ...spec,
    dimensionsMm: {
      width: round2(targetW),
      height: round2(targetH),
      depth: round2(targetD),
    },
    nodes: flexedNodes,
  };
}

/**
 * Пропорционально пересчитывает 3D-позиции коннекторов при тесте параметрики (Flex Test).
 */
export function flexConnectorsForDimensions(
  connectors: ComponentConnector[],
  baseDims: DimensionsMm,
  overrides: ParametricFlexOverrides
): ComponentConnector[] {
  const targetW = Math.max(1, overrides.widthMm ?? baseDims.width);
  const targetH = Math.max(1, overrides.heightMm ?? baseDims.height);
  const targetD = Math.max(1, overrides.depthMm ?? baseDims.depth);

  const sx = baseDims.width > 0.1 ? targetW / baseDims.width : 1;
  const sy = baseDims.depth > 0.1 ? targetD / baseDims.depth : 1;
  const sz = baseDims.height > 0.1 ? targetH / baseDims.height : 1;

  if (Math.abs(sx - 1) < 0.0005 && Math.abs(sy - 1) < 0.0005 && Math.abs(sz - 1) < 0.0005) {
    return connectors;
  }

  return connectors.map((c) => ({
    ...c,
    pos3d: {
      ...c.pos3d,
      x: round2(c.pos3d.x * sx),
      y: round2(c.pos3d.y * sy),
      z: round2(c.pos3d.z * sz),
    },
  }));
}
