# BGD Task Graph & Collaborative Development

Рабочий граф для владельца, разработчиков и AI-агентов. Канонический scope этапов — [docs/roadmap.md](docs/roadmap.md). Этот файл фиксирует стабильные task IDs, зависимости и критерии, а не дублирует процент готовности. Статусы ниже — исходный план на 28.12.2026; консолидированные пакеты расширений добавлены 30.12.2026, без назначения исполнителей и создания GitHub Issues.

## 1. Контракт задачи

ID (immutable), title, workstream, stage, scope/non-goals, dependencies (IDs), status, priority, owner/assignee (optional), baseline SHA, inputs, acceptance/checks, expected artifacts, blockers, RFC/ADR, Issue/PR, evidence SHA. Status: proposed/planned/ready/in-progress/in-review/blocked/done/cancelled. Done только после acceptance и разрешённого merge/review; planned не означает ready. Dependencies — gating prerequisites, а не просто тематические связи. Отсутствие исполнителя не означает доступ к правам merge.

## 2. Обязательные текущие задачи

| ID | Workstream | Задача | Depends on | Status / acceptance |
|---|---|---|---|---|
| BGD-027-00 | CONF | Baseline, CI diagnosis/repair, JSON-only clean verify | — | active: [local JSON-only verify passed](reports/STAGE_02_7_EVIDENCE.md); remote CI diagnosis queued after standard work |
| BGD-027-01 | CORE | Повторяющиеся порты, stable IDs, manifold 2…12 по источнику | baseline | in-review: [0.6.0 draft](spec/0.6/specification.md), 44 manifold scenarios across counts, valve types and connection sides |
| BGD-027-02 | CONF | Independent parity methodology, reference runners, actual metrics | baseline | in-progress: [static snapshot evidence](docs/legacy-loss-matrix.md); matched configurations and remaining subsystem metrics pending |
| BGD-027-03 | VIS | Legacy parity corrections, dynamic compare and 2D/3D/UGO state | 027-01, 027-02 | in-progress: restored 29 tapered primitives in 12 static models, [34 extent comparisons pass](docs/legacy-loss-matrix.md); dynamic and representation evidence pending |
| BGD-027-04 | MECH | CAD reference harness (not production adapter) | baseline, 027-02 | in-progress: [FreeCAD/OCCT evidence](reports/stage-02-7-cad-reference.json) for bushing, flange and reducer; three fixtures pending |
| BGD-027-05 | CONF | Security dependency verification, regression | baseline | in-progress: scoped PostCSS fix, Tailwind patch update and unused dev tools removed; [production and full npm audits](reports/STAGE_02_7_EVIDENCE.md) returned zero findings |
| BGD-GATE-00 | CORE/CONF | Standard-readiness gate (web and CAD distinct) | 027-00…05 | pending: documented owner decision |

Baseline shorthand in table = BGD-027-00; numbered dependencies refer to same BGD prefix. Stage 02.7 acceptance is established by its existing task; this summary does not supersede it. A conditional result cannot silently unlock downstream production work.

## 3. Future work packages

