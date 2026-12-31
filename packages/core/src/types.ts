import type { SupportedSchemaVersion } from './limits';

export type ScalarExpr = number | string;
export type Vec2Expr = [ScalarExpr, ScalarExpr];
export type Vec3Expr = [ScalarExpr, ScalarExpr, ScalarExpr];
export type Vec2 = [number, number];
export type Vec3 = [number, number, number];

export type LocalizedText = string | { ru: string; en?: string };

export type DataProvenanceKind =
  | 'source-provided'
  | 'source-derived'
  | 'calculated'
  | 'inferred'
  | 'unknown';

export type SemanticRole =
  | 'physical'
  | 'mounting'
  | 'connectorHost'
  | 'clearance'
  | 'fastener'
  | 'decorative'
  | 'label'
  | 'display'
  | 'effect'
  | 'flow'
  | 'symbolic'
  | 'reference';

export type ParametricMode =
  | 'static'
  | 'dimensional-flex'
  | 'procedural-parametric'
  | 'configured-type-catalog';

export type DiagnosticSeverity = 'error' | 'warning' | 'info';
export type DiagnosticCategory =
  | 'schema'
  | 'semantic'
  | 'expression'
  | 'migration'
  | 'adapter'
  | 'renderer';

export interface BgdDiagnostic {
  code: string;
  severity: DiagnosticSeverity;
  category: DiagnosticCategory;
  path: string;
  message: string;
  nodeId?: string;
}

export interface BgdUnits {
  length: 'mm';
  angle: 'deg';
}

export interface BgdBimProperties {
  category?: string;
  manufacturer?: string;
  article?: string;
  synthetic?: boolean;
  properties?: Record<string, string | number | boolean>;
}

export interface BgdObjectMeta {
  id: string;
  name: string;
  category: string;
  description?: string;
  kind?: 'part' | 'assembly' | 'device';
  parametricMode?: ParametricMode;
  series?: string;
  revision?: string;
  license?: string;
  bimProperties?: BgdBimProperties;
}

export type BgdParamType = 'length' | 'angle' | 'number' | 'integer' | 'boolean' | 'enum';

export interface BgdEnumOption {
  value: number | boolean | string;
  label?: LocalizedText;
}

export interface BgdParameterDef {
  type: BgdParamType;
  default?: number | boolean | string;
  min?: number;
  max?: number;
  step?: number;
  options?: BgdEnumOption[];
  expression?: string;
  label?: LocalizedText;
  description?: LocalizedText;
  group?: string;
  order?: number;
  displayUnit?: string;
  scope?: 'type' | 'instance' | 'computed';
  readOnly?: boolean;
  provenance?: DataProvenanceKind;
}

export interface BgdConstraintDef {
  id: string;
  expression: string;
  message?: string;
}

export interface BgdTypeDef {
  id: string;
  name?: string;
  values: Record<string, number | boolean | string>;
}

export interface BgdMaterialDef {
  id?: string;
  label?: string;
  baseColor: string;
  roughness: number;
  metallic: number;
  opacity?: number;
  emissive?: string;
  emissiveIntensity?: number;
}

export type BgdProfileHoleDef =
  | { kind: 'rect'; width: ScalarExpr; height: ScalarExpr; center?: Vec2Expr }
  | { kind: 'circle'; radius: ScalarExpr; center?: Vec2Expr; segments?: ScalarExpr }
  | { kind: 'polygon'; points: Vec2Expr[] };

export type BgdContourSegmentDef =
  | { kind: 'line'; to: Vec2Expr }
  | {
      kind: 'arc';
      to: Vec2Expr;
      radius?: ScalarExpr;
      center?: Vec2Expr;
      largeArc?: boolean;
      ccw?: boolean;
      segments?: ScalarExpr;
    };

export type BgdProfileDef =
  | { id?: string; kind: 'rect'; width: ScalarExpr; height: ScalarExpr; holes?: BgdProfileHoleDef[] }
  | { id?: string; kind: 'circle'; radius: ScalarExpr; segments?: ScalarExpr; holes?: BgdProfileHoleDef[] }
  | { id?: string; kind: 'polygon'; points: Vec2Expr[]; holes?: BgdProfileHoleDef[] }
  | { id?: string; kind: 'contour'; start: Vec2Expr; segments: BgdContourSegmentDef[]; holes?: BgdProfileHoleDef[] };

export type BgdSweepPathSegmentDef =
  | { kind: 'line'; to: Vec3Expr }
  | { kind: 'arc'; to: Vec3Expr; center: Vec3Expr; normal: Vec3Expr; ccw?: boolean; segments?: ScalarExpr };

export interface BgdAnchorDef {
  origin: Vec3Expr;
  normal: Vec3Expr;
  up?: Vec3Expr;
  sourceNodeId?: string;
  role?: SemanticRole;
  when?: string;
}

export interface BgdSketchConstraintDef {
  id: string;
  kind: 'distance' | 'angle' | 'coincident' | 'parallel' | 'perpendicular' | 'concentric';
  targets: string[];
  value?: ScalarExpr;
  tolerance?: number;
  note?: string;
}

export interface BgdBoxNode {
  id: string;
  op: 'box';
  label?: string;
  width: ScalarExpr;
  depth: ScalarExpr;
  height: ScalarExpr;
  material?: string;
  role?: SemanticRole;
  when?: string;
}

export interface BgdCylinderNode {
  id: string;
  op: 'cylinder';
  label?: string;
  radius: ScalarExpr;
  height: ScalarExpr;
  radialSegments?: ScalarExpr;
  material?: string;
  role?: SemanticRole;
  when?: string;
}

export interface BgdExtrudeNode {
  id: string;
  op: 'extrude';
  label?: string;
  profile: string;
  height: ScalarExpr;
  curveSegments?: ScalarExpr;
  material?: string;
  role?: SemanticRole;
  when?: string;
}

export interface BgdRevolveNode {
  id: string;
  op: 'revolve';
  label?: string;
  profile: string;
  axisOrigin?: Vec3Expr;
  axisDirection?: Vec3Expr;
  angleDeg?: ScalarExpr;
  segments?: ScalarExpr;
  material?: string;
  role?: SemanticRole;
  when?: string;
}

