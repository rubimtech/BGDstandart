# 04 — BGD Target Architecture (предлагаемая целевая архитектура)

**Статус:** архитектурное предложение (PROPOSED); не отменяет действующие gates и требует RFC/решений владельца ([08](08_BGD_ARCHITECTURE_DECISIONS.md)). **Дата:** 2026-12-31.

## 1. Принципы

1. **Один канонический источник истины:** версионируемые BGD JSON-документы/пакет (проект + определения объектов + reвизии). Всё остальное (mesh, BRep, GLB, STEP, IFC, результат расчёта, native-дерево) — производные представления или внешние активы с явной связью и loss-отчётом.
2. **Core чистый:** `@bgd/core` не зависит от React/DOM/WebGL/SQL/HTTP/fs/AI/OCCT/FreeCAD/Revit. Ядра, решатели, хранилища, MCP — отдельные пакеты/процессы/адаптеры.
3. **Никакой тихой потери:** каждое приближение, неподдерживаемый случай или потеря свойства — структурированная диагностика/диспозиция с вердиктом (`VERIFIED | PARTIAL | REFUSED | UNSUPPORTED`).
4. **Смысл первичен:** сохранять параметрику, ограничения, историю построения, инженерные свойства, соединения и происхождение, а не только геометрию.
5. **Gates и evidence:** `verified` только после прогона на реальном ядре/хосте с фиксацией версий и источника.

