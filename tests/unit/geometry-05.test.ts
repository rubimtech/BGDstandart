import { describe, expect, it } from 'vitest';
import {
  compileBgd,
  evaluateExprValue,
  evaluateNumericScalar,
  ExpressionError,
  type BgdDocument,
} from '@bgd/core';
import { buildThreeArtifactFromIr } from '@bgd/adapter-three';

describe('BGD 0.5.0 pure expressions, profiles, extended geometry, anchors & constraints', () => {
  it('evaluates pure select(cond, a, b) expressions and rejects invalid calls', () => {
    expect(evaluateNumericScalar('select(Flag, 100, 50)', { Flag: true })).toBe(100);
    expect(evaluateNumericScalar('select(Flag, 100, 50)', { Flag: false })).toBe(50);
    expect(evaluateExprValue("select(Mode == 'end_left', 1, 2)", { Mode: 'end_left' })).toBe(1);
    expect(evaluateExprValue("select(Mode == 'end_left', 'A', 'B')", { Mode: 'side_top' })).toBe('B');
    expect(() => evaluateNumericScalar('select(true, 1)', {})).toThrow(ExpressionError);
    expect(() => evaluateNumericScalar('select(123, 1, 2)', {})).toThrow(ExpressionError);
  });

  it('evaluates contour profiles with line + arc segments and preserves analyticSegments', () => {
    const doc: BgdDocument = {
      schemaVersion: '0.5.0',
      object: { id: 'contour-slot', name: 'Rounded Slot', category: 'bgd.test' },
      units: { length: 'mm', angle: 'deg' },
      parameters: { R: { type: 'length', default: 10 }, L: { type: 'length', default: 40 } },
      profiles: {
        obround: {
          kind: 'contour',
          start: [0, '-R'],
          segments: [
            { kind: 'line', to: ['L', '-R'] },
            { kind: 'arc', to: ['L', 'R'], center: ['L', 0], ccw: true, segments: 16 },
            { kind: 'line', to: [0, 'R'] },
            { kind: 'arc', to: [0, '-R'], center: [0, 0], ccw: true, segments: 16 },
          ],
        },
      },
      geometry: {
        nodes: [{ id: 'pad', op: 'extrude', profile: 'obround', height: 5 }],
        outputs: ['pad'],
      },
    };
    const res = compileBgd(doc);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.ir.profiles.obround.analyticSegments?.length).toBe(4);
    expect(res.ir.profiles.obround.analyticSegments?.[1].kind).toBe('arc');
    // Area = L*2R + pi*R^2 = 40*20 + pi*100 = 1114.16 mm^2
    const expectedArea = 40 * 20 + Math.PI * 100;
    expect(Math.abs(res.ir.profiles.obround.areaMm2 - expectedArea) / expectedArea).toBeLessThan(0.02);

    // Negative: unclosed contour
    const unclosed = compileBgd({
      ...doc,
      profiles: {
        obround: {
          kind: 'contour',
          start: [0, 0],
          segments: [
            { kind: 'line', to: [20, 0] },
            { kind: 'line', to: [20, 10] },
          ],
        },
      },
    });
    expect(unclosed.ok).toBe(false);
    if (!unclosed.ok) {
      expect(unclosed.diagnostics.some((d) => d.code === 'CONTOUR_NOT_CLOSED')).toBe(true);
    }
  });

  it('builds full (360°) and partial (180°) revolve solids with analytical volume check', () => {
    const baseDoc: BgdDocument = {
      schemaVersion: '0.5.0',
      object: { id: 'revolve-ring', name: 'Revolved Ring', category: 'bgd.test' },
      units: { length: 'mm', angle: 'deg' },
      parameters: {
        R1: { type: 'length', default: 10 },
        R2: { type: 'length', default: 20 },
        H: { type: 'length', default: 15 },
        Deg: { type: 'angle', default: 360 },
      },
      profiles: {
        sec: {
          kind: 'polygon',
          points: [
            ['R1', 0],
            ['R2', 0],
            ['R2', 'H'],
            ['R1', 'H'],
          ],
        },
      },
      geometry: {
        nodes: [{ id: 'ring', op: 'revolve', profile: 'sec', angleDeg: 'Deg', segments: 64 }],
        outputs: ['ring'],
      },
    };

    const full = compileBgd(baseDoc);
    expect(full.ok).toBe(true);
    if (full.ok) {
      const { artifact, report } = buildThreeArtifactFromIr(full.ir);
      try {
        const expectedVol = Math.PI * (20 ** 2 - 10 ** 2) * 15;
        expect(Math.abs((report.volume.volumeMm3 ?? 0) - expectedVol) / expectedVol).toBeLessThan(0.02);
        expect(report.boundsMm.size[0]).toBeCloseTo(40, 0);
        expect(report.boundsMm.size[2]).toBeCloseTo(15, 0);
      } finally {
        artifact.dispose();
      }
    }

    const half = compileBgd(baseDoc, { overrides: { Deg: 180 } });
    expect(half.ok).toBe(true);
    if (half.ok) {
      const { artifact, report } = buildThreeArtifactFromIr(half.ir);
      try {
        const expectedVol = 0.5 * Math.PI * (20 ** 2 - 10 ** 2) * 15;
        expect(Math.abs((report.volume.volumeMm3 ?? 0) - expectedVol) / expectedVol).toBeLessThan(0.025);
        expect(report.boundsMm.size[1]).toBeCloseTo(20, 0);
      } finally {
        artifact.dispose();
      }
    }

    // Negative: axis crossing profile (negative radial coordinate)
    const bad = compileBgd(baseDoc, { overrides: { R1: -5 } });
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.diagnostics.some((d) => d.code === 'REVOLVE_AXIS_CROSSING')).toBe(true);
    }
  });

  it('builds hollow 90° swept elbow (line+arc+line) and rejects tight-bend self-intersection', () => {
    const doc: BgdDocument = {
      schemaVersion: '0.5.0',
      object: { id: 'sweep-elbow', name: 'Swept Elbow', category: 'bgd.test' },
      units: { length: 'mm', angle: 'deg' },
      parameters: {
        OuterR: { type: 'length', default: 16 },
        InnerR: { type: 'length', default: 13 },
        BendR: { type: 'length', default: 40 },
      },
      profiles: {
        pipe: {
          kind: 'circle',
          radius: 'OuterR',
          segments: 24,
          holes: [{ kind: 'circle', radius: 'InnerR', segments: 24 }],
        },
      },
      geometry: {
        nodes: [
          {
            id: 'elbow',
            op: 'sweep',
            profile: 'pipe',
            start: [0, 0, 0],
            pathSegments: [
              { kind: 'line', to: [0, 0, 20] },
              { kind: 'arc', to: ['BendR', 0, '20 + BendR'], center: ['BendR', 0, 20], normal: [0, -1, 0], ccw: false, segments: 20 },
              { kind: 'line', to: ['BendR + 20', 0, '20 + BendR'] },
            ],
          },
        ],
        outputs: ['elbow'],
      },
    };
    const res = compileBgd(doc);
    expect(res.ok).toBe(true);
    if (res.ok) {
      const { artifact, report } = buildThreeArtifactFromIr(res.ir);
      try {
        const crossArea = Math.PI * (16 ** 2 - 13 ** 2);
        const pathLen = 20 + (Math.PI / 2) * 40 + 20;
        const expectedVol = crossArea * pathLen;
        expect(Math.abs((report.volume.volumeMm3 ?? 0) - expectedVol) / expectedVol).toBeLessThan(0.06);
      } finally {
        artifact.dispose();
      }
    }

    // Negative: bend radius smaller than pipe outer radius
    const tight = compileBgd(doc, { overrides: { BendR: 10 } });
    expect(tight.ok).toBe(false);
    if (!tight.ok) {
      expect(tight.diagnostics.some((d) => d.code === 'SWEEP_SELF_INTERSECTION')).toBe(true);
    }
  });

  it('builds circularPattern, loft reducer, chamfer/fillet (+ fallback warning), and helix LODs', () => {
    // 1. circularPattern
    const patDoc: BgdDocument = {
      schemaVersion: '0.5.0',
      object: { id: 'pat-test', name: 'Circular Pattern', category: 'bgd.test' },
      units: { length: 'mm', angle: 'deg' },
      parameters: { N: { type: 'integer', default: 6 } },
      geometry: {
        nodes: [
          { id: 'peg', op: 'cylinder', radius: 4, height: 10, radialSegments: 16 },
          { id: 'peg_off', op: 'translate', source: 'peg', offset: [30, 0, 0] },
          { id: 'ring', op: 'circularPattern', source: 'peg_off', count: 'N', axisOrigin: [0, 0, 0], axisDirection: [0, 0, 1], totalAngleDeg: 360 },
        ],
        outputs: ['ring'],
      },
    };
    const pRes = compileBgd(patDoc);
    expect(pRes.ok).toBe(true);
    if (pRes.ok) {
      expect(pRes.ir.nodeMap.ring.op).toBe('circularPattern');
      if (pRes.ir.nodeMap.ring.op === 'circularPattern') {
        expect(pRes.ir.nodeMap.ring.instanceIds).toEqual(['ring[0]', 'ring[1]', 'ring[2]', 'ring[3]', 'ring[4]', 'ring[5]']);
      }
      const { artifact, report } = buildThreeArtifactFromIr(pRes.ir);
      try {
        expect(report.totalTriangles).toBeGreaterThan(200);
        expect(report.boundsMm.size[0]).toBeCloseTo(68, 0);
      } finally {
        artifact.dispose();
      }
    }

    // 2. loft frustum analytic volume = (pi * H / 3) * (R1^2 + R1*R2 + R2^2)
    const loftDoc: BgdDocument = {
      schemaVersion: '0.5.0',
      object: { id: 'loft-cone', name: 'Loft Frustum', category: 'bgd.test' },
      units: { length: 'mm', angle: 'deg' },
      parameters: {},
      profiles: {
        bot: { kind: 'circle', radius: 40, segments: 48 },
        top: { kind: 'circle', radius: 20, segments: 48 },
      },
      geometry: {
        nodes: [
          { id: 'frustum', op: 'loft', sections: [{ profile: 'bot', elevationZ: 0 }, { profile: 'top', elevationZ: 60 }], closed: true },
        ],
        outputs: ['frustum'],
      },
    };
    const lRes = compileBgd(loftDoc);
    expect(lRes.ok).toBe(true);
    if (lRes.ok) {
      const { artifact, report } = buildThreeArtifactFromIr(lRes.ir);
      try {
        const expectedVol = ((Math.PI * 60) / 3) * (40 ** 2 + 40 * 20 + 20 ** 2);
        expect(Math.abs((report.volume.volumeMm3 ?? 0) - expectedVol) / expectedVol).toBeLessThan(0.03);
      } finally {
        artifact.dispose();
      }
    }

    // 3. chamfer native cylinder vs complex boolean fallback diagnostic
    const chDoc: BgdDocument = {
      schemaVersion: '0.5.0',
      object: { id: 'ch-test', name: 'Chamfer', category: 'bgd.test' },
      units: { length: 'mm', angle: 'deg' },
      parameters: {},
      geometry: {
        nodes: [
          { id: 'cyl', op: 'cylinder', radius: 20, height: 30, radialSegments: 32 },
          { id: 'cyl_ch', op: 'chamfer', source: 'cyl', edgeSelection: 'both', size: 2 },
          { id: 'box1', op: 'box', width: 20, depth: 20, height: 20 },
          { id: 'bool_u', op: 'union', target: 'cyl', tool: 'box1' },
          { id: 'bool_ch', op: 'fillet', source: 'bool_u', edgeSelection: 'top', size: 2 },
        ],
        outputs: ['cyl_ch', 'bool_ch'],
      },
    };
    const cRes = compileBgd(chDoc);
    expect(cRes.ok).toBe(true);
    if (cRes.ok) {
      const { artifact, report } = buildThreeArtifactFromIr(cRes.ir);
      try {
        expect(report.diagnostics.some((d) => d.code === 'MESH_FEATURE_FALLBACK')).toBe(true);
      } finally {
        artifact.dispose();
      }
    }

    // 4. helix simplified vs detailed triangle count
    const hDoc: BgdDocument = {
      schemaVersion: '0.5.0',
      object: { id: 'helix-test', name: 'Helix Thread', category: 'bgd.test' },
      units: { length: 'mm', angle: 'deg' },
      parameters: {},
      geometry: {
        nodes: [
          { id: 't_coarse', op: 'helix', pitch: 1.25, turns: 8, majorRadius: 4, minorRadius: 3.3, representationMode: 'simplified' },
          { id: 't_det', op: 'helix', pitch: 1.25, turns: 8, majorRadius: 4, minorRadius: 3.3, representationMode: 'detailed' },
        ],
        outputs: ['t_det'],
        representations: { coarse: ['t_coarse'], detailed: ['t_det'] },
      },
    };
    const hc = compileBgd(hDoc, { representation: 'coarse' });
    const hd = compileBgd(hDoc, { representation: 'detailed' });
    expect(hc.ok && hd.ok).toBe(true);
    if (hc.ok && hd.ok) {
      const ac = buildThreeArtifactFromIr(hc.ir);
      const ad = buildThreeArtifactFromIr(hd.ir);
      try {
        expect(ad.report.totalTriangles).toBeGreaterThan(ac.report.totalTriangles * 5);
      } finally {
        ac.artifact.dispose();
        ad.artifact.dispose();
      }
    }
  });

  it('evaluates when guards, anchors, sketchConstraints, and asset invalidation warnings', () => {
    const doc: BgdDocument = {
      schemaVersion: '0.5.0',
      object: { id: 'guards-anchors', name: 'Guards & Anchors', category: 'bgd.test' },
      units: { length: 'mm', angle: 'deg' },
      parameters: {
        H: { type: 'length', default: 50 },
        IncludeCap: { type: 'boolean', default: false },
      },
      geometry: {
        nodes: [
          { id: 'base', op: 'box', width: 40, depth: 40, height: 'H' },
          { id: 'cap', op: 'cylinder', radius: 15, height: 10, when: 'IncludeCap' },
        ],
        outputs: ['base', 'cap'],
      },
      anchors: {
        BOT: { origin: [0, 0, 0], normal: [0, 0, -1] },
        TOP: { origin: [0, 0, 'H'], normal: [0, 0, 1] },
      },
      connectors: [
        { id: 'PORT_TOP', domain: 'mechanical', shape: 'round', diameter: 20, anchor: 'TOP' },
        { id: 'PORT_CAP', domain: 'mechanical', shape: 'round', diameter: 10, anchor: 'TOP', when: 'IncludeCap' },
      ],
      sketchConstraints: [
        { id: 'dist_h', kind: 'distance', targets: ['BOT', 'TOP'], value: 'H', tolerance: 0.1 },
        { id: 'coax', kind: 'concentric', targets: ['BOT', 'TOP'], tolerance: 0.05 },
        { id: 'ext_ref', kind: 'parallel', targets: ['edge_01', 'edge_02'] },
      ],
      assets: [
        {
          id: 'step-fallback',
          uri: 'assets/nominal.step',
          sha256: 'a'.repeat(64),
          mime: 'application/step',
          sizeBytes: 1024,
          role: 'step-brep',
          invalidateOnParameters: ['H'],
        },
      ],
    };

    const r1 = compileBgd(doc);
    expect(r1.ok).toBe(true);
    if (r1.ok) {
      expect(r1.ir.skippedNodeIds).toContain('cap');
      expect(r1.ir.outputs).toEqual(['base']);
      expect(r1.ir.connectors.map((c) => c.id)).toEqual(['PORT_TOP']);
      expect(r1.ir.connectors[0].origin).toEqual([0, 0, 50]);
      expect(r1.ir.sketchConstraints.find((s) => s.id === 'dist_h')?.status).toBe('satisfied');
      expect(r1.ir.sketchConstraints.find((s) => s.id === 'coax')?.status).toBe('satisfied');
      expect(r1.ir.sketchConstraints.find((s) => s.id === 'ext_ref')?.status).toBe('unsupported-solver');
      expect(r1.ir.invalidatedAssetIds).toEqual([]);
    }

    const r2 = compileBgd(doc, { overrides: { H: 80, IncludeCap: true } });
    expect(r2.ok).toBe(true);
    if (r2.ok) {
      expect(r2.ir.outputs).toEqual(['base', 'cap']);
      expect(r2.ir.connectors.map((c) => c.id)).toEqual(['PORT_TOP', 'PORT_CAP']);
      expect(r2.ir.invalidatedAssetIds).toEqual(['step-fallback']);
    }

    // Negative: violated sketch constraint
    const badSc = compileBgd({
      ...doc,
      sketchConstraints: [{ id: 'bad_dist', kind: 'distance', targets: ['BOT', 'TOP'], value: 999, tolerance: 0.1 }],
    });
    expect(badSc.ok).toBe(false);
    if (!badSc.ok) {
      expect(badSc.diagnostics.some((d) => d.code === 'SKETCH_CONSTRAINT_VIOLATED')).toBe(true);
    }
  });
});
