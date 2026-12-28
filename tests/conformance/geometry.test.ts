import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { compileBgd, type BgdDocument, type BgdRepresentationName } from '@bgd/core';
import {
  bgdToThreeVec3,
  buildThreeArtifactFromIr,
  THREE_ADAPTER_CAPABILITIES,
  threeToBgdVec3,
} from '@bgd/adapter-three';
import { loadBgdCatalog, loadFullBgdCatalog } from '@/lib/catalog-data';
import { getBgdDbStats, readBgdObjectByIdFromDb } from '@/lib/bgd-db';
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

  it('builds all 18 synthetic catalog objects without errors', () => {
    const catalog = loadBgdCatalog();
    for (const item of catalog.items) {
      const compiled = compileBgd(item.document);
      expect(
        compiled.ok,
        `Compile ${item.id}: ${!compiled.ok ? compiled.diagnostics.map((d) => `${d.code}:${d.message}`).join(' | ') : ''}`
      ).toBe(true);
      if (!compiled.ok) continue;
      const { artifact, report } = buildThreeArtifactFromIr(compiled.ir);
      try {
        expect(report.outputCount, `Outputs for ${item.id}`).toBeGreaterThanOrEqual(1);
        expect(report.totalTriangles, `Triangles for ${item.id}`).toBeGreaterThan(0);
      } finally {
        artifact.dispose();
      }
    }
  });

  it('builds all 44 converted legacy RuBIM models through ThreeBvhCsgAdapter with finite bounds', () => {
    const full = loadFullBgdCatalog();
    const legacyItems = full.items.filter((i) => i.source === 'rubim-legacy');
    expect(legacyItems.length).toBe(44);

    for (const item of legacyItems) {
      const compiled = compileBgd(item.document);
      expect(
        compiled.ok,
        `Compile ${item.id}: ${!compiled.ok ? compiled.diagnostics.map((d) => `${d.code}:${d.message}`).join(' | ') : ''}`
      ).toBe(true);
      if (!compiled.ok) continue;

      const { artifact, report } = buildThreeArtifactFromIr(compiled.ir);
      try {
        expect(report.outputCount, `Outputs for ${item.id}`).toBeGreaterThanOrEqual(1);
        expect(report.totalTriangles, `Triangles for ${item.id}`).toBeGreaterThan(0);
        for (let axis = 0; axis < 3; axis++) {
          expect(Number.isFinite(report.boundsMm.size[axis]), `${item.id} finite axis ${axis}`).toBe(true);
          expect(report.boundsMm.size[axis], `${item.id} positive axis ${axis}`).toBeGreaterThan(0);
        }
      } finally {
        artifact.dispose();
      }
    }
  });

  it('matches legacy RuBIM extrusion + part bounding boxes after BGD conversion', () => {
    const checkList: Array<{ bgdId: string; rubimPath: string }> = [
      { bgdId: 'rubim-ekf_mrva_63a', rubimPath: 'library/Реле контроля и защиты/EKF_MRVA_63A/3d.json' },
      { bgdId: 'rubim-zentec_m303', rubimPath: 'library/Контроллеры и автоматика/ZENTEC_M303/3d.json' },
      { bgdId: 'rubim-wiren_board_8', rubimPath: 'library/Контроллеры и автоматика/WIREN_BOARD_8/3d.json' },
      { bgdId: 'rubim-abb_s201_c16', rubimPath: 'library/Автоматические выключатели/ABB_S201_C16/3d.json' },
      { bgdId: 'rubim-stout_svm_0003', rubimPath: 'library/Трубопроводная арматура/STOUT_SVM_0003/3d.json' },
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

      // Load from SQLite library.db and compile via @bgd/core -> ThreeBvhCsgAdapter
      const dbItem = readBgdObjectByIdFromDb(entry.bgdId);
      expect(dbItem, `${entry.bgdId} must exist in SQLite library.db`).not.toBeNull();
      const compiled = compileBgd(dbItem!.document);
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
  });

  it('persists all 62 BGD objects and connectors inside optimized SQLite library.db', () => {
    const stats = getBgdDbStats();
    expect(stats.objectsCount).toBe(62);
    expect(stats.syntheticCount).toBe(18);
    expect(stats.legacyCount).toBe(44);
    expect(stats.categoriesCount).toBe(10);
    expect(stats.connectorsCount).toBeGreaterThanOrEqual(300);
    expect(stats.freelistCount).toBe(0);
  });

  it('builds declarative BGD 0.3.0 kinematics, CFD flows, and decals in ThreeBvhCsgAdapter', () => {
    const flowItem = readBgdObjectByIdFromDb('rubim-rubim_vent_slot_diffuser_ksd');
    expect(flowItem).not.toBeNull();
    const flowCompiled = compileBgd(flowItem!.document);
    expect(flowCompiled.ok).toBe(true);
    if (flowCompiled.ok) {
      const { artifact } = buildThreeArtifactFromIr(flowCompiled.ir);
      try {
        expect(artifact.flows).not.toBeNull();
        expect(artifact.hasAnimation).toBe(true);
        artifact.tick(1.2, 0.016);
      } finally {
        artifact.dispose();
      }
    }

    const valveItem = readBgdObjectByIdFromDb('rubim-stout_svm_0003');
    expect(valveItem).not.toBeNull();
    const valveCompiled = compileBgd(valveItem!.document);
    expect(valveCompiled.ok).toBe(true);
    if (valveCompiled.ok) {
      const { artifact } = buildThreeArtifactFromIr(valveCompiled.ir);
      try {
        expect(artifact.kinematics).not.toBeNull();
        expect(artifact.decalsGroup.children.length).toBeGreaterThanOrEqual(1);
        expect(artifact.hasAnimation).toBe(true);
        artifact.tick(2.0, 0.016);
        artifact.setJointValue('valve_dial', 90);
      } finally {
        artifact.dispose();
      }
    }

    const abbItem = readBgdObjectByIdFromDb('rubim-abb_s201_c16');
    expect(abbItem).not.toBeNull();
    const abbCompiled = compileBgd(abbItem!.document);
    expect(abbCompiled.ok).toBe(true);
    if (abbCompiled.ok) {
      const { artifact } = buildThreeArtifactFromIr(abbCompiled.ir);
      try {
        expect(artifact.decalsGroup.children.length).toBeGreaterThanOrEqual(1);
        expect(artifact.kinematics).not.toBeNull();
      } finally {
        artifact.dispose();
      }
    }
  });
});