## 2. Слои и модули

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│ Applications / Consumers: SiteAPP, Viewer/Studio, CLI, MCP agents, CAD/BIM │
└───────────────────────────────┬─────────────────────────────────────────────┘
          SDKs (TS, Python, C#/C++, CLI)  │  MCP tools (typed, limit-aware)
┌───────────────────────────────▼─────────────────────────────────────────────┐
│ BGD Core (чистый)                                                           │
│  schema/versioning/migration · canonical hash · expression AST · validation │
│  project graph resolver · geometry DAG · DIL selectors (lowering)           │
│  assembly/ports/connections/flows/behavior · incremental eval + cache key   │
│  semantic diff · patch (expectedRevision) · provenance/loss types           │
└───────┬───────────────────────┬───────────────────────┬─────────────────────┘
        │                       │                       │
┌───────▼────────┐   ┌──────────▼─────────┐   ┌──────────▼──────────────────┐
│ Adapter SDK    │   │ Registry/Package   │   │ Simulation Contract         │
│ profiles,      │   │ immutable revisions│   │ SimulationCase/Solver/Loads │
│ capability/    │   │ lock/closure, CAS  │   │ Mesh/Properties/Config      │
│ loss reports,  │   │ PG+PostGIS / SQLite│   │ Results/Fields/TimeSeries   │
│ feature-tree   │   │ object storage     │   │ Provenance/Uncertainty      │
│ mapping/verify │   │ sync/merge         │   │ (external solver adapters)  │
└───────┬────────┘   └──────────┬─────────┘   └──────────┬──────────────────┘
        │                       │                       │
┌───────▼────────┐   ┌──────────▼─────────┐   ┌──────────▼──────────────────┐
│ Target adapters│   │ Exchange sidecars  │   │ Validation/Conformance      │
│ FreeCAD/OCCT,  │   │ manifest/mapping/  │   │ schema+semantic+geometry    │
│ Revit/Archicad │   │ report (EXCH-02)   │   │ (two-sided IoU/symdiff),    │
│ IFC/STEP/glTF  │   │ source preservation│   │ fixtures, reports           │
│ SVG/DXF/…      │   │ loss dispositions  │   │                             │
└────────────────┘   └────────────────────┘   └─────────────────────────────┘
```

## 3. Канонические контракты и их владельцы

| Контракт | Содержание | Владелец / задача | Влияние на существующее |
|---|---|---|---|
| **BgdDocument / Component** | объект/изделие: параметры, выражения, DAG геометрии, порты, 2D/3D, сборка, поведение, материалы, provenance | Core (существует), минорные RFC | без ломки; расширения — через schema-RFC и миграцию |
| **Project Package / Graph** (`BGD-PROJ-01`) | project → site → building → level → space → система → instance/definition; фазы, дисциплины, ревизии, ссылки, lazy-loading | Core + REG + GIS | новый слой; ссылается на BgdDocument/assembly, не копирует их |
| **Design Intent Layer** (`BGD-CORE-01/02`) | стабильная идентичность feature, символические селекторы топологии, lowering в picks/описания, карта «BGD feature ↔ native feature», протокол правок по имени | Core + adapter-sdk + sidecar EXCH | сначала RFC; `edgeSelection` расширяется обратно-совместимо |
| **Verification Contract** (`BGD-CONF-02`) | вердикт `VERIFIED/PARTIAL/REFUSED`, допуски, двусторонняя метрика (Boolean-free IoU + CI / симметричная разность), проверка native-дерева | CONF | дополняет CONFORMANCE; запрещает volume-only как единственный критерий |
| **Exchange Sidecars** (EXCH-02/ADR-009) | manifest / mapping set / report; immutable source, identity mapping, dispositions/losses | EXCH-02/03 | не меняет BgdDocument; реализуется уже принятый контракт |
| **Registry / Package** (`BGD-REG-01/02`) | immutable revisions, dependency lock/closure, CAS-ассеты, offline package, PG+PostGIS/SQLite профили, API | REG | хранение не входит в семантику |
| **Connection Contract** (`BGD-CONN-01`) | типы соединений, стандарты, параметры/допуски, правила совместимости, передаваемые величины | Core + домены | расширяет connectors/portBindings/mates, не дублирует |
| **Simulation Contract** (`BGD-SIM-01/02`) | Case/Solver/Inputs/BC/Mesh/Properties/Config/Results/Fields/TimeSeries/Provenance/Validation/Uncertainty | SIM + Core refs | отдельные артефакты; ссылаются на ревизию проекта |
| **Sync / Collaboration** (`BGD-SYNC-01`, `BGD-COLLAB-01`) | offline-first реплика, change set, semantic diff, merge/конфликты, restore | REG/COLLAB | поверх project/revision/objects |
| **MCP / SDK** (`BGD-AI-01/02`, `BGD-SDK-01`) | типизированные инструменты и SDK-профили | AI + SDK + security | аддитивно; Core остаётся без vendor/AI-зависимостей |

## 4. Потоки данных

### 4.1 Authoring → compile → render
```text
BGD JSON (project + documents) ──validate──▶ Core (schema+semantic)
   ├─ resolve project/assembly/ports/connectors (lazy)
   ├─ evaluate expressions/geometry DAG (content-key cache)
   └─ compileTargetProfile(web) ─▶ IR v0.5+/mesh ─▶ Viewer SDK/Three.js
```
Кэш: ключ узла = `hash(defVersion, resolvedParams, inputKeys, limitsPolicy)`; изменение параметра пересчитывает только downstream; отмена/повтор — бесплатно (идея cadrust).

### 4.2 Authoring → native CAD (feature tree)
```text
BGD DIL selectors ──lower──▶ deterministic picks/description
        │                          │
        ▼                          ▼
mapping sidecar  ◀── agree ──▶ Target adapter (FreeCAD PartDesign)
        ▲                          │ emit native tree (Label = BGD feature id)
        │                          ▼
   Edit-by-name read-back ◀── native edits (lengths/radii)
        │
        ▼
propose applyBgdPatch(expectedRevision) ─▶ new BGD revision + provenance/diagnostics
        │
        └─▶ Verification (two-sided) → VERIFIED|PARTIAL|REFUSED + report
```

### 4.3 Import / export (exchange)
```text
source bytes (immutable, SHA-256) ─▶ importer adapter ─▶ draft + identity map + losses
                                                             │
BGD revision ◀─ review/patch ◀───────────────────────────────┘
export: BGD revision + profile/capability ─▶ adapter ─▶ target bytes + mapping + report
re-import: target bytes ─▶ compare identities/semantics/geometry against source revision
```
Правило: **loss report генерируется всегда**; `verified` только при выполнении CONFORMANCE §6 и двусторонней проверки.

### 4.4 Simulation
```text
BGD project revision + SimulationCase(profile, region, materials, loads/BC, meshPolicy, solverConfig)
        ├─▶ compile input dataset + solver-specific bundle (adapter) ─▶ external solver (queue/кэш)
        └─◀ Results (fields/time series/scalars) + provenance + uncertainty ─▶ привязка к frozen revision/hash
```
Результаты и сетки — бинарные ассеты (content-addressed), не base64 в JSON; выборка/агрегаты — индексируемые метаданные/поля.

### 4.5 MCP / AI
```text
Agent ──MCP──▶ bgd-server (typed tools, auth, limits)
  ├─ query/discover (project index, categories, objects, symbols)
  ├─ validate / compile / measure / diff (facts, diffs, diagnostics)
  ├─ patch (applyBgdPatch + expectedRevision) → new revision + provenance
  ├─ simulate (enqueue job, poll result) / reports
  └─ package (offline closure / exchange export)
```
Агент получает **описания/диагностики/измерения**, а не весь документ; тяжёлые вычисления — на сервере/адаптерах; запись — с явным `expectedRevision` и approval-политикой.

## 5. Хранилище и распределённость

- **Логическая модель:** Project → Model/Branch → Revision/Version (immutable snapshot, ссылается на объекты/ассеты/пакет) → Objects (definition/instance) + typed relations. Адресация: `projectId`, `modelId`, `versionId`, `objectId`, `applicationId` (внешний ID источника, стабильная связка).
- **Профили:** PostgreSQL + PostGIS (мультипользовательский сервер; индексы по ID/связям/bbox/SRID; JSONB для расширяемых payload, не вместо индексов), SQLite (локальный/офлайн; R*Tree; миграции/целостность), объектное хранилище (S3-совместимое/FS; content-addressed, ranged reads, dedup).
- **Пакет проекта:** manifest (проект, ревизия, замыкание зависимостей/ассетов, hash) + документы/объекты + бинарные ассеты; детерминированная упаковка/распаковка; офлайн-замыкание для SiteAPP.
- **Синхронизация:** offline-first реплика с change set/log; сравнение по стабильным ID + property hash; конфликты — по объекту/свойству с явным разрешением; восстановление через immutable history; авторизация/права — на уровне приложения (SiteAPP), не в BGD-геометрии.
- **Import/миграция legacy:** одноразовый импорт IFC/legacy в BGD с сохранением источника/отчёта потерь; coexistence-период без вечного двойного стека.

## 6. Версионирование и совместимость

- Семантические версии `BgdDocument` (минор — аддитивные поля, мажор — несовместимые изменения) + явные миграционные функции `N→N+1`, детерминированные и идемпотентные.
- Независимые версии sidecar-контрактов (exchange package/mapping/report; mapping; verification report; simulation).
- Возможности и профили версионируются явно (`capability`: supported/limited/unsupported + evidence); запрещено повышать `verified-runtime` без fixture/отчёта.
- Совместимость: читать старые документы всегда; писать в текущую версию; `sourceSchemaVersion`/provenance сохраняются.

## 7. Границы и анти-цели (чтобы не повторить ошибки)

- Не второй формат геометрии/feature-файл: DIL — расширение BGD + sidecar, а не `ir.py`-клон.
- Не solver/ядро в Core: только контракты и адаптеры.
- Не хранить всё в одном JSON: проект/ассеты/сетки/поля — раздельно, с индексами.
- Не делать BGD клоном IFC или обёрткой IFC; IFC/STEP/glTF — адаптеры.
- Не смешивать LGPL (BHoM/IfcOpenShell/OCCT-исключение — по условиям), Elastic 2.0 (CADmium), EE-каталоги (Speckle) с Apache/MIT-кодом BGD.
- Не подменять JSON текстовым DSL: DSL — производная поверхность (если вообще нужна).
- Не обещать восстановление «намерения» из STEP: только доказуемая эквивалентность в допуске с residual/вердиктом.

## 8. Целевая диаграмма зависимостей задач (высокоуровнево)

```text
GATE-00
  ├─ PROJ-01 (project graph/package) ─┬─ GIS-01
  │                                   ├─ COLLAB-01/SYNC-01
  │                                   ├─ DATA-01 (quantities/properties) ─┬─ SIM-01/02
  │                                   │                                  ├─ REQ-01
  │                                   │                                  └─ CONN-01
  │                                   └─ REG-01 ─ REG-02 ─ AI-01/02 / SDK-01
  ├─ EXCH-02 ─ EXCH-03 ─┬─ MECH-01/02 (FreeCAD feature-tree) ─ CONF-02
  │                     ├─ BIM-01/02/03
  │                     ├─ VIS-01 / DOC-01
  │                     └─ MECH-03 (research STEP recognition)
  ├─ CORE-01 (DIL RFC) ─ CORE-02 (mapping/read-back) ─ MECH-01/02
  ├─ CORE-03 (incremental eval/diff/cache)
  ├─ CONF-02 (two-sided verification)
  └─ COMPAT-01 (legacy quarantine decision)
```
