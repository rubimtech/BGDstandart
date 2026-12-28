import {
  evaluateBooleanExpression,
  evaluateExprValue,
  evaluateNumericScalar,
  ExpressionError,
  extractExpressionDependencies,
  parseExpression,
  type ExprValue,
} from './expression';
import { normalizeNumber } from './hash';
import { BGD_LIMITS } from './limits';
import type {
  BgdDiagnostic,
  BgdDocument,
  IrBehavior,
  IrDisplay,
  IrSignal,
  LocalizedText,
  ScalarExpr,
  Vec3,
} from './types';

const SAFE_SVG_PATH_RE = /^[MmLlHhVvCcSsQqTtAaZz0-9eE.,+\-\s]+$/;

export function normalizeLocalizedText(raw: LocalizedText | undefined, fallback: string): { ru: string; en?: string } {
  if (!raw) return { ru: fallback };
  if (typeof raw === 'string') return { ru: raw };
  return { ru: raw.ru, ...(raw.en ? { en: raw.en } : {}) };
}

function evalNum(
  expr: ScalarExpr,
  env: Record<string, ExprValue>,
  path: string,
  diagnostics: BgdDiagnostic[]
): number | null {
  try {
    const val = normalizeNumber(evaluateNumericScalar(expr, env));
    if (!Number.isFinite(val)) {
      diagnostics.push({
        code: 'NON_FINITE_VALUE',
        severity: 'error',
        category: 'expression',
        path,
        message: `Expression evaluated to non-finite value at ${path}`,
      });
      return null;
    }
    return val;
  } catch (err) {
    const e = err instanceof ExpressionError ? err : new ExpressionError('EXPR_ERROR', String(err));
    diagnostics.push({ code: e.code, severity: 'error', category: 'expression', path, message: e.message });
    return null;
  }
}

function evalVec3(
  raw: [ScalarExpr, ScalarExpr, ScalarExpr],
  env: Record<string, ExprValue>,
  path: string,
  diagnostics: BgdDiagnostic[]
): Vec3 | null {
  const x = evalNum(raw[0], env, `${path}/0`, diagnostics);
  const y = evalNum(raw[1], env, `${path}/1`, diagnostics);
  const z = evalNum(raw[2], env, `${path}/2`, diagnostics);
  if (x === null || y === null || z === null) return null;
  return [x, y, z];
}

function normalizeVec3(v: Vec3): { normalized: Vec3; length: number } {
  const len = Math.hypot(v[0], v[1], v[2]);
  if (len < 1e-9) return { normalized: [0, 0, 1], length: 0 };
  return {
    normalized: [normalizeNumber(v[0] / len), normalizeNumber(v[1] / len), normalizeNumber(v[2] / len)],
    length: len,
  };
}

function validateConditionExpr(
  expr: string | undefined,
  knownIdentifiers: Set<string>,
  path: string,
  diagnostics: BgdDiagnostic[]
): void {
  if (!expr) return;
  try {
    const ast = parseExpression(expr);
    const deps = extractExpressionDependencies(ast);
    for (const d of deps) {
      if (!knownIdentifiers.has(d)) {
        diagnostics.push({
          code: 'UNKNOWN_SIGNAL_OR_PARAM_REF',
          severity: 'error',
          category: 'expression',
          path,
          message: `Condition '${expr}' references unknown identifier '${d}'`,
        });
      }
    }
  } catch (err) {
    const e = err instanceof ExpressionError ? err : new ExpressionError('EXPR_ERROR', String(err));
    diagnostics.push({ code: e.code, severity: 'error', category: 'expression', path, message: e.message });
  }
}

