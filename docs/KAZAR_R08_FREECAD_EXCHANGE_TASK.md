# КАЗАРЬ R08 — сквозной пилот FreeCAD → BGD → ApexCAD → SiteAPP

**Владелец:** BGD MECH + CORE/CONF; соисполнители REG, BIM, VIS и команды ApexCAD/SiteAPP.  
**Базовая линия:** BGD main `6edf9c0628f0c0a9fe90973f0012ace179c15314`; ApexCAD `d06e0f800a8be348af622d367d09ee419325a01f` (R03.4.11); SiteAPP `cba10e1c52f6fb5de88c2e24b2c98bf53027ada2`.  
**Статус:** согласованный пользователем пилот/исследовательский вход, production implementation blocked до выполнения существующих gates. Не новый независимый стандарт.

## 1. Цель и граница

Первый большой комплексный BIM/CAD fixture: восстановленный по дизайн-проекту объект, цоколь, бассейн, архитектура, конструктив, отделка, стропила, арматура, пространства и расчётные метаданные. После закрытия blockers агент BGD реализует Python-адаптер FCStd → канонический BGD документ(ы) JSON + иммутабельный исходник/производные ассеты + exchange artifacts. Результат — один переносимый ZIP-контейнер с **официально утверждённым расширением**, открываемый ApexCAD и SiteAPP без FreeCAD на клиенте. BGD является источником проектных данных; GLB — производное представление, не источник истины.

Цель не «превратить любой BRep в параметрику», не IFC replacement и не готовность КР/теплотехники. Исходная геометрия, семантика, потеря редактируемости учитываются раздельно. Не выдавать неподдерживаемые тела/данные за успешно импортированные.

## 2. Состояние по прочитанным документам main

| Существующий контракт/задача | Что видно сейчас | Обязательное действие |
|---|---|---|
| BGD 0.5.0, Core/IR, Stage 02.6 | работающий web runtime; CAD gate conditional, прежний remote CI failure | перепроверить актуальный код, тесты и CI; не доверять числу parity без независимых измерений |
| Stage 02.7, BGD-027-00…05 → BGD-GATE-00 | активный gate, не подтверждён | закрыть актуальные блокеры, повторить JSON-only CI, repeated ports, все reference fixtures и CAD evidence; получить решение владельца G0 (web отдельно CAD) |
| BGD-EXCH-01/02, ADR-008/009, RFC-EXCH-02 | архитектура и sidecar contract приняты, реализация gated | отдельный PR схем/semantic validators, JCS/hash, package/mapping/report, SDK; не менять исторический BGD 0.5 |
| BGD-EXCH-03 | planned | независимые positive/negative fixtures, mapping/loss sensitivity, детерминизм, координаты и API |
| BGD-REG-01/02, GIS-01 | зависимости в TASK_GRAPH | штатная offline closure, immutable revisions/assets, доступ/квоты/CRS boundary; Registry необязателен для offline fixture, но обязательные production gates не обходить |
| BGD-MECH-01/02 | FreeCAD/STEP import, exact fallback, round-trip planned | реализация настоящего reverse adapter после зависимостей; KAZAR как acceptance fixture |
| BGD-VIS-01, BIM-03 | GLB mapping и IFC/spatial semantic subset planned | используемые shared portions; spatial semantics не подменять IFC-классами без отношений |

Сначала провести инвентаризацию актуальной ветки: `AGENTS.md`, `TASK_GRAPH.md`, `docs/roadmap.md`, `ADAPTER_REGISTRY.md`, `docs/ROADMAP_BGD_MASTER.md`, `CONFORMANCE.md`, RFC-EXCH-01/02, ADR-008/009, схемы/SDK/CI. Прочитать relevant skills по `skills/README.md`. Составить таблицу requirement → existing owner/path/test → status → blocker → task → evidence. Вносить изменения только в канонический owner, не плодить дубли. Прежде чем открывать production implementation, согласовать изменения контракта/статус ready по AGENTS.md. Выпустить последовательные PR; не объявлять gate пройденным на основании этой задачи.

## 3. Контракт контейнера (уточнить и утвердить перед кодом)

RFC-EXCH-02 уже задаёт `exchange.manifest.json`, exchange mapping set и exchange report как канонические sidecars, lineage/asset refs, SHA-256 и JCS, deterministic IDs, directional endpoints. **Не вводить второй manifest.** BGD 0.5 не поддерживает произвольное добавление полей или полной строительной модели без проверки.

