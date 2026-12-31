# BGD Adapter & Profile Registry

Не каталог готовых конвертеров. Контрольная точка: BGD 0.5.0, [202dcbfb](https://github.com/rubimtech/BGDstandart/commit/202dcbfb2c372a06af7d637910a02a4a4a5d3475). Фактические программные профили: [profiles.ts](packages/adapter-sdk/src/profiles.ts), [capability matrix](docs/capability-matrix.md). Status policy: [CONFORMANCE.md](CONFORMANCE.md).

## 1. Существующие 11 target profiles

| Profile ID | Target | Status baseline | Следующее доказательство |
|---|---|---|---|
| web/full | Three.js Viewer | verified-runtime по отчётам | независимый parity, measured geometry/behavior, CI |
| web/compact | Embed / Viewer SDK | verified-runtime по отчётам | isolation, configuration/bridge regression |
| freecad/mechanical | FreeCAD/OCCT | contract-only | native exact solids, feature/parameter rebuild, assemblies |
| revit/family | Revit RFA | contract-only | native forms/parameters/MEP ports, family versions |
| archicad/object | Archicad GDL | contract-only | native object/parameter script, test in host |
| renga/object | Renga | contract-only | host SDK feasibility and actual build |
| sketchup/model | SketchUp | contract-only | component and units/material/metadata checks |
| blender/mesh | Blender | contract-only | geometry/material fidelity and editability subset |
| gltf/mesh | glTF | contract-only | export validation, transforms/materials, documented loss |
| step/brep | STEP | contract-only | exact CAD exchange and topology/units check |
| ifc/bim | IFC | contract-only | independent validation of classes, ports, properties, placements |

Verified web status относится к проектным отчётам, не независимой повторной сертификации. CAD conformance в baseline blocked; Importer SDK — contract-only.

## 2. Расширение экосистемы: кандидатные адаптеры

Названия ниже — области исследования, не созданные IDs и не обещание API/поддержки. Для каждой платформы отдельный feasibility spike: доступность SDK/лицензии, OS/version, возможности exact/mesh/parametric, automation interface, native file generation, import loss/permissions, fixtures. Не обходить ограничения лицензий и доступов.

| Workstream | Targets / candidates | Возможный артефакт | Status |
|---|---|---|---|
| Mechanical | FreeCAD, CadQuery, build123d, OCCT | FCStd, executable restricted build, STEP/BRep | planned (FreeCAD contract exists) |
| Mechanical | SolidWorks, Autodesk Inventor, Fusion, Siemens NX, CATIA, Solid Edge, Creo, Onshape, КОМПАС-3D, T-FLEX CAD | native parts/assemblies, design parameters, exchange | proposed, feasibility required |
| Mechanical / scripting | OpenSCAD, Rhino/Grasshopper | supported procedural solids/curves and parameter model | proposed |
| BIM / CAD | Revit, Archicad, Renga, Tekla Structures, nanoCAD, AutoCAD, Civil 3D, BricsCAD, Vectorworks, Allplan | families/objects, IFC/2D, semantic ports | proposed beyond existing contracts |
| 3D / Web | Three.js, Blender, SketchUp, Babylon.js, Godot, Unity, Unreal, USD workflows | mesh/scene/material/animation, instances | proposed beyond web implementation |
| ECAD | KiCad, Altium Designer, EPLAN, QElectroTech | enclosure/PCB envelope, footprints, terminal mapping, schematic/BOM | proposed |
| Exchange | [STEP](https://www.iso.org/standard/63141.html), [IFC](https://ifc43-docs.standards.buildingsmart.org/), [glTF/GLB](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html), [DXF](https://help.autodesk.com/view/ACD/2025/ENU/?guid=GUID-7D07C886-FD1D-4A0C-A7AB-B4DDF03D8B0B)/DWG, [SVG](https://www.w3.org/TR/SVG2/), STL/OBJ, 3MF, USD, IGES | representation-specific exchange, not guaranteed history; preservation/verification requirements — [CONFORMANCE.md §6](CONFORMANCE.md) | proposed beyond existing contracts |
| Calculation | OpenFOAM, Radiance (candidate), existing hydraulic/acoustic/thermal tools, external solvers | versioned solver result, field/metric, error evidence | proposed |
| Automation | Modbus, MQTT, BACnet, KNX, PLC/controller ecosystems, Home Assistant or other integrators | device capability/configuration, deployment manifest | proposed, separate runtime authority |

Порядок первого production CAD target: FreeCAD/CadQuery/build123d в Stage 04 (после базового gate; 02.7 только reference runner). BIM priorities согласовывает владелец, начиная с use cases Revit/Archicad/Renga. Нативный SDK не заменяется генерацией псевдофайла; ограничения/версии целевой программы фиксируются.

## 3. Вход нового адаптера в реестр

1. Issue/RFC с target, version/platform, scope, supported operations/representations и source rights.
2. Adapter implements typed SDK contracts, no vendor dependency in Core; import/export separate capabilities, deterministic output where applicable.
3. Mapping matrix: geometry/parameters/types/instances/assemblies/materials/ports/2D/behavior/UI, native/approximated/omitted, diagnostics.
4. Independent fixtures + negative tests, actual host/kernel run, editability and round-trip where claimed, report tied to SHA/version.
5. Declare dependency licenses, external process/resource isolation, provenance and known limits.
6. Review, owner approved status, versioned registry entry. Never mark verified before actual evidence.

Не вводить новый target profile для каждой версии программы без semantic need. Capability/version matrix может уточнять один профиль. Будущий machine-readable registry обсуждается через RFC; этот документ — human-facing inventory, программная матрица остаётся источником runtime capabilities.


## 4. Exchange preservation baseline and capability directions

The current support inventory is [Exchange Format Preservation Baseline](docs/EXCHANGE_FORMATS_BASELINE.md); shared rules are [RFC-EXCH-01](docs/RFC-EXCH-01_SOURCE_PRESERVATION_AND_LOSS_REPORT.md) and [ADR-008](docs/adr/ADR-008-exchange-preservation-boundary.md). The 2026-12-31 consolidated capability matrix (in/out, geometry, semantics, parametric history, assemblies, PMI, ports, verification) is [07_BGD_COMPATIBILITY_MATRIX.md](docs/architecture-review/2026-12-31/07_BGD_COMPATIBILITY_MATRIX.md); it does not upgrade any status by itself.

| Format | Import into BGD | Export from BGD | First investigation scope | Owning task |
|---|---|---|---|---|
| IFC | planned; no BGD importer | planned; no BGD writer | IFC 4.3 semantic/spatial subset, source GlobalId mapping, Psets, relationships, ports | BGD-BIM-03 |
| STEP / ISO 10303-21 | planned; legacy RuBIM mesh conversion is not BGD import | planned; no BGD writer | AP242 exact BRep import investigation; mesh only as derived preview | BGD-MECH-02 |
| glTF / GLB | planned; legacy RuBIM mesh extraction is not BGD import | planned; no BGD writer | glTF 2.0 scene graph, transforms, mesh/PBR, declared extensions | BGD-VIS-01 |
| SVG | planned; BGD vector subset is not a full SVG importer | planned; no full-fidelity writer | safe SVG 1.1 subset with inert source-asset fallback | BGD-DOC-01 |
| DXF | planned; legacy RuBIM conversion is not BGD import | planned; no BGD writer | declared ASCII DXF subset, units/layers/blocks/entities | BGD-DOC-01 |

Rules:
- An existing target profile does not imply import capability. Import and export are recorded independently, including exact version, supported subset and runtime.
- The profile statuses above remain `contract-only` for existing IFC/STEP/glTF target declarations and `planned` for SVG/DXF until executable BGD adapters and required evidence exist.
- Do not create a second per-format asset store, ID mapper or loss-report engine. BGD-REG-01/02 own storage and immutable revisions; BGD-EXCH-02/03 own shared mapping/loss semantics and conformance fixtures.
- Format adapters extend existing task owners; do not create duplicate IFC/STEP/glTF/SVG/DXF task streams.
- Never mark an entire format verified. Record verified capabilities per direction, format version, entity/extension subset, runtime and evidence SHA.
