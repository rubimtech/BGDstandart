# ADR-004: Target Profiles, Declarative Configuration UI & Importer SDK Contract

- **Status:** Accepted (Stage 02.5)
- **Context:** BGD must remain richer than any individual consumer (Three.js, Revit, Archicad, FreeCAD, SketchUp, glTF, STEP, IFC, Blender). Dropping runtime behaviors, threads, or flow visualizations for one target must never mutate or degrade the source BGD document. Likewise, parameter configuration forms must not be locked to React JSX, WPF XAML, or GDL UI.
- **Decision:**
  - Tag elements/nodes/displays/flows/instances with explicit optional **`SemanticRole`** (`physical`, `mounting`, `connectorHost`, `clearance`, `fastener`, `decorative`, `label`, `display`, `effect`, `flow`, `symbolic`, `reference`).
  - Implement non-destructive **`compileTargetProfile(ir, profileId, options)`** in `@bgd/adapter-sdk/src/profiles.ts` covering `web/full`, `web/compact`, `revit/family`, `archicad/object`, `freecad/mechanical`, `sketchup/model`, `gltf/mesh`, `step/brep`, `ifc/bim`, `blender/mesh`.
    - **Addendum (Stage 02.6):** добавлен одиннадцатый профиль `renga/object`; список выше фиксирует решение Stage 02.5. Актуальный перечень — [ADAPTER_REGISTRY](../../ADAPTER_REGISTRY.md).
    - Reports `preserved`, `transformed`, `omitted`, `parametricLosses`, `behaviorLosses`, `semanticLosses`, `unsupportedOperations`, `criticalErrors`, `warnings`, and `geometryChecks`.
    - Critical roles (`mounting`, `connectorHost`) and `connectors` cannot be silently dropped — emitting `criticalError` unless the caller explicitly enables fallback.
    - Analytical threads (`precision.threads`) are preserved in `mechanical`/`full` profiles and reported as `simplified` cylinder representation in BIM profiles (`revit/family`, `archicad/object`, `ifc/bim`).
  - Define declarative **`configurationUI`** schema resolved into neutral **`IrConfigurationUI`** in `@bgd/core`:
    - Fields bind solely to existing `parameter`, `signal`, `selection` (`type` / `representation`), `action`, or `metric` IDs.
    - Strict validation catches unknown bindings, mismatched control types, editable controls bound to computed parameters, cyclic `visibleWhen`/`enabledWhen`, and unsafe expressions.
    - Compact `@bgd/viewer-sdk` includes `BgdConfigForm` (renderer only), while `BgdFormDesigner` lives in `/playground` via lazy dynamic import so `/embed` stays lightweight.
  - Define the formal **Importer SDK** contract in `@bgd/adapter-sdk/src/importer.ts`: `source → extraction → normalizedGeometry + provenance → bgdDraft → aiEnrichment → validation → publishedRevision`.
- **Consequences:**
  - One BGD document drives web interactive preview, compact embed, CAD property dialogs, and future native Revit/Archicad/FreeCAD exporters with auditable loss reporting.
- **Limitations:**
  - Native CAD/BIM exporters and FreeCAD/CadQuery round-trip execution remain planned for Stages 04–05 (`blocked` locally because FreeCAD/Python are not installed in this environment).
