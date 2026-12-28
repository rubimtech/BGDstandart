# BGD 0.5.0 Specification (BIM Geometry Definition)

**Status:** Stage 02.6 Draft (JSON Schema Draft 2020-12: `spec/0.5/bgd.schema.json`)  
**Compatibility:** `0.1.0`, `0.2.0`, `0.3.0`, and `0.4.0` schemas remain frozen and migrate losslessly into canonical `IR v0.5.0` while preserving `sourceSchemaVersion`.

## 1. Coordinate System & Units (Unchanged)
- Right-handed Cartesian frame, **+Z up**, canonical units **mm** and **deg**.
- Web/Three.js adapter converts explicitly: `(x, y, z) -> (x, z, -y)` (determinant `+1`).

## 2. Four Geometry Fidelity Layers
1. **Authoring intent:** parameters, expressions, `contour`/`profile`, `sketchConstraints`, feature DAG, `anchors`.
2. **Analytic model:** exact `line`/`arc` contour segments (`analyticSegments`), revolution axes, sweep paths, helix/thread parameters (`precision.threads`).
3. **Tessellation:** triangle mesh generated with explicit `tessellationPolicy` (`linearDeflectionMm`, `angularDeflectionDeg`).
4. **Exact interchange fallback:** pinned `assets[*]` (e.g., STEP/FCStd) with `sha256`, `units`, `transform`, `provenance`, and `invalidateOnParameters`.

## 3. Pure Expression Addition
- `select(cond, thenVal, elseVal)` — pure ternary selector (arity 3, boolean `cond`, finite numeric / boolean / enum string branches). Forbidden: `eval`, `Function`, attribute access, indexing, imports.

## 4. New Profile Kind: `contour`
- Ordered closed sequence of `line` (`{ kind: 'line', to }`) and `arc` (`{ kind: 'arc', to, center | radius, largeArc?, ccw?, segments? }`) segments starting from `start`, with optional `holes`.
- Validates closedness (`<= 0.05 mm`), non-degeneracy, valid arc radius, simple outer boundary, and hole containment.
- Preserves `analyticSegments` in IR alongside normalized CCW discretized `outerPoints`.

## 5. New Geometry Operations & Guards
| Operation | Required fields | Semantics & Limits |
|---|---|---|
| `when` guard | optional string on nodes, connectors, 2D primitives, assembly instances | Boolean expression; when `false`, element is skipped deterministically. Union/subtract handle skipped tool cleanly. |
| `revolve` | `profile` | Revolves `(r, z)` profile around `axisOrigin` + `axisDirection` by `angleDeg` in `(0, 360]`. Rejects negative radial coordinates (`REVOLVE_AXIS_CROSSING`). Partial angles are capped. |
| `sweep` | `profile`, `pathSegments \| points` | Parallel-transport frame along 3D line/arc path with triangulated caps supporting holes. Rejects bend radius < profile outer radius (`SWEEP_SELF_INTERSECTION`). |
| `loft` | `sections` (`>= 2`) | Resamples closed outer contours with consistent winding; supports matching single central hole. Mismatched hole counts emit `LOFT_HOLES_UNSUPPORTED`. |
| `circularPattern` | `source`, `count`, `axisOrigin`, `axisDirection` | Deterministic rotated clones with stable IDs `nodeId[i]`. Respects `maxPatternCount` / `maxTotalPatternInstances`. |
| `chamfer` / `fillet` | `source`, `size` | Native bevel on `box`, `cylinder`, `extrude`. Complex boolean sources emit `MESH_FEATURE_FALLBACK` warning and preserve intent in IR. |
| `helix` | `pitch`, `majorRadius`, `minorRadius` | Links `precision.threads`; `simplified` renders nominal cylinder, `detailed` renders bounded helical swept ridge. |

## 6. Semantic `anchors` & `sketchConstraints`
- `anchors: Record<string, { origin, normal, up?, sourceNodeId?, role?, when? }>` defines stable parametric frames independent of triangle indices. Connectors can bind via `anchor: string`.
- `sketchConstraints: [{ id, kind, targets, value?, tolerance? }]` validates `distance`, `angle`, `coincident`, `parallel`, `perpendicular`, `concentric` against anchors (`satisfied` / `violated`); non-anchor variational targets emit `SKETCH_CONSTRAINT_UNSUPPORTED_SOLVER` honestly (Stage 04 CAD kernel).

## 7. Nested Assemblies, Mates & Configuration-Aware BOM
- Multi-level recursive assemblies (`>= 2` levels) with immutable `{ id, revision, sha256? }`.
- `validateResolvedAssembly` checks recursive BOM grouped strictly by `(definitionId, revision, typeId, overridesHash)`, detects `REVISION_CONFLICT`, and validates `portBindings` (existence, domain, shape, size, opposing directions, global gap).
- Declarative `assembly.mates`: `fixed`, `revolute`, `prismatic`, `rigid` referencing parent/child instances and anchors, with `min`/`max`/`parameter` checks and `UNSUPPORTED_CONSTRAINT_SOLVER` on coupled/cyclic mate loops.

## 8. Asset Invalidation
- `assets[*].invalidateOnParameters` lists parameters whose override invalidates a pinned static STEP/BRep fallback, emitting `ASSET_INVALIDATED_BY_OVERRIDE` warning in IR diagnostics.
