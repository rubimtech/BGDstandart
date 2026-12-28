# BGD — BIM Geometry Definition (v0.3.0)

Открыто проектируемая, версионируемая декларативная спецификация параметрических CAD/BIM-объектов и интерактивный просмотрщик (*Define once. Build natively anywhere.*).

**BGD 0.3.0** объединяет в одном самодостаточном JSON-документе (без исполняемого кода, `eval`, JS-скриптов и сырого HTML) параметрическую 3D-геометрию, материалы, уровни детализации (`coarse`/`detailed`), инженерные коннекторы, ортогональные 2D-чертежи, схемы УГО ГОСТ/IEC, кинематику, потоки/CFD и плоские шильдики/дисплеи.

---

## Возможности и страницы

| Маршрут | Назначение |
|---|---|
| `/` | **BGD Viewer** — каталог из 62 объектов (18 синтетических + 44 сконвертированных из библиотеки RuBIM), фильтрация по источнику (`Синт.` / `RuBIM`) и версии схемы (`v0.1` / `v0.2` / `v0.3`), единый рендер вкладок `3D`, `2D Чертёж`, `УГО`, Play/Pause анимации и слайдеры кинематики |
| `/playground` | **Format Playground** — редактирование документов, графа операций (DAG), параметров, типоразмеров, материалов, коннекторов, Undo/Redo, JSON-редактор, просмотр Evaluated IR и диагностики |
| `/embed` | **Embeddable Viewer** — компактный режим для встраивания с `postMessage`-мостом `bgd-viewer-bridge` |
| `/integration-demo` | **Host Demo** — симулятор внешнего хоста / ИИ-агента с проверками безопасности и `expectedRevision` |

---

## Быстрый старт

```bash
npm install
npm run dev
```

Приложение запускается на порту `3000`.

### Конвертация библиотеки и синхронизация SQLite

```bash
node scripts/convert-library-to-bgd.mjs   # Конвертация 44 моделей RuBIM (/library) -> catalog/legacy/*.bgd.json (BGD 0.3.0)
node scripts/sync-bgd-db.mjs              # Нормализация, синхронизация и VACUUM/оптимизация SQLite library.db
```

---

## Проверки и сборка

```bash
npm test            # Vitest: 5 файлов, 36 тестов (core, CSG conformance, editor-core, host-bridge, boundaries)
npm run typecheck   # Строгая проверка типов TypeScript (tsc --noEmit)
npm run lint        # ESLint
npm run build       # Production-сборка Next.js
```

---

## Архитектура и пакеты

```text
parser → schema validation (Ajv 2020-12) → semantic validation
       → expression/parameter resolution → canonical IR (v0.3.0, SHA-256)
       → adapter compilation (Three.js + three-bvh-csg) → artifacts / diagnostics
```

- **`packages/core` (`@bgd/core`)** — чистое ядро без зависимостей от React, Three.js, DOM, сети и SQLite. Включает схемы `0.1.0` / `0.2.0` / `0.3.0`, миграцию в `IR v0.3.0`, безопасный AST-вычислитель выражений, проверку графа зависимостей и валидацию секций `views2d`, `symbols`, `kinematics`, `flows`, `decals`.
- **`packages/adapter-sdk` (`@bgd/adapter-sdk`)** — контракт подключаемых адаптеров, описания возможностей (capabilities) и отчёты сборки.
- **`packages/adapter-three` (`@bgd/adapter-three`)** — рендерер Three.js с реальным CSG (`three-bvh-csg`), контроллерами кинематики, генерацией текстур для `decals` и детерминированной системой частиц `flows`.
- **`packages/editor-core` (`@bgd/editor-core`)** — чистая модель редактирования и истории (Undo/Redo).
- **`packages/host-bridge` (`@bgd/host-bridge`)** — типизированный `postMessage`-мост для встраиваемого режима.
- **`packages/viewer-sdk` (`@bgd/viewer-sdk`)** — UI-вьювер (`BgdViewer`, `BgdViewport3D`, `BgdInspector`, векторный рендерер `BgdVectorRenderer` / `BgdView2DPanel` / `BgdSymbolPanel`).

---

## Спецификация BGD 0.3.0

Каноническая система координат: **правая, Z вверх, миллиметры (`mm`) и градусы (`deg`)**.

