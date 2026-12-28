# BGD — BIM Geometry Definition (v0.5.0 · Stage 02.6)

Открыто проектируемый, независимый от CAD/BIM/3D-систем декларативный стандарт описания цифровых объектов для разработчиков, CAD/BIM-инструментов и AI-агентов.

**Define once. Describe everything. Compile to the target.**

**BGD 0.5.0** (JSON Schema Draft 2020-12) объединяет параметрическую геометрию (`contour`, `revolve`, `sweep`, `loft`, `circularPattern`, `chamfer`, `fillet`, `helix`, `when`, `anchors`, `sketchConstraints`), вложенные ссылочные сборки (`mates`, config-aware BOM, `portBindings`), PBR-материалы, 2D-виды, УГО, коннекторы, кинематику, типизированные сигналы (`signals`), декларативное поведение/FSM (`behavior`), векторные 2D/3D-дисплеи (`displays`), 4-уровневые потоки (`flows`), точность/допуски/резьбы (`precision`), контролируемые ассеты (`assets`), происхождение (`provenance`) и декларативный интерфейс конфигурирования (`configurationUI`).

## Маршруты приложения

| Маршрут | Назначение |
|---|---|
| `/` | **BGD Catalog Viewer (JSON-first · Lazy)** — холодный старт грузит только `catalog/root.index.json` (~3 КБ); 69 объектов / 11 категорий подгружаются лениво |
| `/playground` | **Format Playground + Form Designer** — DAG/параметры/JSON, Undo/Redo, Evaluated IR, диагностика и лениво подключаемый `BgdFormDesigner` (вкладки, группы, DnD + клавиатура, RU/EN, проекция профилей, local draft, round-trip) |
| `/compare` | **Legacy vs BGD Compare** — 44-объектный allowlist, синхронизация орбитальной камеры (мм ↔ см), `t=0/1/5s`, вкладки `3D/2D/УГО/Порты`, сценарии и честный индикатор часов legacy |
| `/embed` | **Embeddable Viewer** — компактный встраиваемый режим с типизированным `postMessage`-мостом (без `Form Designer` и JSON-редактора) |
| `/integration-demo` | **Host Demo** — симулятор внешнего хоста / AI-агента с проверками `origin`, `sessionId`, `readOnly` и `expectedRevision` |

## Быстрый старт и команды

`.npmrc` фиксирует `legacy-peer-deps=true` для воспроизводимого `npm ci`.

```bash
npm ci
npm run verify               # typecheck + lint + test (JSON-first) + build + test:e2e
npm run test:compat-sqlite   # необязательная проверка совместимости с read-only library.db

node scripts/upgrade-legacy-to-040.mjs      # идемпотентный генератор 44 legacy моделей (10 процедурных в 0.5.0)
node scripts/generate-catalog-index.mjs     # детерминированная генерация root/branch/search индексов
node scripts/evaluate-parity.mjs            # объективная 7-подсистемная матрица parity (правило A02)
node scripts/cad-conformance-contract.mjs   # контракт FreeCAD/OCCT (status: blocked без локального ядра)
node scripts/benchmark-catalog-and-memory.mjs # бенчмарки 1k/10k/50k, 50-цикловый heap и идемпотентность
```

## Источник истины

Авторитетный источник каталога — версионируемые JSON-документы в `catalog/` (69 объектов / 11 категорий: 18 синтетических, 44 RuBIM legacy [34 × `0.4.0` + 10 процедурных `0.5.0`], 5 механических `0.5.0` деталей + 2 вложенные сборки). Основной конвейер, сборка, `vitest` и `test:e2e` **не зависят от `library.db`**.

## Честные ограничения

- Web-адаптер строит тесселированную сетку (`tessellated-mesh`), а не точный BRep (`chamfer`/`fillet` дают диагностику `MESH_FEATURE_FALLBACK`).
- Exact cross-kernel BRep-проверка FreeCAD/OCCT/CadQuery имеет статус `blocked` (FreeCAD/Python отсутствуют локально; см. `reports/cad-conformance-status.json`).
- Из 11 целевых профилей только `web/full` и `web/compact` имеют статус `verified-runtime`; остальные (`revit/family`, `archicad/object`, `renga/object`, `freecad/mechanical`, `sketchup/model`, `gltf/mesh`, `step/brep`, `ifc/bim`, `blender/mesh`) — `contract-only`.
- Удалённый запуск GitHub Actions (`.github/workflows/ci.yml`) ещё не выполнялся (push запрещён до независимого аудита).

## Документация и отчёты

- Спецификации: `spec/0.1–0.5/` (`spec/0.5/bgd.schema.json`, `spec/0.5/specification.md`)
- ADR: `docs/adr/ADR-001..007`
- Матрицы: `docs/capability-matrix.md`, `docs/legacy-loss-matrix.md`, `docs/roadmap.md`, `docs/architecture.md`
- Отчёты Stage 02.6: `reports/STAGE_02_6_REPORT.md`, `reports/STAGE_02_6_GATE.md`, `reports/stage-02-6-conformance.json`, `reports/stage-02-6-benchmarks.json`, `reports/stage-02-6-e2e.json`
