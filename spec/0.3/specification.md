# BGD 0.3.0 — Единая декларативная спецификация BIM-объекта

**BGD 0.3.0** — самодостаточный декларативный формат описания инженерного и архитектурного объекта (без исполняемого кода, JS, `eval`, HTML-вставок или внешних URL). Один BGD-документ содержит всё необходимое для параметрической 3D-геометрии, 2D-чертежей, УГО ГОСТ/IEC, кинематики, потоков и маркировки.

## Разделы документа

| Раздел | Назначение | Обязательность |
|---|---|---|
| `schemaVersion` | `"0.3.0"` | Да |
| `object` | `id`, `name`, `category`, `description`, `bimProperties` | Да |
| `units` | `{ "length": "mm", "angle": "deg" }` | Да |
| `parameters` | Параметры (`length`, `angle`, `number`, `integer`, `boolean`) и вычисляемые выражения | Да |
| `constraints` | Булевы правила проверки параметров | Нет |
| `types` | Типоразмеры (пресеты значений параметров) | Нет |
| `profiles` | 2D-профили (`rect`, `circle`, `polygon`) с отверстиями | Нет |
| `materials` | PBR-материалы (`baseColor`, `roughness`, `metallic`, `opacity`) | Нет |
| `geometry` | Граф операций (`box`, `cylinder`, `extrude`, `translate`, `rotate`, `linearPattern`, `union`, `subtract`, `intersect`) и `representations` (`coarse`/`detailed`) | Да |
| `connectors` | Инженерные порты (`round`/`rect`, `origin`, `direction`, `up`, `inwardOffset`) | Нет |
| `views2d` | Ортогональные виды (`front`, `top`, `side`, `plan`) из безопасных 2D-примитивов и `pins` | Нет |
| `symbols` | УГО (`gost` / `iec` / `custom`) из тех же 2D-примитивов, `insertionPoint` и `pins` | Нет |
| `kinematics` | Шарниры `revolute` и `prismatic`, привязанные к `nodeIds`, с пределами, `parameter`, `autoAnimate`, `periodSec`, `easing` | Нет |
| `flows` | Декларативные потоки/струи (`jet`, `intake`, `pipe_flow`) для CFD-визуализации | Нет |
| `decals` | Плоские шильдики, экраны и подписи на 3D-гранях вместо JS `faceLabel` | Нет |
| `extensions` | Явно изолированные расширения (например, `rubim.legacy`) | Нет |

## Безопасность

- В `views2d` и `symbols` допускаются только типизированные примитивы (`line`, `rect`, `circle`, `ellipse`, `polygon`, `polyline`, `path`, `text`).
- Атрибут `path.d` ограничен безопасным набором команд SVG-пути (`M/L/H/V/C/S/Q/T/A/Z` и числа).
- Анимация в `kinematics` и потоки в `flows` описываются только данными (оси, углы, ходы, расходы, периоды) — никакого встроенного JavaScript.

## Миграция

- Документы `0.1.0` и `0.2.0` автоматически нормализуются в `IR v0.3.0` с сохранением `sourceSchemaVersion` и пустых/отсутствующих разделов без потери данных.