| ID | Workstream | Scope | Gating dependencies | Status |
|---|---|---|---|---|
| BGD-REG-01 | REG | Immutable revisions, dependency lock and verified offline package closure | GATE-00 | proposed |
| BGD-REG-02 | REG | PostgreSQL Registry/API, assets, entitlement/provenance, search | GATE-00, REG-01, EXCH-02 | planned |
| BGD-AI-01 | AI | MCP discover/get/validate/compile/measure/patch/package over current Core | REG-02, GATE-00 | planned |
| BGD-MECH-01 | MECH | FreeCAD/CadQuery/build123d native subset | GATE-00, 027-04 | planned |
| BGD-MECH-02 | MECH | FCStd/STEP import, exact BRep, source preservation, loss diagnostics, editability round-trip | MECH-01, EXCH-02, EXCH-03, REG-02 | planned |
| BGD-BIM-01 | BIM | Revit native RFA subset (existing profiles) | GATE-00, adapter/conformance contract | planned |
| BGD-BIM-02 | BIM | Archicad GDL and Renga native subsets, independent targets | GATE-00, adapter/conformance contract | planned |
| BGD-BIM-03 | BIM | IFC 4.3 linkage/exchange, spatial/semantic mapping and loss evidence | GATE-00, EXCH-02, EXCH-03, GIS-01, REG-02 | proposed |
| BGD-VIS-01 | VIS | glTF/GLB import/export, scene/material/extension mapping and web SDK regression | GATE-00, EXCH-02, EXCH-03, REG-02 | planned |
| BGD-AI-02 | AI | Agent SDK authoring/validation workflows and benchmark | AI-01, verified target subsets | planned |
| BGD-DOM-01 | ELEC | Device capability and modular DIN cabinet pilot | GATE-00, relevant RFC | proposed |
| BGD-SIM-01 | SIM | Solver profile contract and independent CFD/light pilots | GATE-00, relevant RFC | proposed |
| BGD-SIM-02 | SIM | Linked network/thermal/acoustic/energy scenarios | SIM-01 | proposed |
| BGD-AUTO-01 | AUTO | Automation graph/config compiler, offline simulation | DOM-01, relevant RFC | proposed |
| BGD-LIFE-01 | LIFE | Deployment/commissioning/as-built/telemetry pilot | AUTO-01, BIM-03, approved safety boundary | proposed |
| BGD-LIFE-02 | LIFE | Service, reliability, calibration/drift and lifecycle change | LIFE-01, SIM-02 | proposed |
| BGD-ORCH-01 | AI | Read-only Roadmap Viewer / task graph API, schema/RFC; later agent coordination | agreed task contract and owner scope | proposed |
| BGD-CONF-01 | CONF | Exchange format preservation baseline for IFC, STEP/ISO 10303-21, glTF/GLB, SVG and DXF: current support inventory, official-spec mapping, required preserved fields, loss-gap matrix and fixture plan | owner scope | done: merged in main at 3f07004; audit baseline 248f70b, reviewed baseline 6d33b5f |
| BGD-AUDIT-01 | CONF | Independent final audit of declared profiles and product | evidence of relevant shipped stages | planned |

IDs in tables are plans, not existing Issues. Gate references and semantic dependencies must be replaced with agreed IDs/decisions when machine-readable graph is introduced. No target, assignee, completion or release claim is inferred from this file.

## 3A. Exchange preservation foundation

Within this section, `EXCH-xx` is shorthand for `BGD-EXCH-xx`. The exchange audit is complete and recorded in [format baseline](docs/EXCHANGE_FORMATS_BASELINE.md). The shared architecture is accepted by [RFC-EXCH-01](docs/RFC-EXCH-01_SOURCE_PRESERVATION_AND_LOSS_REPORT.md) and [ADR-008](docs/adr/ADR-008-exchange-preservation-boundary.md). These decisions do not implement importers/exporters or authorize schema mutation.

| ID | Workstream | Scope | Depends on | Status / acceptance |
|---|---|---|---|---|
| BGD-EXCH-01 | CONF/CORE | Shared exchange architecture: source preservation, identity mapping, structured loss reports, import/export capability split and ownership | BGD-CONF-01, owner decision | done: RFC-EXCH-01 + ADR-008 merged in main at 3f07004; architecture accepted, docs-only |
| BGD-EXCH-02 | CORE/CONF | Versioned source-asset metadata, source identity mapping, provenance, mapping/loss report contract; schema/version RFC and migration policy | EXCH-01, CORE version decision, GIS-01 coordinate boundary | accepted contract: [RFC-EXCH-02](docs/RFC-EXCH-02_EXCHANGE_PACKAGE_MAPPING_AND_REPORTS.md) + [ADR-009](docs/adr/ADR-009-exchange-package-mapping-and-report-contracts.md); implementation gated pending owner-approved schema/validator, SDK and Registry PRs |
| BGD-EXCH-03 | CONF | Shared exchange fixture pack and independent conformance harness for IFC/STEP/glTF/SVG/DXF | EXCH-02, BGD-027-02 | planned: positive/negative fixtures, pinned independent validators, deterministic mappings, loss sensitivity and evidence reports |

