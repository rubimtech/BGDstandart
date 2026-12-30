# BGD as a Complete Engineering Project Standard
## Architecture mandate, specification expansion and SiteAPP integration contract

**Status:** Architecture mandate / implementation brief for the BGD format team.  
**Date:** 2026-12-30  
**Repository:** https://github.com/rubimtech/BGDstandart  
**Related client/server application:** https://github.com/rubimtech/SiteAPP  
**Scope of this document:** Extend BGD from a component/geometry definition format into a complete, versioned, platform-neutral engineering project data standard. This document authorizes research, specification design, RFCs, schemas, fixtures and conformance planning. It does not authorize an uncontrolled rewrite of Core or immediate implementation of every future subsystem.

---

## 1. Strategic decision

BGD is to become the **canonical, platform-neutral data standard for engineering projects and their lifecycle**.

BGD must not be designed as merely an addition to IFC or as a format that only describes parametric components. It must be capable of describing the complete digital engineering model: project structure, sites and buildings, spaces, constructions, systems, equipment, geometry, materials, relationships, engineering semantics, calculation inputs and outputs, drawings, revisions, approvals, construction and operational information.

IFC remains an important interoperability format and a supported exchange target/source. It is not the mandatory canonical storage model for the platform. STEP, DWG/DXF, glTF/GLB, OBJ, native CAD/BIM formats and discipline-specific formats are also adapters or derived representations where appropriate.

**Core principle:**

> Define once. Describe everything. Resolve deterministically. Exchange without losing source meaning. Render and calculate from the same canonical project data.

The standard must serve both:
1. **Design-time engineering:** authoring, procedural geometry, parametric components, assemblies, BIM, calculations, coordination and project documentation.
2. **Lifecycle-time engineering:** client review, approvals, revisions, construction, procurement, as-built updates, handover, maintenance and operational digital-twin data.

Do not turn BGD into a monolithic application protocol. Keep the standard modular, typed, versioned, implementation-neutral and usable without SiteAPP. SiteAPP is a major consumer and host of BGD, not the owner of its semantics.

## 2. Target ecosystem and responsibilities

The intended architecture is:

```text
CAD / BIM / Engineering authoring tools
 Revit | Archicad | FreeCAD | Blender | other CAD/BIM
                    |
          Import / Export adapters
                    |
                    v
        BGD canonical project package
        +----------------------------+
        | Project / spatial graph    |
        | Building / constructions   |
        | Components / assemblies    |
        | Procedural geometry        |
        | Evaluated geometry assets  |
        | Materials / properties     |
        | Systems / connectors        |
        | Documents / sheets         |
        | Calculation datasets       |
        | Revisions / provenance     |
        +----------------------------+
                    |
          BGD Core / Resolver / SDK
                    |
       +------------+-------------+
       |                          |
       v                          v
 Server / Backend             Client / Viewer
 persistence, access,         web 2D/3D, GLB,
 versioning, jobs, API        inspectors, markup
       |                          |
       +------------+-------------+
                    |
          Engineering solvers / MCP
                    |
         results linked to BGD IDs
                    |
                    v
                 SiteAPP
     +-----------------------------------+
     | Customer personal account        |
     | GIP / project manager workspace  |
     | Engineering coordination         |
     | Project documentation            |
     | Approvals and revisions          |
     | Construction and handover         |
     +-----------------------------------+
```

### 2.1 BGD standard

Defines canonical data structures, identifiers, semantics, validation, references, package layout, versioning and interoperability rules.

### 2.2 BGD Core and SDK

Parses, validates, migrates, resolves and compiles standard data. Core remains independent of React, Next.js, DOM, WebGL, SQL, HTTP, storage vendors, AI providers and individual CAD APIs.

### 2.3 Backend

Persists immutable/versioned source documents and project revisions, controls access, resolves assets, executes background jobs and serves APIs. Backend storage implementation is not part of the normative BGD semantics.

### 2.4 Frontend and Viewer

Consumes BGD through stable APIs/SDKs. It must not reconstruct engineering semantics independently in UI code. It may use derived render assets (including GLB), but must retain a reliable mapping to canonical BGD object and sub-object identities.

### 2.5 SiteAPP

Becomes the project lifecycle application built on BGD contracts: customer workspace, GIP workspace, engineering coordination, documentation release and construction lifecycle. Existing SiteAPP business capabilities should be migrated incrementally, not discarded or rewritten just to adopt the standard.

---

## 3. BGD must describe a complete project, not just a catalogue of objects

