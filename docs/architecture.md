# Architecture — BGD 0.4.0 Pipeline, Runtime & Lazy Catalog

```text
Git JSON-first Catalog (catalog/: root.index.json, categories/*.index.json, search.index.json, objects/, assemblies/, legacy/)
  │
  ▼
CatalogRepository / DocumentRepository / AssetResolver  (@bgd/core/repository.ts)
  ├─ Server: FileCatalogRepository (no SQLite required)
  └─ Client: HttpCatalogRepository (LRU cache + AbortController + requestId race guard)
        └─ resolveAssemblyGraph (DAG dedup, cycle detection, depth/instance limits, SHA-256 check)
  │
  ▼
@bgd/core  (pure, zero React/Three/DOM/SQL/fs/network)
  ├─ parseRawBgdJson (duplicate key check, size limit)
  ├─ Ajv Draft 2020-12 validation (0.1.0 / 0.2.0 / 0.3.0 / 0.4.0)
  ├─ normalizeToLatest -> IR v0.4.0 + MigrationReport (preserves sourceSchemaVersion)
  ├─ Safe AST expression engine (+ single-quoted strings strictly for == / !=)
  ├─ Geometry DAG + Profiles + Connectors + Views2D + Symbols + Kinematics
  ├─ Signals + Behavior FSM + Displays + 4-layer Flows + Assembly + Precision/Threads + Assets + Provenance
  ├─ ConfigurationUI -> neutral IrConfigurationUI (strict binding/control/cycle checks)
  ├─ BgdBehaviorRuntime (deterministic Mulberry32 PRNG, isolated instance state)
  └─ applyBgdPatch (atomic, expectedRevision guard) -> Canonical IR v0.4.0 + SHA-256
        │
        ├──▶ @bgd/adapter-sdk
        │      ├─ compileTargetProfile (10 profiles, non-destructive loss/capability report)
        │      ├─ projectUiForTarget (UI control native/fallback/unsupported report)
        │      └─ Importer SDK contract (source -> extraction -> draft -> AI patch -> validate)
        │
        ▼
@bgd/adapter-three (implements @bgd/adapter-sdk, zero object-specific branches)
  ├─ three-bvh-csg boolean engine (Z-up -> Three.js Y-up)
  ├─ display-renderer.ts (7-segment, indicators, bars, graphs, SVG paths, clickable buttons)
  ├─ flow-renderer-04.ts (multi-slice streamlines, plume ribbons, velocity particles, cutouts)
  └─ buildThreeAssemblyArtifactFromIr (shared compiled definition reuse)
        │
        ▼
@bgd/viewer-sdk (BgdViewer, BgdViewport3D, BgdInspector, BgdConfigForm, BgdVectorRenderer)
  ├─ /                  (Lazy JSON-first Catalog Viewer)
  ├─ /playground        (+ @bgd/editor-core + lazy BgdLightweightJsonEditor + lazy BgdFormDesigner)
  ├─ /compare           (Side-by-side BGD 0.4 vs isolated read-only legacy 3d.js reference)
  ├─ /embed             (+ @bgd/host-bridge v1.0.0; compact, no Form Designer)
  └─ /integration-demo  (Host simulator & security checks)
```

Изоляция пакетных границ проверяется автоматически тестом `tests/unit/boundaries.test.ts`.
