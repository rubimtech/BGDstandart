# ADR-009 — Exchange Package, Identity Mapping and Loss Report Contracts

- **Status:** Accepted
- **Date:** 2026-12-30
- **Decision owner:** BGD standard owner
- **Related RFC:** [RFC-EXCH-02](../RFC-EXCH-02_EXCHANGE_PACKAGE_MAPPING_AND_REPORTS.md)
- **Baseline:** `c9d6bd35b2775f3c78c5b5085058e8531bde1954`

## Context

RFC-EXCH-01 and ADR-008 accepted the architecture for preserving source bytes and reporting exchange losses, but left the shared data contract open. Importers, exporters, Registry storage, conformance fixtures and future format adapters need concrete schemas for exchange lineage, source identity mapping and structured loss reports without changing BGD 0.5 documents or Core semantics.

## Decision

Accept RFC-EXCH-02 as the shared exchange contract direction with the following decisions:

1. **Three versioned sidecar artifacts.** Exchange package manifest, exchange mapping set and exchange report are independent canonical JSON documents with their own schemas (`exchange-package`, `exchange-mapping`, `exchange-report`) under the existing `https://bgd-spec.local/schemas/...` convention. They are not embedded in BGD 0.5 `BgdDocument` or Core IR.
2. **Canonical and evidence separation.** Deterministic contract content (`canonical`) is hashed with RFC 8785 canonical JSON; timestamps, execution environment and other non-deterministic run metadata live in `evidence` and are excluded from canonical hashes.
3. **Deterministic identities.** `mappingId`, `mappingSetId`, `operationId`, `reportId` and `packageId` are derived from canonical content and contract version. Target document revision is a scope attribute, not part of `mappingId`.
4. **Direction-keyed endpoints.** Import and export have distinct `source`/`target` unions keyed by `direction`; a successful import does not imply export support.
5. **Immutable mappings and explicit reconciliation.** Mapping statuses are `mapped`, `ambiguous`, `unmapped` and `conflict`; superseding or dropping mappings is recorded by a separate reconciliation operation, never by mutating or retiring existing entries.
6. **Exhaustive accounting.** Reports declare a coverage universe; every entity/field has an explicit disposition, and large populations may use aggregate entries with reconciled counts.
7. **Explicit loss policy.** Operation/report statuses (`succeeded`, `partial`, `failed`, `blocked`) follow from diagnostics and the operation's declared `lossPolicy`; approximated/unsupported content is never silently accepted.
8. **Coordinate and unit boundary.** Operations record source/target units, axes, frames, transform chain and conversion tolerance. CRS/georeferencing remains owned by BGD-GIS-01; unknown units/CRS are never guessed.
9. **Separate tolerances, license and extensions.** Engineering, CAD-kernel and tessellation tolerances are distinct typed records with justified `null`; license status and redistribution permission are separate fields; format-specific data uses bounded namespaced extensions.
10. **Compatibility preserved.** BGD 0.5 `BgdDocument`, Core IR, `BgdAssetRefDef`, `BgdProvenanceDef`, `ImporterPipelineReport` and existing catalog documents remain valid; legacy string losses remain readable and are mapped into the new report contract without silent deletion.

## Consequences

### Positive

- Formats and Registry share one mapping, storage-reference and loss-report contract without per-format reimplementations.
- Canonical hashes and IDs are reproducible; audit evidence and run timestamps stay separate.
- Large models are representable through aggregate entries and chunked reports.
- Import/export capability claims and losses are explicit and machine-verifiable.

### Costs / constraints

- Schema IDs, canonicalization and mapping identity are now fixed for sidecar 1.0.0; breaking changes require 2.0.0 with migration notes.
- Implementation needs split work across schema/validators, SDK compatibility, Registry storage and conformance fixtures.
- Final public schema host/domain, Registry storage scheme, chunking and multi-document package scope remain open review questions.

## Ownership

| Contract | Owner |
|---|---|
| Exchange envelope, canonicalization, mapping/report semantics | BGD-EXCH-02 / CORE + CONF |
| Sidecar schemas and validators | BGD-EXCH-02 / CORE + CONF |
| Exchange fixtures and independent harness | BGD-EXCH-03 / CONF |
| Immutable binary assets, storage refs, authorization, quotas | BGD-REG-01/02 / REG |
| CRS and georeferencing | BGD-GIS-01 |
| Format adapters | Existing MECH/BIM/VIS/DOC task owners |

## Implementation gate

This ADR accepts the contract direction, not implementation. Do not change BGD 0.5 schema, Core IR, importer/exporter code, Registry storage or MIME allowlists until the corresponding tasks are marked `ready` by the owner and implementation PRs carry their own schema, negative/edge-case tests, validation evidence and security review. BGD-GIS-01 and BGD-REG-01/02 dependencies remain required for CRS and storage integration.
