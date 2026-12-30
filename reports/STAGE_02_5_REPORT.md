# Stage 02.5 Report — BGD 0.4.0 Expressiveness, JSON-First Lazy Catalog, Assemblies, Declarative Configuration UI & Mechanical Precision

> **Historical report (Stage 02.5).** Цифры 66 объектов и 10 профилей — состояние на момент Stage 02.5; на Stage 02.6 актуально 69 объектов и 11 профилей (`renga/object`).

## 1. Исходное состояние и среда

- **Репозиторий:** `d:\DEV\BGDstandart`
- **Ветка / базовый HEAD:** `main` @ `b5e6afab96b1f02bcb0b827c00f0047c6fae5f7c`
- **Сохранённые пользовательские изменения:** `AGENTS.md` (изменён владельцем до начала этапа — не перезаписывался и не откатывался); `plugins/RuBIM.RevitPlugin/source/RuBIM.RevitPlugin/obj/` (untracked — не тронут); `library/` и `library.db` сохранены как read-only legacy/резерв.
- **Среда выполнения:** Node.js `v24.15.0`, npm `11.16.0`, локальный Chromium `C:\Users\olegs\AppData\Local\ms-playwright\chromium-1255\chrome-win64\chrome.exe`.
- **Недоступные внешние SDK:** FreeCAD, Python, CadQuery, build123d, Revit API — **не установлены** в текущей среде (нативное BRep/RFA выполнение честно помечено как `blocked`).
- **Примечание по зависимостям:** для установки `vitest@5.1.2` и `three-bvh-csg` выполнены `npm install --legacy-peer-deps` и доустановлены отсутствующие peer-зависимости `vite`, `three-mesh-bvh`, а также `playwright-core` (использующий локальный Chromium без скачивания браузера).

## 2. Ключевые архитектурные решения (ADR) и контракты

- **`docs/adr/ADR-002-bgd-040-modules-and-runtime-isolation.md`** — модульная спецификация BGD `0.4.0` (Draft 2020-12): `signals`, `behavior`, `displays`, 4-уровневые `flows`, `assembly`, `precision`, `assets`, `provenance`, `configurationUI`. Жёсткое разделение авторского документа и instance runtime state (`BgdBehaviorRuntime` с детерминированным Mulberry32 PRNG).
- **`docs/adr/ADR-003-json-first-lazy-catalog-and-assemblies.md`** — Git JSON-first как единственный авторитетный источник истины до *standard-readiness gate*; контракты `CatalogRepository` / `DocumentRepository` / `AssetResolver`, детерминированные индексы (`root.index.json`, `categories/*.index.json`, `search.index.json`), ссылочные сборки и `resolveAssemblyGraph` (DAG-дедупликация, циклы, лимиты, SHA-256).
- **`docs/adr/ADR-004-target-profiles-and-configuration-ui.md`** — non-destructive компилятор целевых профилей (`compileTargetProfile`, 10 профилей), семантические роли (`SemanticRole`), нейтральный `IrConfigurationUI`, Importer SDK контракт (`docs/importer-sdk.md`).

### Основные добавленные/обновлённые файлы

