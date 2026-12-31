# BGD Development Roadmap

Статус: рабочая дорожная карта, 30.12.2026. Авторитетная карта этапов; [стратегическое видение](BGD_AI_NATIVE_COMPONENTS_AND_BUILDING_AS_CODE.md) не равно утверждённому scope. [Граф задач](../TASK_GRAPH.md) конкретизирует зависимости и владельцев; [реестр адаптеров](../ADAPTER_REGISTRY.md) — платформы и conformance.

## 1. Проверенная контрольная точка

Функциональный baseline: [202dcbfb](https://github.com/rubimtech/BGDstandart/commit/202dcbfb2c372a06af7d637910a02a4a5d3475), BGD 0.5.0 draft. Документационные изменения после него расширяют стратегию и лицензирование, а не функции.

- Stage 01–02: базовый Core/Viewer/SDK, Playground, bridge, начальные схемы и импорт RuBIM.
- Stage 02.5: 0.4.0, JSON-first lazy catalog, ссылки и сборки, behavior/displays/flows, configurationUI.
- Stage 02.6: 0.5.0, расширенные геометрические операции, вложенные сборки, mates/BOM, Form Designer, Renga profile, локальные тесты и security hardening. По отчётам: 69 объектов, 11 категорий, 11 профилей (2 web runtime, 9 contract-only), 65 тестов и 10 E2E; эти цифры не заменяют независимый прогон.
- Gate Stage 02.6: conditional. CAD BRep conformance blocked. [Удалённый CI baseline](https://github.com/rubimtech/BGDstandart/actions/runs/52301225708) завершился failure; точная причина требует диагностики. Заявленные 38/44 full-parity не подтверждены независимыми измерениями (см. [концепцию, §0](BGD_AI_NATIVE_COMPONENTS_AND_BUILDING_AS_CODE.md)).
- Stage 02.7: активная контрольная точка; реализация и прохождение gate пока не подтверждены опубликованным кодом.

## 2. Основная последовательность — gates, а не даты

| Этап | Scope и результат | Предпосылка | Состояние |
|---|---|---|---|
| 02.7 | JSON-only CI, repeated ports, evidence-based parity всех 44 объектов, CAD reference fixtures, проверка зависимостей; отчёты и решение gate | 02.6 | active / not verified |
| G0 | Утверждение поддерживаемого базового профиля, версия, совместимость и известные ограничения; отдельно web и CAD claims | 02.7 evidence, owner approval | pending |
| 03 | PostgreSQL Registry/API, immutable revisions, assets, search, dependency closure/packaging, MCP tools над Core | G0 | planned |
| 04 | FreeCAD/CadQuery/build123d: точные тела, редактируемая параметрика, сборки, STEP/FCStd и обратное чтение с loss report | G0 и стабильные контракты; Registry не обязателен для offline fixture | planned |
| 05 | Revit/Archicad/Renga и другие native BIM/CAD/3D adapters; нативные параметры, коннекторы, UI mapping и обратное чтение | общие adapter/conformance contracts, проверенные операции, доступные SDK | planned |
| 06 | AI SDK, встраивание в агентные среды, безопасные patch/compile/measure workflows | G0, Registry/MCP contracts | planned |
| 07 | AI-native authoring/enrichment, верификация на новых моделях, продуктовая визуализация | проверяемые адаптеры и SDK | planned |
| 08 | Независимый аудит реализации, UX, безопасности, инженерной точности и interoperability | доказательства по заявленным профилям | planned |

Нумерация не разрешает работу автоматически. Исследовательские spikes и review контрактов возможны параллельно при отдельном согласовании, без преждевременного изменения Core. Production Stage 03 открывается только решением владельца после G0; статус conditional явно ограничивает claims. BGD 1.0 утверждается отдельно.

## 3. Параллельные направления

| Workstream | Задачи | Интерфейс/результат |
|---|---|---|
| CORE | Schema, миграции, units, expressions, canonical IR, model/assembly semantics, extension policy | versioned contracts |
| CONF | Независимые fixtures, tolerance policies, CI, security, parity, cross-kernel | evidence, loss reports |
| MECH | FreeCAD/OCCT, CadQuery, build123d; далее SolidWorks, Inventor, CATIA и другие по feasibility | CAD profiles, solid/feature preservation |
| BIM | Revit, Archicad, Renga; кандидаты Tekla, nanoCAD, AutoCAD, IFC | native BIM, ports, classifications |
| VIS | Three.js, web SDK/Embed, Blender, SketchUp, glTF, materials/displays | interactive representation |
| ELEC | Электротехнические компоненты, DIN-сборки, клеммы, порты и логические каналы; ECAD по профилям | device capability, BOM/schematics |
| REG | JSON repository, package closure, PostgreSQL, provenance, licensing/entitlements | Registry/API, immutable revisions |
| AI | MCP, agent diagnostics/patch/workflows, authoring, embeddings и безопасное редактирование | typed tools, reproducible benchmark |
| SIM | Гидравлика/аэродинамика, OpenFOAM, свет, тепло, влажность, акустика, энергия, связанная симуляция | versioned external solver profiles, evidence |
| AUTO | Device capability, automation graph, target configuration, simulate-before-deploy | typed channels/events, tested mappings |
| LIFE | Project linkage/IFC, монтаж, commissioning, обслуживание, as-built/telemetry, калибровка | independent lifecycle contracts |

## 4. Building as Code: кандидаты после базового gate

Не назначать номера этапов заранее. Отдельные RFC/ADR и пилоты:

1. Device model: контроллер + модульный щит, физические порты, логические каналы, BOM, подтверждённые характеристики.
2. Automation compiler: тестовый сценарий и один реальный целевой адаптер, dry-run, simulate-before-deploy.
3. Runtime pilot: deployment manifest, серверные интеграции, dashboards, telemetry, commissioning/rollback на стенде.
4. Simulation & Comfort: BGD/IFC scene, внешний solver, поля с provenance, сравнение вариантов; CFD и светотехника сначала отдельные проверяемые пилоты.
5. Linked Engineering & Operations: сети, сопряжённые расчёты, энергоэффективность, акустика, монтаж, обслуживание и калибровка.
6. Lifecycle: изменение проектного намерения → diff → согласованное обновление → as-built и проверка.

Core остаётся независимым от solver, DB, CAD SDK, сетевого протокола и конкретного control runtime. Секреты, телеметрия, deployment state и operational actions не становятся частью общедоступного Component Definition.

## 5. Управление картой

- Задачи регистрируются в [TASK_GRAPH.md](../TASK_GRAPH.md) и Issues/PR при согласовании. Один стабильный ID; зависимости, scope, acceptance и evidence обязательны. Не дублировать статусы между файлами.
- [RFC](../BGD_RFC_PROCESS.md) для семантических изменений; существующие [ADR](adr/) и schema versioning сохраняются.
- Каждый адаптер имеет явный profile/status/target version согласно [CONFORMANCE.md](../CONFORMANCE.md). Новый target не означает готовность реализации.
- Возможный будущий Roadmap Viewer и MCP-оркестратор читают версионируемый task contract; внедрение отдельной задачи после согласования. Связанные данные и права хранятся за пределами Core.
- Scope-based лицензии и provenance согласно [LICENSE.md](../LICENSE.md), включая отдельную проверку legacy материалов до публикации каталога.

## Strategic extensions
[Master roadmap](ROADMAP_BGD_MASTER.md) indexes future domain requirements and assigns shared contract ownership. This working roadmap remains authoritative for gates and sequence; Stage 02.7/G0 are unchanged. Register refinements in TASK_GRAPH, not as parallel implementations.


## Exchange preservation gate (cross-cutting)

The format audit is recorded in [EXCHANGE_FORMATS_BASELINE.md](EXCHANGE_FORMATS_BASELINE.md). The accepted architecture is [RFC-EXCH-01](RFC-EXCH-01_SOURCE_PRESERVATION_AND_LOSS_REPORT.md) / [ADR-008](adr/ADR-008-exchange-preservation-boundary.md). This is a shared prerequisite for existing Registry, Mechanical, BIM, Viewer and Drawings workstreams, not a new parallel adapter roadmap.

Execution order:
1. **BGD-EXCH-01 — completed documentation gate:** baseline inventory, shared architecture and ownership recorded. No runtime or schema implementation is implied.
2. **BGD-EXCH-02 — shared semantic contract (accepted):** [RFC-EXCH-02](RFC-EXCH-02_EXCHANGE_PACKAGE_MAPPING_AND_REPORTS.md) / [ADR-009](adr/ADR-009-exchange-package-mapping-and-report-contracts.md): versioned sidecar package manifest, mapping set and structured report contracts; immutable source assets, source locators/mappings; BGD 0.5 remains unchanged. Implementation is gated: separate owner-approved schema/validator, SDK and Registry PRs with their own evidence.
3. **BGD-EXCH-03 — conformance harness:** licensed positive/negative fixtures, independent validators, deterministic identity checks, unit/axis/transform checks and loss-sensitivity evidence.
4. **Existing owners implement formats:** BGD-MECH-02 (STEP), BGD-BIM-03 (IFC), BGD-VIS-01 (glTF/GLB), BGD-DOC-01 (SVG/DXF). BGD-REG-01/02 own source bytes, content-addressed storage, access and streaming; BGD-GIS-01 owns CRS/georeferencing.

No format implementation is ready merely because the RFC is accepted. Each existing task must satisfy G0/Stage prerequisites, have its dependencies marked ready, pin exact format/runtime versions and pass independent conformance for the declared subset. Import and export are separate capability claims. See [TASK_GRAPH.md](../TASK_GRAPH.md#3a-exchange-preservation-foundation) and [ADAPTER_REGISTRY.md](../ADAPTER_REGISTRY.md#4-exchange-preservation-baseline-and-capability-directions).

## Design intent, feature-tree portability and reconstruction verification (audit 2026-12-31)

Архитектурный аудит и внешнее исследование (featuretree, FreeCAD-ModelContext, BHoM, cadrust, Speckle, Zoo/KCL, CADmium, STEP/ISO/NIST) зафиксировали разрыв между текущим ядром (параметры, DAG геометрии, сборки, веб-пайплайн) и заявленной ролью универсальной инженерной модели: нет проектного графа, инженерных свойств материалов, символических ссылок на топологию, переноса дерева построения в нативный CAD, двусторонней проверки восстановленной геометрии и distributed storage/sync. Полный комплект: [Executive review](architecture-review/2026-12-31/00_EXECUTIVE_ARCHITECTURE_REVIEW.md), [01 аудит](architecture-review/2026-12-31/01_BGD_CURRENT_STATE_AUDIT.md), [02 внешние исследования](architecture-review/2026-12-31/02_BGD_EXTERNAL_RESEARCH.md), [03 gap analysis](architecture-review/2026-12-31/03_BGD_ARCHITECTURE_GAP_ANALYSIS.md), [04 целевая архитектура](architecture-review/2026-12-31/04_BGD_TARGET_ARCHITECTURE.md), [05 новые функции](architecture-review/2026-12-31/05_BGD_NEW_FEATURE_PROPOSALS.md), [06 roadmap proposal (P0–P3)](architecture-review/2026-12-31/06_BGD_ROADMAP_PROPOSAL.md), [07 compatibility matrix](architecture-review/2026-12-31/07_BGD_COMPATIBILITY_MATRIX.md), [08 ADR registry](architecture-review/2026-12-31/08_BGD_ARCHITECTURE_DECISIONS.md); ранее — [аудит](audits/BGD_ARCHITECTURE_AUDIT_2026-12-31.md), [CAD-01 / featuretree](research/CAD-01_FEATURETREE.md), [план](plans/2026-12-31-bgd-development-plan.md).

Статус — **research / proposed**, gates не меняются. Ниже — порядок после GATE-00; это не новый формат хранения геометрии, а расширение существующих `BgdDocument`/IR, sidecar-контрактов EXCH-02 и conformance-harness:

1. **BGD-CORE-01 (RFC, proposed):** Design Intent Layer — стабильная идентичность feature, символические селекторы рёбер/граней, разрешаемые по живой геометрии цели; non-goals и миграционная политика.
2. **BGD-CONF-02 (proposed):** двусторонняя верификация геометрии (Boolean-free IoU с доверительным интервалом / симметричная разность, вердикты `VERIFIED|PARTIAL|REFUSED`), запрет volume-only как единственного критерия.
3. **BGD-CORE-02 (proposed):** sidecar-контракт «BGD feature ↔ native feature» и протокол чтения правок по имени → `applyBgdPatch` с `expectedRevision`.
4. **BGD-MECH-01/02:** FreeCAD/OCCT native subset с нативным деревом, правкой по имени и loss report; обязательная двусторонняя проверка.
5. **BGD-MECH-03 (research, proposed):** STEP → feature recovery с refusal classes и residual; «эквивалентность ≠ намерение».

Отдельно предложены: **BGD-PROJ-01** — канонический проектный граф/пакет (проект, участок, здание, уровни, помещения, системы, ревизии); **BGD-COMPAT-01** — инвентаризация и граница legacy RuBIM-слоя; **BGD-CORE-03** — semantic diff + content-key incremental eval/cache; **BGD-CONN-01** — Connection Contract; **BGD-SYNC-01** — offline-first sync; **BGD-DSL-01** — research о DSL. Все — `proposed`, без разрешения на реализацию.

Не создавать параллельный компонентный формат, второй FSM/порты, второй asset store или `ir.py`-подобный «feature-файл». См. [TASK_GRAPH.md](../TASK_GRAPH.md) для ID и зависимостей.
