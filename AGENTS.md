# AGENTS.md — Инструкции для ИИ-агентов проекта BGD (BIM Geometry Definition)

**BGD** — декларативная, версионируемая спецификация параметрических CAD/BIM-объектов и экосистема компиляторов (*Define once. Build natively anywhere.*).

---

## 1. Архитектура и ключевые модули

Конвейер компиляции:
`parser → schema validation (Ajv 2020-12) → semantic validation → expression/parameter resolution → canonical IR v0.3.0 (SHA-256) → adapter compilation → artifacts / diagnostics`

| Путь | Назначение |
|---|---|
| `spec/0.1/`, `spec/0.2/`, `spec/0.3/` | JSON Schema (Draft 2020-12) и спецификации формата. Актуальная версия: `spec/0.3/bgd.schema.json` и `spec/0.3/specification.md`. |
| `packages/core` (`@bgd/core`) | Чистое ядро: парсер JSON (проверка дубликатов ключей), валидация Ajv, миграция `0.1.0`/`0.2.0 → 0.3.0`, безопасный AST-вычислитель выражений, проверка графа (DAG), резолвер `resolve-extensions-03.ts`, детерминированный `IR v0.3.0` + SHA-256. **Запрещены импорты React, Next.js, Three.js, DOM, сети и SQLite.** |
| `packages/adapter-sdk` (`@bgd/adapter-sdk`) | Контракты адаптеров и отчётов сборки (`AdapterCapabilities`, `AdapterBuildReport`). |
| `packages/adapter-three` (`@bgd/adapter-three`) | Three.js + `three-bvh-csg` (`tessellated-mesh`, не BRep): геометрия в `builder.ts`, пересчёт осей в `coords.ts`, декларативные `kinematics`, `flows` (CFD) и `decals` в `effects-03.ts`. |
| `packages/editor-core` (`@bgd/editor-core`) | Независимые от UI операции редактирования, bounded Undo/Redo, безопасное удаление и атомарное переименование узлов. |
| `packages/host-bridge` (`@bgd/host-bridge`) | Протокол `postMessage` (`bgd-viewer-bridge` v1.0.0) с точным сопоставлением `origin`, проверкой `sessionId`/`instanceId`, лимитами размера/частоты и политикой `readOnly`. |
| `packages/viewer-sdk` (`@bgd/viewer-sdk`) | `BgdViewer` (вкладки `3D`, `2D Чертёж`, `УГО`, слайдеры кинематики), `BgdViewport3D` (анимация Play/Pause, WebGL), `BgdInspector`, `BgdVectorRenderer` / `BgdView2DPanel` / `BgdSymbolPanel`, `BgdLightweightJsonEditor`. |
| `catalog/` | 18 синтетических моделей (`catalog/index.json`) + 44 конвертированные RuBIM-модели BGD `0.3.0` (`catalog/legacy/`, `catalog/legacy-index.json`). |
| `lib/bgd-db.ts` и `lib/catalog-data.ts` | Нормализованное хранилище SQLite `library.db` (`bgd_categories`, `bgd_objects`, `bgd_object_connectors`, индексы, SHA-256 `content_hash`, минифицированный `document_json`) и загрузчик с проверкой актуальности. |
| `scripts/convert-library-to-bgd.mjs` | Конвертер `/library` → единый BGD `0.3.0` (`3D`, `views2d.front`, `symbols.gost`, `decals`, `kinematics`, `flows`). |
| `scripts/sync-bgd-db.mjs` | Синхронизация каталога в SQLite `library.db`, минификация JSON, `PRAGMA optimize`, `wal_checkpoint(TRUNCATE)`, `VACUUM`. |
| `tests/` | Unit-тесты (`tests/unit/`), conformance-тесты геометрии/CSG/SQLite (`tests/conformance/`), аналитические fixtures (`tests/fixtures/`). |

---

## 2. Каноническая система координат и преобразования

