# BGD Importer SDK & FreeCAD Conformance Contract

Контракт импорта формализован в [`packages/adapter-sdk/src/importer.ts`](../packages/adapter-sdk/src/importer.ts).

## Канонический pipeline импорта

```text
source (FCStd / STEP / legacy 3d.js+3d.json+SVG)
  → extraction (единицы, transforms, тела, имена, иерархия, материалы, выражения)
  → normalized geometry + provenance (SHA-256 исходников, координатный фрейм)
  → BGD 0.4.0 draft
  → AI enrichment (проверяемый patch с provenance: inferred / unknown)
  → validation (@bgd/core compileBgd: schema + semantics + limits)
  → published revision (Git JSON + generate-catalog-index)
```

## Стратегия FreeCAD / CadQuery (Stage 04)

- Импортированные известные операции отображаются в BGD DAG (`box`, `cylinder`, `extrude`, `translate`, `rotate`, `linearPattern`, `union`, `subtract`, `intersect`).
- Неизвестные/сложные операции сохраняются как **точный interchange asset** (`assets[]` с `role: "step-brep"` или `"fcstd"`, SHA-256, единицами и `coordinateFrame: "bgd-z-up"`). Сетка (`gltf`/mesh fallback) никогда не помечается как твёрдое тело BRep.
- Импортированный STEP не восстанавливает автоматически историю проектирования CAD.
- Исходный `FCStd`/`STEP` сохраняется как неизменяемый provenance-артефакт.
- AI-обогащение предлагает коннекторы, допуски, кинематику и `configurationUI` через проверяемый `applyBgdPatch` с `expectedRevision`. Отсутствующие паспортные размеры не выдумываются (`unknown`).

## Статус локальной проверки FreeCAD / CadQuery

В текущей рабочей среде **FreeCAD, Python и CadQuery не установлены** — нативное выполнение BRep-конформности честно помечено как `blocked`.
Аналитические ожидаемые инварианты для будущей cross-kernel проверки подготовлены в [`tests/fixtures/freecad-conformance-fixtures.json`](../tests/fixtures/freecad-conformance-fixtures.json).
