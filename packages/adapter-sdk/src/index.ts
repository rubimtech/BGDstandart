import type { BgdCanonicalIR, BgdDiagnostic, BgdOperation, Vec3 } from '@bgd/core';

export type GeometryRepresentationMode =
  | 'tessellated-mesh'
  | 'evaluated-brep'
  | 'native-parametric'
  | 'script-only';

export interface AdapterCapabilities {
  id: string;
  name: string;
  version: string;
  geometryMode: GeometryRepresentationMode;
  preservesParametricHistory: boolean;
  preservesBimSemantics: boolean;
  preservesMaterials: boolean;
  preservesConnectors: boolean;
  supportedOperations: readonly BgdOperation[];
  supportedSchemaVersions: readonly string[];
  limitations: readonly string[];
}

export interface BoundingBoxMm {
  min: Vec3;
  max: Vec3;
  size: Vec3;
}

export interface VolumeEstimate {
  volumeMm3: number | null;
  volumeCm3: number | null;
  isClosedEstimate: boolean;
  method: 'signed-tetrahedron-mesh';
  note: string;
}

export interface AdapterOutputMetrics {
  outputId: string;
  materialId: string | null;
  triangleCount: number;
  vertexCount: number;
  boundsMm: BoundingBoxMm;
  volume: VolumeEstimate;
}

export interface AdapterBuildReport {
  adapterId: string;
  adapterVersion: string;
  irHash: string;
  geometryMode: GeometryRepresentationMode;
  buildTimeMs: number;
  outputCount: number;
  totalTriangles: number;
  totalVertices: number;
  boundsMm: BoundingBoxMm;
  volume: VolumeEstimate;
  outputs: AdapterOutputMetrics[];
  diagnostics: BgdDiagnostic[];
}

export interface BgdAdapter<TArtifact> {
  readonly capabilities: AdapterCapabilities;
  compile(ir: BgdCanonicalIR): {
    artifact: TArtifact;
    report: AdapterBuildReport;
  };
}

export {
  TARGET_PROFILES,
  compileTargetProfile,
  projectUiForTarget,
  summarizeUiProjection,
} from './profiles';
export type {
  ProfileExecutionStatus,
  TargetProfileId,
  TargetProfileSpec,
  TargetUiFieldProjection,
  TargetUiProjectionSummary,
  TargetProfileCompilationResult,
} from './profiles';

export type {
  ImportedExtractionResult,
  AiEnrichmentProposal,
  ImporterPipelineReport,
  BgdImporter,
} from './importer';
