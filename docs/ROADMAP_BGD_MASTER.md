# BGD Master Development Roadmap
Status: planning baseline, pending repository-wide audit; no implementation claims.

## Governance
BGD owns canonical semantics; ApexCAD owns presentation; SiteAPP owns project workflow and persistence. One identity, units, provenance, extension registry, geometry IR and conformance suite. No domain may introduce a competing core. Before implementation inventory all existing stages and reconcile overlap; preserve completed work. Each task requires dependencies, acceptance fixtures, migration, atomic commits and capability status (planned/experimental/verified).

## Dependency order
0. Inventory existing schemas, code, roadmaps and releases; publish gap matrix and dependency DAG.
1. Stabilize core semantics, identity, units, geometry, parameters, expressions, versioning, security and conformance; establish revision/patch and persistence contracts.
2. Shared SDKs (TS/JS, Python, C#/.NET, C++), CLI, geometry parity, declarative UI, transport and interoperability foundations. Select shared native/WASM strategy after benchmark and licensing review.
3. Shared engineering datasets, solver contracts, catalogs, documentation and requirements. These depend on 1; SDK integration depends on 2.
4. Domain profiles: building/GIS, machinery, electronics, furniture; mechatronics depends on machinery/electronics and simulation. Manufacturing depends on geometry/catalogs; construction 4D/5D depends on quantities/revisions; lifecycle depends on stable asset identity and revisions.
5. Vertical integrations: ApexCAD, SiteAPP, Revit, Archicad, FreeCAD, KiCad and MCP; use shared contracts, not duplicate implementations.
6. Release gates: cross-runtime parity, round-trip loss reports, security, performance, offline sync, documentation, package publishing and verified capability matrix. Parallelize only after dependency contracts are reviewed.

## Existing roadmap references
- [BGD_COMPLETE_ENGINEERING_PROJECT_STANDARD_AND_SITEAPP_INTEGRATION](BGD_COMPLETE_ENGINEERING_PROJECT_STANDARD_AND_SITEAPP_INTEGRATION.md)
- [BGD_GIS_TERRAIN_GEOLOGY_AND_INFRASTRUCTURE_EXTENSION](BGD_GIS_TERRAIN_GEOLOGY_AND_INFRASTRUCTURE_EXTENSION.md)
- [ROADMAP_BGD_AI_NATIVE_ARTIFACT_PROTOCOL_AND_RENDERING_SDK](ROADMAP_BGD_AI_NATIVE_ARTIFACT_PROTOCOL_AND_RENDERING_SDK.md)
- [ROADMAP_BGD_ENGINEERING_PERFORMANCE_DATA](ROADMAP_BGD_ENGINEERING_PERFORMANCE_DATA.md)
- [ROADMAP_BGD_MECHANICAL_KINEMATICS_AND_MACHINERY](ROADMAP_BGD_MECHANICAL_KINEMATICS_AND_MACHINERY.md)
- [ROADMAP_BGD_ELECTRONICS_AND_PCB](ROADMAP_BGD_ELECTRONICS_AND_PCB.md)
- [ROADMAP_BGD_MECHATRONICS_AND_BEHAVIOR_SIMULATION](ROADMAP_BGD_MECHATRONICS_AND_BEHAVIOR_SIMULATION.md)
- [ROADMAP_BGD_FURNITURE_AND_WOODWORKING](ROADMAP_BGD_FURNITURE_AND_WOODWORKING.md)
- [ROADMAP_BGD_NATIVE_CPP_SDK_AND_ARCHICAD](ROADMAP_BGD_NATIVE_CPP_SDK_AND_ARCHICAD.md)
- [ROADMAP_BGD_UNIVERSAL_DECLARATIVE_UI](ROADMAP_BGD_UNIVERSAL_DECLARATIVE_UI.md)

## Supplemental workstreams
- [Calculation models](ROADMAP_BGD_SIMULATION_AND_SOLVER_CONTRACTS.md)
- [Product configuration](ROADMAP_BGD_PRODUCT_CONFIGURATION_AND_CATALOGS.md)
- [Manufacturing](ROADMAP_BGD_MANUFACTURING_AND_QUALITY.md)
- [Lifecycle](ROADMAP_BGD_ASSET_LIFECYCLE_AND_MAINTENANCE.md)
- [Construction](ROADMAP_BGD_CONSTRUCTION_4D_5D.md)
- [Documentation](ROADMAP_BGD_DRAWINGS_AND_DOCUMENTATION.md)
- [Collaboration](ROADMAP_BGD_COLLABORATION_AND_REVISION_CONTROL.md)
- [Compliance](ROADMAP_BGD_REQUIREMENTS_AND_COMPLIANCE.md)
- [Interoperability](ROADMAP_BGD_INTEROPERABILITY_AND_CONFORMANCE.md)

## Release strategy
First vertical slice: parametric component with UI, validation, browser rendering, native adapter, revision patch and portable package. Next: engineering dataset and solver result; then domain-specific manufacturing/project lifecycle. Do not assign dates or claim feature completeness before audit. Package names and exact dependency edges remain provisional. Maintain a single roadmap index and update it whenever a new extension is approved.