export function resolveSignalsBehaviorDisplays(
  doc: BgdDocument,
  paramEnv: Record<string, ExprValue>,
  validNodeIds: Set<string>,
  validMaterialIds: Set<string>,
  validJointIds: Set<string>,
  diagnostics: BgdDiagnostic[]
): {
  signals: Record<string, IrSignal>;
  behavior: IrBehavior | null;
  displays: IrDisplay[];
} {
  // 1. Signals
  const signals: Record<string, IrSignal> = {};
  const rawSignals = doc.signals ?? {};
  const signalIds = Object.keys(rawSignals);
  if (signalIds.length > BGD_LIMITS.maxSignals) {
    diagnostics.push({
      code: 'LIMIT_EXCEEDED',
      severity: 'error',
      category: 'semantic',
      path: '/signals',
      message: `Too many signals (${signalIds.length} > ${BGD_LIMITS.maxSignals})`,
    });
  }

  const combinedEnv: Record<string, ExprValue> = { ...paramEnv };
  const signalEvalOrder: string[] = [];
  const signalDeps = new Map<string, string[]>();

  for (const id of signalIds) {
    const def = rawSignals[id];
    if (def.default === undefined && def.expression === undefined) {
      diagnostics.push({
        code: 'SIGNAL_MISSING_VALUE',
        severity: 'error',
        category: 'semantic',
        path: `/signals/${id}`,
        message: `Signal '${id}' must define either 'default' or 'expression'`,
      });
      continue;
    }
    if (def.default !== undefined && def.expression !== undefined) {
      diagnostics.push({
        code: 'SIGNAL_CONFLICT',
        severity: 'error',
        category: 'semantic',
        path: `/signals/${id}`,
        message: `Signal '${id}' cannot specify both 'default' and 'expression'`,
      });
      continue;
    }
    if (def.min !== undefined && def.max !== undefined && def.min > def.max) {
      diagnostics.push({
        code: 'INVALID_SIGNAL_BOUNDS',
        severity: 'error',
        category: 'semantic',
        path: `/signals/${id}`,
        message: `Signal '${id}' min (${def.min}) cannot exceed max (${def.max})`,
      });
    }
    let deps: string[] = [];
    if (def.expression) {
      try {
        const ast = parseExpression(def.expression);
        deps = extractExpressionDependencies(ast);
      } catch (err) {
        const e = err instanceof ExpressionError ? err : new ExpressionError('EXPR_ERROR', String(err));
        diagnostics.push({
          code: e.code,
          severity: 'error',
          category: 'expression',
          path: `/signals/${id}/expression`,
          message: e.message,
        });
      }
    }
    signalDeps.set(id, deps);
    signalEvalOrder.push(id);
  }

  // Topo-sort derived signals
  const visited = new Map<string, 0 | 1 | 2>();
  const sortedSignalIds: string[] = [];
  const visitSig = (id: string): boolean => {
    const st = visited.get(id) ?? 0;
    if (st === 2) return true;
    if (st === 1) {
      diagnostics.push({
        code: 'SIGNAL_CYCLE',
        severity: 'error',
        category: 'semantic',
        path: `/signals/${id}`,
        message: `Circular dependency detected in derived signal '${id}'`,
      });
      return false;
    }
    visited.set(id, 1);
    for (const dep of signalDeps.get(id) ?? []) {
      if (signalDeps.has(dep) && !visitSig(dep)) return false;
    }
    visited.set(id, 2);
    sortedSignalIds.push(id);
    return true;
  };
  for (const id of signalEvalOrder) {
    visitSig(id);
  }

  for (const id of sortedSignalIds) {
    const def = rawSignals[id];
    const deps = signalDeps.get(id) ?? [];
    for (const dep of deps) {
      if (!(dep in paramEnv) && !(dep in rawSignals)) {
        diagnostics.push({
          code: 'UNKNOWN_SIGNAL_REF',
          severity: 'error',
          category: 'semantic',
          path: `/signals/${id}/expression`,
          message: `Derived signal '${id}' references unknown identifier '${dep}'`,
        });
      }
    }
    let defaultVal: ExprValue =
      def.default !== undefined
        ? def.default
        : def.type === 'boolean'
          ? false
          : def.type === 'number'
            ? 0
            : '';

    if (def.expression) {
      try {
        defaultVal = evaluateExprValue(def.expression, combinedEnv);
      } catch (err) {
        const e = err instanceof ExpressionError ? err : new ExpressionError('EXPR_ERROR', String(err));
        diagnostics.push({
          code: e.code,
          severity: 'error',
          category: 'expression',
          path: `/signals/${id}/expression`,
          message: e.message,
        });
      }
    } else if (def.type === 'number' && typeof defaultVal === 'number') {
      if (def.min !== undefined && defaultVal < def.min) {
        diagnostics.push({
          code: 'SIGNAL_OUT_OF_RANGE',
          severity: 'error',
          category: 'semantic',
          path: `/signals/${id}/default`,
          message: `Signal '${id}' default (${defaultVal}) is below min (${def.min})`,
        });
      }
      if (def.max !== undefined && defaultVal > def.max) {
        diagnostics.push({
          code: 'SIGNAL_OUT_OF_RANGE',
          severity: 'error',
          category: 'semantic',
          path: `/signals/${id}/default`,
          message: `Signal '${id}' default (${defaultVal}) exceeds max (${def.max})`,
        });
      }
    }

    combinedEnv[id] = defaultVal;
    signals[id] = {
      id,
      type: def.type,
      defaultValue: defaultVal,
      ...(def.unit ? { unit: def.unit } : {}),
      ...(def.min !== undefined ? { min: def.min } : {}),
      ...(def.max !== undefined ? { max: def.max } : {}),
      ...(def.step !== undefined ? { step: def.step } : {}),
      options: (def.options ?? []).map((opt) => ({
        value: opt.value,
        label: normalizeLocalizedText(opt.label, String(opt.value)),
      })),
      ...(def.expression ? { expression: def.expression } : {}),
      dependsOn: deps,
      label: normalizeLocalizedText(def.label, id),
      ...(def.description
        ? { description: typeof def.description === 'string' ? def.description : def.description.ru }
        : {}),
      provenance: def.provenance ?? (def.expression ? 'calculated' : 'source-derived'),
      demo: Boolean(def.demo),
    };
  }

  const knownIds = new Set<string>([...Object.keys(paramEnv), ...Object.keys(signals), 'state']);

  // 2. Behavior FSM
  let behavior: IrBehavior | null = null;
  if (doc.behavior) {
    const rawB = doc.behavior;
    const stateIds = Object.keys(rawB.states);
    if (stateIds.length > BGD_LIMITS.maxBehaviorStates) {
      diagnostics.push({
        code: 'LIMIT_EXCEEDED',
        severity: 'error',
        category: 'semantic',
        path: '/behavior/states',
        message: `Too many behavior states (${stateIds.length} > ${BGD_LIMITS.maxBehaviorStates})`,
      });
    }
    if (!rawB.states[rawB.initialState]) {
      diagnostics.push({
        code: 'UNKNOWN_BEHAVIOR_STATE',
        severity: 'error',
        category: 'semantic',
        path: '/behavior/initialState',
        message: `Initial behavior state '${rawB.initialState}' does not exist in states`,
      });
    }

    const resolvedStates: IrBehavior['states'] = {};
    for (const stId of stateIds) {
      const st = rawB.states[stId];
      for (const sigId of Object.keys(st.signalOverrides ?? {})) {
        if (!signals[sigId]) {
          diagnostics.push({
            code: 'UNKNOWN_SIGNAL_REF',
            severity: 'error',
            category: 'semantic',
            path: `/behavior/states/${stId}/signalOverrides/${sigId}`,
            message: `State '${stId}' overrides unknown signal '${sigId}'`,
          });
        }
      }
      for (const nId of Object.keys(st.nodeVisibility ?? {})) {
        if (!validNodeIds.has(nId)) {
          diagnostics.push({
            code: 'UNKNOWN_BEHAVIOR_NODE',
            severity: 'warning',
            category: 'semantic',
            path: `/behavior/states/${stId}/nodeVisibility/${nId}`,
            message: `State '${stId}' references unknown geometry node '${nId}'`,
          });
        }
      }
      for (const matId of Object.keys(st.materialBindings ?? {})) {
        if (!validMaterialIds.has(matId)) {
          diagnostics.push({
            code: 'UNKNOWN_BEHAVIOR_MATERIAL',
            severity: 'warning',
            category: 'semantic',
            path: `/behavior/states/${stId}/materialBindings/${matId}`,
            message: `State '${stId}' references unknown material '${matId}'`,
          });
        }
      }
      for (const jId of Object.keys(st.jointTargets ?? {})) {
        if (!validJointIds.has(jId)) {
          diagnostics.push({
            code: 'UNKNOWN_BEHAVIOR_JOINT',
            severity: 'warning',
            category: 'semantic',
            path: `/behavior/states/${stId}/jointTargets/${jId}`,
            message: `State '${stId}' references unknown kinematic joint '${jId}'`,
          });
        }
      }
      resolvedStates[stId] = {
        label: normalizeLocalizedText(st.label, stId),
        signalOverrides: { ...(st.signalOverrides ?? {}) },
        nodeVisibility: { ...(st.nodeVisibility ?? {}) },
        materialBindings: { ...(st.materialBindings ?? {}) },
        jointTargets: { ...(st.jointTargets ?? {}) },
      };
    }

    const transitions = rawB.transitions ?? [];
    if (transitions.length > BGD_LIMITS.maxBehaviorTransitions) {
      diagnostics.push({
        code: 'LIMIT_EXCEEDED',
        severity: 'error',
        category: 'semantic',
        path: '/behavior/transitions',
        message: `Too many behavior transitions (${transitions.length} > ${BGD_LIMITS.maxBehaviorTransitions})`,
      });
    }

    const resolvedTransitions: IrBehavior['transitions'] = [];
    const envWithState: Record<string, ExprValue> = { ...combinedEnv, state: rawB.initialState };
    for (let i = 0; i < transitions.length; i += 1) {
      const tr = transitions[i];
      const tPath = `/behavior/transitions/${i}`;
      if (tr.from !== '*' && !rawB.states[tr.from]) {
        diagnostics.push({
          code: 'UNKNOWN_BEHAVIOR_STATE',
          severity: 'error',
          category: 'semantic',
          path: `${tPath}/from`,
          message: `Transition source state '${tr.from}' does not exist`,
        });
      }
      if (!rawB.states[tr.to]) {
        diagnostics.push({
          code: 'UNKNOWN_BEHAVIOR_STATE',
          severity: 'error',
          category: 'semantic',
          path: `${tPath}/to`,
          message: `Transition target state '${tr.to}' does not exist`,
        });
      }
      if (tr.guard) {
        validateConditionExpr(tr.guard, knownIds, `${tPath}/guard`, diagnostics);
        try {
          evaluateBooleanExpression(tr.guard, envWithState);
        } catch (err) {
          const e = err instanceof ExpressionError ? err : new ExpressionError('EXPR_ERROR', String(err));
          diagnostics.push({ code: e.code, severity: 'error', category: 'expression', path: `${tPath}/guard`, message: e.message });
        }
      }
      for (let j = 0; j < (tr.effects ?? []).length; j += 1) {
        const ef = tr.effects![j];
        if (ef.kind === 'setSignal' && !signals[ef.signal]) {
          diagnostics.push({
            code: 'UNKNOWN_SIGNAL_REF',
            severity: 'error',
            category: 'semantic',
            path: `${tPath}/effects/${j}/signal`,
            message: `Transition effect targets unknown signal '${ef.signal}'`,
          });
        }
        if (ef.kind === 'setJoint' && !validJointIds.has(ef.jointId)) {
          diagnostics.push({
            code: 'UNKNOWN_BEHAVIOR_JOINT',
            severity: 'warning',
            category: 'semantic',
            path: `${tPath}/effects/${j}/jointId`,
            message: `Transition effect targets unknown joint '${ef.jointId}'`,
          });
        }
      }
      resolvedTransitions.push({
        from: tr.from,
        event: tr.event,
        to: tr.to,
        ...(tr.guard ? { guard: tr.guard } : {}),
        effects: [...(tr.effects ?? [])],
      });
    }

    const controls = rawB.controls ?? [];
    if (controls.length > BGD_LIMITS.maxBehaviorControls) {
      diagnostics.push({
        code: 'LIMIT_EXCEEDED',
        severity: 'error',
        category: 'semantic',
        path: '/behavior/controls',
        message: `Too many behavior controls (${controls.length} > ${BGD_LIMITS.maxBehaviorControls})`,
      });
    }
    const resolvedControls: IrBehavior['controls'] = controls.map((c, idx) => {
      if (c.signal && !signals[c.signal]) {
        diagnostics.push({
          code: 'UNKNOWN_SIGNAL_REF',
          severity: 'error',
          category: 'semantic',
          path: `/behavior/controls/${idx}/signal`,
          message: `Behavior control '${c.id}' binds unknown signal '${c.signal}'`,
        });
      }
      return {
        id: c.id,
        kind: c.kind,
        label: normalizeLocalizedText(c.label, c.id),
        ...(c.signal ? { signal: c.signal } : {}),
        ...(c.event ? { event: c.event } : {}),
        ...(c.min !== undefined ? { min: c.min } : {}),
        ...(c.max !== undefined ? { max: c.max } : {}),
        ...(c.step !== undefined ? { step: c.step } : {}),
        options: (c.options ?? []).map((opt) => ({
          value: opt.value,
          label: normalizeLocalizedText(opt.label, String(opt.value)),
        })),
      };
    });

    if (rawB.telemetryTick) {
      for (let i = 0; i < rawB.telemetryTick.channels.length; i += 1) {
        const ch = rawB.telemetryTick.channels[i];
        if (!signals[ch.signal]) {
          diagnostics.push({
            code: 'UNKNOWN_SIGNAL_REF',
            severity: 'error',
            category: 'semantic',
            path: `/behavior/telemetryTick/channels/${i}/signal`,
            message: `Telemetry channel references unknown signal '${ch.signal}'`,
          });
        }
      }
    }

    const scenarios = (rawB.scenarios ?? []).map((sc, idx) => {
      if (sc.state && !rawB.states[sc.state]) {
        diagnostics.push({
          code: 'UNKNOWN_BEHAVIOR_STATE',
          severity: 'error',
          category: 'semantic',
          path: `/behavior/scenarios/${idx}/state`,
          message: `Scenario '${sc.id}' references unknown state '${sc.state}'`,
        });
      }
      for (const sigId of Object.keys(sc.signals ?? {})) {
        if (!signals[sigId]) {
          diagnostics.push({
            code: 'UNKNOWN_SIGNAL_REF',
            severity: 'error',
            category: 'semantic',
            path: `/behavior/scenarios/${idx}/signals/${sigId}`,
            message: `Scenario '${sc.id}' references unknown signal '${sigId}'`,
          });
        }
      }
      return {
        id: sc.id,
        label: normalizeLocalizedText(sc.label, sc.id),
        ...(sc.description
          ? { description: typeof sc.description === 'string' ? sc.description : sc.description.ru }
          : {}),
        ...(sc.state ? { state: sc.state } : {}),
        signals: { ...(sc.signals ?? {}) },
        ...(sc.timeSec !== undefined ? { timeSec: sc.timeSec } : {}),
      };
    });

    behavior = {
      demo: Boolean(rawB.demo),
      ...(rawB.note ? { note: rawB.note } : {}),
      initialState: rawB.initialState,
      states: resolvedStates,
      transitions: resolvedTransitions,
      controls: resolvedControls,
      telemetryTick: rawB.telemetryTick ?? null,
      scenarios,
    };
  }

  // 3. Vector Displays
  const displays: IrDisplay[] = [];
  const rawDisplays = doc.displays ?? [];
  if (rawDisplays.length > BGD_LIMITS.maxDisplays) {
    diagnostics.push({
      code: 'LIMIT_EXCEEDED',
      severity: 'error',
      category: 'semantic',
      path: '/displays',
      message: `Too many displays (${rawDisplays.length} > ${BGD_LIMITS.maxDisplays})`,
    });
  }
  const seenDisplayIds = new Set<string>();
  for (let i = 0; i < rawDisplays.length; i += 1) {
    const d = rawDisplays[i];
    const dPath = `/displays/${i}`;
    if (seenDisplayIds.has(d.id)) {
      diagnostics.push({
        code: 'DUPLICATE_DISPLAY_ID',
        severity: 'error',
        category: 'semantic',
        path: `${dPath}/id`,
        message: `Duplicate display ID '${d.id}'`,
      });
      continue;
    }
    seenDisplayIds.add(d.id);

    if (d.powerSignal && !signals[d.powerSignal]) {
      diagnostics.push({
        code: 'UNKNOWN_SIGNAL_REF',
        severity: 'error',
        category: 'semantic',
        path: `${dPath}/powerSignal`,
        message: `Display '${d.id}' powerSignal '${d.powerSignal}' does not exist`,
      });
    }
    if (d.elements.length > BGD_LIMITS.maxDisplayElements) {
      diagnostics.push({
        code: 'LIMIT_EXCEEDED',
        severity: 'error',
        category: 'semantic',
        path: `${dPath}/elements`,
        message: `Display '${d.id}' has too many elements (${d.elements.length} > ${BGD_LIMITS.maxDisplayElements})`,
      });
    }

    const pos = evalVec3(d.position, paramEnv, `${dPath}/position`, diagnostics);
    const normRaw = evalVec3(d.normal, paramEnv, `${dPath}/normal`, diagnostics);
    const upRaw = evalVec3(d.up, paramEnv, `${dPath}/up`, diagnostics);
    const widthMm = evalNum(d.widthMm, paramEnv, `${dPath}/widthMm`, diagnostics);
    const heightMm = evalNum(d.heightMm, paramEnv, `${dPath}/heightMm`, diagnostics);
    if (!pos || !normRaw || !upRaw || widthMm === null || heightMm === null) continue;
    if (widthMm <= 0 || heightMm <= 0) {
      diagnostics.push({
        code: 'INVALID_DISPLAY_SIZE',
        severity: 'error',
        category: 'semantic',
        path: dPath,
        message: `Display '${d.id}' widthMm and heightMm must be positive`,
      });
      continue;
    }

    const normalN = normalizeVec3(normRaw);
    const upN = normalizeVec3(upRaw);

    for (let j = 0; j < d.elements.length; j += 1) {
      const el = d.elements[j];
      const ePath = `${dPath}/elements/${j}`;
      if (el.kind === 'path' && !SAFE_SVG_PATH_RE.test(el.d)) {
        diagnostics.push({
          code: 'UNSAFE_SVG_PATH',
          severity: 'error',
          category: 'semantic',
          path: `${ePath}/d`,
          message: `Display path element '${el.id}' contains disallowed SVG path characters`,
        });
      }
      if ('bind' in el && el.bind && !signals[el.bind] && !(el.bind in paramEnv)) {
        diagnostics.push({
          code: 'UNKNOWN_SIGNAL_REF',
          severity: 'error',
          category: 'semantic',
          path: `${ePath}/bind`,
          message: `Display element '${el.id}' binds unknown signal/parameter '${el.bind}'`,
        });
      }
      if ('visibleWhen' in el && el.visibleWhen) {
        validateConditionExpr(el.visibleWhen, knownIds, `${ePath}/visibleWhen`, diagnostics);
      }
      if ('activeWhen' in el && el.activeWhen) {
        validateConditionExpr(el.activeWhen, knownIds, `${ePath}/activeWhen`, diagnostics);
      }
    }

    displays.push({
      id: d.id,
      ...(d.label ? { label: normalizeLocalizedText(d.label, d.id) } : {}),
      role: d.role ?? 'display',
      position: pos,
      normal: normalN.normalized,
      up: upN.normalized,
      widthMm,
      heightMm,
      resolutionPx: [d.resolutionPx[0], d.resolutionPx[1]],
      backgroundColor: d.backgroundColor ?? '#141518',
      offBackgroundColor: d.offBackgroundColor ?? '#23252a',
      ...(d.powerSignal ? { powerSignal: d.powerSignal } : {}),
      emissiveIntensity: d.emissiveIntensity ?? 0.5,
      updateHz: d.updateHz ?? 4,
      elements: JSON.parse(JSON.stringify(d.elements)),
    });
  }

  return { signals, behavior, displays };
}