Design a modular project model with stable identities and explicit relationships. The exact module names and schema shape must be decided through RFCs after inspecting the current 0.5.0 implementation. The following is the required semantic coverage, not a demand to add all fields to one JSON Schema.

### 3.1 Project and document graph

The standard must be able to describe:
- project identity, title, classification, units, coordinate reference and project conventions;
- client, organizations, disciplines, roles and responsibility references (without embedding application-specific account secrets);
- sites, buildings, blocks, levels, zones, spaces and spatial containment;
- project phases, work packages, systems, scopes and discipline breakdown;
- object identity, type identity, instance identity, external identifiers and cross-format identity mappings;
- dependencies, references, constraints, relationships and graph integrity;
- project snapshots, revisions, branches, change sets and provenance.

Project graph must support partial loading and lazy resolution. A consumer must be able to load a project index, then resolve only the relevant disciplines, levels, objects, geometry and datasets.

### 3.2 Building constructions and assemblies

Describe constructions as structured, inspectable assemblies rather than flattened solids.

Examples:
- walls, roofs, floors, foundations, ceilings and façade systems;
- layered constructions with ordered layers, thickness, orientation, function and material;
- structural frames, beams, columns, slabs, reinforcement and connections;
- windows, doors, openings, junctions, penetrations and installation interfaces;
- insulation, membranes, cavities, finishes, fasteners, profiles and mounting systems;
- construction details, junctions, tolerances and installation clearances.

A construction must be explorable at several levels: semantic assembly, individual layers/components, connection details and evaluated geometry. Support reusable construction types and project-specific instances.

### 3.3 Component, product and equipment semantics

Extend existing component and assembly definitions without creating a competing component format.

Describe:
- manufacturer/product identity, model, series, article number and source references;
- types, instances, configurations, options and parameter constraints;
- dimensions, weight, center of gravity and service envelopes;
- mounting points, fixing patterns, supports and installation clearances;
- service/access zones, maintenance requirements and replacement envelopes;
- ports, connectors, terminals, pipe/duct/electrical interfaces;
- operating modes, control points, signals, states and permitted operating ranges;
- technical documentation and product-data provenance.

A product catalogue definition and an installed project instance are different entities. Instance overrides must be explicit, validated and traceable.

### 3.4 Procedural and parametric geometry — mandatory first-class capability

BGD must preserve the **construction recipe**, not only the resulting mesh.

Support a declarative, deterministic, safely evaluable geometry graph with:
- parameters, expressions, units, constraints and named references;
- sketches, profiles, paths, planes, coordinate systems and anchors;
- primitives and analytic entities;
- extrusion, revolution, sweep, loft, shell, offset and pattern operations;
- boolean union, subtraction and intersection;
- fillet, chamfer, hole, thread, groove and other manufacturing features where supported;
- solid/surface representations and explicit topology/geometry references;
- reusable subgraphs, nested features, conditional features and configurations;
- feature dependencies, stable feature IDs and diagnostics;
- procedural scripts only through a separately specified, sandboxed and capability-limited extension. Arbitrary executable code must never be silently treated as safe declarative geometry.

The standard must distinguish at least:
1. **Definition/source graph** — the editable recipe and constraints.
2. **Resolved/evaluated geometry** — the deterministic result for a particular parameter/configuration revision.
3. **Render representation** — tessellated mesh and material/render data for interactive display.
4. **Manufacturing/technical representation** — exact or tolerance-bounded geometry and manufacturing metadata where available.

Do not claim universal exact round-trip between procedural BGD, BRep, mesh and native CAD formats. Every conversion must report preserved, approximated, unsupported and lost semantics.

### 3.5 GLB/glTF and render assets

GLB is a delivery/rendering representation, not the canonical source of engineering truth.

Specify:
- references from BGD objects/assemblies to one or more render assets;
- LOD variants, visibility groups, discipline filters and display purposes;
- material and texture bindings;
- object/node identity mapping back to BGD IDs;
- sub-object selection mapping where feasible (faces/edges/ports/features must use stable semantic references, never assume transient triangle indices are durable identities);
- units, axis conventions, origin, transforms, bounds and precision metadata;
- compression, texture and mesh optimization profiles;
- asset hashes, content type, size limits, access policy and provenance;
- progressive/lazy loading and cancellation;
- preview/thumbnail and fallback representations.

A BGD package may contain procedural definitions and reference externally stored GLB assets. It must also support a self-contained offline package with referenced assets included. Define manifest integrity and deterministic asset resolution. Avoid embedding large binary payloads as base64 in ordinary JSON documents.

