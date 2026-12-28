export { THREE_ADAPTER_CAPABILITIES, bgdToThreeVec3, threeToBgdVec3 } from './coords';
export {
  ThreeBvhCsgAdapter,
  buildThreeArtifactFromIr,
  computeBoundsForGeometries,
  estimateMeshVolumeMm3,
} from './builder';
export type { ThreeBuildArtifact, ThreeConnectorTransform } from './builder';
