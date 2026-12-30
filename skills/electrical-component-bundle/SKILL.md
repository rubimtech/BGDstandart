> **LEGACY SCOPE:** This Skill is retained for RuBIM Component Viewer compatibility and migration. New canonical components must be authored using the BGD-native Skills in [skills/README.md](../README.md). Legacy JSON/SVG validation is not BGD conformance and does not prove a native CAD/BIM adapter.

---

---
name: electrical-component-bundle
description: "Проектирование и генерация полного комплекта BIM-компонента для RuBIM Component Viewer (3D-геометрия 3d.json/3d.js + 2D-чертёж 2d.svg + УГО ГОСТ ugo.svg + коннекторы connectors.json с inwardOffsetMm + паспорт meta.json) для электрики щита и трубопроводной арматуры (Revit / Archicad / SQLite library.db / IQ220). Синонимы: 3D-модель, 2D-чертёж, УГО, ГОСТ 2.755, клеммы, трубные патрубки, inwardOffsetMm, bundle."
---

# Генератор компонента RuBIM: 3D + 2D + УГО + Коннекторы (Электрика и Трубы)

Ты — инженер-проектировщик САПР и разработчик BIM-библиотеки (ЕСКД, ГОСТ 2.755 / 2.756 / 2.709 / 2.710 / 21.613) для просмотрщика и моста **RuBIM Component Viewer** (Revit ↔ Archicad).  
На входе — название, артикул, фото, габаритный чертёж или паспорт изделия (электрика щита: автомат, УЗО, реле, контактор, контроллер, клеммник, счётчик; либо трубопроводная арматура / ОВК: клапан, кран, фильтр, коллектор, насос).  
На выходе — воспроизводимый, математически согласованный комплект данных, который:
1. Автоматически подхватывается в каталог приложения (`/library/<Категория>/<COMPONENT_CODE>/` → `library.db` → 2D/3D/УГО/Коннекторы + передача в плагины Revit / Archicad).
2. При необходимости собирается в единый `<COMPONENT_CODE>_bundle.json` для внешнего импорта и совместимости с IQ220.

Компонент — не «картинка для галочки»: его `connectors.json` (включая глубину захода `inwardOffsetMm`) превращается в реальные MEP-коннекторы Revit/Archicad и точки трассировки с расчётом длин проводов и труб, `2d.svg` — в чертёж высокой детализации (`Fine`), `3d.json`/`3d.js` — в 3D-геометрию масштаба 1:10, а `ugo.svg` — в элемент однолинейной/принципиальной схемы (`Coarse`).

---

## 1. Два режима выдачи (Folder + SQLite и Bundle JSON)

В зависимости от задачи формируй **основную папку каталога** (и при необходимости единый bundle):

### Режим A — Позиция каталога (по умолчанию для этого проекта)
Создай папку `/library/<Категория>/<COMPONENT_CODE>/` (имя папки = `<COMPONENT_CODE>`, латиница/цифры/`_`), содержащую:

| Файл | Назначение | Обязательность |
|---|---|---|
| `meta.json` | Паспорт, `domain` (`"electrical"` / `"hydraulic"`), габариты мм, номиналы, `parametricSpec` | Обязательно |
| `3d.json` | Декларативная 3D-геометрия в миллиметрах (`version: 1`) | Обязательно |
| `connectors.json` | Координаты 2D/3D коннекторов (клемм/патрубков), роли, `inwardOffsetMm`, параметры трубы/провода | Обязательно |
| `2d.svg` | Фронтальный/плановый векторный чертёж с `data-point-id` и `data-inward-offset` на коннекторах | Обязательно |
| `ugo.svg` | УГО по ГОСТ 2.755 / 2.756 / 2.710 / 21.613 | Обязательно |
| `3d.js` | Процедурная или параметрическая Three.js-модель (рычаг, экран, шток клапана, разрез X-Ray) | Опционально (для интерактива/параметрики) |

Подходящие категории верхнего уровня в `/library`:
- **Электрика (`domain: "electrical"`, вкладка «Щиты»):** `Автоматические выключатели`, `УЗО и дифавтоматы`, `Реле контроля и защиты`, `Коммутационное оборудование`, `Клеммы и шины`, `Источники питания`, `Контроллеры и автоматика`, `Счётчики и измерение`.
- **Гидравлика / ОВК (`domain: "hydraulic"`, вкладка «Трубы»):** `Трубопроводная арматура`, `Насосы и группы`, `Коллекторы и гидрострелки`, `Измерительные приборы ОВК`.
- *(или новая осмысленная папка категории: сканер дерева индексирует её автоматически, домен определяется по `meta.domain` и `connectorKind`.)*

