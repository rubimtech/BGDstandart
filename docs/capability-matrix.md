# Capability Matrix (Stage 02.6 — BGD 0.5.0)

| Возможность / Подсистема | Статус | Доказательство / Примечание |
|---|---|---|
| BGD Schema `0.1.0`–`0.5.0` (Draft 2020-12) | `implemented & tested` | `spec/0.1–0.5/`, `tests/unit/core.test.ts`, `tests/unit/geometry-05.test.ts` |
| Безопасный AST-движок (deg trig, `==`/`!=` strings, `select(cond, a, b)`, no eval) | `implemented & tested` | `packages/core/src/expression.ts`, `tests/unit/core.test.ts`, `tests/unit/security.test.ts` |
| Миграции `0.1–0.4 → 0.5.0` + детерминированный SHA-256 IR v0.5.0 | `implemented & tested` | `packages/core/src/migration.ts`, `tests/unit/core.test.ts` |
| Геометрия DAG: `box`, `cylinder`, `extrude`, `translate`, `rotate`, `linearPattern`, `union`, `subtract`, `intersect` | `implemented & tested` | `packages/adapter-three/src/builder.ts`, `tests/conformance/geometry.test.ts` |
| Расширенная геометрия `0.5.0`: `contour` (line/arc/holes), `revolve`, `sweep` (line/arc + self-intersection check), `circularPattern`, `when` | `implemented & tested` (web mesh) | `packages/core/src/resolve-geometry-05.ts`, `packages/adapter-three/src/geometry-05.ts`, `tests/unit/geometry-05.test.ts` |
| Расширенная геометрия `0.5.0` (часть 2): `loft`, `chamfer`/`fillet` (mesh fallback warning), `helix` (simplified/detailed), `anchors`, `sketchConstraints` | `implemented & tested` (web mesh subset) | `tests/unit/geometry-05.test.ts`, `MESH_FEATURE_FALLBACK` |
| Ссылочные вложенные сборки (2 уровня), `mates` (`fixed`/`revolute`/`prismatic`/`rigid`), config-aware BOM, `portBindings` check | `implemented & tested` | `packages/core/src/resolve-assembly-04.ts`, `packages/core/src/repository.ts`, `tests/unit/catalog-lazy-assembly.test.ts` |
| Точность `precision` (допуски, посадки, аналитические резьбы ISO 261/4017) | `implemented & tested` (intent + web mesh) | `catalog/objects/mech-*`, `tests/conformance/geometry.test.ts` |
| `signals` + декларативный FSM `behavior` + векторные `displays` + 4-уровневые `flows` | `implemented & tested` | `tests/unit/behavior-display-flow.test.ts`, E2E (`EKF_MRVA_63A`, `KSD`) |
| JSON-first `FileCatalogRepository` / `HttpCatalogRepository` + hardened Asset API (traversal/symlink/SHA/MIME) | `implemented & tested` | `lib/catalog-repo/file-catalog-repository.ts`, `tests/unit/security.test.ts`, `reports/stage-02-6-benchmarks.json` |
| Target Profile Compiler (11 профилей, включая `renga/object`) | `web/*`: `verified-runtime`; CAD/BIM/exchange: `contract-only` | `packages/adapter-sdk/src/profiles.ts`, `tests/unit/profiles-and-ui.test.ts` |
| Importer SDK контракт (`source → extraction → draft → AI patch → validate`) | `contract-only` | `packages/adapter-sdk/src/importer.ts`, `docs/importer-sdk.md` |
| Декларативный `configurationUI` + `BgdConfigForm` + upgraded `BgdFormDesigner` (tabs/sections/DnD+keyboard/RU+EN/projection/local draft/round-trip) | `implemented & tested` | `packages/viewer-sdk/src/forms/BgdConfigForm.tsx`, `components/bgd/BgdFormDesigner.tsx`, `tests/unit/editor-core.test.ts` |
| Объективная legacy-матрица (44 объекта, 7 подсистем, правило A02) | `implemented & tested` | `38 full-parity / 6 partial-parity / 0 contradictory`, `catalog/parity-report.json`, `docs/legacy-loss-matrix.md` |
| `/compare` (44-object allowlist, synced camera, `t=0/1/5s`, `3D/2D/УГО/Порты`, clock badge) | `implemented & tested` | `components/bgd/BgdCompareView.tsx`, `tests/e2e/stage026.e2e.mjs` |
| GitHub Actions CI workflow (`.github/workflows/ci.yml`) | `implemented & unverified` | Удалённые запуски [52301225708](https://github.com/rubimtech/BGDstandart/actions/runs/52301225708) и [52333340690](https://github.com/rubimtech/BGDstandart/actions/runs/52333340690) завершились `failure`; причина не диагностирована |
| FreeCAD / OCCT / CadQuery exact BRep cross-kernel conformance | `blocked` | FreeCAD/Python отсутствуют локально; `reports/cad-conformance-status.json` (`overallStatus: "blocked"`) |
| PostgreSQL Registry / API + MCP сервер | `planned` | Stage 03 (после решения владельца по gate) |
| Нативные адаптеры Revit / Archicad / Renga / SketchUp / Blender | `planned` | Stage 05 |
