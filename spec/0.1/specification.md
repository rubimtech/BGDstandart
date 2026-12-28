# BGD Specification 0.1.0

Стабильная базовая версия схемы для Stage 01 (Viewer-first).

## Система координат и единицы

- Правая система координат, **`+Z` вверх**.
- Длины: миллиметры (`mm`). Углы: градусы (`deg`).

## Основные секции

- `schemaVersion`: `"0.1.0"`
- `object`: `{ id, name, category, description?, bimProperties? }`
- `units`: `{ length: "mm", angle: "deg" }`
- `parameters`: словарь параметров (`length`, `angle`, `number`) с `default`/`min`/`max` или вычисляемым `expression`
- `types`: массив типоразмеров `{ id, name?, values }`
- `geometry`: `{ nodes, outputs }`
- `connectors`: массив круглых (`round`) портов `{ id, domain, shape: "round", diameter, origin, direction, inwardOffsetMm? }`

## Операции 0.1.0

- `box` (`width`, `depth`, `height`) — центрирован по X/Y, основание на `z = 0`.
- `cylinder` (`radius`, `height`, `radialSegments?`) — ось `+Z`, основание на `z = 0`.
- `translate` (`source`, `offset: [dx, dy, dz]`).
- `subtract` (`target`, `tool`).
- `union` (`target`, `tool`).

## Совместимость

Документы `0.1.0` детерминированно мигрируют в канонический IR версии `0.2.0` внутри `@bgd/core` с заполнением `MigrationReport` и сохранением `sourceSchemaVersion: "0.1.0"`.
