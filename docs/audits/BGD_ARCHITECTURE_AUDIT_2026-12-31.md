# BGD Architecture Audit — 2026-12-31

**Тип:** фактическая инвентаризация и аудит архитектуры (Architecture Review / Inventory).  
**Область:** рабочее дерево `rubimtech/BGDstandart`, ветка `work/stage-027-standard-conformance`.  
**Baseline:** HEAD `41059404951ae3bbfb927bc636dbc3146457c13a`. Рабочее дерево содержит незакоммиченные изменения Stage 02.7 (BGD 0.6.0 draft, parity evidence, CAD reference runner, security pins); они сохранены без изменений и учтены в аудите.  
**Статусы:** `PRODUCTION`, `IMPLEMENTED`, `PARTIAL`, `PROTOTYPE`, `PLANNED`, `RESEARCH`, `BLOCKED`, `DEPRECATED`.  
**Правило доказательности:** статус ставится по коду, тестам и фактическому прогону, а не по названию документа или заголовку спецификации. `PRODUCTION` не присвоен ничему: независимого промышленного подтверждения и удалённого зелёного CI нет.

Связанные документы: [план развития](../plans/2026-12-31-bgd-development-plan.md), [исследование CAD-01 / featuretree](../research/CAD-01_FEATURETREE.md), [действующая дорожная карта](../roadmap.md), [граф задач](../../TASK_GRAPH.md), [capability matrix](../capability-matrix.md), [CONFORMANCE.md](../../CONFORMANCE.md).

## 1. Метод и выполненные проверки

Проверено по исходникам: `spec/0.1–0.6`, `packages/*`, `lib/*`, `app/*`, `components/*`, `scripts/*`, `tests/*`, `catalog/*`, `docs/*`, `reports/*`, `skills/*`, `package.json`, `.github/workflows/ci.yml`.

Прогон в этом аудите (Windows x64, Node.js 24.15.0, npm 11.16.0):

| Команда | Результат |
|---|---|
| `npm run typecheck` | pass |
| `npm run lint` | pass |
| `npm test` | 69/70 pass; 1 fail: `tests/conformance/geometry.test.ts` → `builds every catalog object...` — `TestTimeoutError` на стандартном лимите 5000 ms |
| `npx vitest run tests/conformance/geometry.test.ts --testTimeout=30000` | 15/15 pass — функционального дефекта нет, дефект в бюджете времени теста |
| `npm run test:e2e`, `npm run build`, CAD-reference runner | в этом аудите не перезапускались; используются записи [STAGE_02_7_EVIDENCE.md](../../reports/STAGE_02_7_EVIDENCE.md) и [stage-02-7-cad-reference.json](../../reports/stage-02-7-cad-reference.json) |

Ограничения аудита: SiteAPP и внешние репозитории (кроме CAD-01) не проверялись; runtime-поведение браузера и FreeCAD/OCCT воспроизводились только по имеющимся отчётам с привязкой к SHA/версиям.

## 2. Что физически есть в репозитории

