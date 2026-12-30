# BGD Interoperability and conformance
Status: proposed supplemental roadmap; pending audit, not implemented.
Parent: [Master roadmap](ROADMAP_BGD_MASTER.md).

## 01 — Domain gap review and RFC
Consume the shared baseline inventory and ownership matrix from the [Master roadmap](ROADMAP_BGD_MASTER.md#binding-coordination-rules). Review only domain-specific gaps; do not repeat the central audit. Register unique deliverables and dependencies in TASK_GRAPH.

## 02 — Canonical scope
IFC, STEP, glTF/GLB, SVG, DXF/DWG, OpenUSD, CityGML and domain adapters; mapping profiles and loss reports. For IFC, STEP, glTF/GLB, SVG and DXF record official format specifications and preserve source data during conversion to BGD, including unsupported payloads, IDs, units, placements, styles and provenance (see [CONFORMANCE.md §6](../CONFORMANCE.md)). Define typed entities, stable references, validity, explicit unknowns and validation diagnostics. Separate canonical semantics from host UI and storage encoding.

## 03 — Integration
Consume the [shared SDK and artifact contracts](ROADMAP_BGD_AI_NATIVE_ARTIFACT_PROTOCOL_AND_RENDERING_SDK.md) and [shared UI contract](ROADMAP_BGD_UNIVERSAL_DECLARATIVE_UI.md). Specify only domain bindings, fixtures and integration deltas for ApexCAD, SiteAPP and MCP. Preserve permissions and provenance.

## 04 — Acceptance
Licensing review, golden round-trip and negative loss fixtures for IFC, STEP, glTF/GLB, SVG and DXF, stable identity and verified capability matrix. Publish positive/negative fixtures, compatibility and loss reports, reproducible evidence and migration notes. A negative test with an intentionally dropped field or changed unit/transform must fail. No unsupported capability claims.

## Execution
Separate tasks and atomic commits; start with audit, then reviewed RFC. Scope and exact schema remain provisional. Follow master dependency order.
