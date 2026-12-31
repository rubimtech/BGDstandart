# 00 — Executive Architecture Review: BGD (2026-12-31)

**Тип:** сводный итог архитектурного аудита, внешнего исследования и актуализации Roadmap.  
**Baseline:** `work/stage-027-standard-conformance` HEAD `dc770b4`.  
**Комплект документов:** [01 Аудит](01_BGD_CURRENT_STATE_AUDIT.md) · [02 Внешние исследования](02_BGD_EXTERNAL_RESEARCH.md) · [03 Gap analysis](03_BGD_ARCHITECTURE_GAP_ANALYSIS.md) · [04 Целевая архитектура](04_BGD_TARGET_ARCHITECTURE.md) · [05 Новые функции](05_BGD_NEW_FEATURE_PROPOSALS.md) · [06 Roadmap proposal](06_BGD_ROADMAP_PROPOSAL.md) · [07 Compatibility matrix](07_BGD_COMPATIBILITY_MATRIX.md) · [08 ADR registry](08_BGD_ARCHITECTURE_DECISIONS.md).  
**Дополнительно:** [CAD-01 / featuretree](../../research/CAD-01_FEATURETREE.md), [план развития](../../plans/2026-12-31-bgd-development-plan.md).

---

## 1. Текущее состояние BGD

BGD — версионируемый JSON-стандарт компонента/изделия с рабочим Core и веб-рантаймом. На baseline `dc770b4`: BGD 0.5.0 (замороженные 0.1–0.4 + миграции) и 0.6.0 draft (повторяющиеся коннекторы/условные 2D-пины); 69 объектов в 11 категориях; 6 TS-пакетов; 11 профилей целей (2 web — verified-runtime, 9 — contract-only); 11 BGD-native Skills + 2 legacy; 70 unit/conformance-тестов (+2 e2e-сценария), ADR-001…010, RFC-EXCH-01/02, RFC-PORTS-01.

Проверки 2026-12-31: `typecheck` и `lint` — pass; `npm test` — 69/70 (1 timeout-флак на 5 c в `geometry.test.ts`, с `--testTimeout=30000` — 15/15 pass); удалённый CI красный (runs `52301225708`, `52333340690`, причина не диагностирована); `build`/`test:e2e`/CAD-runner в этом ревью не перезапускались.

## 2. Что реализовано и подтверждено

Подтверждено кодом + тестами/прогонами: JSON Schema 0.1–0.6 draft, миграции, канонический SHA-256 IR, безопасный AST выражений (`select`, `when`, без `eval`), стабильные id/ссылки/revision, `applyBgdPatch` с `expectedRevision`, геометрия DAG и расширенные операции 0.5 (`contour` line/arc/holes, revolve, sweep, loft, circularPattern, helix, chamfer/fillet, anchors), 0.6 connector patterns (44 сценария), коннекторы/порты/2D-пины/`portBindings`, вложенные сборки и BOM (2 уровня), `sketchConstraints` как валидация, ленивый JSON-first каталог и веб-viewer (`/`, `/playground`, `/compare`, `/embed`, `/integration-demo` — e2e по отчётам проекта), legacy parity 34 снимков по габаритам/числу активных портов, FreeCAD/OCCT reference runner: 9 типоразмеров (|ΔV| ≤ 4.66e-10 мм³), 3 негативных теста.

## 3. Что запланировано, но не реализовано

- Stage 03: `BGD-REG-01/02`, `BGD-AI-01/02` (MCP), `BGD-SDK-01`.
- Stage 04: `BGD-MECH-01/02`; Stage 05: `BGD-BIM-01/02/03`; `BGD-VIS-01`, `BGD-DOC-01`, `BGD-AUTO-01`.
- Exchange runtime: `BGD-EXCH-02` implementation, `BGD-EXCH-03` (контракт EXCH-02/ADR-009 принят, реализация gated).
- Домены: `BGD-SIM-01/02`, `BGD-DATA-01`, `BGD-UI-01`, `BGD-CAT-01`, `BGD-KIN-01`, `BGD-MFG-01`, `BGD-COST-01`, `BGD-COLLAB-01`, `BGD-REQ-01`, `BGD-GIS-01`, `BGD-PCB-01`, `BGD-MACH-01`, `BGD-XDOM-01`, `BGD-FURN-01`, `BGD-SITE-01`, `BGD-LIFE-01/02`, `BGD-ORCH-01`, `BGD-AUDIT-01`, `BGD-PLAN-01`.
- Mandates: `BGD_COMPLETE_ENGINEERING_PROJECT_STANDARD_AND_SITEAPP_INTEGRATION.md` (Stage A–E), `BGD_GIS_TERRAIN_GEOLOGY_AND_INFRASTRUCTURE_EXTENSION.md` (G01–G09) — только спецификации/планы.

