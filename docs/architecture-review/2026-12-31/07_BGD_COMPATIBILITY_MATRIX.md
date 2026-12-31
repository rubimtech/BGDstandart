# 07 — BGD Compatibility Matrix (реальная совместимость по возможностям)

**Дата:** 2026-12-31. **Статус:** не замена [ADAPTER_REGISTRY.md](../../../ADAPTER_REGISTRY.md) и [EXCHANGE_FORMATS_BASELINE.md](../../EXCHANGE_FORMATS_BASELINE.md); сводная матрица требований и фактического состояния.  
**Правило:** «поддерживается» = есть исполняемый адаптер + fixture + round-trip/loss-отчёт по [CONFORMANCE.md](../../../CONFORMANCE.md) §6. Ячейки «planned/contract-only» не являются поддержкой.

## 1. Форматы обмена

| Формат | Напр. | Текущий статус BGD | Геометрия | Семантика/иерархия | Параметрика/история | Сборки | PMI/допуски | Порты/связи | Верификация | Лицензионные/юр. примечания |
|---|---|---|---|---|---|---|---|---|---|---|
| **BGD JSON 0.5/0.6** | native | implemented & tested (`web/full`,`web/compact` — verified-runtime) | mesh + analytic profiles + asset refs | object/assembly/ports/behavior/2D/3D/flows/signals | DAG + params + expressions + anchors; feature-tree mapping — planned | nested (2 уровня) + mates (без циклов) | precision/tolerance/threads (intent) | connectors/patterns/portBindings; Connection Contract — proposed | schema + semantic + 70 unit/conformance + E2E (по отчётам); таймаут-флак | Apache-2.0/MIT/CC-BY-4.0 |
| **STEP AP242 / AP203 / AP214** (ISO 10303-21) | in/out | `step/brep` **contract-only**; exact reference runner для 9 типоразмеров (PROTOTYPE) | BRep (внешнее ядро) | product/assembly structure | AP203/214 — нет истории/параметров (NISTIR 7433); AP242 Ed2 — parametric/constrained, но практика ограничена | product structure; kinematics (AP242 Ed2) | semantic PMI (AP242) | ограниченно | нет round-trip harness; верификация только объём/bbox | OCCT LGPL-2.1 с exception (внешний процесс); ISO тексты защищены |
| **IFC 4.3 / IFC2x3 / IFC4** (ISO 16739-1:2024) | in/out | `ifc/bim` **contract-only**; `BGD-BIM-03` planned | BRep/CSG/тесселяция | spatial hierarchy, pset, classifications, systems | нет параметрической истории (feature-based) | IfcRelAggregates/ports/connections | ограниченно (IfcRelConnects*) | IfcDistributionPort/IfcRelConnectsPorts/Systems | нет fixtures/harness | IfcOpenShell — LGPL-3.0 (подтвердить перед интеграцией) |
| **glTF 2.0 / GLB** | in/out | `gltf/mesh` **contract-only**; `BGD-VIS-01` planned | меш/PBR | scene/node hierarchy; `extras` | нет | узлы/TRS | нет | нет | нет round-trip | Apache-2.0-совместимый формат (Khronos) |
| **SVG** | in/out | planned; профиля нет; `reference-svg` asset role; legacy SVG — не BGD | 2D вектор | элементы/ID/data-* | нет | нет | нет | нет | нет; MIME в asset allowlist отклоняется | SVG — W3C; исполнять скрипты запрещено |
| **DXF** | in/out | planned; профиля нет; legacy `dxf-parser` → RuBIM | 2D/3D CAD | layers/blocks/handles/XData | нет | blocks/insert | нет | нет | нет | DXF — Autodesk; DWG вне области без лицензии |
| **OBJ / STL / 3MF** | in/out | не профилированы (STL/OBJ — возможный производный mesh); 3MF — только как идея упаковки (`threemf_emit.py` featuretree) | mesh | 3MF: object hierarchy; OBJ/STL — плоские | нет | 3MF components | нет | нет | нет | открытые форматы; STL/OBJ теряют семантику — только derived |
| **FCStd (FreeCAD)** | in/out | reference runner (PROTOTYPE): 9 втулок/фланцев/переходов; feature-tree — planned (`MECH-01`) | BRep + PartDesign tree | labels/expressions/constraints (ModelContext-подобный снимок) | нативная история; round-trip по имени — target | Assembly4/App::Link — вне scope v1 | нет | нет | объём/bbox/аналитика (9 шт.); двусторонняя — planned | FreeCAD LGPL-2.1+; `PartDesign` как цель |

## 2. Приложения / нативные цели