A GLB can be uploaded independently as an asset and associated with a BGD project revision. The backend must validate and process it asynchronously. The viewer must show processing status and preserve the original upload.

### 3.6 Materials and physical properties

Define extensible, typed material/property schemas with:
- value, unit, dimension, method, reference conditions and uncertainty;
- temperature/frequency/moisture dependency where relevant;
- provenance: manufacturer, test report, standard, database, user input or calculated source;
- validity range and version.

Initial domains should cover thermal, moisture, acoustic, optical, mechanical, electrical, electromagnetic, fire and fluid properties. Do not invent universal property names without defining units, applicability and validation.

### 3.7 Engineering systems and connectivity

Describe systems as typed networks and graphs, not just lines and solids:
- HVAC air, hydronic heating/cooling, water supply, hot water circulation, drainage, gas and other fluid systems;
- electrical power, lighting, controls, data and low-voltage networks;
- structural load paths and mechanical assemblies where applicable;
- nodes, ports, connectors, edges, branches, fittings, equipment and terminals;
- medium, direction, nominal size, connection standard, material and operating conditions;
- flow, pressure, velocity, temperature, power, voltage, current and other domain-specific quantities;
- topology constraints, compatibility rules, connectivity validation and system boundaries.

Reuse and extend existing BGD anchors, ports, flows, assemblies and behavior capabilities. Do not create duplicate connector, flow or FSM systems.

### 3.8 Calculations, simulation and result datasets

BGD must be able to describe calculation inputs and attach results without binding the standard to one solver.

A calculation record should identify:
- calculation type/domain and method/version;
- source project revision and exact input object IDs;
- boundary conditions, assumptions, units and model settings;
- solver/tool identity and version;
- execution status, timestamps and reproducibility metadata;
- output datasets, units, dimensions, coordinate system and sampling;
- warnings, convergence, uncertainty and validation evidence;
- links from result values/fields back to objects, spaces, systems, surfaces or paths.

Support scalar properties, tables, timeseries, vector fields, scalar fields, spectra, grids, meshes and other typed datasets. Large result arrays should be stored as external assets/chunks with manifests and hashes, not forced into one giant JSON file.

Viewer must be able to display result overlays, section cuts, profiles, graphs and object-level values while preserving source revision and calculation provenance.

### 3.9 Drawings and project documentation

BGD must eventually describe documentation as structured engineering data, not merely a folder of PDFs.

Specify:
- drawing/document identity, discipline, sheet, revision and status;
- page size, scale, coordinate system, view/camera, clipping and projection;
- 2D vector geometry, symbols, annotations, dimensions, tags, legends and schedules;
- references to source objects and view filters;
- drawing sheets and sheet sets, title blocks and issue metadata;
- generated schedules/specifications and their query/source definitions;
- document attachments and renditions (PDF/SVG/DWG etc.);
- links between drawing marks and 3D/project objects.

The source of a drawing should remain traceable to the BGD project revision and view definition. PDF and SVG are important published renditions, not the only representation of a drawing.

### 3.10 Lifecycle and collaboration metadata

Define portable project semantics for:
- revision history, change sets and comparisons;
- review comments, annotations and issue references;
- approval and release states;
- responsibility/author references and timestamps;
- construction packages, work stages, inspection references and as-built changes;
- handover and maintenance records where appropriate.

Do not put SiteAPP-specific workflow rules, access tokens, user sessions or billing data into BGD. BGD defines portable references and data semantics; SiteAPP owns application workflows, permissions and business rules.

---

## 4. Canonical package and data exchange contracts

Design a normative package model. Prefer a small manifest plus independently versioned resources/assets over one enormous JSON file.

Illustrative structure (names are provisional and must be reconciled with existing repository conventions):

```text
project.bgd/
  manifest.json
  project/
    project.json
    spatial-structure.json
    disciplines/
      architecture/
      structures/
      hvac/
      plumbing/
      electrical/
  definitions/
    components/
    constructions/
    materials/
    assemblies/
  instances/
    objects/
    systems/
  geometry/
    procedural/
    evaluated/
  documents/
    drawings/
    sheets/
    schedules/
  calculations/
    manifests/
    datasets/
  assets/
    glb/
    textures/
    previews/
    attachments/
  revisions/
    revisions.json
    changesets/
```

This is an architectural example, not a command to impose this exact folder structure. Evaluate whether the existing JSON-first catalog, repositories, assembly references and asset resolver can be extended.

