# RuBIM Component Viewer — Руководство для разработчиков плагинов (Revit / Archicad)

> **Статус:** legacy-руководство для формата RuBIM Component Viewer (`library/`, `3d.json`, `library.db`). Нативные BGD-адаптеры BIM-платформ — Stage 05 и пока не реализованы (см. `docs/roadmap.md`, `ADAPTER_REGISTRY.md`).

Основная инструкция и скилл для ИИ-агента, разрабатывающего плагины для **Autodesk Revit** и **Graphisoft Archicad**, находятся в каталоге скиллов:

- **Скилл и спецификация интеграции:** [`skills/revit-archicad-bim-plugin/SKILL.md`](skills/revit-archicad-bim-plugin/SKILL.md)
- **Примеры кода (C# Revit API, GDL, пересчёт координат, расчёт длин с `inwardOffsetMm`):** [`skills/revit-archicad-bim-plugin/references/revit-archicad-geometry-and-parameters.md`](skills/revit-archicad-bim-plugin/references/revit-archicad-geometry-and-parameters.md)
- **Спецификация создания новых компонентов каталога (3D + 2D + УГО + коннекторы):** [`skills/electrical-component-bundle/SKILL.md`](skills/electrical-component-bundle/SKILL.md)

## Краткая архитектура обмена данными

1. **API / БД**: Плагин забирает компоненты из `GET /api/library`, `GET /api/library/export?format=json|component&id=...` или напрямую из SQLite `library.db` / папки `/library/<Категория>/<CODE>/`.
2. **Единицы и оси RuBIM (`din_center_x_back_y_center_z`)**: размеры в `мм`, `X` слева направо, `Y` от задней плоскости вперёд, `Z` сверху (`-H/2`) вниз (`+H/2`).
3. **Ориентация в BIM**:
   - Электрика щита (`domain: "electrical"`, `dinRail: true`): инверсия `-Z_rubim -> +Z_bim`, `Y_rubim -> Y_bim`.
   - Трубопроводная арматура (`domain: "hydraulic"`): центр оси трубы `(pipeAxisYMm, pipeAxisZMm)` совмещается с осью магистрали `Z = 0` в плане этажа.
4. **Точная длина подключаемых труб и проводов**: используется поле `inwardOffsetMm` каждого коннектора (`L_cut = L_model + inwardOffsetMm_A + inwardOffsetMm_B`).