## 4. Что фактически не работает или не завершено

- CI красный; локальный `npm test` нестабилен по времени.
- Нет проектного/пространственного графа: `BgdDocument` описывает один объект (нет site/building/level/space/systems/ревизий проекта).
- Нет инженерной семантики: материалы PBR-only; единицы только `mm`/`deg`; `properties` — слабый bag; нет аналитических моделей/результатов.
- Нет Design Intent Layer: `edgeSelection` — 4 значения; нет селекторов топологии, feature-tree mapping, edit-by-name, восстановления/проверки дерева.
- Нет двусторонней верификации: только объём/bbox/габариты.
- Нет exchange runtime (IFC/STEP/glTF/SVG/DXF) и native-адаптеров; 9 профилей `contract-only`; `ImporterSDK` — контракт.
- Нет storage/registry/offline closure: файловый каталог + 10 MiB cap.
- Нет BGD MCP/SDK (кроме TS/браузер); `/api/mcp*` — legacy RuBIM.
- Legacy-слой (RuBIM API/конвертеры/генераторы/AI-копилот/DB) не покрыт BGD-тестами и не отделён границей.
- `sketchConstraints` не решаются; cyclic mates → `UNSUPPORTED_CONSTRAINT_SOLVER`.
- E2E/CI/часть parity-метрик (семантика/позиция портов, динамика, 10 конфигураций) не подтверждены после последних изменений.

## 5. Что обнаружено в исследованных проектах

| Проект | Ключевая находка | Лицензия |
|---|---|---|
| featuretree | feature-IR с именованными операциями; query-селекторы → picks; FreeCAD `PartDesign` emitter (`Label`=имя feature) + чтение правок по имени; `build123d`; STEP→IR (2.5D + residual + self-verify); Boolean-free IoU с CI; сборки с отдельными closures/couplings + DLS-решатель; 3MF | MIT |
| FreeCAD-ModelContext | `freecad-model-context` v1.0: объекты/params(value/unit/expression)/links/features/tip/sketch geometry/полный constraint graph/material + Markdown для LLM; семантический diff и git-драйвер; read-only | MIT |
| BHoM | oM-классы по дисциплинам + Engine-методы + Adapter Actions (Push/Pull поверх CRUD/Read-first) + `IDiffing` (`Diff`: Added/Removed/Modified) + Revit_Toolkit (Revit 2023–2027, listener/sockets) | LGPL-3.0 |
| cadrust | Rust+OCCT 8.0 (cadrum); `.cadrust.json` для CLI/браузера; persistent naming по face-history; DAG + content-key кэш (инкрементальный пересчёт); sandboxed WASM/JS add-ins; Graphviz DAG; 10-feature bracket 20 ms native/140–180 ms browser | MIT (OCCT LGPL-2.1 exc.) |
| Speckle | Project→Model→Version (immutable bundle); 2026.9: плоские объекты + типизированные отношения (`CONNECTS_TO/HOSTED_ON/BOUNDS/...`), columnar property store, SGEO геометрия через relations; `applicationId`; compare по ID; GraphQL/REST + Python/.NET SDK | Apache-2.0 (кроме EE `workspaces`,`gatekeeper`) |
| Zoo/KCL | текстовый `.kcl` как источник; модули/функции/формулы/units; `kcl-lib` executor cache (digest AST/append); MCP: lookup/evaluate/dimensions; GUI = действия над кодом | MIT |
| CADmium | Rust/truck B-rep, JSON-проект (workspace/sketch/extrusion/constraints), WASM/TS, SvelteKit/Three/Tauri; ранний прототип, репозиторий неактивен | Elastic 2.0 (сервис-ограничение) |
| STEP/ISO/NIST | AP203/214 не переносят историю/параметры; ISO 10303-55 (procedural/hybrid), -108 (params/constraints, без истории/решателя), -111 (procedural solids); AP242 Ed2: parametric/constrained, 2D sketch, tessellated, PMI, kinematics; практика коммерческих CAD ограничена | ISO/NIST |

## 6. Что можно переиспользовать

- **Идеи и патентонезависимые подходы (MIT/Apache):** символические селекторы+lowering, name↔native mapping, edit-by-name, two-sided IoU+CI, closures/DOF, semantic snapshot/constraint graph/diff, content-key cache, face-history naming, project/model/version + typed relations + `applicationId`, text DSL как поверхность, MCP «факты/размеры».
- **Внешние ядра/инструменты:** OCCT/FreeCAD/build123d/CadQuery — как адаптеры/верификаторы вне Core (соблюдать лицензии).
- **Стандарты/словари:** IFC 4.3, IDS, bSDD — как внешние карты/классификаторы/правила, не как канон.

