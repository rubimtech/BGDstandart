# BGD Adapters Contract

## Реализованный адаптер

- **`@bgd/adapter-three`** (`packages/adapter-three`): Three.js + `three-bvh-csg`.
  - Режим геометрии: **`tessellated-mesh`** (не BRep).
  - `preservesParametricHistory`: `false`.
  - `preservesBimSemantics`: `false`.
  - `preservesMaterials`: `true`.
  - `preservesConnectors`: `true`.
  - Поддерживаемые операции: `box`, `cylinder`, `extrude`, `translate`, `rotate`, `linearPattern`, `subtract`, `union`, `intersect`.

## Планируемые адаптеры (Stage 03+)

В будущих этапах адаптеры должны принимать исключительно сериализованный `BgdCanonicalIR` (без импорта React, Viewer или Three.js):
- **Reference CAD (Stage 03)**: CadQuery / build123d / FreeCAD → валидация замкнутого BRep-тела, точного объёма, отверстий и экспорт STEP/FCStd по набору `tests/fixtures/stage03-conformance.json`.
- **Autodesk Revit (Stage 04)**: компилятор CSX / контракт плагина Revit с проверкой в реальной среде Revit.
- **Archicad / Renga / Blender (Stage 05)**: статус `planned` до реальной реализации и проверки API.
