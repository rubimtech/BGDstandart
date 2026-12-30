# BGD — GIS, Terrain, Geology and Infrastructure Extension

Status: architecture mandate / implementation brief, not implemented functionality.
Date: 2026-12-30.
Parent: [Complete Engineering Project Standard](BGD_COMPLETE_ENGINEERING_PROJECT_STANDARD_AND_SITEAPP_INTEGRATION.md).

## 1. Objective
BGD must describe the entire engineering territory, above and below ground, independently of IFC. Extend the existing project graph, geometry, materials, results and asset contracts rather than inventing parallel cores. GIS is not merely a georeference and geology is not merely a textured terrain surface. Keep canonical semantic data independent of render assets and application-specific APIs.

## 2. Work packages (execute sequentially, with separate acceptance gates)
### G01 — Audit, geodesy and spatial foundation
Audit current schemas, Core, IR, adapters and parent mandate. Produce RFC and gap matrix before implementation. Define horizontal and vertical CRS, EPSG identifiers or explicit WKT, datum, epoch where applicable, geoid model, axis order, units, true/grid north, local engineering origin, transformation chain and accuracy. Preserve source coordinates; use local floating origins for rendering. Support geographic/projected coordinates, multiple sites, nested spatial extents, spatial indexing and georeferenced 2D/3D views. Unknown CRS must not be silently assumed. Test round trips and vertical datum transformations against reference points.

### G02 — GIS and survey
Define typed point, multipoint, curve, polygon, multipart, raster and coverage layers; topology, feature attributes, classifications, timestamps, source accuracy and stable IDs. Support cadastral parcels, easements, setbacks, zoning, rights of way, protected zones, existing buildings, vegetation, roads, water bodies, utilities and survey control. Preserve legal source and distinguish authoritative boundaries from indicative geometry. Include survey points, breaklines, contours, orthophotos, LiDAR and point clouds. Define spatial queries, intersection and clipping. Evaluate GeoJSON, GeoPackage, GeoTIFF/COG, LAS/LAZ, LandXML, CityGML/CityJSON, OGC services and 3D Tiles adapters; document supported subsets and conversion losses.

### G03 — Terrain and earthworks
Support original, design and as-built terrain; DTM, DSM, TIN, regular grids, breaklines, holes, boundaries and no-data. Represent cliffs and retaining structures separately when a single-valued height field is insufficient. Preserve survey observations separately from interpolation. Define grading, platforms, slopes, embankments, excavation pits, trenches, retaining walls, road profiles, cross-sections, drainage and surface runoff paths. Support procedural definitions and evaluated geometry, cut/fill volumes with method and uncertainty, soil stripping, material balance, staged excavation and terrain revisions. Validate triangulation, boundaries and known analytical volumes.

### G04 — Engineering geology and volumetric subsurface
Define boreholes, test pits, CPT/SPT, sampling intervals, laboratory tests, geological logs and observation dates; collars, trajectories, measured depth and true elevation. Model engineering geological units, lithology, stratigraphic contacts, lenses, faults, discontinuities, cavities, fill, bedrock and weathering. Support intersecting or discontinuous surfaces, closed solids, tetrahedral/hexahedral meshes, voxel grids and implicit representations with explicit topology and validity. Do not assume all strata are horizontal, continuous or known. Preserve measured observations, interpreted boundaries and interpolated volumes as separate entities. Store interpolation method, extrapolation extent, confidence and alternative geological scenarios. Provide sections along arbitrary polylines, borehole columns, depth slices and volumetric selection. Evaluate AGS, DIGGS, GeoSciML and relevant geotechnical exchange adapters.

### G05 — Soil physics and hydrogeology
Reuse typed material/property registry. Include density, porosity, void ratio, moisture, saturation, grain size, plasticity, permeability tensor, hydraulic conductivity, compressibility, consolidation, elastic/plastic parameters, cohesion, friction angle, dilation, strength, thermal conductivity, heat capacity, frost susceptibility, electrical resistivity and chemical aggressiveness. Store units, test method, stress/drainage conditions, temperature, saturation, validity and uncertainty. Distinguish measured, characteristic and design values. Describe aquifers, aquitards, water table, piezometric head, perched water, seasonal observations, wells, recharge, drainage, seepage boundaries and pumping scenarios. Support groundwater flow, pore pressure, contaminant transport and frost fields as external result datasets; never infer reliable soil properties from lithology alone.