| Цель | Направление | Статус BGD | Что сохраняется | Что теряется/не покрыто | Критерий перехода в verified |
|---|---|---|---|---|---|
| **FreeCAD** (`PartDesign`, `Sketcher`) | export/import/edit | reference prototype; профиль `freecad/mechanical` contract-only | твердые тела, дерево операций (Label=feature), параметры/выражения, ограничения | сборки/ссылки, TechDraw/FEM/BIM-семантика; часть операций — mesh fallback | реальный `freecadcmd`-прогон с версией, 6 fixtures, native tree check, двусторонняя проверка, loss report |
| **Revit** (`revit/family`) | export/import | contract-only; `BGD-BIM-01` planned; legacy `revit-family-generator.ts` — НЕ адаптер | типы/параметры/семейства, геометрия, коннекторы MEP | формы/семейные ограничения, семейства-вложенности, view-specific | Revit-хост прогон, версии 2023–2027 (по образцу BHoM), capability/loss |
| **Archicad** (`archicad/object`) | export/import | contract-only; `BGD-BIM-02` planned; legacy `archicad-gdl-generator.ts` — НЕ адаптер | GDL-параметры, 2D/3D, свойства | параметрические библиотеки/функции, MEP-порты, обновления | Archicad-версия зафиксирована, host-тест, loss |
| **Renga** (`renga/object`) | export/import | contract-only; planned | ограниченный объект/параметры | требуется отдельный анализ API | host-тест |
| **SketchUp** (`sketchup/model`) | export/import | contract-only; planned | группы/компоненты, материалы | параметрика/история/assembly mates | host-тест |
| **Blender** (`blender/mesh`) | export/import | contract-only; planned | mesh, материалы, коллекции/иерархия | точная геометрия/параметрика | host-тест; mesh-only — явно помечать |
| **Onshape / Fusion / SolidWorks** | research | не профилированы | (исследовать) | API/лицензии/квоты; featuretree отмечает неподтверждённые соглашения | feasibility-записка до любых обещаний |
| **SiteAPP** | integration | planned (mandate/план); кода/контрактных тестов нет | project/revision/object/document/review | authz/workflow — в SiteAPP | контрактные тесты + vertical slice |
| **ApexCAD-3D** | integration | ориентир (упомянут в mandate/roadmap); в репозитории нет | геометрия/инженерия/AI | — | отдельный план интеграции |

## 3. Матрица «входящие / исходящие возможности» (сводно)

| Возможность | BGD→target | target→BGD | Комментарий |
|---|---|---|---|
| Точная BRep-геометрия | FreeCAD/STEP (prototype/planned); IFC/Revit/Archicad — planned | STEP/FCStd (prototype); IFC/Revit/Archicad — planned | Core не содержит BRep; только адаптеры/ассеты |
| Параметры/выражения | FreeCAD — planned; остальные — planned/unverified | FreeCAD — через ModelContext-подобный снимок; AP242 — ограниченно | AP203/214 теряют параметры (NISTIR 7433) |
| История построения / feature tree | FreeCAD PartDesign — planned (Label=feature id); Onshape/Fusion — research | FreeCAD — planned; STEP — research `MECH-03`; AP242 — ограниченно | нельзя заявлять без двусторонней проверки |
| Ограничения эскиза/сборки | FreeCAD — planned; Revit/Archicad — planned | FreeCAD — через constraint graph; остальные — planned | solver вне Core |
| Материалы (PBR) | web/glTF/Blender — planned/verified web | glTF/FreeCAD/IFC — planned | PBR ≠ физические свойства (`DATA-01`) |
| Физические/инженерные свойства | target-specific; planned | target-specific; planned | нужен реестр величин/единиц |
| Сборки и mates | FreeCAD/Revit/Archicad — planned | FreeCAD/IFC — planned | closures/mobility — `KIN-01` |
| Порты/коннекторы/соединения | web verified; CAD/BIM — planned | web/legacy — partial; CAD/BIM — planned | Connection Contract — `CONN-01` |
| PMI/GD&T | STEP AP242 — planned/research | STEP AP242 — planned/research | стандарт есть, практика ограничена |
| Системы/инженерия | systems — planned (`PROJ-01`) | IFC — planned | BGD пока компонент-центричен |
| Расчётные постановки/результаты | adapter-specific — planned (`SIM`) | adapter-specific — planned | результатов в BGD нет |
| Происхождение/потери | EXCH-02 sidecar — contract accepted, runtime planned | EXCH-02/03 — runtime planned | всегда генерировать loss report |
| 2D/УГО | web verified; DXF/SVG — planned | legacy compare — partial; DXF/SVG — planned | legacy SVG-путь не BGD |

## 4. Доказательства и пробелы

- **Подтверждено:** BGD web (2 профиля, 70 тестов, 2 e2e-сценария — по отчётам проекта); 34 legacy-снимка по габаритам/активным портам; 9 CAD-reference типоразмеров (объём/bbox/аналитика).
- **Не подтверждено:** 9 target profiles, Importer SDK, все exchange-форматы, assembles/mates динамика, семантика/позиция портов legacy, E2E и CI после последних изменений (локально ре-ран не выполнялся).
- **Требуется для любой строки `verified`:** fixture pack + реальный прогон с зафиксированными версиями + loss report + двусторонняя проверка (где геометрия) + отрицательные тесты; только после этого обновляется [ADAPTER_REGISTRY.md](../../../ADAPTER_REGISTRY.md).