| Раздел | Назначение |
|---|---|
| `schemaVersion` | `"0.3.0"` (автоматическая миграция с `0.1.0` и `0.2.0` с сохранением `sourceSchemaVersion`) |
| `object` | Идентификатор, название, категория, описание, `bimProperties` |
| `units` | `{ "length": "mm", "angle": "deg" }` |
| `parameters` / `constraints` / `types` | Входные и расчётные параметры, ограничения, типоразмеры |
| `profiles` / `materials` | 2D-профили с отверстиями и PBR-материалы |
| `geometry` | Граф операций (`box`, `cylinder`, `extrude`, `translate`, `rotate`, `linearPattern`, `union`, `subtract`, `intersect`) и `representations` (`coarse` / `detailed`) |
| `connectors` | Инженерные порты (`round` / `rect`, `origin`, `direction`, `up`, `inwardOffset`) |
| `views2d` | Ортогональные виды (`front`, `top`, `side`, `plan`) из типизированных векторных примитивов и `pins` |
| `symbols` | Схемы УГО (`gost` / `iec` / `custom`) с `insertionPoint` и `pins` |
| `kinematics` | Шарниры `revolute` и `prismatic`, привязанные к `nodeIds`, с пределами, `parameter`, `autoAnimate`, `periodSec`, `easing` |
| `flows` | Декларативные потоки и струи (`jet`, `intake`, `pipe_flow`) для CFD-превью |
| `decals` | Плоские шильдики, экраны и подписи на 3D-гранях |

### Минимальный пример документа BGD 0.3.0

```json
{
  "schemaVersion": "0.3.0",
  "object": {
    "id": "demo-valve",
    "name": "Демонстрационный кран",
    "category": "bgd.plumbing"
  },
  "units": { "length": "mm", "angle": "deg" },
  "parameters": {
    "W": { "type": "length", "default": 60, "min": 20, "max": 200 }
  },
  "geometry": {
    "nodes": [
      { "id": "body", "op": "box", "width": "W", "depth": 40, "height": 50 }
    ],
    "outputs": ["body"]
  },
  "views2d": {
    "front": {
      "widthMm": 60,
      "heightMm": 50,
      "viewBox": [0, 0, 60, 50],
      "primitives": [
        { "kind": "rect", "x": 0, "y": 0, "width": 60, "height": 50, "stroke": "#0f172a", "fill": "#f8fafc" }
      ]
    }
  },
  "kinematics": [
    {
      "id": "turn",
      "kind": "revolute",
      "nodeIds": ["body"],
      "pivot": [0, 0, 25],
      "axis": [0, 0, 1],
      "minDeg": 0,
      "maxDeg": 90,
      "defaultDeg": 0,
      "autoAnimate": true
    }
  ]
}
```

Подробное описание и JSON Schema: `spec/0.3/specification.md` и `spec/0.3/bgd.schema.json`.

---

## Хранение в SQLite (`library.db`)

Каталог хранится в нормализованных таблицах SQLite (`bgd_categories`, `bgd_objects`, `bgd_object_connectors`) с индексами, SHA-256 хэшами содержимого и минифицированным JSON.

Текущее состояние базы после конвертации и оптимизации:
- **62 объекта** (18 синтетических + 44 RuBIM в BGD `0.3.0`)
- **10 категорий**, **324 коннектора**
- **Секции BGD 0.3.0 в конвертированных моделях**: `views2d=44`, `symbols=44`, `decals=31`, `kinematics=7`, `flows=2`
- Размер файла: ~6,02 МБ (`freelist=0`, `WAL=0`)

---

## Безопасность

- В документах BGD запрещены `eval`, `Function`, `exec`, импорты, доступ к ФС/сети и исполняемый JS.
- Векторные виды `views2d` и `symbols` хранятся исключительно как типизированные примитивы (`line`, `rect`, `circle`, `ellipse`, `polygon`, `polyline`, `path`, `text`) и рендерятся через React JSX без `dangerouslySetInnerHTML`.
- При конвертации из SVG удаляются `<script>`, `<style>`, `<foreignObject>`, `<filter>`, `<clipPath>`, `<mask>`, небезопасные `url(...)`; атрибут `path.d` ограничен белым списком команд SVG (`^[MmLlHhVvCcSsQqTtAaZz0-9eE.,+\-\s]+$`).
- Все запросы к SQLite используют параметризованные подготовленные выражения (`?`).

---

## Статус возможностей и ограничения

- **Реализовано и протестировано**: `@bgd/core` (0.1.0 / 0.2.0 / 0.3.0), `@bgd/adapter-three` (`three-bvh-csg`), `@bgd/viewer-sdk` (3D + 2D + УГО + анимация + слайдеры кинематики), `@bgd/editor-core`, `@bgd/host-bridge`, хранилище SQLite `library.db`, 18 синтетических + 44 конвертированных RuBIM-модели, 36 автотестов Vitest.
- **Честные ограничения**: адаптер Three.js строит **тесселированную сетку (mesh)**, а не твердотельное BRep-тело и не нативную историю операций САПР. Нативные экспортёры и верификация в STEP / FreeCAD / Revit / Archicad относятся к следующим этапам дорожной карты.

---

## Документация

- Спецификации и схемы: `spec/0.1/`, `spec/0.2/`, `spec/0.3/`
- Архитектура и решения: `docs/architecture.md`, `docs/geometry-conventions.md`, `docs/editor-contract.md`, `docs/capability-matrix.md`, `docs/roadmap.md`, `docs/adr/`
- Отчёты этапов: `reports/STAGE_01_REPORT.md`, `reports/STAGE_02_REPORT.md`, `reports/ENVIRONMENT.md`
- Контракт адаптеров: `adapters/README.md`
