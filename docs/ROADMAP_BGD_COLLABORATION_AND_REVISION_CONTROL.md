# BGD Collaboration and revision control
Status: proposed supplemental roadmap; pending audit, not implemented.
Parent: [Master roadmap](ROADMAP_BGD_MASTER.md).

## 01 — Domain gap review and RFC
Consume the shared baseline inventory and ownership matrix from the [Master roadmap](ROADMAP_BGD_MASTER.md#binding-coordination-rules). Review only domain-specific gaps; do not repeat the central audit. Register unique deliverables and dependencies in TASK_GRAPH.

## 02 — Canonical scope
Stable IDs, semantic diff, patches, branches, three-way merge, conflicts, approvals, audit logs and permissions. Define typed entities, stable references, validity, explicit unknowns and validation diagnostics. Separate canonical semantics from host UI and storage encoding.

## 03 — Integration
Consume the [shared SDK and artifact contracts](ROADMAP_BGD_AI_NATIVE_ARTIFACT_PROTOCOL_AND_RENDERING_SDK.md) and [shared UI contract](ROADMAP_BGD_UNIVERSAL_DECLARATIVE_UI.md). Specify only domain bindings, fixtures and integration deltas for ApexCAD, SiteAPP and MCP. Preserve permissions and provenance.

## 04 — Acceptance
Offline sync, concurrent edits, conflict resolution, recovery and authorization tests. Publish positive/negative fixtures, compatibility and loss reports, reproducible evidence and migration notes. No unsupported capability claims.

## Execution
Separate tasks and atomic commits; start with audit, then reviewed RFC. Scope and exact schema remain provisional. Follow master dependency order.