**Existing task ownership (no duplicate per-format tasks):**
- STEP/FCStd → BGD-MECH-01/02; IFC → BGD-BIM-03; glTF/GLB → BGD-VIS-01; SVG/DXF → BGD-DOC-01; CRS/georeferencing → BGD-GIS-01.
- BGD-REG-01/02 own immutable revisions, binary asset storage, access control, streaming, quotas and retention. Exchange tasks define metadata and conformance requirements but do not create a second asset store.
- BGD-EXCH-02 owns shared semantic metadata/mapping/loss contract; BGD-EXCH-03 owns shared fixture/conformance machinery. Format tasks implement only their format-specific adapters and mappings.
- Existing format tasks become implementation-ready only after their shared dependencies and the applicable G0/Stage gates are satisfied. `planned` is not `ready`.

## 4. Оркестрация и параллельная работа

1. Agent reads AGENTS.md + task, checks HEAD and dependencies, reports blockers. Select only permitted IDs; planned/proposed not executable without owner/maintainer approval.
2. Assign one owner per task (human accountable, optional agent executor), mark scope and output paths; concurrent tasks use separate branches and avoid conflicting files/contracts.
3. Child tasks can refine planned execution but not expand scope. Shared contract changes go through RFC/ADR and reviewer before downstream work.
4. Executor returns diff/PR, reports, tests, artifacts and actual status. Reviewer checks independently. No agent can self-approve acceptance or merge by virtue of generating code.
5. Orchestrator can suggest next ready task with dependencies satisfied, but cannot activate deployments, commit/push, grant access, or transition stage without approval.

## 5. Будущий машиночитаемый граф (RFC, не реализация)

Предложить JSON Schema tasks + dependencies DAG, stable IDs, status machine, revision/optimistic concurrency, ownership/permissions, evidence links and audit history. Validate duplicate IDs, missing deps, cycles, illegal transition and stale revision. Separate planning data from component BGD JSON; no executable code. Web Roadmap view: filter workstreams/status/owner, tree/list/dependency views, task details, acceptance and evidence. Lazy fetch metadata; no need to load all artifacts. MCP read/search/next-ready first; write/claim/release behind explicit authorized actions and expected revision. No autonomous production operation.

GitHub Issues/PR and owner decisions remain authority until actual registry/orchestrator is agreed. No code change or TASK_GRAPH.json required by this initial documentation.