1. **BGD**: правая система координат, **`+Z` вверх**, длины в **миллиметрах (`mm`)**, углы в **градусах (`deg`)**.
2. **BGD → Three.js (`+Y` вверх)**: поворот на `-90°` вокруг `+X` ⇒ `(x, y, z) -> (x, z, -y)` (`det = +1`).
3. **Выражения**: `sin`/`cos`/`tan` в BGD принимают **градусы**.
4. **Коннекторы**: поле смещения захода внутрь в BGD называется **`inwardOffset`** (в старом RuBIM — `inwardOffsetMm`).
5. **RuBIM (`3d.json`) → BGD при конвертации**: отображение `(rx, -ry, H/2 - rz)` с линейной частью `M = diag(1, -1, -1)` (`det = +1`). Для `extrudeProfile` обязательно сначала отражать 2D-контур (`toShapeXY`: `[-u, v]` для `x`, `[u, -v]` для `y`, сохранять CCW для внешнего контура и CW для отверстий), а затем применять точные повороты:
   - `axis === 'x'` или не задан: `Ry(+90°), Rx(180°)`
   - `axis === 'y'`: `Rx(+90°)`
   - `axis === 'z'`: `Rx(180°)`

---

## 3. Как ИИ-агенту описывать новый объект в BGD 0.3.0

1. Ставь `"schemaVersion": "0.3.0"`, `"units": { "length": "mm", "angle": "deg" }`.
2. Все размеры, сдвиги и зависимости задавай через `parameters` и безопасные выражения (без хардкода геометрии в React/UI).
3. Используй `geometry.representations.coarse` / `detailed` при наличии упрощённого габаритного представления.
4. Для чертежей и схем добавляй `views2d` (`front`, `top`, `side`, `plan`) и `symbols` (`gost` / `iec` / `custom`) исключительно через типизированные примитивы: `line`, `rect`, `circle`, `ellipse`, `polygon`, `polyline`, `path`, `text` + `pins`.
5. Для подвижных узлов добавляй `kinematics` (`revolute` / `prismatic`) со ссылками на реальные ID узлов в `nodeIds`, ненулевым `axis` и `min <= max`.
6. Для струй и потоков добавляй `flows` (`jet`, `intake`, `pipe_flow`), для плоских подписей и дисплеев на 3D-гранях — `decals`.
7. После изменения моделей в `/catalog` обязательно прогоняй `node scripts/sync-bgd-db.mjs` и `npm test`.

---

## 4. Маршруты приложения

- `/` — Standalone BGD Viewer (каталог из 62 объектов, фильтры `Синт./RuBIM` и `v0.1/v0.2/v0.3`, `?id=...`).
- `/playground` — Format Playground (редактор BGD, DAG, параметры, типы, материалы, коннекторы, Undo/Redo, JSON-черновик, Evaluated IR, диагностика и изолированные негативные fixtures).
- `/embed` — компактный встраиваемый экземпляр для iframe-хоста (`postMessage`).
- `/integration-demo` — симулятор внешнего хоста/агента с проверками безопасности моста.

---

## 5. Команды работы и проверки

```bash
# Конвертация старой библиотеки /library и синхронизация SQLite
node scripts/convert-library-to-bgd.mjs
node scripts/sync-bgd-db.mjs

# Проверки перед сдачей изменений
npm test            # Vitest (core, conformance, editor-core, host-bridge, boundaries)
npm run typecheck   # tsc --noEmit
npm run lint        # ESLint
npm run build       # Next.js production build
```

---

## 6. Неприкосновенные инварианты

- **Изоляция `@bgd/core` и `@bgd/editor-core`**: никаких импортов React, Next.js, Three.js, DOM, `node:sqlite`, сети или файловой системы.
- **Безопасность данных BGD**: запрещены `eval`, `new Function`, shell-выполнение, произвольные URL/пути и сырой HTML/SVG. В `views2d`/`symbols` — только типизированные примитивы, `path.d` строго по белому списку `^[MmLlHhVvCcSsQqTtAaZz0-9eE.,+\-\s]+$`, рендер в React JSX без `dangerouslySetInnerHTML`.
- **SQLite**: только параметризованные запросы (`?`), без конкатенации пользовательского ввода в SQL.
- **Честность возможностей**: всегда отличать `tessellated-mesh` (Three.js) от BRep и нативной параметрической истории САПР. Не объявлять STEP/FreeCAD/Revit/Archicad реализованными без реального адаптера и проверки.
- **Fixtures**: не смешивать невалидные тестовые fixtures с обычным каталогом `catalog/index.json` или `catalog/legacy-index.json`.
- **Сборка и React/Next**: не использовать `next/font/google` в `app/layout.tsx`; избегать синхронного `setState` внутри `useEffect` (правило `react-hooks/set-state-in-effect`).
- **UI**: светлая инженерная CAD-палитра, без `backdrop-blur` поверх WebGL, без телеметрии и фиктивных статусов в интерфейсе.