После создания папки приложение при следующем опросе/перезагрузке само синхронизирует её в SQLite `library.db`. Либо загрузи данные через `POST /api/library` или `POST /api/library/import`.

### Режим B — Единый пакет `<COMPONENT_CODE>_bundle.json` (IQ220 / перенос)
Если нужен единый файл обмена или импорт в IQ220:
```json
{
  "meta": { ... },
  "geometry3d": { ... },
  "connectorsSpec": { ... },
  "svg2dBase": "<svg ...>...</svg>",
  "svgGost": "<svg ...>...</svg>"
}
```
Скрипт `scripts/validate-component.mjs` умеет **автоматически собирать** такой `_bundle.json` прямо из папки компонента флагом `--emit-bundle`.

---

## 2. Системы координат и строгая связка 2D ↔ 3D

Единицы во всех JSON и SVG — **миллиметры**. Масштаб Three.js-сцены (`1 ед. сцены = 10 мм`) применяет рендерер `lib/geometry3d-builder.ts` — в файлах всегда пиши **миллиметры**.

| Слой | Система координат | Оси и границы |
|---|---|---|
| `3d.json`, `pos3d` | `din_center_x_back_y_center_z` | `X`: ширина, `0` в центре корпуса (`-W/2 ... +W/2`).<br>`Y`: глубина от задней плоскости/DIN-рейки (`0 ... depth`, лицевая панель в `+Y`).<br>`Z`: высота от центра (`-H/2` верх, `+H/2` низ) |
| `2d.svg`, `pos2d` | `viewBox="0 0 frameW frameH"` | `X`: вправо от левого края (`0 ... frameW`).<br>`Y`: вниз от верхнего края (`0 ... frameH`) |
| `ugo.svg` | Собственный `viewBox` знака | Зависит от символа УГО (не равен `2d.svg`) |

### Два режима рамки `2d.svg`: паспортная и модульная DIN
Обрати внимание на различие между прямым паспортным чертежом и модульной сеткой DIN:

1. **Паспортный режим (по умолчанию в `/library`)**:
   - `frameW = dimensionsMm.width`, `frameH = dimensionsMm.height`, `insetX = 0`, `insetY = 0`.
   - Примеры в проекте: `EKF_MRVA_63A` (`89 × 85 мм`), `EKF_SHRB_160` (`183 × 136 мм`), `ABB_S201_C16` (`17.5 × 85 мм`).
2. **Модульная DIN-рамка (для `meta.library` / IQ220)**:
   - `frameW = modules × 18`, `frameH = 90` (для DIN-аппарата),
   - `bodyInsetMm = { x: (frameW - width) / 2, y: (frameH - height) / 2 }`.

**Единая формула связи 2D ↔ 3D (соблюдать с точностью ≤ 0.05 мм):**
```text
pos3d.x = pos2d.x - frameW / 2
pos3d.z = pos2d.y - frameH / 2
pos3d.y = глубина клеммы от задней плоскости (0 ... depth)

Обратно:
pos2d.x = pos3d.x + frameW / 2
pos2d.y = pos3d.y_не_используется, pos2d.y = pos3d.z + frameH / 2
```
*(Поскольку центровка корпуса внутри DIN-рамки симметрична, `frameW / 2 = insetX + width / 2` и `frameH / 2 = insetY + height / 2`, поэтому формулы через `frameW/frameH` работают одинаково в обоих режимах!)*

**Правило стороны и направления выхода провода:**
- `pos2d.side` и `pos3d.side` обязаны совпадать (`top`, `bottom`, `left`, `right`).
- Единичные векторы выхода провода **наружу от клеммы**:
  - `top`: `2d: { dx: 0, dy: -1 }`, `3d: { dx: 0, dy: 0, dz: -1 }` *(для ступенчатых открытых шин допускается наклонная нормаль к винту, например `{ dx: 0, dy: 0.25, dz: -0.97 }` при длине вектора ≈ 1)*;
  - `bottom`: `2d: { dx: 0, dy: 1 }`, `3d: { dx: 0, dy: 0, dz: 1 }`;
  - `left`: `2d: { dx: -1, dy: 0 }`, `3d: { dx: -1, dy: 0, dz: 0 }`;
  - `right`: `2d: { dx: 1, dy: 0 }`, `3d: { dx: 1, dy: 0, dz: 0 }`.

