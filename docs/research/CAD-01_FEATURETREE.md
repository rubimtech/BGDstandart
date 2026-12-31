# CAD-01 — Research: `punkfab/featuretree` и переносимый Design Intent Layer для BGD

**Тип:** внешнее техническое исследование (источники, архитектура, тесты, лицензия).  
**Объект:** https://github.com/punkfab/featuretree (ветка `main`, HEAD `223e2f48aef8710a859398991aae7cf2d7215c3c` на 2026-12-31).  
**Лицензия:** MIT (`LICENSE`).  
**Научная работа:** D. Newcome, *featuretree: Verified Recovery of Editable CAD Feature Trees from STEP, for Open CAD Systems*, preprint 2026, DOI `10.5281/zenodo.22848792` (концептуальный DOI `10.5281/zenodo.22848721`); в v2 по корпусу NIST: 3 VERIFIED / 8 PARTIAL / 0 REFUSED.  
**Метод:** статический разбор исходников (README, SKILL.md, `ir.py`, `gates`/`step_recognize.py`, `fc_build.py`, `fc_read.py`, `roundtrip.py`, `gen.py`, `assembly_ir.py`, `assembly_kin.py`, `cad_verify.py`, `iou_check.py`, `threemf_emit.py`, DEMO.md) и метаданных репозитория. Код в этом аудите не запускался: на машине нет `freecadcmd` из FreeCAD 1.0+ AppImage и `build123d`; выводы о runtime взяты из документации и отчётов автора и помечены как непроверенные локально.  
**Базовая линия BGD:** аудит [BGD_ARCHITECTURE_AUDIT_2026-12-31.md](../audits/BGD_ARCHITECTURE_AUDIT_2026-12-31.md), BGD 0.5.0 + 0.6.0 draft.

## 1. Что делает проект

`featuretree` решает один узкий, но фундаментальный разрыв: нейтральные файлы (STEP/STL) и сгенерированные LLM/build123d тела приходят в CAD как «мёртвый» монолитный solid без дерева построения. Проект вводит небольшой нейтральный **feature-IR** (именованные упорядоченные операции + именованные параметры) и:

1. эмитирует из него **нативное редактируемое дерево** FreeCAD (`PartDesign::Sketch/Pad/Pocket/Fillet/Chamfer/Revolution`, `Label` = имя feature) или Onshape Part Studio (REST, v6, FeatureScript-запросы вместо entity id);
2. **читает правки обратно по имени** (`fc_read.py` → `roundtrip.py` → `ir.update_from_freecad`), а не по kernel edge/face id;
3. рендерит тот же IR в `build123d`-solid (общее ядро OCCT, совпадающая геометрия);
4. восстанавливает feature-дерево из «глухого» STEP (`step_recognize.py`) и **самопроверяет** восстановление повторным эмитом;
5. моделирует сборки (`assembly_ir.py`: occurrences, типизированные mates, couplings, poses, closures), решает позы (`assembly_kin.py`, damped least squares) и эмитирует MuJoCo MJCF и 3MF (с вложенным IR как OPC attachment);
6. проверяет нативный файл: дерево по именам/типам/значениям (через `cadmpeg`) и геометрию Boolean-free IoU-сэмплированием (`iou_check.py`, 95% интервал).

## 2. Ключевые решения, которые стоит перенять

### 2.1 IR операций (`ir.py`)

- Операции: `sketch` (circles/rects/polys/ngons, plane `XY`/`XZ`, привязка `on={face_of, side}`), `pad` (`length`, `symmetric`, `taper`), `pocket` (`through`/blind, `taper`), `fillet`/`chamfer` (`select` — **query**), `revolve`, `polar_pocket`, `prism_cut` (профиль по произвольной оси/точке), `part`.
- **Именование:** у каждого feature есть стабильное `name`; оно становится `Label` нативного объекта; правки читаются по имени, а не по kernel id.
- **Символические ссылки вместо kernel id:** `fillet`/`chamfer` выбирают рёбра запросом (`{"circles": "top_outer"|"top_all"}` или `{"edges_of": feature, "side": "top"|"bottom"}`). `lower()` детерминированно превращает `edges_of` в список 3D-точек (`picks`) **из самого IR**; каждый backend ломает/скругляет живые рёбра через эти точки. Это обход topological naming problem без хранения нестабильных `EdgeN`.
- **Параметры как именованные значения:** `update_from_params` сопоставляет правки по имени feature и обновляет `length`/`radius`/`distance`/`angle`/`depth`/`radii`.
- **Валидация IR:** уникальность имён, ссылки на более ранние sketch, замкнутость/самопересечение контуров (через `shapely`), вложенность профилей, корректность `ngon`, `taper` только для blind pocket, положительные размеры fillet/chamfer, наличие рёбер у `edges_of`, ортогональность `normal`/`xdir` у `prism_cut`. Отдельно фиксируется, что без `shapely` проверки контуров пропускаются — «тихий» пропуск недопустим в BGD.

