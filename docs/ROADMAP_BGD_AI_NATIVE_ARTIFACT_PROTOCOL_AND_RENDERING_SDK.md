# BGD AI-Native Artifact Protocol & Universal Rendering SDK
Status: architecture mandate and implementation roadmap, not implemented.
Date: 2026-12-30.
Related: [Complete engineering standard](BGD_COMPLETE_ENGINEERING_PROJECT_STANDARD_AND_SITEAPP_INTEGRATION.md), [GIS and persistence](BGD_GIS_TERRAIN_GEOLOGY_AND_INFRASTRUCTURE_EXTENSION.md).
Consumers: rubimtech/ApexCAD-3D, rubimtech/SiteAPP, independent applications and AI hosts.

## Goal
An AI agent produces compact declarative engineering data rather than bespoke Three.js code. A compatible host renders an interactive artifact, supports inspection, measurement, sections, parameter changes and engineering overlays, and can export the same model into a full BGD project. No dependency on any particular AI provider or chat UI. Native host adoption is not assumed.

## A01 — Audit and architecture RFC
Audit all three repositories, existing BGD Core/IR, ApexCAD scene contracts and SDK plans, SiteAPP API/storage. Establish ownership and dependency DAG, compatibility matrix, versioning and migration. BGD owns canonical semantics; ApexCAD owns presentation and interaction; SiteAPP owns project workflow, authorization and persistence. Avoid duplicate geometry evaluators and coordinate transformations. Agree on package boundaries before implementation.

## A02 — Compact BGD authoring profile
Define BGD Lite as a strict compatible subset or losslessly expandable shorthand, not a competing format. Provide JSON Schema, examples, typed builders, deterministic defaults, reusable definitions, instancing, parameter expressions, feature DAG, assemblies, materials, connectors and semantic IDs. Support units, coordinate conventions, provenance, explicit unknowns and validation diagnostics. Define expansion into canonical BGD, canonical serialization, version negotiation and extension handling. Benchmark token count and generation success against equivalent hand-written JSX/Three.js and full BGD. Never silently drop engineering semantics. Provide structured patches and repair diagnostics so agents need not regenerate entire models.

## A03 — Artifact envelope and transport
Define versioned artifact manifest with artifact ID, project/revision reference, profile, required capabilities, model payload or asset references, content hashes, bounds, units, CRS, initial camera, presentation hints, optional result datasets and fallback preview. Separate immutable engineering data from viewer state and host actions. Support inline small JSON, standalone file/package, authenticated remote references and chunked delivery. Reuse portable BGD package and asset contracts; propose media types and extensions via RFC, not as already registered identifiers. Provide GLB, SVG/PNG and ordinary browser link fallbacks. Host capability negotiation must select a supported representation and report unsupported features.

## A04 — Runtime and SDK packages
Proposed npm package boundaries (names subject to audit and availability):
- @rubim/bgd-schema: schemas and types;
- @rubim/bgd-core: parse, validate, resolve, migrate, patch;
- @rubim/bgd-geometry: deterministic procedural evaluation;
- @rubim/bgd-three: adapter to Three.js with stable object/subobject mapping;
- @rubim/bgd-client: transport, asset resolution, revisions and sync;
- @rubim/apexcad-core: visualization, selection, measurement, sections and overlays;
- @rubim/apexcad-react: JSX/TSX components;
- @rubim/apexcad-embed: framework-neutral Web Component;
- @rubim/apexcad-viewer: complete optional UI.
Keep core independent of DOM, React, SQL and HTTP. Publish ESM and types, browser/Node entry points, explicit peer dependencies, tree shaking, documented APIs and semantic versioning. Evaluate WASM/workers for geometry, cancellation, resource limits and deterministic tolerance-bounded parity with server evaluation. Complex CAD operations may be delegated to a server; lightweight geometry must work locally. Reuse existing ApexCAD loader, coordinate service and lifecycle rather than rebuilding them. Add Python SDK and .NET bindings after core contracts stabilize; share conformance fixtures.

