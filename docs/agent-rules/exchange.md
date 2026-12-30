# Exchange Preservation Invariants

Normative rules for IFC, STEP, glTF/GLB, SVG, DXF and future exchange formats. Universal invariants and links to other rules are in [AGENTS.md](../../AGENTS.md).

Follow [RFC-EXCH-01](../RFC-EXCH-01_SOURCE_PRESERVATION_AND_LOSS_REPORT.md), [RFC-EXCH-02](../RFC-EXCH-02_EXCHANGE_PACKAGE_MAPPING_AND_REPORTS.md), [ADR-008](../adr/ADR-008-exchange-preservation-boundary.md), [ADR-009](../adr/ADR-009-exchange-package-mapping-and-report-contracts.md) and [the exchange baseline](../EXCHANGE_FORMATS_BASELINE.md).

- Preserve exact source bytes as immutable, SHA-256-addressed external assets before parsing. Never place large binary payloads in canonical JSON.
- Keep source-native IDs separate from BGD IDs; use deterministic, revision-scoped mappings.
- Import and export are independent capabilities. State exact versions, supported subset, fidelity and runtime.
- Every source field/entity gets an explicit disposition and diagnostic. No silent loss; approximations state method and tolerance.
- Procedural geometry, exact BRep, mesh and vector representations are distinct. Never claim BRep/editability from a mesh.
- BGD 0.5 units and axis conventions are not changed in-place. Unknown units/CRS remain unknown; CRS is owned by BGD-GIS-01.
- Registry owns binary storage/lifecycle; exchange tasks own shared mappings/reports/fixtures; existing domain tasks own format-specific adapters. Do not create parallel stores or duplicate task streams.
- An accepted RFC/ADR defines direction, not implementation authorization. Follow TASK_GRAPH dependencies and stage gates.
