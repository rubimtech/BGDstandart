# ADR-005: BGD 0.5.0 Advanced Geometry, Precision Separation & Pure Conditional Expressions

- **Status:** Accepted (Stage 02.6)
- **Context:** Auditing BGD `0.4.0` revealed that:
  1. Legacy procedural plumbing/HVAC/lighting families (`RUBIM_WATER_OUTLET_BAR`, `STOUT_SVM_0003`, `STOUT_SVB_0008`, `RUBIM_VENT_SLOT_DIFFUSER_KSD`, `RUBIM_HEATING_MANIFOLD`, `RUBIM_POPUP_FLOOR_BOX`, `RUBIM_EUI_FRAME_1_5P`, `RUBIM_LIGHT_LED_PROFILE`, `RUBIM_LIGHT_TRACK`) require rotational solids (`revolve`), swept profiles (`sweep`), circular patterns (`circularPattern`), conditional geometry/connectors (`when`), and conditional scalar expressions (`select(cond, a, b)`).
  2. Mechanical interchange models need explicit separation between authoring intent, analytical curves/surfaces, tessellated web meshes, and pinned STEP fallback assets with parameter-driven invalidation rules.
  3. Connectors must reference semantic `anchors` (frames derived from parametric geometry intent), never triangle indices of a tessellated mesh.
- **Decision:**
  - Introduce **BGD `0.5.0`** (JSON Schema Draft 2020-12) keeping `0.1.0`–`0.4.0` schemas and semantics **frozen** and migrated losslessly into `IR v0.5.0` while preserving `sourceSchemaVersion`.
  - Add pure, bounded `select(cond, thenVal, elseVal)` to `@bgd/core/expression.ts` (arity=3, boolean condition, matching finite number / boolean / enum string branches, no `eval`/`Function`).
  - Add 2D **`contour`** profiles composed of ordered `line` and `arc` segments plus holes. Both analytical segment definitions (`analyticSegments`) and deterministically discretized polygon loops are preserved in IR.
  - Add **`when?: string`** boolean guards on geometry nodes, connectors, 2D/symbol primitives, and assembly instances.
  - Add operations:
    - `revolve` (full 360° or capped partial revolution around explicit axis origin/direction, rejecting axis-crossing profiles);
    - `sweep` (profile along composite 3D `line`/`arc` path or polyline with rotation-minimizing parallel-transport frame, triangulated caps with holes, and tight-bend self-intersection diagnostics);
    - `circularPattern` (stable per-instance IDs `nodeId[i]`, explicit axis & total angle);
    - `loft` (representative subset: >=2 sections resampled with consistent CCW winding & minimal twist alignment; emits `LOFT_HOLES_UNSUPPORTED` on mismatched hole topology);
    - `chamfer` / `fillet` (native bevel on extrude/cylinder/box planar edges; emits honest `MESH_FEATURE_FALLBACK` warning on arbitrary boolean results);
    - `helix` (links analytical thread intent in `precision.threads`; `coarse`/`simplified` outputs nominal cylinder, `detailed` outputs bounded helical swept ridge mesh).
  - Add top-level **`anchors`** map enabling connectors and mates to attach to named parametric frames independent of mesh tessellation.
  - Add **`sketchConstraints`** contract (`distance`, `angle`, `coincident`, `parallel`, `perpendicular`, `concentric`) with deterministic validation and honest diagnostics (`SKETCH_CONSTRAINT_SATISFIED`, `SKETCH_CONSTRAINT_VIOLATED`, `SKETCH_CONSTRAINT_UNSUPPORTED_SOLVER`, `SKETCH_CONSTRAINT_UNDERCONSTRAINED`, `SKETCH_CONSTRAINT_OVERCONSTRAINED`) without claiming a full variational 2D CAD solver.
  - Keep four explicit geometry fidelity layers: authoring intent, analytic model, web mesh tessellation (`tessellationPolicy`), and exact interchange asset fallback (`assets[*]` with `kind`, `units`, `transform`, `sha256`, `provenance`, `invalidateOnParameters`).
- **Consequences:**
  - Web adapter remains honestly declared `tessellated-mesh` (never BRep).
  - Future FreeCAD/OCCT/CadQuery adapters (Stage 04) consume exact `analyticSegments`, `revolve`/`sweep`/`loft`/`helix` parameters, and `precision` directly from IR without reverse-engineering triangles.
- **Limitations:**
  - Arbitrary topological edge fillets on complex CSG boolean outputs and full variational 2D sketch constraint solving remain outside the web adapter scope and require a native BRep kernel (Stage 04).
