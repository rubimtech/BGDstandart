# 03 — BGD Architecture Gap Analysis (текущее vs целевое)

**Дата:** 2026-12-31. **Основа:** [01](01_BGD_CURRENT_STATE_AUDIT.md), [02](02_BGD_EXTERNAL_RESEARCH.md), [CAD-01](../../research/CAD-01_FEATURETREE.md), [аудит](../../audits/BGD_ARCHITECTURE_AUDIT_2026-12-31.md).  
**Формат:** для каждого направления — что есть в BGD, что запланировано, что есть во внешних проектах, чего не хватает, что переиспользовать / адаптировать / сделать самостоятельно, риски, зависимости, влияние на контракты.

## 1. Geometry Layer

| Параметр | Состояние |
|---|---|
| Есть в BGD | Web mesh DAG (`box/cylinder/extrude/revolve/sweep/loft/circularPattern/helix/chamfer/fillet/translate/rotate/linearPattern/union/subtract/intersect`), `contour` (line/arc/holes), `precision` (tolerance/threads ISO 261/4017), 4 слоя точности (intent → analytic → tessellation → pinned assets), `tol`, `assets[*].invalidateOnParameters` |
| Запланировано | `BGD-MECH-01` (FreeCAD subset), `BGD-BIM-03` (IFC), `BGD-VIS-01` (glTF), `BGD-EXCH-02/03` |
| Внешние проекты | OCCT/FreeCAD/build123d/CadQuery — точный BRep; cadrust — DAG + persistent naming + content-key cache + WASM OCCT; featuretree — query-selectors + label-based tree; CADmium — Rust/truck JSON-проект (Elastic 2.0) |
| Не хватает | BRep/topology представление в контракте адаптера; persistent naming; инкрементальный пересчёт/кэш; геометрические запросы; двусторонняя верификация; потоковая/большая геометрия |
| Переиспользовать | build123d/CadQuery/OCCT как внешние ядра/верификаторы (лицензии совместимы/внешний процесс); идеи cadrust (content-key cache, face history) |
| Адаптировать | селекторы+`lower()` из featuretree; Graphviz-граф зависимостей; `part`/occurrence-модель; `mesh`-fallback с диагностикой (уже есть) |
| Реализовать самостоятельно | BGD-контракт топологических селекторов и mapping; вердикт-модель верификации; инкрементальный Core eval |
| Риски | OCCT LGPL в Core недопустим; WASM OCCT ~29 MB — бюджет web; mesh-only fallback может скрыть потерю точности |
| Зависимости | `BGD-CONF-02`, `BGD-CORE-01/02`, `BGD-MECH-01/02`, `BGD-REG-01` |
| Влияние на контракты | без изменения `BgdDocument` до RFC; новые sidecar-контракты mapping/verdict; Core eval contract (cache key) — отдельный RFC/минорная версия |

## 2. Feature / Design Intent Layer

| Параметр | Состояние |
|---|---|
| Есть в BGD | Именованные узлы DAG (`id`, `label`), параметры с типами и выражениями, `constraints` (expression constraints), `when`-guards, `anchors`, `sketchConstraints` (валидация), `applyBgdPatch` с `expectedRevision`, провенанс-поля |
| Запланировано | ничего явного, кроме roadmap-мандатов; новый `BGD-CORE-01/02`, research `BGD-MECH-03` |
| Внешние проекты | featuretree: именованные операции, query-селекторы, emitter/read-back FreeCAD/Onshape, self-verify; FreeCAD-ModelContext: полная сериализация feature tree + constraint graph + expressions, semantic diff; cadrust: persistent naming + timeline; KCL: текст как источник; BHoM: Diff (`Added/Removed/Modified`) |
| Не хватает | стабильный контракт имени feature между ревизиями/целями; символические ссылки на грани/рёбра (сейчас `edgeSelection: top/bottom/both/all-planar`); карта BGD-feature ↔ native feature; чтение правок по имени; проверка сохранности дерева; семантический diff; change propagation |
| Переиспользовать | идеи featuretree/ModelContext/cadrust (MIT); подход `IDiffing` BHoM (идеи, не код) |
| Адаптировать | символические селекторы → picks; `SCHEMA`-подобный контекстный снимок для LLM; diff по стабильным ID (в BGD они уже есть) |
| Реализовать самостоятельно | DIL-контракт (RFC), sidecar mapping/read-back (в рамках EXCH-02/ADR-009), вердикт-модель, протокол patch из native-правок |
| Риски | соблазн сделать второй формат (запрещено); нестабильные kernel ids; конфликт native-правки и BGD-параметров; ложное «восстановленное намерение» |
| Зависимости | `BGD-CORE-01` → `BGD-CORE-02` → `BGD-MECH-01/02`; `BGD-CONF-02` |
| Влияние на контракты | `BgdGeometryNode` selectors — только через schema RFC; mapping/read-back — sidecar; IR версия сохраняется до минорного RFC |

