# Architecture, Geometry and Assemblies

Normative rules for the canonical pipeline, geometry semantics and assemblies/catalog. Universal invariants and links to other rules are in [AGENTS.md](../../AGENTS.md).

## Canonical architecture

Pipeline: parser → schema validation → semantic validation → parameter/expression resolution → canonical IR → adapter compilation → artifacts + diagnostics.

- Versioned BGD JSON/spec is the source of truth. Renderers, databases, CAD files, generated meshes and exports are derived representations.
- Core must not depend on React/Next.js, DOM/WebGL, SQL/HTTP, filesystem, AI providers or vendor CAD APIs. Keep ports/adapters and package boundaries explicit.
- Existing boundaries include Core, Adapter SDK, Three adapter, Viewer SDK, Editor Core and Host Bridge. Extend the owner; do not create a parallel Core, renderer, parser, expression engine or source of truth.
- BGD is not a Three.js scene, BRep kernel, IFC replacement or universal lossless interchange. Distinguish procedural/native-parametric, evaluated BRep, mesh, vector, symbolic, behavior and script representations.
- Keep source definition, type/configuration, instance overrides, resolved IR, runtime signals, editor history and view/camera state separate.
- Determinism: same document/revision, overrides, profile and Core version must yield equivalent normalized output. No timestamps, random IDs, local paths or ambient state in canonical hashes.
- Adapters declare capabilities. Native, approximated, omitted, unsupported and unverified are distinct states. Losses are diagnostics, never silent fallbacks.

## Geometry and engineering semantics

- Prefer analytic primitives and exact operations where available; preserve curves, holes, profiles, constraints and feature semantics when the target supports them.
- Every geometry operation needs defined inputs, outputs, local frame, origin, transform order, stable ID and failure diagnostics. Kernel face/edge indices are not portable semantic references.
- Use semantic anchors for mounting, mating, connectors and assembly constraints. A face index or decorative marker is not a connector.
- Validate bounds, dimensions, volume, topology, validity, transforms, clearances and parameter rebuilds with independent references and declared tolerances.
- Ports/connectors need stable identity, position, normalized direction, coordinate frame, role/type, units and interface semantics. Verify against source evidence; don't infer physical ports from SVG pixels.
- Separate physical geometry from 2D drawings, UGO, labels, display effects and UI. Representations should share stable semantic IDs but may have different detail levels.
- Unsupported operations must produce explicit diagnostics/capability status, never an empty mesh presented as success.
- A model is parametric only if changing declared parameters rebuilds intended geometry. A mesh is not BRep; STEP is not feature-history round-trip.

## Assemblies and catalog

- Reuse component definitions; represent instances with stable IDs, explicit transforms and pinned immutable revisions/hashes where supported.
- Resolve dependency closure and detect missing refs, cycles, excessive nesting and incompatible revisions. Do not silently omit components.
- Mates require semantic anchors and supported constraint semantics. Visual coincidence is not proof of constraint solving.
- BOM is configuration- and revision-specific. Do not derive manufacturing BOM from decorative geometry.
- JSON-first catalog: load index/metadata first, then selected document and dependency closure. Prove lazy loading through request/network evidence, not naming.
- Keep local filesystem/SQLite/Postgres/HTTP repositories outside Core. Registry, MCP and production infrastructure require their own authorized task/gate.