Requirements:
- stable globally unique IDs and explicit reference semantics;
- schema/version declaration at package and resource level;
- content hashes and integrity checks;
- dependency graph and deterministic resolution;
- lazy loading and partial package retrieval;
- external asset URIs with safe resolution and allowlisted schemes;
- offline/self-contained export option;
- explicit missing-reference and unsupported-feature diagnostics;
- atomic revision publication and immutable released snapshots;
- migration reports that never silently discard unknown data;
- forward-compatible extension namespaces and capability negotiation.

Define clear boundaries between **normative standard data**, **derived caches**, **render assets**, **application metadata** and **private/security-sensitive data**.

## 5. Backend ↔ frontend protocol

Create a separate, implementation-neutral contract for client/server exchange based on BGD resource identity and revisioning.

At minimum specify:
- project and resource discovery;
- manifest and project graph retrieval;
- partial/lazy resource loading;
- upload initiation, chunked/resumable transfer and completion;
- asset processing jobs and status polling/subscription;
- validation and conversion jobs;
- revision creation, compare, publish and rollback semantics;
- optimistic concurrency using expected revision / ETag / content hash;
- patch/change-set operations with atomic validation;
- result dataset discovery and streaming/chunk retrieval;
- annotations and object identity mapping;
- cancellation, retries, idempotency and error envelope;
- pagination, filtering, sorting and access control boundaries;
- cache headers, invalidation and offline behavior.

Transport may use HTTP APIs, signed object-storage URLs, WebSocket/SSE or other transports. The standard must define the payload semantics and event model without requiring a specific transport or database.

### 5.1 Suggested resource lifecycle

```text
Client creates upload session
        |
        v
Backend returns upload instructions
        |
        v
Client uploads BGD package / JSON / GLB / PDF
        |
        v
Backend verifies size, hash, ownership and media type
        |
        v
Async validation / extraction / conversion
        |
        +--> BGD schema + semantic validation
        +--> GLB inspection and optimization
        +--> preview / thumbnails / bounds
        +--> optional adapter conversion
        |
        v
Immutable project revision + asset manifest
        |
        v
Client loads manifest and requests required resources
        |
        v
Viewer resolves BGD objects and linked render assets
```

A successful file transfer is not equivalent to a valid BGD revision. Keep upload, validation, processing and publication as distinct states.

### 5.2 API contract principles

- Use BGD object IDs and revision IDs, not array positions or renderer node indices, as durable references.
- Use explicit schema and API versions.
- Return structured diagnostics with stable machine-readable codes and human-readable explanations.
- Never expose internal storage paths or unrestricted asset URLs.
- Verify project authorization on every resource operation.
- Keep large binary assets outside JSON request bodies.
- Make write operations idempotent where retries are possible.
- Use content hashes for integrity and cache identity, not as a substitute for authorization.
- Do not let a client mutate an immutable released revision in place.

---

## 6. SiteAPP migration target

SiteAPP is intended to become the primary lifecycle application consuming the BGD project standard. Migration must be incremental and evidence-driven.

### 6.1 Customer personal account

The customer should be able to:
- open the current published project revision;
- inspect the building in 3D and drawings in 2D;
- switch disciplines, floors, systems and visibility layers;
- select an object and inspect its human-readable description, construction, materials, equipment data and relevant properties;
- view approved calculation results and explanatory visualizations;
- review project documentation, specifications and released PDFs;
- place annotations/comments linked to stable BGD object IDs and drawing coordinates;
- compare revisions and see what changed;
- review approval status, issued packages and project progress;
- view construction/as-built information according to access permissions.

Customer view is a controlled projection of the project, not a separate copy of the engineering model.

### 6.2 GIP / engineering workspace

The GIP and authorized engineers should be able to:
- inspect the full project graph and discipline models;
- load and compare revisions;
- navigate object relationships, systems, connectors and construction assemblies;
- inspect parameter definitions and procedural geometry where permitted;
- review calculation datasets, assumptions and solver provenance;
- coordinate issues and annotations across drawings and 3D;
- validate model completeness and data quality;
- assemble and issue project documentation packages;
- track the relation between source model, calculations, specifications and issued drawings;
- manage change impact and traceability.

### 6.3 Documentation production

The long-term target is to use the BGD project as the common source for project documentation:
- 2D plans, sections, elevations and details;
- engineering system diagrams and axonometric schemes;
- drawing sheets and title blocks;
- equipment schedules and specifications;
- explanatory notes and calculation reports;
- PDF/SVG and required exchange exports.

