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

## Proposed architecture-audit packages (2026-12-31)

Source: [architecture audit](docs/audits/BGD_ARCHITECTURE_AUDIT_2026-12-31.md), [CAD-01 research](docs/research/CAD-01_FEATURETREE.md), [plan](docs/plans/2026-12-31-bgd-development-plan.md). Rows are proposed planning IDs, not Issues and not execution authorization; GATE-00 and existing ownership rules remain in force. No new geometry storage format is introduced: these tasks extend BgdDocument/Core IR, EXCH-02 sidecars and the conformance harness.

| ID | Workstream | Unique deliverable | Dependencies | Status |
|---|---|---|---|---|
| BGD-PROJ-01 | CORE | Canonical project package/graph RFC and minimal contract: project, site, building, levels, spaces, systems, revisions, lazy loading | GATE-00, PLAN-01, GIS-01, REG-01 | proposed |
| BGD-CORE-01 | CORE | Design Intent Layer RFC: stable feature identity, symbolic topology selectors, non-goals and migration policy; no schema mutation in this task | GATE-00, EXCH-02, PLAN-01 | proposed |
| BGD-CORE-02 | CORE | Feature mapping/read-back contract and sidecar schemas: BGD feature ↔ native feature, edit-by-name → `applyBgdPatch` with `expectedRevision` | CORE-01, EXCH-02, REG-01 | proposed |
| BGD-CONF-02 | CONF | Two-sided geometry verification: Boolean-free IoU with confidence interval / symmetric difference, `VERIFIED|PARTIAL|REFUSED` verdict contract, conformance reports | 027-04, 027-02 | proposed |
| BGD-MECH-03 | MECH | STEP → feature-tree recovery research spike with refusal classes, residual and equivalence-not-intent evidence; no production claim | MECH-02, CORE-01, EXCH-03 | proposed |
| BGD-COMPAT-01 | CONF | Legacy RuBIM surface inventory (API routes, components, lib, dependencies) and quarantine/deprecation boundary decision | — | proposed |
