import { describe, expect, it } from 'vitest';
import {
  compileBgd,
  evaluateBooleanExpression,
  evaluateNumericScalar,
  ExpressionError,
  parseRawBgdJson,
} from '@bgd/core';
import { loadBgdCatalog, loadFullBgdCatalog } from '@/lib/catalog-data';
import { INVALID_BGD_FIXTURES } from '@/lib/invalid-fixtures';

describe('@bgd/core expression engine', () => {
  it('evaluates arithmetic, precedence, min/max/abs/round, and degree trig', () => {
    expect(evaluateNumericScalar('2 + 3 * 4', {})).toBe(14);
    expect(evaluateNumericScalar('min(12, 5, 9) + max(1, 7)', {})).toBe(12);
    expect(evaluateNumericScalar('abs(-4.5) + round(2.6)', {})).toBe(7.5);
    expect(evaluateNumericScalar('sin(90)', {})).toBeCloseTo(1, 8);
    expect(evaluateNumericScalar('cos(60)', {})).toBeCloseTo(0.5, 8);
    expect(evaluateNumericScalar('tan(45)', {})).toBeCloseTo(1, 8);
    expect(evaluateNumericScalar('D * 0.8', { D: 200 })).toBe(160);
    expect(evaluateNumericScalar('(2 * B * Tf + (H - 2 * Tf) * Tw) / 100', { B: 140, Tf: 14, H: 240, Tw: 10 })).toBe(60.4);
    expect(() => evaluateNumericScalar('if(HasHole, 12, 0)', { HasHole: true })).toThrow(ExpressionError);
  });

  it('evaluates boolean expressions and blocks forbidden identifiers', () => {
    expect(evaluateBooleanExpression('W > 100 && H >= 50', { W: 120, H: 50 })).toBe(true);
    expect(evaluateBooleanExpression('W > 100 || H < 10', { W: 80, H: 20 })).toBe(false);
    expect(evaluateBooleanExpression('!(Flag)', { Flag: false })).toBe(true);

    for (const bad of ['eval(1)', 'Function("return 1")', 'process.env', 'globalThis', 'import("fs")', 'constructor']) {
      expect(() => evaluateNumericScalar(bad, {})).toThrow(ExpressionError);
    }
  });

  it('rejects duplicate JSON keys at parse stage', () => {
    const raw = '{"schemaVersion":"0.2.0","schemaVersion":"0.1.0"}';
    const res = parseRawBgdJson(raw);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.diagnostics.some((d) => d.code === 'DUPLICATE_JSON_KEY')).toBe(true);
    }
  });
});

