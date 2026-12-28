import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { compileBgd, type BgdDocument, type BgdRepresentationName } from '@bgd/core';
import {
  bgdToThreeVec3,
  buildThreeArtifactFromIr,
  buildThreeAssemblyArtifactFromIr,
  THREE_ADAPTER_CAPABILITIES,
  threeToBgdVec3,
} from '@bgd/adapter-three';
import { resolveAssemblyGraph } from '@bgd/core';
import { defaultFileCatalogRepo } from '@/lib/catalog-repo/file-catalog-repository';
import { buildModelFrom3DJson } from '@/lib/geometry3d-builder';
import type { Geometry3DSpec } from '@/lib/library-types';

interface Stage03Fixture {
  id: string;
  catalogPath: string;
  typeId?: string;
  representation?: BgdRepresentationName;
  overrides?: Record<string, number | boolean>;
  expectedParams?: Record<string, number>;
  expectedBoundsSizeMm: [number, number, number];
  expectedOutputCount: number;
  analyticVolumeMm3?: number;
  relativeVolumeTolerance?: number;
  boundsToleranceMm?: number;
  cavityProbe?: { origin: [number, number, number]; direction: [number, number, number]; expectClear: boolean };
  expectedConnectorCount?: number;
}

describe('@bgd/adapter-three coordinate mapping and capabilities', () => {
  it('round-trips canonical Z-up BGD coords through Three.js Y-up coords', () => {
    const sample: [number, number, number] = [125, -40, 310];
    const t = bgdToThreeVec3(sample);
    expect(t).toEqual([125, 310, 40]);
    const back = threeToBgdVec3(t);
    expect(back[0]).toBeCloseTo(sample[0], 6);
    expect(back[1]).toBeCloseTo(sample[1], 6);
    expect(back[2]).toBeCloseTo(sample[2], 6);
  });

  it('declares honest tessellated-mesh capabilities (not BRep)', () => {
    expect(THREE_ADAPTER_CAPABILITIES.geometryMode).toBe('tessellated-mesh');
    expect(THREE_ADAPTER_CAPABILITIES.preservesParametricHistory).toBe(false);
    expect(THREE_ADAPTER_CAPABILITIES.preservesBimSemantics).toBe(false);
    expect(THREE_ADAPTER_CAPABILITIES.supportedOperations).toContain('intersect');
    expect(THREE_ADAPTER_CAPABILITIES.supportedOperations).toContain('extrude');
    expect(THREE_ADAPTER_CAPABILITIES.supportedOperations).toContain('linearPattern');
    expect(THREE_ADAPTER_CAPABILITIES.supportedOperations).toContain('rotate');
  });
});

