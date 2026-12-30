# ADR-008 — Exchange Preservation Boundary

- **Status:** Accepted
- **Date:** 2026-12-30
- **Decision owner:** BGD standard owner
- **Related RFC:** [RFC-EXCH-01](../RFC-EXCH-01_SOURCE_PRESERVATION_AND_LOSS_REPORT.md)
- **Baseline:** `6d33b5f7d861221e2b8688af5afcfba5e8af5745`

## Context

BGD 0.5 declares IFC, STEP and glTF target profiles, but those declarations are not executable import/export adapters. SVG/DXF have partial legacy or vector support but no BGD exchange profiles. Legacy RuBIM conversion is not a BGD importer. Existing Core asset/provenance fields and the local catalog repository do not yet provide a complete, secure, immutable source-exchange lifecycle.

Format-specific adapters would otherwise duplicate source storage, IDs, provenance, unit conversion and loss diagnostics. Worse, an adapter could discard fields it cannot interpret, making future re-import impossible.

## Decision

1. **Preserve source bytes before interpretation.** Original source files are immutable, SHA-256 addressed binary assets outside canonical BGD JSON. Derived mesh/vector/preview/export files are separate artifacts.
2. **One shared exchange contract.** Source identity mapping, provenance, mapping/loss reports and evidence are shared across formats. Do not create per-format registries or parallel loss-report implementations.
3. **Import and export are independent capabilities.** Each adapter declares direction, exact source/target version, supported subset, fidelity, runtime and limitations independently.
4. **Unknown data is never silently discarded.** Preserve the original source; account for extracted fields/entities as native, transformed, approximated, preserved-as-asset or unsupported-with-diagnostic.
5. **Representation fidelity is explicit.** Procedural geometry, exact BRep, tessellated mesh and vector drawing are distinct. Mesh is not BRep; rendered SVG is not editable CAD.
6. **Coordinate semantics have one owner.** BGD 0.5 mm/deg/Z-up remains unchanged. CRS, georeferencing and vertical datum belong to BGD-GIS-01. Exchange adapters consume that contract.
7. **Registry is the only binary asset lifecycle owner.** BGD-REG-01/02 own immutable revisions, content-addressed storage, access, streaming, quotas and retention. Core stores portable references only.
8. **No schema mutation in this documentation step.** New source asset roles, structured provenance, mapping and loss report require a follow-up schema/version RFC and migration plan.
9. **Existing task ownership is reused.** STEP uses BGD-MECH-01/02; IFC uses BGD-BIM-03; glTF/GLB uses BGD-VIS-01; SVG/DXF use BGD-DOC-01; GIS semantics use BGD-GIS-01. Shared foundations use BGD-EXCH-02/03.
10. **Verified status requires independent evidence.** Profile presence, parser success or self-generated round-trip is insufficient. Conformance requires pinned fixtures, negative tests and independent validators/reference tools.

## Consequences

### Positive
- Original information remains available for future parsers and richer adapters.
- Identity, provenance, loss reporting and storage behavior are consistent across formats.
- New formats can plug into the same foundation without parallel infrastructure.
- Capability claims become auditable and precise.

### Costs / constraints
- Registry and schema work must precede complete exchange adapters.
- Large binary files require streaming and lifecycle policy; the current local 10 MiB cap is not a scalable asset service.
- Some imports remain partial and may be useful only as source assets until a native parser exists.
- Exact BRep, IFC semantics and full SVG fidelity require target-specific tools and independent verification.

## Ownership

| Contract | Owner |
|---|---|
| Core schema, IDs and semantic model | CORE |
| Source assets, immutable revisions, storage and access | BGD-REG-01/02 |
| Source mapping and loss report | BGD-EXCH-02 / CONF + CORE |
| Exchange fixtures and independent harness | BGD-EXCH-03 / CONF |
| CRS/georeferencing | BGD-GIS-01 |
| Format adapters | Existing MECH/BIM/VIS/DOC task owners |

## Implementation gate

This ADR accepts architecture, not implementation. Do not change BGD 0.5 schema, MIME allowlists, asset size limits, Registry storage, importer/exporter code or target profiles until the corresponding task is marked `ready`, schema/version decision is recorded and acceptance fixtures are approved.
