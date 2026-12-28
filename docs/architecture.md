# Architecture — BGD Core, Adapters, Editor, SDK

```
BGD JSON (0.1.0 / 0.2.0)
  │
  ▼
@bgd/core
  ├─ parseRawBgdJson (duplicate key check, byte limit)
  ├─ Ajv Draft 2020-12 schema validation
  ├─ normalizeToLatest (0.1.0 → 0.2.0 + MigrationReport)
  ├─ Safe AST expression engine (no eval/Function, deg trig)
  ├─ Parameter topo-sort, bounds, overrides, constraints
  ├─ Profile loop normalization (CCW outer / CW holes)
  ├─ Geometry DAG topo-sort & cycle detection
  └─ Canonical IR (v0.2.0) + deterministic SHA-256 hash
        │
        ▼
@bgd/adapter-three (implements @bgd/adapter-sdk)
  ├─ three-bvh-csg boolean subtract / union / intersect
  ├─ extrude, rotate (with pivot), linearPattern
  ├─ Canonical Z-up → Three.js Y-up transform
  └─ ThreeBuildArtifact + AdapterBuildReport (tessellated-mesh)
        │
        ▼
@bgd/viewer-sdk (BgdViewer, BgdViewport3D, BgdInspector)
  ├─ / (Standalone Catalog Viewer)
  ├─ /playground (+ @bgd/editor-core + lazy BgdLightweightJsonEditor)
  ├─ /embed (+ @bgd/host-bridge postMessage protocol)
  └─ /integration-demo (host simulator & negative security tests)
```

Изоляция пакетов проверяется автоматически тестом `tests/unit/boundaries.test.ts`.