export interface BgdSweepNode {
  id: string;
  op: 'sweep';
  label?: string;
  profile: string;
  start?: Vec3Expr;
  pathSegments?: BgdSweepPathSegmentDef[];
  points?: Vec3Expr[];
  twistDeg?: ScalarExpr;
  miterLimit?: ScalarExpr;
  segmentsPerArc?: ScalarExpr;
  material?: string;
  role?: SemanticRole;
  when?: string;
}

export interface BgdLoftSectionDef {
  profile: string;
  elevationZ?: ScalarExpr;
  origin?: Vec3Expr;
  normal?: Vec3Expr;
  rotationDeg?: ScalarExpr;
}

export interface BgdLoftNode {
  id: string;
  op: 'loft';
  label?: string;
  sections: BgdLoftSectionDef[];
  closed?: boolean;
  ruled?: boolean;
  material?: string;
  role?: SemanticRole;
  when?: string;
}

export interface BgdCircularPatternNode {
  id: string;
  op: 'circularPattern';
  label?: string;
  source: string;
  count: ScalarExpr;
  axisOrigin: Vec3Expr;
  axisDirection: Vec3Expr;
  totalAngleDeg?: ScalarExpr;
  includeEnd?: boolean;
  material?: string;
  role?: SemanticRole;
  when?: string;
}

export interface BgdEdgeFeatureNode {
  id: string;
  op: 'chamfer' | 'fillet';
  label?: string;
  source: string;
  edgeSelection?: 'top' | 'bottom' | 'both' | 'all-planar';
  size: ScalarExpr;
  segments?: ScalarExpr;
  material?: string;
  role?: SemanticRole;
  when?: string;
}

export interface BgdHelixNode {
  id: string;
  op: 'helix';
  label?: string;
  axisOrigin?: Vec3Expr;
  axisDirection?: Vec3Expr;
  pitch: ScalarExpr;
  turns?: ScalarExpr;
  length?: ScalarExpr;
  majorRadius: ScalarExpr;
  minorRadius: ScalarExpr;
  hand?: 'right' | 'left';
  representationMode?: 'simplified' | 'detailed';
  threadRef?: string;
  segmentsPerTurn?: ScalarExpr;
  material?: string;
  role?: SemanticRole;
  when?: string;
}

export interface BgdTranslateNode {
  id: string;
  op: 'translate';
  label?: string;
  source: string;
  offset: Vec3Expr;
  material?: string;
  role?: SemanticRole;
  when?: string;
}

export interface BgdRotateNode {
  id: string;
  op: 'rotate';
  label?: string;
  source: string;
  axis: Vec3Expr;
  angle: ScalarExpr;
  pivot?: Vec3Expr;
  material?: string;
  role?: SemanticRole;
  when?: string;
}

export interface BgdLinearPatternNode {
  id: string;
  op: 'linearPattern';
  label?: string;
  source: string;
  count: ScalarExpr;
  step: Vec3Expr;
  material?: string;
  role?: SemanticRole;
  when?: string;
}

export interface BgdBooleanNode {
  id: string;
  op: 'subtract' | 'union' | 'intersect';
  label?: string;
  target: string;
  tool: string;
  material?: string;
  role?: SemanticRole;
  when?: string;
}

export type BgdGeometryNode =
  | BgdBoxNode
  | BgdCylinderNode
  | BgdExtrudeNode
  | BgdRevolveNode
  | BgdSweepNode
  | BgdLoftNode
  | BgdCircularPatternNode
  | BgdEdgeFeatureNode
  | BgdHelixNode
  | BgdTranslateNode
  | BgdRotateNode
  | BgdLinearPatternNode
  | BgdBooleanNode;

export type BgdConnectorDomain = 'hvac' | 'plumbing' | 'electrical' | 'mechanical' | 'generic';

export interface BgdRoundConnectorDef {
  id: string;
  label?: string;
  domain: BgdConnectorDomain;
  shape: 'round';
  diameter: ScalarExpr;
  origin?: Vec3Expr;
  direction?: Vec3Expr;
  anchor?: string;
  inwardOffset?: ScalarExpr;
  when?: string;
}

export interface BgdRectConnectorDef {
  id: string;
  label?: string;
  domain: BgdConnectorDomain;
  shape: 'rect';
  width: ScalarExpr;
  height: ScalarExpr;
  origin?: Vec3Expr;
  direction?: Vec3Expr;
  up?: Vec3Expr;
  anchor?: string;
  inwardOffset?: ScalarExpr;
  when?: string;
}

export type BgdConnectorDef = BgdRoundConnectorDef | BgdRectConnectorDef;
export type BgdConnectorPatternMember = (
  Omit<BgdRoundConnectorDef, 'id'> | Omit<BgdRectConnectorDef, 'id'>
) & { idTemplate: string };

export interface BgdConnectorPattern {
  id: string;
  count: ScalarExpr;
  index: string;
  members: BgdConnectorPatternMember[];
}

export type BgdRepresentationName = 'coarse' | 'detailed';

export interface BgdRepresentations {
  coarse?: string[];
  detailed?: string[];
}

export interface BgdGeometrySection {
  nodes: BgdGeometryNode[];
  outputs: string[];
  representations?: BgdRepresentations;
}

export interface BgdVectorStyleProps {
  stroke?: string;
  strokeWidth?: number;
  strokeDasharray?: string;
  strokeLinecap?: 'butt' | 'round' | 'square';
  strokeLinejoin?: 'miter' | 'round' | 'bevel';
  fill?: string;
  opacity?: number;
  layer?: string;
  transform?: string;
}

export type Bgd2DPrimitive =
  | ({ kind: 'line'; x1: ScalarExpr; y1: ScalarExpr; x2: ScalarExpr; y2: ScalarExpr } & BgdVectorStyleProps)
  | ({ kind: 'rect'; x: ScalarExpr; y: ScalarExpr; width: ScalarExpr; height: ScalarExpr; rx?: ScalarExpr; ry?: ScalarExpr } & BgdVectorStyleProps)
  | ({ kind: 'circle'; cx: ScalarExpr; cy: ScalarExpr; r: ScalarExpr } & BgdVectorStyleProps)
  | ({ kind: 'ellipse'; cx: ScalarExpr; cy: ScalarExpr; rx: ScalarExpr; ry: ScalarExpr } & BgdVectorStyleProps)
  | ({ kind: 'polygon' | 'polyline'; points: Vec2Expr[] } & BgdVectorStyleProps)
  | ({ kind: 'path'; d: string } & BgdVectorStyleProps)
  | ({
      kind: 'text';
      x: ScalarExpr;
      y: ScalarExpr;
      text: string;
      fontSize?: number;
      textAnchor?: 'start' | 'middle' | 'end';
      dominantBaseline?: 'auto' | 'middle' | 'central' | 'hanging' | 'alphabetic';
      fontWeight?: string;
      fontFamily?: string;
      rotationDeg?: number;
    } & BgdVectorStyleProps);