## Strategic roadmap reconciliation
Use [Master ownership matrix](docs/ROADMAP_BGD_MASTER.md#binding-coordination-rules) before registering future tasks. Existing IDs take precedence; C05 refines BGD-BIM-02, solver roadmap refines BGD-SIM-01/02, persistence refines BGD-REG-01/02, lifecycle refines BGD-LIFE-01/02. New domain tasks require explicit shared prerequisites, unique deliverable ownership, existing-code inventory and acceptance fixtures. No new execution authorization or status transition is implied.

## Proposed consolidated extension packages
All rows are proposed, not ready; existing gate and owner approval apply. IDs below are reserved planning IDs, not Issues. Dependencies use BGD- prefix shorthand. Existing tasks retain their IDs. Acceptance requires reviewed domain delta, fixtures, migration and evidence; no duplicate shared implementation. Individual stage labels in roadmaps are scope references, not independently executable IDs.

| ID | Dependencies | Unique deliverable | Source scope |
|---|---|---|---|
| BGD-PLAN-01 | GATE-00 | Central baseline inventory and contract gap matrix | A01; all domain audit stages consume inventory |
| BGD-UI-01 | PLAN-01 | Extend configurationUI semantics and widgets | U01–U05/U07 |
| BGD-SDK-01 | PLAN-01, REG-01 | Shared artifact envelope, Lite, SDK packaging and CLI | A02–A04/A07–A08; C01–C03 native bindings |
| BGD-UI-02 | UI-01, SDK-01 | Host renderers and native UI bindings | U06/U08, C04, A05 |
| BGD-DATA-01 | PLAN-01, REG-01 | Engineering reference datasets and evaluator | P01–P09; UI widgets via UI-01 |
| BGD-CAT-01 | PLAN-01, REG-01 | Catalog variants and selection | Product configuration |
| BGD-KIN-01 | PLAN-01 | Shared kinematics and mechanical assembly deltas | M01–M04 |
| BGD-MFG-01 | PLAN-01 | Manufacturing operations and quality | Manufacturing roadmap |
| BGD-DOC-01 | PLAN-01, SDK-01, EXCH-02, EXCH-03 | Drawing and documentation contracts; SVG/DXF exchange subsets and loss evidence | Drawings roadmap |
| BGD-COST-01 | PLAN-01, CAT-01 | Resource/rate and 4D/5D contracts | Construction roadmap |
| BGD-COLLAB-01 | REG-01, PLAN-01 | Semantic revision and collaboration | Collaboration roadmap |
| BGD-REQ-01 | PLAN-01 | Requirements and evidence | Compliance roadmap |
| BGD-GIS-01 | PLAN-01, REG-01 | Spatial/geology domain contracts | G01–G09; persistence via REG |
| BGD-PCB-01 | CAT-01, DATA-01, MFG-01, DOC-01, DOM-01 | Electronics and PCB domain profile | E01–E08 |
| BGD-MACH-01 | KIN-01, DATA-01, SIM-01 | Machinery and robotics profiles | M05–M08; FreeCAD via MECH-01/02 |
| BGD-XDOM-01 | KIN-01, PCB-01, SIM-01, AUTO-01, LIFE-01 | Mechatronics and hybrid simulation profile | X01–X07 |
| BGD-FURN-01 | KIN-01, CAT-01, MFG-01, DOC-01, COST-01, MECH-02 | Furniture profile and FurnitureCore integration | F01–F10 |
| BGD-SITE-01 | SDK-01, UI-02, COLLAB-01, REG-02, DOC-01 | SiteAPP vertical integration | A09/A10; complete engineering project pilot |

Existing BGD-BIM-02 owns C05; BGD-AI-01/02 own A06; BGD-SIM-01/02 own generic solver contracts; BGD-LIFE-01/02 own asset lifecycle; existing adapter registry and CONF own interoperability. BGD-AUDIT-01 must include evidence for every approved extension included in the release. Cross-domain requirements do not imply all optional profiles must ship together.

## Architecture review 2026-12-31 — proposed and changed tasks

Source: [Executive architecture review](docs/architecture-review/2026-12-31/00_EXECUTIVE_ARCHITECTURE_REVIEW.md), [gap analysis](docs/architecture-review/2026-12-31/03_BGD_ARCHITECTURE_GAP_ANALYSIS.md), [feature proposals](docs/architecture-review/2026-12-31/05_BGD_NEW_FEATURE_PROPOSALS.md), [roadmap proposal](docs/architecture-review/2026-12-31/06_BGD_ROADMAP_PROPOSAL.md), [ADR registry](docs/architecture-review/2026-12-31/08_BGD_ARCHITECTURE_DECISIONS.md), [CAD-01 research](docs/research/CAD-01_FEATURETREE.md). Rows are **proposed planning IDs, not Issues and not execution authorization**; `GATE-00` and existing ownership rules remain in force. No new geometry storage format is introduced: tasks extend `BgdDocument`/Core IR, EXCH-02 sidecars and the conformance harness. Changed existing tasks are marked `existing → proposed change`.

| ID | Название | Описание | Обоснование / источник | Статус | Приор. | Зависимости | Модули | Ожидаемый результат | Критерии приёмки / тесты | Оценка |
|---|---|---|---|---|---|---|---|---|---|---|
| BGD-PROJ-01 | Project graph / project package | RFC и минимальный контракт проекта: project→site→building→level→space→system→instance/definition, фазы, дисциплины, ревизии, lazy loading, ссылки на BgdDocument без дублирования | Mandate `BGD_COMPLETE_...`; Speckle project/model/version; gap 03 §3 | proposed | P0 (RFC) → P1 | GATE-00, PLAN-01, GIS-01, REG-01 | core (new project module), repository, reg | RFC + схема/валидаторы + вертикальный fixture | RFC reviewed; positive/negative fixtures; lazy/cycle tests; no BgdDocument duplication | 2–3 нед (impl) |
| BGD-CORE-01 | Design Intent Layer RFC | Стабильная идентичность feature, символические селекторы топологии, lowering в picks, non-goals/migration; без мутации схемы в этой задаче | CAD-01 (featuretree/MIT); FreeCAD-ModelContext; cadrust; ADR-P01/P02/P04 | proposed | P0 (RFC) | GATE-00, EXCH-02, PLAN-01 | docs/rfc, core design | Принятый RFC, открытые вопросы/альтернативы | RFC по шаблону; non-goals; миграционная политика; ревью Core/CONF/adapters | 2–3 дня docs |
| BGD-CORE-02 | Feature mapping / read-back contract | Sidecar-схемы «BGD feature ↔ native feature», правило Label=feature id, edit-by-name → `applyBgdPatch(expectedRevision)`, диагностика конфликтов | featuretree `fc_read.py`/`roundtrip.py`; ADR-009; F-01/F-02 | proposed | P1 | CORE-01, EXCH-02, REG-01 | core, adapter-sdk, exchange sidecar | Схемы/валидаторы + round-trip fixture | positive/negative fixtures; конфликт/неизвестный параметр → диагностика; нет kernel ids | 2–3 нед |
| BGD-CORE-03 | Semantic diff + incremental eval/cache | Diff-контракт (objects/features/params/constraints/ports/relations/assets) и content-key DAG-кэш с инвалидацией; отчёт replayed vs recomputed | cadrust content-key cache; BHoM IDiffing; KCL digest; F-08/F-11 | proposed | P1 | CORE-01, REG-01, CONF-02 | core, registry/cache | Контракт+реализация, тесты, бенчмарк | Детерминизм; tests инвалидации; 1k/10k benchmark; diff fixtures | 2–3 нед |
| BGD-CONF-02 | Two-sided geometry verification | Вердикт `VERIFIED|PARTIAL|REFUSED`, Boolean-free IoU с CI / симметричная разность, residual, проверка native tree по имени/типу/значению | featuretree `iou_check.py`/`cad_verify.py`; компенсирующие over/under-cut; F-09; ADR-P03 | proposed | P0 (contract) → P1 | 027-04, 027-02, EXCH-03 | conformance harness, adapter-sdk | Контракт вердикта + прототип + отчёты | Инварианты на компенсирующие ошибки; fixed seed/допуски; интеграция в CONFORMANCE | 1–2 нед |
| BGD-CONN-01 | Connection Contract | Типы соединений (резьба/фланец/пресс/разъём/клемма/отвод/воздух/крепление), стандарты, допуски, правила совместимости, передаваемые величины | IFC ports/relations; Speckle `CONNECTS_TO`; gap 03 §4; F-05; ADR-P08 | proposed | P1 | PROJ-01, DATA-01, KIN-01, EXCH-02 | core schema, domain registry, validator | RFC + схема/валидатор + fixtures | Несовместимость → ошибка; loss-отчёт адаптера; нет дубля ports | 2–3 нед |
| BGD-KIN-01 | Constraint graph / closures / mobility | existing → proposed change: constraint graph, отдельные `closures`/`couplings`, DOF/mobility отчёт, внешний pose solver, sim-факты отдельно | featuretree `assembly_ir.py`/`assembly_kin.py`; FreeCAD-ModelContext constraint graph; F-03/F-06 | existing → change | P2 | CORE-01, DATA-01 | core, adapter-sdk | Расширенный контракт+fixtures | 4-bar/planetary fixtures; DOF/residual; over/under-constrained tests | 2–3 нед |
| BGD-MECH-01 | FreeCAD/OCCT native subset | existing → proposed change: нативное дерево `PartDesign` (Label=BGD feature id), edit-by-name read-back, capability/loss report, покрытие 6 fixtures, двусторонняя проверка | CAD-01; `cad_verify.py`; 027-04; F-01/F-09 | existing → change | P1 | GATE-00, 027-04, CORE-01/02, EXCH-02/03, REG-01, CONF-02 | adapter-freecad, adapter-sdk | Исполняемый адаптер + отчёт | Реальный `freecadcmd` прогон с версиями; native tree check; 6 fixtures; loss report | 3–4 нед |
| BGD-MECH-02 | Exact MECH geometry/parametric | existing → proposed change: резьбовой болт, отвод, вложенная сборка; BRep/аналитика; двусторонняя проверка | 3 незавершённые CAD fixtures; CAD-01; F-09 | existing → change | P1 | MECH-01, CONF-02 | adapter-freecad, tests | Закрытые fixtures + отчёт | Все 6 fixtures; negative perturbations; loss report | 2–4 нед |
| BGD-MECH-03 | STEP → feature recovery research | Research spike 2.5D+residual: воспроизвести методику featuretree на NIST/своих fixtures, refusal classes, residual; без production-claim | featuretree `step_recognize.py`; NISTIR 7433; F-18 | proposed | P3 | MECH-02, CORE-01, EXCH-03 | research, scripts | Отчёт с метриками/выборкой/ограничениями | Воспроизводимые метрики; fixtures; решение владельца | 1–2 нед |
| BGD-DATA-01 | Quantity/Property Registry + physical properties | existing → proposed change: величины/единицы/конверсии/тип свойства/источник/неопределённость; физические свойства материалов вместо PBR-only | BHoM taxonomy (идеи, LGPL); bSDD/IFC; gap 03 §3; F-04; ADR-P07 | existing → change | P1 | GATE-00, PROJ-01 | core/domain registry, docs | Реестр + типизированные свойства + фикстуры | Dimension tests; unknown≠0; 2–3 домена; миграция property bags | 2–3 нед |
| BGD-SIM-01 | Simulation Contract | existing → proposed change: Case/SolverProfile/InputDataset/BoundaryConditions/MeshRef/Properties/Config; vendor-neutral | OpenFOAM/CalculiX/Elmer/SU2/EnergyPlus/Radiance; featuretree design-vs-sim; F-07; ADR-P06 | existing → change | P2 | DATA-01, REG-01, PROJ-01 | core/sim contract, adapter-sdk | RFC + схемы + валидаторы | Fixtures; unit/BC validation; no solver in Core | 2–3 нед |
| BGD-SIM-02 | Results, fields, time series | existing → proposed change: Results/Fields/TimeSeries/Provenance/Validation/Uncertainty, привязка к frozen revision; адаптеры 1–2 solver'ов | те же; F-07 | existing → change | P2 | SIM-01, REG-01, EXCH-02 | sim contract, adapters | Результаты+adapters+отчёты | Аналитический ответ; provenance/uncertainty tests; large-field asset test | 2–4 нед |
| BGD-REG-01 | Immutable revisions / package closure | existing → proposed change: lock/closure, content-addressed assets, детерминированная упаковка/распаковка, offline package | mandate §5; Speckle bundle/CAS; cadrust content keys; F-14; ADR-P09 | existing → change | P1 | GATE-00 | registry/package, repository | Контракт+реализация+negative tests | SHA-256; конфликты/циклы/недостающие зависимости; round-trip | 1–2 нед |
| BGD-REG-02 | PG+PostGIS registry/API + SQLite offline | existing → proposed change: профили хранения, индексы/relations/SRID/bbox, API, миграции; авторизация — в приложении | mandate §5.2–5.4; Speckle; F-14; ADR-P09 | existing → change | P1 | REG-01, PROJ-01, GIS-01 | registry/server, storage | Реализация+round-trip между профилями | Semantic-lossless round-trip; benchmark; conflict/restore tests | 3–4 нед |
| BGD-EXCH-02 | Exchange sidecar implementation | existing (contract accepted) → proposed split: runtime-реализация схем package/mapping/report + валидаторы (canonical JSON RFC 8785) | ADR-009; RFC-EXCH-02; F-10 | existing → impl | P1 | GATE-00, REG-01, GIS-01 | exchange core/sidecar, validators | Схемы/валидаторы + fixtures | Positive/negative fixtures; source bytes immutable; deterministic hash; large-model aggregation | 2–3 нед |
| BGD-EXCH-03 | Exchange fixture pack + harness | existing → proposed change: license-clean fixtures (source/hash/expected-mapping/losses/semantics/negative), identity mapping, round-trip harness, double-sided verification | CONFORMANCE §6; EXCH baseline; F-09/F-10 | existing → change | P1 | EXCH-02, CONF-02 | tests/fixtures/exchange, harness | Harness + отчёт | Source hash; mapping deterministic; loss dispositions; negative tests | 2–3 нед |
| BGD-AI-01 | MCP over Core | existing → proposed change: типизированные инструменты discover/validate/compile/measure/diff/patch/simulate/package; read-only default; limits/audit | MCP spec; Zoo MCP; featuretree skills; F-15; ADR-P10 | existing → change | P1 | REG-02, CORE-01/02, CONF-02 | mcp-server, sdk | MCP-сервер + контрактные тесты | Contract tests; limits; no whole-model prompt; no vendor deps in Core | 2–3 нед |
| BGD-AI-02 | Validation/report tools + approval | existing → proposed change: patch approval-политика, validation/report tools, аудит-след, security-review | F-13/F-15; ADR-P10 | existing → change | P1 | AI-01, REQ-01 | mcp-server, security | Политика+инструменты | Approval/deny tests; audit log; injection tests | 1–2 нед |
| BGD-SYNC-01 | Offline-first sync/merge | Change set/log, merge/conflict разрешение по стабильным ID+property hash, restore, отчёт конфликтов; офлайн-реплика | Speckle sync/compare; mandate §5; F-14; ADR-P09 | proposed | P2 | REG-02, PROJ-01, COLLAB-01 | registry/sync | Протокол+прототип | Round-trip офлайн→онлайн; conflict/restore tests | 2–3 нед |
| BGD-DSL-01 | BGD DSL research | Research: нужен ли ограниченный DSL поверх JSON (compile→BGD, round-trip, LSP), при отказе — обоснование; JSON остаётся каноном | KCL/Zoo; featuretree IR; F-12; ADR-P01 | proposed | P3 | CORE-01, AI-01, GATE-00 | research | Отчёт+возможный прототип | Критерии/альтернативы; решение владельца | 1–2 нед |
| BGD-COMPAT-01 | Legacy RuBIM quarantine | Инвентаризация legacy routes/components/lib/deps; решение keep/freeze/hide/delete/migrate; ADR; план вывода без потери данных | Audit 2026-12-31; legacy `lib/*`, `/api/*`; F-17; ADR-P12 | proposed | P0 | — | docs, app, lib, deps | Таблица решений + ADR | Все маршруты/модули/зависимости учтены; сборка/тесты не сломаны; `/compare` контракт сохранён/решён | 1–2 дня |

**Изменения без новых ID:** `BGD-027-00` — владелец починки таймаута теста и диагностики CI; `BGD-VIS-01`/`BGD-BIM-01/02/03`/`BGD-DOC-01` — обязательные двусторонняя проверка, версии хоста/SDK, loss-отчёт; `BGD-REQ-01` — декларативные validation rules (IDS-подобные), не дублировать schema validation; `BGD-PLAN-01` — инвентаризация/границы, не альтернативный roadmap; `BGD-COLLAB-01` — semantic diff/review workflow; `BGD-SITE-01` — границы с PROJ-01/SYNC-01/REG-02, authz в SiteAPP; `BGD-PCB-01`/`ELEC` — связь с CONN-01/DATA-01. Удаление существующих задач не требуется.
