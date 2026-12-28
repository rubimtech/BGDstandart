# Changelog

## 0.4.0 — Stage 02.5 (JSON-First Lazy Catalog, Behavior/Displays/Flows, Assemblies, Config UI)

### Added
- **BGD 0.4.0 Schema & Spec**: `spec/0.4/bgd.schema.json` (Draft 2020-12), `spec/0.4/specification.md`, 4 минимальных примера (`spec/0.4/examples/`), ADR-002..004 (`docs/adr/`).
- **@bgd/core**: модули `signals`, `behavior` (FSM, `BgdBehaviorRuntime` с детерминированным Mulberry32 PRNG), `displays` (7-сегмент, LED, графики, кнопки), 4-уровневые `flows`, ссылочные `assembly`, `precision` (допуски/посадки/аналитические резьбы), контролируемые `assets`, `provenance`, нейтральный `IrConfigurationUI`, безопасные строковые литералы для `==`/`!=`, атомарный `applyBgdPatch` с `expectedRevision`, `CatalogRepository`/`DocumentRepository`/`AssetResolver` и `resolveAssemblyGraph` (дедупликация, циклы, лимиты, SHA-256).
- **@bgd/adapter-sdk**: `compileTargetProfile` (10 целевых профилей с non-destructive отчётом потерь и защитой критичных ролей `mounting`/`connectorHost`), `projectUiForTarget`, контракт Importer SDK (`docs/importer-sdk.md`).
- **@bgd/adapter-three**: общие рендереры `display-renderer.ts` (включая 3D hit-test кнопок), `flow-renderer-04.ts` (Коанда/веер/вертикально/вытяжка, шлейфы, частицы, вырезы потолок/стена), сборщик ссылочных сборок `buildThreeAssemblyArtifactFromIr`.
- **JSON-First Lazy Catalog**: `scripts/generate-catalog-index.mjs` (`root.index.json` = 3048 B, 11 branch indexes, `search.index.json` = 36039 B, 66 объектов), API `/api/catalog/*`, ленивый Viewer `/` (без SQLite на холодном старте и без полных моделей в SSR).
- **Legacy Audit & 0.4.0 Migration**: `scripts/audit-legacy-inventory.mjs` (`catalog/legacy-inventory.manifest.json`, `docs/legacy-loss-matrix.md`), `scripts/upgrade-legacy-to-040.mjs` + `scripts/bgd-04-pilots.mjs` (пилоты `EKF_MRVA_63A`, `RUBIM_VENT_SLOT_DIFFUSER_KSD`, `RUBIM_VENT_SLOT_SHADOW_KSD` и 41 остальных моделей, `catalog/parity-report.json`).
- **Declarative Config UI & Form Designer**: `BgdConfigForm` в `@bgd/viewer-sdk`, ленивый `BgdFormDesigner` в `/playground`, `upsertConfigurationUI` в `@bgd/editor-core`.
- **Comparison Tool**: `/compare` (BGD 0.4.0 vs read-only legacy reference с фиксированным временем `t`).
- **Mechanical Precision & Assembly Fixtures**: `mech-concentric-bushing`, `mech-bolted-flange`, `mech-hex-bolt-m8` (ISO 261 `M8x1.25 6g`), `mech-valve-flange-assembly`, `tests/fixtures/freecad-conformance-fixtures.json`.
- **Tests & E2E**: `tests/unit/behavior-display-flow.test.ts`, `tests/unit/catalog-lazy-assembly.test.ts` (включая benchmark на 500 записей), `tests/unit/profiles-and-ui.test.ts`, `tests/e2e/stage025.e2e.mjs`.

## 0.2.0 — Stage 01 + Stage 02 (BGD Viewer, Core 0.2, Playground, SDK)

### Added
- **Specifications**: JSON Schema Draft 2020-12 для `0.1.0` и `0.2.0` (`spec/0.1/`, `spec/0.2/`).
- **@bgd/core**: безопасный вычислитель выражений (без `eval`/`Function`), детектор дублирующихся JSON-ключей, валидация через Ajv 2020-12, миграция `0.1.0 → 0.2.0`, валидация профилей (CCW/CW, self-intersection, hole-inside-outer), топологическая сортировка параметров и DAG, ограничения (`constraints`), канонический IR и SHA-256 хеш.
- **@bgd/adapter-sdk & @bgd/adapter-three**: реальные булевы операции `subtract`/`union`/`intersect` через `three-bvh-csg`, `extrude`, `rotate` с pivot, `linearPattern`, оценка объёма с явным флагом точности.
- **Catalog & Fixtures**: 18 синтетических моделей (9 × `0.1.0`, 9 × `0.2.0`), манифест `catalog/index.json`, 12 изолированных невалидных fixtures (`lib/invalid-fixtures.ts`), 8 аналитических fixtures для Stage 03 (`tests/fixtures/stage03-conformance.json`).
- **@bgd/editor-core & @bgd/host-bridge**: Undo/Redo с coalescing, безопасное удаление/атомарное переименование узлов, защищённый `postMessage`-протокол с точным сопоставлением `origin`, `sessionId`, `instanceId`, лимитом размера/частоты и `readOnly`.
- **@bgd/viewer-sdk & UI Routes**: `/`, `/playground`, `/embed`, `/integration-demo` с единым `BgdViewer` и лёгким JSON-редактором без Monaco.
- **Tests**: Vitest-набор из 5 файлов (30 тестов: core, CSG conformance с raycast-пробами полостей, editor-core, host-bridge, package boundaries).

### Fixed
- Исправлен расчёт глубины вложенности парсера выражений (подсчёт только на скобках, вызовах функций, унарных и степенных узлах вместо каждого уровня приоритета).
- Проверка `hasSelfIntersection` вынесена перед `PROFILE_ZERO_AREA`, чтобы симметричные самопересекающиеся полигоны («бабочка») корректно диагностировались как `PROFILE_SELF_INTERSECTION`.
- Исправлена ориентация двутавра в `catalog/structures/i-beam-profile.bgd.json` (повороты `+90°` вокруг X и `+90°` вокруг Z).