export interface BgdPin2DDef {
  id: string;
  label?: string;
  x: ScalarExpr;
  y: ScalarExpr;
  side?: 'top' | 'bottom' | 'left' | 'right' | 'center';
  connectorId?: string;
  when?: string;
}

export interface BgdView2DDef {
  widthMm: ScalarExpr;
  heightMm: ScalarExpr;
  viewBox: [number, number, number, number];
  primitives: Bgd2DPrimitive[];
  pins?: BgdPin2DDef[];
}

export type BgdView2DName = 'front' | 'top' | 'side' | 'plan';

export interface BgdViews2D {
  front?: BgdView2DDef;
  top?: BgdView2DDef;
  side?: BgdView2DDef;
  plan?: BgdView2DDef;
}

export interface BgdSymbolDef {
  standard: 'gost' | 'iec' | 'custom';
  code?: string;
  label?: string;
  widthMm: ScalarExpr;
  heightMm: ScalarExpr;
  viewBox: [number, number, number, number];
  insertionPoint?: Vec2Expr;
  primitives: Bgd2DPrimitive[];
  pins?: BgdPin2DDef[];
}

export type BgdKinematicJointDef =
  | {
      id: string;
      label?: string;
      kind: 'revolute';
      nodeIds: string[];
      pivot: Vec3Expr;
      axis: Vec3Expr;
      minDeg: number;
      maxDeg: number;
      defaultDeg: number;
      parameter?: string;
      autoAnimate?: boolean;
      periodSec?: number;
      easing?: 'sine' | 'linear' | 'pingpong';
    }
  | {
      id: string;
      label?: string;
      kind: 'prismatic';
      nodeIds: string[];
      axis: Vec3Expr;
      minMm: number;
      maxMm: number;
      defaultMm: number;
      parameter?: string;
      autoAnimate?: boolean;
      periodSec?: number;
      easing?: 'sine' | 'linear' | 'pingpong';
    };

/** BGD 0.3 flat flow format (kept for full backward compatibility). */
export interface BgdFlowSpecDef {
  id: string;
  label?: string;
  kind: 'jet' | 'intake' | 'pipe_flow';
  origin: Vec3Expr;
  direction: Vec3Expr;
  airflowM3h?: ScalarExpr;
  velocityMs?: ScalarExpr;
  slotLengthMm?: ScalarExpr;
  slotWidthMm?: ScalarExpr;
  jetMode?: 'coanda' | 'vertical' | 'spread' | 'angled';
  color?: string;
  connectorId?: string;
}

export interface BgdFlowMetricDef {
  id: string;
  label: LocalizedText;
  value: ScalarExpr;
  unit?: string;
  provenance: DataProvenanceKind;
  visibleWhen?: string;
}

/** BGD 0.4 4-layer flow definition (topology, model, field, visualization). */
export interface BgdFlowV04Def {
  id: string;
  label?: LocalizedText;
  role?: SemanticRole;
  topology: {
    medium: 'air' | 'water' | 'glycol' | 'gas' | 'steam' | 'generic';
    direction: 'supply' | 'exhaust' | 'bidirectional' | 'internal';
    origin: Vec3Expr;
    axis: Vec3Expr;
    slotLengthMm?: ScalarExpr;
    slotWidthMm?: ScalarExpr;
    slotsCount?: ScalarExpr;
    isShadow?: boolean;
    connectorIds?: string[];
    directionSignal?: string;
  };
  model: {
    fidelity: 'demo' | 'analytic-empirical' | 'external-solver' | 'measured';
    source?: string;
    airflowM3h?: ScalarExpr;
    velocityMs?: ScalarExpr;
    temperatureC?: ScalarExpr;
    throw02M?: ScalarExpr;
    throw05M?: ScalarExpr;
    jetMode?: 'coanda' | 'angled' | 'vertical' | 'spread';
    jetModeSignal?: string;
    mountingContext?: 'isolated' | 'ceiling' | 'wall';
    mountingContextSignal?: string;
    plenumDepthMm?: ScalarExpr;
    grilleWidthMm?: ScalarExpr;
    velocitySignal?: string;
    airflowSignal?: string;
  };
  field?: {
    colorScale?: 'cfd-supply' | 'cfd-exhaust' | 'thermal' | 'mono';
    velocityMinMs?: number;
    velocityMaxMs?: number;
    assetId?: string;
    slices?: number;
    metrics?: BgdFlowMetricDef[];
  };
  visualization: {
    showStreamlines?: boolean;
    showPlumeRibbons?: boolean;
    showParticles?: boolean;
    showArrows?: boolean;
    showLegend?: boolean;
    showMountingContext?: boolean;
    opacity?: number;
    visibleWhen?: string;
    playSignal?: string;
    color?: string;
    seed?: number;
  };
}

export type BgdFlowEntryDef = BgdFlowSpecDef | BgdFlowV04Def;

export interface BgdDecalDef {
  id: string;
  label?: string;
  role?: SemanticRole;
  position: Vec3Expr;
  normal: Vec3Expr;
  up: Vec3Expr;
  width: ScalarExpr;
  height: ScalarExpr;
  bgColor?: string;
  accentColor?: string;
  textColor?: string;
  title?: string;
  subtitle?: string;
  badge?: string;
  footerText?: string;
}

// BGD 0.4.0 Signals / Behavior / Displays

export interface BgdSignalDef {
  type: 'boolean' | 'number' | 'enum';
  default?: number | boolean | string;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  options?: BgdEnumOption[];
  expression?: string;
  label?: LocalizedText;
  description?: LocalizedText;
  provenance?: DataProvenanceKind;
  demo?: boolean;
}