- Инвентаризировать действующий ObjectManifest, dependency lock/packaging, BGD document/ref and assets, versioning и tooling. Определить формат ZIP, точное расширение (рабочий кандидат `.bgd`, не нормативное решение), MIME, entrypoint, manifest filename, canonical document(s), dependency closure и layout ассетов в REG-01/EXCH-02. Если расширение уже закреплено — использовать его. Утвердить ADR/RFC и schema/validator до публикации.
- Модель здания может требовать набора связанных definitions/instances и версионированного building/spatial profile. Не насиловать component schema под монолитный документ. Определить модель spatial hierarchy/site/building/storey/spaces, стены/слои/проёмы/проходки, покрытия/материалы/теплотехнические свойства, несущие элементы, арматуру, host/member/adjacency/containment, связи и источник. Для отсутствующего semantic contract — зарегистрировать gap/RFC у существующего owner; пока только source-preserved/report.
- Exact source FCStd и при необходимости STEP/BRep asssets (hash/units/frame/provenance), BGD JSON как изменяемое инженерное намерение; GLB/LOD/sidecar — derived. Preserve source/target revision, source asset hash и соответствия. Не base64 geometry внутрь JSON без одобренной схемы.
- Стабильные идентификаторы из StableId; fallback документированный, стабильный между повторным импортом и revision mapping. Отношения по явным refs, проверка missing/duplicate/cycles. Canonical hashes JCS по RFC, без timestamps/absolute paths. Детерминизм содержимого отдельно от ZIP byte reproducibility (sorted entries, pinned compression, fixed metadata).
- ZIP security: bounded entries, compressed/uncompressed bytes, ratio, depth; reject duplicate normalized paths, absolute paths, traversal, symlinks, encrypted or unsupported files, invalid UTF-8/JSON, duplicate keys, invalid hashes, unknown versions and unapproved external URIs. Не исполнять FCStd macros, proxies, embedded scripts из случайного файла; серверный FreeCAD/OCCT worker в изолированном контуре без сети, с quotas/timeouts, least privilege. Нативный импорт только после допуска/политики. 
- Валидация schema → semantic validator → dependency closure → exact/visual geometry conformance → package verification → evidence. Сохранить original bytes и unsupported fields, не терять их через неизвестные расширения.

## 4. Реализовать production Python adapter (только после gate)

Путь и API согласовать с реальным adapter SDK. Рабочий CLI предлагается:
`freecad_to_bgd INPUT.FCStd --output OUTPUT.<official-extension> --profile <accepted-profile> --report REPORT --linear-deflection-mm N`.
Обязательные exit codes: nonzero invalid input/schema, missing dependency, unsupported required capability, invalid geometry, packaging failure; partial only explicit opt-in and full loss report. Atomic output + cleanup. Использовать версию Python, совместимую с FreeCAD, реальную FreeCAD/Part/OCCT геометрию, отделить source reader/mapper/package writer/validator. Никакого vendor API внутри Core. Пины runtime, dependency lock, unit tests и CAD target job.

1. Извлечь все native records, TypeId, Label, placement, stable source locators, groups, links, typed/custom props, expressions (как данные), units, geometry и appearance. Учитывать App::Link/App::Part/occurrence transforms и вложенность; не считать group derived Shape независимым телом; preserve transforms once. Не реконструировать features из произвольной tessellation.
2. Выход геометрии: поддержанные точные/параметрические primitives/feature DAG; evaluated BRep/STEP pinned fallback; GLB tessellation с объявленной погрешностью и stable nodes. В mapping report отличать native/converted/approximate/omitted/unsupported/unverified, shape fidelity vs parametric editability; test re-open/recompute where supported.
3. Материалы, layer assemblies, площади/объёмы/теплосопротивление, помещения, фазы/уровни, окна Uw/Ug, инженерные зоны, гидроизоляция, armature sets and bar centerlines, HostElements; не интерпретировать UNKNOWN/UNSET как 0, не придумывать коннекторы. Preserve source-provided vs inferred vs calculated vs stale. Сохранять compound bars count/mass и bar paths не только GLB.
4. Mapping/loss отчёт exhaustive universe across all source records; null shapes/groups/features, analytics и unsupported properties не исчезают. Exact original bytes stored; link mapping entities to target ids and asset node names; независимый контроль количества и размеров.
5. ZIP через штатный package SDK/validated closure; production adapter must emit only accepted schemas. Убедиться, что ApexCAD читает пакет через этот же contract; отдельно тест headless, web, SiteAPP. 
6. MCP (BGD-AI-01, позже) вызывает те же services: inspect source, validate, convert/package, get diagnostics, diff/patch with expectedRevision, read-only measure; idempotency, task progress/cancel, authenticated storage; не произвольный код и не прямое редактирование production DB.

## 5. Испытательный набор: KAZAR_R08