- **Спецификация и примеры:** `spec/0.4/bgd.schema.json`, `spec/0.4/specification.md`, `spec/0.4/examples/*.bgd.json`
- **`@bgd/core`:** `limits.ts`, `schema.ts`, `migration.ts`, `expression.ts` (строковые литералы в `'...'` только для `==`/`!=`), `types.ts`, `compile.ts`, `resolve-behavior-04.ts`, `behavior-runtime.ts`, `resolve-flows-04.ts`, `resolve-assembly-04.ts`, `resolve-config-ui-04.ts`, `patch.ts`, `repository.ts`, `index.ts`
- **`@bgd/adapter-sdk`:** `profiles.ts`, `importer.ts`, `index.ts`
- **`@bgd/adapter-three`:** `display-renderer.ts`, `flow-renderer-04.ts`, `builder.ts` (`applyBehaviorState`, `setTime`, `hitTestDisplay`, `buildThreeAssemblyArtifactFromIr`), `index.ts`
- **`@bgd/editor-core`:** `upsertConfigurationUI`
- **`@bgd/host-bridge`:** опциональные команды `dispatchBehaviorEvent`, `setRuntimeSignal`, `getRuntimeState`, `applyPatch`
- **`@bgd/viewer-sdk`:** `forms/BgdConfigForm.tsx`, обновлённые `BgdViewer.tsx`, `BgdInspector.tsx`, `BgdViewport3D.tsx`, `types.ts`, `index.ts`
- **Скрипты и каталоги:** `scripts/audit-legacy-inventory.mjs`, `scripts/bgd-04-pilots.mjs`, `scripts/upgrade-legacy-to-040.mjs`, `scripts/generate-catalog-index.mjs`, `catalog/legacy-inventory.manifest.json`, `docs/legacy-loss-matrix.md`, `catalog/parity-report.json`, `catalog/root.index.json`, `catalog/categories/*.index.json`, `catalog/search.index.json`
- **JSON-first API и маршруты UI:** `lib/catalog-repo/file-catalog-repository.ts`, `lib/catalog-repo/http-catalog-repository.ts`, `lib/catalog-data.ts` (переведён на JSON-first без SQLite), `app/api/catalog/{root,categories/[categoryId],search,objects/[id],assets/[id]/[assetId]}/route.ts`, обновлённые `app/page.tsx`, `components/bgd/BgdCatalogViewer.tsx`, `app/playground/page.tsx`, `app/embed/page.tsx`, `components/bgd/BgdPlayground.tsx`, `components/bgd/BgdFormDesigner.tsx`, `components/bgd/BgdCompareView.tsx`, `app/compare/page.tsx`, `components/bgd/BgdTopBar.tsx`
- **Точные механические fixtures и тесты:** `catalog/objects/mech-{concentric-bushing,bolted-flange,hex-bolt-m8}/`, `catalog/assemblies/mech-valve-flange-assembly/`, `tests/fixtures/freecad-conformance-fixtures.json`, `tests/unit/{behavior-display-flow,catalog-lazy-assembly,profiles-and-ui}.test.ts`, `tests/e2e/stage025.e2e.mjs`

## 3. Матрица требований Stage 02.5

| Требование | Статус | Доказательство | Дальнейшее действие |
|---|---|---|---|
| Актуальная инвентаризация всех legacy-компонентов (44) и матрица потерь | `implemented & tested` | `catalog/legacy-inventory.manifest.json`, `docs/legacy-loss-matrix.md` | — |
| Версионированная схема BGD `0.4.0`, миграции `0.1/0.2/0.3 → 0.4.0`, IR | `implemented & tested` | `spec/0.4/`, `tests/unit/core.test.ts` | Утверждение 1.0 владельцем после gate |
| Пилот `EKF_MRVA_63A`: 7-сегментный дисплей 3 фазы, кнопки, FSM power/load/mode/fault/reset | `implemented & tested` | `tests/unit/behavior-display-flow.test.ts`, `reports/screenshots/ekf-mrva-normal.png`, `reports/screenshots/ekf-mrva-fault.png` | — |
| Пилот `RUBIM_VENT_SLOT_DIFFUSER_KSD` / `SHADOW`: 4-уровневый поток (Коанда/веер/вниз/вытяжка), легенда, метрики, параметрика | `implemented & tested` | `tests/conformance/geometry.test.ts`, `reports/screenshots/slot-diffuser-coanda.png` | Несколько патрубков и `end_left` в Stage 02.6 |
| Общие `behavior`/`displays`/`flows` без object-specific JS веток | `implemented & tested` | `display-renderer.ts`, `flow-renderer-04.ts`, `boundaries.test.ts` | — |
| Миграция всех 44 legacy-объектов с честным `parity-report.json` | `implemented & tested` | 29 `full-parity`, 15 `partial-parity`, 0 `blocked`; все 44 компилируются и строятся | Stage 02.6: доводка оставшихся `partial-parity` (параметрика/revolve/sweep) |
| Сравнение Original vs BGD (`/compare`) | `implemented & tested` | `app/compare/page.tsx`, `components/bgd/BgdCompareView.tsx` | — |
| JSON-first библиотека без обязательной БД SQLite | `implemented & tested` | `lib/catalog-data.ts`, `file-catalog-repository.ts`, E2E на чистом `catalog/` | Stage 03: PostgreSQL Registry адаптер |
| Ленивая загрузка (cold start / branch / search / object / dedup assembly) | `implemented & tested` | E2E: cold start `object fetches=0`, `rootIndex=2170B`, `bolt reqs=1` | — |
| Ссылочные сборки (`assembly`), циклы, лимиты, `incomplete` | `implemented & tested` | `tests/unit/catalog-lazy-assembly.test.ts`, `reports/screenshots/mech-assembly.png` | — |
| Точность, допуски, аналитическая резьба `M8×1.25 6g` отдельно от mesh | `implemented & tested` | `catalog/objects/mech-*`, `tests/conformance/geometry.test.ts` | Stage 04: сверка с FreeCAD |
| Целевые профили (10 профилей, non-destructive loss report, защита ролей) | `implemented & tested` | `packages/adapter-sdk/src/profiles.ts`, `tests/unit/profiles-and-ui.test.ts` | Stage 05: нативные адаптеры |
| Декларативный `configurationUI`, `BgdConfigForm`, минимальный `Form Designer` | `implemented & tested` | `BgdConfigForm.tsx`, `BgdFormDesigner.tsx`, `reports/screenshots/form-designer.png` | Stage 02.6: расширение редактора |
| Importer SDK и FreeCAD conformance fixtures | `implemented & tested` (контракт) / `blocked` (нативный запуск) | `packages/adapter-sdk/src/importer.ts`, `docs/importer-sdk.md`, `tests/fixtures/freecad-conformance-fixtures.json` | Stage 04: среда с FreeCAD/CadQuery |
| Изоляция безопасности (no `eval`/`Function`/`dangerouslySetInnerHTML`, path traversal guard, `expectedRevision`) | `implemented & tested` | `boundaries.test.ts`, `behavior-display-flow.test.ts`, `catalog-lazy-assembly.test.ts` | — |

