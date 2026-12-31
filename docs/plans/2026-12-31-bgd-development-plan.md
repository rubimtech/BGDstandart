# BGD Development Plan — 2026-12-31

**Основание:** [архитектурный аудит](../audits/BGD_ARCHITECTURE_AUDIT_2026-12-31.md), [исследование CAD-01 / featuretree](../research/CAD-01_FEATURETREE.md).  
**Baseline:** `work/stage-027-standard-conformance` @ `4105940` + незакоммиченные изменения Stage 02.7.  
**Правило:** план не отменяет [gates](../roadmap.md) и не является разрешением на реализацию. Существующие ID сохраняются; новые ID предложены в [TASK_GRAPH.md](../../TASK_GRAPH.md) как `proposed`. Статус готовности — только по критериям [CONFORMANCE.md](../../CONFORMANCE.md) и Definition of Done в [process.md](../agent-rules/process.md).

## 1. Приоритеты

- **P0 — закрыть Stage 02.7 / G0-предпосылки** (доказательства, CI, детерминизм тестов) и принять решения по двум архитектурным развязкам: legacy-слой и Design Intent Layer.
- **P1 — после G0:** persistence/package closure → exchange-реализация → CAD-пилот с feature-tree → MCP/SDK. Это разблокирует остальные направления.
- **P2 — домены и вертикали:** BIM/IFC, glTF/DOC, расчёты, автоматизация, GIS, SiteAPP.
- **R — исследовательские/документационные треки**, допустимые параллельно без изменения Core: DIL-RFC, двусторонняя верификация, STEP-восстановление.

## 2. P0 — ближайший шаг (до любых новых stage-работ)

| # | Задача | ID (существующий / новый) | Зависимости | Deliverable | Критерии готовности (DoD) |
|---|---|---|---|---|---|
| P0-1 | Закрыть evidence Stage 02.7 и GATE-00 | `BGD-027-00…05`, `BGD-GATE-00` | — | Актуализированные parity/CAD/security отчёты; исправленный `npm test` | `npm test` стабильно зелёный на стандартном timeout (70/70) или зафиксирован timeout-бюджет; удалённый CI диагностирован и зелёный (или документирована причина); остаточные parity-метрики (10 конфигураций, семантика/позиция портов, динамика/2D/УГО) и 3 CAD-fixtures (болт, отвод, сборка) закрыты либо явно сужены решением владельца; `BGD-GATE-00` — документированное решение |
| P0-2 | Quarantine legacy RuBIM-слоя | `BGD-COMPAT-01` (новый, CONF) | — | Инвентаризация legacy API/компонентов/lib/зависимостей, матрица «нужно / мигрировать / удалить / скрыть», ADR о границе | Явно перечислены все legacy-маршруты (`/api/convert`, `/api/library/*`, `/api/mcp*`, `/api/plugin/*`, `/api/ai/*`, `/api/schemes`, `/api/studio/*`), компоненты и npm-зависимости; для каждого — владелец и решение; никакой legacy-маршрут не выдаётся за BGD-возможность; тесты/скрипты не ломаются |
| P0-3 | Принять направление Design Intent Layer (RFC) | `BGD-CORE-01` (новый, CORE) | P0-1 (baseline), CAD-01 | RFC: feature identity, символические селекторы топологии, mapping feature↔native, round-trip правок, вердикт-модель; non-goals | RFC по шаблону (motivation, scope, non-goals, schema proposal, examples, invalid/edge cases, migration, security/performance, rollout/rollback, ownership, author/reviewers); явно указано, что не меняет `BgdDocument`/IR без отдельного schema-RFC; ревью Core/CONF/vendor-адаптеров |
| P0-4 | Зафиксировать план по проектному графу | `BGD-PROJ-01` (новый, CORE) | P0-1, `BGD-PLAN-01` | RFC-заготовка / scope-документ: project/package/spatial/system graph, identity, revisions, lazy loading | Согласованы границы с `BGD-REG-01/02`, `BGD-GIS-01`, `BGD-COLLAB-01`, EXCH; нет второго формата пакета; определены минимальные fixtures будущего Stage C |