- [FCStd](../fixtures/kazar-r08/KAZAR_R08.FCStd): SHA256 `f9bd6cef646b012dcc8078f10a29da6cee3eb14741c6fc7be5aafe53ec4d79ba`.
- [Исходники R01–R08](../fixtures/kazar-r08/KAZAR_R01_R08_Pipeline_Source.zip): SHA256 `1206be8eaf29164f8870b8c6af93e3b7460a31c0dd046e8610f819d69f963306`; Python, JSON, CSV, макросы и отчёты, без исходного PDF. Это исследовательский source pipeline, имена/пути могут требовать адаптации; код из архива не исполнять автоматически.
- [Native audit](../fixtures/kazar-r08/R08_verify.json), [reference extractor](../fixtures/kazar-r08/extract_fcstd_reference.py), [reference report](../fixtures/kazar-r08/reference.report.json). Reference extractor не BGD adapter: читается доверенный FCStd и получается inventory + optional source-visible GLB, полезно для baseline и будущего mapper-а. Команда в README fixture.

Независимые ожидаемые значения:

| Проверка | Значение R08 |
|---|---|
| Нативные объекты | 1684 |
| Непустые Shape accessors | 695 = 680 самостоятельных Part::Feature + 15 group cache (не дублировать как тела) |
| Пространства | 28 |
| Армирование | 186 sets, 5623 bars, native mass ~11787.54 kg |
| Границы помещений | 917 связанных App::FeaturePython; **устарели при R08 смене пирога перекрытий** |
| GroundSlab / Slab2 | 220 mm RC core, 361 mm total, top finish 0 / 3240 mm, underside −361 / 2879 mm |
| Native audit | invalid/errors/touched = 0; геометрическая проверка, не расчёт несущей способности |
| Reference preview | 313 видимых leaf nodes, 51976 triangles at 5 mm; exact material and hidden geometry not in GLB |

Приёмка: все 1684 entities accounted for, 680 bodies и 15 group caches различены, 28 пространств и все границы/армирование accounted, zero unresolved links except explicitly unsupported with report. Проверка мировых bounds, axis, origin, wall/opening and slab sections, 220/361 mm, объём exact vs source с заранее установленным tolerance, отдельно mesh convergence and per-category deviation. 917 stale boundary objects не выдавать за корректную расчётную оболочку: перестроение и верификация отдельная инженерная задача. Материалы, грунты, гипотезы армирования и допущения сохранять как неподтверждённые. КАЗАРЬ не готов к строительству, расчёты КР/теплотехники не подтверждены.

## 6. E2E и передача

- BGD: schema/semantic/ZIP/negative tests + deterministic repeat import, mock-free FreeCAD reopen, independently measured geometry and mappings. KAZAR fixture immutable, не подгонять golden.
- ApexCAD: [задача integration branch](https://github.com/rubimtech/ApexCAD-3D/tree/integration/kazar-r08-bgd); BGD package loader resolves only validated manifest/assets; preserve selection stable IDs, storeys/spaces/categories/geometry layers, true dimensions, default visibility, rebar toggle, sections, stale warning, loading/abort/rollback/dispose; GLB preview separate capability.
- SiteAPP: [задача integration branch](https://github.com/rubimtech/SiteAPP/tree/integration/kazar-r08-bgd); ingestion validated package → immutable model revision → signed asset access → ApexCAD viewer; no second BGD schema; ACL/tenant/revision and quotas, migrations only after review.
- Перед выпуском согласовать production gates, version matrix (schema/adapter/SDK/viewer), artifact checksums and test execution. Требуются реальное открытие пакета в браузере + inspect/select/multi-level/clipping/measure, backend upload/get and revision diff; screen alone not proof. Report commands, actual pass/fail, distinctions between offline and server. No solver-ready/round-trip/native claims until evidence.

## 7. Порядок исполнения оператором BGD

1. **BLOCKER AUDIT** (read-only + evidence). Обновить existing task dependencies, owners, gate status; восстановить CI; исключить дубли контрактов.
2. **G0 / CONTRACT FREEZE**. Владелец утверждает поддерживаемые профили; EXCH/REG/GIS/spatial gaps resolved or scoped explicitly, acceptance schemas validated; offline vs production boundaries.
3. **MECH-02 implementation**. Python import, shared SDK and package writer, independent KAZAR checks; no changes to historical schemas.
4. **VIS integration**. ApexCAD real load, correct metadata, display + measurements with error/fidelity status.
5. **SiteAPP integration**. Ingestion, revision, RBAC, viewer and signed assets, regression/security tests.
6. **Cross-repo release gate**. Link exact commits/CI/artifact hashes; owner acceptance. Only then mark verified profile.

Этот документ — уточнение существующих BGD-MECH-02, EXCH-02/03, REG-01/02, VIS-01, GATE-00, не новая параллельная дорожная карта.


## 8. Extension: native Revit authoring

After canonical package and spatial profile gates, [BGD-BIM-01 native Revit adapter](REVIT_NATIVE_ADAPTER_CLIENT_SERVER_TASK.md) expands KAZAR acceptance to native system families, RFA, real RVT reconstruction and authorized reverse semantic deltas over the same SiteAPP registry used by ApexCAD. Native target cardinality may differ; reconcile complete source/mapping/loss coverage. Do not equate GLB preview with native Revit conversion.