export type BgdBehaviorEffectDef =
  | { kind: 'setSignal'; signal: string; value: number | boolean | string }
  | { kind: 'setJoint'; jointId: string; value: number };

export interface BgdBehaviorMaterialBinding {
  baseColor?: string;
  emissive?: string;
  emissiveIntensity?: number;
  opacity?: number;
}

export interface BgdBehaviorStateDef {
  label?: LocalizedText;
  signalOverrides?: Record<string, number | boolean | string>;
  nodeVisibility?: Record<string, boolean>;
  materialBindings?: Record<string, BgdBehaviorMaterialBinding>;
  jointTargets?: Record<string, number>;
}

export interface BgdBehaviorTransitionDef {
  from: string;
  event: string;
  to: string;
  guard?: string;
  effects?: BgdBehaviorEffectDef[];
}

export interface BgdBehaviorControlDef {
  id: string;
  kind: 'toggle' | 'button' | 'slider' | 'select' | 'reset';
  label: LocalizedText;
  signal?: string;
  event?: string;
  min?: number;
  max?: number;
  step?: number;
  options?: BgdEnumOption[];
}

export interface BgdTelemetryChannelDef {
  signal: string;
  base: number;
  amplitude: number;
  decimals: number;
  phase?: number;
}

export interface BgdTelemetryTickDef {
  seed: number;
  periodSec: number;
  activeStates?: string[];
  channels: BgdTelemetryChannelDef[];
}

export interface BgdBehaviorScenarioDef {
  id: string;
  label: LocalizedText;
  description?: LocalizedText;
  state?: string;
  signals?: Record<string, number | boolean | string>;
  timeSec?: number;
}

export interface BgdBehaviorDef {
  demo?: boolean;
  note?: string;
  initialState: string;
  states: Record<string, BgdBehaviorStateDef>;
  transitions?: BgdBehaviorTransitionDef[];
  controls?: BgdBehaviorControlDef[];
  telemetryTick?: BgdTelemetryTickDef;
  scenarios?: BgdBehaviorScenarioDef[];
}

export type BgdDisplayElementDef =
  | {
      id: string;
      kind: 'rect';
      x: number;
      y: number;
      width: number;
      height: number;
      rx?: number;
      fill?: string;
      stroke?: string;
      strokeWidth?: number;
      opacity?: number;
      visibleWhen?: string;
    }
  | {
      id: string;
      kind: 'line';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      stroke?: string;
      strokeWidth?: number;
      opacity?: number;
      visibleWhen?: string;
    }
  | {
      id: string;
      kind: 'path';
      d: string;
      fill?: string;
      stroke?: string;
      strokeWidth?: number;
      opacity?: number;
      visibleWhen?: string;
    }
  | {
      id: string;
      kind: 'text';
      x: number;
      y: number;
      text?: string;
      bind?: string;
      prefix?: string;
      suffix?: string;
      precision?: number;
      fontSize?: number;
      fontWeight?: string;
      fontStyle?: 'normal' | 'italic';
      fontFamily?: string;
      align?: 'left' | 'center' | 'right';
      baseline?: 'top' | 'middle' | 'alphabetic' | 'bottom';
      color?: string;
      activeColor?: string;
      activeWhen?: string;
      visibleWhen?: string;
    }
  | {
      id: string;
      kind: 'sevenSegment';
      x: number;
      y: number;
      digitWidth: number;
      digitHeight: number;
      gap?: number;
      digits: number;
      precision?: number;
      leadingZeros?: boolean;
      bind: string;
      color?: string;
      activeColor?: string;
      activeWhen?: string;
      dimColor?: string;
      skewRatio?: number;
      visibleWhen?: string;
    }
  | {
      id: string;
      kind: 'indicator';
      x: number;
      y: number;
      radius: number;
      color?: string;
      activeColor?: string;
      activeWhen?: string;
      label?: string;
      visibleWhen?: string;
    }
  | {
      id: string;
      kind: 'bar';
      x: number;
      y: number;
      width: number;
      height: number;
      bind: string;
      min: number;
      max: number;
      bgColor?: string;
      fillColor?: string;
      activeColor?: string;
      activeWhen?: string;
      visibleWhen?: string;
    }
  | {
      id: string;
      kind: 'graph';
      x: number;
      y: number;
      width: number;
      height: number;
      values: number[];
      stroke?: string;
      strokeWidth?: number;
      bgColor?: string;
      visibleWhen?: string;
    }
  | {
      id: string;
      kind: 'button';
      x: number;
      y: number;
      width: number;
      height: number;
      rx?: number;
      label: string;
      fill?: string;
      textColor?: string;
      fontSize?: number;
      event?: string;
      visibleWhen?: string;
    };

export interface BgdDisplayDef {
  id: string;
  label?: LocalizedText;
  role?: SemanticRole;
  position: Vec3Expr;
  normal: Vec3Expr;
  up: Vec3Expr;
  widthMm: ScalarExpr;
  heightMm: ScalarExpr;
  resolutionPx: [number, number];
  backgroundColor?: string;
  offBackgroundColor?: string;
  powerSignal?: string;
  emissiveIntensity?: number;
  updateHz?: number;
  elements: BgdDisplayElementDef[];
}

// BGD 0.4.0 Assembly / Precision / Assets / Provenance / Configuration UI

export interface BgdAssemblyMateDef {
  id: string;
  kind: 'fixed' | 'revolute' | 'prismatic' | 'rigid';
  parentInstanceId: string;
  parentAnchor: string;
  childInstanceId: string;
  childAnchor: string;
  axis?: Vec3Expr;
  min?: number;
  max?: number;
  initialValue?: number;
  parameter?: string;
}

export interface BgdAssemblyBomItemDef {
  definitionId: string;
  revision?: string;
  typeId?: string;
  overridesHash?: string;
  quantity: number;
  instanceIds?: string[];
  note?: string;
}

export interface BgdAssemblyInstanceDef {
  id: string;
  label?: LocalizedText;
  definition: {
    id: string;
    revision: string;
    sha256?: string;
  };
  role?: SemanticRole;
  translationMm?: Vec3Expr;
  rotationDeg?: Vec3Expr;
  typeId?: string;
  overrides?: Record<string, number | boolean | string>;
  jointId?: string;
  when?: string;
  portBindings?: Array<{
    localConnectorId: string;
    targetInstanceId: string;
    targetConnectorId: string;
  }>;
}

