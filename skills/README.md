# BGD Skills

Специализированные процедуры для AI-агентов и инженеров BGD. Общая инженерная политика находится в корневом [AGENTS.md](../AGENTS.md); Skills подключаются выборочно по типу задачи. Не загружай весь каталог в каждый контекст.

> **Статус legacy Skills:** инструкции в разделе Legacy RuBIM compatibility Skills относятся к формату RuBIM Component Viewer (`library/`, `3d.json`, `library.db`) и плагина Revit. Они не являются частью канонического BGD 0.5.0 (`catalog/*.bgd.json`, JSON-first); см. `README.md`, `docs/roadmap.md` и `ADAPTER_REGISTRY.md`.

## BGD-native Skills

| Skill ID | Назначение | Путь |
|---|---|---|
| `bgd-schema-authoring` | Версионирование BGD JSON, schema/Core validation, миграции и совместимость | [SKILL.md](bgd/schema-authoring/SKILL.md) |
| `bgd-component-authoring` | Создание деталей и устройств: параметры, геометрия, семантика, порты и provenance | [SKILL.md](bgd/component-authoring/SKILL.md) |
| `bgd-source-research-and-provenance` | Исследование производителей, точная фиксация источников и достоверности данных | [SKILL.md](bgd/source-research-and-provenance/SKILL.md) |
| `bgd-assembly-authoring` | Вложенные сборки, pinned dependencies, transforms, mates и BOM | [SKILL.md](bgd/assembly-authoring/SKILL.md) |
| `bgd-conformance-review` | Независимая проверка схемы, семантики, геометрии, портов и parity | [SKILL.md](quality/conformance-review/SKILL.md) |
| `bgd-security-review` | Threat model для документов, SVG, expressions, adapters, bridge и AI tools | [SKILL.md](quality/security-review/SKILL.md) |
| `bgd-cad-adapter-development` | Общий процесс разработки CAD/BIM адаптеров через Adapter SDK | [SKILL.md](adapters/adapter-development/SKILL.md) |
| `bgd-freecad-parametric-modeling` | FreeCAD/OCCT, редактируемая параметрика, точные тела и STEP/FCStd | [SKILL.md](adapters/freecad-parametric-modeling/SKILL.md) |
| `bgd-revit-family-adapter` | Нативные RFA, параметры, MEP-коннекторы и проверка внутри Revit | [SKILL.md](adapters/revit-family-adapter/SKILL.md) |
| `bgd-archicad-object-adapter` | Archicad/GDL, параметры, 2D/3D, свойства и MEP-порты | [SKILL.md](adapters/archicad-object-adapter/SKILL.md) |
| `bgd-viewer-sdk-development` | Three.js Viewer SDK, lazy loading, lifecycle, bridge и производительность | [SKILL.md](viewer/viewer-sdk-development/SKILL.md) |

## Legacy RuBIM compatibility Skills

| Skill ID | Область применения | Путь |
|---|---|---|
| `electrical-component-bundle` | Старый формат RuBIM component folder/bundle: meta.json, 3d.json, connectors.json, SVG и legacy validator | [SKILL.md](electrical-component-bundle/SKILL.md) |
| `revit-archicad-bim-plugin` | Старый импорт из RuBIM Component Viewer и legacy geometry3dJson/meta.json contract | [SKILL.md](revit-archicad-bim-plugin/SKILL.md) |

Legacy Skills сохраняют полезные отраслевые знания и применяются при импорте/миграции старых данных. Они не являются канонической спецификацией BGD и не доказывают готовность native CAD/BIM адаптера.

Быстрая проверка legacy-компонента:

```bash
node skills/electrical-component-bundle/scripts/validate-component.mjs "library/Реле контроля и защиты/EKF_MRVA_63A" --strict
```

## Routing

- Создание/изменение BGD документа: schema-authoring + component-authoring.
- Поиск характеристик оборудования: source-research-and-provenance → component-authoring.
- Сборки: assembly-authoring + conformance-review.
- Проверка результата: conformance-review; security-review при работе с недоверенными данными/исполнением.
- CAD/BIM: adapter-development + один target-specific Skill.
- Viewer/Three.js/host bridge: viewer-sdk-development.
- Legacy RuBIM import/export: соответствующий legacy Skill + schema-authoring для преобразования в BGD.

## Validation commands

Используй команды, реально объявленные в корневом `package.json`:

```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e
```

Команды запускай по необходимости и сообщай фактический результат. Ни одна инструкция сама по себе не подтверждает наличие CAD SDK, целевого приложения или прохождение conformance.

## Governance and audit

- [Skills audit and roadmap](audits/SKILLS_AUDIT_AND_ROADMAP.md)
- [Root engineering protocol](../AGENTS.md)
- [Conformance policy](../CONFORMANCE.md)
- [Adapter registry](../ADAPTER_REGISTRY.md)
- [Working roadmap](../docs/roadmap.md)