## 4. Выполненные проверки и замеры

| Команда | Результат |
|---|---|
| `npm run lint` | `exit 0` (0 errors, 0 warnings) |
| `npm run typecheck` | `exit 0` (`tsc --noEmit`) |
| `npm test` | `exit 0` — **8 passed (8)** файлов, **50 passed (50)** тестов (`4.06s`) |
| `npm run build` | `exit 0` — Next.js `15.5.31` production build (`/` First Load `448 kB`, `/embed` `441 kB`, `/playground` `456 kB`, `/compare` `449 kB`) |
| `npm run test:e2e` | `exit 0` — **10/10** проверок пройдены в локальном Chromium `1255` (SwiftShader WebGL), `pageErrors: []` |

### Замеры трафика и масштабирования

- `catalog/root.index.json` на диске: **3 048 B** (66 объектов, 11 категорий); по HTTP `/api/catalog/root`: **2 170 B** (без отступов JSON).
- `catalog/search.index.json`: **36 039 B** (только компактные токены метаданных, без геометрии).
- Cold start `/`: HTML **30 229 B**, запросов `/api/catalog/objects/*` — **0**, геометрии в SSR HTML нет.
- Сборка `mech-valve-flange-assembly` (6 экземпляров, 3 уникальных определения, 4× болт М8): `mech-hex-bolt-m8` запрошен **1 раз** (дедупликация подтверждена).
- Синтетический benchmark 500 метаданных (`tests/unit/catalog-lazy-assembly.test.ts`): `rootIndex=958B`, `searchIndex=111561B`, `genMs=1.68ms`, `searchMs=0.192ms`.

### Скриншоты E2E и визуальная проверка

Все скриншоты сохранены в `reports/screenshots/` и проверены визуально:
- `reports/screenshots/ekf-mrva-normal.png` — корпус на лицевой стороне, красный логотип `EKF`, 3-колоночный 7-сегментный дисплей `230/230/230 V` и `16.0/16.0/16.1 A`, зелёные синусоиды, индикатор `S`, 4 красные кнопки `▲/▼/M/⏻`, маркировка `N / L1 OUT / L2 / L3`, панель `DEMO` и live signals справа.
- `reports/screenshots/ekf-mrva-fault.png` — красная подсветка аварии `L2: 274 V`, токи `0.0 A`, красный `S`, красный светодиод `NORM / FAULT`, синхронизировано с инспектором.
- `reports/screenshots/slot-diffuser-coanda.png` — КСД + 2 щели + вырез в потолке + цветные многополосные шлейфы Коанда с частицами + легенда скоростей (`analytic-empirical`) + метрики `v_щ 2.13 m/s`, `v_п 4.75 m/s`, `ΔP 63 Pa`, `LwA 33 dBA`, `L0.2 2.90 m`, `L0.5 1.60 m`.
- `reports/screenshots/mech-assembly.png` — фланец с бронзовой втулкой, 4 болтами М8×30 (головки сверху, стержни уходят вниз в отверстия) и красной рукояткой.
- `reports/screenshots/form-designer.png` — палитра привязок, структура формы, свойства поля и живой предпросмотр `configurationUI` в `/playground`.

