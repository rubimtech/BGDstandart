# Changelog

## Unreleased — Stage 02.7

- Restored all 29 tapered primitives in 12 static RuBIM models using analytic revolve profiles. All 34 comparable static snapshots match the extent tolerance.

- BGD 0.6.0 draft adds repeatable connector patterns and conditional pins. The manifold now resolves 6–26 active connectors for 2–12 circuits.

- The legacy parity report records measured static mesh extents and active connector counts. `/compare` displays the report verdict for the default configuration.
- The FreeCAD/OCCT reference runner checks exact geometry for bushings, flanges and reducers and detects dimensional perturbations using independent volume calculations.
- Next.js resolves PostCSS 8.5.35 through a scoped npm override. Tailwind 4.1.18 drops the vulnerable tar dependency from Oxide. Removed the unused Firebase CLI and Tailwind Typography development dependencies.

### Documentation

- Added architecture audit, CAD-01 featuretree research and development plan; registered proposed tasks `BGD-PROJ-01`, `BGD-CORE-01`, `BGD-CORE-02`, `BGD-CONF-02`, `BGD-MECH-03`, `BGD-COMPAT-01` (docs-only, no execution authorization).
- Added the 2026-12-31 architecture review set (`docs/architecture-review/2026-12-31/00…08`): current state audit, external research (featuretree, FreeCAD-ModelContext, BHoM, cadrust, Speckle, Zoo/KCL, CADmium, STEP/ISO/NIST + additional scan), gap analysis, target architecture, new feature proposals F-01…F-18, P0–P3 roadmap, compatibility matrix and proposed ADR-P01…P13; updated TASK_GRAPH with detailed tasks and dependencies.

## 0.5.0 — Stage 02.6 (Hardening, Extended Geometry, Nested Assemblies, Objective Parity & Form Designer)

### Added
- **BGD 0.5.0 Schema & Spec**: `spec/0.5/bgd.schema.json` (Draft 2020-12), `spec/0.5/specification.md`, `spec/0.5/examples/revolve-anchor.bgd.json`, ADR-005..007 (`docs/adr/`).
- **@bgd/core**: чистая функция `select(cond, a, b)`, модуль `resolve-geometry-05.ts` (`contour`, `revolve`, `sweep` с проверкой самопересечений, `loft`, `circularPattern`, `chamfer`, `fillet`, `helix`, `anchors`, `sketchConstraints`, asset invalidation), `when` guards, config-aware BOM, декларативные `mates` (`fixed`/`revolute`/`prismatic`/`rigid`), `validateResolvedAssembly` (`portBindings`, `REVISION_CONFLICT`).
- **@bgd/adapter-three**: `geometry-05.ts` (`buildRevolveGeometry`, `buildSweepGeometry`, `buildLoftGeometry`, `buildEdgeFeatureGeometry` с `MESH_FEATURE_FALLBACK`, `buildHelixGeometry`, `cloneCircularPattern`), рекурсивный сборщик вложенных сборок с cache key по отсортированным overrides.
- **5 механических деталей `0.5.0` и 2 сборки (2-уровневая вложенная)** (всего 69 объектов / 11 категорий): `mech-concentric-bushing`, `mech-bolted-flange`, `mech-hex-bolt-m8`, `mech-swept-elbow`, `mech-concentric-reducer`, `mech-flange-bushing-subasm` (Level 2), `mech-valve-flange-assembly` (Level 1), `scripts/cad-conformance-contract.mjs` (`blocked` без FreeCAD).
- **JSON-first независимость и CI**: `.npmrc` (`legacy-peer-deps=true`), `vitest.compat.config.ts` (`test:compat-sqlite`), `tests/conformance/geometry.test.ts` без SQLite, read-only FS loader в `/api/bgd/legacy-asset`, `.github/workflows/ci.yml`, `npm run verify`, `app/icon.svg`.
- **Объективный parity (A02) и процедурная миграция (A04)**: `scripts/bgd-05-procedural-builders.mjs` (10 процедурных семейств в `0.5.0`, включая многопатрубковый `KSD` и `end_left`), `scripts/bgd-05-vector-displays.mjs`, `scripts/evaluate-parity.mjs` (`38 full-parity / 6 partial-parity / 0 contradictory`), `tests/conformance/parity-invariants.test.ts`.
- **Синхронизированный `/compare` (A03)**: allowlist на 44 объекта, нормализованная синхронизация камеры (мм ↔ см), `t=0/1/5s`, `3D/2D/УГО/Порты`, сценарии, честный классификатор часов legacy.
- **Профили адаптеров (A07) и Form Designer (A08)**: профиль `renga/object`, явный `executionStatus` (`verified-runtime` / `contract-only`), `summarizeUiProjection`, pure CRUD helpers в `@bgd/editor-core`, обновлённый `BgdFormDesigner` (вкладки, группы, DnD + `Alt+Arrow`, RU/EN, `enabledWhen`, `required`, drawer проекции, localStorage draft, JSON round-trip).
- **Безопасность, бенчмарки и E2E (WP6)**: `resolveAssetSafe` (percent-encoding, traversal, realpath symlink escape, external URI, MIME allowlist, 10 MiB, SHA-256) + CSP/nosniff headers, `tests/unit/security.test.ts`, `scripts/benchmark-catalog-and-memory.mjs`, `tests/e2e/stage026.e2e.mjs`.

## 0.4.0 — Stage 02.5 (JSON-First Lazy Catalog, Behavior/Displays/Flows, Assemblies, Config UI)

### Added
- **BGD 0.4.0 Schema & Spec**: `spec/0.4/bgd.schema.json`, `spec/0.4/specification.md`, 4 примера, ADR-002..004.
- **@bgd/core**: `signals`, `behavior` FSM, `displays`, 4-уровневые `flows`, `assembly`, `precision`, `assets`, `provenance`, `configurationUI`, `applyBgdPatch`.
- **@bgd/adapter-sdk / @bgd/adapter-three / @bgd/viewer-sdk**: целевые профили, Importer SDK контракт, `display-renderer.ts`, `flow-renderer-04.ts`, `BgdConfigForm`, минимальный `BgdFormDesigner`.

## 0.2.0 — Stage 01 + Stage 02 (BGD Viewer, Core 0.2, Playground, SDK)

### Added
- **Specifications**: `spec/0.1/`, `spec/0.2/`.
- **@bgd/core**: безопасный AST-вычислитель, проверка дублирующихся ключей JSON, Ajv 2020-12, миграция, валидация профилей, IR + SHA-256.
- **@bgd/adapter-three, @bgd/editor-core, @bgd/host-bridge, @bgd/viewer-sdk**: `three-bvh-csg`, Undo/Redo, защищённый `postMessage`-мост, `/`, `/playground`, `/embed`, `/integration-demo`.
