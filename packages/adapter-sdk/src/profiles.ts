import type {
  BgdCanonicalIR,
  BgdDiagnostic,
  IrConfigurationUI,
  SemanticRole,
} from '@bgd/core';

export type TargetProfileId =
  | 'web/full'
  | 'web/compact'
  | 'revit/family'
  | 'archicad/object'
  | 'freecad/mechanical'
  | 'sketchup/model'
  | 'gltf/mesh'
  | 'step/brep'
  | 'ifc/bim'
  | 'blender/mesh';

export interface TargetProfileSpec {
  id: TargetProfileId;
  version: string;
  label: string;
  targetKind: 'web' | 'bim' | 'cad' | 'exchange';
  preservesBehavior: boolean;
  preservesDisplays: 'dynamic' | 'static-label' | 'omit';
  preservesFlows: 'full' | 'metadata-only' | 'omit';
  preservesThreads: 'analytic' | 'simplified-cylinder';
  preservesClearance: boolean;
  preservesFasteners: boolean;
  omitsRoles: SemanticRole[];
  supportedUiControls: readonly string[];
  minCurveMmNote?: string;
}

export const TARGET_PROFILES: Record<TargetProfileId, TargetProfileSpec> = {
  'web/full': {
    id: 'web/full',
    version: '1.0.0',
    label: 'Web Full Runtime',
    targetKind: 'web',
    preservesBehavior: true,
    preservesDisplays: 'dynamic',
    preservesFlows: 'full',
    preservesThreads: 'simplified-cylinder',
    preservesClearance: true,
    preservesFasteners: true,
    omitsRoles: [],
    supportedUiControls: ['number', 'integer', 'slider', 'text', 'boolean', 'select', 'radio', 'typePicker', 'color', 'readOnly', 'button'],
  },
  'web/compact': {
    id: 'web/compact',
    version: '1.0.0',
    label: 'Web Compact Embed',
    targetKind: 'web',
    preservesBehavior: true,
    preservesDisplays: 'dynamic',
    preservesFlows: 'metadata-only',
    preservesThreads: 'simplified-cylinder',
    preservesClearance: false,
    preservesFasteners: false,
    omitsRoles: ['clearance', 'effect'],
    supportedUiControls: ['number', 'integer', 'slider', 'boolean', 'select', 'typePicker', 'readOnly', 'button'],
  },
  'revit/family': {
    id: 'revit/family',
    version: '1.0.0',
    label: 'Autodesk Revit Family (.rfa)',
    targetKind: 'bim',
    preservesBehavior: false,
    preservesDisplays: 'static-label',
    preservesFlows: 'metadata-only',
    preservesThreads: 'simplified-cylinder',
    preservesClearance: true,
    preservesFasteners: false,
    omitsRoles: ['effect', 'flow', 'decorative'],
    supportedUiControls: ['number', 'integer', 'text', 'boolean', 'select', 'typePicker', 'readOnly'],
    minCurveMmNote: 'Revit API short-curve tolerance depends on version/context (~0.85 mm typical guardrail; verify inside Revit).',
  },
  'archicad/object': {
    id: 'archicad/object',
    version: '1.0.0',
    label: 'Graphisoft Archicad Object (GDL)',
    targetKind: 'bim',
    preservesBehavior: false,
    preservesDisplays: 'static-label',
    preservesFlows: 'omit',
    preservesThreads: 'simplified-cylinder',
    preservesClearance: true,
    preservesFasteners: false,
    omitsRoles: ['effect', 'flow', 'decorative'],
    supportedUiControls: ['number', 'integer', 'text', 'boolean', 'select', 'typePicker', 'readOnly'],
  },
  'freecad/mechanical': {
    id: 'freecad/mechanical',
    version: '1.0.0',
    label: 'FreeCAD / Mechanical BRep',
    targetKind: 'cad',
    preservesBehavior: false,
    preservesDisplays: 'omit',
    preservesFlows: 'omit',
    preservesThreads: 'analytic',
    preservesClearance: false,
    preservesFasteners: true,
    omitsRoles: ['effect', 'flow', 'display', 'label', 'symbolic'],
    supportedUiControls: ['number', 'integer', 'text', 'boolean', 'select', 'readOnly'],
  },
  'sketchup/model': {
    id: 'sketchup/model',
    version: '1.0.0',
    label: 'SketchUp Component',
    targetKind: 'cad',
    preservesBehavior: false,
    preservesDisplays: 'static-label',
    preservesFlows: 'omit',
    preservesThreads: 'simplified-cylinder',
    preservesClearance: false,
    preservesFasteners: true,
    omitsRoles: ['effect', 'flow'],
    supportedUiControls: ['number', 'text', 'boolean', 'select', 'readOnly'],
  },
  'gltf/mesh': {
    id: 'gltf/mesh',
    version: '1.0.0',
    label: 'glTF 2.0 Interchange Mesh',
    targetKind: 'exchange',
    preservesBehavior: false,
    preservesDisplays: 'static-label',
    preservesFlows: 'omit',
    preservesThreads: 'simplified-cylinder',
    preservesClearance: false,
    preservesFasteners: true,
    omitsRoles: ['effect', 'flow', 'symbolic'],
    supportedUiControls: [],
  },
  'step/brep': {
    id: 'step/brep',
    version: '1.0.0',
    label: 'STEP AP242 Exact Solid',
    targetKind: 'exchange',
    preservesBehavior: false,
    preservesDisplays: 'omit',
    preservesFlows: 'omit',
    preservesThreads: 'analytic',
    preservesClearance: false,
    preservesFasteners: true,
    omitsRoles: ['effect', 'flow', 'display', 'label', 'symbolic'],
    supportedUiControls: [],
  },
  'ifc/bim': {
    id: 'ifc/bim',
    version: '1.0.0',
    label: 'IFC 4.3 BIM Exchange',
    targetKind: 'bim',
    preservesBehavior: false,
    preservesDisplays: 'static-label',
    preservesFlows: 'metadata-only',
    preservesThreads: 'simplified-cylinder',
    preservesClearance: true,
    preservesFasteners: false,
    omitsRoles: ['effect', 'flow', 'decorative'],
    supportedUiControls: ['number', 'integer', 'text', 'boolean', 'select', 'readOnly'],
  },
  'blender/mesh': {
    id: 'blender/mesh',
    version: '1.0.0',
    label: 'Blender Scene Mesh',
    targetKind: 'exchange',
    preservesBehavior: false,
    preservesDisplays: 'dynamic',
    preservesFlows: 'metadata-only',
    preservesThreads: 'simplified-cylinder',
    preservesClearance: false,
    preservesFasteners: true,
    omitsRoles: ['symbolic'],
    supportedUiControls: ['number', 'boolean', 'select', 'readOnly'],
  },
};

