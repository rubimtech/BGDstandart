# 01 — BGD Current State Audit (фактическое состояние)

**Дата:** 2026-12-31  
**Audited baseline:** `work/stage-027-standard-conformance` HEAD `dc770b4` (Stage 02.7 working set, BGD 0.5.0 + 0.6.0 draft).  
**Метод:** чтение исходников `spec/*`, `packages/*`, `lib/*`, `app/*`, `components/*`, `scripts/*`, `tests/*`, `catalog/*`, `reports/*`, `docs/*`, `skills/*`, `.github/workflows/ci.yml`; локальный прогон проверок. Дополняет и консолидирует [архитектурный аудит](../../audits/BGD_ARCHITECTURE_AUDIT_2026-12-31.md).

## 1. Проверки и их результат

| Проверка | Результат (2026-12-31) |
|---|---|
| `npm run typecheck` | pass |
| `npm run lint` | pass |
| `npm test` | 69/70 pass; 1 failed: `tests/conformance/geometry.test.ts` → `builds every catalog object...`, `TestTimeoutError` на дефолтных 5000 ms |
| `npx vitest run tests/conformance/geometry.test.ts --testTimeout=30000` | 15/15 pass — функционального дефекта нет, дефект в бюджете времени теста |
| `npm run build`, `npm run test:e2e`, CAD-reference runner | не перезапускались в этом ревью; используются `reports/STAGE_02_7_EVIDENCE.md` и `reports/stage-02-7-cad-reference.json` |
| Удалённый CI | runs `52301225708`, `52333340690` — failure, причина не диагностирована |

## 2. Что реально реализовано (по коду и тестам)

| Направление | Факт | Статус |
|---|---|---|
| JSON Schema 0.1–0.5 + Ajv Draft 2020-12 | `spec/0.1–0.5/`, `packages/core/src/schema.ts`, тесты | IMPLEMENTED |
| BGD 0.6.0 draft: повторяющиеся коннекторы/условные 2D-пины | `spec/0.6/`, `packages/core/src/resolve-connector-patterns.ts`, 44 сценария parity | PARTIAL (in-review) |
| Миграции 0.1–0.4 → 0.5, канонический IR v0.5.0, SHA-256 | `migration.ts`, `hash.ts`, `tests/unit/core.test.ts` | IMPLEMENTED |
| Безопасный AST выражений (`select`, `when`, типы/параметры, без `eval`) | `packages/core/src/expression.ts`, `compile.ts`, `security.test.ts` | IMPLEMENTED |
| Идентификаторы/ссылки `{id, revision, sha256?}`, циклы, лимиты, `applyBgdPatch` + `expectedRevision` | `repository.ts`, `resolve-assembly-04.ts`, `patch.ts` | IMPLEMENTED |
| Геометрия DAG: box/cylinder/extrude/translate/rotate/linearPattern/union/subtract/intersect | `adapter-three/src/builder.ts`, `tests/conformance/geometry.test.ts` | IMPLEMENTED (web mesh) |
| Расширенная геометрия 0.5: `contour` (line/arc/holes), `revolve`, `sweep`, `loft`, `circularPattern`, `helix`, `chamfer`/`fillet`, `anchors` | `resolve-geometry-05.ts`, `adapter-three/src/geometry-05.ts`, `tests/unit/geometry-05.test.ts` | IMPLEMENTED (web subset; `MESH_FEATURE_FALLBACK` для сложных булевых источников) |
| Вложенные сборки (2 уровня), mates (`fixed/revolute/prismatic/rigid`), config-aware BOM, `portBindings` | `resolve-assembly-04.ts`, `repository.ts`, тесты | PARTIAL: циклические/coupled mate-цепи → `UNSUPPORTED_CONSTRAINT_SOLVER`; overrides литеральные |
| `sketchConstraints` | `resolve-geometry-05.ts` | PARTIAL: только валидация относительно anchors; вариационного решателя нет (`SKETCH_CONSTRAINT_UNSUPPORTED_SOLVER`) |
| Коннекторы (round/rect, домены, 2D-пины) и `connectorPatterns` | `types.ts`, `resolve-connector-patterns.ts`, тесты | IMPLEMENTED (0.6 — draft) |
| Каталог JSON-first, lazy indexes (`root.index.json`, `categories/*`, `search.index.json`), 69 объектов / 11 категорий / 93 файла | `lib/catalog-repo/*`, `catalog/*` | IMPLEMENTED & tested |
| Веб-маршруты `/`, `/playground`, `/compare`, `/embed`, `/integration-demo`; viewer-sdk/editor-core/host-bridge | `app/*`, `components/bgd/*`, `packages/*`, `tests/e2e/*` | IMPLEMENTED (по отчётам; E2E здесь не перезапускался) |
| Target Profile Compiler, 11 профилей | `packages/adapter-sdk/src/profiles.ts`, тесты | `web/full`, `web/compact` — verified-runtime по отчётам; 9 — contract-only |
| FreeCAD/OCCT reference runner | `scripts/cad-reference-freecad.py`, `reports/stage-02-7-cad-reference.json`: 9 типоразмеров втулок/фланцев/переходов, |ΔV| ≤ 4.66e-10 мм³, 3 негативных теста; 3 из 6 fixtures не покрыты | PROTOTYPE |
| Legacy parity | `scripts/evaluate-parity.mjs`, `catalog/parity-report.json`: 34 статических снимка по габаритам и числу активных портов; 29 конических примитивов восстановлены | PARTIAL |
| Документация и Skills | ADR-001…010, RFC-EXCH-01/02, RFC-PORTS-01, 16 доменных roadmap, 11 BGD-native Skills + 2 legacy | IMPLEMENTED (docs) |
| CI workflow | `.github/workflows/ci.yml` (JSON-first verify + optional SQLite) | BLOCKED: удалённые прогоны красные |

