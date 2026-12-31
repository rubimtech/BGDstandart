import * as THREE from 'three';
import { compileBgd, type Vec3 } from '@bgd/core';
import { buildThreeArtifactFromIr, THREE_ADAPTER_CAPABILITIES } from '@bgd/adapter-three';
import { buildModelFrom3DJson } from '@/lib/geometry3d-builder';
import type { Geometry3DSpec } from '@/lib/library-types';

export const SNAPSHOT_BOUNDS_TOLERANCE_MM = 2.5;

type BoundsComparison = {
  expectedMm: Vec3 | null;
  actualMm: Vec3 | null;
  deltaMm: Vec3 | null;
  status: 'within-tolerance' | 'partial' | 'unverified';
};

export function compareSnapshotBounds(expectedMm: Vec3 | null, actualMm: Vec3 | null): BoundsComparison {
  if (!expectedMm || !actualMm) {
    return { expectedMm, actualMm, deltaMm: null, status: 'unverified' };
  }
  const deltaMm: Vec3 = [
    actualMm[0] - expectedMm[0],
    actualMm[1] - expectedMm[1],
    actualMm[2] - expectedMm[2],
  ];
  const status = deltaMm.every((delta) => Math.abs(delta) <= SNAPSHOT_BOUNDS_TOLERANCE_MM)
    ? 'within-tolerance'
    : 'partial';
  return { expectedMm, actualMm, deltaMm, status };
}

export function measureLegacySnapshotBounds(spec: Geometry3DSpec): Vec3 | null {
  const nodes = (spec.nodes ?? []).filter((node) => node.type !== 'faceLabel');
  if (nodes.length === 0 || nodes.some((node) => !['box', 'cylinder', 'extrudeProfile'].includes(node.type))) {
    return null;
  }
  const { group } = buildModelFrom3DJson(THREE, { ...spec, nodes });
  const materials = new Set<THREE.Material>();
  try {
    const box = new THREE.Box3().setFromObject(group);
    if (box.isEmpty()) return null;
    // RuBIM JSON builder units are 10 mm. Reflecting its depth axis preserves the extents.
    const size = box.getSize(new THREE.Vector3()).multiplyScalar(10).toArray();
    return size.every(Number.isFinite) ? size : null;
  } finally {
    group.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.geometry.dispose();
      const material: THREE.Material | THREE.Material[] = child.material;
      for (const mat of Array.isArray(material) ? material : [material]) materials.add(mat);
    });
    for (const material of materials) material.dispose();
  }
}

export function measureBgdSnapshot(input: unknown, measureBounds: boolean) {
  const compiled = compileBgd(input);
  if (!compiled.ok) {
    return { irHash: null, irVersion: null, connectorCount: null, boundsMm: null, diagnostics: compiled.diagnostics };
  }
  const result = {
    irHash: compiled.ir.hash,
    irVersion: compiled.ir.irVersion,
    connectorCount: compiled.ir.connectors.length,
    boundsMm: null as Vec3 | null,
    diagnostics: compiled.diagnostics,
  };
  if (!measureBounds) return result;

  const { artifact, report } = buildThreeArtifactFromIr(compiled.ir);
  try {
    return {
      ...result,
      boundsMm: report.totalTriangles > 0 && report.boundsMm.size.every(Number.isFinite) ? report.boundsMm.size : null,
      diagnostics: report.diagnostics,
    };
  } finally {
    artifact.dispose();
  }
}

export const SNAPSHOT_RUNTIME = {
  adapterId: THREE_ADAPTER_CAPABILITIES.id,
  adapterVersion: THREE_ADAPTER_CAPABILITIES.version,
  threeRevision: THREE.REVISION,
};
