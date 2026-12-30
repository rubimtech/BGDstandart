---
name: bgd-component-authoring
description: Research and author a complete BGD part or device with parameterized geometry, engineering semantics, materials, anchors, connectors, representations and provenance.
tags: [bgd, component, device, geometry, connectors, authoring]
---

# BGD component authoring

## Trigger
Use to create or materially revise a BGD part/device definition. For assemblies use `bgd-assembly-authoring`; for source research use `bgd-source-research-and-provenance`; for standard changes use `bgd-schema-authoring`.

## Sources
Read root `AGENTS.md`, selected version under `spec/`, Core schema/semantic validation and IR, canonical fixtures, catalog conventions and relevant domain references. Use manufacturer primary sources for product facts. Do not assume the legacy RuBIM folder/bundle is the BGD authoring format.

## Workflow
1. **Define identity and scope.** Set stable object ID, name/category/kind, revision and intended parametric mode using the selected schema. Determine whether this is a part, device or assembly. Avoid manufacturer/article identity collisions.
2. **Research before modelling.** Collect dimensions, materials, ratings, interfaces, mounting and operating limits. Record provenance at the most granular supported level. Separate source-provided, source-derived, calculated, inferred and unknown facts.
3. **Build parameter model.** Define names, types, units, defaults, bounds, allowed options, dependencies and constraints. Prefer meaningful engineering parameters over renderer knobs. Ensure a single source of truth for each dimension/value.
4. **Build geometry graph.** Use supported schema operations, stable node IDs, explicit inputs/outputs, local frames and transforms. Model physical solids and clearances intentionally. Avoid decorative geometry that obscures ports or mounting interfaces.
5. **Add semantics.** Declare materials, BIM properties, classifications, semantic anchors and physical interfaces only where the schema supports them. Do not encode one vendor's special case as a core primitive.
6. **Define connectors/ports.** Give each port a stable identity, connector type/role, coordinate frame, position, normalized direction, units, medium/system and interface metadata supported by the schema. Keep physical port geometry distinct from 2D markers and labels.
7. **Add representations.** Separate detailed/coarse geometry, 2D/vector and symbolic representations. Ensure each is linked to the same semantic object/anchors; do not infer missing engineering interfaces from SVG pixels.
8. **Add behavior/configuration only when real.** Bind UI controls to canonical parameter/signal IDs. Separate configuration inputs from runtime telemetry and display state.
9. **Validate in layers.** JSON Schema → Core semantic validation → geometry/anchor invariants → domain-specific independent calculations → adapter conformance (only if an actual target runtime exists).
10. **Review and package.** Check dimensions, transforms, units, IDs, materials, port orientation, constraints, provenance, assets, license and dependency closure. Keep output deterministic.

## Engineering checks
- Compare model bounds with source dimensions; explain intentional differences (mounting tabs, flexible leads, service clearance).
- Test parameter extremes and invalid combinations, not just the default type.
- Check every connector against an independent drawing/specification; verify its axis and mating direction.
- Distinguish nominal dimensions, manufacturing tolerances, kernel tolerance and mesh tessellation error.
- Unknown source data remains unknown; do not substitute a guessed value or zero.
- For electrical/hydraulic legacy content, reuse useful GOST/terminal/inward-offset knowledge only after mapping it to the current BGD contract. Legacy `meta.json`, `3d.json`, `connectors.json` and SQLite are not canonical BGD structures.

## Acceptance
A component is ready for review only when it has a valid versioned document, traceable source facts, deterministic geometry graph, explicit parameter/port semantics, positive and negative fixtures, and a validation report. Adapter support is a separate claim.

## Deliverable
Provide the BGD file/path, schema version, source register, parameter and connector summary, validation evidence, known omissions and a list of unresolved questions.