- **Спецификации:** `spec/0.1`–`spec/0.5` (JSON Schema Draft 2020-12 + текст), `spec/0.6` (draft: `connectorPatterns`, условные 2D-пины, `when`; IR остаётся 0.5.0).
- **Core (`packages/core`):** `compile.ts` (компилятор и резолверы), `expression.ts` (безопасный AST без `eval`), `migration.ts`, `schema.ts`, `repository.ts` (каталог, вложенные сборки, BOM, порты), `resolve-geometry-05.ts`, `resolve-assembly-04.ts`, `resolve-behavior-04.ts`, `resolve-flows-04.ts`, `resolve-config-ui-04.ts`, `resolve-connector-patterns.ts` (untracked, 0.6), `patch.ts` (`applyBgdPatch` с `expectedRevision`), `limits.ts`, `hash.ts`, `types.ts`.
- **SDK/адаптеры:** `adapter-sdk` (11 профилей, UI projection, Importer SDK — контракт), `adapter-three` (тесселированная сетка, булевы операции, displays/flows), `viewer-sdk` (Viewer, Inspector, ConfigForm, VectorRenderer), `editor-core`, `host-bridge`.
- **Каталог:** 69 объектов в 11 категориях; 93 файла; JSON-first ленивые индексы (`root.index.json`, `categories/*`, `search.index.json`). 44 legacy-объекта в `catalog/legacy/` (22 × 0.4.0, 21 × 0.5.0, 1 × 0.6.0 по README).
- **Веб-приложение:** маршруты `/`, `/playground`, `/compare`, `/embed`, `/integration-demo`; API каталога `/api/catalog/*` и `/api/bgd/legacy-asset`; **плюс** legacy API `/api/convert`, `/api/library/*`, `/api/mcp`, `/api/mcp/external`, `/api/plugin/revit`, `/api/ai/copilot`, `/api/schemes`, `/api/studio/*`.
- **Legacy-слой:** `lib/` содержит RuBIM-конвертеры, `library-db`, `bgd-db`, генераторы Revit/Archicad/ГДЛ, `mcp-client`, `ai-copilot-tools`, параметрические legacy-модели; `components/` — legacy-компоненты (LibraryWorkspace, BimStudioWorkspace, CadConvertModal и др.), из которых страницами используется только `Component3DViewer` в `/compare`.
- **Скрипты:** генерация/ миграция каталога (`upgrade-legacy-to-040.mjs`, `generate-catalog-index.mjs`, `convert-library-to-bgd.mjs`), parity (`evaluate-parity.mjs`, `legacy-parity-measurements.ts`), CAD reference (`cad-conformance-contract.mjs`, `cad-reference-freecad.py`), бенчмарки, пилоты 0.4/0.5.
- **Тесты:** 11 файлов, 70 unit/conformance-тестов; 2 e2e-сценария (`stage025`, `stage026`); optional SQLite-compat.
- **Документация:** ADR-001…010, RFC-EXCH-01/02, RFC-PORTS-01, 16 доменных roadmap-документов, экспортный baseline, стратегические mandate-документы, 11 BGD-native Skills + 2 legacy Skill.
- **CI:** `.github/workflows/ci.yml` (JSON-first verify + optional SQLite); удалённые прогоны `52301225708` и `52333340690` завершились `failure`, причина не диагностирована.

## 3. Матрица фактического состояния

### 3.1 Ядро, схема, контракты

