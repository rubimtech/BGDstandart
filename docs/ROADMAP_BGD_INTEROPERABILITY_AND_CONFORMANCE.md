# BGD Interoperability and conformance
Status: accepted supplemental roadmap; shared audit and architecture decision recorded; format implementations remain planned/gated.
Parent: [Master roadmap](ROADMAP_BGD_MASTER.md).

## 01 — Domain gap review and RFC
Shared audit completed: [Exchange Format Preservation Baseline](EXCHANGE_FORMATS_BASELINE.md). Shared architecture accepted in [RFC-EXCH-01](RFC-EXCH-01_SOURCE_PRESERVATION_AND_LOSS_REPORT.md) and [ADR-008](adr/ADR-008-exchange-preservation-boundary.md). Review only domain-specific gaps; do not repeat the central audit. Register unique deliverables and dependencies in [TASK_GRAPH](../TASK_GRAPH.md).

## 02 — Canonical scope
IFC, STEP, glTF/GLB, SVG and DXF are the first exchange audit scope. DWG, OpenUSD, CityGML and other domain formats remain future feasibility candidates; DXF support does not imply DWG support. Use one shared source preservation, identity mapping and loss-report contract, not per-format registries. For IFC, STEP, glTF/GLB, SVG and DXF record official format specifications and preserve source data during conversion to BGD, including unsupported payloads, IDs, units, placements, styles and provenance (see [CONFORMANCE.md §6](../CONFORMANCE.md)). Define typed entities, stable references, validity, explicit unknowns and validation diagnostics. Separate canonical semantics from host UI and storage encoding.

## 03 — Integration
Consume the [shared SDK and artifact contracts](ROADMAP_BGD_AI_NATIVE_ARTIFACT_PROTOCOL_AND_RENDERING_SDK.md) and [shared UI contract](ROADMAP_BGD_UNIVERSAL_DECLARATIVE_UI.md). Specify only domain bindings, fixtures and integration deltas for ApexCAD, SiteAPP and MCP. Preserve permissions and provenance.

## 04 — Acceptance
Licensing review, golden round-trip and negative loss fixtures for IFC, STEP, glTF/GLB, SVG and DXF, stable identity and verified capability matrix. Publish positive/negative fixtures, compatibility and loss reports, reproducible evidence and migration notes. A negative test with an intentionally dropped field or changed unit/transform must fail. No unsupported capability claims.

## Execution
Separate tasks and atomic commits; start with audit, then reviewed RFC. Shared architecture is accepted; exact schema/IR changes remain gated by BGD-EXCH-02 and an explicit schema/version/migration decision. The shared fixture harness is BGD-EXCH-03. Format work reuses existing owners: BGD-MECH-02 (STEP), BGD-BIM-03 (IFC), BGD-VIS-01 (glTF/GLB), BGD-DOC-01 (SVG/DXF), BGD-REG-01/02 (binary asset lifecycle), BGD-GIS-01 (CRS). Follow [TASK_GRAPH](../TASK_GRAPH.md) and master dependency order. Acceptance of this roadmap does not authorize implementation until dependencies and stage gates are ready.