**Примечание по P0-1:** баг времени теста (5 c на построение всего каталога) — не косметика: он делает `npm test` и CI недетерминированными. Исправление — в test-конфигурации/сценарии теста с сохранением покрытия, не ослаблением проверки.

## 3. P1 — после GATE-00

| # | Задача | ID | Зависимости | Deliverable | Критерии готовности |
|---|---|---|---|---|---|
| P1-1 | Immutable revisions, dependency closure, offline package | `BGD-REG-01` | GATE-00 | Контракт/реализация lock-файла и офлайн-замыкания для каталога/сборок | Повторяемая упаковка с SHA-256, детекция конфликтов/циклов/недостающих зависимостей; отрицательные тесты; совместимость с текущим JSON-first каталогом |
| P1-2 | Sidecar exchange-контракт и валидаторы | `BGD-EXCH-02` (implementation), `BGD-EXCH-03` | GATE-00, REG-01, GIS-01 | Схемы package/mapping/report, независимые валидаторы, fixture pack, negative tests | Детерминированные canonical hash (RFC 8785), identity mapping и loss report проходят positive/negative fixtures; source bytes неизменны; нет второго asset store |
| P1-3 | Двусторонняя верификация геометрии | `BGD-CONF-02` (новый, CONF) | 027-04, 027-02 | Verdict-контракт (`VERIFIED/PARTIAL/REFUSED`), Boolean-free IoU с CI и двусторонняя проверка для CAD/меша | Инвариантные тесты (компенсирующие over/under-cut обнаруживаются); фиксированные seed/допуски; интеграция в отчёты conformance; запрет volume-only |
| P1-4 | FreeCAD native subset + feature tree | `BGD-MECH-01`, `BGD-MECH-02` | GATE-00, 027-04, CORE-01/02, EXCH-02/03, REG-01/02 | Эмиттер/ридер дерева FreeCAD: BGD feature id ↔ native Label, запись/чтение правок по имени, loss report; покрытие 6 CAD-fixtures | Реальный прогон FreeCAD/OCCT с зафиксированными версиями; native-дерево проверяется по имени/типу/значению; повторный импорт STEP/FCStd сохраняет источник и отчёт; двусторонняя проверка геометрии (CONF-02) |
| P1-5 | Контракт feature mapping / read-back | `BGD-CORE-02` (новый, CORE) | CORE-01, EXCH-02, REG-01 | Sidecar-схемы/валидаторы карты «BGD feature ↔ native feature» и протокола правок | Правки по имени сопоставляются и дают предложение `applyBgdPatch` с `expectedRevision`; конфликты/неизвестные параметры — диагностика; round-trip fixture |
| P1-6 | MCP over Core (read-only → patch) | `BGD-AI-01`, `BGD-AI-02` | GATE-00, REG-02 | Типизированные инструменты discover/get/validate/compile/measure/patch/package | Инструменты работают над Core без vendor-зависимостей; лимиты/безопасность/expectedRevision; контрактные тесты |
| P1-7 | Native BIM/CAD адаптеры | `BGD-BIM-01/02/03`, `BGD-VIS-01` | GATE-00, adapter/conformance contracts, EXCH-02/03 | Реальные адаптеры по одному за раз с capability matrix и loss reports | Ни одного `verified` без host/kernel прогона, fixture и round-trip/loss-отчёта; версии SDK/ядра зафиксированы |

## 4. P2 — доменные и вертикальные направления (после соответствующих контрактов)

| Направление | Задачи / владелец | Ключевые разрывы из аудита |
|---|---|---|
| Проект и пространство | `BGD-PROJ-01`, `BGD-GIS-01`, `BGD-COLLAB-01`, `BGD-SITE-01` | Нет project/site/building/level/space/systems; CRS/геодезия; revisions |
| Инженерные данные | `BGD-DATA-01`, `BGD-UI-01` | PBR-материалы вместо физических свойств; реестр величин и единиц |
| Каталоги/конфигурации | `BGD-CAT-01`, `BGD-UI-01` | Варианты/выбор типоразмеров; отсутствие контракта property registry |
| Документация и обмен | `BGD-DOC-01`, `BGD-VIS-01` | SVG/DXF/glTF только контрактно; связь листов с исходными объектами |
| Расчёты и симуляция | `BGD-SIM-01/02`, `BGD-AUTO-01`, `BGD-LIFE-01/02` | Нет solver-профилей/полей/результатов; runtime-безопасность |
| Производство/стройка/мебель/электроника | `BGD-MFG-01`, `BGD-COST-01`, `BGD-FURN-01`, `BGD-PCB-01`, `BGD-MACH-01`, `BGD-XDOM-01` | Зависимости от геометрии/каталогов/документации |
| Независимый аудит | `BGD-AUDIT-01` | Финальная проверка заявленных профилей |