## 3. Engineering Semantic Layer

| Параметр | Состояние |
|---|---|
| Есть в BGD | `BgdDocument` (object/units/parameters/geometry/connectors/views2d/symbols/kinematics/flows/decals/signals/behavior/displays/assembly/anchors/sketchConstraints/precision/assets/provenance/configurationUI), `BgdBimProperties` (category/manufacturer/article/properties), `BgdMaterialDef` (PBR) |
| Запланировано | `BGD-PLAN-01` (инвентаризация), `BGD-DATA-01` (engineering reference data/evaluator), `BGD-UI-01`, `BGD-REQ-01`, `BGD-SITE-01`, доменные roadmaps (`ELEC/SIM/PCB/FURN/MACH/…`), `BGD-PROJ-01` (новый) |
| Внешние проекты | BHoM: oM по дисциплинам (Structure/Environment/MEP/Physical/Geometry), Engine-методы, adapter+diffing; IFC 4.3: широчайшая BIM-онтология (включая infrastructure), IDS/bSDD — требования и словари; Speckle: типизированные отношения; ModelContext: материалы/выражения |
| Не хватает | проектный/пространственный граф (site/building/level/space/system), онтология дисциплин, физические свойства материалов и единицы (сейчас только mm/deg), аналитические модели, результаты расчётов, классификаторы/словари, правила валидации |
| Переиспользовать | таксономию дисциплин BHoM (идеи, LGPL), IFC/IDS/bSDD как внешние словари/классы (адаптеры) |
| Адаптировать | концепцию oM «простые типизированные данные + методы отдельно»; типизированные отношения Speckle |
| Реализовать самостоятельно | BGD project graph, property/quantity registry (`BGD-DATA-01`), engineering ontology draft (RFC), validation rules |
| Риски | LGPL-код BHoM; столкновение с IFC-моделью (BGD не должен становиться клоном IFC); «property bag» без единиц/источника; необоснованные данные производителей |
| Зависимости | `BGD-PROJ-01`, `BGD-DATA-01`, `BGD-GIS-01`, `BGD-PLAN-01`, `BGD-REQ-01` |
| Влияние на контракты | расширение BgdDocument (новые секции/модули) — отдельные schema-RFC и миграция; существующие поля не ломать |

## 4. Connection / Interface Layer

| Параметр | Состояние |
|---|---|
| Есть в BGD | `connectors` (round/rect, origin/direction/up/up-orthogonality, diameter/width/height, inwardOffsetMm, domain, system), `connectorPatterns` (0.6 draft), 2D pins, `flows`, `signals`, `behavior`, `portBindings` (существование, домен, форма, размер, противоположные направления, глобальный зазор), `assemblies.mates` (fixed/revolute/prismatic/rigid) |
| Запланировано | `BGD-PCB-01`, `BGD-ELEC-*` (см. roadmap), `BGD-GIS-06` (infrastructure networks), `BGD-KIN-01`, `BGD-CONF-02` (косвенно) |
| Внешние проекты | featuretree/BHoM: mates/closures/couplings, DOF-кинематика; Speckle `CONNECTS_TO` (MEP flow scope, opening/room adjacency); IFC MEP `IfcDistributionPort`/`IfcRelConnectsPorts`/`IfcRelConnectsElements` (стандартная BIM-семантика) |
| Не хватает | Connection Contract: тип соединения (резьба/фланец/пресс/электрический разъём/клемма/трубный отвод/воздуховод/крепление), стандарт/серия, допустимые параметры и правила совместимости, передаваемые физические величины, осевое/угловое/допуски, состояние/ориентация, связи между соединениями и системами |
| Переиспользовать | терминологию и модель портов IFC как ориентир для adapter mapping; типы связей Speckle; типизированные mates/closures featuretree |
| Адаптировать | `connectors` + `anchors` как базу; расширить `portBindings` до правил совместимости (декларативно, без solver в Core) |
| Реализовать самостоятельно | BGD Connection Contract RFC (`BGD-CONN-01`), реестр типов соединений и правил валидации, loss-отчёты для адаптеров (что из соединения не переносится в target) |
| Риски | дублирование существующих `portBindings`/`mates`; смешение физических величин и геометрии; необоснованные допуски; зависимость от библиотек фитингов |
| Зависимости | `BGD-PROJ-01`, `BGD-DATA-01`, `BGD-KIN-01`, `BGD-EXCH-02` |
| Влияние на контракты | расширение `BgdConnectorDef`/`portBindings` (минорная версия + миграция), без второго формата портов |