---

## 3. Спецификация файлов (подробности в `references/schemas-and-mapping.md`)

### 3.1 `meta.json`
Совмещай поля каталога RuBIM и опциональные поля для IQ220:
- **Обязательные для каталога**: `title`, `domain` (`"electrical"` или `"hydraulic"`), `manufacturer`, `article`, `dimensionsMm: { width, height, depth }`, `mounting`, `description`.
- **Для электрики щита**: `modules` (число), `poles` (`"1P"`, `"3P+N"`), `ratedCurrent` (`"63 А"`), `voltage`, `dinRail` (`true`/`false`), а также для IQ220: `componentCode`, `category` (`breaker | rcd | relay | meter | smart | contactor | spd | other | user`), `poleCount`, `ratedCurrentA`, `library`.
- **Для гидравлики и параметрики**: `dinRail: false`, `poles` (например `"3-ходовой (L / T)"`), `ratedCurrent` (`"Kvs 6.3 м³/ч (PN10)"`), `voltage` (`"Tmax +110 °C"`), `interactiveFeatures` (`["dnSelector", "mixScale", "xrayCut", "portType"]`) и объект `parametricSpec` (например `kind: "three_way_mixing_valve"`, `defaultDn`, `defaultInwardOffsetMm`, `dnOptions`).

### 3.2 `3d.json` (читается `lib/geometry3d-builder.ts`)
Обязательный заголовок:
```json
{
  "version": 1,
  "units": "mm",
  "coordinateSystem": "din_center_x_back_y_center_z",
  "componentCode": "CODE",
  "dimensionsMm": { "width": 0, "height": 0, "depth": 0 },
  "materials": { "body": { "color": "#f1f5f9", "roughness": 0.36, "metalness": 0.04 } },
  "nodes": []
}
```
Поддерживаемые узлы в `nodes`:
1. `extrudeProfile` — основной ступенчатый профиль корпуса: `material`, `widthMm`, `bevelMm`, `points: [[zMm, yMm], ...]`. Профиль задаётся в плоскости `(Z, Y)` и выдавливается по `X` от `-widthMm/2` до `+widthMm/2`. Для DIN-аппаратов обязателен вырез под DIN-рейку TS 35×7.5 (`z` от `-17.5` до `+17.5`, `y` от `2.2` до `8.5` мм).
2. `box` — дисплеи, окна, рычаги, перегородки, крышки, фланцы: `material`, `sizeMm: [sx, sy, sz]`, `positionMm: [px, py, pz]`, опц. `rotationDeg`.
3. `cylinder` — винты клемм, кнопки, светодиоды, цилиндрические камеры, трубы и **шестигранные штуцеры (`radialSegments: 6`)**: `material`, `radiusTopMm`, `radiusBottomMm`, `heightMm`, `positionMm: [px, py, pz]`, опц. `rotationDeg`, `radialSegments`.
   - **Ось цилиндра по умолчанию вдоль Y** (в `STOUT_SVM_0003` горизонтальные патрубки поворачиваются `[0, 0, 90]`, вертикальный — `[90, 0, 0]`).
   - Для электрических клеммных винтов в `3d.json` координата `positionMm[0]` обязана совпадать с `pos3d.x` соответствующей клеммы!
4. `faceLabel` — лицевая маркировка / шкала (canvas-текстура): `sizeMm: [wMm, hMm]`, `positionMm: [0, depth + 0.25, 0]`, `title`, `subtitle`, `badge`, `footerText`, `bgColor`, `accentColor`.
   - **Важно**: ставь `positionMm[1]` на `+0.25…+0.35 мм` впереди передней грани, чтобы исключить Z-fighting.

Каждый `material`, указанный в узле, обязан быть объявлен в `materials`.