## 3. Что отсутствует полностью

- **Проектная и пространственная модель:** `BgdDocument` описывает один объект; нет проекта, участка, здания, уровней, помещений, систем, фаз, дисциплин, ревизий проекта. `BgdObjectMeta`/`BgdBimProperties` дают лишь `category`, `manufacturer`, `article`, простой `properties`.
- **Инженерные свойства материалов и величины:** `BgdMaterialDef` = `baseColor`, `roughness`, `metallic`, `opacity`, `emissive` (PBR); `BgdUnits` = только `length: 'mm'`, `angle: 'deg'`.
- **Design Intent Layer:** нет символических запросов к топологии (у `fillet`/`chamfer` — `edgeSelection: 'top'|'bottom'|'both'|'all-planar'`), нет соответствия BGD-feature ↔ native feature цели, нет чтения правок по имени, нет верификации сохранности дерева.
- **Двусторонняя верификация геометрии:** parity/CAD-reference используют объём/bbox/габариты; нет симметричной разности/IoU с доверительным интервалом и вердикт-модели.
- **Persistence/registry/package closure:** локальный JSON-каталог, 10 MiB cap/MIME allowlist; нет immutable assets, lock/offline closure, team/entitlements.
- **Exchange runtime:** нет BGD importer/exporter для IFC/STEP/glTF/SVG/DXF; принятые ADR-008/009/RFC-EXCH-02 не реализованы (gated).
- **Native adapters:** Revit/Archicad/Renga/SketchUp/Blender/FreeCAD/glTF/STEP/IFC — `contract-only`/planned; `ImporterSDK` — контракт.
- **MCP/SDK над Core:** нет BGD MCP-сервера, Python/C#/C++ SDK; `/api/mcp*` — legacy RuBIM-маршруты.
- **Расчётные контракты:** нет `SimulationCase`/результатов/полей; `lib/ventilation-cfd-3d.ts` — legacy, не BGD-контракт.
- **SiteAPP интеграция:** только mandate/план, кода и контрактных тестов нет.

## 4. Технический долг и ограничения

1. **Таймаут-флак** теста каталога на дефолтных настройках (5 c) и красный удалённый CI.
2. **Двойной стек legacy/BGD:** `lib/*` (RuBIM-конвертеры, `library-db`, генераторы Revit/GDL, `ai-copilot-tools`, `ventilation-cfd-3d`), legacy API (`/api/convert`, `/api/library/*`, `/api/mcp*`, `/api/plugin/revit`, `/api/ai/copilot`, `/api/schemes`, `/api/studio/*`) и компоненты (`LibraryWorkspace`, `BimStudioWorkspace`, `CadConvertModal` и др. не подключены к маршрутам; `/compare` использует legacy `Component3DViewer`). Зависимости `dxf-parser`, `occt-import-js`, `@google/genai`, `jszip` — legacy-поверхность; не покрыты BGD-тестами; легко спутать с BGD-возможностями.
3. **Смешение представлений:** web mesh — тесселяция; точная BRep-геометрия только в reference runner для 3 семейств; `helix` simplified/detailed — приближения; chamfer/fillet сложных источников — mesh fallback.
4. **Лимиты масштаба:** файловый каталог, 10 MiB, отсутствие индексации/потоковой отдачи/кэша; `evaluate-parity` и `parity-report.json` большие (2.7k строк diff), но статичные.
5. **Слабая типизация инженерной семантики:** `properties: Record<string, string|number|boolean>` без единиц/источника/неопределённости; `knownLosses: string[]`; `provenance` в основном опциональный.
6. **Неполная семантика портов:** `portBindings` проверяют существование/домен/форму/размер/противоположность направлений/зазор, но не тип соединения, стандарт, допустимые параметры и физические величины; legacy parity не подтверждает позицию/направление/семантику портов.
7. **Нет инкрементального пересчёта/кэша:** `compileBgd` детерминирован, но полный; нет content-key кэша и change propagation.

## 5. Достоверные сильные стороны (сохранить)

- Версионируемая JSON-схема как единственный источник истины и строгая миграционная дисциплина.
- Безопасный AST-движок без `eval`, resource limits, security-тесты, `expectedRevision`-patch.
- Декларативные anchors/порты/сборки/поведение/2D/3D, единый Core без vendor-зависимостей (границы пакетов проверяются `tests/unit/boundaries.test.ts`).
- Evidence-дисциплина: CONFORMANCE, ADR/RFC-процесс, явные статусы, отчёты с версиями и SHA, запрет volume-only-подобных упрощений зафиксирован в политике.
- Ленивый веб-каталог и рабочий viewer с 2D/3D/УГО/портами и e2e-покрытием.

## 6. Вывод

BGD состоялся как **декларативный стандарт компонента/изделия с сильным ядром параметров, DAG-геометрии, портов, сборок и веб-отображения**. До роли «полной инженерной модели» не хватает пяти слоёв: **проектный граф**, **Design Intent Layer + переносимое дерево построения**, **инженерная семантика и величины**, **двусторонняя верификация и exchange runtime**, **распределённое хранение/синхронизация и AI/MCP-интерфейс**. Legacy-слой подлежит явному ограничению (quarantine), а не развитию как второй стандарт.