## 5. Simulation / Analysis Layer

| Параметр | Состояние |
|---|---|
| Есть в BGD | нет runtime-контрактов; только roadmap-документы `ROADMAP_BGD_SIMULATION_AND_SOLVER_CONTRACTS.md`, `BGD-SIM-01/02` (planned); расчётные величины/units отсутствуют |
| Запланировано | `BGD-SIM-01` (generic solver profile/contract), `BGD-SIM-02` (solvers/result datasets), `BGD-AUTO-01`, `BGD-LIFE-01/02` |
| Внешние проекты | OpenFOAM/CalculiX/Code_Aster/Elmer/SU2/EnergyPlus/Radiance — каждый со своим форматом кейса; featuretree отделяет `sim`-факты (массы/actuators/friction) от design IR; Speckle хранит геометрию как derived SGEO |
| Не хватает | SimulationCase, SolverProfile, InputDataset, BoundaryConditions, MeshRef, MaterialProperties, SolverConfig, Results, Fields, TimeSeries, Provenance, Validation, Uncertainty; привязка результата к ревизии/хэшу BGD; параллельные решатели/распределённые ресурсы |
| Переиспользовать | идеи featuretree (разделять design vs sim), EnergyPlus/OpenFOAM как внешние адаптеры; concept `Case` без vendor lock |
| Адаптировать | существующие `assets`/`provenance`/`flows` для ссылок на сетки/поля; `BGD-DATA-01` для свойств |
| Реализовать самостоятельно | BGD Simulation Contract RFC + result fields contract (`BGD-SIM-01/02`); conformance fixtures (аналитические случаи с известным ответом) |
| Риски | превращение BGD в solver; хранение больших сеток/полей в JSON; неконтролируемая provenance; несопоставимость единиц/условий |
| Зависимости | `BGD-DATA-01`, `BGD-REG-01`, `BGD-EXCH-02`, `BGD-PROJ-01` |
| Влияние на контракты | новые модули/схемы (отдельные артефакты), ссылки из проекта; без изменения геометрии |

## 6. Exchange / Adapter Layer

| Параметр | Состояние |
|---|---|
| Есть в BGD | 11 target profiles (2 verified-runtime, 9 contract-only), `ImporterSDK` (contract-only), `BgdAssetRefDef` + `provenance`, `EXCH-02/ADR-009` (принятый контракт, не реализован), `EXCH-03` (planned), legacy `lib/cad-converter.ts` → RuBIM (не BGD) |
| Запланировано | `BGD-EXCH-02/03`, `BGD-MECH-01/02`, `BGD-BIM-01/02/03`, `BGD-VIS-01`, `BGD-DOC-01`, `BGD-AUTO-01` |
| Внешние проекты | featuretree: FreeCAD/Onshape/build123d emitters + read-back + self-verify; ModelContext: FreeCAD snapshot/diff; BHoM: adapter actions+CRUD+Diffing; Speckle: connectors/versions/diff по applicationId; STEP: AP242 potential, но коммерческая практика ограничена |
| Не хватает | реальных BGD importer/exporter; identity mapping/loss report runtime; feature-tree сохранение; PMI/units/CRS; round-trip harness/fixtures; матрица реальной совместимости возможностей |
| Переиспользовать | идеи featuretree (native label = feature name, verify), Speckle (bundle/version/appId), BHoM (Push/Pull CRUD pattern — идеи), ModelContext (semantic diff) |
| Адаптировать | EXCH-02 sidecar (уже спроектирован) как единственный носитель mapping/loss; двусторонняя верификация как обязательный критерий |
| Реализовать самостоятельно | адаптеры через adapter-sdk; fixtures; запрет `verified` без engine/kernel/host-прогона; loss-отчёт по каждой дисциплине/возможности |
| Риски | декларация «поддерживается» без подтверждения; Elastic/LGPL/EE-код; потеря параметрики при экспорте (обязательно фиксировать); неоднозначность единиц/осей |
| Зависимости | `BGD-EXCH-02` impl → `EXCH-03` → адаптеры; `BGD-CONF-02`; `BGD-CORE-01/02` |
| Влияние на контракты | sidecar-схемы не меняют BgdDocument; профили получают обязательные поля capability/loss/verification |