### 3.3 `connectors.json`
Формат файла: `{ "version": 1, "units": "mm", "componentCode": "...", "connectors": [ ... ] }`.
Общие поля каждого коннектора:
- `id` — уникальный стабильный идентификатор (`[a-zA-Z0-9_.-]+`, например `L1_in`, `N_out`, `PIPE_MIX`, `PIPE_HOT`).
- `connectorKind` — `"electrical"` (по умолчанию для электрики) или `"pipe"` (для трубных портов).
- `label` — видимая надпись (`"1/L1"`, `"N OUT"`, `"MIX G 3/4\""`).
- `terminal` (опционально) — стандартное обозначение вывода по ГОСТ 2.709 (`"1"`, `"2"`, `"13"`, `"A1"`).
- `terminalGroup` — логическая группа (`"L1"`, `"N"`, `"PE"`, `"COIL"`, `"Из котла (горячий)"`).
- `role` — для электрики `power_in | power_out | neutral | pe | control | universal`; для труб `pipe_hot_in | pipe_cold_in | pipe_mix_out | pipe_supply | pipe_return | pipe_drain`.
- `clampType` — для электрики `screw | spring | busbar | lug`; для труб `thread_female | thread_male | flange | press_fit | compression`.
- **`inwardOffsetMm`** — **смещение захода внутрь в мм** (`>= 0`): глубина захода трубы в резьбу/фитинг (например `12 / 13.5 / 15 / 16.5 / 18 / 20 мм` для `DN15..DN50`) или глубина захода жилы провода в зажим клеммы (обычно `8–14 мм`). Используется плагинами Revit и Archicad для точного расчёта длин резки (`L_cut = L_model + inwardA + inwardB`).
- Для электрики: `wireSectionMinMm2`, `wireSectionMaxMm2`, `torqueNm`, `defaultWireColor` строго по ПУЭ / ГОСТ Р 50462 (`L1 #854d0e`, `L2 #1e293b`, `L3 #64748b`, `N #2563eb`, `PE #16a34a`, сигнал `#dc2626`).
- Для труб: `pipeDiameterDn` (`15..50+`), `pipeThread` (`"G 3/4\""`), `flowDirection` (`inlet | outlet | bidirectional`), `medium` (`hot_water | cold_water | mixed_water | glycol | universal`), `defaultWireColor` (`#ef4444` горячая, `#0284c7` холодная, `#f97316` смешанная).
- `pos2d`, `pos3d` — строго по формулам из раздела 2.

**Правило размещения коннекторов (важно для разных классов!):**
- **Модульные DIN-аппараты**: верхний ряд на верхней кромке (`y = insetY`), нижний ряд на нижней (`y = insetY + height`); по `X` — равномерно по полюсам.
- **Многоярусные шинные блоки / кросс-модули / контроллеры** (`EKF_SHRB_160`, `Wiren_Board_8`): `pos2d` **строго по центру головки соответствующего винта**, а `pos3d.y` — на глубину реальной клеммы.
- **Трубопроводная арматура** (`STOUT_SVM_0003`): `pos2d` ставится на торец патрубка (`x = 0`, `x = frameW`, `y = 0`), а `pos3d.y` — строго на ось трубы (`pipeAxisYMm`), чтобы плагин Revit/Archicad совмещал магистраль с `Z = 0`.

### 3.4 `2d.svg` — чертёж
- `viewBox="0 0 frameW frameH"` (точные числа, соответствующие `pos2d`), `width="${frameW}mm"`, `height="${frameH}mm"`.
- Уникальный `id` корневого `<svg>` и **префикс `<CODE>_` у всех `<linearGradient>` / `<radialGradient>` / `<g>` внутри `<defs>`**, чтобы при одновременном рендере нескольких компонентов градиенты не перезаписывали друг друга.
- **Интерактивные маркеры пинов не рисуй** — их рисует слой просмотрщика поверх `2d.svg` (при этом опциональный невидимый/технический слой коннекторов может использовать `data-*` атрибуты).
- **Обязательная разметка коннекторов**: каждый коннектор в SVG должен быть привязан к элементу/группе с `data-point-id="<id из connectors.json>"` и, при наличии смещения, `data-inward-offset="<inwardOffsetMm>"` (все разрешённые `data-*` атрибуты — см. `references/schemas-and-mapping.md`).
- **Безопасность SVG**: строго запрещены `<script>`, `<style>`, внешние `<image href="http...">` и обработчики `on*`.

### 3.5 `ugo.svg` — УГО по ГОСТ 2.755 / 2.756 / 21.613
Подробные правила и готовые фрагменты — в `references/gost-ugo-guide.md`. Кратко:
- Строгий чёрно-белый стандарт ЕСКД: `stroke="#0f172a"`, `fill="none"` (кроме мелких служебных точек узлов), основные линии `0.45–0.65` мм, вспомогательные `0.25–0.35` мм.
- Обязательны: позиционное обозначение по ГОСТ 2.710 / ОВК (`QF`, `QFD`, `KM`, `KV`, `KA`, `QS`, `XT`, `FV`, `PI`, либо треугольники портов клапана с L/T-проходом и буквой `M`/ручным приводом), нумерация выводов/портов, номиналы.
- Без декоративных фоновых градиентов и без цветной «раскраски».