| Направление | Статус | Доказательство | Ограничения / расхождение |
|---|---|---|---|
| JSON Schema 0.1–0.5 + Ajv Draft 2020-12 | IMPLEMENTED | `spec/0.1–0.5/`, `packages/core/src/schema.ts`, `tests/unit/core.test.ts` | Baseline заморожен; семантическая валидация живёт в `compile.ts`, не в JSON Schema |
| BGD 0.6.0 draft (повторяющиеся коннекторы, условные 2D-пины) | PARTIAL (in-review) | `spec/0.6/`, `resolve-connector-patterns.ts`, `tests/conformance/parity-invariants.test.ts` (44 сценария коллектора) | Draft; миграционной политики 0.5→0.6 нет; проверка геометрии/посадки портов и метаданных интерфейса не завершена ([evidence](../../reports/STAGE_02_7_EVIDENCE.md)) |
| Миграции 0.1–0.4 → 0.5, канонический IR v0.5.0, SHA-256 | IMPLEMENTED | `migration.ts`, `hash.ts`, `tests/unit/core.test.ts` | 0.6.0 сохраняет форму IR 0.5.0; произвольные будущие расширения без миграционного пути |
| Безопасный AST выражений, `select`, guards `when`, типы/параметры | IMPLEMENTED | `expression.ts`, `compile.ts`, `tests/unit/security.test.ts` | Нет решателя ограничений (см. ниже) |
| Идентификаторы, ссылки `{id, revision, sha256?}`, dedup/циклы/лимиты, `expectedRevision` patch | IMPLEMENTED | `repository.ts`, `resolve-assembly-04.ts`, `patch.ts`, `tests/unit/catalog-lazy-assembly.test.ts` | Нет сквозного контракта identity-mapping источник↔BGD (EXCH-02 принят, не реализован) |
| Вложенные сборки (2 уровня), mates, config-aware BOM, `portBindings` | PARTIAL | `resolve-assembly-04.ts`, `repository.ts`, тесты | Циклические/связанные mate-цепочки → `UNSUPPORTED_CONSTRAINT_SOLVER`; overrides копируются литералами, не как выражения родителя; сетевой/native solver отсутствует |
| `sketchConstraints` | PARTIAL | `resolve-geometry-05.ts` | Только проверка относительно anchors (`satisfied`/`violated`); произвольный эскиз не решается (`SKETCH_CONSTRAINT_UNSUPPORTED_SOLVER`) |
| Коннекторы: round/rect, домены, 2D-пины, `connectorPatterns` | IMPLEMENTED (0.6 — draft) | `types.ts`, `resolve-connector-patterns.ts`, тесты | Лимиты 0..32 и ≤64 кандидатов; стабильность ID при изменении count заявлена и покрыта сценариями; полная семантика/позиционирование — открыто |
| Материалы и физические свойства | PARTIAL | `BgdMaterialDef` в `types.ts` | Только PBR-поля рендера (`baseColor`, `roughness`, `metallic`, `opacity`, `emissive`); инженерных/физических свойств и реестра величин нет (`BGD-DATA-01` — planned) |
| Единицы и системы координат | PARTIAL | `BgdUnits` (`length: 'mm'`, `angle: 'deg'`), `docs/geometry-conventions.md` | Только length/angle; нет массы/времени/температуры/давления/расхода и т.д.; CRS/georeferencing отсутствует (`BGD-GIS-01` proposed) |
| Проектный граф: проект/участок/здание/уровни/помещения/системы | PLANNED | Mandate-документы `docs/BGD_COMPLETE_...md`, `docs/BGD_GIS_...md` | `BgdDocument` описывает один объект/компонент; в Core нет проекта/уровней/помещений/систем; задача-владелец не зарегистрирована → предложена `BGD-PROJ-01` |
| Provenance и asset refs | PARTIAL | `BgdAssetRefDef`, `BgdProvenanceDef`, `resolve-geometry-05.ts` (`ASSET_INVALIDATED_BY_OVERRIDE`) | `knownLosses` — свободные строки; структурированный mapping/loss-контракт — только RFC/ADR (EXCH-02), реализации нет |
| Exchange preservation (IFC/STEP/glTF/SVG/DXF) | PLANNED | `docs/EXCHANGE_FORMATS_BASELINE.md`, RFC-EXCH-01/02, ADR-008/009 | Ни одного BGD importer/exporter; legacy `lib/cad-converter.ts` выдаёт RuBIM-артефакты, не `BgdDocument`; реализация gated |

### 3.2 Геометрия и точность

