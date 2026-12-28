# BGD Conformance & Evidence Policy

Статус: техническая политика проверок, без заявления о сертификации. Базовые правила согласованы со Stage 02.7: [functional baseline 202dcbfb](https://github.com/rubimtech/BGDstandart/commit/202dcbfb2c372a06af7d637910a02a4a4a5d3475), [отчёт gate](reports/STAGE_02_6_GATE.md).

## 1. Что проверяется

Раздельные уровни: parse/schema; semantic validation (units, references, constraints, limits); deterministic IR; source/target representation; native editability; import/export round-trip; runtime/behavior; assembly/ports; UI; solver results и operational safety. Успех на одном уровне не доказывает другой.

| Status | Значение |
|---|---|
| planned | Идея/задача, реализация отсутствует или не подтверждена. |
| contract-only | Schema/API/profile/mapping есть; runtime в целевой системе не доказан. |
| implemented & unverified | Код есть; необходимая проверка не выполнена или нет доказательства. |
| implemented & tested | Заявленный subset проверен воспроизводимыми тестами, указать среду и SHA. |
| verified-runtime | Конкретный target/runtime/version фактически проверен, только заявленный subset. |
| blocked | Внешнее/внутреннее препятствие, указать причину, scope и способ снятия. |
| unsupported/approximation | Операция не поддержана или представлена явно приближённо, с диагностикой. |

Статус профиля не распространяется автоматически на все версии платформы или все документы.

## 2. Evidence-based parity

Для каждого объекта и сопоставимой конфигурации: independently measured source/target, source hashes, schema/IR version, adapter/kernel version, input overrides/type/runtime seed/time, coordinate/unit mapping, measurement values, deltas, units, declared tolerance policy, evidence artifact, test/status. Сравнивать реальные вычисленные активные порты, а не число JSON records.

- Geometry: bounds/positions, ключевые размеры, отверстия, topology, объём там, где он осмыслен.
- Parametrics: физические инварианты в нескольких валидных конфигурациях; изменения downstream geometry, port poses, BOM/2D.
- Assemblies: pinned refs, closure, instances, transforms, anchors, mating constraints, collisions при соответствующем заявлении.
- Behavior/UI: events, state/values, actual bindings, deterministic scenarios.
- 2D/UGO: scale, symbols, coordinates, styles and port associations.
- Visual: matched camera/light/viewport/seed and ROI/silhouette checks. Похожее изображение не доказывает инженерное равенство.
- Flows/solver: provenance, fidelity, units, input fingerprint, convergence/validity и проверка эталона; прогноз и измерение раздельны.

Statuses per metric: equivalent, within-tolerance, partial, unsupported, unverified, not-applicable (with rationale). Full-parity только если обязательные применимые проверки прошли и нет существенных известных потерь; согласованные косметические отличия отражаются отдельно. Не выводить equivalent из наличия поля или отсутствия knownLosses. Не выводить measured bounds из исходных W/D/H. Negative tests с искусственно смещённым портом/размером/состоянием должны обнаруживать нарушение. Не принимать иной типоразмер как совпадение.

## 3. Геометрическая точность и CAD

Различать engineering nominal/manufacturing tolerances, solver numerical tolerance, mesh tessellation chordal/angular error. Устанавливать пороги до теста, по назначению/источнику; не корректировать после failure под результат.

Independent CAD conformance: аналитические reference computations и реальный FreeCAD/OCCT/другой проверенный CAD kernel на зафиксированных версиях, фактическое построение точных тел, проверка валидности/topology/volume/dimensions/ports. Three.js triangles не становятся BRep путём смены названия. Минимальные fixtures: втулка, фланец, болт, отвод, переход, вложенная сборка; конфигурации, отрицательные примеры. STEP/FCStd export и редактируемость/round-trip — отдельная проверка в целевой системе; reference runner не считается production adapter.

## 4. Conformance report (логический контракт)

Для каждой проверки: checkId, taskId, baselineSha, sourceDefinitionId/revision/hash, schemaVersion, irHash, target/profile/version, adapterVersion, config, referenceMethod/source, expected, actual, delta, units, toleranceRule/version, status, diagnostics, evidencePaths, run environment/command, timestamp. Формат JSON версии обсуждается через RFC; не создавать второй parity generator. Отсутствие результата — unverified/blocked, не условный pass.

Для целевого адаптера: declared operations / measured supported subset / native vs approximated / preservation (geometry, parameters, ports, assembly, UI, behavior) / loss report / exact target versions. [Реестр](ADAPTER_REGISTRY.md) содержит статусы и pointers; runtime capability matrix обновляется вместе с доказательствами.

## 5. Gate и регрессия

- JSON-only clean install, lint/typecheck/unit/conformance/build/E2E, reproducible CI и security checks. Remote CI только по фактическому SHA; результат локального теста не подменяет remote.
- Отдельные gates web/JSON и CAD-native, затем owner decision. P0, критическая ошибка, непроверенные существенные claims или ошибочный port generator — не pass.
- Независимая проверка должна отличаться от алгоритма проверяемого адаптера; golden fixture не пересоздаётся автоматически для сокрытия изменений.
- Результаты несовместимости, blocked SDK, approved deviations и unsupported cases видимы потребителю. Не заставлять все платформы поддерживать все операции.
- Стабильный профиль подтверждается владельцем, а не автоматически тестом. Не заявлять официальную сертификацию IFC/ Revit/ CAD-поставщиком без отдельной процедуры.
