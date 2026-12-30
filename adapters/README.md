# BGD Adapters Contract

## Реализованный адаптер

- **`@bgd/adapter-three`** (`packages/adapter-three`): Three.js + `three-bvh-csg`.
  - Режим геометрии: **`tessellated-mesh`** (не BRep).
  - `preservesParametricHistory`: `false`.
  - `preservesBimSemantics`: `false`.
  - `preservesMaterials`: `true`.
  - `preservesConnectors`: `true`.
  - Поддерживаемые операции (`OPERATIONS_V05`): `box`, `cylinder`, `extrude`, `revolve`, `sweep`, `loft`, `chamfer`, `fillet`, `helix`, `translate`, `rotate`, `linearPattern`, `circularPattern`, `subtract`, `union`, `intersect`.

## Планируемые адаптеры (после G0; статусы — `ADAPTER_REGISTRY.md`)

В будущих этапах адаптеры должны принимать исключительно сериализованный `BgdCanonicalIR` (без импорта React, Viewer или Three.js):
- **Reference CAD (Stage 04)**: CadQuery / build123d / FreeCAD → валидация замкнутого BRep-тела, точного объёма, отверстий и экспорт STEP/FCStd по набору `tests/fixtures/stage03-conformance.json` (имя файла историческое).
- **Autodesk Revit (Stage 05)**: компилятор CSX / контракт плагина Revit с проверкой в реальной среде Revit.
- **Archicad / Renga / Blender (Stage 05)**: статус `planned` до реальной реализации и проверки API; существующий `plugins/RuBIM.RevitPlugin` относится к legacy-формату `.rubim`, а не к BGD-адаптеру.