### 2.2 Эмиттеры и round-trip

- `fc_build.py`: строит реальные `PartDesign`-объекты в `PartDesign::Body`; `Label = f["name"]`; учитывает инверсию знака `TaperAngle`; для `prism_cut` создаёт `PartDesign::Plane` + `Pocket`.
- `fc_read.py` + `fc_common.result(doc)`: читает дерево, volume и параметры по именам; `apply_edits` применяет правки `{label: {key: value}}` и сохраняет документ.
- `roundtrip.py`: CLI «прочитать дерево / применить правки / вернуть JSON»; `ir.update_from_freecad(spec, params)` вливает правки в IR.
- `gen.py`/`runner.py`: FreeCAD вызывается headless через собственный Python (`freecadcmd`), данные передаются через env vars (не argv).
- Onshape: FeatureScript-запросы (`qContainsPoint`, face/edge queries) вместо сохранённых entity id; ограничения — free plan quota, публичные документы, неконстрейненые sketch, нет `polar_pocket`/oblique `prism_cut`.
- Fusion/SolidWorks: генерация скриптов для запуска внутри хоста; по признанию автора, **не проверены** в этих программах (три неподтверждённых соглашения: знак taper, `AddToDB`, направление partial revolve).

### 2.3 STEP → Feature IR (`step_recognize.py`)

- Класс задач: 2.5D-призматические/тел вращения. Dispatch «extrude vs revolve» по осям; сечения на нескольких высотах; through-hole только если отверстие есть у обеих граней; blind pocket восстанавливается отдельно; multi-axis recovery через residual-carve: floor pockets и `prism_cut` по собственной оси остатка; выбор оси по верификации.
- **Самопроверка:** восстановленный IR переэмитируется в `build123d`, сравниваются объём и bbox (с допуском на поворот). Вердикт `VERIFIED` (Δ≈0) или `PARTIAL` с остатком; не восстанавливается — не фейкуется.
- **Явные ограничения (автор сам их фиксирует):**
  - эквивалентность ≠ намерение дизайнера (декомпозиция не уникальна);
  - edge-fillets/chamfers не входят в словарь → остаются в остатке;
  - **net Δvol может скрывать компенсирующие ошибки**: на NIST CTC-01 0.139% over-cut против 0.0004% uncut (factor 1.01×; ранее 1.56×) — отсюда необходимость двусторонней проверки;
  - additive bosses не восстанавливаются (только вычитание из оболочки);
  - splines/ellipses/lofts/sweeps/freeform → `PARTIAL`;
  - патологические касания могут дать over-cut, но верификатор ловит и отдаёт `PARTIAL`;
  - стоимость — секунды на сложную деталь; `recover=False` отключает восстановление.
- `iou_check.registered_iou`: Boolean-free IoU классификацией сэмплированных точек относительно обоих solid (выборка, 95% CI; для PARTIAL — best of 24 axis-aligned registrations; на NIST CTC-01 `99.81% ± 0.07`). `cad_verify.py` использует пороги `VOL_TOL=0.005`, `IOU_TOL=0.995`; отдельно проверяет дерево нативного файла по имени/типу/значению. На 11 native SolidWorks 2018: Onshape-трансляторы 11/11 (IoU 99.93–100%), `cadmpeg` 0.6.0 — 1/11 по геометрии, но 81/85 глубин extrude по дереву; этот результат — важное предупреждение о выборе независимого валидатора.

### 2.4 Сборки

