# Capability Matrix (Stage 02.6 — BGD 0.5.0)

| Возможность / Подсистема | Статус | Доказательство / Примечание |
|---|---|---|
| BGD Schema `0.1.0`–`0.5.0` (Draft 2020-12) | `implemented & tested` | `spec/0.1–0.5/`, `tests/unit/core.test.ts`, `tests/unit/geometry-05.test.ts` |
| BGD 0.6.0 draft, повторяющиеся коннекторы и условные 2D-пины | `implemented & tested` | `spec/0.6/`, `tests/conformance/parity-invariants.test.ts` |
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
| Legacy-матрица Stage 02.7 (44 объекта) | `implemented & tested` (габариты и числа активных портов статических снимков) | `catalog/parity-report.json`, `docs/legacy-loss-matrix.md`. Семантика портов, совпадение конфигураций и остальные проверки подсистем требуют отдельных доказательств. |
| `/compare` (44-object allowlist, synced camera, `t=0/1/5s`, `3D/2D/УГО/Порты`, clock badge) | `implemented & tested` | `components/bgd/BgdCompareView.tsx`, `tests/e2e/stage026.e2e.mjs` |
| GitHub Actions CI workflow (`.github/workflows/ci.yml`) | `implemented & unverified` | Удалённые запуски [52301225708](https://github.com/rubimtech/BGDstandart/actions/runs/52301225708) и [52333340690](https://github.com/rubimtech/BGDstandart/actions/runs/52333340690) завершились `failure`; причина не диагностирована |
| Эталон точной геометрии в FreeCAD/OCCT | `implemented & tested` (девять типоразмеров втулок, фланцев и переходов) | FreeCAD 26.3.0 / OCCT 8.0.2, `reports/stage-02-7-cad-reference.json`. Общая проверка CAD-профиля в работе. |
| PostgreSQL Registry / API + MCP сервер | `planned` | Stage 03 (после решения владельца по gate) |
| Нативные адаптеры Revit / Archicad / Renga / SketchUp / Blender | `planned` | Stage 05 |
| Проектный граф: проект/участок/здание/уровни/помещения/системы | `planned` | `BgdDocument` описывает один объект; проектной и пространственной модели в Core нет ([аудит](audits/BGD_ARCHITECTURE_AUDIT_2026-12-31.md), `BGD-PROJ-01`) |
| Инженерные/физические свойства материалов и реестр величин | `planned` | `BgdMaterialDef` — только PBR-поля рендера; `BgdUnits` — только `mm`/`deg` (`BGD-DATA-01`) |
| Design Intent Layer: символические ссылки на топологию, feature-tree mapping, round-trip правок | `planned` (research) | [CAD-01](research/CAD-01_FEATURETREE.md), `BGD-CORE-01/02`; текущий `edgeSelection` — грубый enum |
| Двусторонняя верификация геометрии (IoU/симметричная разность) | `planned` | `BGD-CONF-02`; сейчас объём/габариты/отклонения |
| Legacy RuBIM-слой: граница и вывод | `impl & unverified` / legacy | Legacy API-маршруты, `lib/*`, `library.db` не покрыты BGD-тестами (`BGD-COMPAT-01`) |
| Connection Contract (типы соединений, стандарты, правила совместимости, передаваемые величины) | `planned` | Есть connectors/connectorPatterns/portBindings/mates/`flows`; типов соединений и правил совместимости нет (`BGD-CONN-01`) |
| Simulation Contract и Result Fields | `planned` | Только roadmap-документы; контрактов Case/Results/Fields нет (`BGD-SIM-01/02`) |
| Semantic model diff и incremental recompute / content-key cache | `planned` | Есть `applyBgdPatch` и legacy `/compare`; семантического diff и кэша пересчёта нет (`BGD-CORE-03`) |
| Offline-first sync / распределённый репозиторий проекта | `planned` | Файловый каталог + 10 MiB cap; нет ревизий проекта/CAS/синхронизации (`BGD-REG-01/02`, `BGD-SYNC-01`) |
| MCP над Core и SDK (Python/C#/C++/CLI) | `planned` | `/api/mcp*` — legacy RuBIM; TS-пакеты есть; `BGD-AI-01/02`, `BGD-SDK-01` |
| Сводная матрица совместимости 2026-12-31 | `reference` | [07_BGD_COMPATIBILITY_MATRIX.md](architecture-review/2026-12-31/07_BGD_COMPATIBILITY_MATRIX.md) |