## 5. Сводка паритета по 66 объектам каталога

- **18 синтетических моделей** (`catalog/index.json`, `0.1.0`/`0.2.0`) — мигрируют в `IR v0.4.0` без потерь, все проходят CSG conformance.
- **4 новые машиностроительные модели `0.4.0`** (`mech-concentric-bushing`, `mech-bolted-flange`, `mech-hex-bolt-m8`, `mech-valve-flange-assembly`) — все проходят аналитические проверки объёма/габаритов/сборки.
- **44 legacy-модели RuBIM в `0.4.0`** (`catalog/parity-report.json`): **29 `full-parity`**, **15 `partial-parity`**, **0 `blocked`**; `withBehavior=14`, `withDisplays=12`, `withFlows=2`, `withConfigurationUI=14`, `proceduralParametric=2`. Полная пообъектная таблица потерь приведена в [`docs/legacy-loss-matrix.md`](../docs/legacy-loss-matrix.md) и `catalog/parity-report.json`.

| Компонент | Версия | Режим | Паритет | Behavior | Display | Flow | UI | Основная остаточная потеря |
|---|---|---|---|:-:|:-:|:-:|:-:|---|
| `ABB_S201_C16` | 0.4.0 | `static` | `full-parity` | ✓ | ✓ | — | ✓ | Упрощена мелкая типографика лицевой панели |
| `BAXI_LUNA_PLATINUM_PLUS_24_33_GA` | 0.4.0 | `static` | `partial-parity` | ✓ | ✓ | — | ✓ | CanvasTexture заменён шаблонной LED/статус-панелью |
| `EKF_AVR_3` | 0.4.0 | `static` | `full-parity` | ✓ | ✓ | — | ✓ | — |
| `EKF_MRVA_63A` | 0.4.0 | `static` | `full-parity` | ✓ | ✓ | — | ✓ | Стрелки маркировки клемм упрощены до текста |
| `EKF_SHRB_160` | 0.4.0 | `static` | `partial-parity` | — | — | — | — | CanvasTexture переведён в decal |
| `EKF_VA47_29_3P_C25` | 0.4.0 | `static` | `full-parity` | ✓ | ✓ | — | ✓ | Упрощена мелкая типографика лицевой панели |
| `GIDROLOCK_STD_RADIO_WIFI` | 0.4.0 | `static` | `partial-parity` | ✓ | ✓ | — | ✓ | CanvasTexture заменён шаблонной LED/статус-панелью |
| `IEK_KM25_20` | 0.4.0 | `static` | `full-parity` | ✓ | ✓ | — | ✓ | Упрощена мелкая типографика лицевой панели |
| `MORNSUN_LI60_20BxxPR2` | 0.4.0 | `static` | `partial-parity` | ✓ | ✓ | — | ✓ | CanvasTexture заменён шаблонной LED/статус-панелью |
| `RUBIM_EUI_FRAME_1_5P` | 0.4.0 | `static` | `partial-parity` | — | — | — | — | `parametricFrameSpec` не перевязан на динамический DAG (Stage 02.6) |
| `RUBIM_HEATING_MANIFOLD` | 0.4.0 | `static` | `partial-parity` | — | — | — | — | `parametricManifoldSpec` не перевязан на динамический DAG (Stage 02.6) |
| `RUBIM_LIGHT_LED_PROFILE` | 0.4.0 | `static` | `partial-parity` | — | — | — | — | `parametricLightingSpec` не перевязан на динамический DAG (Stage 02.6) |
| `RUBIM_LIGHT_TRACK` | 0.4.0 | `static` | `partial-parity` | — | — | — | — | `parametricLightingSpec` не перевязан на динамический DAG (Stage 02.6) |
| `RUBIM_POPUP_FLOOR_BOX` | 0.4.0 | `static` | `partial-parity` | — | — | — | — | `parametricFloorBoxSpec` не перевязан на динамический DAG (Stage 02.6) |
| `RUBIM_VENT_SLOT_DIFFUSER_KSD` | 0.4.0 | `procedural-parametric` | `full-parity` | ✓ | — | ✓ | ✓ | Несколько патрубков и `end_left` упрощены до одного центрального |
| `RUBIM_VENT_SLOT_SHADOW_KSD` | 0.4.0 | `procedural-parametric` | `full-parity` | ✓ | — | ✓ | ✓ | Несколько патрубков и `end_left` упрощены до одного центрального |
| `RUBIM_WATER_OUTLET_BAR` | 0.4.0 | `static` | `partial-parity` | — | — | — | — | `parametricWaterOutletSpec` + `LatheGeometry`/`TubeGeometry` (Stage 02.6) |
| `Schneider_Acti9_iID_2P_40A` | 0.4.0 | `static` | `full-parity` | ✓ | ✓ | — | ✓ | Упрощена мелкая типографика лицевой панели |
| `STOUT_SVB_0008` | 0.4.0 | `static` | `partial-parity` | — | — | — | — | `parametricSpec` не перевязан на динамический DAG (Stage 02.6) |
| `STOUT_SVM_0003` | 0.4.0 | `static` | `partial-parity` | — | — | — | — | `parametricSpec` не перевязан на динамический DAG (Stage 02.6) |
| `WB_MAP12E` | 0.4.0 | `static` | `partial-parity` | ✓ | ✓ | — | ✓ | CanvasTexture заменён шаблонной LED/статус-панелью |
| `WIREN_BOARD_8` | 0.4.0 | `static` | `partial-parity` | ✓ | ✓ | — | ✓ | CanvasTexture заменён шаблонной LED/статус-панелью |
| `ZENTEC_M303` | 0.4.0 | `static` | `partial-parity` | ✓ | ✓ | — | ✓ | CanvasTexture заменён шаблонной LED/статус-панелью |
| Остальные 21 статический RuBIM-объект (`COMBO_*`, `EUI_SOCKET_*`, `LIGHT_*`, `NTC_*`, `POWER_*`, `WERKEL_*`, `TDM_SHN_6x9_8`) | 0.4.0 | `static` | `full-parity` | — | — | — | — | — |

