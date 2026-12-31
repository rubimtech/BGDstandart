# 06 — BGD Roadmap Proposal (P0–P3)

**Статус:** предложение (PROPOSED), не отменяет `docs/roadmap.md` и `BGD-GATE-00`; после одобрения владельцем переносится в `docs/roadmap.md`/`TASK_GRAPH.md`. **Дата:** 2026-12-31.

## 1. Принципы последовательности

1. Не запускать зависимые контракты параллельно: сначала общий контракт/владелец, затем реализация.
2. Не повышать `verified-runtime`/`verified` без fixture + реального прогона (ядро/хост/браузер) + отчёта.
3. Каждая реализация расширяет существующие контракты (BGD JSON, Core IR, EXCH sidecar), а не создаёт новый формат хранения.
4. Legacy/BIM-код с несовместимыми лицензиями (LGPL, Elastic, EE) не смешивается с BGD-кодовой базой.

## 2. P0 — критические архитектурные основы (до новых stage-работ)

| ID | Задача | Зависимости | Deliverable / критерии | Оценка |
|---|---|---|---|---|
| `P0-1` | Диагностика/починка CI и тест-таймаута Stage 02.7; закрытие `BGD-027-*` и `BGD-GATE-00` | — | `npm test` стабильно 70/70 (или зафиксирован timeout-бюджет); удалённый CI зелёный/диагностирован; оставшиеся parity/CAD-фикстуры закрыты или явно сужены; решение владельца по gate | 2–4 дня |
| `P0-2` | `BGD-COMPAT-01`: инвентаризация и граница legacy RuBIM | — | Таблица маршрутов/модулей/зависимостей + решение (keep/freeze/hide/delete/migrate), ADR; сборка/тесты не сломаны | 1–2 дня |
| `P0-3` | `BGD-CORE-01`: RFC Design Intent Layer | P0-1 (baseline), CAD-01 | RFC (feature identity, селекторы, mapping, edit-by-name, verdict, non-goals, миграция); ревью Core/CONF/adapters | 2–3 дня (docs) |
| `P0-4` | `BGD-PROJ-01`: RFC/scope Project Package/Graph | P0-1, PLAN-01 | RFC-заготовка: project/site/building/level/space/system/revision/lazy; границы с REG/GIS/COLLAB; без дублирования BgdDocument | 2–3 дня (docs) |
| `P0-5` | `BGD-CONF-02`: контракт двусторонней верификации | 027-04, 027-02 | Вердикт-контракт `VERIFIED/PARTIAL/REFUSED` + метрика (IoU/CI или symdiff) + допуски + тесты; без изменения Core | 2–3 дня (docs/prototype) |

**Gate P0:** без решения владельца по P0-1/P0-2 и принятия RFC P0-3/P0-4 реализация P1 не начинается.

## 3. P1 — необходимые функциональные расширения (после GATE-00)

