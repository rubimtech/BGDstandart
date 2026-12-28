import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileBgd, type BgdDocument } from '@bgd/core';
import { compileTargetProfile, projectUiForTarget, summarizeUiProjection, TARGET_PROFILES } from '@bgd/adapter-sdk';

function loadJson(relPath: string): BgdDocument {
  return JSON.parse(fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8')) as BgdDocument;
}

describe('Target Profile Compiler & Declarative Configuration UI validation', () => {
  it('declares honest executionStatus across all target profiles including renga/object (A07)', () => {
    expect(TARGET_PROFILES['web/full'].executionStatus).toBe('verified-runtime');
    expect(TARGET_PROFILES['web/compact'].executionStatus).toBe('verified-runtime');
    expect(TARGET_PROFILES['renga/object'].executionStatus).toBe('contract-only');
    expect(TARGET_PROFILES['revit/family'].executionStatus).toBe('contract-only');
    expect(TARGET_PROFILES['archicad/object'].executionStatus).toBe('contract-only');
    expect(TARGET_PROFILES['freecad/mechanical'].executionStatus).toBe('contract-only');
    expect(TARGET_PROFILES['sketchup/model'].executionStatus).toBe('contract-only');
    expect(TARGET_PROFILES['blender/mesh'].executionStatus).toBe('contract-only');
  });

  it('projects EKF MRVA 63A non-destructively across web/full, revit/family, renga/object, and freecad/mechanical', () => {
    const doc = loadJson('catalog/legacy/rubim-ekf_mrva_63a.bgd.json');
    const compiled = compileBgd(doc);
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) return;

    const beforeHash = compiled.ir.hash;
    const webFull = compileTargetProfile(compiled.ir, 'web/full');
    expect(webFull.ok).toBe(true);
    expect(webFull.executionStatus).toBe('verified-runtime');
    expect(webFull.compilerVersion).toBe('0.5.0');
    expect(webFull.preserved.some((p) => p.startsWith('display:'))).toBe(true);
    expect(webFull.behaviorLosses).toHaveLength(0);

    const revit = compileTargetProfile(compiled.ir, 'revit/family');
    expect(revit.ok).toBe(true);
    expect(revit.executionStatus).toBe('contract-only');
    expect(revit.behaviorLosses.length).toBeGreaterThan(0);
    expect(revit.transformed.some((t) => t.kind === 'display')).toBe(true);
    expect(revit.preserved.some((p) => p.startsWith('connector:'))).toBe(true);

    const renga = compileTargetProfile(compiled.ir, 'renga/object');
    expect(renga.ok).toBe(true);
    expect(renga.executionStatus).toBe('contract-only');
    expect(renga.behaviorLosses.length).toBeGreaterThan(0);
    const rengaUi = summarizeUiProjection(compiled.ir.configurationUI, 'renga/object');
    expect(rengaUi.executionStatus).toBe('contract-only');
    expect(rengaUi.fields.length).toBeGreaterThan(0);

    const freecad = compileTargetProfile(compiled.ir, 'freecad/mechanical');
    expect(freecad.omitted.some((o) => o.kind === 'display')).toBe(true);

    // Source IR must NEVER be mutated
    expect(compiled.ir.hash).toBe(beforeHash);
  });

  it('preserves analytic thread specs in mechanical profiles and simplifies in BIM profiles', () => {
    const doc = loadJson('catalog/objects/mech-hex-bolt-m8/object.bgd.json');
    const compiled = compileBgd(doc);
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) return;

    const revit = compileTargetProfile(compiled.ir, 'revit/family');
    expect(revit.transformed.some((t) => t.kind === 'thread')).toBe(true);

    const fc = compileTargetProfile(compiled.ir, 'freecad/mechanical');
    expect(fc.preserved.some((p) => p.includes('M8x1.25'))).toBe(true);
  });

  it('refuses to silently omit critical mounting/connectorHost roles', () => {
    const doc = loadJson('catalog/objects/mech-bolted-flange/object.bgd.json');
    const compiled = compileBgd(doc);
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) return;

    const bad = compileTargetProfile(compiled.ir, 'revit/family', {
      droppedRolesOverride: ['connectorHost'],
    });
    expect(bad.ok).toBe(false);
    expect(bad.criticalErrors.some((e) => e.code === 'CRITICAL_ROLE_OMITTED')).toBe(true);
  });

  it('rejects invalid configurationUI bindings, editable computed fields, and self-visibility cycles', () => {
    const doc: BgdDocument = {
      schemaVersion: '0.4.0',
      object: { id: 'bad-ui', name: 'Bad UI', category: 'bgd.test' },
      units: { length: 'mm', angle: 'deg' },
      parameters: {
        W: { type: 'length', default: 100, min: 10, max: 500 },
        Area: { type: 'number', expression: 'W * 2', scope: 'computed' },
      },
      geometry: {
        nodes: [{ id: 'b', op: 'box', width: 'W', depth: 20, height: 20 }],
        outputs: ['b'],
      },
      configurationUI: {
        sections: [
          {
            id: 's1',
            label: 'Bad',
            fields: [
              { id: 'f-missing', bind: { parameter: 'NOPE' }, control: 'number' },
              { id: 'f-comp', bind: { parameter: 'Area' }, control: 'number' },
              { id: 'f-cyc', bind: { parameter: 'W' }, control: 'number', visibleWhen: 'W > 50' },
            ],
          },
        ],
      },
    };
    const res = compileBgd(doc);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      const codes = res.diagnostics.map((d) => d.code);
      expect(codes).toContain('UI_UNKNOWN_BINDING');
      expect(codes).toContain('UI_COMPUTED_FIELD_EDITABLE');
      expect(codes).toContain('UI_VISIBILITY_CYCLE');
    }

    const diffuser = loadJson('catalog/legacy/rubim-rubim_vent_slot_diffuser_ksd.bgd.json');
    const dc = compileBgd(diffuser);
    expect(dc.ok).toBe(true);
    if (dc.ok) {
      const revitUi = projectUiForTarget(dc.ir.configurationUI, 'revit/family');
      expect(revitUi.some((f) => f.status === 'fallback' && f.mappedControl === 'number')).toBe(true);
    }
  });
});
