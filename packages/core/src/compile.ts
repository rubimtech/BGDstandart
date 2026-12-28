import {
  ExpressionError,
  evaluateBooleanExpression,
  evaluateNumericScalar,
  extractScalarDependencies,
  type ExprValue,
} from './expression';
import { canonicalJsonStringify, normalizeNumber, sha256Hex } from './hash';
import { BGD_LIMITS } from './limits';
import { normalizeToLatest } from './migration';
import {
  buildCirclePoints,
  buildRectPoints,
  computeBounds2d,
  ensureWinding,
  removeClosingDuplicate,
  signedPolygonArea,
  validateHoleInsideOuter,
  validateSimplePolygon,
} from './profile-validation';
import { validateDocumentSchema } from './schema';
import { resolveBgd03Sections } from './resolve-extensions-03';
import { normalizeLocalizedText, resolveSignalsBehaviorDisplays } from './resolve-behavior-04';
import { resolveFlows04 } from './resolve-flows-04';
import { resolveAssemblyPrecisionAssets } from './resolve-assembly-04';
import { resolveConfigurationUI } from './resolve-config-ui-04';
import type {
  BgdCanonicalIR,
  BgdCompileOptions,
  BgdCompileResult,
  BgdDiagnostic,
  BgdDocument,
  BgdGeometryNode,
  BgdRepresentationName,
  IrConnector,
  IrConstraintResult,
  IrGeometryNode,
  IrMaterial,
  IrProfileLoop,
  IrResolvedParameter,
  ScalarExpr,
  Vec2,
  Vec3,
  Vec3Expr,
} from './types';

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function normalizeVec3(v: Vec3): { normalized: Vec3; length: number } {
  const len = Math.hypot(v[0], v[1], v[2]);
  if (!Number.isFinite(len) || len < 1e-9) {
    return { normalized: [0, 0, 0], length: 0 };
  }
  return {
    normalized: [normalizeNumber(v[0] / len), normalizeNumber(v[1] / len), normalizeNumber(v[2] / len)],
    length: len,
  };
}

function detectDuplicateKeysInJson(raw: string): BgdDiagnostic[] {
  // Lightweight duplicate key scanner using safe token walk (no eval)
  const diagnostics: BgdDiagnostic[] = [];
  let i = 0;
  const n = raw.length;

  function skipWs(): void {
    while (i < n && (raw[i] === ' ' || raw[i] === '\t' || raw[i] === '\n' || raw[i] === '\r')) i += 1;
  }

  function readString(): string | null {
    if (raw[i] !== '"') return null;
    i += 1;
    let out = '';
    while (i < n) {
      const ch = raw[i];
      if (ch === '\\') {
        i += 1;
        if (i >= n) return null;
        out += raw[i];
        i += 1;
      } else if (ch === '"') {
        i += 1;
        return out;
      } else {
        out += ch;
        i += 1;
      }
    }
    return null;
  }

  function skipValue(path: string): void {
    skipWs();
    if (i >= n) return;
    const ch = raw[i];
    if (ch === '{') {
      i += 1;
      skipWs();
      const keys = new Set<string>();
      if (raw[i] === '}') {
        i += 1;
        return;
      }
      while (i < n) {
        skipWs();
        const key = readString();
        if (key === null) return;
        if (keys.has(key)) {
          diagnostics.push({
            code: 'DUPLICATE_JSON_KEY',
            severity: 'error',
            category: 'schema',
            path: `${path}/${key}`,
            message: `Duplicate JSON key '${key}'`,
          });
        }
        keys.add(key);
        skipWs();
        if (raw[i] !== ':') return;
        i += 1;
        skipValue(`${path}/${key}`);
        skipWs();
        if (raw[i] === ',') {
          i += 1;
          continue;
        }
        if (raw[i] === '}') {
          i += 1;
          return;
        }
        return;
      }
    } else if (ch === '[') {
      i += 1;
      skipWs();
      let idx = 0;
      if (raw[i] === ']') {
        i += 1;
        return;
      }
      while (i < n) {
        skipValue(`${path}[${idx}]`);
        idx += 1;
        skipWs();
        if (raw[i] === ',') {
          i += 1;
          continue;
        }
        if (raw[i] === ']') {
          i += 1;
          return;
        }
        return;
      }
    } else if (ch === '"') {
      readString();
    } else {
      while (i < n && raw[i] !== ',' && raw[i] !== '}' && raw[i] !== ']' && raw[i] !== ' ' && raw[i] !== '\n' && raw[i] !== '\r' && raw[i] !== '\t') {
        i += 1;
      }
    }
  }

  skipValue('');
  return diagnostics;
}