export interface BgdAssemblyDef {
  instances: BgdAssemblyInstanceDef[];
  mates?: BgdAssemblyMateDef[];
  bom?: BgdAssemblyBomItemDef[];
}

export interface BgdToleranceDef {
  id: string;
  kind:
    | 'dimensional'
    | 'concentricity'
    | 'perpendicularity'
    | 'parallelism'
    | 'flatness'
    | 'position'
    | 'fit';
  target: string;
  plusMm?: number;
  minusMm?: number;
  zoneMm?: number;
  datum?: string;
  fitClass?: string;
  note?: string;
  provenance: DataProvenanceKind;
}

export interface BgdThreadDef {
  id: string;
  nodeId: string;
  standard: string;
  designation: string;
  nominalDiameterMm: number;
  pitchMm: number;
  lengthMm: number;
  handedness: 'right' | 'left';
  internal: boolean;
  toleranceClass?: string;
  provenance: DataProvenanceKind;
}

export interface BgdPrecisionDef {
  nominalUnit?: 'mm';
  kernelToleranceMm?: number;
  tessellationPolicy?: {
    linearDeflectionMm?: number;
    angularDeflectionDeg?: number;
    mode?: 'web-preview' | 'cad-reference' | 'coarse-lod';
  };
  tolerances?: BgdToleranceDef[];
  threads?: BgdThreadDef[];
}

export interface BgdAssetRefDef {
  id: string;
  uri: string;
  sha256: string;
  mime: string;
  sizeBytes: number;
  role:
    | 'step-brep'
    | 'fcstd'
    | 'gltf'
    | 'flow-field'
    | 'texture'
    | 'thumbnail'
    | 'reference-svg'
    | 'documentation';
  formatVersion?: string;
  units?: string;
  coordinateFrame?: 'bgd-z-up' | 'three-y-up' | 'cad-custom';
  license?: string;
  provenance?: DataProvenanceKind;
  invalidateOnParameters?: string[];
  transform?: {
    translationMm?: Vec3Expr;
    rotationDeg?: Vec3Expr;
  };
}

export interface BgdProvenanceDef {
  sourceKind?: 'synthetic' | 'rubim-legacy' | 'cad-import' | 'manual' | 'ai-enriched';
  sourceCode?: string;
  sourceVersion?: string;
  sourceHashes?: Record<string, string>;
  importMethod?: string;
  parityStatus?: 'full-parity' | 'partial-parity' | 'reference-only' | 'blocked' | 'native-synthetic';
  assumptions?: string[];
  knownLosses?: string[];
}

export type BgdConfigUiBind =
  | { parameter: string }
  | { signal: string }
  | { selection: 'type' | 'representation' }
  | { action: string }
  | { metric: string };

export type BgdConfigUiControl =
  | 'number'
  | 'integer'
  | 'slider'
  | 'text'
  | 'boolean'
  | 'select'
  | 'radio'
  | 'typePicker'
  | 'color'
  | 'readOnly'
  | 'button';

export interface BgdConfigUiFieldDef {
  id: string;
  bind: BgdConfigUiBind;
  control: BgdConfigUiControl;
  label?: LocalizedText;
  help?: LocalizedText;
  unitLabel?: string;
  required?: boolean;
  readOnly?: boolean;
  order?: number;
  visibleWhen?: string;
  enabledWhen?: string;
  layoutHint?: 'full' | 'half' | 'third';
}

export interface BgdConfigUiSectionDef {
  id: string;
  label: LocalizedText;
  description?: LocalizedText;
  kind?: 'inputs' | 'outputs' | 'runtime' | 'metadata';
  columns?: 1 | 2 | 3;
  order?: number;
  visibleWhen?: string;
  fields: BgdConfigUiFieldDef[];
}

export interface BgdConfigUiTabDef {
  id: string;
  label: LocalizedText;
  order?: number;
  sections: BgdConfigUiSectionDef[];
}

export type ConfigUiProfile = 'web-full' | 'web-compact' | 'cad-property-dialog';

export interface BgdConfigurationUiDef {
  title?: LocalizedText;
  defaultProfile?: ConfigUiProfile;
  tabs?: BgdConfigUiTabDef[];
  sections?: BgdConfigUiSectionDef[];
}

export interface BgdDocument {
  schemaVersion: SupportedSchemaVersion;
  object: BgdObjectMeta;
  units: BgdUnits;
  parameters: Record<string, BgdParameterDef>;
  constraints?: BgdConstraintDef[];
  types?: BgdTypeDef[];
  profiles?: Record<string, BgdProfileDef>;
  materials?: Record<string, BgdMaterialDef>;
  geometry: BgdGeometrySection;
  connectors?: BgdConnectorDef[];
  connectorPatterns?: BgdConnectorPattern[];
  views2d?: BgdViews2D;
  symbols?: Record<string, BgdSymbolDef>;
  kinematics?: BgdKinematicJointDef[];
  flows?: BgdFlowEntryDef[];
  decals?: BgdDecalDef[];
  signals?: Record<string, BgdSignalDef>;
  behavior?: BgdBehaviorDef;
  displays?: BgdDisplayDef[];
  assembly?: BgdAssemblyDef;
  anchors?: Record<string, BgdAnchorDef>;
  sketchConstraints?: BgdSketchConstraintDef[];
  precision?: BgdPrecisionDef;
  assets?: BgdAssetRefDef[];
  provenance?: BgdProvenanceDef;
  configurationUI?: BgdConfigurationUiDef;
  extensions?: Record<string, unknown>;
}

export interface MigrationReport {
  migrated: boolean;
  fromVersion: SupportedSchemaVersion;
  toVersion: SupportedSchemaVersion;
  preservedSchemaVersion: SupportedSchemaVersion;
  changes: Array<{ path: string; note: string }>;
  losses: Array<{ path: string; note: string }>;
}

// Resolved canonical IR types (strictly Three.js-independent, JSON-serializable, deterministic)