## 7. Storage / Distributed Architecture

| Параметр | Состояние |
|---|---|
| Есть в BGD | JSON-файлы каталога, детерминированные индексы, repository interfaces (file/http), `applyBgdPatch`, SHA-256 IR, 10 MiB cap/MIME allowlist; legacy SQLite только для optional compat |
| Запланировано | `BGD-REG-01` (package/dependency lock), `BGD-REG-02` (PG registry/API), `BGD-COLLAB-01`, `BGD-GIS-05.2/5.3` (PostgreSQL+PostGIS / SQLite профили), `BGD-SITE-01` |
| Внешние проекты | Speckle: version bundles, relational+columnar хранилище, object storage/SGEO, sync/diff; cadrust: content-key cache; ModelContext: semantic diff/git driver |
| Не хватает | immutable revisions и content-addressed assets, dependency closure/lock, PG+PostGIS/SQLite профили, object storage, offline-first sync, merge/conflict, restore, team/entitlements на уровне приложения |
| Переиспользовать | идеи Speckle (project/model/version, relations, appId, columnar); cadrust (content keys) |
| Адаптировать | `repository.ts` и `applyBgdPatch` как локальный профиль; `BgdAssetRefDef` — под content-addressed storage |
| Реализовать самостоятельно | BGD logical project graph + package contract (`BGD-PROJ-01`, `BGD-REG-01/02`), offline sync protocol (`BGD-SYNC-01` — предложить) |
| Риски | BIG-bang переписывание; JSONB вместо индексов; потеря CRS/вертикали; конфликтующие ревизии; утечка прав/секретов в BGD |
| Зависимости | `BGD-PROJ-01`, `BGD-REG-01` → `REG-02`; `BGD-GIS-01`; `BGD-COLLAB-01` |
| Влияние на контракты | хранение — не часть семантики; package/revision/sync — новые контракты, не меняют `BgdDocument` |

## 8. SDK / AI / MCP

| Параметр | Состояние |
|---|---|
| Есть в BGD | TS-пакеты `core`, `adapter-sdk`, `adapter-three`, `viewer-sdk`, `editor-core`, `host-bridge`; `applyBgdPatch`; 11 Skills; legacy `/api/mcp*` (RuBIM) |
| Запланировано | `BGD-AI-01` (MCP), `BGD-AI-02` (validation/report), `BGD-SDK-01` (build-independent SDK), `BGD-UI-02` |
| Внешние проекты | Zoo MCP: lookup/evaluate/dimensions; featuretree SKILL.md; ModelContext: LLM-legible Markdown/JSON; cadrust: CLI `run/import/graph/addin`; Speckle: Python/.NET SDK + GraphQL |
| Не хватает | типизированного BGD MCP (discover/validate/compile/measure/diff/patch/simulate/package), C#/Python/C++ SDK, CLI-пакета, context-window-safe retrieval, sandboxing/limits для агентов, read-only по умолчанию + approval для write |
| Переиспользовать | шаблон Zoo MCP (факты/размеры вместо всего документа), CLI-контракт cadrust (`info/convert/import/graph`), Skills-паттерн |
| Адаптировать | `applyBgdPatch` (expectedRevision) и repository API в MCP-инструменты; генерировать компактные context-снимки (по идеям ModelContext), но с BGD ID |
| Реализовать самостоятельно | BGD MCP-контракт и SDK-профили; протокол «инструмент возвращает факты/дефисы/доказательства» |
| Риски | передача всей модели в LLM; выполнение тяжёлых/опасных операций агентом; несогласованные SDK; MCP над legacy вместо Core |
| Зависимости | `BGD-CORE-01/02` (для семантики), `BGD-REG-02`, `BGD-CONF-02`, security-review Skill |
| Влияние на контракты | аддитивные API-контракты; никаких vendor-зависимостей в Core; MCP — отдельный пакет |

## 9. Проверка 20 предложенных возможностей на дублирование

