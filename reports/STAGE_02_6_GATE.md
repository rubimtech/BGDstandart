# Stage 02.6 Standard-Readiness Gate Verdict

## Вердикт: **`CONDITIONAL`**

Базовый профиль стандарта **BGD 0.5.0** для web-рендеринга, JSON-first каталога, декларативных сборок, поведения/дисплеев/потоков, UI-форм и контрактов адаптеров **полностью готов к утверждению владельцем**, но общий статус gate — **`conditional`** (не `pass`), по двум явно задокументированным внешним причинам:

1. **Exact BRep / cross-kernel conformance (`blocked`):** FreeCAD / Python / CadQuery / build123d отсутствуют в локальной среде. Проверена только web tessellated-mesh модель (`@bgd/adapter-three`). Никаких заявлений о нативной BRep-точности не делается до Stage 04.
2. **Remote GitHub Actions CI (`failure`):** файл `.github/workflows/ci.yml` создан и соответствует локальным проверкам, но удалённые запуски [52301225708](https://github.com/rubimtech/BGDstandart/actions/runs/52301225708) и [52333340690](https://github.com/rubimtech/BGDstandart/actions/runs/52333340690) завершились `failure`; точная причина требует диагностики. Gate не повышен.

## Поддерживаемый базовый профиль (готовый к утверждению владельцем)

- **Спецификация:** JSON Schema Draft 2020-12 (`spec/0.1–0.5/`), канонические единицы (`Z` вверх, мм, градусы), детерминированный `IR v0.5.0` + SHA-256.
- **Ядро (`@bgd/core`):** чистое ядро без React/Three/DOM/SQL/fs/сети/`eval`, безопасные выражения включая `select()`, миграции `0.1–0.4 → 0.5.0`, DAG + `when` guards, `anchors`, `sketchConstraints`, `signals`/`behavior`/`displays`/`flows`, `mates`, config-aware BOM, `portBindings`, `applyBgdPatch`.
- **Геометрия (web mesh subset):** `box`, `cylinder`, `extrude`, `translate`, `rotate`, `linearPattern`, `circularPattern`, `union`, `subtract`, `intersect`, `contour`, `revolve`, `sweep`, `loft`, `helix` (`simplified`/`detailed`), `chamfer`/`fillet` (с явным `MESH_FEATURE_FALLBACK`).
- **Каталог и безопасность:** JSON-first (`root/branch/search` ленивый каталог, 69 объектов / 11 категорий, чистый no-SQLite запуск подтверждён), `resolveAssetSafe` (защита от path traversal, percent-encoding, symlink escape, external URI, MIME allowlist, 10 MiB, SHA-256), CSP/nosniff headers, `@bgd/host-bridge` v1.0.0.
- **Инструменты:** `/`, `/playground` (включая обновлённый `BgdFormDesigner`), `/compare` (allowlist 44, sync камеры мм↔см, `t=0/1/5s`), `/embed` (без authoring-чанка), `/integration-demo`.

## Нерешённые риски и ограничения

1. **Production dependency audit:** `npm audit --omit=dev` сообщает `0 critical`, `1 high` (`postcss` транзитивно через `next`), `1 moderate` (`next`). Исправление требует major-обновления до `next@16.5.3` (риск совместимости с `react@19` / конфигами).
2. **6 объектов `partial-parity` из 44 legacy:** 4 автомата (упрощённая типографика относительно `CanvasTexture`), `BAXI` (векторная LCD-панель вместо растровой текстуры корпуса), `RUBIM_HEATING_MANIFOLD` (порты для `MAIN` + `LOOP_1` + `LOOP_N` вместо всех 12 контуров).
3. **Невыполненные нативные адаптеры:** профили `revit/family`, `archicad/object`, `renga/object`, `freecad/mechanical`, `sketchup/model`, `gltf/mesh`, `step/brep`, `ifc/bim`, `blender/mesh` имеют честный статус `contract-only`.
4. **Предупреждение Next.js:** `next start` при `output: standalone` печатает предупреждение (не блокирует работу E2E; для Docker/prod-деплоя использовать `node .next/standalone/server.js`).

## Необходимые решения владельца

1. **Утверждение базового профиля BGD `0.5.0`** (как стабильной основы для Stage 03, без объявления BGD `1.0`).
2. **Диагностика удалённых CI-прогонов:** причины `failure` runs 52301225708 и 52333340690 при локально зелёном `npm run verify`; до подтверждения gate не повышается.
3. **Решение по `next@16.5.3`** (отдельная задача обновления зависимостей ради закрытия `postcss`/`next` audit advisories).
4. **Решение по `RUBIM_HEATING_MANIFOLD`**: вводить ли цикл генерации коннекторов в BGD `0.5.1`/`0.6.0` или оставить как документированное ограничение.
5. **Окружение для Stage 04:** предоставить CI/контейнер с FreeCAD / CadQuery / OCCT для снятия `blocked` по `tests/fixtures/freecad-conformance-fixtures.json`.

## Предложение следующего этапа (НЕ НАЧАТ)

После утверждения gate владельцем можно открыть **Stage 03**: PostgreSQL Registry (JSONB, ревизии, content-addressed assets, полнотекстовый/фасетный search API) и MCP-сервер поверх неизменного `@bgd/core`. В текущем запуске работы Stage 03 **не начинались**.