export interface IrResolvedParameter {
  name: string;
  type: BgdParamType;
  value: number | boolean | string;
  source: 'default' | 'type' | 'override' | 'computed';
  expression?: string;
  dependsOn: string[];
  dependents: string[];
  min?: number;
  max?: number;
  step?: number;
  options?: BgdEnumOption[];
  label?: string;
  labelLocalized?: { ru: string; en?: string };
  description?: string;
  group?: string;
  order?: number;
  displayUnit?: string;
  scope?: 'type' | 'instance' | 'computed';
  readOnly?: boolean;
  provenance?: DataProvenanceKind;
}

export type IrAnalyticContourSegment =
  | { kind: 'line'; from: Vec2; to: Vec2 }
  | { kind: 'arc'; from: Vec2; to: Vec2; center: Vec2; radius: number; ccw: boolean; startAngleRad: number; endAngleRad: number };

export interface IrProfileLoop {
  kind: 'rect' | 'circle' | 'polygon' | 'contour';
  outerPoints: Vec2[]; // Normalized CCW
  holes: Array<{
    kind: 'rect' | 'circle' | 'polygon';
    points: Vec2[]; // Normalized CW
    center?: Vec2;
    radius?: number;
    width?: number;
    height?: number;
    segments?: number;
  }>;
  areaMm2: number;
  bounds2d: { minX: number; minY: number; maxX: number; maxY: number };
  analytic?: {
    width?: number;
    height?: number;
    radius?: number;
    segments?: number;
  };
  analyticSegments?: IrAnalyticContourSegment[];
}

export interface IrAnchor {
  id: string;
  origin: Vec3;
  normal: Vec3;
  up: Vec3;
  sourceNodeId?: string;
  role: SemanticRole;
}

export interface IrSketchConstraintResult {
  id: string;
  kind: BgdSketchConstraintDef['kind'];
  targets: string[];
  status: 'satisfied' | 'violated' | 'unsupported-solver';
  expectedValue?: number;
  actualValue?: number;
  message: string;
}

export interface IrMaterial {
  id: string;
  label: string;
  baseColor: string;
  roughness: number;
  metallic: number;
  opacity: number;
  emissive?: string;
  emissiveIntensity?: number;
}

export type IrGeometryNode =
  | {
      id: string;
      op: 'box';
      label?: string;
      width: number;
      depth: number;
      height: number;
      material?: string;
      role?: SemanticRole;
      sourceExpressions: { width: ScalarExpr; depth: ScalarExpr; height: ScalarExpr };
      dependsOn: string[];
    }
  | {
      id: string;
      op: 'cylinder';
      label?: string;
      radius: number;
      height: number;
      radialSegments: number;
      material?: string;
      role?: SemanticRole;
      sourceExpressions: { radius: ScalarExpr; height: ScalarExpr };
      dependsOn: string[];
    }
  | {
      id: string;
      op: 'extrude';
      label?: string;
      profileId: string;
      height: number;
      curveSegments: number;
      material?: string;
      role?: SemanticRole;
      sourceExpressions: { height: ScalarExpr };
      dependsOn: string[];
    }
  | {
      id: string;
      op: 'revolve';
      label?: string;
      profileId: string;
      axisOrigin: Vec3;
      axisDirection: Vec3;
      angleDeg: number;
      segments: number;
      material?: string;
      role?: SemanticRole;
      dependsOn: string[];
    }
  | {
      id: string;
      op: 'sweep';
      label?: string;
      profileId: string;
      pathPoints: Vec3[];
      twistDeg: number;
      miterLimit: number;
      selfIntersectionRisk: boolean;
      material?: string;
      role?: SemanticRole;
      dependsOn: string[];
    }
  | {
      id: string;
      op: 'loft';
      label?: string;
      sections: Array<{
        profileId: string;
        origin: Vec3;
        normal: Vec3;
        rotationDeg: number;
      }>;
      closed: boolean;
      ruled: boolean;
      material?: string;
      role?: SemanticRole;
      dependsOn: string[];
    }
  | {
      id: string;
      op: 'circularPattern';
      label?: string;
      source: string;
      count: number;
      axisOrigin: Vec3;
      axisDirection: Vec3;
      totalAngleDeg: number;
      includeEnd: boolean;
      instanceIds: string[];
      material?: string;
      role?: SemanticRole;
      dependsOn: string[];
    }
  | {
      id: string;
      op: 'chamfer' | 'fillet';
      label?: string;
      source: string;
      edgeSelection: 'top' | 'bottom' | 'both' | 'all-planar';
      size: number;
      segments: number;
      material?: string;
      role?: SemanticRole;
      dependsOn: string[];
    }
  | {
      id: string;
      op: 'helix';
      label?: string;
      axisOrigin: Vec3;
      axisDirection: Vec3;
      pitch: number;
      turns: number;
      length: number;
      majorRadius: number;
      minorRadius: number;
      hand: 'right' | 'left';
      representationMode: 'simplified' | 'detailed';
      threadRef?: string;
      segmentsPerTurn: number;
      material?: string;
      role?: SemanticRole;
      dependsOn: string[];
    }
  | {
      id: string;
      op: 'translate';
      label?: string;
      source: string;
      offset: Vec3;
      material?: string;
      role?: SemanticRole;
      sourceExpressions: { offset: Vec3Expr };
      dependsOn: string[];
    }
  | {
      id: string;
      op: 'rotate';
      label?: string;
      source: string;
      axis: Vec3; // normalized
      rawAxis: Vec3;
      angleDeg: number;
      pivot: Vec3;
      material?: string;
      role?: SemanticRole;
      sourceExpressions: { axis: Vec3Expr; angle: ScalarExpr; pivot?: Vec3Expr };
      dependsOn: string[];
    }
  | {
      id: string;
      op: 'linearPattern';
      label?: string;
      source: string;
      count: number;
      step: Vec3;
      instanceIds: string[];
      material?: string;
      role?: SemanticRole;
      sourceExpressions: { count: ScalarExpr; step: Vec3Expr };
      dependsOn: string[];
    }
  | {
      id: string;
      op: 'subtract' | 'union' | 'intersect';
      label?: string;
      target: string;
      tool: string;
      material?: string;
      role?: SemanticRole;
      dependsOn: string[];
    };

