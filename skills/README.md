# Каталог скиллов RuBIM Component Viewer

> **Статус:** legacy-инструкции для формата RuBIM Component Viewer (`library/`, `3d.json`, `library.db`) и плагина Revit. Они не являются частью канонического BGD 0.5.0 (`catalog/*.bgd.json`, JSON-first); см. `README.md`, `docs/roadmap.md` и `ADAPTER_REGISTRY.md`.

В этом каталоге собраны специализированные инструкции и инструменты для ИИ-агентов, расширяющих библиотеку оборудования и разрабатывающих BIM-плагины для САПР.

## Доступные скиллы

| Скилл | Назначение | Путь |
|---|---|---|
| `electrical-component-bundle` | Проектирование и генерация полного комплекта компонента (паспорт `meta.json`, 3D-геометрия `3d.json`, фронтальный чертёж `2d.svg`, УГО `ugo.svg`, клеммы/патрубки `connectors.json` и экспортный `*_bundle.json`) + машинная валидация | `skills/electrical-component-bundle/SKILL.md` |
| `revit-archicad-bim-plugin` | Инструкция для агента-разработчика плагинов Autodesk Revit (C# API) и Graphisoft Archicad (GDL / C++ APIDevKit): конвертация 3D/2D/УГО, маппинг координат и параметров, MEP-коннекторы и расчёт длин труб/проводов по `inwardOffsetMm` | `skills/revit-archicad-bim-plugin/SKILL.md` |

## Быстрая проверка компонента

```bash
node skills/electrical-component-bundle/scripts/validate-component.mjs "library/Реле контроля и защиты/EKF_MRVA_63A" --strict
```