## 6. Известные дефекты, блокеры и рекомендации следующего этапа

1. **Блокер (внешний):** в текущей среде отсутствуют `FreeCAD`, `Python`, `CadQuery`, `build123d` — нативная BRep-проверка и экспорт `STEP`/`FCStd` остаются `blocked` (fixtures готовы в `tests/fixtures/freecad-conformance-fixtures.json`).
2. **Незначительное замечание E2E (P3):** 1 `console.error` (`404 Not Found`) — отсутствие `favicon.ico` в headless-запуске; `pageErrors: []`.
3. **Примечание Next.js (P3):** при `output: 'standalone'` команда `next start` выводит предупреждение о предпочтительности `node .next/standalone/server.js`.
4. **Рекомендации Stage 02.6:**
   - Добавить операции `revolve` и `sweep` (и параметрическую перевязку) для оставшихся 8 `procedural-parametric` / `configured-type-catalog` legacy-семейств (`STOUT_SVB_0008`, `STOUT_SVM_0003`, `RUBIM_WATER_OUTLET_BAR`, `RUBIM_HEATING_MANIFOLD`, `RUBIM_POPUP_FLOOR_BOX`, `RUBIM_EUI_FRAME_1_5P`, `RUBIM_LIGHT_LED_PROFILE`, `RUBIM_LIGHT_TRACK`).
   - Исправить мелкий 404 favicon и добавить 2D-синхронизацию дисплея на вкладке «2D Чертёж».
   - Добавить в `BgdViewer` и E2E автоматизированный клик по 3D-кнопкам `button-strip` (`▲/▼/M/⏻`) на EKF MRVA 63A.
   - Перед переходом к Stage 03 (PostgreSQL + MCP) утвердить базовый профиль *standard-readiness gate*.