describe('Stage 03 analytical conformance pack built with ThreeBvhCsgAdapter', () => {
  const packPath = path.resolve(process.cwd(), 'tests/fixtures/stage03-conformance.json');
  const pack = JSON.parse(fs.readFileSync(packPath, 'utf-8')) as { fixtures: Stage03Fixture[] };

  for (const fx of pack.fixtures) {
    it(`verifies analytical fixture: ${fx.id}`, () => {
      const docPath = path.resolve(process.cwd(), fx.catalogPath);
      const doc = JSON.parse(fs.readFileSync(docPath, 'utf-8')) as BgdDocument;
      const compiled = compileBgd(doc, {
        typeId: fx.typeId,
        overrides: fx.overrides,
        representation: fx.representation,
      });
      expect(
        compiled.ok,
        `Compile failed for ${fx.id}: ${!compiled.ok ? compiled.diagnostics.map((d) => `${d.code}:${d.message}`).join(' | ') : ''}`
      ).toBe(true);
      if (!compiled.ok) return;

      if (fx.expectedParams) {
        for (const [k, expected] of Object.entries(fx.expectedParams)) {
          expect(Number(compiled.ir.parameters[k].value)).toBeCloseTo(expected, 4);
        }
      }
      if (fx.expectedConnectorCount !== undefined) {
        expect(compiled.ir.connectors.length).toBe(fx.expectedConnectorCount);
      }

      const { artifact, report } = buildThreeArtifactFromIr(compiled.ir);
      try {
        expect(report.outputCount).toBe(fx.expectedOutputCount);
        const tol = fx.boundsToleranceMm ?? 0.5;
        for (let axis = 0; axis < 3; axis++) {
          expect(
            Math.abs(report.boundsMm.size[axis] - fx.expectedBoundsSizeMm[axis]),
            `${fx.id} bounds axis ${axis}: got ${report.boundsMm.size[axis]}, expected ${fx.expectedBoundsSizeMm[axis]}`
          ).toBeLessThanOrEqual(tol);
        }

        if (fx.analyticVolumeMm3 !== undefined && fx.relativeVolumeTolerance !== undefined) {
          expect(report.volume.volumeMm3).not.toBeNull();
          const gotVol = report.volume.volumeMm3 ?? 0;
          const relErr = Math.abs(gotVol - fx.analyticVolumeMm3) / fx.analyticVolumeMm3;
          expect(
            relErr,
            `${fx.id} volume relErr=${(relErr * 100).toFixed(3)}% (got ${gotVol.toFixed(1)}, expected ${fx.analyticVolumeMm3})`
          ).toBeLessThanOrEqual(fx.relativeVolumeTolerance);
        }

        // Independent raycast cavity probe inside Three.js rootGroup
        if (fx.cavityProbe) {
          artifact.rootGroup.updateMatrixWorld(true);
          const originThree = new THREE.Vector3(...bgdToThreeVec3(fx.cavityProbe.origin));
          const dirThree = new THREE.Vector3(...bgdToThreeVec3(fx.cavityProbe.direction)).normalize();
          const raycaster = new THREE.Raycaster(originThree, dirThree);
          const hits = raycaster.intersectObjects(artifact.rootGroup.children, true);
          if (fx.cavityProbe.expectClear) {
            expect(hits.length, `${fx.id} center cavity ray must be unobstructed`).toBe(0);
          } else {
            expect(hits.length).toBeGreaterThan(0);
          }
        }
      } finally {
        artifact.dispose();
      }
    });
  }
});

