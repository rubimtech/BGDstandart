import { OPERATIONS_V05, SUPPORTED_SCHEMA_VERSIONS, type Vec3 } from '@bgd/core';
import type { AdapterCapabilities } from '@bgd/adapter-sdk';

export const THREE_ADAPTER_CAPABILITIES: AdapterCapabilities = {
  id: 'bgd-adapter-three',
  name: 'Three.js BVH-CSG Mesh Adapter',
  version: '0.5.0',
  geometryMode: 'tessellated-mesh',
  preservesParametricHistory: false,
  preservesBimSemantics: false,
  preservesMaterials: true,
  preservesConnectors: true,
  supportedOperations: OPERATIONS_V05,
  supportedSchemaVersions: SUPPORTED_SCHEMA_VERSIONS,
  limitations: [
    'Outputs tessellated triangle meshes for visualization; not a BRep solid or native CAD feature history.',
    'Boolean subtract/union/intersect use three-bvh-csg mesh operations; thin walls depend on radial/curve tessellation.',
    'chamfer/fillet natively bevel box/cylinder/extrude edges only; arbitrary boolean edge fillets emit MESH_FEATURE_FALLBACK warning (requires BRep kernel).',
    'helix builds nominal cylinder (simplified) or swept helical ridge (detailed) for visual preview; exact thread profile remains in precision.threads.',
    'sketchConstraints are validated against semantic anchors; variational 2D solving requires a CAD kernel (Stage 04).',
    'Reported volume is a signed-tetrahedron mesh approximation valid only when geometry is closed and consistently oriented.',
    'Does not export STEP, IFC, or RFA.',
  ],
};

/**
 * Converts canonical BGD right-handed Z-up millimeters to Three.js right-handed Y-up millimeters.
 * Rotation around +X by -90 deg: (x, y, z) -> (x, z, -y). Determinant = +1.
 */
export function bgdToThreeVec3(v: Vec3): Vec3 {
  return [v[0], v[2], -v[1]];
}

/**
 * Converts Three.js right-handed Y-up millimeters back to canonical BGD right-handed Z-up millimeters.
 */
export function threeToBgdVec3(v: Vec3): Vec3 {
  return [v[0], -v[2], v[1]];
}