export type IrConnector =
  | {
      id: string;
      label?: string;
      domain: BgdConnectorDomain;
      shape: 'round';
      diameter: number;
      origin: Vec3;
      direction: Vec3; // normalized
      inwardOffsetMm: number;
    }
  | {
      id: string;
      label?: string;
      domain: BgdConnectorDomain;
      shape: 'rect';
      width: number;
      height: number;
      origin: Vec3;
      direction: Vec3; // normalized
      up: Vec3; // normalized, orthogonal to direction
      inwardOffsetMm: number;
    };

export interface IrConstraintResult {
  id: string;
  expression: string;
  passed: boolean;
  message?: string;
}

export type Ir2DPrimitive =
  | ({ kind: 'line'; x1: number; y1: number; x2: number; y2: number } & BgdVectorStyleProps)
  | ({ kind: 'rect'; x: number; y: number; width: number; height: number; rx?: number; ry?: number } & BgdVectorStyleProps)
  | ({ kind: 'circle'; cx: number; cy: number; r: number } & BgdVectorStyleProps)
  | ({ kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number } & BgdVectorStyleProps)
  | ({ kind: 'polygon' | 'polyline'; points: Vec2[] } & BgdVectorStyleProps)
  | ({ kind: 'path'; d: string } & BgdVectorStyleProps)
  | ({
      kind: 'text';
      x: number;
      y: number;
      text: string;
      fontSize?: number;
      textAnchor?: 'start' | 'middle' | 'end';
      dominantBaseline?: 'auto' | 'middle' | 'central' | 'hanging' | 'alphabetic';
      fontWeight?: string;
      fontFamily?: string;
      rotationDeg?: number;
    } & BgdVectorStyleProps);

export interface IrPin2D {
  id: string;
  label?: string;
  x: number;
  y: number;
  side?: 'top' | 'bottom' | 'left' | 'right' | 'center';
  connectorId?: string;
}

export interface IrView2D {
  name: BgdView2DName;
  widthMm: number;
  heightMm: number;
  viewBox: [number, number, number, number];
  primitives: Ir2DPrimitive[];
  pins: IrPin2D[];
}

export interface IrSymbol {
  id: string;
  standard: 'gost' | 'iec' | 'custom';
  code?: string;
  label?: string;
  widthMm: number;
  heightMm: number;
  viewBox: [number, number, number, number];
  insertionPoint: Vec2;
  primitives: Ir2DPrimitive[];
  pins: IrPin2D[];
}

export type IrKinematicJoint =
  | {
      id: string;
      label?: string;
      kind: 'revolute';
      nodeIds: string[];
      pivot: Vec3;
      axis: Vec3;
      minDeg: number;
      maxDeg: number;
      defaultDeg: number;
      valueDeg: number;
      parameter?: string;
      autoAnimate: boolean;
      periodSec: number;
      easing: 'sine' | 'linear' | 'pingpong';
    }
  | {
      id: string;
      label?: string;
      kind: 'prismatic';
      nodeIds: string[];
      axis: Vec3;
      minMm: number;
      maxMm: number;
      defaultMm: number;
      valueMm: number;
      parameter?: string;
      autoAnimate: boolean;
      periodSec: number;
      easing: 'sine' | 'linear' | 'pingpong';
    };

export interface IrFlowSpec {
  id: string;
  label?: string;
  kind: 'jet' | 'intake' | 'pipe_flow';
  origin: Vec3;
  direction: Vec3;
  airflowM3h?: number;
  velocityMs?: number;
  slotLengthMm?: number;
  slotWidthMm?: number;
  jetMode: 'coanda' | 'vertical' | 'spread' | 'angled';
  color: string;
  connectorId?: string;
}

export interface IrFlowMetric {
  id: string;
  label: { ru: string; en?: string };
  value: number;
  unit?: string;
  provenance: DataProvenanceKind;
  visibleWhen?: string;
}

export interface IrFlowV04 {
  id: string;
  label: { ru: string; en?: string };
  role: SemanticRole;
  topology: {
    medium: 'air' | 'water' | 'glycol' | 'gas' | 'steam' | 'generic';
    direction: 'supply' | 'exhaust' | 'bidirectional' | 'internal';
    origin: Vec3;
    axis: Vec3;
    slotLengthMm: number;
    slotWidthMm: number;
    slotsCount: number;
    isShadow: boolean;
    connectorIds: string[];
    directionSignal?: string;
  };
  model: {
    fidelity: 'demo' | 'analytic-empirical' | 'external-solver' | 'measured';
    source?: string;
    airflowM3h?: number;
    velocityMs?: number;
    temperatureC?: number;
    throw02M?: number;
    throw05M?: number;
    jetMode: 'coanda' | 'angled' | 'vertical' | 'spread';
    jetModeSignal?: string;
    mountingContext: 'isolated' | 'ceiling' | 'wall';
    mountingContextSignal?: string;
    plenumDepthMm: number;
    grilleWidthMm: number;
    velocitySignal?: string;
    airflowSignal?: string;
  };
  field: {
    colorScale: 'cfd-supply' | 'cfd-exhaust' | 'thermal' | 'mono';
    velocityMinMs: number;
    velocityMaxMs: number;
    assetId?: string;
    slices: number;
    metrics: IrFlowMetric[];
  };
  visualization: {
    showStreamlines: boolean;
    showPlumeRibbons: boolean;
    showParticles: boolean;
    showArrows: boolean;
    showLegend: boolean;
    showMountingContext: boolean;
    opacity: number;
    visibleWhen?: string;
    playSignal?: string;
    color: string;
    seed: number;
  };
}

export interface IrDecal {
  id: string;
  label?: string;
  role: SemanticRole;
  position: Vec3;
  normal: Vec3;
  up: Vec3;
  width: number;
  height: number;
  bgColor: string;
  accentColor: string;
  textColor: string;
  title?: string;
  subtitle?: string;
  badge?: string;
  footerText?: string;
}

export interface IrSignal {
  id: string;
  type: 'boolean' | 'number' | 'enum';
  defaultValue: number | boolean | string;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  options: Array<{ value: number | boolean | string; label: { ru: string; en?: string } }>;
  expression?: string;
  dependsOn: string[];
  label: { ru: string; en?: string };
  description?: string;
  provenance: DataProvenanceKind;
  demo: boolean;
}

