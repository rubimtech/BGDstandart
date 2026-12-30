# BGD Native C++ SDK and Archicad Integration
Status: proposed roadmap; companion to ROADMAP_BGD_AI_NATIVE_ARTIFACT_PROTOCOL_AND_RENDERING_SDK.md. C++ is an additional first-class SDK target alongside TypeScript, Python and .NET.

## C01 — Audit and architecture
Audit canonical schema, geometry IR, configurationUI, expressions, connectors, materials, assemblies and existing adapters. Define shared conformance fixtures, ownership and ABI policy. Evaluate reusable native geometry kernels and licensing; avoid divergent evaluators.

## C02 — Native packages
Proposed CMake targets: bgd::schema (generated types), bgd::core (parse, validate, migrate, patch, units), bgd::geometry (procedural evaluation and geometry IR), bgd::configuration (declarative UI and parameter binding), bgd::client (assets, revisions, transport), bgd::exchange (adapter interfaces). Keep core independent of GUI, network and host CAD. Provide C++ API and optional stable C ABI for .NET/Python bindings and WASM where appropriate. Specify ownership, errors, threading, cancellation and binary compatibility. Evaluate Conan/vcpkg distribution and CMake install/export; Windows/macOS/Linux support subject to dependency and host constraints.

## C03 — Geometry and component semantics
Support canonical parametric features, profiles, curves, solids, transforms, materials, assemblies, anchors, connectors, 2D symbols and views. Preserve stable IDs, units, tolerances and metadata. Separate exact geometry from tessellation. Report unsupported operations and conversion loss explicitly.

## C04 — Native configuration UI adapter
The normative schema, bindings and view model are owned by [U01–U05](ROADMAP_BGD_UNIVERSAL_DECLARATIVE_UI.md). C04 implements native bindings only.
Interpret BGD configurationUI declaratively: groups, fields, types, units, defaults, ranges, enum choices, visibility/enabled conditions, validation, parameter binding and localized labels. Emit a host-neutral view model and validated patches; support previews and undo. No arbitrary executable scripts. Keep native UI adapters separate from core; share behavior fixtures with React and .NET.

## C05 — Archicad adapter (refinement of BGD-BIM-02, not a separate task)
Develop separate C++ Add-On using the official Archicad DevKit for supported versions. Audit actual APIs and version-specific limitations before selecting mappings. Import BGD components into native elements or library objects/GDL where feasible, with geometry fallback and explicit loss report. Map parameters, classifications, properties, materials, 2D/3D representations, connectors and object identity. Provide native configuration dialog from shared UI view model, parameter edits, preview, regeneration and undoable transactions. Export supported elements back to BGD. Do not assume arbitrary BGD geometry or UI maps losslessly to GDL or native Archicad objects.

## C06 — Distribution and testing
Build SDK independently of Archicad; publish headers, libraries, examples and package manifests. Add version-specific Add-On builds and compatibility matrix, Windows/macOS toolchains, host SDK licensing checks, signing and installation instructions. Golden fixtures: configurable valve, furniture assembly, equipment with conditional UI and MEP connectors. Test geometry parity, UI bindings, invalid input, round-trip loss, stable IDs, host transactions and cross-language compatibility.

## Execution
Start with C01, then independent tasks with acceptance evidence and atomic commits. Coordinate with existing SDK A04/A08 and mechanical, electronics and furniture roadmaps. Package names, kernel, C++ baseline and supported Archicad versions are proposals pending audit. No implementation or external host compatibility is claimed.