| Направление | Статус | Доказательство | Ограничения / расхождение |
|---|---|---|---|
| Web mesh DAG: box/cylinder/extrude/translate/rotate/linearPattern/union/subtract/intersect | IMPLEMENTED | `adapter-three/src/builder.ts`, `tests/conformance/geometry.test.ts` | Тесселированная сетка (`tessellated-mesh`), не BRep |
| Расширенная геометрия 0.5: contour (line/arc/holes), revolve, sweep, loft, circularPattern, helix (LOD), chamfer/fillet, anchors | IMPLEMENTED (web subset) | `resolve-geometry-05.ts`, `adapter-three/src/geometry-05.ts`, `tests/unit/geometry-05.test.ts` | Сложные chamfer/fillet → `MESH_FEATURE_FALLBACK`; helix simplified/detailed — приближённые представления; loft только внешний контур + один центральный hole |
| Точная BRep-геометрия (FreeCAD/OCCT) | PARTIAL / PROTOTYPE | `reports/stage-02-7-cad-reference.json`: 9 типоразмеров (втулки, фланцы, переходы), max |ΔV| = 4.66e-10 мм³; пороги 0.001 мм и 1e-8 | Только reference runner для 3 семейств; 3 из 6 fixtures не покрыты (резьбовой болт, отвод, вложенная сборка); общего CAD-профиля/адаптера нет |
| Модель точности: tolerance/threads/ISO 261, 4017 | IMPLEMENTED (intent + web mesh) | `BgdPrecisionDef`, `resolve-geometry-05.ts`, `catalog/objects/mech-*`, тесты | Аналитическая резьба — представление intent; BRep-подтверждение не выполнено |
| Верификация восстановления геометрии | PLANNED | parity/ CAD-reference (volume, bbox, extents), CONFORMANCE | Нет двусторонней проверки (симметричная разность/IoU с доверительным интервалом); объём/габариты могут скрывать компенсирующие ошибки → `BGD-CONF-02` |
| Design intent layer: символические ссылки на грани/рёбра, feature-tree mapping, round-trip правок | RESEARCH → PLANNED | Аудит + [CAD-01](../research/CAD-01_FEATURETREE.md) | `edgeSelection` — грубый enum (`top/bottom/both/all-planar`); нет query-селекторов, решаемых по живой геометрии цели; нет соответствия BGD feature ↔ native feature цели; нет чтения правок по имени |

### 3.3 Хранение, API, адаптеры, приложение

| Направление | Статус | Доказательство | Ограничения / расхождение |
|---|---|---|---|
| JSON-first каталог, lazy indexes, repository interfaces | IMPLEMENTED & tested | `lib/catalog-repo/*`, `repository.ts`, `tests/unit/security.test.ts` | Локальный репозиторий; 10 MiB cap и MIME allowlist — осознанная защита, не масштабируемый registry |
| Immutable revisions, dependency lock, offline closure | PLANNED | `BGD-REG-01` | Нет реализации; `{id, revision, sha256}` — основа, но нет упаковки/проверки closure |
| PostgreSQL Registry/API, assets, search, entitlements | PLANNED | `BGD-REG-02` | Stage 03, за GATE-00 |
| MCP над Core | PLANNED | `BGD-AI-01` | `/api/mcp` и `/api/mcp/external` — legacy RuBIM MCP-роуты, не типизированные BGD-инструменты |
| SDK: TS/JS пакеты | IMPLEMENTED | `packages/core`, `adapter-sdk`, `adapter-three`, `viewer-sdk`, `editor-core`, `host-bridge` | Браузерный/Node TS; нет Python/.NET/C++ SDK, CLI-пакета |
| Importer SDK | PARTIAL (contract-only) | `packages/adapter-sdk/src/importer.ts`, `docs/importer-sdk.md` | Контракт и типы, не pipeline |
| Target Profile Compiler, 11 профилей | IMPLEMENTED (contracts) | `packages/adapter-sdk/src/profiles.ts`, `tests/unit/profiles-and-ui.test.ts` | Только `web/full` и `web/compact` — `verified-runtime` по отчётам проекта; 9 `contract-only` |
| Native CAD/BIM адаптеры (FreeCAD, Revit, Archicad, Renga, SketchUp, Blender, glTF, STEP, IFC) | PLANNED | `ADAPTER_REGISTRY.md`, roadmap Stage 04/05 | Нет исполняемых адаптеров; legacy `lib/revit-family-generator.ts`, `archicad-gdl-generator.ts` — строковые/blueprint-генераторы RuBIM, не adapter-sdk реализации |
| Viewer Next.js/Three.js: `/`, `/playground`, `/compare`, `/embed`, `/integration-demo` | IMPLEMENTED & tested (по отчётам) | `components/bgd/*`, `packages/viewer-sdk`, `tests/e2e/stage026.e2e.mjs` | E2E в этом аудите не перезапускался; `/compare` использует legacy `Component3DViewer` и 44-object allowlist |
| `/compare` 3D/2D/УГО/Порты, legacy clock | IMPLEMENTED & tested | `components/bgd/BgdCompareView.tsx`, `reports/STAGE_02_7_EVIDENCE.md` | Только 44 legacy-объекта, read-only; parity по статическим снимкам (см. ниже) |
| Legacy parity 44 объектов | PARTIAL | `docs/legacy-loss-matrix.md`, `catalog/parity-report.json` | Подтверждены габариты и число активных портов 34 статических снимков; остались сопоставление конфигураций 10 объектов, семантика/позиция/направление портов, геометрия, динамика, 2D и УГО |
| SiteAPP интеграция | PLANNED | `docs/BGD_COMPLETE_...md` §6 | В репозитории нет кода/контрактных тестов; существует только план/мандат |
| Расчётные модули (CFD/свет/тепло/акустика/энергия) | PLANNED | `BGD-SIM-01/02`, `ROADMAP_BGD_SIMULATION_AND_SOLVER_CONTRACTS.md` | Нет solver-контрактов/результатов/полей; legacy `lib/ventilation-cfd-3d.ts` не является BGD-контрактом |
| AI copilot | PROTOTYPE / legacy | `app/api/ai/copilot/route.ts`, `lib/ai-copilot-tools.ts`, `@google/genai` | Вне BGD-контрактов, не покрыт conformance; дублирует будущие AI-01/02; требует явной границы/кварана |
| Документация, ADR, RFC, Skills | IMPLEMENTED (docs) | `docs/`, `skills/`, `AGENTS.md` | 11 BGD-native Skills созданы как процедуры; валидация Skills на реальных задачах/средах не завершена |
| CI (GitHub Actions) | BLOCKED / unverified | `.github/workflows/ci.yml`, удалённые runs | Failure не диагностирован; локальный `verify` — по отчёту; в этом аудите `npm test` дал 1 timeout-flake |
| Legacy RuBIM слой в том же репозитории | PARTIAL / legacy | `lib/*`, `app/api/library|convert|mcp|plugin|studio|ai/*`, `components/*`, `library.db` | Двойной стек форматов и зависимостей (`dxf-parser`, `occt-import-js`, `@google/genai`, `jszip`), не покрыт BGD-тестами; часть UI-компонентов не подключена к маршрутам → `BGD-COMPAT-01` |

