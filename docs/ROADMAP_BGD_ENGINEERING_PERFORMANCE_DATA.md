# BGD Engineering Performance Data Extension
Status: proposed roadmap; not a normative schema or implemented capability.

## Goal
Define a geometry-independent, machine-readable contract for manufacturer reference characteristics, engineering selection, calculation, measurement and plotting. Reuse BGD units, parameters, flows, connectors, provenance and extension mechanisms. Do not fork existing semantics. Support BGD Core, SDK, ApexCAD, SiteAPP and calculation MCPs.

## P01 — Audit and RFC
Audit current schema, IR, catalogs, adapters and existing roadmap documents. Inventory overlaps and propose versioned extension, migration and compatibility policy. Define stable identifiers for equipment family, variant, port, operating mode, dataset and revision. Keep reference data, derived predictions and measured operating points distinct. Obtain review before changing Core.

## P02 — Generic mathematical datasets
Support scalar constants, ordered XY points, families of curves, rectilinear and irregular multidimensional tables, bounded analytic expressions, piecewise functions, envelopes, uncertainty bands, categorical lookup and discrete coordination matrices. Each axis has physical quantity, unit, reference conditions, scale and domain; distinguish logarithmic display from interpolation space. Support missing values, discontinuities, hysteresis, direction and categorical modes. Define deterministic interpolation (linear, step, monotone cubic where appropriate, multidimensional methods), explicit extrapolation policy (default reject), tolerances and error reporting. Expressions must use a safe declarative grammar, never arbitrary executable code. Preserve original samples and distinguish digitized, fitted and measured values. Provide validity ranges and dependencies.

## P03 — Hydraulic and ventilation equipment
Pump Q-H, efficiency, shaft/input power, NPSHr, speed and impeller diameter families, fluid properties, viscosity and temperature corrections, permissible operating region and minimum flow. Fan Q-pressure curves (static/total distinguished), speed, electrical/shaft power, efficiency, density/reference air conditions, stall boundaries, octave/third-octave sound power by inlet/outlet/casing, operating-point dependence. Valves/dampers: Kv/Kvs, opening, pressure loss, leakage, authority and applicable flow regime. Filters, silencers, heat exchangers: pressure drop, fouling, insertion loss, self-generated noise, thermal performance. Affinity laws only when applicable and explicitly marked as derived. Support network/system curve intersection, multiple intersections, no solution and out-of-domain diagnostics.

## P04 — Electrical and protection characteristics
Time-current trip curves with tolerance bands, instantaneous and thermal regions, settings, voltage, AC/DC, temperature and fault conditions. Fuse pre-arcing/total clearing, let-through energy I²t and peak current. Manufacturer selectivity and backup/cascading matrices for exact device pairs, settings, voltage and prospective fault current. Distinguish total/partial selectivity, limit and unknown. Do not infer certified selectivity from visual nonintersection alone. Include cable ampacity/derating, motor torque-speed, transformer losses and battery/inverter performance.

## P05 — Thermal, materials and other domains
Heat pumps/chillers/AC capacity, COP/EER, part load, defrost, ambient and supply temperatures; boiler efficiency and modulation; radiator output and heat exchanger maps. Material thermal, moisture, acoustic, optical, electromagnetic and mechanical dependencies; stress-strain, frequency-dependent properties, RF attenuation, soil constitutive data. Lighting photometric distributions with IES/LDT references; equipment duty cycles and operating limits. Domain-specific semantics and units must be explicit.

## P06 — Provenance and ingestion
Record manufacturer, model, variant, catalog revision, source URL/document/page, test standard, reference conditions, extraction method, timestamp, license, uncertainty and verification status. Preserve original PDF/image/table as referenced asset with hash where permitted. Support CSV/JSON import and reviewed digitization. Missing data must remain unknown; never invent manufacturer curves. Distinguish nominal, certified, estimated and measured data.

## P07 — Dataset storage profile and evaluation API
Reuse REG-01/02 and [GIS persistence section 5](BGD_GIS_TERRAIN_GEOLOGY_AND_INFRASTRUCTURE_EXTENSION.md); only dataset-specific encoding, retrieval and evaluation belong here.
Canonical logical dataset independent of database. Small datasets inline; large arrays external with typed manifest, shape, dtype, encoding, checksum and chunk references. Define PostgreSQL/PostGIS and SQLite persistence profiles, file/object storage, versioning, caching, portable packages, partial retrieval and offline sync. Bind equipment instances to immutable dataset revisions and operating conditions. API supports evaluate, batch evaluate, inverse lookup, selection, range checks and working point results with provenance. No silent extrapolation or unit conversion ambiguity.

## P08 — Dataset evaluator bindings and engineering widgets
Reuse shared SDK and [U05 engineering widgets](ROADMAP_BGD_UNIVERSAL_DECLARATIVE_UI.md); no independent plotting framework.
Shared TypeScript SDK and reference evaluator; plan Python/.NET parity. ApexCAD plots with linear/log axes, curve families, envelopes, operating point markers, linked equipment selection, scenario comparison and uncertainty. SiteAPP customer/GIP views, selection reports, SVG/PDF exports and revision-bound documentation. MCP tools return structured datasets and evaluated results, not screenshots. BGD Lite references catalog data rather than duplicating arrays in prompts.

## P09 — Verification and release
Golden fixtures: pump with multiple speeds and system curve; fan with acoustic bands; valve opening map; protective-device pair with manufacturer selectivity matrix; heat pump multidimensional map. Test schema validation, dimensional compatibility, interpolation, boundary handling, missing values, deterministic cross-runtime evaluation, source traceability, database round-trip, offline sync, chart rendering and report reproduction. Include negative cases and independently checked reference results. No claim of certification from software tests. Release only after reviewed RFC, implementation, compatibility tests and documentation.

## Execution
Each P01–P09 is an independent task with acceptance evidence, dependencies and atomic commits. Start with P01 only; do not implement all domains in one change. Publish schema examples, migration notes, conformance fixtures and capability matrix. Coordinate with BGD complete engineering project, GIS/persistence and AI-native SDK roadmaps. Names and storage encodings are proposals pending audit.
