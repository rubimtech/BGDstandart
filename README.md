# BGD — BIM Geometry Definition (v0.4.0)

Открыто проектируемый, независимый от CAD/BIM/3D-систем декларативный стандарт описания цифровых объектов для разработчиков, CAD/BIM-инструментов и AI-агентов.

**Define once. Describe everything. Compile to the target.**

**BGD 0.4.0** (JSON Schema Draft 2020-12) объединяет геометрию, параметрику, сборки, PBR-материалы, 2D-виды, УГО, коннекторы, кинематику, типизированные сигналы (`signals`), декларативное поведение/FSM (`behavior`), векторные 2D/3D-дисплеи (`displays`), 4-уровневые потоки (`flows`), точность/допуски/резьбы (`precision`), контролируемые ассеты (`assets`), происхождение (`provenance`) и декларативный интерфейс конфигурирования (`configurationUI`).

## Маршруты приложения

| Маршрут | Назначение |
|---|---|
| `/` | **BGD Catalog Viewer (JSON-first · Lazy)** — холодный старт грузит только `catalog/root.index.json` (~3 КБ); ветви, поиск и объекты (включая граф зависимостей сборок с дедупликацией) подгружаются лениво |
| `/playground` | **Format Playground + Form Designer** — редактирование DAG/параметров/JSON, Undo/Redo, Evaluated IR, диагностика и лениво подключаемый `Form Designer` для `configurationUI` |
| `/compare` | **Original vs BGD 0.4.0** — сравнение бок о бок с read-only legacy-референсом (`library/`), фиксированное время `t` и отчёт отличий |
| `/embed` | **Embeddable Viewer** — компактный встраиваемый режим с типизированным `postMessage`-мостом (без `Form Designer` и JSON-редактора) |
| `/integration-demo` | **Host Demo** — симулятор внешнего хоста / AI-агента с проверками `origin`, `sessionId`, `readOnly` и `expectedRevision` |

## Быстрый старт и команды

```bash
npm install --legacy-peer-deps
npm run dev                  # dev-сервер на порту 3000

node scripts/audit-legacy-inventory.mjs    # инвентаризация 44 legacy-компонентов (SHA-256 + матрица потерь)
node scripts/upgrade-legacy-to-040.mjs     # идемпотентное обогащение legacy -> BGD 0.4.0
node scripts/generate-catalog-index.mjs    # детерминированная генерация root/branch/search индексов и манифестов

npm run typecheck            # TypeScript strict (tsc --noEmit)
npm run lint                 # ESLint
npm test                     # Vitest (unit, behavior, lazy-assembly, profiles/UI, CSG conformance, boundaries)
npm run build                # Production-сборка Next.js
npm run test:e2e             # Браузерный E2E (Playwright Core + локальный Chromium/Chrome)
```

## Архитектура пакетов

- **`@bgd/core`** — чистое ядро без React/Three/DOM/SQL/fs/сети: схемы `0.1.0–0.4.0`, миграции в `IR v0.4.0`, безопасный AST-вычислитель (без `eval`/`Function`), `BgdBehaviorRuntime` (детерминированный Mulberry32 PRNG), валидация `displays`/`flows`/`assembly`/`precision`/`assets`/`configurationUI`, `applyBgdPatch`, контракты `CatalogRepository` / `DocumentRepository` / `AssetResolver` и `resolveAssemblyGraph`.
- **`@bgd/adapter-sdk`** — возможности адаптеров, non-destructive `compileTargetProfile` (10 целевых профилей) и контракт Importer SDK (`source → extraction → BGD draft → AI enrichment → validation`).
- **`@bgd/adapter-three`** — Three.js + `three-bvh-csg`, общие рендереры `display-renderer.ts` (7-сегментные индикаторы, графики, кнопки с hit-test), `flow-renderer-04.ts` (линии тока Коанда/веер/вертикально/вытяжка, объёмные шлейфы, частицы, вырезы потолок/стена), сборщик ссылочных сборок с повторным использованием геометрии.
- **`@bgd/editor-core`** — модель редактирования, Undo/Redo, `upsertConfigurationUI`.
- **`@bgd/host-bridge`** — `postMessage`-мост v1.0.0 с расширением для runtime-событий и патчей.
- **`@bgd/viewer-sdk`** — `BgdViewer`, `BgdViewport3D`, `BgdInspector`, `BgdConfigForm` (без `Form Designer`), `BgdVectorRenderer`.

## Источник истины

До прохождения *standard-readiness gate* единственным авторитетным источником каталога являются версионируемые JSON-документы в `catalog/` (66 объектов: 18 синтетических, 44 RuBIM legacy в `0.4.0`, 3 точные механические детали и 1 ссылочная сборка). `library.db` сохраняется только как read-only legacy-резерв и **не требуется** для запуска Viewer/Playground/Embed/тестов.

## Честные ограничения

- Web-адаптер строит тесселированную сетку (`tessellated-mesh`), а не BRep.
- Демо-поведение реле (`EKF_MRVA_63A`) и эмпирическая модель струи (`RUBIM_VENT_SLOT_DIFFUSER_KSD`) явно маркируются (`demo` / `analytic-empirical`), не заменяют сертифицированную автоматику или 3D CFD-солвер.
- Нативные проверки FreeCAD/CadQuery/Revit/Archicad не выполнялись локально (`blocked` — соответствующие SDK/бинарники отсутствуют) и относятся к Stages 04–05.

## Документация

- Спецификации и примеры: `spec/0.1/`, `spec/0.2/`, `spec/0.3/`, `spec/0.4/` (`spec/0.4/examples/`)
- ADR: `docs/adr/ADR-001..004`
- Архитектура, возможности и импорт: `docs/architecture.md`, `docs/capability-matrix.md`, `docs/roadmap.md`, `docs/importer-sdk.md`, `docs/legacy-loss-matrix.md`
- Отчёты: `reports/STAGE_01_REPORT.md`, `reports/STAGE_02_REPORT.md`, `reports/STAGE_02_5_REPORT.md`
