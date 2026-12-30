---
name: bgd-assembly-authoring
description: Create and validate reusable BGD assemblies with revision-pinned definitions, transforms, mates, dependency closure, configuration and BOM semantics.
tags: [bgd, assembly, mates, bom, dependencies]
---

# BGD assembly authoring

## Trigger
Use when a document contains multiple reusable component definitions or instances, nested assemblies, mates, configurations or a bill of materials. For a single standalone part use `bgd-component-authoring`.

## Contract discovery
Read the selected BGD schema, assembly-related Core resolver, fixtures and tests. Do not assume fields from an earlier schema or invent a new assembly contract. Current BGD 0.5.0 draft features must be confirmed against the exact schema and runtime.

## Procedure
1. Inventory component definitions and determine which should be reusable independent documents versus inline/local geometry.
2. Pin each referenced definition to the immutable revision/hash supported by the contract. Do not reference a moving branch or mutable "latest" alias in a reproducible package.
3. Define instance IDs, parent-child relationships, local coordinate frames, transforms and placement semantics. State units and transform order.
4. Define mates only with supported semantic anchors and explicit relation types, axes, offsets, limits and solver status. A visual coincidence is not proof of a constrained mate.
5. Resolve the full dependency closure. Detect missing references, duplicate IDs, cycles, excessive nesting and version incompatibilities. Bound recursion and asset sizes.
6. Validate instance overrides against definition parameter contracts. Separate definition defaults, type configuration and instance overrides.
7. Generate BOM from resolved configuration and declared quantity/identity rules. Do not infer manufacturing BOM from decorative geometry.
8. Check collision/clearance using the available actual geometry engine. Label broad-phase, mesh approximation and exact-kernel results separately.
9. Test nested assemblies, repeated instances, mirrored/rotated transforms, missing dependencies, cycles, incompatible revisions, invalid mates and configuration changes.
10. Produce a deterministic package/manifest with all required assets and source references.

## Guardrails
- Do not duplicate reusable definitions to avoid implementing reference resolution.
- Do not mutate a referenced source definition when only an instance override is needed.
- Never silently drop a missing component or mate.
- Do not report "fully constrained" unless the solver actually evaluates the constraint system.
- A BOM is configuration-specific and must state its revision and options.

## Deliverable
Provide assembly graph, pinned dependencies, transforms/mates summary, resolved BOM, collision/clearance evidence, diagnostics, package closure and limitations.