- `assembly_ir.py`: occurrences с 3×4 transform, `mates` (`revolute`, `slider`, `cylindrical`, `fastened`) — всегда дерево; `couplings` (передаточные отношения), `poses`, `closures` (`revolute`/`spherical`/`fastened`) вынесены в отдельный список, чтобы обход `mates` не встречал цикл; `mate_tree_problems` проверяет одного родителя/self-mate/циклы.
- `assembly_kin.py`: решения в отклонениях от авторской позы, damped least squares по closure-невязкам, продолжение от авторской позы удерживает ветвь; проверено на четырёхзвеннике до 0.001° за полный оборот кривошипа.
- `mjcf_emit.py`: sim-only факты (массы, collision proxies, actuators, friction) лежат в отдельном `sim`-словаре, не в IR. `threemf_emit.py`: 3MF как manufacturing output; IR встраивается в OPC attachment, чтение обратно есть.

## 3. Что не переносить

- **Не создавать «ещё один feature-файл»:** IR featuretree — это их внутренний single-part DSL; BGD уже имеет `BgdDocument` + `BgdGeometryNode` DAG + параметры/выражения + anchors. Копировать `ir.py` как второй формат нельзя.
- **Не тащить Python/FreeCAD в Core:** эмиттеры — target adapters, а не стандарт.
- **Не принимать объём/bbox как единственный критерий восстановления:** пример автора (компенсирующие over/under-cut) прямо показывает, почему нужен двусторонний критерий.
- **Не заявлять «восстановлено намерение дизайнера»:** только «геометрически эквивалентно в пределах допуска», с явным остатком/диагностикой.
- **Не тащить `shapely`/native-зависимости в Core:** проверки контуров/выборки должны иметь детерминированный TS-путь и явный статус, если точная проверка недоступна (никакого «skip → ok»).

## 4. Как это ложится на BGD: что уже есть и чего не хватает

| Аспект featuretree | Что уже есть в BGD | Чего не хватает |
|---|---|---|
| Именованные операции и параметры | `BgdGeometryNode.id`/`label`, `parameters` с типами и выражениями, `compile.ts` DAG, канонический SHA-256 IR | Формального контракта «имя feature стабильно между ревизиями/целями», rename-mapping и связи с native feature цели |
| Символические ссылки на топологию | `anchors` (стабильные фреймы), `sketchConstraints` (валидация), `edgeSelection` у fillet/chamfer | `edgeSelection` — грубый `top/bottom/both/all-planar`; нет декларативных запросов «рёбра/грани feature X, сторона/тип/геометрия», разрешаемых адаптером по живой геометрии; нет `lower()`-эквивалента, порождающего детерминированные picks из IR |
| Round-trip правок по имени | `applyBgdPatch` с `expectedRevision`, `BgdProvenanceDef` | Нет протокола чтения native-правок по имени feature и их обратного маппинга в новую BGD-ревизию с диагностикой конфликтов |
| Эмиттеры нативных деревьев | `adapter-sdk` profiles, `compileTargetProfile`, `ImporterSDK` (contract-only) | Нет исполняемого FreeCAD-эмиттера/ридера; нет требования «native tree label = BGD feature id» в профиле/контракте |
| Верификация восстановления | Паритет по габаритам/портам; CAD-reference по объёму/bbox/аналитике; `CONFORMANCE.md` | Нет вердикт-модели `VERIFIED/PARTIAL/REFUSED` с допусками; нет двусторонней симметричной разности/IoU с CI; нет проверки «native feature history содержит feature по имени/типу/значению» |
| STEP → features | Нет (EXCH baseline: STEP planned, legacy конвертер в RuBIM-меш) | Исследовательский spike после EXCH-03/CORE-01; обязательны refusal classes, residual, «эквивалентность ≠ намерение» |
| Mates и замыкания | `assembly.mates` (`fixed`/`revolute`/`prismatic`/`rigid`), `UNSUPPORTED_CONSTRAINT_SOLVER` для циклов | Нет отдельного списка `closures` и семантики mobility/DOF; solver не должен входить в Core — нужен контракт позы/замыканий и внешний solver-адаптер |
| Sim-only факты | `behavior`, `signals`, `flows`, `precision` | Нет явного разделения «design vs sim/runtime» для сборок (у featuretree — отдельный `sim`-словарь) |
| Лицензия/атрибуция | Апач-2.0/MIT/CC-BY-4.0, `NOTICE` | При заимствовании идей/кода — атрибуция MIT в `NOTICE`/документации; код не вендорить без необходимости |

