# BGD Specification 0.2.0

Расширенная версия схемы для Stage 02 (Format Playground & Canonical IR).

## Новые возможности относительно 0.1.0

- **Типы параметров**: добавлены `integer` и `boolean`, плюс UI-метаданные `label`, `description`, `group`, `order`, `displayUnit`.
- **Ограничения (`constraints`)**: булевы инварианты параметров с понятным сообщением об ошибке (`CONSTRAINT_VIOLATED`).
- **2D-профили (`profiles`)**: `rect`, `circle`, `polygon` с опциональными вырезами (`holes`). Автоматическая нормализация обхода (внешний контур CCW, отверстия CW), проверка вырожденных рёбер, нулевой площади, самопересечений и выхода отверстия за границу контура.
- **Материалы (`materials`)**: `{ label, baseColor, roughness, metallic, opacity? }`.
- **Представления (`geometry.representations`)**: именованные списки выходных узлов `coarse` и `detailed`.
- **Прямоугольные коннекторы (`shape: "rect"`)**: `{ width, height, origin, direction, up, inwardOffsetMm? }` с обязательной проверкой ортогональности `up ⟂ direction`.

## Операции 0.2.0

В дополнение к `box`, `cylinder`, `translate`, `subtract`, `union`:
- `extrude` (`profile`, `height`, `curveSegments?`) — выдавливание профиля из плоскости XY вдоль `+Z` от `0` до `height`.
- `rotate` (`source`, `axis: [ax, ay, az]`, `angle` в градусах, `pivot?: [px, py, pz]`). Нулевая ось запрещена (`ZERO_ROTATION_AXIS`).
- `linearPattern` (`source`, `count`, `step: [sx, sy, sz]`). Лимит `count <= 32` (`PATTERN_LIMIT_EXCEEDED`).
- `intersect` (`target`, `tool`) — булево пересечение.

## Ограниченный язык выражений

Поддерживаются числа, булевы литералы, имена параметров, `+ - * / ^`, сравнения, `&&`, `||`, `!`, скобки и функции `min`, `max`, `abs`, `round`, `floor`, `ceil`, `sqrt`, `sin`, `cos`, `tan` (аргументы тригонометрии — **в градусах**). Запрещены `eval`, `Function`, `process`, `globalThis`, `import`, `require`, `constructor` и доступ к свойствам.