### G06 — Infrastructure and soil–structure interaction
Model underground and above-ground networks: water, sewer, drainage, gas, power, communications, district heating, chambers, wells, ducts, tunnels, roads and crossings. Reuse ports, flows and system graphs; include alignment, chainage, profiles, invert elevations, cover, slopes, clearances and protection zones. Link foundations, piles, retaining walls, basement structures, excavation supports and waterproofing to geological units and contact interfaces. Represent calculation inputs and results for bearing capacity, settlement, differential settlement, slope stability, excavation deformation, seepage, uplift, frost heave, stresses, strains, vibrations and ground-borne noise. Keep solver-specific constitutive parameters and boundary conditions versioned; no built-in solver required.

### G07 — Environment and territorial physics
Describe meteorological observations, climate scenarios, solar exposure, shading, wind, external noise, outdoor pollutant dispersion, flood levels, surface runoff, infiltration, snow, ground temperature and radio propagation. Support coupled indoor/outdoor and soil/building analysis via shared coordinate and result contracts. Define time, frequency, scenario, mesh association, provenance, uncertainty, validity and units. Separate hazards and regulatory zones from simulated fields.

### G08 — Client/server and visualization contracts
Define project manifests, spatial tiles/chunks, asset hashes, LOD, bounding volumes, CRS metadata, revisions, stable feature/sub-feature IDs, lazy loading, cancellation, offline packages and partial access. Large rasters, point clouds, meshes and fields remain binary assets, not base64 JSON. GLB/3D Tiles are derived render representations; preserve mapping to canonical terrain, geological units and infrastructure. Define APIs/SDK contracts for map layers, plan views, contours, longitudinal and transverse profiles, arbitrary sections, borehole logs, cutaways, exploded strata, transparent ground, subsurface clipping, volume rendering, field probes, legends, comparison and time controls. ApexCAD and SiteAPP consume the same standard; customer and GIP access rules belong to application authorization, not geometry semantics. Support export of survey plans, geological sections, earthwork schedules and engineering documentation with source revision.

### G09 — Conformance and integration
Create schemas, validators, migration rules, reference fixtures, SDK tests and interoperability reports. Test a complete site with survey points, sloping terrain, design grading, multiple boreholes, discontinuous soil layers, groundwater, basement, piles, underground utilities and external calculation datasets. Verify 2D/3D alignment, sections, units, stable IDs, known volumes, missing data, uncertainty, coordinate accuracy, asset integrity and round-trip loss reporting. Include large datasets, streaming, malformed inputs, security limits and backward compatibility. Do not mark a feature implemented merely because a schema exists.

## 3. Required deliverables
- Audit and RFC with proposed module names and versioning strategy; do not assign a release number before audit.
- Separate task MD for each G01–G09, dependencies, acceptance criteria and implementation order.
- Normative schemas, quantity registry extensions, examples, validators, migration and conformance fixtures.
- Adapter capability matrix and loss reports; ApexCAD/SiteAPP integration contracts.
- Final matrix: semantic coverage / schema / Core / SDK / adapter / tests / consumer integration / limitations.

## 4. Execution rules
Start with G01 only. Review the parent mandate and existing code, avoid duplicate geometry/material/result contracts, and obtain architecture agreement before invasive Core changes. Use atomic commits; preserve existing work. Do not implement physical solvers in this specification task. Do not fabricate geology, survey accuracy, calculation results or compliance. Every unknown value must remain explicitly unknown. A successful final vertical slice must demonstrate a single canonical BGD territory from survey and subsurface observations to building, infrastructure, engineering results and coordinated 2D/3D views.

## 5. Project persistence, portable packages and synchronization (mandatory cross-cutting workstream)

### 5.1 Architecture and ownership
BGD defines canonical logical entities, serialization, identity, revision and asset resolution, not a mandatory database engine. Adopt PostgreSQL + PostGIS as the reference multi-user server profile, SQLite as the reference local/offline profile, and content-addressed files/object storage for large payloads. The same logical project must round-trip between profiles without semantic loss. SiteAPP owns authorization and workflow, not BGD semantics. Audit existing persistence and APIs before selecting physical schemas.

