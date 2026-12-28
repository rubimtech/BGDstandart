# Capability Matrix (Stage 02.5 — BGD 0.4.0)

| Возможность / Подсистема | Статус | Примечания / Доказательство |
|---|---|---|
| BGD Schema `0.1.0` / `0.2.0` / `0.3.0` / `0.4.0` (Draft 2020-12) | `implemented & tested` | `spec/0.1–0.4/`, `tests/unit/core.test.ts` |
| Безопасный AST-движок (deg trig, `==`/`!=` enum strings, no eval) | `implemented & tested` | `packages/core/src/expression.ts`, `tests/unit/core.test.ts` |
| Миграции `0.1/0.2/0.3 → 0.4.0` + детерминированный SHA-256 IR | `implemented & tested` | `packages/core/src/migration.ts`, `tests/unit/core.test.ts` |
| Геометрия DAG (`box`, `cylinder`, `extrude`, `translate`, `rotate`, `linearPattern`, `union`, `subtract`, `intersect`) | `implemented & tested` | `packages/adapter-three/src/builder.ts`, `tests/conformance/geometry.test.ts` |
| `signals` + декларативный FSM `behavior` + `BgdBehaviorRuntime` | `implemented & tested` | `packages/core/src/behavior-runtime.ts`, `tests/unit/behavior-display-flow.test.ts` |
| Векторные `displays` (7-сегмент, LED, графики, кнопки с hit-test) | `implemented & tested` | `packages/adapter-three/src/display-renderer.ts`, EKF MRVA 63A pilot |
| 4-уровневые `flows` (Коанда/веер/вниз/вытяжка, шлейфы, вырезы, легенда) | `implemented & tested` | `packages/adapter-three/src/flow-renderer-04.ts`, Slot Diffuser pilot |
| Ссылочные `assembly` + `resolveAssemblyGraph` (дедуп, циклы, missing) | `implemented & tested` | `packages/core/src/repository.ts`, `tests/unit/catalog-lazy-assembly.test.ts` |
| Точность `precision` (допуски, посадки, аналитические резьбы M8×1.25) | `implemented & tested` | `catalog/objects/mech-*`, `tests/conformance/geometry.test.ts` |
| JSON-first `FileCatalogRepository` / `HttpCatalogRepository` + API routes | `implemented & tested` | `app/api/catalog/*`, `catalog/root.index.json` (3048 B), E2E |
| Target Profile Compiler (10 профилей, non-destructive loss report) | `implemented & tested` | `packages/adapter-sdk/src/profiles.ts`, `tests/unit/profiles-and-ui.test.ts` |
| Декларативный `configurationUI` + `BgdConfigForm` + `BgdFormDesigner` | `implemented & tested` | `packages/viewer-sdk/src/forms/BgdConfigForm.tsx`, `components/bgd/BgdFormDesigner.tsx` |
| AI-native `applyBgdPatch` с `expectedRevision` + Importer SDK контракт | `implemented & tested` | `packages/core/src/patch.ts`, `packages/adapter-sdk/src/importer.ts`, `docs/importer-sdk.md` |
| 44 legacy RuBIM в BGD `0.4.0` + `parity-report.json` + `/compare` | `implemented & tested` | 29 `full-parity`, 15 `partial-parity`, 0 `blocked` (`catalog/parity-report.json`) |
| Браузерный E2E (cold start, lazy, FSM, CFD, assembly dedup, Form Designer) | `implemented & tested` | `tests/e2e/stage025.e2e.mjs` (см. отчёт Stage 02.5) |
| FreeCAD / CadQuery / build123d BRep verification & STEP/FCStd | `blocked` | FreeCAD/Python/CadQuery не установлены локально; fixtures готовы в `tests/fixtures/freecad-conformance-fixtures.json` |
| PostgreSQL Registry / API + MCP сервер | `planned` | Stage 03 (после *standard-readiness gate*) |
| Нативные адаптеры Revit / Archicad / Renga / SketchUp / Blender | `planned` | Stage 05 |