export interface IrBehavior {
  demo: boolean;
  note?: string;
  initialState: string;
  states: Record<
    string,
    {
      label: { ru: string; en?: string };
      signalOverrides: Record<string, number | boolean | string>;
      nodeVisibility: Record<string, boolean>;
      materialBindings: Record<string, BgdBehaviorMaterialBinding>;
      jointTargets: Record<string, number>;
    }
  >;
  transitions: Array<{
    from: string;
    event: string;
    to: string;
    guard?: string;
    effects: BgdBehaviorEffectDef[];
  }>;
  controls: Array<{
    id: string;
    kind: 'toggle' | 'button' | 'slider' | 'select' | 'reset';
    label: { ru: string; en?: string };
    signal?: string;
    event?: string;
    min?: number;
    max?: number;
    step?: number;
    options: Array<{ value: number | boolean | string; label: { ru: string; en?: string } }>;
  }>;
  telemetryTick: BgdTelemetryTickDef | null;
  scenarios: Array<{
    id: string;
    label: { ru: string; en?: string };
    description?: string;
    state?: string;
    signals: Record<string, number | boolean | string>;
    timeSec?: number;
  }>;
}

export interface IrDisplay {
  id: string;
  label?: { ru: string; en?: string };
  role: SemanticRole;
  position: Vec3;
  normal: Vec3;
  up: Vec3;
  widthMm: number;
  heightMm: number;
  resolutionPx: [number, number];
  backgroundColor: string;
  offBackgroundColor: string;
  powerSignal?: string;
  emissiveIntensity: number;
  updateHz: number;
  elements: BgdDisplayElementDef[];
}

export interface IrAssemblyInstance {
  id: string;
  label?: { ru: string; en?: string };
  definition: {
    id: string;
    revision: string;
    sha256?: string;
  };
  role: SemanticRole;
  translationMm: Vec3;
  rotationDeg: Vec3;
  typeId?: string;
  overrides: Record<string, number | boolean | string>;
  jointId?: string;
  portBindings: Array<{
    localConnectorId: string;
    targetInstanceId: string;
    targetConnectorId: string;
  }>;
}

export interface IrAssemblyMate {
  id: string;
  kind: 'fixed' | 'revolute' | 'prismatic' | 'rigid';
  parentInstanceId: string;
  parentAnchor: string;
  childInstanceId: string;
  childAnchor: string;
  axis: Vec3;
  min?: number;
  max?: number;
  value: number;
  parameter?: string;
}

export interface IrAssembly {
  instances: IrAssemblyInstance[];
  mates: IrAssemblyMate[];
  bom: BgdAssemblyBomItemDef[];
}

export interface IrConfigUiField {
  id: string;
  bind: BgdConfigUiBind;
  control: BgdConfigUiControl;
  label: { ru: string; en?: string };
  help?: { ru: string; en?: string };
  unitLabel?: string;
  required: boolean;
  readOnly: boolean;
  order: number;
  visibleWhen?: string;
  enabledWhen?: string;
  layoutHint: 'full' | 'half' | 'third';
  valueScope: 'input' | 'computed' | 'runtime' | 'selection' | 'action' | 'metric';
}

export interface IrConfigUiSection {
  id: string;
  label: { ru: string; en?: string };
  description?: { ru: string; en?: string };
  kind: 'inputs' | 'outputs' | 'runtime' | 'metadata';
  columns: 1 | 2 | 3;
  order: number;
  visibleWhen?: string;
  fields: IrConfigUiField[];
}

export interface IrConfigUiTab {
  id: string;
  label: { ru: string; en?: string };
  order: number;
  sections: IrConfigUiSection[];
}

export interface IrConfigurationUI {
  title: { ru: string; en?: string };
  defaultProfile: ConfigUiProfile;
  tabs: IrConfigUiTab[];
  sections: IrConfigUiSection[];
  allFieldIds: string[];
}

export interface BgdCanonicalIR {
  irVersion: '0.5.0';
  hash: string;
  sourceSchemaVersion: SupportedSchemaVersion;
  coordinateSystem: {
    handedness: 'right';
    upAxis: 'Z';
    lengthUnit: 'mm';
    angleUnit: 'deg';
  };
  object: BgdObjectMeta;
  activeTypeId: string | null;
  availableTypes: Array<{ id: string; name?: string; values: Record<string, number | boolean | string> }>;
  appliedOverrides: Record<string, number | boolean | string>;
  activeRepresentation: BgdRepresentationName | 'default';
  availableRepresentations: Array<BgdRepresentationName | 'default'>;
  parameters: Record<string, IrResolvedParameter>;
  parameterOrder: string[];
  constraints: IrConstraintResult[];
  profiles: Record<string, IrProfileLoop>;
  materials: Record<string, IrMaterial>;
  nodes: IrGeometryNode[]; // topologically ordered
  nodeMap: Record<string, IrGeometryNode>;
  outputs: string[];
  outputMaterialMap: Record<string, string | null>;
  connectors: IrConnector[];
  views2d: Partial<Record<BgdView2DName, IrView2D>>;
  symbols: Record<string, IrSymbol>;
  kinematics: IrKinematicJoint[];
  flows: IrFlowSpec[];
  flowsV04: IrFlowV04[];
  decals: IrDecal[];
  signals: Record<string, IrSignal>;
  behavior: IrBehavior | null;
  displays: IrDisplay[];
  assembly: IrAssembly | null;
  anchors: Record<string, IrAnchor>;
  skippedNodeIds: string[];
  sketchConstraints: IrSketchConstraintResult[];
  invalidatedAssetIds: string[];
  precision: BgdPrecisionDef | null;
  assets: BgdAssetRefDef[];
  provenance: BgdProvenanceDef | null;
  configurationUI: IrConfigurationUI | null;
  migration: MigrationReport;
}

export interface BgdCompileOptions {
  typeId?: string | null;
  overrides?: Record<string, number | boolean | string>;
  representation?: BgdRepresentationName | 'default';
}

export interface BgdCompileSuccess {
  ok: true;
  document: BgdDocument;
  ir: BgdCanonicalIR;
  diagnostics: BgdDiagnostic[];
  parseAndEvalMs: number;
}

export interface BgdCompileFailure {
  ok: false;
  diagnostics: BgdDiagnostic[];
  document?: BgdDocument;
  parseAndEvalMs: number;
}

export type BgdCompileResult = BgdCompileSuccess | BgdCompileFailure;