## A05 — Embedding and interactive presentation
Provide vanilla JS, Web Component, React and plain standalone browser examples. A minimal host passes validated artifact data to a viewer, not arbitrary generated executable scripts. Support camera, selection, metadata, measurements, section planes, layers, 2D/3D, parameters, result overlays, accessibility and mobile input. Emit typed events and validated change proposals; editing creates a patch against a base revision. Read-only is default for untrusted/shared artifacts. Host controls write permissions. Include loading, errors, fallback, GPU cleanup, context loss and disposal. Provide configurable UI, theme and localization without modifying engineering semantics.

## A06 — Agent tools and chat integration
Define provider-neutral MCP tools/resources for schema discovery, create, validate, patch, resolve, inspect, measure, render, export and publish; distinguish local operations from authorized remote writes. Return structured diagnostics and compact artifact references. Evaluate MCP Apps and host-specific app adapters against current official specifications at implementation time. Implement sandboxed interactive viewer resources where host supports them; ordinary web viewer link and downloadable package/GLB fallback elsewhere. Do not claim ChatGPT, Claude or any other host can execute arbitrary npm packages or render BGD natively. Require explicit host capability and actual integration tests. UI interactions can return structured selection and parameter changes to the agent under host permission rules.

## A07 — Security and reproducibility
Treat model, metadata and assets as untrusted data. No eval, arbitrary JS, shell or network calls in declarative geometry. Allowlist operations and expression functions; enforce limits on DAG depth, recursion, mesh size, memory, time and decompression. Validate URLs, hashes and content types; prevent path traversal, SSRF and cross-tenant access. Sandbox embed, restrict CSP/network and validate host messages. Never put credentials in artifacts. Distinguish calculated, measured, assumed and AI-generated values. Store evaluator version, tolerance, input revision and provenance. Never label a generated concept as certified engineering.

## A08 — CLI, documentation and adoption
Provide CLI validate, expand, compile, render/export, inspect and diff commands with machine-readable errors. Publish versioned schemas, minimal examples, agent skills/instructions, SDK API docs, compatibility matrix, public playground and reference fixtures. Document license and distribution strategy for spec and SDK, registry publishing and reproducible releases. Provide examples of a parametric cabinet, equipment assembly, MEP network, building plan, terrain/geology and calculation overlay. Include minimal npm install/import examples once packages actually exist. Support independent implementers without requiring SiteAPP accounts for local artifacts.

## A09 — SiteAPP integration
Use same BGD contracts for backend API, PostgreSQL/PostGIS, SQLite offline profile and immutable binary assets. Expose revision-scoped manifests, signed asset access, capability negotiation, asynchronous geometry/solver jobs and validated patches. ApexCAD embeds in customer and GIP workspaces through SDK, not a duplicated viewer. Preserve object identity, units, CRS and result provenance from agent artifact to project and back. Audit and migrate incrementally; no uncontrolled production rewrite.

## A10 — Acceptance and release gates
First vertical slice: agent generates compact declarative parametric assembly; CLI validates and expands it; browser runtime renders it without bespoke generated JS; user changes a dimension, measures and sections; patch validates and persists; server compiles GLB with stable IDs; offline package reopens with equivalent semantics. Demonstrate same artifact in standalone viewer, React, Web Component and at least one actually supported chat integration (or explicitly record host blocker and demonstrate fallback). Test invalid input, unsupported features, security limits, cancellation, mobile, accessibility, large assets, coordinate parity, version migrations and cross-runtime tolerance. Measure token usage, load latency, memory and geometry parity with reproducible fixtures. Publish conformance reports and actual host compatibility, not aspirational claims.

## Execution
Start with A01 and separate task MDs for A02–A10, dependency graph, acceptance criteria and release plan. Coordinate with ApexCAD and SiteAPP maintainers before changing their repositories. Package names and exact protocol syntax are proposals pending RFC. This roadmap authorizes architecture work and staged implementation planning; it does not establish native support in external AI platforms.
