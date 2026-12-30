# Stage 02.6 Report — BGD 0.5.0 Hardening & Standard-Readiness Preparation

> **Update (2026-12-30):** после сдачи отчёта удалённые CI-запуски [52301225708](https://github.com/rubimtech/BGDstandart/actions/runs/52301225708) и [52333340690](https://github.com/rubimtech/BGDstandart/actions/runs/52333340690) завершились `failure`; см. обновлённый `reports/STAGE_02_6_GATE.md`. Таблица ниже фиксирует локальные прогоны Stage 02.6.

## 1. Исходный HEAD, ветка и статистика изменений

- **Базовый HEAD:** `d9340c331726618bfdfe95f3c8d59bd0a6e658a8` (BGD 0.4.0, Stage 02.5)
- **Ветка:** `main`
- **Состояние Git:** изменения оставлены в рабочем дереве **без commit и без push** (ожидается независимый аудит).
- **`library/` и `library.db*`:** сохранены в исходном состоянии без изменений и удалений.
- **`git diff --stat` (отслеживаемые файлы):** `86 files changed, 10849 insertions(+), 13552 deletions(-)` (чистое сокращение объёма за счёт замены статических дампов 10 процедурных моделей на компактные параметрические определения BGD `0.5.0`).
- **Новые ключевые файлы (untracked):** `.npmrc`, `.github/workflows/ci.yml`, `app/icon.svg`, `vitest.compat.config.ts`, `tests/compat/sqlite-legacy.test.ts`, `docs/adr/ADR-005..007`, `spec/0.5/*`, `scripts/generate-schema-05.mjs`, `scripts/bgd-05-procedural-builders.mjs`, `scripts/bgd-05-vector-displays.mjs`, `scripts/evaluate-parity.mjs`, `scripts/cad-conformance-contract.mjs`, `scripts/benchmark-catalog-and-memory.mjs`, `packages/core/src/resolve-geometry-05.ts`, `packages/adapter-three/src/geometry-05.ts`, `catalog/objects/mech-swept-elbow/`, `catalog/objects/mech-concentric-reducer/`, `catalog/assemblies/mech-flange-bushing-subasm/`, `tests/unit/geometry-05.test.ts`, `tests/unit/security.test.ts`, `tests/conformance/parity-invariants.test.ts`, `tests/e2e/stage026.e2e.mjs`, `reports/stage-02-6-*.json`, `reports/STAGE_02_6_REPORT.md`, `reports/STAGE_02_6_GATE.md`.

## 2. Реальные команды, exit codes, окружение и CI

Окружение: Windows (`win32`), Node `v24.15.0`, npm `11.16.0`, Chromium `chromium-1255` (Playwright Core). `freecadcmd`, `python`, `python3`, `cadquery`, `build123d` **отсутствуют локально** (`blocked`).

| Команда | Среда | Exit Code | Результат |
|---|---|---:|---|
| `node scripts/upgrade-legacy-to-040.mjs && node scripts/generate-catalog-index.mjs && node scripts/evaluate-parity.mjs` | Main | `0` | 44 legacy (`38 full / 6 partial / 0 contradictory`), 69 объектов / 11 категорий, `root=3048 B`, `search=37657 B` |
| `npm run typecheck` (`tsc --noEmit`) | Main | `0` | 0 ошибок TypeScript strict |
| `npm run lint` (`eslint .`) | Main | `0` | 0 ошибок, 0 предупреждений |
| `npm test` (`vitest run`, JSON-first) | Main | `0` | **11/11 файлов, 65/65 тестов passed** |
| `npm run build` (`next build`) | Main | `0` | Next.js `15.5.31`; `/embed` `3.07 kB` vs `/playground` `15.1 kB` |
| `npm run test:e2e` (`node tests/e2e/stage026.e2e.mjs`) | Main | `0` | **10/10 сценариев passed**, `pageErrors: []`, `consoleErrors: []` |
| `npm run test:compat-sqlite` | Main | `0` | 1/1 файл, 2/2 теста passed (optional legacy suite) |
| `node scripts/benchmark-catalog-and-memory.mjs` | Main | `0` | Идемпотентность `true` (`0 B` diff), scaling 1k/10k/50k, 50-cycle heap `+4.14 MB` |
| `npm ci && typecheck && lint && test && build && test:e2e` | Clean `%TEMP%\bgd-nosqlite-verify` (`library.db*` исключены) | `0` | `BEFORE_DB_COUNT=0`, `AFTER_DB_COUNT=0`, `NOSQLITE_CLEAN_VERIFY=PASSED` |
| `npm audit --omit=dev --json` | Main | `0` | `0 critical`, `1 high` (`postcss` через `next`), `1 moderate` (`next`); фикс — major `next@16.5.3` |
| GitHub Actions (`.github/workflows/ci.yml`) | Remote | N/A | На момент Stage 02.6 не выполнялся (push запрещён до аудита); последующие удалённые запуски — `failure` (см. примечание выше) |

## 3. Таблица замечаний A01–A08 и пакетов WP0–WP6

| ID | Приоритет | Статус | Реализация и доказательство |
|---|---|---|---|
| **A01** | P0 | `implemented & tested` | `tests/conformance/geometry.test.ts` переведён на `defaultFileCatalogRepo` (JSON-first); SQLite-проверки вынесены в `vitest.compat.config.ts` / `tests/compat/sqlite-legacy.test.ts`; `/api/bgd/legacy-asset` работает read-only от `library/`. Подтверждено чистым запуском без `library.db*` (`AFTER_DB_COUNT=0`). |
| **A02** | P0 | `implemented & tested` | `scripts/evaluate-parity.mjs` применяет строгое правило: `full-parity` только при `knownLosses.length === 0` и отсутствии `partial`/`unsupported`/`unverified` подсистем. `contradictoryFullParityWithLosses = 0` (`tests/conformance/parity-invariants.test.ts`). |
| **A03** | P1 | `implemented & tested` | `/compare`: allowlist на 44 объекта, нормализованная синхронизация камеры (`direction`, `distanceRatio`, мм ↔ см), `t=0/1/5s`, `3D/2D/УГО/Порты` (SVG через `data:image/svg+xml` без `dangerouslySetInnerHTML`), сценарии `normal/fault/off`, детерминированное шагание legacy `tick(1/60)` и честный бейдж часов (`static`/`deterministic-stepped`/`non-deterministic-unsupported`). |
| **A04** | P1 | `implemented & tested` | Все 10 процедурных семейств переведены в честный параметрический BGD `0.5.0` (`scripts/bgd-05-procedural-builders.mjs`), включая многопатрубковый `KSD` и `end_left`; извлечены реальные векторные дисплеи/этикетки из `3d.js` (`scripts/bgd-05-vector-displays.mjs`). |
| **A05** | P1 | `blocked` | Строго разделены web-mesh проверки (`tests/conformance/geometry.test.ts`) и BRep/FreeCAD (`reports/cad-conformance-status.json` -> `overallStatus: "blocked"`). Нативная точность не заявлена. |
| **A06** | P1 | `implemented & unverified` | Добавлен `.github/workflows/ci.yml` (`ci-json-first` с удалением `library.db*` + optional `compat-sqlite-legacy`) и локальный `npm run verify`. На момент Stage 02.6 удалённый запуск не выполнялся (push запрещён); последующие запуски — `failure`. |
| **A07** | P2 | `implemented & tested` | Добавлен профиль `renga/object`, поле `executionStatus` (`web/*` → `verified-runtime`, CAD/BIM/exchange → `contract-only`), `summarizeUiProjection`. Importer SDK явно помечен `contract-only`. |
| **A08** | P2 | `implemented & tested` | `packages/editor-core/src/index.ts` (чистые CRUD helpers для tabs/sections/fields/reorder), обновлён `BgdFormDesigner.tsx` (DnD + `Alt+ArrowUp/Down`, RU/EN, `enabledWhen`, `required`, `color`, `radio`, drawer проекции профилей, `localStorage` draft, JSON export/import round-trip, живой preview через общий `<BgdConfigForm />`). |

| Пакет | Статус | Краткий итог |
|---|---|---|
| WP0 | `implemented & tested` (remote CI `unverified`) | `.npmrc`, `app/icon.svg`, JSON-first tests, compat suite, ADR-005..007, CI workflow, clean no-SQLite verified |
| WP1 | `implemented & tested` | 44 объекта переоценены по 7 подсистемам: `38 full-parity / 6 partial-parity / 0 contradictory` |
| WP2 | `implemented & tested` (web mesh) | BGD `0.5.0`, `select()`, `contour`, `revolve`, `sweep`, `loft`, `circularPattern`, `chamfer`/`fillet`, `helix`, `when`, `anchors`, `sketchConstraints` |
| WP3 | `implemented & tested` | 6 механических `0.5.0` моделей, 2-уровневая вложенная сборка, config-aware BOM, `mates`, `portBindings`, FreeCAD contract (`blocked`) |
| WP4 | `implemented & tested` | `EKF_MRVA_63A` FSM + 2D `authored-2d` sync, `KSD` multi-spigot & `end_left`, синхронный `/compare` |
| WP5 | `implemented & tested` | `renga/object`, `executionStatus`, Form Designer CRUD/projection/draft/round-trip, изоляция `/embed` |
| WP6 | `implemented & tested` | Hardened `resolveAssetSafe` + CSP/nosniff, `security.test.ts`, бенчмарки 1k/10k/50k, 50-cycle heap, E2E, idempotency |

## 4. Объективная матрица 44 legacy-моделей (до / после)

- **До (Stage 02.5, report v1):** `29 full-parity / 15 partial-parity / 0 blocked`, при этом **7** объектов имели противоречивый статус `full-parity` при непустых `knownLosses`.
- **После (Stage 02.6, report v2.0.0):** **`38 full-parity / 6 partial-parity / 0 blocked`**, **`0` противоречивых `full-parity` с потерями**, **10 / 10** процедурных моделей в BGD `0.5.0`.
- Полная пообъектная таблица по 7 подсистемам с `sourceHashes`, `boundsDeltaMm`, `connectorCount.delta` и `sha256` находится в [catalog/parity-report.json](file:///d:/DEV/BGDstandart/catalog/parity-report.json) и [docs/legacy-loss-matrix.md](file:///d:/DEV/BGDstandart/docs/legacy-loss-matrix.md).
- **Оставшиеся 6 честных `partial-parity`:**
  1. `ABB_S201_C16`, `EKF_VA47_29_3P_C25`, `IEK_KM25_20`, `Schneider_Acti9_iID_2P_40A` — упрощена мелкая типографика лицевой панели относительно `CanvasTexture` в legacy `3d.js`.
  2. `BAXI_LUNA_PLATINUM_PLUS_24_33_GA` — растровая текстура корпуса котла переведена в декларативную векторную LCD-панель.
  3. `RUBIM_HEATING_MANIFOLD` — коннекторы объявлены для `MAIN_SUPPLY`, `MAIN_RETURN`, `LOOP_1` и `LOOP_N` (динамическая генерация всех 12 портов контуров ожидает цикла генерации коннекторов).

## 5. Поддержанные операции, точность и граница Mesh vs CAD

- **Authoring/IR `0.5.0`:** `box`, `cylinder`, `extrude`, `translate`, `rotate`, `linearPattern`, `union`, `subtract`, `intersect`, `contour` (line/arc + holes), `revolve`, `sweep` (line/arc + `SWEEP_SELF_INTERSECTION`), `loft`, `circularPattern`, `chamfer`, `fillet`, `helix` (`simplified`/`detailed`), `when`, `anchors`, `sketchConstraints`, `mates` (`fixed`/`revolute`/`prismatic`), `select(cond, a, b)`.
- **Честная граница точности:**
  - `@bgd/adapter-three` выполняет **web tessellated mesh conformance** (аналитические габариты, позы портов, объём по `signed-tetrahedron-mesh` для замкнутых тел, raycast-пробы полостей). `chamfer`/`fillet` в web-адаптере возвращают явную диагностику `MESH_FEATURE_FALLBACK`.
  - **Exact BRep / STEP / cross-kernel conformance** (FreeCAD/OCCT/CadQuery) **не выполнялся** (`blocked`, нет локального ядра). Фикстуры для Stage 04 готовы: [tests/fixtures/freecad-conformance-fixtures.json](file:///d:/DEV/BGDstandart/tests/fixtures/freecad-conformance-fixtures.json).

## 6. Демонстрация и скриншоты

- [mrva-normal.png](file:///d:/DEV/BGDstandart/reports/screenshots/stage-02-6/mrva-normal.png) / [mrva-fault.png](file:///d:/DEV/BGDstandart/reports/screenshots/stage-02-6/mrva-fault.png) — `EKF MRVA 63A` (FSM, векторный дисплей, синхронизация 2D).
- [ksd-diffuser.png](file:///d:/DEV/BGDstandart/reports/screenshots/stage-02-6/ksd-diffuser.png) — параметрический `RUBIM_VENT_SLOT_DIFFUSER_KSD` (BGD `0.5.0`, многопатрубковый КСД, легенда потока).
- [nested-assembly.png](file:///d:/DEV/BGDstandart/reports/screenshots/stage-02-6/nested-assembly.png) — 2-уровневая вложенная сборка `mech-valve-flange-assembly` (дедупликация `mech-hex-bolt-m8`: `1` запрос).
- [form-designer.png](file:///d:/DEV/BGDstandart/reports/screenshots/stage-02-6/form-designer.png) — `BgdFormDesigner` в `/playground` с открытым drawer проекции профилей.
- [compare-3d.png](file:///d:/DEV/BGDstandart/reports/screenshots/stage-02-6/compare-3d.png) / [compare-2d.png](file:///d:/DEV/BGDstandart/reports/screenshots/stage-02-6/compare-2d.png) — синхронизированный `/compare` (`t=0/1/5s`, `3D/2D`, бейдж часов legacy).

## 7. Архитектурные решения, бенчмарки и технический долг

- **ADR-005** (BGD 0.5.0 geometry/expressions/precision), **ADR-006** (nested assemblies, mates, config-aware BOM), **ADR-007** (objective parity & `/compare` methodology).
- **Исправления по ходу E2E/lint:**
  - `React 19 set-state-in-effect` в `Component3DViewer.tsx` и `BgdCompareView.tsx` устранены через `useMemo` и render-time state reset.
  - `BgdFormDesigner.tsx`: убран `overflow-hidden` на корневом контейнере, чтобы drawer проекции не перекрывал 4-панельную сетку внутри 250 px нижней панели Playground.
  - `STOUT_SVM_0003`: тест геометрии разделён для нового параметрического Z-up BGD `0.5.0` (в отличие от старой Y-up DIN-ориентации `3d.json`).
- **Бенчмарки ([stage-02-6-benchmarks.json](file:///d:/DEV/BGDstandart/reports/stage-02-6-benchmarks.json)):**
  - Реальный каталог (69 объектов / 11 категорий): `root.index.json = 3048 B`, `search.index.json = 37657 B`, идемпотентность генерации `true` (`0 B` diff).
  - Synthetic scaling: `1k` (`search p50=0.046ms / p95=0.147ms`), `10k` (`p50=0.025ms / p95=1.221ms`), `50k` (`root=640 B`, `page50=5841 B`, `search=5.92 MB`, `p50=0.044ms / p95=8.71ms`).
  - 50-цикловый JSON + Three.js alloc/dispose: `35.39 MB → 39.53 MB` (`+4.14 MB` в V8 без принудительного `--expose-gc`).
- **Технический долг / риски:**
  - `npm audit --omit=dev`: `next` (`moderate`) и транзитивный `postcss` (`high`), фикс требует major-апгрейда `next@16.5.3` (не выполнялся в Stage 02.6).
  - `next start` выводит предупреждение об `output: standalone` в Next.js `15.5.31` (функциональность E2E не затронута).
  - Динамический цикл объявления коннекторов для `RUBIM_HEATING_MANIFOLD` (12 контуров).

## 8. Вердикт готовности

Вердикт standard-readiness gate: **`conditional`** (подробности и список решений владельца — в [reports/STAGE_02_6_GATE.md](file:///d:/DEV/BGDstandart/reports/STAGE_02_6_GATE.md)). Stage 03 **не начат**.
