# BGD Furniture & Woodworking Extension
Status: proposed roadmap; not an implemented or normative schema.

## F01 — Audit and RFC
Audit BGD Core, assembly, geometry, materials, anchors, kinematics, performance data, persistence and SDK; inspect FurnitureCore and FreeCAD workflows (including Joinwright and Freeniture). Reuse existing contracts, identify gaps, propose versioned extensions and migration. Keep design, engineering and manufacturing representations linked to the same stable part identities and revisions.

## F02 — Product and parametric construction
Support cabinet, built-in, upholstered, solid-wood, curved and transformable furniture. Define assemblies, modules, panels, frames, legs, doors, drawers, upholstery, configurable dimensions, constraints, clearances, wall/floor attachment and installation interfaces. Support procedural geometry, exact BREP references and derived GLB/2D views. Preserve part-local frames and manufacturing datums.

## F03 — Materials and finishes
Distinguish core material, front/back finish, edge treatment, grain direction, veneer thickness, layup, coating, color and texture. Include solid timber, plywood, MDF, other board materials, metal, glass, textiles, foam and adhesives. Record stock dimensions, moisture, anisotropy, density, mechanical properties, supplier and provenance. Support project-specific material exclusions rather than hard-coded global bans. Preserve face/edge mapping and finished versus blank dimensions.

## F04 — Joinery and hardware
Typed joinery: dowels, mortise/tenon, dovetails, biscuits, screws, confirmats, eccentric fittings, grooves, rabbets and glue joints. Hardware catalog references, variants, mounting patterns, drilling depth, diameter, orientation, tolerances, fastener compatibility, load ratings and installation instructions. Include hinges, concealed runners, lifts, gas springs, locks and handles. Bind mating interfaces to anchors, not tessellation indices.

## F05 — Furniture-specific kinematics and engineering verification
Prerequisite: [M03 shared kinematics](ROADMAP_BGD_MECHANICAL_KINEMATICS_AND_MACHINERY.md); implement only furniture constraints and fixtures, not a joint engine.
Door/drawer motion, folding/sliding mechanisms, lift systems, opening envelopes, access and service clearance. Check collisions across motion ranges, assembly feasibility, hardware placement, edge distances, stability, tipping, anchorage, load and deflection with documented assumptions and solver provenance. Distinguish geometric validation from structural certification.

## F06 — Woodworking manufacturing profile
Reuse [shared manufacturing operations and quality](ROADMAP_BGD_MANUFACTURING_AND_QUALITY.md); define only woodworking operations and constraints.
Part-level blank and finished geometry; cut lists, nesting, grain-aware optimization, kerf, allowances, edge banding, drilling, pockets, grooves, routing, curved laminations and veneer matching. Define machining operations with setup, face, datum, tool requirements, tolerances and dependencies. Support machine-independent operation plans and validated machine-specific postprocessors; no unverified executable CNC output. Track offcuts, scrap and material yield.

## F07 — FurnitureCore costing and production profile
Reuse [shared resource and cost contract](ROADMAP_BGD_CONSTRUCTION_4D_5D.md) and manufacturing workflow; FurnitureCore owns furniture-specific costing.
BOM, procurement units, stock consumption, labor, machine time, setup, finishing, assembly, packaging, transport and installation. Versioned rates, currencies, waste, overhead, margin and quote assumptions; separate estimated and actual cost. FurnitureCore integration via shared BGD contracts. Support routing, work orders, quality gates, rework and traceability.

## F08 — Furniture documentation templates and release
Reuse [shared drawing and documentation engine](ROADMAP_BGD_DRAWINGS_AND_DOCUMENTATION.md).
Design approval renders and dimensions; engineering drawings, exploded views, assembly instructions, part drawings, hardware schedules, drilling maps, cut lists and CNC manifests. Revision-bound SVG/PDF/DXF exports and production release checks. Require all critical dimensions, material/finish assignments, machining references and hardware to be resolved before release. Keep customer approval separate from manufacturing authorization.

## F09 — Adapters, storage and SDK
FreeCAD native parametric mapping, Joinwright/Freeniture adapters subject to capability audit, STEP/DXF/GLB exchange and explicit loss reports. FurnitureCore costing and manufacturing API; ApexCAD linked 2D/3D views, exploded assemblies, motion and inspection; SiteAPP approvals and documents. Reuse BGD persistence profiles, immutable asset references, portable packages and AI-native SDK. Support partial loading and offline work.

## F10 — Verification and rollout
Golden fixtures: cabinet with drawers, veneered curved bar cabinet, secretary desk with folding front, upholstered chair, built-in wardrobe. Test parameter regeneration, grain and finish preservation, joinery, drilling, motion, BOM, nesting, costing, round-trip and document completeness. Independently verify critical dimensions and manufacturing outputs; report missing data and unsupported features. No invented hardware characteristics.

## Execution
F01 first; each stage is a separate task with acceptance evidence, reviewed RFC, atomic commits, compatibility tests and capability matrix. Coordinate with mechanical/kinematics, performance data, persistence, AI-native SDK and complete engineering project roadmaps. Names and adapter details are provisional pending audit.