## 7. Что нужно разработать самостоятельно

BGD-специфичные контракты, которых нет у аналогов в нужной полноте: **Design Intent Layer поверх BGD JSON**, **Project Package/Graph**, **Engineering Ontology + Quantity Registry**, **Connection Contract**, **Simulation Contract/Result Fields**, **двусторонняя верификация как конformance-критерий**, **MCP/SDK над Core**, **offline-first sync поверх логической модели BGD**. Ни один из аналогов не даёт универсального переносимого инженерного контракта, объединяющего геометрию, замысел, семантику, расчёты и происхождение без vendor lock.

## 8. Выявленные архитектурные проблемы

1. Проект-центричность отсутствует (данные компонента ≠ инженерный проект).
2. Design intent/topology/native round-trip не описан.
3. Верификация односторонняя (объём/bbox скрывает компенсирующие ошибки).
4. Инженерная семантика/величины/связи не типизированы.
5. Simulation contract и результаты отсутствуют.
6. Exchange только на уровне контрактов/профилей; нет mapping/loss runtime.
7. Хранение локальное/файловое, без ревизий проекта, CAS, offline sync.
8. Нет MCP/SDK для агентов; legacy MCP/AI-слой вне BGD.
9. Двойной стек legacy/BGD и непрозрачная граница генераторов ↔ адаптеров.
10. CI/доказательная база не замкнуты (timeout-флак, красный remote).

## 9. Новые возможности (рекомендуемые)

F-01 Design Intent Layer; F-02 persistent identity/selectors; F-03 constraint graph/solver boundary; F-04 engineering ontology/quantity registry; F-05 Connection Contract; F-06 assembly graph/mobility; F-07 Simulation Contract/Result Fields; F-08 semantic diff; F-09 two-sided verification/verdict; F-10 structured provenance; F-11 incremental recompute/content-key cache; F-12 BGD DSL (research only); F-13 engineering validation rules; F-14 distributed repository/offline sync; F-15 MCP/SDK; F-16 project graph/package; F-17 legacy quarantine; F-18 STEP→feature recovery research. Детали — [05](05_BGD_NEW_FEATURE_PROPOSALS.md).

## 10. Какие существующие задачи необходимо изменить

`BGD-027-00` (владелец CI/таймаута), `BGD-REG-01/02` (lock/closure/CAS; PG+PostGIS/SQLite), `BGD-EXCH-02` (разделить контракт/реализацию), `BGD-EXCH-03` (fixtures+harness+two-sided), `BGD-MECH-01/02` (feature-tree Label=id, edit-by-name, 3 fixtures, BRep), `BGD-DATA-01` (quantity/property registry+units+физические свойства), `BGD-SIM-01/02` (Simulation Contract/Results), `BGD-AI-01/02` (read-only/limits/approval), `BGD-VIS-01` (loss/round-trip), `BGD-BIM-01/02/03` (host/версии/feature-tree/loss), `BGD-KIN-01` (closures/DOF/solver), `BGD-REQ-01` (декларативные правила), `BGD-DOC-01` (SVG/DXF через EXCH/CONF), `BGD-PCB-01`/`ELEC` (связь с CONN-01/DATA-01), `BGD-SITE-01` (PROJ/SYNC/REG), `BGD-PLAN-01` (уточнить роль, не дублировать roadmap). Новые: `BGD-PROJ-01`, `BGD-CORE-01/02/03`, `BGD-CONF-02`, `BGD-CONN-01`, `BGD-SYNC-01`, `BGD-DSL-01`, `BGD-MECH-03`, `BGD-COMPAT-01`.

## 11. Какие задачи можно удалить или объединить

Удалять существующие задачи не требуется. Объединять имеет смысл: `CONF-02` (верификация) с harness `EXCH-03` в части общих fixtures/отчётов; владельца constraint graph и solver-контракта — `BGD-KIN-01`; не объединять концептуально разные `COLLAB-01` (workflow/review) и `SYNC-01` (offline protocol), но связать зависимостью; не создавать отдельную задачу под «persistent naming» — это часть `CORE-01/02`.

## 12. Предлагаемая целевая архитектура (кратко)

