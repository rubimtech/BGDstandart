# BGD Product configuration and catalogs
Status: proposed supplemental roadmap; pending audit, not implemented.
Parent: [Master roadmap](ROADMAP_BGD_MASTER.md).

## 01 — Audit and RFC
Inventory existing schemas, implementation and roadmaps; reconcile overlaps before adding fields. Reuse identity, units, provenance, revisions, persistence and SDK. Define dependencies, migration and versioned extension contracts.

## 02 — Canonical scope
Families, variants, option constraints, compatibility, SKU, catalog revisions, selection rules and immutable references. Define typed entities, stable references, validity, explicit unknowns and validation diagnostics. Separate canonical semantics from host UI and storage encoding.

## 03 — Integration
Define SDK/API contracts for TypeScript, Python, .NET and C++ where applicable. Integrate ApexCAD presentation, SiteAPP workflow and relevant MCP/adapters without duplicating core semantics. Preserve permissions and source provenance.

## 04 — Acceptance
Test invalid combinations, substitutions, revision pinning and configuration UI. Publish positive/negative fixtures, compatibility and loss reports, reproducible evidence and migration notes. No unsupported capability claims.

## Execution
Separate tasks and atomic commits; start with audit, then reviewed RFC. Scope and exact schema remain provisional. Follow master dependency order.