describe('@bgd/core compilation, migration, and determinism', () => {
  it('migrates 0.1.0 documents deterministically to canonical IR v0.4.0', () => {
    const catalog = loadBgdCatalog();
    const damper = catalog.items.find((i) => i.id === 'duct-damper-body')!;
    expect(damper.schemaVersion).toBe('0.1.0');

    const resA = compileBgd(damper.document, { typeId: 'DN200' });
    const resB = compileBgd(damper.document, { typeId: 'DN200' });
    expect(resA.ok).toBe(true);
    expect(resB.ok).toBe(true);
    if (resA.ok && resB.ok) {
      expect(resA.ir.sourceSchemaVersion).toBe('0.1.0');
      expect(resA.ir.irVersion).toBe('0.5.0');
      expect(resA.ir.migration.migrated).toBe(true);
      expect(resA.ir.hash).toBe(resB.ir.hash);
      expect(resA.ir.parameters.D.value).toBe(200);
      expect(resA.ir.parameters.L.value).toBe(160);
    }
  });

  it('enforces override priority (defaults < type < overrides) and blocks computed overrides', () => {
    const catalog = loadBgdCatalog();
    const damper = catalog.items.find((i) => i.id === 'duct-damper-body')!;

    const okRes = compileBgd(damper.document, { typeId: 'DN200', overrides: { D: 250 } });
    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      expect(okRes.ir.parameters.D.value).toBe(250);
      expect(okRes.ir.parameters.D.source).toBe('override');
      expect(okRes.ir.parameters.L.value).toBe(200);
    }

    const badRes = compileBgd(damper.document, { typeId: 'DN200', overrides: { L: 999 } });
    expect(badRes.ok).toBe(false);
    if (!badRes.ok) {
      expect(badRes.diagnostics.some((d) => d.code === 'CANNOT_OVERRIDE_COMPUTED')).toBe(true);
    }
  });

  it('detects parameter bounds and constraint violations', () => {
    const catalog = loadBgdCatalog();
    const rectDuct = catalog.items.find((i) => i.id === 'rect-duct-segment')!;

    const res = compileBgd(rectDuct.document, { overrides: { W: 20, H: 20, S: 15 } });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(
        res.diagnostics.some((d) => d.code === 'PARAMETER_OUT_OF_RANGE' || d.code === 'CONSTRAINT_VIOLATED')
      ).toBe(true);
    }
  });

  it('rejects all 12 segregated invalid BGD fixtures with expected diagnostic codes', () => {
    expect(INVALID_BGD_FIXTURES.length).toBe(12);
    for (const fx of INVALID_BGD_FIXTURES) {
      const parsed = parseRawBgdJson(fx.rawJson);
      expect(parsed.ok, `${fx.id} should parse as valid JSON`).toBe(true);
      if (!parsed.ok) continue;
      const compiled = compileBgd(parsed.value);
      expect(compiled.ok, `${fx.id} must fail compilation`).toBe(false);
      if (!compiled.ok) {
        expect(
          compiled.diagnostics.some((d) => d.code === fx.expectedCode),
          `${fx.id}: expected ${fx.expectedCode}, got ${compiled.diagnostics.map((d) => d.code).join(', ')}`
        ).toBe(true);
      }
    }
  });

  it('compiles all 18 synthetic catalog objects cleanly across every declared type and representation', () => {
    const catalog = loadBgdCatalog();
    expect(catalog.items.length).toBe(18);
    expect(catalog.manifest.categories.length).toBe(6);

    for (const item of catalog.items) {
      const baseRes = compileBgd(item.document);
      expect(
        baseRes.ok,
        `Base compile failed for ${item.id}: ${!baseRes.ok ? baseRes.diagnostics.map((d) => `${d.code}:${d.message}`).join(' | ') : ''}`
      ).toBe(true);

      for (const t of item.document.types ?? []) {
        const res = compileBgd(item.document, { typeId: t.id });
        expect(res.ok, `Compile failed for ${item.id} type=${t.id}`).toBe(true);
      }

      const reps = item.document.geometry.representations;
      if (reps?.coarse) {
        expect(compileBgd(item.document, { representation: 'coarse' }).ok, `${item.id} coarse`).toBe(true);
      }
      if (reps?.detailed) {
        expect(compileBgd(item.document, { representation: 'detailed' }).ok, `${item.id} detailed`).toBe(true);
      }
    }
  });

  it('compiles all 44 converted legacy RuBIM BGD 0.4.0/0.5.0 models with views2d and symbols', () => {
    const full = loadFullBgdCatalog();
    const legacyItems = full.items.filter((i) => i.source === 'rubim-legacy');
    expect(legacyItems.length).toBe(44);
    expect(full.items.length).toBe(62);

    for (const item of legacyItems) {
      expect(['0.4.0', '0.5.0']).toContain(item.schemaVersion);
      expect(item.legacyMeta?.sourceCode).toBeTruthy();

      const res = compileBgd(item.document);
      expect(
        res.ok,
        `Legacy compile failed for ${item.id}: ${!res.ok ? res.diagnostics.map((d) => `${d.code}:${d.message}`).join(' | ') : ''}`
      ).toBe(true);

      if (res.ok) {
        expect(res.ir.sourceSchemaVersion).toBe(item.schemaVersion);
        expect(res.ir.irVersion).toBe('0.5.0');
        expect(res.ir.nodes.length).toBeGreaterThan(0);
        expect(res.ir.views2d.front?.primitives.length ?? 0, `${item.id} views2d.front`).toBeGreaterThan(0);
        expect(res.ir.symbols.gost?.primitives.length ?? 0, `${item.id} symbols.gost`).toBeGreaterThan(0);
      }
    }
  });

  it('validates BGD 0.3.0 SVG paths, kinematic refs/bounds, decals, and flows', () => {
    const baseDoc = {
      schemaVersion: '0.3.0',
      object: { id: 'test-03', name: 'Test 0.3', category: 'bgd.test' },
      units: { length: 'mm', angle: 'deg' },
      parameters: { W: { type: 'length', default: 100 } },
      geometry: {
        nodes: [{ id: 'body', op: 'box', width: 'W', depth: 40, height: 60 }],
        outputs: ['body'],
      },
    };

    // 1. Rejects unsafe SVG path characters at schema/semantic validation
    const unsafeRes = compileBgd({
      ...baseDoc,
      views2d: {
        front: {
          widthMm: 100,
          heightMm: 60,
          viewBox: [0, 0, 100, 60],
          primitives: [{ kind: 'path', d: 'M0 0 <script>alert(1)</script>' }],
        },
      },
    });
    expect(unsafeRes.ok).toBe(false);

    // 2. Rejects unknown kinematic nodeId and inverted min/max bounds
    const badKinNode = compileBgd({
      ...baseDoc,
      kinematics: [
        {
          id: 'j1',
          kind: 'revolute',
          nodeIds: ['missing_node'],
          pivot: [0, 0, 0],
          axis: [0, 0, 1],
          minDeg: 0,
          maxDeg: 90,
          defaultDeg: 0,
        },
      ],
    });
    expect(badKinNode.ok).toBe(false);
    if (!badKinNode.ok) {
      expect(badKinNode.diagnostics.some((d) => d.code === 'UNKNOWN_KINEMATIC_NODE')).toBe(true);
    }

    const badKinBounds = compileBgd({
      ...baseDoc,
      kinematics: [
        {
          id: 'j2',
          kind: 'revolute',
          nodeIds: ['body'],
          pivot: [0, 0, 0],
          axis: [0, 0, 1],
          minDeg: 90,
          maxDeg: 10,
          defaultDeg: 45,
        },
      ],
    });
    expect(badKinBounds.ok).toBe(false);
    if (!badKinBounds.ok) {
      expect(badKinBounds.diagnostics.some((d) => d.code === 'INVALID_KINEMATIC_BOUNDS')).toBe(true);
    }

    // 3. Resolves decals and flows into canonical IR and changes IR hash deterministically
    const plainRes = compileBgd(baseDoc);
    const richRes = compileBgd({
      ...baseDoc,
      decals: [
        {
          id: 'plate',
          position: [0, -20.5, 30],
          normal: [0, -1, 0],
          up: [0, 0, 1],
          width: 40,
          height: 20,
          title: 'BGD',
          subtitle: '0.3.0',
        },
      ],
      flows: [
        {
          id: 'jet1',
          kind: 'jet',
          origin: [0, 0, 0],
          direction: [0, 0, -1],
          velocityMs: 2.5,
          jetMode: 'coanda',
        },
      ],
    });
    expect(plainRes.ok).toBe(true);
    expect(richRes.ok).toBe(true);
    if (plainRes.ok && richRes.ok) {
      expect(richRes.ir.decals.length).toBe(1);
      expect(richRes.ir.flows.length).toBe(1);
      expect(richRes.ir.hash).not.toBe(plainRes.ir.hash);
    }
  });
});