## 4. Архитектурные пробелы (сводно)

1. **Нет проектной и пространственной модели.** `BgdDocument` — документ одного объекта; проекта, участка, здания, уровней, помещений, систем, фаз, дисциплин и ревизий проекта нет. Это главный разрыв между заявленным «complete engineering project standard» и текущим ядром.
2. **Нет Design Intent Layer для топологии и переноса истории.** BGD хранит параметры и DAG операций, но ссылки на рёбра/грани для `fillet`/`chamfer` задаются грубым enum; нет символических запросов, разрешаемых по живой геометрии; нет соответствия BGD-операция ↔ нативный feature цели; нет чтения правок по имени. Следствие: невозможно доказать редактируемость дерева построения в целевом CAD после round-trip (см. CAD-01).
3. **Верификация геометрии односторонняя.** Сравнение по объёму/габаритам/отклонениям без двусторонней симметричной разности/IoU и без явных вердиктов `VERIFIED/PARTIAL/REFUSED`.
4. **Материалы и размерности не инженерные.** PBR-поля и `mm/deg` без реестра физических величин и свойств.
5. **Нет persistence/registry/package closure.** Локальный JSON-каталог с лимитом 10 MiB; нет content-addressed immutable assets, offline closure, teams/entitlements.
6. **Exchange только на бумаге.** Принятые ADR-008/009 не реализованы: нет mapping/loss-контракта в коде, нет fixtures/harness.
7. **Адаптеры только контрактные.** 9 из 11 профилей `contract-only`; legacy-генераторы легко спутать с адаптерами.
8. **Нет MCP/SDK для агентов над Core.** Единственный «MCP» в приложении — legacy-маршрут RuBIM.
9. **CI и evidence-процесс не замкнуты.** Удалённый CI красный и не диагностирован; часть тестов имеет таймаут-флак на стандартных настройках.
10. **Двойной стек legacy/BGD.** Смешение форматов, зависимостей и API внутри одного приложения создаёт риск ложного восприятия legacy как BGD-функциональности и лишнюю поверхность атаки/сопровождения.

