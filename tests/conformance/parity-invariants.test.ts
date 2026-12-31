import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileBgd, type BgdDocument } from '@bgd/core';
import { buildThreeArtifactFromIr } from '@bgd/adapter-three';
import { compareSnapshotBounds, measureBgdSnapshot, measureLegacySnapshotBounds } from '../../scripts/legacy-parity-measurements';
import type { Geometry3DSpec } from '@/lib/library-types';
import { generateManifoldConnectors, getDefaultManifoldState } from '@/lib/parametric-manifold';
import { upgradeToV02IfNeeded } from '@bgd/editor-core';
import legacyInventory from '../../catalog/legacy-inventory.manifest.json';

interface ParityItem {
  sourceCode: string;
  bgdId: string;
  parityStatus: string;
  knownLosses: string[];
  subsystems: Record<string, string>;
}

describe('Objective Legacy Parity Invariants (A02 + WP1)', () => {
  it('preserves both source radii and height for all 29 static RuBIM frusta', () => {
    let checked = 0;
    for (const entry of legacyInventory.items.filter((item) => item.honestParametricMode === 'static')) {
      const source = JSON.parse(fs.readFileSync(`library/${entry.categoryPath}/3d.json`, 'utf8')) as Geometry3DSpec;
      const frusta = source.nodes
        .filter((node) => node.type === 'cylinder')
        .filter((node) => node.radiusTopMm !== node.radiusBottomMm);
      if (frusta.length === 0) continue;
      const document: unknown = JSON.parse(fs.readFileSync(`catalog/legacy/${entry.bgdId}.bgd.json`, 'utf8'));
      const compiled = compileBgd(document);
      if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
      for (const frustum of frusta) {
        const id = `${frustum.name}_cyl`;
        const node = compiled.ir.nodeMap[id];
        if (node?.op !== 'revolve') throw new Error(`${entry.sourceCode}/${id} must be a solid of revolution`);
        expect(node.angleDeg, id).toBe(360);
        const segments = compiled.ir.profiles[node.profileId].analyticSegments;
        expect(segments?.map((segment) => segment.from), id).toEqual(expect.arrayContaining([
          [0, 0],
          [frustum.radiusBottomMm, 0],
          [frustum.radiusTopMm, frustum.heightMm],
          [0, frustum.heightMm],
        ]));
        checked += 1;
      }
      const actual = measureBgdSnapshot(document, true);
      expect(compareSnapshotBounds(measureLegacySnapshotBounds(source), actual.boundsMm).status, entry.sourceCode)
        .toBe('within-tolerance');
    }
    expect(checked).toBe(29);
  });

  it('enforces A02 invariant: zero objects marked full-parity have knownLosses or partial subsystems', () => {
    const reportPath = path.resolve(process.cwd(), 'catalog/parity-report.json');
    const report = JSON.parse(fs.readFileSync(reportPath, 'utf8')) as {
      reportVersion: string;
      summary: { total: number; contradictoryFullParityWithLosses: number };
      items: ParityItem[];
    };
    expect(report.reportVersion).toBe('2.0.0');
    expect(report.summary.total).toBe(44);
    expect(report.summary.contradictoryFullParityWithLosses).toBe(0);

    for (const item of report.items) {
      if (item.parityStatus === 'full-parity') {
        expect(item.knownLosses, `${item.sourceCode} must have 0 knownLosses for full-parity`).toHaveLength(0);
        for (const [subName, st] of Object.entries(item.subsystems)) {
          expect(
            ['equivalent', 'within-tolerance', 'not-applicable'].includes(st),
            `${item.sourceCode}.${subName}=${st} incompatible with full-parity`
          ).toBe(true);
        }
      }
    }
  });

  it('detects changed built extents with the same nominal size and leaves missing measurements unverified', () => {
    const snapshot: Geometry3DSpec = {
      version: 1,
      units: 'mm',
      coordinateSystem: 'din_center_x_back_y_center_z',
      componentCode: 'bounds-probe',
      dimensionsMm: { width: 100, depth: 25, height: 50 },
      materials: {},
      nodes: [{ type: 'box', material: 'steel', sizeMm: [100, 25, 50], positionMm: [0, 0, 0] }],
    };
    const expected = measureLegacySnapshotBounds(snapshot);
    const doc: BgdDocument = {
      schemaVersion: '0.5.0',
      object: { id: 'bounds-probe', name: 'Bounds probe', category: 'bgd.test' },
      units: { length: 'mm', angle: 'deg' },
      parameters: { W: { type: 'number', default: 100 } },
      geometry: {
        nodes: [{ id: 'body', op: 'box', width: 'W', depth: 25, height: 50 }],
        outputs: ['body'],
      },
    };
    const baseline = measureBgdSnapshot(doc, true);
    expect(baseline.diagnostics).toEqual([]);
    expect(compareSnapshotBounds(expected, baseline.boundsMm).status).toBe('within-tolerance');

    const altered = structuredClone(doc);
    altered.geometry.nodes[0] = { id: 'body', op: 'box', width: 'W+3', depth: 25, height: 50 };
    const changed = compareSnapshotBounds(expected, measureBgdSnapshot(altered, true).boundsMm);
    expect(changed.status).toBe('partial');
    expect(changed.deltaMm?.[0]).toBeCloseTo(3);
    expect(compareSnapshotBounds(null, changed.actualMm).status).toBe('unverified');
    expect(measureLegacySnapshotBounds({ ...snapshot, nodes: [] })).toBeNull();
  });

  it('rebuilds all 10 procedural legacy models across default + >=2 valid configurations with physical changes', () => {
    const proceduralFiles: Array<{ id: string; file: string }> = [
      { id: 'rubim-rubim_vent_slot_diffuser_ksd', file: 'catalog/legacy/rubim-rubim_vent_slot_diffuser_ksd.bgd.json' },
      { id: 'rubim-rubim_vent_slot_shadow_ksd', file: 'catalog/legacy/rubim-rubim_vent_slot_shadow_ksd.bgd.json' },
      { id: 'rubim-stout_svm_0003', file: 'catalog/legacy/rubim-stout_svm_0003.bgd.json' },
      { id: 'rubim-stout_svb_0008', file: 'catalog/legacy/rubim-stout_svb_0008.bgd.json' },
      { id: 'rubim-rubim_heating_manifold', file: 'catalog/legacy/rubim-rubim_heating_manifold.bgd.json' },
      { id: 'rubim-rubim_water_outlet_bar', file: 'catalog/legacy/rubim-rubim_water_outlet_bar.bgd.json' },
      { id: 'rubim-rubim_popup_floor_box', file: 'catalog/legacy/rubim-rubim_popup_floor_box.bgd.json' },
      { id: 'rubim-rubim_eui_frame_1_5p', file: 'catalog/legacy/rubim-rubim_eui_frame_1_5p.bgd.json' },
      { id: 'rubim-rubim_light_led_profile', file: 'catalog/legacy/rubim-rubim_light_led_profile.bgd.json' },
      { id: 'rubim-rubim_light_track', file: 'catalog/legacy/rubim-rubim_light_track.bgd.json' },
    ];

    for (const entry of proceduralFiles) {
      const doc = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), entry.file), 'utf8')) as BgdDocument;
      expect(doc.schemaVersion).toBe(entry.id === 'rubim-rubim_heating_manifold' ? '0.6.0' : '0.5.0');
      expect((doc.types ?? []).length, `${entry.id} must have >=2 types`).toBeGreaterThanOrEqual(2);

      const hashes = new Set<string>();
      const base = compileBgd(doc);
      expect(base.ok, `${entry.id} base compile`).toBe(true);
      if (base.ok) hashes.add(base.ir.hash);

      for (const t of (doc.types ?? []).slice(0, 3)) {
        const res = compileBgd(doc, { typeId: t.id });
        expect(res.ok, `${entry.id} type=${t.id}`).toBe(true);
        if (!res.ok) continue;
        hashes.add(res.ir.hash);
        const built = buildThreeArtifactFromIr(res.ir);
        try {
          expect(built.report.totalTriangles, `${entry.id} (${t.id}) triangles`).toBeGreaterThan(0);
        } finally {
          built.artifact.dispose();
        }
      }
      expect(hashes.size, `${entry.id} configs must produce distinct IR hashes`).toBeGreaterThanOrEqual(2);
    }
  });

  it('verifies slot diffuser multi-spigot (2..3) and end_left layout rebuild geometry and connectors', () => {
    const doc = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'catalog/legacy/rubim-rubim_vent_slot_diffuser_ksd.bgd.json'), 'utf8')
    ) as BgdDocument;

    const multi = compileBgd(doc, { typeId: 'KSD-3S-1500-2P' });
    expect(multi.ok).toBe(true);
    if (multi.ok) {
      expect(multi.ir.connectors.map((c) => c.id)).toEqual(['DUCT_1', 'DUCT_2']);
      expect(Number(multi.ir.parameters.EffSpigotCount.value)).toBe(2);
    }

    const endLeft = compileBgd(doc, { typeId: 'KSD-2S-1000-END' });
    expect(endLeft.ok).toBe(true);
    if (endLeft.ok) {
      expect(endLeft.ir.connectors.map((c) => c.id)).toEqual(['DUCT_END_1']);
      expect(endLeft.ir.connectors[0].direction).toEqual([-1, 0, 0]);
    }
  });
});