Do not assume all documentation must be generated by the web client. Authoring/automation services may generate document resources from BGD, while SiteAPP manages review, approval, release and delivery.

### 6.4 Existing SiteAPP functionality

Before migration, audit the real implementation of:
- BIM upload and revision endpoints;
- BIM export and IFC-related services;
- project and discipline model types;
- document and drawing storage;
- portal/customer viewer;
- GIP/manager workspace;
- annotations and BCF workflows;
- access control, project membership and audit;
- object storage and signed file delivery;
- calculation records and attachments.

Do not rely only on old planning documents or UI mocks. Inspect current source, database schema, services, tests and deployed behavior. Mark each capability as implemented, partial, mock, contract-only or absent.

Preserve unrelated SiteAPP lifecycle capabilities (CRM, contracts, procurement, finance, construction management, acts, inspections, chat, notifications) unless an explicit product decision changes them. They should reference project/revision/document/object identities where meaningful, not be forced into BGD itself.

---

## 7. Interoperability and adapters

BGD is canonical but must interoperate with external ecosystems.

Required adapter strategy:
- IFC import/export for BIM entities, spatial hierarchy, properties, relationships and geometry;
- STEP import/export for mechanical/product geometry where appropriate;
- glTF/GLB for render assets;
- DWG/DXF and SVG/PDF for drawings and published documentation;
- native Revit, Archicad, FreeCAD and other CAD/BIM adapters;
- domain-specific calculation and simulation tools.

For every adapter publish a capability matrix:
- source and target versions;
- supported entity/operation/property coverage;
- exact/native/approximated/fallback/unsupported status;
- identity mapping and round-trip limitations;
- unit and coordinate transformations;
- diagnostics and loss report;
- tested fixtures and real application evidence.

IFC compatibility must not limit BGD's internal semantics. Conversely, BGD must not claim to replace all mature domain-specific standards. Provide well-defined adapters and preserve source payloads/references where semantics cannot be mapped losslessly.

---

## 8. Security, trust and operational constraints

- Treat uploaded JSON, scripts, geometry, GLB, textures, PDFs and external references as untrusted input.
- Enforce payload size, nesting depth, graph size, recursion, operation and memory limits.
- Never use eval or unrestricted dynamic code execution for expressions or geometry.
- Procedural scripts, if ever supported, require a separately designed sandbox and explicit execution policy.
- Validate URLs, MIME types, hashes and asset paths; prevent traversal and SSRF.
- Separate tenant/project authorization from object IDs and content hashes.
- Keep credentials, private user data and application session state out of portable BGD packages.
- Define safe preview generation and server-side conversion isolation.
- Preserve auditability for revisions, approvals and released artifacts.

---

## 9. Required development workflow for the BGD format agent

The agent responsible for BGD must act as a senior/staff architect and implementation engineer. The current repository already contains substantial 0.5.0 capabilities. Do not create duplicate Core, duplicate component formats, a second viewer architecture or parallel registries.

### Stage A — Repository baseline and gap analysis

1. Read root and nested AGENTS.md, README, current specification/schema, ADRs, roadmap, TASK_GRAPH, capability matrix, conformance rules, catalog examples and relevant Core/SDK code.
2. Inspect current branch/HEAD and working tree. Preserve existing work.
3. Inspect the actual SiteAPP source relevant to project revisions, BIM upload/export, viewers, documents, annotations, customer and GIP workspaces. Treat SiteAPP as an integration target, not a reason to add application dependencies to BGD Core.
4. Build a capability matrix for every requirement in this mandate: implemented, partial, missing, contract-only, deprecated, not applicable.
5. Identify conflicts with existing 0.5.0 semantics and propose the smallest coherent evolution path.
6. Deliver an evidence-based gap report with file paths, symbols, tests and concrete examples. Do not claim a capability based only on a heading in documentation.

**Gate A:** no broad implementation until the gap report and proposed RFC sequence are reviewed.

### Stage B — Standard architecture and RFCs

Prepare focused RFCs, each with motivation, scope, non-goals, schema proposal, examples, migration strategy, validation rules, security/performance implications, compatibility and acceptance tests.

Prioritize:
1. Canonical Project Package / Project Graph.
2. Project, spatial and discipline resources.
3. Construction and layered assembly semantics.
4. Procedural geometry source/evaluated/render separation.
5. Render asset and GLB mapping contract.
6. Calculation and result datasets.
7. Drawing/documentation model.
8. Backend/client exchange and revision protocol.
9. IFC/STEP/glTF/native adapter mapping profiles.
10. Lifecycle references for review, issue, release, as-built and handover.

