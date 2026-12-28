import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  advanceBehaviorTime,
  applyBehaviorScenario,
  applyBgdPatch,
  compileBgd,
  createBehaviorRuntimeState,
  dispatchBehaviorEvent,
  evaluateBooleanExpression,
  evaluateDisplayViewModel,
  isSafePackageAssetUri,
  resetBehaviorState,
  setBehaviorSignal,
  type BgdDocument,
} from '@bgd/core';

function loadJson(relPath: string): BgdDocument {
  return JSON.parse(fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8')) as BgdDocument;
}

describe('BGD 0.4.0 Behavior, Display & Flow pilots', () => {
  it('runs deterministic EKF MRVA 63A FSM, 7-segment display states, and telemetry tick', () => {
    const doc = loadJson('catalog/legacy/rubim-ekf_mrva_63a.bgd.json');
    expect(doc.schemaVersion).toBe('0.4.0');
    expect(doc.object.parametricMode).toBe('static');
    expect(Object.keys(doc.parameters)).toHaveLength(0);

    const compiled = compileBgd(doc);
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) return;

    const ir = compiled.ir;
    expect(ir.displays.length).toBeGreaterThanOrEqual(4);
    expect(ir.behavior?.demo).toBe(true);

    const lcd = ir.displays.find((d) => d.id === 'main-lcd')!;
    expect(lcd).toBeDefined();

    // 1. Initial normal state
    const rt0 = createBehaviorRuntimeState(ir);
    expect(rt0.state).toBe('normal');
    expect(rt0.signals.powered).toBe(true);
    expect(rt0.signals.relayClosed).toBe(true);

    // Deterministic telemetry at explicit timestamp (same timestamp => identical values)
    const rtT1a = advanceBehaviorTime(ir, rt0, 1.7);
    const rtT1b = advanceBehaviorTime(ir, rt0, 1.7);
    expect(rtT1a.signals.v1).toBe(rtT1b.signals.v1);
    expect(rtT1a.signals.a1).toBe(rtT1b.signals.a1);

    // 2. Overvoltage fault scenario
    const rtFault = dispatchBehaviorEvent(ir, rt0, 'triggerFault');
    expect(rtFault.state).toBe('fault_overvoltage');
    expect(rtFault.signals.v2).toBe(274);
    expect(rtFault.signals.a1).toBe(0);
    expect(rtFault.signals.relayClosed).toBe(false);
    const vmFault = evaluateDisplayViewModel(ir, lcd, rtFault);
    expect(vmFault.powered).toBe(true);
    const l2v = vmFault.elements.find((e) => e.element.id === 'l2-v')!;
    expect(l2v.formattedValue).toBe('274');
    expect(l2v.active).toBe(true);
    expect(l2v.colorOverride).toBe('#ef4444');

    // 3. Settings mode (SET badge visible)
    const rtSet = applyBehaviorScenario(ir, rt0, 'settings_mode');
    expect(rtSet.state).toBe('set');
    const vmSet = evaluateDisplayViewModel(ir, lcd, rtSet);
    expect(vmSet.elements.some((e) => e.element.id === 'set-badge')).toBe(true);

    // 4. Power off (LCD dark, zero visible elements)
    const rtOff = dispatchBehaviorEvent(ir, rtFault, 'togglePower');
    expect(rtOff.state).toBe('off');
    const vmOff = evaluateDisplayViewModel(ir, lcd, rtOff);
    expect(vmOff.powered).toBe(false);
    expect(vmOff.elements).toHaveLength(0);

    // 5. Reset returns cleanly to normal without mutating source doc
    const rtReset = resetBehaviorState(ir);
    expect(rtReset.state).toBe('normal');
    expect(rtReset.signals.powered).toBe(true);
  });

  it('evaluates RUBIM_VENT_SLOT_DIFFUSER_KSD parametric aerodynamics and 4-layer flow modes', () => {
    const doc = loadJson('catalog/legacy/rubim-rubim_vent_slot_diffuser_ksd.bgd.json');
    expect(doc.object.parametricMode).toBe('procedural-parametric');

    const base = compileBgd(doc);
    expect(base.ok).toBe(true);
    if (!base.ok) return;

    const longer = compileBgd(doc, { overrides: { LengthMm: 1500, SlotsCount: 3, AirflowM3h: 360 } });
    expect(longer.ok).toBe(true);
    if (!longer.ok) return;

    expect(longer.ir.flowsV04).toHaveLength(1);
    expect(longer.ir.flowsV04[0].model.fidelity).toBe('analytic-empirical');
    expect(longer.ir.flowsV04[0].topology.slotLengthMm).toBe(1500);
    expect(Number(longer.ir.parameters.FreeAreaM2.value)).toBeGreaterThan(
      Number(base.ir.parameters.FreeAreaM2.value)
    );

    // In exhaust mode, throw metrics (L0.2, L0.5) hide via visibleWhen
    const rtSupply = createBehaviorRuntimeState(longer.ir);
    const rtExhaust = setBehaviorSignal(longer.ir, rtSupply, 'airflowMode', 'exhaust');
    const l02 = longer.ir.flowsV04[0].field.metrics.find((m) => m.id === 'l02')!;
    expect(evaluateBooleanExpression(l02.visibleWhen!, rtSupply.signals)).toBe(true);
    expect(evaluateBooleanExpression(l02.visibleWhen!, rtExhaust.signals)).toBe(false);
  });

  it('validates breaker toggle FSM and AVR-3 source switching', () => {
    const breakerDoc = loadJson('catalog/legacy/rubim-abb_s201_c16.bgd.json');
    const bRes = compileBgd(breakerDoc);
    expect(bRes.ok).toBe(true);
    if (bRes.ok) {
      const s0 = createBehaviorRuntimeState(bRes.ir);
      expect(s0.signals.switchOn).toBe(true);
      const s1 = dispatchBehaviorEvent(bRes.ir, s0, 'toggleSwitch');
      expect(s1.signals.switchOn).toBe(false);
    }

    const avrDoc = loadJson('catalog/legacy/rubim-ekf_avr_3.bgd.json');
    const aRes = compileBgd(avrDoc);
    expect(aRes.ok).toBe(true);
    if (aRes.ok) {
      const s0 = createBehaviorRuntimeState(aRes.ir);
      expect(s0.signals.avrSource).toBe('input1');
      const s2 = dispatchBehaviorEvent(aRes.ir, s0, 'selectInput2');
      expect(s2.signals.avrSource).toBe('input2');
      const sf = dispatchBehaviorEvent(aRes.ir, s2, 'triggerFault');
      expect(sf.signals.avrSource).toBe('fault');
    }
  });

  it('guards AI-native patch application with expectedRevision and blocks unsafe asset URIs', () => {
    const doc = loadJson('catalog/objects/mech-hex-bolt-m8/object.bgd.json');
    const stale = applyBgdPatch(doc, 3, {
      expectedRevision: 2,
      operations: [{ op: 'set', path: '/parameters/Length/default', value: 40 }],
    });
    expect(stale.ok).toBe(false);
    if (!stale.ok) expect(stale.code).toBe('REVISION_MISMATCH');

    const badPath = applyBgdPatch(doc, 1, {
      expectedRevision: 1,
      operations: [{ op: 'set', path: '/__proto__/polluted', value: true }],
    });
    expect(badPath.ok).toBe(false);

    const good = applyBgdPatch(doc, 1, {
      expectedRevision: 1,
      operations: [{ op: 'set', path: '/parameters/Length/default', value: 45 }],
    });
    expect(good.ok).toBe(true);
    if (good.ok) {
      expect(good.revision).toBe(2);
      expect(good.document.parameters.Length.default).toBe(45);
    }

    expect(isSafePackageAssetUri('assets/part.step')).toBe(true);
    expect(isSafePackageAssetUri('../secret.txt')).toBe(false);
    expect(isSafePackageAssetUri('https://evil.example/x.glb')).toBe(false);
    expect(isSafePackageAssetUri('/etc/passwd')).toBe(false);
    expect(isSafePackageAssetUri('assets\\win.bin')).toBe(false);
  });
});
