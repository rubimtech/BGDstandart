export { THREE_ADAPTER_CAPABILITIES, bgdToThreeVec3, threeToBgdVec3 } from './coords';
export {
  ThreeBvhCsgAdapter,
  buildThreeArtifactFromIr,
  buildThreeAssemblyArtifactFromIr,
  computeBoundsForGeometries,
  estimateMeshVolumeMm3,
} from './builder';
export type { ThreeBuildArtifact, ThreeConnectorTransform } from './builder';
export type { DisplayHitResult, ThreeDisplaysController } from './display-renderer';
export type { FlowRenderState, ThreeFlowsV04Controller } from './flow-renderer-04';
