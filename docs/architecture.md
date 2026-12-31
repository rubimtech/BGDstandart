# Architecture — BGD 0.5.0 Pipeline, Runtime & Lazy Catalog

```text
Git JSON-first Catalog (catalog/: 69 objects, 11 categories)
  ├─ root.index.json (~3 KB), categories/*.index.json, search.index.json (~37 KB)
  ├─ objects/ (5 mechanical 0.5.0 fixtures)
  ├─ assemblies/ (2-level nested mech-flange-bushing-subasm + mech-valve-flange-assembly)
  ├─ architecture/, furniture/, mep/, mechanical/, primitives/, structures/ (18 synthetic 0.1–0.2 models)
  └─ legacy/ (44 RuBIM models: 34 v0.4.0 + 10 procedural v0.5.0)
  │
  ▼
CatalogRepository / DocumentRepository / AssetResolver  (@bgd/core/repository.ts)
  ├─ Server: FileCatalogRepository (zero SQLite dependency; hardened resolveAssetSafe:
  │          percent-encoding, traversal, realpath symlink escape, external URI, MIME allowlist, 10 MiB, SHA-256)
  └─ Client: HttpCatalogRepository (LRU cache + AbortController + requestId race guard)
        └─ resolveAssemblyGraph + validateResolvedAssembly (recursive BOM, mates, portBindings, dedup, SHA-256)
  │
  ▼
@bgd/core  (pure, zero React/Three/DOM/SQL/fs/network/eval)
  ├─ parseRawBgdJson (duplicate key check, size limit)
  ├─ Ajv Draft 2020-12 validation (0.1.0 / 0.2.0 / 0.3.0 / 0.4.0 / 0.5.0)
  ├─ normalizeToLatest -> IR v0.5.0 + MigrationReport (preserves sourceSchemaVersion)
  ├─ Safe AST expression engine (deg trig, ==/!= strings, select(cond, a, b), no eval)
  ├─ resolve-geometry-05.ts (contours, sweep paths + self-intersection, anchors, sketchConstraints, asset invalidation)
  ├─ resolve-assembly-04.ts (when guards, config-aware BOM, declarative mates)
  ├─ signals + FSM behavior + displays + 4-layer flows + precision/threads + provenance + configurationUI
  └─ applyBgdPatch (atomic, expectedRevision guard) -> Canonical IR v0.5.0 + SHA-256
        │
        ├──▶ @bgd/adapter-sdk
        │      ├─ compileTargetProfile (11 profiles incl. renga/object; explicit executionStatus)
        │      ├─ projectUiForTarget / summarizeUiProjection (native-capable/fallback/unsupported/planned)
        │      └─ Importer SDK contract (contract-only)
        │
        ▼
@bgd/adapter-three (implements @bgd/adapter-sdk, zero object-specific branches)
  ├─ three-bvh-csg boolean engine (Z-up -> Three.js Y-up)
  ├─ geometry-05.ts (revolve, sweep w/ parallel transport & caps, loft, chamfer/fillet mesh fallback, helix LODs, circularPattern)
  ├─ display-renderer.ts (7-segment, indicators, bars, graphs, SVG paths, clickable buttons)
  ├─ flow-renderer-04.ts (multi-slice streamlines, plume ribbons, particles, cutouts)
  └─ buildThreeAssemblyArtifactFromIr (recursive 2-level assembly reuse w/ sorted-overrides cache key)
        │
        ▼
@bgd/viewer-sdk (BgdViewer, BgdViewport3D, BgdInspector, BgdConfigForm, BgdVectorRenderer)
  ├─ /                  (Lazy JSON-first Catalog Viewer)
  ├─ /playground        (+ @bgd/editor-core CRUD + lazy BgdLightweightJsonEditor + lazy BgdFormDesigner)
  ├─ /compare           (Synced camera mm/cm, t=0/1/5s, 3D/2D/UGO/Ports, 44-object allowlist, read-only legacy)
  ├─ /embed             (+ @bgd/host-bridge v1.0.0; compact, ZERO Form Designer chunk)
  └─ /integration-demo  (Host simulator & security checks)
```

Границы пакетов автоматически проверяются в `tests/unit/boundaries.test.ts`. Legacy SQLite-совместимость вынесена в отдельный необязательный конфиг `vitest.compat.config.ts` (`npm run test:compat-sqlite`).

## Целевая архитектура и разрыв (аудит 2026-12-31)

Фактическое состояние, пробелы и доказательства: [аудит](audits/BGD_ARCHITECTURE_AUDIT_2026-12-31.md) и полный [архитектурный обзор 2026-12-31](architecture-review/2026-12-31/00_EXECUTIVE_ARCHITECTURE_REVIEW.md) ([целевая архитектура](architecture-review/2026-12-31/04_BGD_TARGET_ARCHITECTURE.md), [gap analysis](architecture-review/2026-12-31/03_BGD_ARCHITECTURE_GAP_ANALYSIS.md), [матрица совместимости](architecture-review/2026-12-31/07_BGD_COMPATIBILITY_MATRIX.md), [ADR registry](architecture-review/2026-12-31/08_BGD_ARCHITECTURE_DECISIONS.md)). Текущая схема выше описывает **компонент/BGD-документ**; для роли «полная инженерная модель» в целевую архитектуру входят слои, которых сейчас нет в коде (все — `planned`/`research`, gates не сняты):

```text
BGD Project Package / graph          (BGD-PROJ-01: site/building/level/space/systems/revisions)
  ├─ Component definitions           [есть: BgdDocument, catalog, Core IR]
  ├─ Design Intent Layer             (BGD-CORE-01/02: feature identity, symbolic topology selectors,
  │                                   target feature-tree mapping, edit-by-name round-trip)
  ├─ Verified geometry               (BGD-CONF-02: two-sided IoU/symmetric difference, VERIFIED|PARTIAL|REFUSED)
  ├─ Exchange sidecars               (EXCH-02/03: immutable source, mapping set, loss report)
  ├─ Registry / immutable assets     (BGD-REG-01/02; sidecar packages, offline closure)
  └─ Adapters / MCP / SDKs           (MECH/BIM/VIS/DOC, AI-01/02; 9 из 11 профилей пока contract-only)
```

Границы: Core остаётся без React/DOM/WebGL/SQL/HTTP/fs/vendor CAD API; native-эмиттеры и solver-адаптеры подключаются через `adapter-sdk` и профили, а не в Core. Legacy RuBIM-слой (`lib/*`, legacy API-маршруты, `library.db`) — совместимость/источник миграции, не часть канонического BGD-пайплайна; его граница подлежит закреплению в `BGD-COMPAT-01`.