## 5. Research-трек (параллельно, без права менять Core)

| # | Тема | ID | Зависимости | Выход |
|---|---|---|---|---|
| R-1 | Design Intent Layer RFC | `BGD-CORE-01` | аудит, CAD-01 | RFC + открытые вопросы (см. CAD-01 §6) |
| R-2 | Двусторонняя метрика для web-mesh и BRep | `BGD-CONF-02` | 027-04 | Прототип проверки + отчёт о порогах |
| R-3 | STEP → feature recovery (2.5D-prismatic, refusal classes) | `BGD-MECH-03` (новый, MECH) | MECH-02, CORE-01, EXCH-03 | Spike-отчёт: NIST/собственные fixtures, вердикты, residual; без production-claim |
| R-4 | Onshape/Fusion/SolidWorks feasibility | в рамках adapter registry | MECH-01, CORE-02 | Feasibility-записка с ограничениями лицензий/runtime; без обещаний |

## 6. Зависимости (сводно)

```text
GATE-00 ─┬─> REG-01 ─> REG-02 ─> AI-01/02
         ├─> EXCH-02 ─> EXCH-03 ─┬─> MECH-02 / BIM-03 / VIS-01 / DOC-01
         │                       └─> MECH-03 (research)
         ├─> CORE-01 (RFC) ─> CORE-02 ─> MECH-01/02 (feature tree/read-back)
         ├─> CONF-02 (two-sided verification) ─> MECH-02 / conformance reports
         ├─> PROJ-01 ─> GIS-01 / COLLAB-01 / SITE-01
         └─> DATA-01 / UI-01 / CAT-01 / SIM-01 ...
P0 (02.7 evidence, COMPAT-01, CORE-01 draft) ─> GATE-00
```

Ключевое правило: не начинать реализацию форматов/адаптеров до принятия их общих контрактов (EXCH-02/03, CORE-01/02, CONF-02); не начинать Stage 03 до решения владельца по GATE-00.

## 7. Риски и меры

| Риск | Мера |
|---|---|
| Таймаут-флак теста и красный удалённый CI | P0-1: исправить бюджет/нагрузку теста, диагностировать CI, зафиксировать воспроизводимость |
| Смешение legacy RuBIM и BGD | P0-2: явная граница, маркировка, план вывода; не считать legacy-код доказательством BGD-возможностей |
| «Анти-форматный» дрейф: Design Intent как второй формат | P0-3/CORE-01: только расширение существующих контрактов и sidecar-пакетов; non-goals в RFC |
| Объёмный критерий скрывает ошибки восстановления | P1-3/CONF-02: двусторонняя проверка + CI-интервалы; запрет volume-only |
| Ошибочная уверенность в STEP/feature recognition | R-3: явные refusal classes, residual, «эквивалентность ≠ намерение» |
| Лицензионные/атрибуционные вопросы при переносе идей | MIT-атрибуция в `NOTICE`/docs; код featuretree не вендорить без проверки |
| Слишком ранняя реализация адаптеров | Соблюдать gates; один адаптер за раз, с host/kernel evidence |

## 8. Что делать дальше (короткий чек)

1. Исправить timeout-флак теста и перепроверить `npm test` (`P0-1`).
2. Оформить `BGD-COMPAT-01` (инвентаризация legacy-слоя) и `BGD-CORE-01` (RFC DIL) — docs-only.
3. Закрыть оставшиеся evidence Stage 02.7 и вынести `BGD-GATE-00` на решение владельца.
4. После GATE-00 — `REG-01` и `EXCH-02/03`, параллельно прототип `CONF-02`.
5. Затем `MECH-01` + FreeCAD feature-tree пилот с двусторонней проверкой.