| # | Возможность | Состояние BGD | Решение |
|---|---|---|---|
| 1 | BGD Feature IR | частично: именованные узлы DAG/параметры/выражения; нет переноса/маппинга | расширить: `BGD-CORE-01/02` (не новый формат) |
| 2 | Design Intent | частично: `anchors`, `sketchConstraints`, guards | расширить: `BGD-CORE-01` |
| 3 | Persistent Identity | частично: node ids, `{id,revision,sha256}`; топология — coarse enum | расширить: selectors + feature mapping |
| 4 | Constraint Graph | частично: `constraints` (expr), `sketchConstraints` (validate), `mates` (без циклов) | расширить/уточнить: solver contract `BGD-KIN-01`, `UNSUPPORTED_CONSTRAINT_SOLVER` уже есть |
| 5 | Engineering Ontology | слабо: `BgdBimProperties` property bag, PBR-materials | новое: `BGD-DATA-01` + RFC |
| 6 | Connection Contract | частично: connectors/patterns/portBindings/flows/signals | расширить: `BGD-CONN-01` (новый) |
| 7 | Assembly Graph | частично: nested assemblies, mates, BOM, portBindings | расширить: closures/DOF/mobility, solver contract |
| 8 | Simulation Contract | нет (только roadmap) | новое: `BGD-SIM-01/02` (уже planned) |
| 9 | Result Fields | нет | новое: в `BGD-SIM-02` |
| 10 | Model Diff | нет (только legacy parity compare) | новое: `BGD-CORE-03` (semantic diff) / `BGD-COLLAB-01` |
| 11 | Round-trip Verification | нет (volume/bbox только) | новое: `BGD-CONF-02` |
| 12 | Provenance | частично: optional fields, `knownLosses` strings | расширить: EXCH-02 impl + provenance rules |
| 13 | Change Propagation | нет (полный compile) | новое: `BGD-CORE-03` (incremental recompute/cache) |
| 14 | Incremental Recompute | нет | новое: `BGD-CORE-03` |
| 15 | Content-addressed Cache | нет | новое: `BGD-CORE-03` + `REG-01` assets |
| 16 | BGD DSL | нет (JSON канон) | исследовать: `BGD-DSL-01` предлагаемый; не канон |
| 17 | Engineering Validation | частично: schema+semantic validation, `sketchConstraints`, CONFORMANCE | расширить: `BGD-REQ-01` (правила) |
| 18 | Distributed Project Repository | нет (JSON files) | новое: `BGD-REG-01/02` (уже planned) |
| 19 | Offline-first Synchronization | нет | новое: `BGD-SYNC-01` (предлагаемый) |
| 20 | AI-native Project Interface | нет (legacy copilot, Skills) | новое: `BGD-AI-01/02` (уже planned) |

## 10. Дублирование, конфликты и что делать

| Проблема | Проявление | Решение |
|---|---|---|
| Второй компонентный формат | legacy RuBIM (`library/3d.json/meta.json/library.db`) + BGD JSON | каноной только BGD; legacy quarantine (`BGD-COMPAT-01`) |
| Ложные «адаптеры» | `lib/revit-family-generator.ts`, `archicad-gdl-generator.ts` — legacy-генераторы | не считать адаптерами; реализовывать через adapter-sdk |
| Параллельный AI-слой | `/api/ai/copilot` + `@google/genai` | вынести за границу BGD; `BGD-AI-01/02` в Core/MCP |
| Второй формат feature/DSL | соблазн `ir.py`-подобного файла | `BGD-CORE-01` non-goals: только расширение BGD + sidecar |
| Exchange sidecar vs inline | возможное дублирование mapping в BgdDocument | владение EXCH-02; не дублировать |
| Документарная фрагментация | 16 кратких ROADMAP_BGD_*.md + 2 больших mandate | свести в `04`/`06` и ссылаться; краткие документы не удалять |
| Volume-only проверки | parity/CAD-reference | заменить/дополнить `BGD-CONF-02` |
| Дублирование свойств/портов в legacy и BGD | property bag/ports | единый источник — BGD; миграция, не параллельная поддержка |

## 11. Итог

Ни одно из направлений не требует «ещё одного формата хранения геометрии». Требуются: **(1)** проектный граф и пакет, **(2)** Design Intent Layer поверх существующего DAG + sidecar-контракты, **(3)** двусторонняя верификация, **(4)** инженерная семантика/величины/связи, **(5)** simulation contract, **(6)** реализация EXCH-02/03 и адаптеров, **(7)** распределённое хранилище/синхронизация, **(8)** MCP/SDK. Всё это — аддитивные контракты с явной миграцией и gates.
