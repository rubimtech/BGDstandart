# BGD 0.4.0 — BIM Geometry Definition Specification

Каноническая система координат: **правая, Z вверх, миллиметры (`mm`) и градусы (`deg`)**.
Формат схемы: **JSON Schema Draft 2020-12** (`spec/0.4/bgd.schema.json`).

**Define once. Describe everything. Compile to the target.**

BGD `0.4.0` расширяет `0.3.0` полностью обратно-совместимыми опциональными модулями без исполнения произвольного JS/Python/`eval`/`Function`/raw HTML. Все документы `0.1.0`, `0.2.0` и `0.3.0` автоматически мигрируют в `IR v0.4.0` с сохранением `sourceSchemaVersion` и отчёта `MigrationReport`.

## Модули документа BGD 0.4.0

| Секция | Обяз. | Назначение |
|---|---|---|
| `schemaVersion` | да | `"0.4.0"` |
| `object` | да | `id`, `name`, `category`, `kind` (`part`/`assembly`/`device`), `parametricMode`, `series`, `revision`, `license`, `bimProperties` |
| `units` | да | `{ "length": "mm", "angle": "deg" }` |
| `parameters` | да | Входные (`default`, `min`, `max`, `step`, `options`, `scope`) и вычисляемые (`expression`) параметры типов `length`, `angle`, `number`, `integer`, `boolean`, `enum` с `provenance` |
| `constraints` | нет | Безопасные булевы выражения ограничений |
| `types` | нет | Конфигурируемые типоразмеры (`id`, `name`, `values`) |
| `profiles` | нет | 2D-профили с отверстиями (CCW outer / CW holes) |
| `materials` | нет | PBR-материалы (`baseColor`, `roughness`, `metallic`, `opacity`, `emissive`, `emissiveIntensity`) |
| `geometry` | да | Граф операций DAG (`box`, `cylinder`, `extrude`, `translate`, `rotate`, `linearPattern`, `subtract`, `union`, `intersect`), `outputs`, `representations` (`coarse`/`detailed`), семантический `role` |
| `connectors` | нет | MEP/электрические/механические порты (`round`/`rect`) |
| `views2d` | нет | Ортогональные векторные виды (`front`, `top`, `side`, `plan`) и `pins` |
| `symbols` | нет | Схемы УГО (`gost`/`iec`/`custom`) с `insertionPoint` и `pins` |
| `kinematics` | нет | Шарниры `revolute` и `prismatic` |
| `decals` | нет | Простые статические шильдики на 3D-гранях |
| `signals` | нет | Типизированные runtime-сигналы (`boolean`/`number`/`enum`), единицы, диапазоны, формулы производных сигналов, флаг `demo` и `provenance` |
| `behavior` | нет | Декларативный FSM: `initialState`, `states`, `transitions` (с `guard` и ограниченными `effects`), `controls`, детерминированный `telemetryTick` с явным `seed`, `scenarios` |
| `displays` | нет | Векторные 2D/3D-экраны (`rect`, `line`, `path`, `text`, `sevenSegment`, `indicator`, `bar`, `graph`, `button`) с привязкой к `signals`/состояниям |
| `flows` | нет | Совместимы с v0.3 flat и расширены до 4 уровней v0.4: `topology`, `model` (`fidelity`: `demo`/`analytic-empirical`/`external-solver`/`measured`), `field` (цветовая шкала, метрики с `provenance`), `visualization` (линии тока, шлейфы, частицы, контекст монтажа, легенда) |
| `assembly` | нет | Ссылочная сборка: `instances` с `definition: { id, revision, sha256? }`, `translationMm`, `rotationDeg`, `typeId`, `overrides`, `portBindings`, `jointId` |
| `precision` | нет | Номинальные единицы, `kernelToleranceMm`, `tessellationPolicy`, размерные/геометрические `tolerances`, аналитические `threads` |
| `assets` | нет | Контролируемые относительные URI внутри пакета с `sha256`, `mime`, `sizeBytes`, `role`, `coordinateFrame`, `license`, `provenance` |
| `provenance` | нет | Источники, хеши, способ импорта, допущения, уровень достоверности |
| `configurationUI` | нет | Нейтральная декларативная форма параметров, расчётных выходов и runtime-контролов (вкладки, секции, поля, локализация RU/EN, `visibleWhen`, `enabledWhen`, layout hints) |

## Семантические роли (`SemanticRole`)

`physical`, `mounting`, `connectorHost`, `clearance`, `fastener`, `decorative`, `label`, `display`, `effect`, `flow`, `symbolic`, `reference`.

## Безопасные выражения

Движок выражений `@bgd/core` поддерживает:
- Арифметику `+ - * / ^`, сравнения `< <= > >= == !=`, логику `&& || !`
- Функции `min`, `max`, `abs`, `round`, `floor`, `ceil`, `sqrt`, `pow`, `clamp`, `sin`, `cos`, `tan` (в градусах)
- Одиночно-кавыченные строковые литералы (`'supply'`, `'set'`) **только** в сравнениях `==` и `!=` (безопасный алфавит `[a-zA-Z0-9._ -]`, до 64 символов)
- Запрещены: `eval`, `Function`, доступ к свойствам `.`, индексация `[]`, циклы, импорты, доступ к DOM/ФС/сети, функция `if()` внутри числовых формул.
