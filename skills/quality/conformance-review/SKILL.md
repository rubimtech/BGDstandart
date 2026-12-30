---
name: bgd-conformance-review
description: Independently assess BGD documents and target adapters against schema, semantic, geometric, assembly, connector and capability contracts with reproducible evidence.
tags: [bgd, conformance, qa, parity, adapter]
---

# BGD conformance review

## Independence
Review the actual source, diff, fixtures and measured outputs. Do not rely on the author agent's summary. If you authored the implementation, state that this is a self-review and do not label it independent.

## Sources
Read `CONFORMANCE.md`, `ADAPTER_REGISTRY.md`, `docs/capability-matrix.md`, Core validators, conformance tests and the selected profile definition in `packages/adapter-sdk/src/profiles.ts`.

## Review sequence
1. Pin baseline SHA, source document ID/revision/hash, schema version, Core version, adapter/profile/version and target runtime.
2. Check schema validation and semantic diagnostics independently. A passing schema is only structural evidence.
3. Check identity, references, units, transforms, parameter resolution, constraints, graph outputs, materials and deterministic normalization.
4. Check geometry using independent expected values: dimensions/bounds, volume where analytically computable, topology/validity in the actual CAD kernel, clearances and tolerance budgets.
5. Check every connector/anchor: stable ID, frame, location, direction, role, interface, units and mating semantics. Include deliberately perturbed negative fixtures.
6. For assemblies, check pinned definitions, dependency closure, missing refs, cycles, transforms, mates, configuration and BOM semantics.
7. Check representations and behavior separately: 2D/UGO alignment, coarse/detailed geometry, UI binding, signal/display/flow semantics. Do not infer parity from screenshots alone.
8. For adapters, compare declared capability with actual supported subset. Record native, approximated, omitted and unsupported semantics. Exercise import/export in the real target application when claiming native support.
9. Run relevant unit, conformance, integration and E2E tests. Preserve failures and skips; do not regenerate golden fixtures to make them pass.
10. Review security, provenance, licensing, resource limits and evidence completeness.

## Status vocabulary
Use only evidence-backed states: `pass`, `fail`, `partial`, `unverified`, `blocked`, `not-applicable`. Absence of evidence is not pass. Distinguish local pass from CI pass and verified-runtime.

## Finding format
For each failure: severity, requirement/check ID, file/symbol, reproducible scenario, expected/actual, delta + units + tolerance rule, impact, evidence path and recommended correction. Separate confirmed defects from risks and missing evidence.

## Report contract
Include baseline SHA; source/schema/Core/adapter/target versions; environment and commands; check IDs; expected/actual/delta/tolerance; diagnostics; evidence paths; statuses; loss report; skipped/blocked tests; residual risks. Do not claim certification or complete parity without an approved gate and independent evidence.
