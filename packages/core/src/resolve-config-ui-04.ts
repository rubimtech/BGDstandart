import {
  ExpressionError,
  extractExpressionDependencies,
  parseExpression,
} from './expression';
import { BGD_LIMITS } from './limits';
import { normalizeLocalizedText } from './resolve-behavior-04';
import type {
  BgdConfigUiControl,
  BgdConfigUiFieldDef,
  BgdConfigUiSectionDef,
  BgdDiagnostic,
  BgdDocument,
  IrBehavior,
  IrConfigUiField,
  IrConfigUiSection,
  IrConfigUiTab,
  IrConfigurationUI,
  IrFlowV04,
  IrResolvedParameter,
  IrSignal,
} from './types';

function isControlCompatible(
  control: BgdConfigUiControl,
  dataType: 'length' | 'angle' | 'number' | 'integer' | 'boolean' | 'enum' | 'selection' | 'action' | 'metric'
): boolean {
  if (control === 'readOnly') return true;
  if (dataType === 'action') return control === 'button';
  if (dataType === 'selection') return control === 'typePicker' || control === 'select' || control === 'radio';
  if (dataType === 'metric') return false;
  if (dataType === 'boolean') return control === 'boolean' || control === 'select' || control === 'radio';
  if (dataType === 'enum') return control === 'select' || control === 'radio' || control === 'text';
  if (dataType === 'integer') return control === 'integer' || control === 'number' || control === 'slider' || control === 'select';
  // length, angle, number
  return control === 'number' || control === 'slider' || control === 'select' || control === 'integer';
}