| Порядок | ID | Задача | Зависимости | Deliverable / критерии | Оценка |
|---|---|---|---|---|---|
| 1 | `BGD-REG-01` | Immutable revisions, dependency lock/closure, offline package | GATE-00 | Контракт + реализация упаковки/распаковки, SHA-256, конфликты/циклы/недостающие зависимости; negative-тесты | 1–2 нед |
| 2 | `BGD-EXCH-02` (impl) | Реализация принятого sidecar-контракта (manifest/mapping/report) + валидаторы | GATE-00, REG-01, GIS-01 | Схемы/валидаторы, canonical hash RFC 8785, identity mapping, loss dispositions, fixtures | 2–3 нед |
| 3 | `BGD-EXCH-03` | Exchange fixture pack + round-trip harness | EXCH-02 | License-clean fixtures (source/hash/expected-mapping/losses/semantics/negative); источник неизменен; отчёт | 2–3 нед |
| 4 | `BGD-CONF-02` | Двусторонняя верификация в harness | 027-04, 027-02, EXCH-03 | Прототип IoU/CI/symdiff + tree-check; инварианты на компенсирующие ошибки; отчёты | 1–2 нед |
| 5 | `BGD-CORE-02` | Feature mapping/read-back sidecar + протокол patch | CORE-01, EXCH-02, REG-01 | Схемы/валидаторы, edit-by-name → `applyBgdPatch(expectedRevision)`, конфликты/диагностика | 2–3 нед |
| 6 | `BGD-MECH-01` | FreeCAD/OCCT native subset с feature tree | GATE-00, 027-04, CORE-01/02, EXCH-02/03, REG-01 | Реальный FreeCAD-прогон: native Label = BGD feature id; capability/loss report; 6 fixtures; двусторонняя проверка | 3–4 нед |
| 7 | `BGD-MECH-02` | Расширение точной геометрии и параметрики MECH | MECH-01, CONF-02 | Резьба/болт/отвод/сборка; BRep-проверка; loss-отчёты; отдельные тесты | 2–4 нед |
| 8 | `BGD-DATA-01` | Quantity/Property Registry + физические свойства материалов | GATE-00, PROJ-01 (контекст) | Реестр величин/единиц/конверсий; типизированные свойства; unknown≠0; фикстуры 2–3 дисциплин | 2–3 нед |
| 9 | `BGD-CONN-01` | Connection Contract (резьбы/фланцы/пресс/разъёмы/клеммы/отводы/крепления) | DATA-01, KIN-01, EXCH-02 | RFC + схема/валидатор правил совместимости; fixtures; loss-отчёт адаптера | 2–3 нед |
| 10 | `BGD-CORE-03` | Semantic diff + incremental recompute/content-key cache | CORE-01, REG-01, CONF-02 | Ключи/кэш/инвалидация; diff-контракт; тесты; бенчмарк | 2–3 нед |
| 11 | `BGD-REG-02` | PG+PostGIS registry/API + SQLite offline профиль | REG-01, PROJ-01, GIS-01 | API/схема/миграции/индексы; round-trip логического проекта между профилями; тесты | 3–4 нед |
| 12 | `BGD-AI-01` | MCP над Core | REG-01/02, CORE-01, CONF-02 | Типизированные инструменты discover/validate/compile/measure/diff/patch; лимиты/безопасность; контрактные тесты | 2–3 нед |
| 13 | `BGD-AI-02` | Validation/report tools + patch approval policy | AI-01, REQ-01 | Валидация/отчёты/аудит; read-only по умолчанию; approval для записи | 1–2 нед |
| 14 | `BGD-BIM-01/02/03` | Revit/Archicad/Renga (по одному) | adapter-sdk, EXCH-02/03, CONF-02 | Реальные адаптеры с host-проверкой; capability/loss; 1 адаптер за раз | 3–6 нед каждый |
| 15 | `BGD-VIS-01` | glTF/GLB адаптер (import/export) | EXCH-02/03, CONF-02 | BGD scene↔glTF с сохранением иерархии/материалов/TRS; loss report; fixtures | 2–3 нед |

## 4. P2 — важные возможности платформы

| ID | Задача | Зависимости | Ключевой результат |
|---|---|---|---|
| `BGD-SIM-01` | Simulation Contract (Case/Solver/BC/Mesh/Config) | DATA-01, REG-01, PROJ-01 | RFC + схемы + валидаторы; vendor-neutral case |
| `BGD-SIM-02` | Result Fields/TimeSeries + adapters (OpenFOAM/CalculiX/… минимум 1–2) | SIM-01, REG-01 | Результаты с provenance/uncertainty; fixtures с аналитическим ответом |
| `BGD-PROJ-01` (impl) | Project Graph/Package + минимальный vertical slice | REG-01, GIS-01, DATA-01 | Проект → здание → уровень → экземпляр → система → документ → результат |
| `BGD-SYNC-01` | Offline-first sync/merge/conflict | REG-02, PROJ-01, COLLAB-01 | Change set, merge, restore, отчёты конфликтов |
| `BGD-COLLAB-01` | Revision compare/review/workflow contracts | PROJ-01, CORE-03, REG-02 | Diff/комментарии/ревью-контракт (UI — отдельно) |
| `BGD-KIN-01` | Constraint graph/closures/mobility/solver contract | CORE-01, DATA-01 | 4-bar/planetary fixtures; DOF; внешний solver |
| `BGD-REQ-01` | Engineering Validation Rules | PROJ-01, DATA-01, IDS-ориентир | Rule set + validator + отчёт |
| `BGD-DOC-01` | SVG/DXF документация | EXCH-02/03, CONF-02 | Import/export с сохранением слоёв/текста/вектора; loss report |
| `BGD-GIS-01` | CRS/геодезия/участок | PROJ-01 | CRS/датум/вертикаль; тесты round-trip |
| `BGD-SDK-01` | Python/C#/C++/CLI SDK-профили | CORE-01, AI-01 | Генерация/тонкие обёртки; контрактные тесты |

## 5. P3 — перспективные исследования (без права менять Core)

| ID | Тема | Зависимости | Выход |
|---|---|---|---|
| `BGD-MECH-03` | STEP→feature recovery (2.5D+refusal classes) | MECH-02, CORE-01, EXCH-03 | Отчёт с метриками/выборкой/ограничениями; решение |
| `BGD-DSL-01` | Нужен ли BGD DSL поверх JSON | CORE-01, AI-01 | Research + прототип/отказ; один канон — JSON |
| `BGD-GIS-01`+ | GIS/геология/подземные сети (G01–G09) | PROJ-01, GIS-01 | По отдельным RFC/задачам mandate |
| `CAD-03/доп.` | Rust/WASM/Tauri, Manifold/Truck/CGAL, Onshape/Fusion/SolidWorks feasibility | — | Feasibility-записки с лицензиями/ограничениями |