### 5.2 Server profile
Use PostgreSQL transactions and foreign keys for project graph, immutable object revisions, relationships, typed properties, material definitions, survey observations, calculation metadata, document indexes and release manifests. Use JSONB for validated extensible payloads, not as a substitute for indexed identities and relationships. PostGIS stores georeferenced features, footprints, survey points, network alignments and spatial extents; define SRID, vertical CRS separately, GiST indexes and explicit 2D versus 3D predicates. Do not treat PostGIS geometry as a general volumetric solid or FEM solver. Store geological topology and exact/procedural geometry in canonical BGD records or referenced assets; index their bounds. Benchmark query plans, partitioning and bulk ingestion before optimizing.

### 5.3 Local/offline profile
SQLite stores project metadata, canonical entities, revisions, references, pending edits and asset inventory; use foreign keys, transactions and R*Tree bounding-box indexes. Evaluate GeoPackage for interoperable GIS layers and optional SpatiaLite for spatial predicates. Define capability differences explicitly; do not assume identical PostGIS functions. Preserve CRS and vertical datum, stable IDs and double precision coordinates. Provide offline read/edit, deterministic migration, integrity checking and export. Browser clients may use an appropriate local cache or SQLite WASM subject to capability and quota; never require browser access to server database credentials.

### 5.4 Binary assets and package
Store GLB, exact geometry, terrain tiles, point clouds, rasters, volumetric geology, simulation meshes and fields, PDFs and original imports outside ordinary relational rows. Use immutable content hashes (SHA-256), media type, byte size, codec, schema version, bounds, CRS, units, dependency IDs and provenance. Reference by logical asset ID and hash, not absolute machine paths or expiring URLs. Support filesystem and S3-compatible storage adapters, ranged reads, chunking, LOD and deduplication within authorized scope. Evaluate COG, COPC/LAZ, VTK/HDF5/Zarr and 3D Tiles according to dataset semantics; define supported subsets. GLB is a derived render cache, not the source of engineering truth.

Proposed portable package layout (RFC to finalize):
- manifest.json: package version, project/revision IDs, capabilities, root references and checksums;
- project.sqlite: portable canonical graph and spatial indexes;
- assets/sha256/<hash>: immutable binary assets;
- optional interchange/: original or exported files, explicitly classified;
- optional previews/: regenerable thumbnails and render caches.
Support directory and archive transport, safe relative paths, size limits, missing-asset diagnostics and deterministic resolution. No secrets or server credentials in packages. A full offline package includes every required dependency; partial packages explicitly declare unresolved references.

### 5.5 Revision consistency and sync
Use stable entity IDs plus immutable revision IDs and base revision references. Changesets carry operation IDs, preconditions, actor provenance and dependency changes. Use optimistic concurrency, idempotent retries, explicit conflict records and tombstones; never silently overwrite conflicting geometry or survey data. Stage and verify assets before publishing a database transaction referencing them; use an outbox/reconciliation process for cross-store failures and garbage collection with retention and release pins. A released project snapshot is immutable and references exact asset hashes, solver inputs and document revisions. Recompute stale derived assets on dependency changes. Support delta sync, resumable transfer, partial loading and offline reconciliation. Separate authoritative observations from interpretations and caches.

### 5.6 Security, operations and acceptance
Enforce tenant/project authorization on metadata and asset delivery, including signed URL issuance; validate archive paths and decompression limits. Define backup/restore covering database and object inventory at a consistent revision, retention, audit logs, migrations and disaster recovery. Test server -> portable package -> offline edit -> server sync; verify identity, CRS, geometry, topology, hashes, units and revision equivalence. Include concurrent edits, missing assets, interrupted uploads, duplicate retries, corrupted packages, rollback, unauthorized access, large datasets and recovery. Benchmark spatial queries and streaming with documented hardware and dataset sizes.

### 5.7 Delivery gates
During G01 produce persistence RFC, logical entity mapping, authority matrix and adapter interfaces. Before G02–G04 finalize CRS/index and portable schema contracts; during G08 implement delivery and synchronization reference profiles; during G09 run cross-profile conformance and recovery tests. Deliver separate storage task MDs for server, offline, assets, sync and conformance. Do not declare these profiles implemented until tested; do not migrate SiteAPP production data without a separately approved migration and rollback plan.