describe('CSG operations and full catalog build conformance', () => {
  it('computes exact analytical overlap volume for CSG intersect', () => {
    const doc: BgdDocument = {
      schemaVersion: '0.2.0',
      object: { id: 'intersect-test', name: 'Intersect Test', category: 'bgd.test' },
      units: { length: 'mm', angle: 'deg' },
      parameters: {},
      geometry: {
        nodes: [
          { id: 'a', op: 'box', width: 100, depth: 100, height: 100 },
          { id: 'b_raw', op: 'box', width: 100, depth: 100, height: 100 },
          { id: 'b', op: 'translate', source: 'b_raw', offset: [40, 0, 0] },
          { id: 'inter', op: 'intersect', target: 'a', tool: 'b' },
        ],
        outputs: ['inter'],
      },
    };
    const res = compileBgd(doc);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const { artifact, report } = buildThreeArtifactFromIr(res.ir);
    try {
      // Overlap along X is 60mm, Y=100mm, Z=100mm -> 600,000 mm^3
      expect(report.boundsMm.size[0]).toBeCloseTo(60, 1);
      expect(report.boundsMm.size[1]).toBeCloseTo(100, 1);
      expect(report.boundsMm.size[2]).toBeCloseTo(100, 1);
      expect(report.volume.volumeMm3).toBeCloseTo(600000, -2);
    } finally {
      artifact.dispose();
    }
  });

  it('verifies Stage 02.5 mechanical precision fixtures, referenced assembly, and parametric KSD diffuser', () => {
    const bushing = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'catalog/objects/mech-concentric-bushing/object.bgd.json'), 'utf8')
    ) as BgdDocument;
    const bComp = compileBgd(bushing);
    expect(bComp.ok).toBe(true);
    if (bComp.ok) {
      const { artifact, report } = buildThreeArtifactFromIr(bComp.ir);
      try {
        expect(report.boundsMm.size[0]).toBeCloseTo(48, 0);
        expect(report.boundsMm.size[2]).toBeCloseTo(32, 0);
        expect(report.volume.volumeMm3).not.toBeNull();
        // Analytic volume: pi*(24^2 - 10^2)*8 + pi*(18^2 - 10^2)*24 = 11963.2 + 16889.2 = 28852.4 mm^3
        const analytic = Math.PI * (24 ** 2 - 10 ** 2) * 8 + Math.PI * (18 ** 2 - 10 ** 2) * 24;
        const relErr = Math.abs((report.volume.volumeMm3 ?? 0) - analytic) / analytic;
        expect(relErr).toBeLessThanOrEqual(0.03);
      } finally {
        artifact.dispose();
      }
    }

    const flange = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'catalog/objects/mech-bolted-flange/object.bgd.json'), 'utf8')
    ) as BgdDocument;
    const fComp = compileBgd(flange);
    expect(fComp.ok).toBe(true);
    if (fComp.ok) {
      const { artifact, report } = buildThreeArtifactFromIr(fComp.ir);
      try {
        expect(report.boundsMm.size[0]).toBeCloseTo(120, 0);
        expect(report.boundsMm.size[2]).toBeCloseTo(12, 0);
        const analytic = Math.PI * (60 ** 2 - 24 ** 2 - 4 * 4.5 ** 2) * 12;
        const relErr = Math.abs((report.volume.volumeMm3 ?? 0) - analytic) / analytic;
        expect(relErr).toBeLessThanOrEqual(0.035);
      } finally {
        artifact.dispose();
      }
    }

    // Verify all 3 types of mech-swept-elbow and mech-concentric-reducer
    const elbow = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'catalog/objects/mech-swept-elbow/object.bgd.json'), 'utf8')
    ) as BgdDocument;
    for (const typeId of ['DN25-90', 'DN32-90', 'DN32-45']) {
      const ec = compileBgd(elbow, { typeId });
      expect(ec.ok, `elbow ${typeId}`).toBe(true);
      if (ec.ok) {
        expect(ec.ir.connectors.length).toBe(2);
        const built = buildThreeArtifactFromIr(ec.ir);
        try {
          expect(built.report.totalTriangles).toBeGreaterThan(100);
        } finally {
          built.artifact.dispose();
        }
      }
    }

    const reducer = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'catalog/objects/mech-concentric-reducer/object.bgd.json'), 'utf8')
    ) as BgdDocument;
    for (const typeId of ['DN160-125', 'DN200-160', 'DN125-100']) {
      const rc = compileBgd(reducer, { typeId });
      expect(rc.ok, `reducer ${typeId}`).toBe(true);
      if (rc.ok) {
        expect(rc.ir.connectors.length).toBe(2);
        expect(rc.ir.sketchConstraints.every((s) => s.status === 'satisfied')).toBe(true);
        const built = buildThreeArtifactFromIr(rc.ir);
        try {
          expect(built.report.boundsMm.size[2]).toBeCloseTo(Number(rc.ir.parameters.Length.value), 0);
        } finally {
          built.artifact.dispose();
        }
      }
    }

    // Slot diffuser parametric rebuild genuinely changes physical length & connector position
    const diffDoc = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'catalog/legacy/rubim-rubim_vent_slot_diffuser_ksd.bgd.json'), 'utf8')
    ) as BgdDocument;
    // Default MountKind is 'framed' (+20 mm rim: 1020 / 1520 mm)
    const d1000 = compileBgd(diffDoc);
    const d1500 = compileBgd(diffDoc, { overrides: { LengthMm: 1500, SlotsCount: 3, SpigotDN: 160 } });
    // Frameless mount gives exact LengthMm (1000 / 1500 mm)
    const d1000Frameless = compileBgd(diffDoc, { overrides: { MountKind: 'frameless' } });
    const d1500Frameless = compileBgd(diffDoc, { overrides: { LengthMm: 1500, SlotsCount: 3, SpigotDN: 160, MountKind: 'frameless' } });
    expect(d1000.ok && d1500.ok && d1000Frameless.ok && d1500Frameless.ok).toBe(true);
    if (d1000.ok && d1500.ok && d1000Frameless.ok && d1500Frameless.ok) {
      const r1 = buildThreeArtifactFromIr(d1000.ir);
      const r2 = buildThreeArtifactFromIr(d1500.ir);
      const r1Fl = buildThreeArtifactFromIr(d1000Frameless.ir);
      const r2Fl = buildThreeArtifactFromIr(d1500Frameless.ir);
      try {
        expect(r1.report.boundsMm.size[0]).toBeCloseTo(1020, 0);
        expect(r2.report.boundsMm.size[0]).toBeCloseTo(1520, 0);
        expect(r1Fl.report.boundsMm.size[0]).toBeCloseTo(1000, 0);
        expect(r2Fl.report.boundsMm.size[0]).toBeCloseTo(1500, 0);
        expect(d1500.ir.connectors[0].shape).toBe('round');
        if (d1500.ir.connectors[0].shape === 'round') {
          expect(d1500.ir.connectors[0].diameter).toBe(160);
        }
      } finally {
        r1.artifact.dispose();
        r2.artifact.dispose();
        r1Fl.artifact.dispose();
        r2Fl.artifact.dispose();
      }
    }
  });

  it('builds every catalog object from JSON-first repository (all categories including mechanical fixtures and assemblies)', async () => {
    const root = await defaultFileCatalogRepo.listCategories();
    expect(root.totalObjects).toBeGreaterThanOrEqual(66);

    let verifiedCount = 0;
    for (const cat of root.categories) {
      const branch = await defaultFileCatalogRepo.listChildren(cat.id);
      for (const summary of branch.items) {
        const loaded = await defaultFileCatalogRepo.getDocument(summary.id);
        expect(loaded, `JSON document missing for ${summary.id}`).not.toBeNull();
        const compiled = compileBgd(loaded!.document);
        expect(
          compiled.ok,
          `Compile ${summary.id}: ${!compiled.ok ? compiled.diagnostics.map((d) => `${d.code}:${d.message}`).join(' | ') : ''}`
        ).toBe(true);
        if (!compiled.ok) continue;

        const hasAsm = Boolean(compiled.ir.assembly?.instances?.length);
        const asmGraph = hasAsm
          ? await resolveAssemblyGraph(loaded!.document, defaultFileCatalogRepo)
          : null;
        if (asmGraph) {
          expect(asmGraph.status, `Assembly graph ${summary.id}`).toBe('complete');
        }
        const { artifact, report } = asmGraph
          ? buildThreeAssemblyArtifactFromIr(compiled.ir, asmGraph.definitions)
          : buildThreeArtifactFromIr(compiled.ir);
        try {
          expect(report.outputCount, `Outputs for ${summary.id}`).toBeGreaterThanOrEqual(1);
          expect(report.totalTriangles, `Triangles for ${summary.id}`).toBeGreaterThan(0);
          for (let axis = 0; axis < 3; axis++) {
            expect(Number.isFinite(report.boundsMm.size[axis]), `${summary.id} finite axis ${axis}`).toBe(true);
            expect(report.boundsMm.size[axis], `${summary.id} positive axis ${axis}`).toBeGreaterThan(0);
          }
        } finally {
          artifact.dispose();
        }
        verifiedCount += 1;
      }
    }
    expect(verifiedCount).toBe(root.totalObjects);
  });

  it('matches legacy RuBIM extrusion + part bounding boxes using JSON-first BGD catalog documents', async () => {
    const checkList: Array<{ bgdId: string; rubimPath: string }> = [
      { bgdId: 'rubim-ekf_mrva_63a', rubimPath: 'library/Реле контроля и защиты/EKF_MRVA_63A/3d.json' },
      { bgdId: 'rubim-zentec_m303', rubimPath: 'library/Контроллеры и автоматика/ZENTEC_M303/3d.json' },
      { bgdId: 'rubim-wiren_board_8', rubimPath: 'library/Контроллеры и автоматика/WIREN_BOARD_8/3d.json' },
      { bgdId: 'rubim-abb_s201_c16', rubimPath: 'library/Автоматические выключатели/ABB_S201_C16/3d.json' },
    ];

    for (const entry of checkList) {
      const rawSpec = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), entry.rubimPath), 'utf-8')) as Geometry3DSpec;
      const spec: Geometry3DSpec = {
        ...rawSpec,
        nodes: (rawSpec.nodes ?? []).filter((n) => n.type !== 'faceLabel'),
      };
      const legacy = buildModelFrom3DJson(THREE, spec);
      legacy.group.updateMatrixWorld(true);

      // Compute legacy RuBIM bounds in mm (excluding faceLabel planes not converted to BGD)
      const legacyBox = new THREE.Box3();
      let hasLegacy = false;
      legacy.group.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (!mesh.isMesh || mesh.userData?.nodeType === 'faceLabel') return;
        const b = new THREE.Box3().setFromObject(mesh);
        if (!hasLegacy) {
          legacyBox.copy(b);
          hasLegacy = true;
        } else {
          legacyBox.union(b);
        }
      });
      const legacySize = new THREE.Vector3();
      legacyBox.getSize(legacySize).multiplyScalar(10); // 1 unit = 10 mm

      // Load strictly from JSON-first repository (ZERO SQLite dependency)
      const jsonItem = await defaultFileCatalogRepo.getDocument(entry.bgdId);
      expect(jsonItem, `${entry.bgdId} must exist in JSON catalog`).not.toBeNull();
      const compiled = compileBgd(jsonItem!.document);
      expect(compiled.ok, `Compile ${entry.bgdId}`).toBe(true);
      if (!compiled.ok) continue;

      const { artifact, report } = buildThreeArtifactFromIr(compiled.ir);
      try {
        // Legacy axes (X, Y=depth, Z=height) map to BGD (X, Y=-depth, Z=height)
        expect(Math.abs(report.boundsMm.size[0] - legacySize.x), `${entry.bgdId} size X`).toBeLessThanOrEqual(2.5);
        expect(Math.abs(report.boundsMm.size[1] - legacySize.y), `${entry.bgdId} size Y (depth)`).toBeLessThanOrEqual(2.5);
        expect(Math.abs(report.boundsMm.size[2] - legacySize.z), `${entry.bgdId} size Z (height)`).toBeLessThanOrEqual(2.5);
      } finally {
        artifact.dispose();
        legacy.group.traverse((child) => {
          const m = child as THREE.Mesh;
          if (m.geometry) m.geometry.dispose();
        });
      }
    }

    // STOUT_SVM_0003 was rebuilt in canonical BGD 0.5.0 Z-up parametric coordinates (not DIN Y-up 3d.json)
    const valveItem = await defaultFileCatalogRepo.getDocument('rubim-stout_svm_0003');
    expect(valveItem).not.toBeNull();
    const v20 = compileBgd(valveItem!.document, { typeId: 'DN20' });
    const v50 = compileBgd(valveItem!.document, { typeId: 'DN50' });
    expect(v20.ok && v50.ok).toBe(true);
    if (v20.ok && v50.ok) {
      const a20 = buildThreeArtifactFromIr(v20.ir);
      const a50 = buildThreeArtifactFromIr(v50.ir);
      try {
        expect(a20.report.boundsMm.size[0]).toBeCloseTo(80, 0);
        expect(a50.report.boundsMm.size[0]).toBeCloseTo(125, 0);
        expect(v20.ir.connectors.map((c) => c.id)).toEqual(['PIPE_MIX', 'PIPE_HOT', 'PIPE_COLD']);
        expect(v50.ir.connectors[0].origin[0]).toBeCloseTo(-62.5, 1);
      } finally {
        a20.artifact.dispose();
        a50.artifact.dispose();
      }
    }
  });

  it('builds declarative BGD kinematics, CFD flows, and decals from JSON-first repository', async () => {
    const flowDoc = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'catalog/legacy/rubim-rubim_vent_slot_diffuser_ksd.bgd.json'), 'utf8')
    ) as BgdDocument;
    const flowCompiled = compileBgd(flowDoc);
    expect(flowCompiled.ok).toBe(true);
    if (flowCompiled.ok) {
      const { artifact } = buildThreeArtifactFromIr(flowCompiled.ir);
      try {
        expect(artifact.flowsV04).not.toBeNull();
        expect(artifact.hasAnimation).toBe(true);
        artifact.setTime(1.2);
        artifact.tick(1.2, 0.016);
      } finally {
        artifact.dispose();
      }
    }

    const valveItem = await defaultFileCatalogRepo.getDocument('rubim-stout_svm_0003');
    expect(valveItem).not.toBeNull();
    const valveCompiled = compileBgd(valveItem!.document);
    expect(valveCompiled.ok).toBe(true);
    if (valveCompiled.ok) {
      const { artifact } = buildThreeArtifactFromIr(valveCompiled.ir);
      try {
        expect(artifact.kinematics).not.toBeNull();
        expect(artifact.hasAnimation).toBe(true);
        artifact.tick(2.0, 0.016);
        artifact.setJointValue('valve_dial', 90);
      } finally {
        artifact.dispose();
      }
    }

    const abbItem = await defaultFileCatalogRepo.getDocument('rubim-abb_s201_c16');
    expect(abbItem).not.toBeNull();
    const abbCompiled = compileBgd(abbItem!.document);
    expect(abbCompiled.ok).toBe(true);
    if (abbCompiled.ok) {
      const { artifact } = buildThreeArtifactFromIr(abbCompiled.ir);
      try {
        expect(artifact.kinematics).not.toBeNull();
      } finally {
        artifact.dispose();
      }
    }
  });
});
