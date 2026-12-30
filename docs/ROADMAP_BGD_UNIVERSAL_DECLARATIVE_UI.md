# BGD Universal Declarative UI and Property Inspector
Status: proposed roadmap, not implemented. Extend existing configurationUI; do not create a competing UI standard. Coordinate with AI-native SDK, native C++/Archicad, engineering performance and complete engineering project roadmaps.

## U01 — Audit and RFC
Audit configurationUI, parameter definitions, expressions, bindings, signals, displays, localization, existing ApexCAD inspectors and SiteAPP forms. Establish backwards compatibility, migration, capability negotiation and shared fixtures. Separate canonical data schema, declarative presentation schema and host renderer. UI must not redefine engineering constraints or permissions.

## U02 — Shared presentation model
Support property inspectors, component configuration dialogs, side panels, cards and read-only reports. Define groups, sections, tabs, nested layouts, repeaters, labels, help, icons, ordering and responsive hints. Fields: numeric/unit-aware, text, boolean, enum, multiselect, references, material/catalog pickers, color, vectors, tables and read-only computed values. Define stable IDs, localization, accessibility, defaults and host-specific optional presentation hints. Keep styling and pixel layout host-owned.

## U03 — Bindings and validation
Typed bindings to parameters, properties, instance/type data, materials, connectors, assembly children and result datasets. Define read/write/computed states, conditional visibility and enablement, dependent choices, ranges, validation messages, units and safe expression grammar. Support multi-selection with mixed values, batch changes, null/unknown distinction and parameter inheritance. Canonical validation remains authoritative; UI hints never bypass constraints. No arbitrary scripts.

## U04 — Interaction and transactions
Shared host-neutral view model, typed events, validated patches, preview/regeneration, commit/cancel, undo/redo, revision conflict handling and asynchronous validation. Separate transient viewer state from persistent model edits. Actions are allowlisted semantic intents, resolved by host capability and authorization; no embedded executable commands or automatic live equipment control.

## U05 — Engineering presentation widgets
Read-only and interactive charts, curve families, operating points, uncertainty envelopes, tables, specifications, warnings, calculation results, material and equipment properties. Bind to structured engineering datasets and provenance rather than screenshots. Support selection linking to 2D/3D entities, filtering and drill-down. Define fallback text/table for unsupported widgets. Distinguish calculated, measured, assumed and unknown values.

## U06 — Cross-platform SDK and renderers
Share schema, binding semantics, validation fixtures and view-model contract across TypeScript/JavaScript, C++ SDK, .NET and Python. ApexCAD browser sidebar and React/Web Component; SiteAPP project cards and GIP forms; Archicad C++ native dialogs via supported DevKit APIs; Revit C# WPF panels/dialogs; Python headless inspection and optional desktop adapters. Native controls, host theme and accessibility remain renderer responsibilities. Evaluate reuse of native core through stable ABI; avoid duplicating rules. Propose package boundaries after audit, including existing bgd::configuration and npm core/schema packages.

## U07 — Security and extensibility
Treat schemas and data as untrusted. Enforce expression limits, safe references, sanitized text, resource limits and host permissions. Define versioned extension registry, required/optional capabilities, unknown widget fallback and diagnostics. No arbitrary HTML/JS, shell, network or host API execution from component data. Separate user role, project authorization and display preferences.

## U08 — Conformance and rollout
Golden fixtures: configurable pump with performance chart, valve with conditional parameters, furniture assembly with dimensions and material picker, electrical component with read-only results. Render identical semantic forms in browser, WPF and Archicad where supported; verify bindings, units, visibility, validation, patch parity, localization, accessibility, multi-selection, undo and unsupported-widget fallback. Test old configurationUI documents and migration. Publish actual compatibility matrix and examples, not claims of universal native support.

## Execution
Start U01 only after roadmap prioritization. Each stage independent with reviewed RFC, acceptance evidence, atomic commits and shared cross-language fixtures. BGD owns semantics; hosts own rendering and authorized actions. Exact syntax, package names and host API mappings remain proposals pending audit.