## 6. Изменения существующих задач (что менять/объединять/не удалять)

| Существующая задача | Предлагаемое изменение | Причина |
|---|---|---|
| `BGD-027-00…05` | Закрыть/зафиксировать evidence; `027-00` — владелец починки таймаута/CI | P0-1 |
| `BGD-GATE-00` | Оставить как есть; решение владельца после P0-1/P0-2 | gates не ослаблять |
| `BGD-PLAN-01` | Уточнить: инвентаризация/границы, не альтернативный roadmap; вход для `PROJ-01` | устранить дублирование |
| `BGD-REG-01` | Расширить: lock/closure + content-addressed assets/offline package | нужен для EXCH/CORE-02/SIM |
| `BGD-REG-02` | Расширить: PG+PostGIS + SQLite профиль, API/версии; связь с `SYNC-01` | mandate §5 |
| `BGD-EXCH-02` | Разделить: контракт (выполнен) vs реализация (P1-2) с явным владельцем sidecar | не дублировать mapping/loss |
| `BGD-EXCH-03` | Расширить: fixtures + round-trip harness + двусторонняя проверка | CONF-02 |
| `BGD-MECH-01` | Расширить: нативное дерево (Label = feature id), edit-by-name, capability/loss, двусторонняя проверка | DIL/CAD-01 |
| `BGD-MECH-02` | Расширить: резьба/болт/отвод/сборка, BRep-эвивалентность | закрыть 3 незавершённые fixtures |
| `BGD-DATA-01` | Расширить: property/quantity registry + units + физические свойства материалов; источник/неопределённость | закрыть PBR-only/mm-deg разрыв |
| `BGD-SIM-01/02` | Привести формулировки к Simulation Contract/Results из `04`/`05` | исключить расхождение с новыми контрактами |
| `BGD-AI-01/02` | Расширить: read-only по умолчанию, `expectedRevision`, лимиты, отчёты-доказательства; запрет «вся модель в контекст» | безопасность/масштаб |
| `BGD-VIS-01` | Добавить: loss report/round-trip и обязательную двустороннюю проверку | CONFORMANCE §6 |
| `BGD-BIM-01/02/03` | Добавить: host-тесты, фиксацию версий SDK, feature-tree/loss, запрет verified без evidence | quality |
| `BGD-KIN-01` | Расширить: constraint graph, closures, DOF/mobility, внешний solver-контракт | F-03/F-06 |
| `BGD-REQ-01` | Уточнить: декларативные validation rules (IDS-подобные), не дублировать schema validation | F-13 |
| `BGD-DOC-01` | Уточнить: SVG/DXF через EXCH-02/03 + CONF-02; не legacy `lib/cad-converter` | exchange |
| `BGD-PCB-01`/`BGD-ELEC-*` | Связать с `CONN-01`/`DATA-01` (электрические разъёмы/клеммы — Connection Contract) | избежать дублирования |
| `BGD-SITE-01` | Связать с `PROJ-01`, `SYNC-01`, `REG-02`; граница authz в SiteAPP | distrib. |
| `BGD-UX/UI-01/02`, `CAT-01`, `MFG/COST/FURN/MACH/XD0M`, `COLLAB-01`, `LIFE-01/02`, `AUTO-01`, `ORCH-01`, `AUDIT-01` | Оставить, привязать зависимости к новым контрактам; пересмотреть порядок после P1 | roadmap consistency |

**Удалять ничего не требуется.** Возможные объединения: `BGD-EXCH-02` (контракт) ≠ реализация — не объединять, а разделить владение; `BGD-KIN-01` и constraint solver contract — одна задача-владелец; `BGD-COLLAB-01` и `SYNC-01` — разные слои (collab UI/workflow vs sync protocol), но `SYNC-01` зависит от `COLLAB-01`/`REG-02`.

## 7. Критические пути и DoD

- **Критический путь A (ядро):** P0 → GATE-00 → REG-01 → EXCH-02/03 → CONF-02 → CORE-02 → MECH-01 → MECH-02.
- **Критический путь B (семантика):** P0 → PROJ-01 → DATA-01 → CONN-01/SIM-01 → SIM-02.
- **Критический путь C (агенты):** REG-01/02 → AI-01 → AI-02/SDK-01.
- **DoD для любой задачи:** обновлены контракт/схема/валидатор; положительные и отрицательные тесты; fixture/эталон; отчёт с фактическим прогоном и версиями; обновлены `TASK_GRAPH`/roadmap/capability matrix; нет регрессий существующих 70 тестов; нет утверждений `verified` без реального прогона.

## 8. Оценка совокупная (ориентир)

P0: 1–2 недели (docs + CI/тест). P1 (1–15): 2–4 месяца при 1–2 инженерах; порядок и объём зависят от решения по GATE-00. P2/P3 — после P1, по отдельным RFC. Оценки грубые, для планирования; уточняются владельцем.
