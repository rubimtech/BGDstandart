# Каталог Skills для BGD / RuBIM Component Viewer

В каталоге находятся специализированные инструкции для ИИ-агентов. Текущие два прикладных Skills описывают legacy-процессы RuBIM Component Viewer; они полезны для совместимости и переноса знаний, но не являются полным набором инструкций для BGD 0.5.0. Актуальный аудит и план развития: [SKILLS_AUDIT_AND_ROADMAP.md](audits/SKILLS_AUDIT_AND_ROADMAP.md).

## Доступные скиллы

| Скилл | Назначение | Путь |
|---|---|---|
| `electrical-component-bundle` | Проектирование и генерация полного комплекта компонента (паспорт `meta.json`, 3D-геометрия `3d.json`, фронтальный чертёж `2d.svg`, УГО `ugo.svg`, клеммы/патрубки `connectors.json` и экспортный `*_bundle.json`) + машинная валидация | `skills/electrical-component-bundle/SKILL.md` |
| `revit-archicad-bim-plugin` | Инструкция для агента-разработчика плагинов Autodesk Revit (C# API) и Graphisoft Archicad (GDL / C++ APIDevKit): конвертация 3D/2D/УГО, маппинг координат и параметров, MEP-коннекторы и расчёт длин труб/проводов по `inwardOffsetMm` | `skills/revit-archicad-bim-plugin/SKILL.md` |

## Статус и область применения

- `electrical-component-bundle` — legacy-валидатор формата RuBIM component folder / bundle. Он не заменяет JSON Schema и semantic validation BGD.
- `revit-archicad-bim-plugin` — legacy-руководство по импорту из RuBIM Component Viewer. Профили BGD Revit и Archicad пока имеют статус `contract-only`; наличие инструкции не означает готовность native adapter.
- Новые BGD-native Skills вводятся по приоритетам из аудита после проверки примеров и команд.

## Быстрая проверка legacy-компонента

```bash
node skills/electrical-component-bundle/scripts/validate-component.mjs "library/Реле контроля и защиты/EKF_MRVA_63A" --strict
```
