export const BGD_LIMITS = {
  maxDocumentBytes: 1024 * 1024, // 1 MiB
  maxNodes: 450,
  maxParameters: 128,
  maxTypes: 64,
  maxProfiles: 64,
  maxMaterials: 64,
  maxConnectors: 64,
  maxConstraints: 64,
  maxExpressionLength: 512,
  maxAstDepth: 24,
  maxAstNodes: 128,
  maxPatternCount: 32,
  maxTotalPatternInstances: 128,
  maxPolygonPoints: 128,
  maxHolesPerProfile: 32,
  maxRadialSegments: 128,
  minRadialSegments: 8,
  maxCoordinateMm: 100_000,
  maxEstimatedTriangles: 150_000,
  maxKinematics: 32,
  maxFlows: 16,
  maxDecals: 32,
  maxView2dPrimitives: 1500,
  maxSymbolPrimitives: 800,
  // BGD 0.4.0 modular limits
  maxSignals: 64,
  maxBehaviorStates: 32,
  maxBehaviorTransitions: 128,
  maxBehaviorTransitionsPerStep: 16,
  maxBehaviorControls: 32,
  maxBehaviorScenarios: 16,
  maxDisplays: 16,
  maxDisplayElements: 256,
  maxAssemblyInstances: 128,
  maxAssemblyDepth: 8,
  maxAssets: 64,
  maxConfigUiFields: 128,
  maxPrecisionEntries: 64,
  // BGD 0.5.0 extended geometry & assembly limits
  maxContourSegments: 128,
  maxPathSegments: 64,
  maxLoftSections: 16,
  maxAnchors: 64,
  maxMates: 64,
  maxSketchConstraints: 64,
} as const;

export const SUPPORTED_SCHEMA_VERSIONS = ['0.1.0', '0.2.0', '0.3.0', '0.4.0', '0.5.0', '0.6.0'] as const;
export type SupportedSchemaVersion = (typeof SUPPORTED_SCHEMA_VERSIONS)[number];

export const OPERATIONS_V01 = ['box', 'cylinder', 'translate', 'subtract', 'union'] as const;
export const OPERATIONS_V02 = [
  'box',
  'cylinder',
  'extrude',
  'translate',
  'rotate',
  'linearPattern',
  'subtract',
  'union',
  'intersect',
] as const;
export const OPERATIONS_V05 = [
  'box',
  'cylinder',
  'extrude',
  'revolve',
  'sweep',
  'loft',
  'chamfer',
  'fillet',
  'helix',
  'translate',
  'rotate',
  'linearPattern',
  'circularPattern',
  'subtract',
  'union',
  'intersect',
] as const;

export type OperationV01 = (typeof OPERATIONS_V01)[number];
export type OperationV02 = (typeof OPERATIONS_V02)[number];
export type OperationV05 = (typeof OPERATIONS_V05)[number];
export type BgdOperation = OperationV05;
