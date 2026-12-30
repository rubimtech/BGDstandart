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

## 6. Обменные форматы: верификация и сохранность исходных данных

Для **IFC, STEP/ISO 10303-21, glTF/GLB, SVG и DXF** фиксируется официальная спецификация и обязательная проверка сохранности при конвертации в BGD и обратно. Наличие target profile, импортера или успешного экспорта без сравнения с источником не считается доказательством. До независимых fixtures, round-trip и отчёта с SHA/версией статус формата остаётся `contract-only`/`planned`, а не `verified-runtime`.

| Формат | Официальное описание | Что обязательно сохранять и контролировать при импорте в BGD |
|---|---|---|
| IFC | [buildingSMART IFC 4.3.2.0](https://ifc43-docs.standards.buildingsmart.org/), [обзор IFC / ISO 16739-1:2024](https://www.buildingsmart.org/standards/bsi-standards/industry-foundation-classes/) | Версия schema и заголовок файла; IFC GUID/GlobalId; классы/типы и наследование; spatial hierarchy и placements/transforms; property sets, quantities, classifications, materials; relationships (containment, aggregation, type/occurrence); geometry/representations; units/CRS; привязки портов и коннекторов; неподдержанные сущности и исходные извлечения. |
| STEP (ISO 10303-21) | [ISO 10303-21:2016](https://www.iso.org/standard/63141.html) | Имя и версия AP/EXPRESS schema; product/assembly structure; имена и идентификаторы; единицы и координатные системы; placements/transforms; BRep topology/geometry; материалы/цвета; PMI/GD&T и прочие поддерживаемые данные. Оригинал STEP сохраняется как immutable asset с SHA-256; mesh не выдаётся за BRep; потеря параметрики/истории построения отражается в loss report. |
| glTF/GLB | [Khronos glTF 2.0 Specification](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html) | Scene/node hierarchy; TRS/matrix; meshes/attributes/indices; materials/PBR/textures; animations/skins/cameras; `extensionsUsed`/`extensionsRequired`; `extras`; внешние ссылки и bufferView. Явно конвертировать Y-up meters → BGD Z-up mm; считать glTF render/delivery-представлением, а не authoring/параметрическим источником; неподдержанные расширения не отбрасывать молча. |
| SVG | [W3C SVG 1.1 Second Edition](https://www.w3.org/TR/SVG11/), [W3C SVG 2](https://www.w3.org/TR/SVG2/) | viewBox и units; paths/fills/strokes/markers/patterns/clip/mask/filter; transforms; text и font fallback; gradients; `id`/`data-*` и связь с портами, коннекторами и видами; слои/стили. Неподдерживаемые эффекты и шрифты — диагностика или asset fallback. |
| DXF | [Autodesk DXF Reference](https://help.autodesk.com/view/ACD/2025/ENU/?guid=GUID-7D07C886-FD1D-4A0C-A7AB-B4DDF03D8B0B), [DXF Reference PDF](https://images.autodesk.com/adsk/files/autocad_2012_pdf_dxf-reference_enu.pdf) | Версия DXF; единицы (`$INSUNITS`/`$MEASUREMENT`); слои, линии и стили; блоки/вставки/атрибуты; entities и их coordinate; text/dimensions; handles/IDs; XData/extension dictionaries; 3D-координаты. Поддержка DWG не обещается через DXF-парсер. |

Общие требования к конвертации:

- Каждый импортированный источник сохраняется как immutable asset с SHA-256, media type, версией формата, provenance и связью с созданным BGD-документом. Неизвестные/неподдержанные данные не удаляются молча: они остаются в asset или перечисляются в `diagnostics`/`losses`.
- Для каждого направления source → BGD и BGD → source фиксируется mapping matrix: поле/сущность → BGD path/ID → native/approximated/unsupported → loss/диагностика. Стабильные ID и ссылки не должны меняться от повторного импорта.
- Обязательны golden/negative fixtures, round-trip/loss-report проверки, проверка единиц/осей/масштаба/трансформаций/идентификаторов и независимая сверка с эталонным инструментом. Отрицательный тест с намеренно потерянным полем должен падать.
- Результат без такого evidence — `unverified`/`contract-only`, не pass. Ссылки на спецификации и статусы платформ — в [ADAPTER_REGISTRY.md](ADAPTER_REGISTRY.md).


### 6.1. Normative implementation contract

The current-format inventory and gaps are maintained in [Exchange Format Preservation Baseline](docs/EXCHANGE_FORMATS_BASELINE.md). The shared architecture is specified by [RFC-EXCH-01](docs/RFC-EXCH-01_SOURCE_PRESERVATION_AND_LOSS_REPORT.md) and accepted by [ADR-008](docs/adr/ADR-008-exchange-preservation-boundary.md).

For every import/export direction, conformance evidence MUST identify:
- exact source and target format/version, adapter/parser/writer/kernel versions and operation direction;
- immutable source bytes, SHA-256, byte length, media type and license/provenance status;
- source-native identity to BGD identity mapping, including ambiguous or missing identifiers;
- every relevant source entity/field disposition: `native`, `transformed`, `approximated`, `preserved-as-asset` or `unsupported` with a diagnostic;
- units, axis order, handedness, source frame, transform chain and CRS status; unknown values MUST NOT be guessed;
- representation fidelity: procedural, exact BRep, tessellated mesh, vector or opaque source asset;
- positive, negative, boundary and independent-reference evidence.

A successful parse, successful render, profile declaration or self-round-trip is not sufficient. Import and export are separate capabilities and MUST have separate status/evidence. A verified status applies only to the tested format version, direction, subset and runtime. See the [exchange task graph](../TASK_GRAPH.md#3a-exchange-preservation-foundation).

The source-preservation boundary is external binary storage with immutable content hashes; canonical BGD JSON stores references and typed semantics, never large base64 payloads. Storage implementation belongs to BGD-REG-01/02. Core/schema changes require a separate versioned RFC and migration decision under [BGD RFC Process](../BGD_RFC_PROCESS.md); this policy does not mutate BGD 0.5 in place.
