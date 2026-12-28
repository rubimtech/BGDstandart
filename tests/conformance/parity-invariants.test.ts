import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileBgd, type BgdDocument } from '@bgd/core';
import { buildThreeArtifactFromIr } from '@bgd/adapter-three';

interface ParityItem {
  sourceCode: string;
  bgdId: string;
  parityStatus: string;
  knownLosses: string[];
  subsystems: Record<string, string>;
}

describe('Objective Legacy Parity Invariants (A02 + WP1)', () => {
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
      expect(doc.schemaVersion, `${entry.id} upgraded to 0.5.0`).toBe('0.5.0');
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
