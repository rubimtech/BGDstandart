import type { SupportedSchemaVersion } from './limits';

export type ScalarExpr = number | string;
export type Vec2Expr = [ScalarExpr, ScalarExpr];
export type Vec3Expr = [ScalarExpr, ScalarExpr, ScalarExpr];
export type Vec2 = [number, number];
export type Vec3 = [number, number, number];

export type DiagnosticSeverity = 'error' | 'warning' | 'info';
export type DiagnosticCategory = 'schema' | 'semantic' | 'expression' | 'migration' | 'adapter' | 'renderer';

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
  bimProperties?: BgdBimProperties;
}

export type BgdParamType = 'length' | 'angle' | 'number' | 'integer' | 'boolean';

export interface BgdParameterDef {
  type: BgdParamType;
  default?: number | boolean;
  min?: number;
  max?: number;
  expression?: string;
  label?: string;
  description?: string;
  group?: string;
  order?: number;
  displayUnit?: string;
}

export interface BgdConstraintDef {
  id: string;
  expression: string;
  message?: string;
}

export interface BgdTypeDef {
  id: string;
  name?: string;
  values: Record<string, number | boolean>;
}

export interface BgdMaterialDef {
  id?: string;
  label?: string;
  baseColor: string;
  roughness: number;
  metallic: number;
  opacity?: number;
}

export type BgdProfileHoleDef =
  | { kind: 'rect'; width: ScalarExpr; height: ScalarExpr; center?: Vec2Expr }
  | { kind: 'circle'; radius: ScalarExpr; center?: Vec2Expr; segments?: ScalarExpr }
  | { kind: 'polygon'; points: Vec2Expr[] };

export type BgdProfileDef =
  | { id?: string; kind: 'rect'; width: ScalarExpr; height: ScalarExpr; holes?: BgdProfileHoleDef[] }
  | { id?: string; kind: 'circle'; radius: ScalarExpr; segments?: ScalarExpr; holes?: BgdProfileHoleDef[] }
  | { id?: string; kind: 'polygon'; points: Vec2Expr[]; holes?: BgdProfileHoleDef[] };

export interface BgdBoxNode {
  id: string;
  op: 'box';
  label?: string;
  width: ScalarExpr;
  depth: ScalarExpr;
  height: ScalarExpr;
  material?: string;
}

export interface BgdCylinderNode {
  id: string;
  op: 'cylinder';
  label?: string;
  radius: ScalarExpr;
  height: ScalarExpr;
  radialSegments?: ScalarExpr;
  material?: string;
}

export interface BgdExtrudeNode {
  id: string;
  op: 'extrude';
  label?: string;
  profile: string;
  height: ScalarExpr;
  curveSegments?: ScalarExpr;
  material?: string;
}

export interface BgdTranslateNode {
  id: string;
  op: 'translate';
  label?: string;
  source: string;
  offset: Vec3Expr;
  material?: string;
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
}

export interface BgdLinearPatternNode {
  id: string;
  op: 'linearPattern';
  label?: string;
  source: string;
  count: ScalarExpr;
  step: Vec3Expr;
  material?: string;
}

export interface BgdBooleanNode {
  id: string;
  op: 'subtract' | 'union' | 'intersect';
  label?: string;
  target: string;
  tool: string;
  material?: string;
}

export type BgdGeometryNode =
  | BgdBoxNode
  | BgdCylinderNode
  | BgdExtrudeNode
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
  origin: Vec3Expr;
  direction: Vec3Expr;
  inwardOffset?: ScalarExpr;
}

export interface BgdRectConnectorDef {
  id: string;
  label?: string;
  domain: BgdConnectorDomain;
  shape: 'rect';
  width: ScalarExpr;
  height: ScalarExpr;
  origin: Vec3Expr;
  direction: Vec3Expr;
  up: Vec3Expr;
  inwardOffset?: ScalarExpr;
}

export type BgdConnectorDef = BgdRoundConnectorDef | BgdRectConnectorDef;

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
  jetMode?: 'coanda' | 'vertical' | 'spread';
  color?: string;
  connectorId?: string;
}

export interface BgdDecalDef {
  id: string;
  label?: string;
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
  views2d?: BgdViews2D;
  symbols?: Record<string, BgdSymbolDef>;
  kinematics?: BgdKinematicJointDef[];
  flows?: BgdFlowSpecDef[];
  decals?: BgdDecalDef[];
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
  value: number | boolean;
  source: 'default' | 'type' | 'override' | 'computed';
  expression?: string;
  dependsOn: string[];
  dependents: string[];
  min?: number;
  max?: number;
  label?: string;
  description?: string;
  group?: string;
  order?: number;
  displayUnit?: string;
}

export interface IrProfileLoop {
  kind: 'rect' | 'circle' | 'polygon';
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
}

export interface IrMaterial {
  id: string;
  label: string;
  baseColor: string;
  roughness: number;
  metallic: number;
  opacity: number;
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
      sourceExpressions: { height: ScalarExpr };
      dependsOn: string[];
    }
  | {
      id: string;
      op: 'translate';
      label?: string;
      source: string;
      offset: Vec3;
      material?: string;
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
  jetMode: 'coanda' | 'vertical' | 'spread';
  color: string;
  connectorId?: string;
}

export interface IrDecal {
  id: string;
  label?: string;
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

export interface BgdCanonicalIR {
  irVersion: '0.3.0';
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
  availableTypes: Array<{ id: string; name?: string; values: Record<string, number | boolean> }>;
  appliedOverrides: Record<string, number | boolean>;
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
  decals: IrDecal[];
  migration: MigrationReport;
}

export interface BgdCompileOptions {
  typeId?: string | null;
  overrides?: Record<string, number | boolean>;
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