export function parseRawBgdJson(raw: string): {
  ok: true;
  value: unknown;
} | {
  ok: false;
  diagnostics: BgdDiagnostic[];
} {
  const byteSize = new TextEncoder().encode(raw).length;
  if (byteSize > BGD_LIMITS.maxDocumentBytes) {
    return {
      ok: false,
      diagnostics: [
        {
          code: 'DOCUMENT_TOO_LARGE',
          severity: 'error',
          category: 'schema',
          path: '/',
          message: `Document size (${byteSize} bytes) exceeds limit (${BGD_LIMITS.maxDocumentBytes} bytes)`,
        },
      ],
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid JSON syntax';
    return {
      ok: false,
      diagnostics: [
        {
          code: 'INVALID_JSON',
          severity: 'error',
          category: 'schema',
          path: '/',
          message: msg,
        },
      ],
    };
  }

  const dupDiags = detectDuplicateKeysInJson(raw);
  if (dupDiags.length > 0) {
    return { ok: false, diagnostics: dupDiags };
  }

  return { ok: true, value: parsed };
}

function topoSort(
  ids: string[],
  depsMap: Map<string, string[]>,
  cycleCode: string,
  pathPrefix: string,
  diagnostics: BgdDiagnostic[]
): string[] | null {
  const state = new Map<string, 0 | 1 | 2>(); // 0=unvisited, 1=visiting, 2=done
  const order: string[] = [];
  const stack: string[] = [];

  const visit = (id: string): boolean => {
    const st = state.get(id) ?? 0;
    if (st === 2) return true;
    if (st === 1) {
      const cycleStart = stack.indexOf(id);
      const cycle = [...stack.slice(cycleStart), id].join(' -> ');
      diagnostics.push({
        code: cycleCode,
        severity: 'error',
        category: 'semantic',
        path: `${pathPrefix}/${id}`,
        message: `Dependency cycle detected: ${cycle}`,
        nodeId: id,
      });
      return false;
    }
    state.set(id, 1);
    stack.push(id);
    for (const dep of depsMap.get(id) ?? []) {
      if (depsMap.has(dep) && !visit(dep)) return false;
    }
    stack.pop();
    state.set(id, 2);
    order.push(id);
    return true;
  };

  for (const id of ids) {
    if (!visit(id)) return null;
  }
  return order;
}

function getNodeDeps(node: BgdGeometryNode): string[] {
  switch (node.op) {
    case 'box':
    case 'cylinder':
    case 'extrude':
      return [];
    case 'translate':
    case 'rotate':
    case 'linearPattern':
      return [node.source];
    case 'subtract':
    case 'union':
    case 'intersect':
      return [node.target, node.tool];
  }
}

function evalVec3(
  expr: Vec3Expr,
  env: Record<string, ExprValue>,
  path: string,
  nodeId: string | undefined,
  diagnostics: BgdDiagnostic[]
): Vec3 | null {
  const out: Vec3 = [0, 0, 0];
  for (let i = 0; i < 3; i += 1) {
    try {
      const val = evaluateNumericScalar(expr[i], env);
      if (Math.abs(val) > BGD_LIMITS.maxCoordinateMm) {
        diagnostics.push({
          code: 'COORDINATE_OUT_OF_RANGE',
          severity: 'error',
          category: 'semantic',
          path: `${path}/${i}`,
          message: `Coordinate ${val} mm exceeds safety bound ±${BGD_LIMITS.maxCoordinateMm} mm`,
          nodeId,
        });
        return null;
      }
      out[i] = normalizeNumber(val);
    } catch (err) {
      const e = err instanceof ExpressionError ? err : new ExpressionError('EXPR_ERROR', String(err));
      diagnostics.push({
        code: e.code,
        severity: 'error',
        category: 'expression',
        path: `${path}/${i}`,
        message: e.message,
        nodeId,
      });
      return null;
    }
  }
  return out;
}

function evalScalar(
  expr: ScalarExpr,
  env: Record<string, ExprValue>,
  path: string,
  nodeId: string | undefined,
  diagnostics: BgdDiagnostic[]
): number | null {
  try {
    return normalizeNumber(evaluateNumericScalar(expr, env));
  } catch (err) {
    const e = err instanceof ExpressionError ? err : new ExpressionError('EXPR_ERROR', String(err));
    diagnostics.push({
      code: e.code,
      severity: 'error',
      category: 'expression',
      path,
      message: e.message,
      nodeId,
    });
    return null;
  }
}

export function compileBgd(input: unknown, options: BgdCompileOptions = {}): BgdCompileResult {
  const start = nowMs();
  const diagnostics: BgdDiagnostic[] = [];

  // 1. JSON byte limit check (for object input)
  if (typeof input === 'string') {
    const parsed = parseRawBgdJson(input);
    if (!parsed.ok) {
      return { ok: false, diagnostics: parsed.diagnostics, parseAndEvalMs: nowMs() - start };
    }
    input = parsed.value;
  } else {
    try {
      const serialized = JSON.stringify(input);
      if (serialized && new TextEncoder().encode(serialized).length > BGD_LIMITS.maxDocumentBytes) {
        diagnostics.push({
          code: 'DOCUMENT_TOO_LARGE',
          severity: 'error',
          category: 'schema',
          path: '/',
          message: `Document exceeds maximum size (${BGD_LIMITS.maxDocumentBytes} bytes)`,
        });
        return { ok: false, diagnostics, parseAndEvalMs: nowMs() - start };
      }
    } catch {
      diagnostics.push({
        code: 'INVALID_JSON',
        severity: 'error',
        category: 'schema',
        path: '/',
        message: 'Document is not JSON-serializable',
      });
      return { ok: false, diagnostics, parseAndEvalMs: nowMs() - start };
    }
  }

  // 2. Schema validation (Draft 2020-12 via Ajv)
  const schemaCheck = validateDocumentSchema(input);
  if (!schemaCheck.valid || !schemaCheck.version) {
    return { ok: false, diagnostics: schemaCheck.diagnostics, parseAndEvalMs: nowMs() - start };
  }

  const rawDoc = input as BgdDocument;
  const { normalized: doc, report: migration } = normalizeToLatest(rawDoc);

  // 3. Resource count limits
  const paramNames = Object.keys(doc.parameters);
  if (paramNames.length > BGD_LIMITS.maxParameters) {
    diagnostics.push({
      code: 'LIMIT_EXCEEDED',
      severity: 'error',
      category: 'semantic',
      path: '/parameters',
      message: `Too many parameters (${paramNames.length} > ${BGD_LIMITS.maxParameters})`,
    });
  }
  if (doc.geometry.nodes.length > BGD_LIMITS.maxNodes) {
    diagnostics.push({
      code: 'LIMIT_EXCEEDED',
      severity: 'error',
      category: 'semantic',
      path: '/geometry/nodes',
      message: `Too many geometry nodes (${doc.geometry.nodes.length} > ${BGD_LIMITS.maxNodes})`,
    });
  }

  // 4. Validate types & select active type
  const types = doc.types ?? [];
  const typeIds = new Set<string>();
  for (let i = 0; i < types.length; i += 1) {
    if (typeIds.has(types[i].id)) {
      diagnostics.push({
        code: 'DUPLICATE_TYPE_ID',
        severity: 'error',
        category: 'semantic',
        path: `/types/${i}/id`,
        message: `Duplicate type ID '${types[i].id}'`,
      });
    }
    typeIds.add(types[i].id);
  }

  let activeTypeId: string | null = null;
  let activeTypeValues: Record<string, number | boolean | string> = {};
  if (options.typeId !== undefined && options.typeId !== null && options.typeId !== '') {
    const found = types.find((t) => t.id === options.typeId);
    if (!found) {
      diagnostics.push({
        code: 'UNKNOWN_TYPE_ID',
        severity: 'error',
        category: 'semantic',
        path: '/types',
        message: `Unknown type ID '${options.typeId}'`,
      });
    } else {
      activeTypeId = found.id;
      activeTypeValues = found.values;
    }
  } else if (options.typeId === undefined && types.length > 0) {
    // Do not implicitly override defaults unless caller passes a typeId or explicitly keeps null
    activeTypeId = null;
  }

  // 5. Parameter graph & topological resolution
  const paramDeps = new Map<string, string[]>();
  const paramDependents = new Map<string, string[]>();
  for (const name of paramNames) {
    paramDeps.set(name, []);
    paramDependents.set(name, []);
  }

  for (const name of paramNames) {
    const def = doc.parameters[name];
    const hasDefault = def.default !== undefined;
    const hasExpr = def.expression !== undefined;

    if (!hasDefault && !hasExpr) {
      diagnostics.push({
        code: 'PARAMETER_MISSING_VALUE',
        severity: 'error',
        category: 'semantic',
        path: `/parameters/${name}`,
        message: `Parameter '${name}' must specify either 'default' or 'expression'`,
      });
      continue;
    }
    if (hasDefault && hasExpr) {
      diagnostics.push({
        code: 'PARAMETER_CONFLICT',
        severity: 'error',
        category: 'semantic',
        path: `/parameters/${name}`,
        message: `Parameter '${name}' cannot specify both 'default' and 'expression'`,
      });
      continue;
    }
    if (def.min !== undefined && def.max !== undefined && def.min > def.max) {
      diagnostics.push({
        code: 'INVALID_PARAMETER_BOUNDS',
        severity: 'error',
        category: 'semantic',
        path: `/parameters/${name}`,
        message: `Parameter '${name}' min (${def.min}) cannot exceed max (${def.max})`,
      });
    }
    if (def.type === 'boolean' && hasDefault && typeof def.default !== 'boolean') {
      diagnostics.push({
        code: 'PARAMETER_TYPE_MISMATCH',
        severity: 'error',
        category: 'semantic',
        path: `/parameters/${name}/default`,
        message: `Boolean parameter '${name}' must have a boolean default value`,
      });
    }
    if (def.type === 'enum' && hasDefault && typeof def.default !== 'string' && typeof def.default !== 'number' && typeof def.default !== 'boolean') {
      diagnostics.push({
        code: 'PARAMETER_TYPE_MISMATCH',
        severity: 'error',
        category: 'semantic',
        path: `/parameters/${name}/default`,
        message: `Enum parameter '${name}' must have a scalar default value`,
      });
    }
    if (def.type !== 'boolean' && def.type !== 'enum' && hasDefault && typeof def.default !== 'number') {
      diagnostics.push({
        code: 'PARAMETER_TYPE_MISMATCH',
        severity: 'error',
        category: 'semantic',
        path: `/parameters/${name}/default`,
        message: `Numeric parameter '${name}' (${def.type}) must have a numeric default value`,
      });
    }
    if (def.type === 'integer' && hasDefault && typeof def.default === 'number' && !Number.isInteger(def.default)) {
      diagnostics.push({
        code: 'PARAMETER_TYPE_MISMATCH',
        severity: 'error',
        category: 'semantic',
        path: `/parameters/${name}/default`,
        message: `Integer parameter '${name}' default (${def.default}) must be an integer`,
      });
    }

    if (hasExpr && def.expression) {
      try {
        const deps = extractScalarDependencies(def.expression);
        paramDeps.set(name, deps);
        for (const dep of deps) {
          if (!Object.prototype.hasOwnProperty.call(doc.parameters, dep)) {
            diagnostics.push({
              code: 'UNKNOWN_PARAMETER_REF',
              severity: 'error',
              category: 'expression',
              path: `/parameters/${name}/expression`,
              message: `Parameter '${name}' references unknown parameter '${dep}'`,
            });
          } else {
            paramDependents.get(dep)?.push(name);
          }
        }
      } catch (err) {
        const e = err instanceof ExpressionError ? err : new ExpressionError('EXPR_ERROR', String(err));
        diagnostics.push({
          code: e.code,
          severity: 'error',
          category: 'expression',
          path: `/parameters/${name}/expression`,
          message: e.message,
        });
      }
    }
  }

  // Validate overrides & type values do not target unknown or computed parameters
  const appliedOverrides: Record<string, number | boolean | string> = {};
  if (options.overrides) {
    for (const [k, v] of Object.entries(options.overrides)) {
      if (!Object.prototype.hasOwnProperty.call(doc.parameters, k)) {
        diagnostics.push({
          code: 'UNKNOWN_PARAMETER_OVERRIDE',
          severity: 'error',
          category: 'semantic',
          path: `/parameters/${k}`,
          message: `Cannot override unknown parameter '${k}'`,
        });
      } else if (doc.parameters[k].expression !== undefined) {
        diagnostics.push({
          code: 'CANNOT_OVERRIDE_COMPUTED',
          severity: 'error',
          category: 'semantic',
          path: `/parameters/${k}`,
          message: `Cannot override computed parameter '${k}' (defined by expression)`,
        });
      } else {
        appliedOverrides[k] = v;
      }
    }
  }

  for (const [k] of Object.entries(activeTypeValues)) {
    if (!Object.prototype.hasOwnProperty.call(doc.parameters, k)) {
      diagnostics.push({
        code: 'UNKNOWN_TYPE_PARAMETER',
        severity: 'error',
        category: 'semantic',
        path: `/types/${activeTypeId}/values/${k}`,
        message: `Type '${activeTypeId}' sets unknown parameter '${k}'`,
      });
    } else if (doc.parameters[k].expression !== undefined) {
      diagnostics.push({
        code: 'CANNOT_OVERRIDE_COMPUTED',
        severity: 'error',
        category: 'semantic',
        path: `/types/${activeTypeId}/values/${k}`,
        message: `Type '${activeTypeId}' cannot override computed parameter '${k}'`,
      });
    }
  }

  const paramOrder = topoSort(paramNames, paramDeps, 'PARAMETER_CYCLE', '/parameters', diagnostics);
  const env: Record<string, ExprValue> = {};
  const resolvedParams: Record<string, IrResolvedParameter> = {};

  if (paramOrder) {
    for (const name of paramOrder) {
      const def = doc.parameters[name];
      let value: number | boolean | string | undefined;
      let source: IrResolvedParameter['source'] = 'default';

      if (def.expression !== undefined) {
        source = 'computed';
        try {
          if (def.type === 'boolean') {
            value = evaluateBooleanExpression(def.expression, env);
          } else if (def.type === 'enum') {
            const rawV = evaluateNumericScalar(def.expression, env);
            value = normalizeNumber(rawV);
          } else {
            value = normalizeNumber(evaluateNumericScalar(def.expression, env));
          }
        } catch (err) {
          const e = err instanceof ExpressionError ? err : new ExpressionError('EXPR_ERROR', String(err));
          diagnostics.push({
            code: e.code,
            severity: 'error',
            category: 'expression',
            path: `/parameters/${name}/expression`,
            message: e.message,
          });
          continue;
        }
      } else if (Object.prototype.hasOwnProperty.call(appliedOverrides, name)) {
        value = appliedOverrides[name];
        source = 'override';
      } else if (Object.prototype.hasOwnProperty.call(activeTypeValues, name)) {
        value = activeTypeValues[name];
        source = 'type';
      } else {
        value = def.default;
        source = 'default';
      }

      if (value === undefined) continue;

      if (def.type === 'boolean') {
        if (typeof value !== 'boolean') {
          diagnostics.push({
            code: 'PARAMETER_TYPE_MISMATCH',
            severity: 'error',
            category: 'semantic',
            path: `/parameters/${name}`,
            message: `Parameter '${name}' expects boolean, got ${typeof value}`,
          });
          continue;
        }
      } else if (def.type === 'enum') {
        if (def.options && def.options.length > 0 && !def.options.some((o) => o.value === value)) {
          diagnostics.push({
            code: 'PARAMETER_OUT_OF_RANGE',
            severity: 'error',
            category: 'semantic',
            path: `/parameters/${name}`,
            message: `Enum parameter '${name}' value '${String(value)}' is not in allowed options`,
          });
        }
      } else {
        if (typeof value !== 'number' || !Number.isFinite(value)) {
          diagnostics.push({
            code: 'PARAMETER_NON_FINITE',
            severity: 'error',
            category: 'semantic',
            path: `/parameters/${name}`,
            message: `Parameter '${name}' resolved to non-finite value (${String(value)})`,
          });
          continue;
        }
        if (def.type === 'integer' && !Number.isInteger(value)) {
          diagnostics.push({
            code: 'PARAMETER_TYPE_MISMATCH',
            severity: 'error',
            category: 'semantic',
            path: `/parameters/${name}`,
            message: `Integer parameter '${name}' resolved to non-integer (${value})`,
          });
          continue;
        }
        if (def.min !== undefined && value < def.min - 1e-9) {
          diagnostics.push({
            code: 'PARAMETER_OUT_OF_RANGE',
            severity: 'error',
            category: 'semantic',
            path: `/parameters/${name}`,
            message: `Parameter '${name}' value ${value} is below minimum ${def.min}`,
          });
        }
        if (def.max !== undefined && value > def.max + 1e-9) {
          diagnostics.push({
            code: 'PARAMETER_OUT_OF_RANGE',
            severity: 'error',
            category: 'semantic',
            path: `/parameters/${name}`,
            message: `Parameter '${name}' value ${value} exceeds maximum ${def.max}`,
          });
        }
      }

      env[name] = value;
      const locLabel = def.label !== undefined ? normalizeLocalizedText(def.label, name) : undefined;
      resolvedParams[name] = {
        name,
        type: def.type,
        value,
        source,
        ...(def.expression !== undefined ? { expression: def.expression } : {}),
        dependsOn: paramDeps.get(name) ?? [],
        dependents: (paramDependents.get(name) ?? []).sort(),
        ...(def.min !== undefined ? { min: def.min } : {}),
        ...(def.max !== undefined ? { max: def.max } : {}),
        ...(def.step !== undefined ? { step: def.step } : {}),
        ...(def.options !== undefined ? { options: def.options } : {}),
        ...(locLabel ? { label: locLabel.ru, labelLocalized: locLabel } : {}),
        ...(def.description !== undefined
          ? { description: typeof def.description === 'string' ? def.description : def.description.ru }
          : {}),
        ...(def.group !== undefined ? { group: def.group } : {}),
        ...(def.order !== undefined ? { order: def.order } : {}),
        ...(def.displayUnit !== undefined ? { displayUnit: def.displayUnit } : {}),
        ...(def.scope !== undefined ? { scope: def.scope } : {}),
        ...(def.readOnly !== undefined ? { readOnly: def.readOnly } : {}),
        ...(def.provenance !== undefined ? { provenance: def.provenance } : {}),
      };
    }
  }

  // Stop early if parameter errors prevent evaluating geometry cleanly
  if (diagnostics.some((d) => d.severity === 'error')) {
    return { ok: false, diagnostics, document: rawDoc, parseAndEvalMs: nowMs() - start };
  }

  // 6. Explicit constraints (e.g. D > 2 * S)
  const constraintResults: IrConstraintResult[] = [];
  for (let i = 0; i < (doc.constraints ?? []).length; i += 1) {
    const c = doc.constraints![i];
    try {
      const passed = evaluateBooleanExpression(c.expression, env);
      constraintResults.push({ id: c.id, expression: c.expression, passed, message: c.message });
      if (!passed) {
        diagnostics.push({
          code: 'CONSTRAINT_VIOLATED',
          severity: 'error',
          category: 'semantic',
          path: `/constraints/${i}`,
          message: c.message ?? `Constraint '${c.id}' violated: ${c.expression}`,
        });
      }
    } catch (err) {
      const e = err instanceof ExpressionError ? err : new ExpressionError('EXPR_ERROR', String(err));
      diagnostics.push({
        code: e.code,
        severity: 'error',
        category: 'expression',
        path: `/constraints/${i}/expression`,
        message: e.message,
      });
    }
  }

  // 7. Materials
  const irMaterials: Record<string, IrMaterial> = {};
  for (const [id, m] of Object.entries(doc.materials ?? {})) {
    irMaterials[id] = {
      id,
      label: m.label ?? id,
      baseColor: m.baseColor,
      roughness: m.roughness,
      metallic: m.metallic,
      opacity: m.opacity ?? 1,
      ...(m.emissive ? { emissive: m.emissive } : {}),
      ...(m.emissiveIntensity !== undefined ? { emissiveIntensity: m.emissiveIntensity } : {}),
    };
  }

  // 8. Profiles
  const irProfiles: Record<string, IrProfileLoop> = {};
  for (const [id, p] of Object.entries(doc.profiles ?? {})) {
    const pPath = `/profiles/${id}`;
    let outerPoints: Vec2[] = [];
    let analytic: IrProfileLoop['analytic'];

    if (p.kind === 'rect') {
      const w = evalScalar(p.width, env, `${pPath}/width`, undefined, diagnostics);
      const h = evalScalar(p.height, env, `${pPath}/height`, undefined, diagnostics);
      if (w === null || h === null) continue;
      if (w <= 0 || h <= 0) {
        diagnostics.push({
          code: 'INVALID_DIMENSION',
          severity: 'error',
          category: 'semantic',
          path: pPath,
          message: `Rectangle profile '${id}' width and height must be positive (${w} x ${h})`,
        });
        continue;
      }
      outerPoints = buildRectPoints(w, h);
      analytic = { width: w, height: h };
    } else if (p.kind === 'circle') {
      const r = evalScalar(p.radius, env, `${pPath}/radius`, undefined, diagnostics);
      const segRaw = p.segments !== undefined ? evalScalar(p.segments, env, `${pPath}/segments`, undefined, diagnostics) : 32;
      if (r === null || segRaw === null) continue;
      if (r <= 0) {
        diagnostics.push({
          code: 'INVALID_DIMENSION',
          severity: 'error',
          category: 'semantic',
          path: `${pPath}/radius`,
          message: `Circle profile '${id}' radius must be positive (${r})`,
        });
        continue;
      }
      const segments = Math.max(BGD_LIMITS.minRadialSegments, Math.min(BGD_LIMITS.maxRadialSegments, Math.round(segRaw)));
      outerPoints = buildCirclePoints(r, segments);
      analytic = { radius: r, segments };
    } else {
      const rawPts: Vec2[] = [];
      let ptsValid = true;
      for (let i = 0; i < p.points.length; i += 1) {
        const x = evalScalar(p.points[i][0], env, `${pPath}/points/${i}/0`, undefined, diagnostics);
        const y = evalScalar(p.points[i][1], env, `${pPath}/points/${i}/1`, undefined, diagnostics);
        if (x === null || y === null) {
          ptsValid = false;
          continue;
        }
        rawPts.push([x, y]);
      }
      if (!ptsValid) continue;
      outerPoints = removeClosingDuplicate(rawPts);
      if (!validateSimplePolygon(outerPoints, `${pPath}/points`, `Polygon profile '${id}'`, diagnostics)) {
        continue;
      }
    }

    outerPoints = ensureWinding(outerPoints, true); // CCW
    let areaMm2 = Math.abs(signedPolygonArea(outerPoints));
    const holes: IrProfileLoop['holes'] = [];

    for (let hIdx = 0; hIdx < (p.holes ?? []).length; hIdx += 1) {
      const hole = p.holes![hIdx];
      const hPath = `${pPath}/holes/${hIdx}`;
      let holePts: Vec2[] = [];
      let meta: IrProfileLoop['holes'][number];

      if (hole.kind === 'rect') {
        const hw = evalScalar(hole.width, env, `${hPath}/width`, undefined, diagnostics);
        const hh = evalScalar(hole.height, env, `${hPath}/height`, undefined, diagnostics);
        const cx = hole.center ? evalScalar(hole.center[0], env, `${hPath}/center/0`, undefined, diagnostics) : 0;
        const cy = hole.center ? evalScalar(hole.center[1], env, `${hPath}/center/1`, undefined, diagnostics) : 0;
        if (hw === null || hh === null || cx === null || cy === null) continue;
        if (hw <= 0 || hh <= 0) {
          diagnostics.push({
            code: 'INVALID_DIMENSION',
            severity: 'error',
            category: 'semantic',
            path: hPath,
            message: `Rectangle hole width/height must be positive (${hw} x ${hh})`,
          });
          continue;
        }
        holePts = ensureWinding(buildRectPoints(hw, hh, cx, cy), false);
        meta = { kind: 'rect', points: holePts, center: [cx, cy], width: hw, height: hh };
      } else if (hole.kind === 'circle') {
        const hr = evalScalar(hole.radius, env, `${hPath}/radius`, undefined, diagnostics);
        const cx = hole.center ? evalScalar(hole.center[0], env, `${hPath}/center/0`, undefined, diagnostics) : 0;
        const cy = hole.center ? evalScalar(hole.center[1], env, `${hPath}/center/1`, undefined, diagnostics) : 0;
        const segRaw =
          hole.segments !== undefined ? evalScalar(hole.segments, env, `${hPath}/segments`, undefined, diagnostics) : 32;
        if (hr === null || cx === null || cy === null || segRaw === null) continue;
        if (hr <= 0) {
          diagnostics.push({
            code: 'INVALID_DIMENSION',
            severity: 'error',
            category: 'semantic',
            path: `${hPath}/radius`,
            message: `Circle hole radius must be positive (${hr})`,
          });
          continue;
        }
        const segments = Math.max(BGD_LIMITS.minRadialSegments, Math.min(BGD_LIMITS.maxRadialSegments, Math.round(segRaw)));
        holePts = ensureWinding(buildCirclePoints(hr, segments, cx, cy), false);
        meta = { kind: 'circle', points: holePts, center: [cx, cy], radius: hr, segments };
      } else {
        const rawHole: Vec2[] = [];
        let ok = true;
        for (let i = 0; i < hole.points.length; i += 1) {
          const x = evalScalar(hole.points[i][0], env, `${hPath}/points/${i}/0`, undefined, diagnostics);
          const y = evalScalar(hole.points[i][1], env, `${hPath}/points/${i}/1`, undefined, diagnostics);
          if (x === null || y === null) {
            ok = false;
            continue;
          }
          rawHole.push([x, y]);
        }
        if (!ok) continue;
        holePts = removeClosingDuplicate(rawHole);
        if (!validateSimplePolygon(holePts, `${hPath}/points`, `Profile hole ${hIdx}`, diagnostics)) continue;
        holePts = ensureWinding(holePts, false);
        meta = { kind: 'polygon', points: holePts };
      }

      if (!validateHoleInsideOuter(holePts, outerPoints, hPath, diagnostics)) continue;
      areaMm2 -= Math.abs(signedPolygonArea(holePts));
      holes.push(meta);
    }

    irProfiles[id] = {
      kind: p.kind,
      outerPoints,
      holes,
      areaMm2: normalizeNumber(Math.max(0, areaMm2)),
      bounds2d: computeBounds2d(outerPoints),
      ...(analytic ? { analytic } : {}),
    };
  }

  // 9. Geometry DAG validation & topological ordering
  const rawNodes = doc.geometry.nodes;
  const rawNodeMap = new Map<string, BgdGeometryNode>();
  const nodeDeps = new Map<string, string[]>();

  for (let i = 0; i < rawNodes.length; i += 1) {
    const node = rawNodes[i];
    if (rawNodeMap.has(node.id)) {
      diagnostics.push({
        code: 'DUPLICATE_NODE_ID',
        severity: 'error',
        category: 'semantic',
        path: `/geometry/nodes/${i}/id`,
        message: `Duplicate geometry node ID '${node.id}'`,
        nodeId: node.id,
      });
      continue;
    }
    rawNodeMap.set(node.id, node);
    nodeDeps.set(node.id, getNodeDeps(node));
  }

  for (let i = 0; i < rawNodes.length; i += 1) {
    const node = rawNodes[i];
    for (const dep of getNodeDeps(node)) {
      if (!rawNodeMap.has(dep)) {
        diagnostics.push({
          code: 'MISSING_NODE_REF',
          severity: 'error',
          category: 'semantic',
          path: `/geometry/nodes/${i}`,
          message: `Node '${node.id}' references missing node '${dep}'`,
          nodeId: node.id,
        });
      }
    }
    if (node.material !== undefined && !irMaterials[node.material]) {
      diagnostics.push({
        code: 'UNKNOWN_MATERIAL',
        severity: 'error',
        category: 'semantic',
        path: `/geometry/nodes/${i}/material`,
        message: `Node '${node.id}' references unknown material '${node.material}'`,
        nodeId: node.id,
      });
    }
    if (node.op === 'extrude' && !irProfiles[node.profile]) {
      diagnostics.push({
        code: 'UNKNOWN_PROFILE',
        severity: 'error',
        category: 'semantic',
        path: `/geometry/nodes/${i}/profile`,
        message: `Node '${node.id}' references missing or invalid profile '${node.profile}'`,
        nodeId: node.id,
      });
    }
  }

  // Validate outputs and representations (allow empty nodes/outputs ONLY for referenced assemblies)
  const hasAssemblyInstances = Boolean(doc.assembly?.instances && doc.assembly.instances.length > 0);
  if (doc.geometry.nodes.length === 0 && !hasAssemblyInstances) {
    diagnostics.push({
      code: 'EMPTY_GEOMETRY',
      severity: 'error',
      category: 'semantic',
      path: '/geometry/nodes',
      message: 'Document must contain at least one geometry node or assembly instance',
    });
  }
  if (doc.geometry.outputs.length === 0 && !hasAssemblyInstances) {
    diagnostics.push({
      code: 'EMPTY_OUTPUTS',
      severity: 'error',
      category: 'semantic',
      path: '/geometry/outputs',
      message: 'Document must declare at least one geometry output or assembly instance',
    });
  }
  for (let i = 0; i < doc.geometry.outputs.length; i += 1) {
    const outId = doc.geometry.outputs[i];
    if (!rawNodeMap.has(outId)) {
      diagnostics.push({
        code: 'MISSING_OUTPUT_REF',
        severity: 'error',
        category: 'semantic',
        path: `/geometry/outputs/${i}`,
        message: `Output references missing node '${outId}'`,
        nodeId: outId,
      });
    }
  }

  const availableRepresentations: Array<BgdRepresentationName | 'default'> = ['default'];
  const reps = doc.geometry.representations;
  if (reps?.coarse) {
    availableRepresentations.push('coarse');
    for (let i = 0; i < reps.coarse.length; i += 1) {
      if (!rawNodeMap.has(reps.coarse[i])) {
        diagnostics.push({
          code: 'MISSING_OUTPUT_REF',
          severity: 'error',
          category: 'semantic',
          path: `/geometry/representations/coarse/${i}`,
          message: `Representation 'coarse' references missing node '${reps.coarse[i]}'`,
        });
      }
    }
  }
  if (reps?.detailed) {
    availableRepresentations.push('detailed');
    for (let i = 0; i < reps.detailed.length; i += 1) {
      if (!rawNodeMap.has(reps.detailed[i])) {
        diagnostics.push({
          code: 'MISSING_OUTPUT_REF',
          severity: 'error',
          category: 'semantic',
          path: `/geometry/representations/detailed/${i}`,
          message: `Representation 'detailed' references missing node '${reps.detailed[i]}'`,
        });
      }
    }
  }

  const activeRepresentation: BgdRepresentationName | 'default' =
    options.representation && options.representation !== 'default' && reps?.[options.representation]
      ? options.representation
      : 'default';

  const activeOutputs =
    activeRepresentation !== 'default' && reps?.[activeRepresentation]
      ? [...reps[activeRepresentation]!]
      : [...doc.geometry.outputs];

  const orderedIds = topoSort(
    Array.from(rawNodeMap.keys()),
    nodeDeps,
    'GEOMETRY_CYCLE',
    '/geometry/nodes',
    diagnostics
  );

  // Evaluate geometry nodes in topological order
  const irNodes: IrGeometryNode[] = [];
  const irNodeMap: Record<string, IrGeometryNode> = {};
  let totalPatternInstances = 0;

  if (orderedIds) {
    for (const id of orderedIds) {
      const node = rawNodeMap.get(id)!;
      const nIdx = rawNodes.findIndex((x) => x.id === id);
      const nPath = `/geometry/nodes/${nIdx}`;

      switch (node.op) {
        case 'box': {
          const width = evalScalar(node.width, env, `${nPath}/width`, id, diagnostics);
          const depth = evalScalar(node.depth, env, `${nPath}/depth`, id, diagnostics);
          const height = evalScalar(node.height, env, `${nPath}/height`, id, diagnostics);
          if (width === null || depth === null || height === null) break;
          if (width <= 0 || depth <= 0 || height <= 0) {
            diagnostics.push({
              code: 'INVALID_DIMENSION',
              severity: 'error',
              category: 'semantic',
              path: nPath,
              message: `Box '${id}' dimensions must be positive (got ${width} x ${depth} x ${height} mm)`,
              nodeId: id,
            });
            break;
          }
          const irNode: IrGeometryNode = {
            id,
            op: 'box',
            ...(node.label ? { label: node.label } : {}),
            width,
            depth,
            height,
            ...(node.material ? { material: node.material } : {}),
            ...(node.role ? { role: node.role } : {}),
            sourceExpressions: { width: node.width, depth: node.depth, height: node.height },
            dependsOn: [],
          };
          irNodes.push(irNode);
          irNodeMap[id] = irNode;
          break;
        }
        case 'cylinder': {
          const radius = evalScalar(node.radius, env, `${nPath}/radius`, id, diagnostics);
          const height = evalScalar(node.height, env, `${nPath}/height`, id, diagnostics);
          const segRaw =
            node.radialSegments !== undefined
              ? evalScalar(node.radialSegments, env, `${nPath}/radialSegments`, id, diagnostics)
              : 48;
          if (radius === null || height === null || segRaw === null) break;
          if (radius <= 0 || height <= 0) {
            diagnostics.push({
              code: 'INVALID_DIMENSION',
              severity: 'error',
              category: 'semantic',
              path: nPath,
              message: `Cylinder '${id}' radius and height must be positive (r=${radius}, h=${height} mm)`,
              nodeId: id,
            });
            break;
          }
          const radialSegments = Math.max(
            BGD_LIMITS.minRadialSegments,
            Math.min(BGD_LIMITS.maxRadialSegments, Math.round(segRaw))
          );
          const irNode: IrGeometryNode = {
            id,
            op: 'cylinder',
            ...(node.label ? { label: node.label } : {}),
            radius,
            height,
            radialSegments,
            ...(node.material ? { material: node.material } : {}),
            ...(node.role ? { role: node.role } : {}),
            sourceExpressions: { radius: node.radius, height: node.height },
            dependsOn: [],
          };
          irNodes.push(irNode);
          irNodeMap[id] = irNode;
          break;
        }
        case 'extrude': {
          const height = evalScalar(node.height, env, `${nPath}/height`, id, diagnostics);
          const segRaw =
            node.curveSegments !== undefined
              ? evalScalar(node.curveSegments, env, `${nPath}/curveSegments`, id, diagnostics)
              : 32;
          if (height === null || segRaw === null) break;
          if (height <= 0) {
            diagnostics.push({
              code: 'INVALID_DIMENSION',
              severity: 'error',
              category: 'semantic',
              path: `${nPath}/height`,
              message: `Extrude '${id}' height must be positive (got ${height} mm)`,
              nodeId: id,
            });
            break;
          }
          const curveSegments = Math.max(
            BGD_LIMITS.minRadialSegments,
            Math.min(BGD_LIMITS.maxRadialSegments, Math.round(segRaw))
          );
          const irNode: IrGeometryNode = {
            id,
            op: 'extrude',
            ...(node.label ? { label: node.label } : {}),
            profileId: node.profile,
            height,
            curveSegments,
            ...(node.material ? { material: node.material } : {}),
            ...(node.role ? { role: node.role } : {}),
            sourceExpressions: { height: node.height },
            dependsOn: [],
          };
          irNodes.push(irNode);
          irNodeMap[id] = irNode;
          break;
        }
        case 'translate': {
          const offset = evalVec3(node.offset, env, `${nPath}/offset`, id, diagnostics);
          if (!offset) break;
          const irNode: IrGeometryNode = {
            id,
            op: 'translate',
            ...(node.label ? { label: node.label } : {}),
            source: node.source,
            offset,
            ...(node.material ? { material: node.material } : {}),
            ...(node.role ? { role: node.role } : {}),
            sourceExpressions: { offset: node.offset },
            dependsOn: [node.source],
          };
          irNodes.push(irNode);
          irNodeMap[id] = irNode;
          break;
        }
        case 'rotate': {
          const rawAxis = evalVec3(node.axis, env, `${nPath}/axis`, id, diagnostics);
          const angleDeg = evalScalar(node.angle, env, `${nPath}/angle`, id, diagnostics);
          const pivot = node.pivot ? evalVec3(node.pivot, env, `${nPath}/pivot`, id, diagnostics) : ([0, 0, 0] as Vec3);
          if (!rawAxis || angleDeg === null || !pivot) break;
          const { normalized, length } = normalizeVec3(rawAxis);
          if (length < 1e-9) {
            diagnostics.push({
              code: 'ZERO_ROTATION_AXIS',
              severity: 'error',
              category: 'semantic',
              path: `${nPath}/axis`,
              message: `Rotate '${id}' axis vector cannot be zero`,
              nodeId: id,
            });
            break;
          }
          const irNode: IrGeometryNode = {
            id,
            op: 'rotate',
            ...(node.label ? { label: node.label } : {}),
            source: node.source,
            axis: normalized,
            rawAxis,
            angleDeg,
            pivot,
            ...(node.material ? { material: node.material } : {}),
            ...(node.role ? { role: node.role } : {}),
            sourceExpressions: {
              axis: node.axis,
              angle: node.angle,
              ...(node.pivot ? { pivot: node.pivot } : {}),
            },
            dependsOn: [node.source],
          };
          irNodes.push(irNode);
          irNodeMap[id] = irNode;
          break;
        }
        case 'linearPattern': {
          const countRaw = evalScalar(node.count, env, `${nPath}/count`, id, diagnostics);
          const step = evalVec3(node.step, env, `${nPath}/step`, id, diagnostics);
          if (countRaw === null || !step) break;
          if (!Number.isInteger(countRaw) || countRaw < 1) {
            diagnostics.push({
              code: 'INVALID_PATTERN_COUNT',
              severity: 'error',
              category: 'semantic',
              path: `${nPath}/count`,
              message: `linearPattern '${id}' count must be an integer >= 1 (got ${countRaw})`,
              nodeId: id,
            });
            break;
          }
          if (countRaw > BGD_LIMITS.maxPatternCount) {
            diagnostics.push({
              code: 'PATTERN_LIMIT_EXCEEDED',
              severity: 'error',
              category: 'semantic',
              path: `${nPath}/count`,
              message: `linearPattern '${id}' count (${countRaw}) exceeds maximum (${BGD_LIMITS.maxPatternCount})`,
              nodeId: id,
            });
            break;
          }
          totalPatternInstances += countRaw;
          if (totalPatternInstances > BGD_LIMITS.maxTotalPatternInstances) {
            diagnostics.push({
              code: 'PATTERN_LIMIT_EXCEEDED',
              severity: 'error',
              category: 'semantic',
              path: nPath,
              message: `Total pattern instances (${totalPatternInstances}) exceed maximum (${BGD_LIMITS.maxTotalPatternInstances})`,
              nodeId: id,
            });
            break;
          }
          const instanceIds = Array.from({ length: countRaw }, (_, idx) => `${id}#${idx}`);
          const irNode: IrGeometryNode = {
            id,
            op: 'linearPattern',
            ...(node.label ? { label: node.label } : {}),
            source: node.source,
            count: countRaw,
            step,
            instanceIds,
            ...(node.material ? { material: node.material } : {}),
            ...(node.role ? { role: node.role } : {}),
            sourceExpressions: { count: node.count, step: node.step },
            dependsOn: [node.source],
          };
          irNodes.push(irNode);
          irNodeMap[id] = irNode;
          break;
        }
        case 'subtract':
        case 'union':
        case 'intersect': {
          const irNode: IrGeometryNode = {
            id,
            op: node.op,
            ...(node.label ? { label: node.label } : {}),
            target: node.target,
            tool: node.tool,
            ...(node.material ? { material: node.material } : {}),
            ...(node.role ? { role: node.role } : {}),
            dependsOn: [node.target, node.tool],
          };
          irNodes.push(irNode);
          irNodeMap[id] = irNode;
          break;
        }
      }
    }
  }

  // Inherit output material from nearest assigned node up the primary chain if not set on output directly
  const outputMaterialMap: Record<string, string | null> = {};
  const resolveNodeMaterial = (nodeId: string, visited = new Set<string>()): string | null => {
    if (visited.has(nodeId)) return null;
    visited.add(nodeId);
    const n = irNodeMap[nodeId];
    if (!n) return null;
    if (n.material) return n.material;
    if (n.op === 'translate' || n.op === 'rotate' || n.op === 'linearPattern') {
      return resolveNodeMaterial(n.source, visited);
    }
    if (n.op === 'subtract' || n.op === 'union' || n.op === 'intersect') {
      return resolveNodeMaterial(n.target, visited);
    }
    return null;
  };
  for (const outId of activeOutputs) {
    outputMaterialMap[outId] = resolveNodeMaterial(outId);
  }

  // 10. Connectors
  const irConnectors: IrConnector[] = [];
  const connectorIds = new Set<string>();
  const rawConnectors = doc.connectors ?? [];
  for (let i = 0; i < rawConnectors.length; i += 1) {
    const c = rawConnectors[i];
    const cPath = `/connectors/${i}`;
    if (connectorIds.has(c.id)) {
      diagnostics.push({
        code: 'DUPLICATE_CONNECTOR_ID',
        severity: 'error',
        category: 'semantic',
        path: `${cPath}/id`,
        message: `Duplicate connector ID '${c.id}'`,
      });
      continue;
    }
    connectorIds.add(c.id);

    const origin = evalVec3(c.origin, env, `${cPath}/origin`, undefined, diagnostics);
    const rawDir = evalVec3(c.direction, env, `${cPath}/direction`, undefined, diagnostics);
    const inwardOffsetMm =
      c.inwardOffset !== undefined ? evalScalar(c.inwardOffset, env, `${cPath}/inwardOffset`, undefined, diagnostics) : 0;
    if (!origin || !rawDir || inwardOffsetMm === null) continue;

    const dirNorm = normalizeVec3(rawDir);
    if (dirNorm.length < 1e-9) {
      diagnostics.push({
        code: 'ZERO_CONNECTOR_DIRECTION',
        severity: 'error',
        category: 'semantic',
        path: `${cPath}/direction`,
        message: `Connector '${c.id}' direction vector cannot be zero`,
      });
      continue;
    }

    if (c.shape === 'round') {
      const diameter = evalScalar(c.diameter, env, `${cPath}/diameter`, undefined, diagnostics);
      if (diameter === null) continue;
      if (diameter <= 0) {
        diagnostics.push({
          code: 'INVALID_DIMENSION',
          severity: 'error',
          category: 'semantic',
          path: `${cPath}/diameter`,
          message: `Round connector '${c.id}' diameter must be positive (${diameter} mm)`,
        });
        continue;
      }
      irConnectors.push({
        id: c.id,
        ...(c.label ? { label: c.label } : {}),
        domain: c.domain,
        shape: 'round',
        diameter,
        origin,
        direction: dirNorm.normalized,
        inwardOffsetMm,
      });
    } else {
      const width = evalScalar(c.width, env, `${cPath}/width`, undefined, diagnostics);
      const height = evalScalar(c.height, env, `${cPath}/height`, undefined, diagnostics);
      const rawUp = evalVec3(c.up, env, `${cPath}/up`, undefined, diagnostics);
      if (width === null || height === null || !rawUp) continue;
      if (width <= 0 || height <= 0) {
        diagnostics.push({
          code: 'INVALID_DIMENSION',
          severity: 'error',
          category: 'semantic',
          path: cPath,
          message: `Rectangular connector '${c.id}' width/height must be positive (${width} x ${height} mm)`,
        });
        continue;
      }
      const upNorm = normalizeVec3(rawUp);
      if (upNorm.length < 1e-9) {
        diagnostics.push({
          code: 'ZERO_CONNECTOR_UP',
          severity: 'error',
          category: 'semantic',
          path: `${cPath}/up`,
          message: `Rectangular connector '${c.id}' up vector cannot be zero`,
        });
        continue;
      }
      const dot =
        dirNorm.normalized[0] * upNorm.normalized[0] +
        dirNorm.normalized[1] * upNorm.normalized[1] +
        dirNorm.normalized[2] * upNorm.normalized[2];
      if (Math.abs(dot) > 1e-3) {
        diagnostics.push({
          code: 'NON_ORTHOGONAL_CONNECTOR_UP',
          severity: 'error',
          category: 'semantic',
          path: `${cPath}/up`,
          message: `Rectangular connector '${c.id}' up vector must be orthogonal to direction (dot=${dot.toFixed(4)})`,
        });
        continue;
      }
      irConnectors.push({
        id: c.id,
        ...(c.label ? { label: c.label } : {}),
        domain: c.domain,
        shape: 'rect',
        width,
        height,
        origin,
        direction: dirNorm.normalized,
        up: upNorm.normalized,
        inwardOffsetMm,
      });
    }
  }

  // Warn about unused nodes (not reachable from active outputs)
  const reachable = new Set<string>();
  const markReachable = (id: string): void => {
    if (reachable.has(id)) return;
    reachable.add(id);
    const n = irNodeMap[id];
    if (!n) return;
    for (const dep of n.dependsOn) markReachable(dep);
  };
  for (const outId of activeOutputs) markReachable(outId);
  for (const n of irNodes) {
    if (!reachable.has(n.id)) {
      diagnostics.push({
        code: 'UNUSED_GEOMETRY_NODE',
        severity: 'warning',
        category: 'semantic',
        path: '/geometry/nodes',
        message: `Node '${n.id}' is not reachable from active outputs (${activeRepresentation}) and will not be rendered`,
        nodeId: n.id,
      });
    }
  }

  const validNodeIds = new Set(irNodes.map((n) => n.id));
  const validConnectorIds = new Set(irConnectors.map((c) => c.id));
  const validMaterialIds = new Set(Object.keys(irMaterials));

  // Resolve 0.3 sections (skip flows inside resolveBgd03Sections — resolved by resolveFlows04)
  const docWithoutFlows: BgdDocument = { ...doc, flows: [] };
  const resolved03 = resolveBgd03Sections(docWithoutFlows, env, validNodeIds, validConnectorIds, diagnostics);
  const validJointIds = new Set(resolved03.kinematics.map((j) => j.id));

  // Resolve 0.4 sections
  const resolvedBehavior = resolveSignalsBehaviorDisplays(
    doc,
    env,
    validNodeIds,
    validMaterialIds,
    validJointIds,
    diagnostics
  );
  const validSignalIds = new Set(Object.keys(resolvedBehavior.signals));
  const resolvedFlows = resolveFlows04(doc, env, validConnectorIds, validSignalIds, diagnostics);
  const resolvedAssembly = resolveAssemblyPrecisionAssets(
    doc,
    env,
    validNodeIds,
    validJointIds,
    diagnostics
  );
  const resolvedConfigUI = resolveConfigurationUI(
    doc,
    resolvedParams,
    resolvedBehavior.signals,
    resolvedBehavior.behavior,
    resolvedFlows.flowsV04,
    diagnostics
  );

  // Add role='label' default on decals
  const irDecalsWithRole = resolved03.decals.map((d, idx) => ({
    ...d,
    role: doc.decals?.[idx]?.role ?? ('label' as const),
  }));

  if (diagnostics.some((d) => d.severity === 'error')) {
    return { ok: false, diagnostics, document: rawDoc, parseAndEvalMs: nowMs() - start };
  }

  // 11. Build deterministic canonical IR & hash (excludes timestamps & local paths)
  const hashPayload = {
    irVersion: '0.4.0',
    sourceSchemaVersion: rawDoc.schemaVersion,
    object: doc.object,
    activeTypeId,
    appliedOverrides,
    activeRepresentation,
    parameters: resolvedParams,
    constraints: constraintResults,
    profiles: irProfiles,
    materials: irMaterials,
    nodes: irNodes,
    outputs: activeOutputs,
    outputMaterialMap,
    connectors: irConnectors,
    views2d: resolved03.views2d,
    symbols: resolved03.symbols,
    kinematics: resolved03.kinematics,
    flows: resolvedFlows.flows,
    flowsV04: resolvedFlows.flowsV04,
    decals: irDecalsWithRole,
    signals: resolvedBehavior.signals,
    behavior: resolvedBehavior.behavior,
    displays: resolvedBehavior.displays,
    assembly: resolvedAssembly.assembly,
    precision: resolvedAssembly.precision,
    assets: resolvedAssembly.assets,
    provenance: resolvedAssembly.provenance,
    configurationUI: resolvedConfigUI,
  };
  const hash = sha256Hex(canonicalJsonStringify(hashPayload));

  const ir: BgdCanonicalIR = {
    irVersion: '0.4.0',
    hash,
    sourceSchemaVersion: rawDoc.schemaVersion,
    coordinateSystem: {
      handedness: 'right',
      upAxis: 'Z',
      lengthUnit: 'mm',
      angleUnit: 'deg',
    },
    object: doc.object,
    activeTypeId,
    availableTypes: types,
    appliedOverrides,
    activeRepresentation,
    availableRepresentations,
    parameters: resolvedParams,
    parameterOrder: paramOrder ?? [],
    constraints: constraintResults,
    profiles: irProfiles,
    materials: irMaterials,
    nodes: irNodes,
    nodeMap: irNodeMap,
    outputs: activeOutputs,
    outputMaterialMap,
    connectors: irConnectors,
    views2d: resolved03.views2d,
    symbols: resolved03.symbols,
    kinematics: resolved03.kinematics,
    flows: resolvedFlows.flows,
    flowsV04: resolvedFlows.flowsV04,
    decals: irDecalsWithRole,
    signals: resolvedBehavior.signals,
    behavior: resolvedBehavior.behavior,
    displays: resolvedBehavior.displays,
    assembly: resolvedAssembly.assembly,
    precision: resolvedAssembly.precision,
    assets: resolvedAssembly.assets,
    provenance: resolvedAssembly.provenance,
    configurationUI: resolvedConfigUI,
    migration,
  };

  return {
    ok: true,
    document: rawDoc,
    ir,
    diagnostics,
    parseAndEvalMs: nowMs() - start,
  };
}
