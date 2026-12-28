import { evaluateNumericScalar, ExpressionError, type ExprValue } from './expression';
import { normalizeNumber } from './hash';
import { BGD_LIMITS } from './limits';
import { normalizeLocalizedText } from './resolve-behavior-04';
import type {
  BgdDiagnostic,
  BgdDocument,
  BgdFlowEntryDef,
  BgdFlowSpecDef,
  BgdFlowV04Def,
  IrFlowMetric,
  IrFlowSpec,
  IrFlowV04,
  ScalarExpr,
  Vec3,
} from './types';

function isFlowV04(entry: BgdFlowEntryDef): entry is BgdFlowV04Def {
  return 'topology' in entry && 'model' in entry && 'visualization' in entry;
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
  if (len < 1e-9) return { normalized: [0, 0, -1], length: 0 };
  return {
    normalized: [normalizeNumber(v[0] / len), normalizeNumber(v[1] / len), normalizeNumber(v[2] / len)],
    length: len,
  };
}

export function resolveFlows04(
  doc: BgdDocument,
  paramEnv: Record<string, ExprValue>,
  validConnectorIds: Set<string>,
  validSignalIds: Set<string>,
  diagnostics: BgdDiagnostic[]
): { flows: IrFlowSpec[]; flowsV04: IrFlowV04[] } {
  const flows: IrFlowSpec[] = [];
  const flowsV04: IrFlowV04[] = [];
  const rawList = doc.flows ?? [];

  if (rawList.length > BGD_LIMITS.maxFlows) {
    diagnostics.push({
      code: 'LIMIT_EXCEEDED',
      severity: 'error',
      category: 'semantic',
      path: '/flows',
      message: `Too many flows (${rawList.length} > ${BGD_LIMITS.maxFlows})`,
    });
  }

  const seenIds = new Set<string>();
  for (let i = 0; i < rawList.length; i += 1) {
    const entry = rawList[i];
    const fPath = `/flows/${i}`;
    if (seenIds.has(entry.id)) {
      diagnostics.push({
        code: 'DUPLICATE_FLOW_ID',
        severity: 'error',
        category: 'semantic',
        path: `${fPath}/id`,
        message: `Duplicate flow ID '${entry.id}'`,
      });
      continue;
    }
    seenIds.add(entry.id);

    if (isFlowV04(entry)) {
      const origin = evalVec3(entry.topology.origin, paramEnv, `${fPath}/topology/origin`, diagnostics);
      const axisRaw = evalVec3(entry.topology.axis, paramEnv, `${fPath}/topology/axis`, diagnostics);
      if (!origin || !axisRaw) continue;
      const axis = normalizeVec3(axisRaw).normalized;

      const slotLengthMm =
        entry.topology.slotLengthMm !== undefined
          ? evalNum(entry.topology.slotLengthMm, paramEnv, `${fPath}/topology/slotLengthMm`, diagnostics) ?? 600
          : 600;
      const slotWidthMm =
        entry.topology.slotWidthMm !== undefined
          ? evalNum(entry.topology.slotWidthMm, paramEnv, `${fPath}/topology/slotWidthMm`, diagnostics) ?? 36
          : 36;
      const slotsCount =
        entry.topology.slotsCount !== undefined
          ? Math.max(1, Math.round(evalNum(entry.topology.slotsCount, paramEnv, `${fPath}/topology/slotsCount`, diagnostics) ?? 1))
          : 1;

      for (const cid of entry.topology.connectorIds ?? []) {
        if (!validConnectorIds.has(cid)) {
          diagnostics.push({
            code: 'UNKNOWN_FLOW_CONNECTOR',
            severity: 'warning',
            category: 'semantic',
            path: `${fPath}/topology/connectorIds`,
            message: `Flow '${entry.id}' references unknown connector '${cid}'`,
          });
        }
      }

      const signalRefs = [
        entry.topology.directionSignal,
        entry.model.jetModeSignal,
        entry.model.mountingContextSignal,
        entry.model.velocitySignal,
        entry.model.airflowSignal,
        entry.visualization.playSignal,
      ].filter((s): s is string => Boolean(s));
      for (const sid of signalRefs) {
        if (!validSignalIds.has(sid)) {
          diagnostics.push({
            code: 'UNKNOWN_SIGNAL_REF',
            severity: 'warning',
            category: 'semantic',
            path: fPath,
            message: `Flow '${entry.id}' references unknown signal '${sid}'`,
          });
        }
      }

      const airflowM3h =
        entry.model.airflowM3h !== undefined
          ? evalNum(entry.model.airflowM3h, paramEnv, `${fPath}/model/airflowM3h`, diagnostics) ?? undefined
          : undefined;
      const velocityMs =
        entry.model.velocityMs !== undefined
          ? evalNum(entry.model.velocityMs, paramEnv, `${fPath}/model/velocityMs`, diagnostics) ?? undefined
          : undefined;
      const temperatureC =
        entry.model.temperatureC !== undefined
          ? evalNum(entry.model.temperatureC, paramEnv, `${fPath}/model/temperatureC`, diagnostics) ?? undefined
          : undefined;
      const throw02M =
        entry.model.throw02M !== undefined
          ? evalNum(entry.model.throw02M, paramEnv, `${fPath}/model/throw02M`, diagnostics) ?? undefined
          : undefined;
      const throw05M =
        entry.model.throw05M !== undefined
          ? evalNum(entry.model.throw05M, paramEnv, `${fPath}/model/throw05M`, diagnostics) ?? undefined
          : undefined;
      const plenumDepthMm =
        entry.model.plenumDepthMm !== undefined
          ? evalNum(entry.model.plenumDepthMm, paramEnv, `${fPath}/model/plenumDepthMm`, diagnostics) ?? 170
          : 170;
      const grilleWidthMm =
        entry.model.grilleWidthMm !== undefined
          ? evalNum(entry.model.grilleWidthMm, paramEnv, `${fPath}/model/grilleWidthMm`, diagnostics) ?? slotWidthMm + 22
          : slotWidthMm + 22;

      const metrics: IrFlowMetric[] = [];
      for (let j = 0; j < (entry.field?.metrics ?? []).length; j += 1) {
        const m = entry.field!.metrics![j];
        const mv = evalNum(m.value, paramEnv, `${fPath}/field/metrics/${j}/value`, diagnostics);
        if (mv === null) continue;
        metrics.push({
          id: m.id,
          label: normalizeLocalizedText(m.label, m.id),
          value: mv,
          ...(m.unit ? { unit: m.unit } : {}),
          provenance: m.provenance,
          ...(m.visibleWhen ? { visibleWhen: m.visibleWhen } : {}),
        });
      }

      const defaultColor = entry.topology.direction === 'exhaust' ? '#06b6d4' : '#0284c7';
      const resolved04: IrFlowV04 = {
        id: entry.id,
        label: normalizeLocalizedText(entry.label, entry.id),
        role: entry.role ?? 'flow',
        topology: {
          medium: entry.topology.medium,
          direction: entry.topology.direction,
          origin,
          axis,
          slotLengthMm,
          slotWidthMm,
          slotsCount,
          isShadow: Boolean(entry.topology.isShadow),
          connectorIds: [...(entry.topology.connectorIds ?? [])],
          ...(entry.topology.directionSignal ? { directionSignal: entry.topology.directionSignal } : {}),
        },
        model: {
          fidelity: entry.model.fidelity,
          ...(entry.model.source ? { source: entry.model.source } : {}),
          ...(airflowM3h !== undefined ? { airflowM3h } : {}),
          ...(velocityMs !== undefined ? { velocityMs } : {}),
          ...(temperatureC !== undefined ? { temperatureC } : {}),
          ...(throw02M !== undefined ? { throw02M } : {}),
          ...(throw05M !== undefined ? { throw05M } : {}),
          jetMode: entry.model.jetMode ?? 'coanda',
          ...(entry.model.jetModeSignal ? { jetModeSignal: entry.model.jetModeSignal } : {}),
          mountingContext: entry.model.mountingContext ?? 'isolated',
          ...(entry.model.mountingContextSignal ? { mountingContextSignal: entry.model.mountingContextSignal } : {}),
          plenumDepthMm,
          grilleWidthMm,
          ...(entry.model.velocitySignal ? { velocitySignal: entry.model.velocitySignal } : {}),
          ...(entry.model.airflowSignal ? { airflowSignal: entry.model.airflowSignal } : {}),
        },
        field: {
          colorScale: entry.field?.colorScale ?? (entry.topology.direction === 'exhaust' ? 'cfd-exhaust' : 'cfd-supply'),
          velocityMinMs: entry.field?.velocityMinMs ?? 0.2,
          velocityMaxMs: entry.field?.velocityMaxMs ?? 3.5,
          ...(entry.field?.assetId ? { assetId: entry.field.assetId } : {}),
          slices: entry.field?.slices ?? (slotLengthMm >= 1400 ? 4 : 3),
          metrics,
        },
        visualization: {
          showStreamlines: entry.visualization.showStreamlines ?? true,
          showPlumeRibbons: entry.visualization.showPlumeRibbons ?? true,
          showParticles: entry.visualization.showParticles ?? true,
          showArrows: entry.visualization.showArrows ?? false,
          showLegend: entry.visualization.showLegend ?? true,
          showMountingContext: entry.visualization.showMountingContext ?? true,
          opacity: entry.visualization.opacity ?? 0.85,
          ...(entry.visualization.visibleWhen ? { visibleWhen: entry.visualization.visibleWhen } : {}),
          ...(entry.visualization.playSignal ? { playSignal: entry.visualization.playSignal } : {}),
          color: entry.visualization.color ?? defaultColor,
          seed: entry.visualization.seed ?? 42,
        },
      };
      flowsV04.push(resolved04);

      // Keep flattened v0.3 projection for legacy consumers
      flows.push({
        id: resolved04.id,
        label: resolved04.label.ru,
        kind:
          resolved04.topology.direction === 'exhaust'
            ? 'intake'
            : resolved04.topology.direction === 'internal'
              ? 'pipe_flow'
              : 'jet',
        origin: resolved04.topology.origin,
        direction: resolved04.topology.axis,
        ...(resolved04.model.airflowM3h !== undefined ? { airflowM3h: resolved04.model.airflowM3h } : {}),
        ...(resolved04.model.velocityMs !== undefined ? { velocityMs: resolved04.model.velocityMs } : {}),
        slotLengthMm: resolved04.topology.slotLengthMm,
        slotWidthMm: resolved04.topology.slotWidthMm,
        jetMode: resolved04.model.jetMode,
        color: resolved04.visualization.color,
        ...(resolved04.topology.connectorIds[0] ? { connectorId: resolved04.topology.connectorIds[0] } : {}),
      });
    } else {
      const f: BgdFlowSpecDef = entry;
      if (f.connectorId && !validConnectorIds.has(f.connectorId)) {
        diagnostics.push({
          code: 'UNKNOWN_FLOW_CONNECTOR',
          severity: 'warning',
          category: 'semantic',
          path: `${fPath}/connectorId`,
          message: `Flow '${f.id}' references unknown connector '${f.connectorId}'`,
        });
      }
      const origin = evalVec3(f.origin, paramEnv, `${fPath}/origin`, diagnostics);
      const rawDir = evalVec3(f.direction, paramEnv, `${fPath}/direction`, diagnostics);
      if (!origin || !rawDir) continue;
      const dirNorm = normalizeVec3(rawDir).normalized;
      const airflowM3h =
        f.airflowM3h !== undefined ? evalNum(f.airflowM3h, paramEnv, `${fPath}/airflowM3h`, diagnostics) ?? undefined : undefined;
      const velocityMs =
        f.velocityMs !== undefined ? evalNum(f.velocityMs, paramEnv, `${fPath}/velocityMs`, diagnostics) ?? undefined : undefined;
      const slotLengthMm =
        f.slotLengthMm !== undefined ? evalNum(f.slotLengthMm, paramEnv, `${fPath}/slotLengthMm`, diagnostics) ?? undefined : undefined;
      const slotWidthMm =
        f.slotWidthMm !== undefined ? evalNum(f.slotWidthMm, paramEnv, `${fPath}/slotWidthMm`, diagnostics) ?? undefined : undefined;

      const resolved03: IrFlowSpec = {
        id: f.id,
        ...(f.label ? { label: f.label } : {}),
        kind: f.kind,
        origin,
        direction: dirNorm,
        ...(airflowM3h !== undefined ? { airflowM3h } : {}),
        ...(velocityMs !== undefined ? { velocityMs } : {}),
        ...(slotLengthMm !== undefined ? { slotLengthMm } : {}),
        ...(slotWidthMm !== undefined ? { slotWidthMm } : {}),
        jetMode: f.jetMode ?? 'coanda',
        color: f.color ?? (f.kind === 'intake' ? '#06b6d4' : '#0284c7'),
        ...(f.connectorId ? { connectorId: f.connectorId } : {}),
      };
      flows.push(resolved03);

      // Lift v0.3 flow into unified v0.4 IR honestly marked as demo
      flowsV04.push({
        id: resolved03.id,
        label: { ru: resolved03.label ?? resolved03.id },
        role: 'flow',
        topology: {
          medium: f.kind === 'pipe_flow' ? 'water' : 'air',
          direction: f.kind === 'intake' ? 'exhaust' : f.kind === 'pipe_flow' ? 'internal' : 'supply',
          origin: resolved03.origin,
          axis: resolved03.direction,
          slotLengthMm: resolved03.slotLengthMm ?? (f.kind === 'pipe_flow' ? 60 : 600),
          slotWidthMm: resolved03.slotWidthMm ?? (f.kind === 'pipe_flow' ? 24 : 36),
          slotsCount: 1,
          isShadow: false,
          connectorIds: f.connectorId ? [f.connectorId] : [],
        },
        model: {
          fidelity: 'demo',
          source: 'Migrated from BGD 0.3 flat flow descriptor',
          ...(resolved03.airflowM3h !== undefined ? { airflowM3h: resolved03.airflowM3h } : {}),
          ...(resolved03.velocityMs !== undefined ? { velocityMs: resolved03.velocityMs } : {}),
          jetMode: resolved03.jetMode,
          mountingContext: 'isolated',
          plenumDepthMm: 140,
          grilleWidthMm: resolved03.slotWidthMm ?? 40,
        },
        field: {
          colorScale: f.kind === 'intake' ? 'cfd-exhaust' : f.kind === 'pipe_flow' ? 'mono' : 'cfd-supply',
          velocityMinMs: 0.2,
          velocityMaxMs: Math.max(1.5, resolved03.velocityMs ?? 3.0),
          slices: f.kind === 'pipe_flow' ? 1 : 3,
          metrics: [],
        },
        visualization: {
          showStreamlines: f.kind !== 'pipe_flow',
          showPlumeRibbons: f.kind !== 'pipe_flow',
          showParticles: true,
          showArrows: false,
          showLegend: false,
          showMountingContext: false,
          opacity: 0.72,
          color: resolved03.color,
          seed: 42,
        },
      });
    }
  }

  return { flows, flowsV04 };
}