describe('BGD 0.6 repeated circuit connectors', () => {
  const document = JSON.parse(fs.readFileSync('catalog/legacy/rubim-rubim_heating_manifold.bgd.json', 'utf8')) as BgdDocument;

  it('keeps 0.5 frozen and supports the 0 and 32 repeat-count boundaries', () => {
    expect(compileBgd({ ...document, schemaVersion: '0.5.0' }).ok).toBe(false);
    expect(upgradeToV02IfNeeded(document).schemaVersion).toBe('0.6.0');
    for (const count of [0, 1, 32]) {
      const doc = structuredClone(document);
      delete doc.views2d;
      const pattern = doc.connectorPatterns![0];
      pattern.members = pattern.members.slice(0, 1);
      pattern.count = count;
      const result = compileBgd(doc);
      if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
      expect(result.ir.connectors).toHaveLength(count + 2);
      expect(result.ir.irVersion).toBe('0.5.0');
    }
  });

  it('matches the RuBIM circuit IDs and pitch at all counts and supported connection-side and valve settings', () => {
    const defaults = getDefaultManifoldState();
    for (const connectionSide of ['left', 'right'] as const) {
      for (const shutoffValveType of ['straight', 'angle'] as const) {
        for (let outletsCount = 2; outletsCount <= 12; outletsCount += 1) {
          const source = generateManifoldConnectors({ ...defaults, outletsCount, connectionSide, shutoffValveType });
          const result = compileBgd(document, { overrides: { OutletsCount: outletsCount, ConnectionSide: connectionSide, ShutoffValveType: shutoffValveType } });
          if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
          expect(result.ir.connectors.map((connector) => connector.id)).toEqual(source.map((connector) => connector.id));
          expect(result.ir.views2d.front?.pins.map((pin) => pin.connectorId)).toEqual(source.map((connector) => connector.id));
          expect(result.diagnostics.find((diagnostic) => diagnostic.code === 'UNKNOWN_PIN_CONNECTOR')).toBeUndefined();
          for (let index = 2; index < source.length; index += 2) {
            const first = source[2].pos3d!;
            const current = source[index].pos3d!;
            const supply = result.ir.connectors[index];
            const returning = result.ir.connectors[index + 1];
            expect(supply.origin[0] - result.ir.connectors[2].origin[0]).toBeCloseTo(current.x - first.x);
            expect(supply.origin[2] - returning.origin[2]).toBeCloseTo(source[index + 1].pos3d!.z - current.z);
            expect(supply.direction).toEqual([0, 0, -1]);
            expect(returning.direction).toEqual([0, 0, -1]);
          }
        }
      }
    }

    const hashes = [2, 12, 2, 12].map((OutletsCount) => {
      const result = compileBgd(document, { overrides: { OutletsCount } });
      if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
      return result.ir.hash;
    });
    expect(hashes[0]).toBe(hashes[2]);
    expect(hashes[1]).toBe(hashes[3]);
  });

  it('rejects invalid counts, collisions before guards, aggregate overflow and reserved indices', () => {
    const check = (code: string, change: (pattern: NonNullable<BgdDocument['connectorPatterns']>[number]) => void) => {
      const doc = structuredClone(document);
      change(doc.connectorPatterns![0]);
      const result = compileBgd(doc);
      expect(result.ok).toBe(false);
      expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain(code);
    };
    for (const count of [-1, 0.5, 33, 'nonexistent', '1 / 0']) {
      check('INVALID_CONNECTOR_PATTERN_COUNT', (pattern) => { pattern.count = count; });
    }
    check('CONNECTOR_PATTERN_LIMIT', (pattern) => { pattern.count = 32; });
    check('CONNECTOR_PATTERN_INDEX_CONFLICT', (pattern) => { pattern.index = 'OutletsCount'; });
    check('CONNECTOR_PATTERN_INDEX_CONFLICT', (pattern) => { pattern.index = 'sin'; });
    check('SCHEMA_VALIDATION_ERROR', (pattern) => { pattern.members[0].idTemplate = 'MISSING_MARKER'; });
    check('DUPLICATE_CONNECTOR_ID', (pattern) => {
      pattern.members[1].idTemplate = pattern.members[0].idTemplate;
      pattern.members[1].when = 'circuitIndex < 1';
    });
  });
});