export function resolveConfigurationUI(
  doc: BgdDocument,
  parameters: Record<string, IrResolvedParameter>,
  signals: Record<string, IrSignal>,
  behavior: IrBehavior | null,
  flowsV04: IrFlowV04[],
  diagnostics: BgdDiagnostic[]
): IrConfigurationUI | null {
  const raw = doc.configurationUI;
  if (!raw) return null;

  const knownEvents = new Set<string>();
  const knownActions = new Set<string>();
  for (const tr of behavior?.transitions ?? []) {
    knownEvents.add(tr.event);
    knownActions.add(tr.event);
  }
  for (const ctrl of behavior?.controls ?? []) {
    if (ctrl.event) knownActions.add(ctrl.event);
    knownActions.add(ctrl.id);
  }
  for (const sc of behavior?.scenarios ?? []) {
    knownActions.add(`scenario:${sc.id}`);
  }
  knownActions.add('reset');

  const knownMetrics = new Set<string>();
  for (const f of flowsV04) {
    for (const m of f.field.metrics) {
      knownMetrics.add(m.id);
    }
  }

  const knownCondIds = new Set<string>([
    ...Object.keys(parameters),
    ...Object.keys(signals),
    'state',
  ]);

  const seenFieldIds = new Set<string>();
  const visibilityDeps = new Map<string, string[]>();
  let totalFields = 0;

  const resolveField = (f: BgdConfigUiFieldDef, fPath: string): IrConfigUiField | null => {
    totalFields += 1;
    if (totalFields > BGD_LIMITS.maxConfigUiFields) {
      diagnostics.push({
        code: 'LIMIT_EXCEEDED',
        severity: 'error',
        category: 'semantic',
        path: fPath,
        message: `Too many configurationUI fields (limit ${BGD_LIMITS.maxConfigUiFields})`,
      });
      return null;
    }
    if (seenFieldIds.has(f.id)) {
      diagnostics.push({
        code: 'DUPLICATE_UI_FIELD_ID',
        severity: 'error',
        category: 'semantic',
        path: `${fPath}/id`,
        message: `Duplicate configurationUI field ID '${f.id}'`,
      });
      return null;
    }
    seenFieldIds.add(f.id);

    let defaultLabel = f.id;
    let valueScope: IrConfigUiField['valueScope'] = 'input';
    let readOnly = Boolean(f.readOnly);
    let dataType: 'length' | 'angle' | 'number' | 'integer' | 'boolean' | 'enum' | 'selection' | 'action' | 'metric' = 'number';

    if ('parameter' in f.bind) {
      const pName = f.bind.parameter;
      const p = parameters[pName];
      if (!p) {
        diagnostics.push({
          code: 'UI_UNKNOWN_BINDING',
          severity: 'error',
          category: 'semantic',
          path: `${fPath}/bind/parameter`,
          message: `UI field '${f.id}' binds unknown parameter '${pName}'`,
        });
        return null;
      }
      defaultLabel = p.label ?? pName;
      dataType = p.type;
      const isComputed = p.source === 'computed' || p.scope === 'computed';
      if (isComputed) {
        valueScope = 'computed';
        if (f.control !== 'readOnly' && !f.readOnly) {
          diagnostics.push({
            code: 'UI_COMPUTED_FIELD_EDITABLE',
            severity: 'error',
            category: 'semantic',
            path: `${fPath}/control`,
            message: `UI field '${f.id}' binds computed parameter '${pName}' and must use control 'readOnly' or readOnly: true`,
          });
        }
        readOnly = true;
      } else if (p.readOnly) {
        readOnly = true;
      }
    } else if ('signal' in f.bind) {
      const sName = f.bind.signal;
      const s = signals[sName];
      if (!s) {
        diagnostics.push({
          code: 'UI_UNKNOWN_BINDING',
          severity: 'error',
          category: 'semantic',
          path: `${fPath}/bind/signal`,
          message: `UI field '${f.id}' binds unknown signal '${sName}'`,
        });
        return null;
      }
      defaultLabel = s.label.ru;
      dataType = s.type;
      valueScope = s.expression ? 'computed' : 'runtime';
      if (s.expression) readOnly = true;
    } else if ('selection' in f.bind) {
      dataType = 'selection';
      valueScope = 'selection';
      defaultLabel = f.bind.selection === 'type' ? 'Типоразмер' : 'Представление (LOD)';
    } else if ('action' in f.bind) {
      const act = f.bind.action;
      if (!knownActions.has(act) && !knownEvents.has(act)) {
        diagnostics.push({
          code: 'UI_UNKNOWN_ACTION',
          severity: 'error',
          category: 'semantic',
          path: `${fPath}/bind/action`,
          message: `UI field '${f.id}' references unknown action '${act}'`,
        });
        return null;
      }
      dataType = 'action';
      valueScope = 'action';
      defaultLabel = act;
    } else if ('metric' in f.bind) {
      const mId = f.bind.metric;
      if (!knownMetrics.has(mId)) {
        diagnostics.push({
          code: 'UI_UNKNOWN_METRIC',
          severity: 'warning',
          category: 'semantic',
          path: `${fPath}/bind/metric`,
          message: `UI field '${f.id}' references unknown metric '${mId}'`,
        });
      }
      dataType = 'metric';
      valueScope = 'metric';
      readOnly = true;
      defaultLabel = mId;
    }

    if (!isControlCompatible(f.control, dataType)) {
      diagnostics.push({
        code: 'UI_CONTROL_TYPE_MISMATCH',
        severity: 'error',
        category: 'semantic',
        path: `${fPath}/control`,
        message: `UI control '${f.control}' is incompatible with '${f.id}' binding type '${dataType}'`,
      });
    }

    for (const condKey of ['visibleWhen', 'enabledWhen'] as const) {
      const expr = f[condKey];
      if (!expr) continue;
      try {
        const ast = parseExpression(expr);
        const deps = extractExpressionDependencies(ast);
        for (const dep of deps) {
          if (!knownCondIds.has(dep)) {
            diagnostics.push({
              code: 'UI_UNKNOWN_CONDITION_REF',
              severity: 'error',
              category: 'expression',
              path: `${fPath}/${condKey}`,
              message: `UI field '${f.id}' ${condKey} references unknown identifier '${dep}'`,
            });
          }
        }
        if (condKey === 'visibleWhen') {
          visibilityDeps.set(f.id, deps);
          if ('parameter' in f.bind && deps.includes(f.bind.parameter)) {
            diagnostics.push({
              code: 'UI_VISIBILITY_CYCLE',
              severity: 'error',
              category: 'semantic',
              path: `${fPath}/visibleWhen`,
              message: `UI field '${f.id}' visibility condition references its own bound parameter '${f.bind.parameter}'`,
            });
          }
          if ('signal' in f.bind && deps.includes(f.bind.signal)) {
            diagnostics.push({
              code: 'UI_VISIBILITY_CYCLE',
              severity: 'error',
              category: 'semantic',
              path: `${fPath}/visibleWhen`,
              message: `UI field '${f.id}' visibility condition references its own bound signal '${f.bind.signal}'`,
            });
          }
        }
      } catch (err) {
        const e = err instanceof ExpressionError ? err : new ExpressionError('EXPR_ERROR', String(err));
        diagnostics.push({ code: e.code, severity: 'error', category: 'expression', path: `${fPath}/${condKey}`, message: e.message });
      }
    }

    return {
      id: f.id,
      bind: f.bind,
      control: f.control,
      label: normalizeLocalizedText(f.label, defaultLabel),
      ...(f.help ? { help: normalizeLocalizedText(f.help, '') } : {}),
      ...(f.unitLabel ? { unitLabel: f.unitLabel } : {}),
      required: Boolean(f.required),
      readOnly,
      order: f.order ?? 0,
      ...(f.visibleWhen ? { visibleWhen: f.visibleWhen } : {}),
      ...(f.enabledWhen ? { enabledWhen: f.enabledWhen } : {}),
      layoutHint: f.layoutHint ?? 'full',
      valueScope,
    };
  };

  const resolveSection = (s: BgdConfigUiSectionDef, sPath: string): IrConfigUiSection => {
    if (s.visibleWhen) {
      try {
        const ast = parseExpression(s.visibleWhen);
        for (const dep of extractExpressionDependencies(ast)) {
          if (!knownCondIds.has(dep)) {
            diagnostics.push({
              code: 'UI_UNKNOWN_CONDITION_REF',
              severity: 'error',
              category: 'expression',
              path: `${sPath}/visibleWhen`,
              message: `UI section '${s.id}' visibleWhen references unknown identifier '${dep}'`,
            });
          }
        }
      } catch (err) {
        const e = err instanceof ExpressionError ? err : new ExpressionError('EXPR_ERROR', String(err));
        diagnostics.push({ code: e.code, severity: 'error', category: 'expression', path: `${sPath}/visibleWhen`, message: e.message });
      }
    }
    const fields: IrConfigUiField[] = [];
    for (let i = 0; i < s.fields.length; i += 1) {
      const resolved = resolveField(s.fields[i], `${sPath}/fields/${i}`);
      if (resolved) fields.push(resolved);
    }
    fields.sort((a, b) => a.order - b.order);
    return {
      id: s.id,
      label: normalizeLocalizedText(s.label, s.id),
      ...(s.description ? { description: normalizeLocalizedText(s.description, '') } : {}),
      kind: s.kind ?? 'inputs',
      columns: s.columns ?? 1,
      order: s.order ?? 0,
      ...(s.visibleWhen ? { visibleWhen: s.visibleWhen } : {}),
      fields,
    };
  };

  const tabs: IrConfigUiTab[] = [];
  for (let i = 0; i < (raw.tabs ?? []).length; i += 1) {
    const t = raw.tabs![i];
    const sections = t.sections
      .map((s, si) => resolveSection(s, `/configurationUI/tabs/${i}/sections/${si}`))
      .sort((a, b) => a.order - b.order);
    tabs.push({
      id: t.id,
      label: normalizeLocalizedText(t.label, t.id),
      order: t.order ?? i,
      sections,
    });
  }
  tabs.sort((a, b) => a.order - b.order);

  const sections: IrConfigUiSection[] = (raw.sections ?? [])
    .map((s, i) => resolveSection(s, `/configurationUI/sections/${i}`))
    .sort((a, b) => a.order - b.order);

  return {
    title: normalizeLocalizedText(raw.title, doc.object.name),
    defaultProfile: raw.defaultProfile ?? 'web-full',
    tabs,
    sections,
    allFieldIds: Array.from(seenFieldIds),
  };
}
