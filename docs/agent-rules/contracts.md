# Contracts, Schema and Data

Normative rules for schema versions, validation layering, coordinate/unit conventions and data safety. Universal invariants and links to other rules are in [AGENTS.md](../../AGENTS.md).

- Read the exact schema version being authored. Do not silently migrate documents or modify historical schemas/fixtures to make new work pass.
- JSON Schema validates structure; Core semantic validation validates references, units, dimensions, parameter resolution, constraints, graph integrity, ranges and capabilities.
- A schema-valid document is not automatically semantically valid, geometrically correct or target-conformant.
- Public semantics require versioning and, where appropriate, RFC/ADR. Define meaning, types, units, defaults, ranges, evaluation order, diagnostics, compatibility and migration before implementation.
- Current canonical coordinate/unit rules are right-handed coordinates, Z-up, mm and degrees unless the selected schema explicitly says otherwise. Convert units/axes only at explicit boundaries; distinguish local/world/screen frames and transform order.
- Use stable IDs and explicit graph inputs/outputs. Reject duplicate IDs/keys, unknown references, cycles, NaN/Infinity, invalid transforms and out-of-range values. Bound nesting, nodes, assets, expression complexity and dependency resolution.
- Expressions are restricted data, never arbitrary code. No eval, Function, exec, dynamic imports, ambient context access, filesystem or network.
- Parameter precedence and semantics must be explicit: defaults → selected type/configuration → permitted overrides → derived values. Do not duplicate formulas in UI or adapters.
- Preserve provenance and classify facts as source-provided, source-derived, calculated, inferred or unknown. Unknown is not zero. Never invent manufacturer dimensions, ratings, tolerances, materials, certifications or permissions.
- Keep engineering nominal/manufacturing tolerances, CAD-kernel tolerance and mesh tessellation error separate. Declare tolerance rules before tests.