export interface TargetUiFieldProjection {
  fieldId: string;
  control: string;
  status: 'native' | 'fallback' | 'unsupported';
  mappedControl: string;
  note?: string;
}

export interface TargetProfileCompilationResult {
  sourceIrHash: string;
  profileId: TargetProfileId;
  profileVersion: string;
  compilerVersion: string;
  ok: boolean;
  preserved: string[];
  transformed: Array<{ id: string; kind: string; reason: string }>;
  omitted: Array<{ id: string; kind: string; role?: SemanticRole; reason: string }>;
  parametricLosses: string[];
  behaviorLosses: string[];
  semanticLosses: string[];
  unsupportedOperations: string[];
  criticalErrors: BgdDiagnostic[];
  warnings: BgdDiagnostic[];
  geometryChecks: Array<{ check: string; passed: boolean; note: string }>;
  uiCapabilities: TargetUiFieldProjection[];
}

export function projectUiForTarget(
  ui: IrConfigurationUI | null,
  profileId: TargetProfileId
): TargetUiFieldProjection[] {
  if (!ui) return [];
  const profile = TARGET_PROFILES[profileId];
  const supported = new Set(profile.supportedUiControls);
  const projections: TargetUiFieldProjection[] = [];

  const allSections = [
    ...ui.sections,
    ...ui.tabs.flatMap((t) => t.sections),
  ];

  for (const section of allSections) {
    for (const field of section.fields) {
      if (profile.supportedUiControls.length === 0) {
        projections.push({
          fieldId: field.id,
          control: field.control,
          status: 'unsupported',
          mappedControl: 'none',
          note: `Profile '${profileId}' does not expose interactive parameter UI.`,
        });
      } else if (supported.has(field.control)) {
        projections.push({
          fieldId: field.id,
          control: field.control,
          status: 'native',
          mappedControl: field.control,
        });
      } else if (field.control === 'slider' && supported.has('number')) {
        projections.push({
          fieldId: field.id,
          control: field.control,
          status: 'fallback',
          mappedControl: 'number',
          note: `Slider mapped to numeric input for '${profileId}'.`,
        });
      } else if (field.control === 'radio' && supported.has('select')) {
        projections.push({
          fieldId: field.id,
          control: field.control,
          status: 'fallback',
          mappedControl: 'select',
          note: `Radio mapped to dropdown select for '${profileId}'.`,
        });
      } else {
        projections.push({
          fieldId: field.id,
          control: field.control,
          status: 'unsupported',
          mappedControl: 'readOnly',
          note: `Control '${field.control}' not supported natively by '${profileId}'.`,
        });
      }
    }
  }

  return projections;
}