## 5. Предложение: BGD Design Intent Layer (DIL)

Расширение существующего BGD, **без нового формата хранения геометрии** и без изменения `BgdDocument` до принятия RFC. Кандидат в `BGD-CORE-01` (RFC) + `BGD-CORE-02` (sidecar-контракт в рамках ADR-009/EXCH-02).

- **DIL-1. Идентичность feature.** Явная семантическая роль `BgdGeometryNode.id` как стабильного имени feature в пределах ревизии; политика rename (новый id + запись mapping), запрет переиспользования id; диагностика duplicate/collision сохраняется.
- **DIL-2. Символические селекторы топологии.** Декларативные селекторы (рёбер/граней/точек) как выражения над feature/сторонами/геометрическими предикатами, а не kernel id. Core валидирует форму и разрешимость из IR (детерминированные picks/описания), адаптер разрешает их по живой геометрии цели; пустой/неоднозначный результат — error-диагностика, не тихий fallback.
- **DIL-3. Карта «BGD feature ↔ native feature».** Sidecar-артефакт (пакет/маппинг по EXCH-02) с native label/kind/parameters, версией и runtime цели; использование для (а) генерации дерева, (б) чтения правок по имени, (в) проверки сохранности истории.
- **DIL-4. Round-trip правок.** Протокол «native edit → mapping по имени → предложение `applyBgdPatch` (expectedRevision) → новая ревизия BGD + provenance/diagnostic»; конфликт/неоднозначность/неизвестный параметр — структурированная потеря, не молчаливое применение.
- **DIL-5. Верификация восстановления.** Контракт вердикта: `VERIFIED | PARTIAL | REFUSED` + residual, tolerance policy, двусторонняя проверка (симметричная разность / Boolean-free IoU с CI), проверка native-дерева по имени/типу/значению; запрет volume-only как единственного критерия (`BGD-CONF-02`).
- **DIL-6. Сборки: замыкания и mobility.** Отдельный от `mates` список `closures`; расчёт/отчёт DOF и mobility; solver — внешний/адаптерный, не в Core; design-данные отделены от sim/runtime-фактов (массы, actuators, friction — в отдельном контракте).
- **DIL-7. Обратное восстановление (research).** STEP/IFC → candidate features с refusal classes, residual и запретом «угадывать намерение»; только после EXCH-02/03 и CORE-01/02, статус RESEARCH (`BGD-MECH-03`).

**Non-goals:** не менять `IR v0.5.0`/`BgdDocument` в этом исследовании; не вводить kernel ids; не встраивать OCCT/FreeCAD/Onshape в Core; не обещать универсальное восстановление любого BRep; не превращать DIL в параллельный формат.

## 6. Открытые вопросы и рекомендуемые эксперименты

1. Минимальный словарь селекторов топологии для BGD 0.5-операций (`fillet`/`chamfer`, привязка sketch к грани, отверстия/паттерны) — покрыть существующие catalog-фикстуры и legacy-модели.
2. Двусторонняя метрика для Web mesh: Boolean-free point classification на треугольной сетке vs точная BRep; минимальные допуски и воспроизводимость (seed/сэмплы) для conformance.
3. Проверка FreeCAD-based эмиттера/ридера на существующих 6 CAD-фикстурах BGD (включая болт/отвод/сборку), с фиксацией версий FreeCAD/OCCT.
4. Поведение при конфликте правок (native edit + BGD parameter override) и при `when`-guard, скрывающем feature.
5. Совместимость с Onshape/Fusion/SolidWorks — только feasibility spike, без обещаний до реального прогона в хосте.
6. Лицензионная проверка: MIT-код featuretree не вендорится; при переносе фрагментов — запись в `NOTICE` и проверка совместимости с Apache-2.0/MIT-политикой BGD.

## 7. Рекомендация

Принять идеи **символических селекторов, именованного round-trip и верификации восстановления** как основу Design Intent Layer BGD; реализовывать через RFC и sidecar-контракты (EXCH-02), с двусторонней верификацией в conformance-harness (CONF-02) и пилотом FreeCAD-эмиттера в рамках Stage 04 (MECH-01/02). Не копировать feature-IR как формат и не заявлять восстановление намерения дизайнера — только доказуемую геометрическую эквивалентность с явными ограничениями.