Do not label draft RFCs as implemented or stable standard features.

**Gate B:** agree module boundaries, versioning and backwards-compatibility policy before changing canonical schema.

### Stage C — Minimal vertical reference implementation

Implement only after the RFC gate. Demonstrate one end-to-end project slice:
- project manifest and spatial graph;
- one building construction with multiple layers;
- one procedural component with parameters and feature graph;
- one project instance with stable identity;
- one linked GLB render asset;
- one engineering system with connected ports;
- one calculation input/result dataset linked to project objects;
- one drawing/sheet resource linked to source objects;
- validation, resolution, lazy retrieval and revision compare.

The same fixture must be parsed and validated by Core, served through a reference repository/API contract and consumed by a minimal viewer without duplicating semantics in UI code.

### Stage D — SiteAPP integration plan and pilot

Create a separate integration plan for SiteAPP:
- map existing domain entities to BGD project/revision/object/document identities;
- map existing BIM upload/revision flows to BGD package and asset processing;
- define GLB and BGD upload, validation, preview and publication states;
- define customer and GIP viewer data contracts;
- map annotations and BCF references to stable BGD identities;
- define how issued drawings, calculations and specifications reference a frozen project revision;
- identify migration/backfill and coexistence strategy for legacy IFC records;
- define authorization and tenant/project boundaries;
- define rollout, feature flags, observability and rollback.

Do not modify SiteAPP in this task unless separately requested. The output here is a contract and implementation plan for the BGD side.

### Stage E — Conformance and release readiness

Require:
- schema tests and semantic validation tests;
- deterministic resolver and asset manifest tests;
- migration tests from supported earlier versions;
- adversarial input and resource-limit tests;
- round-trip/loss-report tests for adapters;
- fixture-based API contract tests;
- viewer identity mapping tests;
- performance tests for large projects and progressive GLB loading;
- documented unsupported features and known limitations;
- reproducible CI evidence.

---

## 10. Acceptance criteria

This mandate is complete only when the BGD team has produced and reviewed:

1. An evidence-based audit of current BGD and relevant SiteAPP capabilities.
2. A coherent target architecture with clear standard/Core/backend/frontend/application boundaries.
3. An RFC set covering the required project, construction, procedural geometry, render assets, calculations, drawings, revision and exchange domains.
4. A versioning, package, identity, migration and compatibility strategy.
5. A canonical example project fixture that demonstrates the full data lifecycle.
6. JSON Schemas and semantic validators for accepted RFC modules, with explicit draft/stable status.
7. A reference vertical slice proving source definition → resolution → backend contract → viewer rendering and object selection → linked result/document retrieval.
8. A SiteAPP migration map with current implementation evidence, phased rollout and rollback strategy.
9. A conformance matrix separating implemented, tested, partial, planned and unsupported capabilities.
10. Updated repository documentation and task graph without claiming unimplemented work as complete.

## 11. Non-goals and prohibited shortcuts

- Do not rewrite BGD Core from scratch.
- Do not turn BGD into an IFC clone or merely a wrapper around IFC.
- Do not make IFC mandatory for internal project storage.
- Do not use GLB/mesh as the only or canonical geometry representation.
- Do not discard procedural feature history after tessellation.
- Do not store all project data, binary assets and simulation fields in one huge JSON file.
- Do not bind the standard to Next.js, React, Three.js, PostgreSQL, S3 or SiteAPP-specific types.
- Do not put user sessions, credentials, permissions or business secrets into BGD.
- Do not duplicate existing ports, anchors, flows, assemblies, behavior or component schemas.
- Do not claim lossless conversion when the target format cannot preserve semantics.
- Do not migrate all SiteAPP functionality in one high-risk cutover.
- Do not treat a successful compile, mock viewer or sample JSON as proof of production readiness.

## 12. Immediate next action

Start with **Stage A only**. Inspect the current repository and SiteAPP implementation, create the evidence-based gap matrix, and propose the RFC sequence. Keep the work bounded to analysis and specification planning until Gate A is reviewed.

The intended end state is a platform where one versioned BGD project model can drive engineering authoring, calculations, 2D/3D visualization, customer review, GIP coordination and controlled project-documentation release — while remaining independent of any single CAD tool, viewer, backend framework or commercial application.