Core (чистый: schema/migration/hash/expressions/project+geometry DAG/DIL lowering/assembly/connections/validation/diff/cache/patch/provenance) + Project Package/Graph + Design Intent Layer + Verification Contract + Exchange Sidecars (EXCH-02) + Registry/Package/Sync (PG+PostGIS/SQLite/CAS) + Adapter SDK/Targets (FreeCAD/OCCT, Revit/Archicad/Renga/SketchUp/Blender/IFC/STEP/glTF/SVG/DXF) + Simulation Contract/Solver Adapters + MCP/SDK (TS/Python/C#/C++/CLI). Полная схема — [04](04_BGD_TARGET_ARCHITECTURE.md).

## 13. Обновлённый граф зависимостей

```text
P0: 027-00/CI + COMPAT-01 + CORE-01(RFC) + PROJ-01(RFC) + CONF-02(contract) → GATE-00
GATE-00 ├─ REG-01 ─ REG-02 ─ AI-01 ─ AI-02 / SDK-01
        ├─ EXCH-02 ─ EXCH-03 ─┬─ CONF-02 ─ MECH-01 ─ MECH-02 ─ MECH-03
        │                     ├─ BIM-01/02/03
        │                     ├─ VIS-01 / DOC-01
        │                     └─ CORE-02 (with CORE-01/REG-01)
        ├─ PROJ-01 ─┬─ GIS-01
        │           ├─ DATA-01 ─┬─ CONN-01
        │           │           ├─ SIM-01 ─ SIM-02
        │           │           └─ REQ-01
        │           └─ COLLAB-01 ─ SYNC-01
        ├─ CORE-03 (incremental diff/cache)
        └─ DSL-01 (research, optional)
```

## 14. Приоритетная дорожная карта (сводка)

- **P0:** закрыть Stage 02.7/CI/таймаут; `BGD-COMPAT-01`; RFC `CORE-01`, `PROJ-01`, контракт `CONF-02`; решение по `GATE-00`.
- **P1:** `REG-01` → `EXCH-02` impl/`EXCH-03` → `CONF-02` → `CORE-02` → `MECH-01/02` → `DATA-01` → `CONN-01` → `CORE-03` → `REG-02` → `AI-01/02` → BIM/VIS.
- **P2:** `SIM-01/02`, `PROJ-01` impl/vertical slice, `SYNC-01`, `COLLAB-01`, `KIN-01`, `REQ-01`, `DOC-01`, `GIS-01`, `SDK-01`.
- **P3:** `MECH-03`, `DSL-01`, GIS G01–G09, feasibility (Rust/WASM/Tauri, Onshape/Fusion/SolidWorks).

## 15. Риски и открытые вопросы

- Таймаут-флак/красный CI подрывает доказательность — закрыть первым.
- Юридические границы: LGPL (BHoM/IfcOpenShell), Elastic 2.0 (CADmium), EE-каталоги Speckle — не смешивать; MIT/Apache атрибуция.
- Соблазн «второго формата» (feature-IR/DSL) — закреплён запрет (ADR-P01/P02).
- Опасность ложных обещаний (STEP feature recovery, PMI, «намерение дизайнера») — только вердикты/residual.
- Большие данные: сетки/поля/модели не в JSON; нужен CAS/потоки.
- Открытые вопросы владельцу: приоритет P1 (DIL vs REG/EXCH), нужен ли DSL, срок/объём legacy-кварана, выбор первого native BIM-адаптера (Revit vs FreeCAD), политика approval для агентной записи, бюджет на внешние ядра/WASM.

## 16. Решения, требующие согласования владельца

1. ADR-P01…P13 ([08](08_BGD_ARCHITECTURE_DECISIONS.md)) — все `proposed`.
2. Принятие/отклонение `BGD-PROJ-01`, `BGD-CORE-01/02/03`, `BGD-CONF-02`, `BGD-CONN-01`, `BGD-SYNC-01`, `BGD-DSL-01`, `BGD-MECH-03`, `BGD-COMPAT-01`.
3. Условия `BGD-GATE-00` и разрешение на P1-реализацию.
4. Решение по legacy-слою (keep/freeze/hide/delete/migrate) по каждому маршруту/модулю.
5. Политика лицензий/внешних зависимостей и порядок проверки юридических границ.

---

## Приложения

### A. Матрица текущей реализации (сводка)
Полная — [01](01_BGD_CURRENT_STATE_AUDIT.md) и [аудит](../../audits/BGD_ARCHITECTURE_AUDIT_2026-12-31.md). Статусы: IMPLEMENTED — schema 0.1–0.5/0.6 draft, миграции, AST, DAG геометрии (web), каталог/viewer, порты/сборки (partial), reference runner (prototype); PARTIAL — 0.6, mates/solver, constraints, материалы/units, provenance, legacy parity, legacy-слой; PLANNED — project graph, exchange runtime, adapters, registry, SIM, SiteAPP, MCP; BLOCKED — CI; RESEARCH — DIL/STEP recovery/DSL.

### B. Сравнительная матрица внешних проектов
Полная — [02](02_BGD_EXTERNAL_RESEARCH.md) §1. Лицензии проверены: MIT (featuretree, ModelContext, cadrust, Zoo), LGPL-3.0 (BHoM), Apache-2.0 + EE (Speckle), Elastic 2.0 (CADmium), Apache-2.0 (build123d/CadQuery), ISO/NIST (STD-01).

### C. Матрица совместимости
Полная — [07](07_BGD_COMPATIBILITY_MATRIX.md). Кратко: web — verified-runtime; FreeCAD reference — prototype; все остальные форматы/цели — contract-only/planned/research; ни один CAD/BIM/exchange-профиль не имеет права `verified` без fixtures + прогона + loss report + двусторонней проверки.

### D. Перечень новых функций
F-01…F-18 ([05](05_BGD_NEW_FEATURE_PROPOSALS.md)).

### E. Перечень изменённых/новых задач
Новые: `BGD-PROJ-01`, `BGD-CORE-01/02/03`, `BGD-CONF-02`, `BGD-CONN-01`, `BGD-SYNC-01`, `BGD-DSL-01`, `BGD-MECH-03`, `BGD-COMPAT-01`. Изменяемые: см. §10 и `TASK_GRAPH.md` (детальная таблица).

### F. Перечень новых ADR
ADR-P01…P13 ([08](08_BGD_ARCHITECTURE_DECISIONS.md)).

### G. Изменённые/созданные файлы (этот комплект)
`docs/architecture-review/2026-12-31/00…08` (новые), обновлены `TASK_GRAPH.md`, `docs/roadmap.md`, `docs/architecture.md`, `docs/capability-matrix.md`, `ROADMAP.md`, `ADAPTER_REGISTRY.md`, `README.md`, `CHANGELOG.md`.

### H. Результаты тестирования
См. §1 и [01](01_BGD_CURRENT_STATE_AUDIT.md) §1: typecheck pass, lint pass, `npm test` 69/70 (timeout-флак; с увеличенным timeout 15/15). Кодовые изменения в этом цикле не вносились — только документация/граф задач; повторный полный прогон не требуется, но CI/таймаут должны быть закрыты в P0.

### I. Ссылки на исходники и доказательства
- BGD: `packages/core/src/{types,compile,expression,migration,schema,repository,patch,resolve-*}.ts`, `packages/adapter-sdk/src/profiles.ts`, `packages/adapter-three/src/{builder,geometry-05}.ts`, `spec/0.5`, `spec/0.6`, `tests/*`, `reports/STAGE_02_7_EVIDENCE.md`, `reports/stage-02-7-cad-reference.json`, `catalog/parity-report.json`, `docs/EXCHANGE_FORMATS_BASELINE.md`, `docs/RFC-EXCH-02_...md`, `docs/legacy-loss-matrix.md`.
- featuretree: `ir.py`, `step_recognize.py`, `fc_build.py`, `fc_read.py`, `roundtrip.py`, `assembly_ir.py`, `assembly_kin.py`, `cad_verify.py`, `iou_check.py`, `threemf_emit.py`, `SKILL.md`, `LICENSE` (MIT).
- FreeCAD-ModelContext: `README.md`, `SCHEMA.md`, `LICENSE` (MIT).
- BHoM: `BHoM/README.md`, `BHoM_Engine/README.md`, `BHoM_Adapter/README.md`, `Revit_Toolkit/README.md`, `LICENSE` (LGPL-3.0); `BHoM_Engine/Diffing_Engine/Compute/IDiffing.cs`, docs `Adapter-Actions`.
- cadrust: `README.md`, `Cargo.toml`, `LICENSE` (MIT).
- Speckle: `speckle-server/LICENSE` (Apache-2.0 + EE dirs), `README.md`, docs `developers/object-model/overview`, `key-concepts`, `connectors/overview`.
- Zoo/KCL: `KittyCAD/modeling-app/README.md`, `rust/kcl-lib/README.md`, `LICENSE` (MIT), docs `zoo.dev/docs/kcl`.
- CADmium: `README.md`, `LICENSE.md` (Elastic 2.0), `Cargo.toml`.
- STD-01: NISTIR 7433 PDF; ISO 10303-55/108/111/242 страницы ISO; ap242.org; MBX recommended practices.
- Доп.: OCCT docs, build123d/CadQuery LICENSE, EnergyPlus LICENSE.txt, buildingsmart IFC/IDS/bSDD, modelcontextprotocol.io, arXiv:2412.13810.
