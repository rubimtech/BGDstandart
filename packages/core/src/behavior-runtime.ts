import { evaluateBooleanExpression, evaluateExprValue, type ExprValue } from './expression';
import { BGD_LIMITS } from './limits';
import type { BgdCanonicalIR, BgdDisplayElementDef, IrDisplay } from './types';

export interface BehaviorRuntimeState {
  state: string;
  signals: Record<string, ExprValue>;
  jointTargets: Record<string, number>;
  nodeVisibility: Record<string, boolean>;
  materialOverrides: Record<
    string,
    { baseColor?: string; emissive?: string; emissiveIntensity?: number; opacity?: number }
  >;
  elapsedSec: number;
  stepCount: number;
  lastEvent: string | null;
}

/** Deterministic Mulberry32 PRNG — never uses Math.random(). */
function seededUnitFloat(seed: number, stepIndex: number): number {
  let t = (Math.trunc(seed) + Math.trunc(stepIndex) * 0x6d2b79f5) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function buildEvalEnv(ir: BgdCanonicalIR, stateName: string, signals: Record<string, ExprValue>): Record<string, ExprValue> {
  const env: Record<string, ExprValue> = {};
  for (const [k, p] of Object.entries(ir.parameters)) {
    env[k] = p.value;
  }
  for (const [k, v] of Object.entries(signals)) {
    env[k] = v;
  }
  env.state = stateName;
  return env;
}

function recomputeDerivedSignals(
  ir: BgdCanonicalIR,
  stateName: string,
  signals: Record<string, ExprValue>
): Record<string, ExprValue> {
  const out: Record<string, ExprValue> = { ...signals };
  const derived = Object.values(ir.signals).filter((s) => Boolean(s.expression));
  // Up to 4 passes for simple derived chains; guaranteed bounded.
  for (let pass = 0; pass < 4 && derived.length > 0; pass += 1) {
    let changed = false;
    const env = buildEvalEnv(ir, stateName, out);
    for (const sig of derived) {
      if (!sig.expression) continue;
      try {
        const val = evaluateExprValue(sig.expression, env);
        if (out[sig.id] !== val) {
          out[sig.id] = val;
          env[sig.id] = val;
          changed = true;
        }
      } catch {
        // Keep previous value on evaluation error
      }
    }
    if (!changed) break;
  }
  return out;
}

function applyStateSnapshot(ir: BgdCanonicalIR, prev: BehaviorRuntimeState, nextState: string): BehaviorRuntimeState {
  const stDef = ir.behavior?.states[nextState];
  const signals = { ...prev.signals };
  const jointTargets = { ...prev.jointTargets };
  const nodeVisibility: Record<string, boolean> = {};
  const materialOverrides: BehaviorRuntimeState['materialOverrides'] = {};

  if (stDef) {
    for (const [sigId, val] of Object.entries(stDef.signalOverrides)) {
      if (sigId in ir.signals) {
        signals[sigId] = val;
      }
    }
    for (const [nId, vis] of Object.entries(stDef.nodeVisibility)) {
      nodeVisibility[nId] = vis;
    }
    for (const [mId, binding] of Object.entries(stDef.materialBindings)) {
      materialOverrides[mId] = { ...binding };
    }
    for (const [jId, target] of Object.entries(stDef.jointTargets)) {
      jointTargets[jId] = target;
    }
  }

  return {
    ...prev,
    state: nextState,
    signals: recomputeDerivedSignals(ir, nextState, signals),
    jointTargets,
    nodeVisibility,
    materialOverrides,
  };
}

export function createBehaviorRuntimeState(ir: BgdCanonicalIR): BehaviorRuntimeState {
  const signals: Record<string, ExprValue> = {};
  for (const [id, sig] of Object.entries(ir.signals)) {
    signals[id] = sig.defaultValue;
  }
  const jointTargets: Record<string, number> = {};
  for (const j of ir.kinematics) {
    jointTargets[j.id] = j.kind === 'revolute' ? j.valueDeg : j.valueMm;
  }

  const initialState = ir.behavior?.initialState ?? 'default';
  const base: BehaviorRuntimeState = {
    state: initialState,
    signals,
    jointTargets,
    nodeVisibility: {},
    materialOverrides: {},
    elapsedSec: 0,
    stepCount: 0,
    lastEvent: null,
  };
  return ir.behavior ? applyStateSnapshot(ir, base, initialState) : base;
}

export function dispatchBehaviorEvent(
  ir: BgdCanonicalIR,
  current: BehaviorRuntimeState,
  event: string
): BehaviorRuntimeState {
  if (!ir.behavior) return current;
  const env = buildEvalEnv(ir, current.state, current.signals);

  let nextState: BehaviorRuntimeState = current;
  let fired = 0;
  for (const tr of ir.behavior.transitions) {
    if (fired >= BGD_LIMITS.maxBehaviorTransitionsPerStep) break;
    if (tr.event !== event) continue;
    if (tr.from !== '*' && tr.from !== current.state) continue;
    if (tr.guard) {
      try {
        if (!evaluateBooleanExpression(tr.guard, env)) continue;
      } catch {
        continue;
      }
    }
    nextState = applyStateSnapshot(ir, current, tr.to);
    const updatedSignals = { ...nextState.signals };
    const updatedJoints = { ...nextState.jointTargets };
    for (const ef of tr.effects) {
      if (ef.kind === 'setSignal' && ef.signal in ir.signals) {
        updatedSignals[ef.signal] = ef.value;
      } else if (ef.kind === 'setJoint') {
        updatedJoints[ef.jointId] = ef.value;
      }
    }
    nextState = {
      ...nextState,
      signals: recomputeDerivedSignals(ir, nextState.state, updatedSignals),
      jointTargets: updatedJoints,
      lastEvent: event,
      stepCount: current.stepCount + 1,
    };
    fired += 1;
    break;
  }
  return nextState;
}

export function setBehaviorSignal(
  ir: BgdCanonicalIR,
  current: BehaviorRuntimeState,
  signalId: string,
  value: ExprValue
): BehaviorRuntimeState {
  const def = ir.signals[signalId];
  if (!def || def.expression) return current;

  let coerced: ExprValue = value;
  if (def.type === 'boolean') {
    if (typeof value !== 'boolean') return current;
  } else if (def.type === 'number') {
    if (typeof value !== 'number' || !Number.isFinite(value)) return current;
    let clamped = value;
    if (def.min !== undefined && clamped < def.min) clamped = def.min;
    if (def.max !== undefined && clamped > def.max) clamped = def.max;
    coerced = clamped;
  } else if (def.type === 'enum') {
    if (def.options.length > 0 && !def.options.some((o) => o.value === value)) return current;
  }

  const nextSignals = recomputeDerivedSignals(ir, current.state, {
    ...current.signals,
    [signalId]: coerced,
  });

  return {
    ...current,
    signals: nextSignals,
    stepCount: current.stepCount + 1,
  };
}

export function applyBehaviorScenario(
  ir: BgdCanonicalIR,
  current: BehaviorRuntimeState,
  scenarioId: string
): BehaviorRuntimeState {
  const scenario = ir.behavior?.scenarios.find((s) => s.id === scenarioId);
  if (!scenario) return current;
  let next = scenario.state ? applyStateSnapshot(ir, current, scenario.state) : { ...current };
  const mergedSignals = { ...next.signals };
  for (const [k, v] of Object.entries(scenario.signals)) {
    if (k in ir.signals) mergedSignals[k] = v;
  }
  next = {
    ...next,
    signals: recomputeDerivedSignals(ir, next.state, mergedSignals),
    elapsedSec: scenario.timeSec ?? next.elapsedSec,
    lastEvent: `scenario:${scenarioId}`,
    stepCount: current.stepCount + 1,
  };
  if (scenario.timeSec !== undefined) {
    next = applyTelemetryAtTime(ir, next, scenario.timeSec);
  }
  return next;
}

function applyTelemetryAtTime(
  ir: BgdCanonicalIR,
  state: BehaviorRuntimeState,
  elapsedSec: number
): BehaviorRuntimeState {
  const tick = ir.behavior?.telemetryTick;
  if (!tick) return state;
  if (tick.activeStates && tick.activeStates.length > 0 && !tick.activeStates.includes(state.state)) {
    return state;
  }
  const bucket = Math.floor(Math.max(0, elapsedSec) / Math.max(0.1, tick.periodSec));
  const nextSignals = { ...state.signals };
  for (let i = 0; i < tick.channels.length; i += 1) {
    const ch = tick.channels[i];
    if (!(ch.signal in ir.signals)) continue;
    // Combine deterministic pseudo-random step with smooth phase offset
    const rnd = seededUnitFloat(tick.seed + i * 97, bucket) * 2 - 1;
    const wave = Math.sin((bucket * 0.9) + (ch.phase ?? i * 1.1));
    const raw = ch.base + (rnd * 0.65 + wave * 0.35) * ch.amplitude;
    const factor = 10 ** ch.decimals;
    nextSignals[ch.signal] = Math.round(raw * factor) / factor;
  }
  return {
    ...state,
    elapsedSec,
    signals: recomputeDerivedSignals(ir, state.state, nextSignals),
  };
}

export function advanceBehaviorTime(
  ir: BgdCanonicalIR,
  current: BehaviorRuntimeState,
  elapsedSec: number
): BehaviorRuntimeState {
  const safeTime = Number.isFinite(elapsedSec) && elapsedSec >= 0 ? elapsedSec : current.elapsedSec;
  return applyTelemetryAtTime(ir, { ...current, elapsedSec: safeTime }, safeTime);
}

export function resetBehaviorState(ir: BgdCanonicalIR): BehaviorRuntimeState {
  return createBehaviorRuntimeState(ir);
}

export interface EvaluatedDisplayElement {
  element: BgdDisplayElementDef;
  visible: boolean;
  active: boolean;
  colorOverride?: string;
  formattedValue?: string;
  numericValue?: number;
}

export interface EvaluatedDisplayViewModel {
  displayId: string;
  powered: boolean;
  backgroundColor: string;
  widthMm: number;
  heightMm: number;
  resolutionPx: [number, number];
  elements: EvaluatedDisplayElement[];
  signature: string;
}

export function evaluateDisplayViewModel(
  ir: BgdCanonicalIR,
  display: IrDisplay,
  runtime: BehaviorRuntimeState
): EvaluatedDisplayViewModel {
  const env = buildEvalEnv(ir, runtime.state, runtime.signals);
  const powered = display.powerSignal ? Boolean(runtime.signals[display.powerSignal]) : true;
  const bg = powered ? display.backgroundColor : display.offBackgroundColor;

  const elements: EvaluatedDisplayElement[] = [];
  if (powered) {
    for (const el of display.elements) {
      let visible = true;
      if ('visibleWhen' in el && el.visibleWhen) {
        try {
          visible = evaluateBooleanExpression(el.visibleWhen, env);
        } catch {
          visible = false;
        }
      }
      if (!visible) continue;

      let active = false;
      if ('activeWhen' in el && el.activeWhen) {
        try {
          active = evaluateBooleanExpression(el.activeWhen, env);
        } catch {
          active = false;
        }
      }

      let formattedValue: string | undefined;
      let numericValue: number | undefined;
      if ('bind' in el && el.bind && el.bind in env) {
        const raw = env[el.bind];
        if (typeof raw === 'number') {
          numericValue = raw;
          const prec = 'precision' in el && el.precision !== undefined ? el.precision : 0;
          if (el.kind === 'sevenSegment') {
            const totalChars = el.digits + (prec > 0 ? 1 : 0);
            const str = raw.toFixed(prec);
            formattedValue = el.leadingZeros ? str.padStart(totalChars, '0') : str.padStart(totalChars, ' ');
          } else {
            formattedValue = `${el.kind === 'text' ? el.prefix ?? '' : ''}${raw.toFixed(prec)}${el.kind === 'text' ? el.suffix ?? '' : ''}`;
          }
        } else {
          formattedValue = `${el.kind === 'text' ? el.prefix ?? '' : ''}${String(raw)}${el.kind === 'text' ? el.suffix ?? '' : ''}`;
        }
      } else if (el.kind === 'text' && el.text !== undefined) {
        formattedValue = el.text;
      }

      const colorOverride =
        active && 'activeColor' in el && el.activeColor ? el.activeColor : undefined;

      elements.push({ element: el, visible, active, colorOverride, formattedValue, numericValue });
    }
  }

  const signature = `${powered ? '1' : '0'}|${bg}|${elements
    .map((e) => `${e.element.id}:${e.active ? 1 : 0}:${e.formattedValue ?? ''}:${e.numericValue ?? ''}`)
    .join(',')}`;

  return {
    displayId: display.id,
    powered,
    backgroundColor: bg,
    widthMm: display.widthMm,
    heightMm: display.heightMm,
    resolutionPx: display.resolutionPx,
    elements,
    signature,
  };
}