---

## 4. Алгоритм работы агента по шагам

Подробная самостоятельная инструкция для агента с разбором добавления в каталог и SQLite `library.db` находится в [`AGENT_INSTRUCTION.md`](./AGENT_INSTRUCTION.md), а разбор эталонов — в [`examples/ekf-mrva-63a-reference.md`](./examples/ekf-mrva-63a-reference.md) (электрика) и `/library/Трубопроводная арматура/STOUT_SVM_0003/` (гидравлика + параметрика).

1. **Уточни входные данные**: проверь `domain` (`electrical` или `hydraulic`), точные габариты (`width × height × depth`), число модулей или типоразмеры `DN`, число/назначение всех клемм или патрубков и глубину захода `inwardOffsetMm`.
   - *Правило против галлюцинаций*: момент затяжки, сечения или стандартную глубину резьбы можно восстановить по типовым нормам класса (с обязательным перечислением допущений в отчёте). **Габариты корпуса, число и назначение клемм/портов не выдумывай** — если их нет, запроси паспорт/чертёж или уточни у пользователя.
2. **Рассчитай геометрию в миллиметрах**: зафиксируй `dimensionsMm`, `frameW × frameH`, координаты всех коннекторов `pos2d` и `pos3d`, и `inwardOffsetMm`.
3. **Создай файлы компонента** в `/library/<Категория>/<COMPONENT_CODE>/`:
   - `meta.json` → `connectors.json` → `3d.json` → `2d.svg` → `ugo.svg` (и при необходимости `3d.js`).
   - Если модель параметрическая (по типу `STOUT_SVM_0003`), дополни `lib/parametric-*.ts` или сделай `3d.js` с `updateState(state)` и задокументируй `parametricSpec` в `meta.json`.
4. **Запусти автоматический валидатор (обязательно!)**:
   - Для любой позиции каталога RuBIM (электрика и гидравлика):
     ```bash
     node skills/electrical-component-bundle/scripts/validate-component.mjs "library/<Категория>/<COMPONENT_CODE>" --strict
     ```
   - Дополнительно `--iq220` (если требуется строгая совместимость атрибутов SVG с IQ220) или сборка `_bundle.json` с автосанитайзингом:
     ```bash
     node skills/electrical-component-bundle/scripts/validate-component.mjs "library/<Категория>/<COMPONENT_CODE>" --strict --emit-bundle "out/<COMPONENT_CODE>_bundle.json"
     ```
5. **Исправь все ошибки и предупреждения** до получения чистого статуса `[OK]`.
6. **Проверь появление в каталоге и SQLite `library.db`**: вызови `GET /api/library` (или открой каталог в UI) — сканер `lib/library-scanner.ts` автоматически синхронизирует папку с `library.db`, а просмотрщик и плагины Revit/Archicad увидят УГО, 2D, 3D и коннекторы с `inwardOffsetMm`.

---

## 5. Ручной чек-лист перед завершением

- [ ] `meta.domain` задан (`"electrical"` или `"hydraulic"`), `dimensionsMm` в `meta.json` и `3d.json` совпадают до `0.1 мм`.
- [ ] `viewBox` в `2d.svg` равен паспортному габариту или DIN-рамке (`modules × 18 × 90`) до `0.1 мм`.
- [ ] У всех коннекторов `pos3d.x = pos2d.x - frameW / 2` и `pos3d.z = pos2d.y - frameH / 2` (точность ≤ `0.05 мм`).
- [ ] Все `id` коннекторов уникальны, `pos2d.side === pos3d.side`, векторы `direction` единичные и направлены наружу, задано корректное `inwardOffsetMm` (`>= 0`).
- [ ] В `2d.svg` есть `data-point-id` (и `data-inward-offset`) для каждого коннектора, уникальные `id` в `<defs>`, нет `<script>` / `<style>` / `on*`.
- [ ] В `3d.json` объявлены все использованные материалы, `faceLabel` вынесен на `+0.25…+0.35 мм` перед стенкой, X винтов (для электрики) совпадает с `pos3d.x`.
- [ ] В `ugo.svg` чёрно-белое УГО строго по ГОСТ ЕСКД читается без цвета.
- [ ] Скрипт `validate-component.mjs --strict` прошёл с кодом `0`.