## 5. Дублирование и то, что нельзя реализовывать повторно

- **Единый каталог/компонентный формат:** канонический — BGD JSON (`spec/`, `catalog/`, `packages/core`). Legacy RuBIM (`library/`, `library.db`, `3d.json`, `meta.json`) — совместимость/источник миграции, не второй стандарт.
- **Единая геометрия:** DAG/резолверы Core; legacy `lib/geometry3d-builder.ts` и `parametric-*` не расширять как параллельную геометрию.
- **Единые сборки/порты/поведение:** `BgdAssemblyDef`, `connectors`, `signals`/`behavior`/`displays`/`flows`; не вводить второй FSM/второй формат портов.
- **Единый exchange-контракт:** mapping set и loss report — владение EXCH-02/03; не создавать per-format хранилища/мапперы.
- **Единый реестр задач и статусов:** `TASK_GRAPH.md`; `docs/roadmap.md` — authority по этапам и gates.
- **Единые Skills:** 11 BGD-native навыков; legacy Skills — только импорт/миграция.

## 6. Что запланировано, но не реализовано (реестр без дублирования)

Существующие ID (см. [TASK_GRAPH.md](../../TASK_GRAPH.md)): `BGD-REG-01/02`, `BGD-AI-01/02`, `BGD-MECH-01/02`, `BGD-BIM-01/02/03`, `BGD-VIS-01`, `BGD-EXCH-02` (контракт принят, реализация gated), `BGD-EXCH-03`, `BGD-DOM-01`, `BGD-SIM-01/02`, `BGD-AUTO-01`, `BGD-LIFE-01/02`, `BGD-ORCH-01`, `BGD-AUDIT-01`, а также предлагаемые пакеты `BGD-PLAN-01`, `BGD-UI-01/02`, `BGD-SDK-01`, `BGD-DATA-01`, `BGD-CAT-01`, `BGD-KIN-01`, `BGD-MFG-01`, `BGD-DOC-01`, `BGD-COST-01`, `BGD-COLLAB-01`, `BGD-REQ-01`, `BGD-GIS-01`, `BGD-PCB-01`, `BGD-MACH-01`, `BGD-XDOM-01`, `BGD-FURN-01`, `BGD-SITE-01`.

Новые ID по итогам аудита (зарегистрированы как proposed в TASK_GRAPH, не разрешение на реализацию): `BGD-PROJ-01`, `BGD-CORE-01`, `BGD-CORE-02`, `BGD-CONF-02`, `BGD-MECH-03`, `BGD-COMPAT-01`.

## 7. Выводы

- Сильнейшая часть BGD сегодня — **декларативное ядро компонента, каталог, веб-пайплайн и evidence-дисциплина**: версии 0.1–0.6, безопасные выражения, DAG геометрии, сборки/порты/поведение, ленивый viewer, parity/CAD-reference runner, строгие статусы и RFC-процесс.
- Главные разрывы для заявленной роли «универсальной инженерной модели» — **проектный граф**, **инженерная семантика/физические свойства**, **Design Intent Layer с переносимостью дерева построения**, **двусторонняя верификация геометрии**, **persistence/exchange-реализация**, **нативные адаптеры и MCP/SDK**.
- Не следует создавать новый формат хранения геометрии: всё перечисленное расширяет существующие `BgdDocument`, Core IR, sidecar-контракты EXCH-02 и conformance-harness.
- Приоритеты и зависимости — в [плане развития](../plans/2026-12-31-bgd-development-plan.md).