/**
 * Non-destructive target profile projection & loss diagnostics.
 * Never mutates the authoritative BgdCanonicalIR.
 */
export function compileTargetProfile(
  ir: BgdCanonicalIR,
  profileId: TargetProfileId,
  options?: { allowCriticalFallback?: boolean; droppedRolesOverride?: SemanticRole[] }
): TargetProfileCompilationResult {
  const profile = TARGET_PROFILES[profileId];
  const omitSet = new Set<SemanticRole>([
    ...profile.omitsRoles,
    ...(options?.droppedRolesOverride ?? []),
  ]);

  const preserved: string[] = [];
  const transformed: TargetProfileCompilationResult['transformed'] = [];
  const omitted: TargetProfileCompilationResult['omitted'] = [];
  const parametricLosses: string[] = [];
  const behaviorLosses: string[] = [];
  const semanticLosses: string[] = [];
  const unsupportedOperations: string[] = [];
  const criticalErrors: BgdDiagnostic[] = [];
  const warnings: BgdDiagnostic[] = [];
  const geometryChecks: TargetProfileCompilationResult['geometryChecks'] = [];

  // Critical role guardrail: mounting & connectorHost cannot be dropped silently
  const criticalRoles: SemanticRole[] = ['mounting', 'connectorHost'];
  for (const outId of ir.outputs) {
    const node = ir.nodeMap[outId];
    const role: SemanticRole = node?.role ?? 'physical';
    if (omitSet.has(role)) {
      if (criticalRoles.includes(role) && !options?.allowCriticalFallback) {
        criticalErrors.push({
          code: 'CRITICAL_ROLE_OMITTED',
          severity: 'error',
          category: 'adapter',
          path: `/geometry/outputs/${outId}`,
          message: `Cannot silently omit critical role '${role}' (node '${outId}') for profile '${profileId}'.`,
          nodeId: outId,
        });
      } else {
        omitted.push({ id: outId, kind: 'geometry', role, reason: `Role '${role}' excluded by profile '${profileId}'.` });
      }
    } else if (role === 'fastener' && !profile.preservesFasteners) {
      omitted.push({ id: outId, kind: 'geometry', role, reason: `Fasteners omitted in '${profileId}'.` });
    } else {
      preserved.push(`geometry:${outId}`);
    }
  }

  // Connectors preserved in BIM/CAD/Web; flagged if omitted
  for (const c of ir.connectors) {
    if (profileId === 'gltf/mesh') {
      semanticLosses.push(`Connector '${c.id}' metadata not embedded in raw glTF geometry.`);
      omitted.push({ id: c.id, kind: 'connector', reason: 'glTF mesh profile does not natively carry MEP ports.' });
    } else {
      preserved.push(`connector:${c.id}`);
    }
  }

  // Behaviors & signals
  if (ir.behavior) {
    if (profile.preservesBehavior) {
      preserved.push(`behavior:${ir.behavior.initialState}`);
    } else {
      behaviorLosses.push(
        `Declarative FSM behavior (${Object.keys(ir.behavior.states).length} states, ${ir.behavior.transitions.length} transitions) omitted in '${profileId}'; authoritative source remains intact.`
      );
      omitted.push({ id: 'behavior', kind: 'behavior', role: 'effect', reason: `Profile '${profileId}' does not execute runtime FSM.` });
    }
  }

  // Displays
  for (const d of ir.displays) {
    if (profile.preservesDisplays === 'dynamic') {
      preserved.push(`display:${d.id}`);
    } else if (profile.preservesDisplays === 'static-label') {
      transformed.push({
        id: d.id,
        kind: 'display',
        reason: `Dynamic display '${d.id}' downgraded to static label/placeholder in '${profileId}'.`,
      });
      behaviorLosses.push(`Dynamic updates on display '${d.id}' flattened to static representation for '${profileId}'.`);
    } else {
      omitted.push({ id: d.id, kind: 'display', role: 'display', reason: `Displays omitted in '${profileId}'.` });
    }
  }

  // Flows
  for (const f of ir.flowsV04) {
    if (profile.preservesFlows === 'full') {
      preserved.push(`flow:${f.id}`);
    } else if (profile.preservesFlows === 'metadata-only') {
      transformed.push({
        id: f.id,
        kind: 'flow',
        reason: `Flow '${f.id}' (${f.model.fidelity}) kept as engineering metadata only in '${profileId}'.`,
      });
      behaviorLosses.push(`Flow visualization '${f.id}' omitted from 3D geometry in '${profileId}'.`);
    } else {
      omitted.push({ id: f.id, kind: 'flow', role: 'flow', reason: `Flow visualization omitted in '${profileId}'.` });
    }
  }

  // Threads
  for (const th of ir.precision?.threads ?? []) {
    if (profile.preservesThreads === 'analytic') {
      preserved.push(`thread:${th.id}:${th.designation}`);
    } else {
      transformed.push({
        id: th.id,
        kind: 'thread',
        reason: `Analytical thread '${th.designation}' represented as simplified cylinder in '${profileId}' (source spec preserved).`,
      });
    }
  }

  // Check Revit short-curve heuristic guardrail
  if (profileId === 'revit/family') {
    let minDim = Infinity;
    for (const node of ir.nodes) {
      if (node.op === 'box') minDim = Math.min(minDim, node.width, node.depth, node.height);
      if (node.op === 'cylinder') minDim = Math.min(minDim, node.radius * 2, node.height);
    }
    const passed = minDim === Infinity || minDim >= 0.85;
    geometryChecks.push({
      check: 'revit-short-curve-guardrail',
      passed,
      note: passed
        ? `All primitive extents >= 0.85 mm (${minDim === Infinity ? 'assembly-only' : minDim.toFixed(2) + ' mm'}). ${profile.minCurveMmNote ?? ''}`
        : `Smallest primitive extent is ${minDim.toFixed(2)} mm (< 0.85 mm heuristic). Requires sanitization/verification inside Revit API.`,
    });
    if (!passed) {
      warnings.push({
        code: 'REVIT_SHORT_CURVE_RISK',
        severity: 'warning',
        category: 'adapter',
        path: '/geometry',
        message: `Primitive extent ${minDim.toFixed(2)} mm is below typical 0.85 mm Revit short-curve guardrail.`,
      });
    }
  }

  // Parametric fidelity note
  if (profileId === 'gltf/mesh' && ir.parameterOrder.length > 0) {
    parametricLosses.push('glTF mesh freezes parametric expressions at evaluated values.');
  }

  // Document unsupported status for native target exporters not yet executed
  if (profileId === 'step/brep' || profileId === 'freecad/mechanical') {
    geometryChecks.push({
      check: 'native-brep-availability',
      passed: false,
      note: 'Native BRep kernel (FreeCAD/CadQuery) is planned for Stage 04 and not executed in Stage 02.5.',
    });
  }

  const uiCapabilities = projectUiForTarget(ir.configurationUI, profileId);

  return {
    sourceIrHash: ir.hash,
    profileId,
    profileVersion: profile.version,
    compilerVersion: '0.4.0',
    ok: criticalErrors.length === 0,
    preserved,
    transformed,
    omitted,
    parametricLosses,
    behaviorLosses,
    semanticLosses,
    unsupportedOperations,
    criticalErrors,
    warnings,
    geometryChecks,
    uiCapabilities,
  };
}
