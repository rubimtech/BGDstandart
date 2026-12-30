> **LEGACY COMPATIBILITY INSTRUCTION.** This workflow describes the RuBIM Component Viewer folder/SQLite format (`meta.json`, `3d.json`, `connectors.json`, SVG and legacy bundle). It is retained for migration and compatibility tasks only. For new canonical BGD authoring, follow [BGD Skills](../README.md), especially `bgd-schema-authoring`, `bgd-component-authoring` and `bgd-source-research-and-provenance`. Do not treat successful legacy validation as BGD schema, semantic or adapter conformance.

---

# Инструкция (Skill) для ИИ-агента: создание 2D, 3D, УГО, коннекторов и добавление компонента в каталог RuBIM

> **Статус:** legacy-инструкция для формата RuBIM Component Viewer (`library/`, `3d.json`, `library.db`), не канонического BGD 0.5.0 (`catalog/*.bgd.json`).

> Назначение: полная пошаговая инструкция для агента по созданию нового BIM-компонента (2D-чертёж + 3D-геометрия + УГО ГОСТ + коннекторы с `inwardOffsetMm` + паспорт) и его регистрации в каталоге `/library` и SQLite-базе `library.db` для **RuBIM Component Viewer** (и дальнейшего экспорта в **Revit** / **Archicad**).  
> Эталонные примеры:
> - **Электрика на DIN-рейку:** **`EKF_MRVA_63A`** (`/library/Реле контроля и защиты/EKF_MRVA_63A/` и файл `examples/ekf-mrva-63a-reference.md`).
> - **Трубопроводная арматура (параметрическая):** **`STOUT_SVM_0003`** (`/library/Трубопроводная арматура/STOUT_SVM_0003/` и `lib/parametric-valve.ts`).

---

## 1. Структура пакета компонента в каталоге

Каждый компонент размещается в папке:
```text
/library/<Категория>/<COMPONENT_CODE>/
  ├── meta.json        # Паспорт, domain ("electrical"|"hydraulic"), габариты мм, parametricSpec
  ├── connectors.json  # Клеммы или трубные порты (2D + 3D + inwardOffsetMm)
  ├── 3d.json          # Декларативная 3D-геометрия в миллиметрах (Three.js)
  ├── 2d.svg           # Векторный чертёж с data-point-id и data-inward-offset на коннекторах
  ├── ugo.svg          # Однолинейное / принципиальное УГО по ГОСТ 2.755 / 2.710 / 21.613
  └── 3d.js            # (Опционально) процедурная/параметрическая 3D-модель с анимацией
```

### Существующие категории в `/library`
- **Электрика (`domain: "electrical"`, вкладка «Щиты»):** `Автоматические выключатели`, `УЗО и дифавтоматы`, `Реле контроля и защиты`, `Коммутационное оборудование`, `Клеммы и шины`, `Источники питания`, `Контроллеры и автоматика`, `Счётчики и измерение`.
- **Гидравлика / ОВК (`domain: "hydraulic"`, вкладка «Трубы»):** `Трубопроводная арматура`.
*(При необходимости можно создать новую папку категории — сканер каталога индексирует дерево автоматически.)*

---

## 2. Единая математика координат (2D ↔ 3D)

Все размеры и координаты задаются в **миллиметрах**.  
Рендерер `lib/geometry3d-builder.ts` сам масштабирует 3D-сцену (`1 ед. сцены = 10 мм`), поэтому в `3d.json` и `connectors.json` всегда пиши **миллиметры**, а в `3d.js` (Three.js) — **сантиметры** (`мм / 10`).

| Представление | Система координат | Начало и направления осей |
|---|---|---|
| `2d.svg` и `pos2d` | `viewBox="0 0 frameW frameH"` | `X`: вправо (`0 .. frameW`). `Y`: вниз (`0 .. frameH`). |
| `3d.json` и `pos3d` | `din_center_x_back_y_center_z` | `X`: ширина от центра (`-W/2 .. +W/2`).<br>`Y`: глубина от задней стенки/DIN (`0 .. depth`, фасад в `+Y`).<br>`Z`: вертикаль от центра (`-H/2` верх, `+H/2` низ). |
| `ugo.svg` | Собственный `viewBox` знака | Зависит от символа УГО, не привязан к габариту `2d.svg`. |

### Обязательные формулы связки `pos2d` ↔ `pos3d`
Для любого коннектора должна выполняться связка (с точностью ≤ `0.05 мм`):
```text
pos3d.x = pos2d.x - frameW / 2
pos3d.z = pos2d.y - frameH / 2
pos3d.y = глубина клеммы от задней стенки корпуса (0 .. depth)
```
Сторона и единичные векторы выхода провода **наружу от клеммы**:
- `top`: `side: "top"`, `2d: { dx: 0, dy: -1 }`, `3d: { dx: 0, dy: 0, dz: -1 }`
- `bottom`: `side: "bottom"`, `2d: { dx: 0, dy: 1 }`, `3d: { dx: 0, dy: 0, dz: 1 }`
- `left`: `side: "left"`, `2d: { dx: -1, dy: 0 }`, `3d: { dx: -1, dy: 0, dz: 0 }`
- `right`: `side: "right"`, `2d: { dx: 1, dy: 0 }`, `3d: { dx: 1, dy: 0, dz: 0 }`

---

## 3. Эталонный пример разбора: `EKF_MRVA_63A`

Смотри полный комплект файлов `EKF_MRVA_63A` в `/library/Реле контроля и защиты/EKF_MRVA_63A/` и подробный код в `examples/ekf-mrva-63a-reference.md`.

Кратко логика расчёта на примере `EKF_MRVA_63A`:
1. **Паспортные габариты**: `89 × 85 × 67.5 мм` (`5` DIN-модулей), `frameW = 89`, `frameH = 85`, центр `(44.5, 42.5)`.
2. **4 полюса (`N`, `L1`, `L2`, `L3`)**: ширина полюсной ячейки `89 / 4 = 22.25 мм`.
   - Центры клемм по X в 2D: `11.125`, `33.375`, `55.625`, `77.875`.
   - В 3D (`x2d - 44.5`): `-33.375`, `-11.125`, `+11.125`, `+33.375`.
3. **Верхний и нижний ряд**:
   - Выход сверху (`N_out`, `L1_out`, `L2_out`, `L3_out`): `pos2d.y = 0` → `pos3d.z = -42.5`, `pos3d.y = 27.5`.
   - Вход снизу (`N_in`, `L1_in`, `L2_in`, `L3_in`): `pos2d.y = 85` → `pos3d.z = +42.5`, `pos3d.y = 27.5`.
4. **Клеммные винты в `3d.json`**: 8 цилиндров `material: "steel"` с `positionMm[0] ∈ {-33.375, -11.125, 11.125, 33.375}` — строго совпадают с `pos3d.x` клемм.

---

## 4. Пошаговый алгоритм создания нового компонента

### Шаг 1. Собери паспортные данные (без выдумок)
Зафиксируй по чертежу/паспорту/фото:
- `width × height × depth` в мм, число модулей DIN;
- полный список клемм, их назначение (`power_in`, `power_out`, `neutral`, `pe`, `control`, `universal`), диапазон сечений и момент затяжки.
*(Никогда не придумывай количество клемм и габариты корпуса — если данных не хватает, уточни по паспорту или у пользователя.)*

### Шаг 2. Создай `meta.json`

Пример для **электрики** (`domain: "electrical"`):
```json
{
  "componentCode": "CODE_NAME",
  "domain": "electrical",
  "title": "Полное наименование аппарата",
  "manufacturer": "Производитель",
  "article": "Артикул",
  "category": "relay",
  "modules": 5,
  "poleCount": 4,
  "poles": "3P + N",
  "ratedCurrent": "63 А",
  "ratedCurrentA": 63,
  "voltage": "3×230 / 400 В ~ 50 Гц",
  "dinRail": true,
  "dimensionsMm": { "width": 89, "height": 85, "depth": 67.5 },
  "mounting": "DIN-рейка 35 мм",
  "description": "Краткое техническое описание.",
  "interactiveFeatures": ["power", "displayMode", "faultSim"]
}
```
Пример для **гидравлики / трубной арматуры** (`domain: "hydraulic"`, параметрический клапан):
```json
{
  "title": "3-ходовой смесительный клапан STOUT SVM-0003",
  "domain": "hydraulic",
  "dinRail": false,
  "manufacturer": "STOUT",
  "article": "SVM-0003-20",
  "poles": "3-ходовой (L / T)",
  "ratedCurrent": "Kvs 6.3 м³/ч (PN10)",
  "voltage": "Tmax +110 °C",
  "dimensionsMm": { "width": 80, "height": 70.1, "depth": 86.5 },
  "mounting": "Резьбовое соединение Rp (G 1/2\" – G 2\")",
  "description": "Поворотный 3-ходовой смесительный клапан.",
  "interactiveFeatures": ["dnSelector", "mixScale", "xrayCut", "portType"],
  "parametricSpec": {
    "kind": "three_way_mixing_valve",
    "defaultDn": 20,
    "defaultMixPosition": 5,
    "defaultPortMode": "L",
    "defaultInwardOffsetMm": 13.5,
    "dnOptions": [15, 20, 25, 32, 40, 50]
  }
}
```

### Шаг 3. Создай `connectors.json`
Для каждого коннектора задай:
- `id`: уникальный идентификатор (`L1_in`, `L1_out`, `N_in`, `Q1`, `PIPE_MIX`, `PIPE_HOT`, `PIPE_COLD`);
- `connectorKind`: `"electrical"` (клемма) или `"pipe"` (трубный порт);
- `label`, `terminal`, `terminalGroup`;
- `role`:
  - электрика: `power_in | power_out | neutral | pe | control | universal`;
  - трубы: `pipe_hot_in | pipe_cold_in | pipe_mix_out | pipe_supply | pipe_return | pipe_drain`;
- `clampType`:
  - электрика: `screw | spring | busbar | lug`;
  - трубы: `thread_female | thread_male | flange | press_fit | compression`;
- **`inwardOffsetMm`**: глубина захода трубы внутрь резьбы/раструба или жилы провода в зажим клеммы (в мм, `>= 0`). Это значение используется плагинами Revit/Archicad для точного расчёта длин резки (`L_cut = L_model + inwardA + inwardB`).
- Для электрики: `wireSectionMinMm2`, `wireSectionMaxMm2`, `torqueNm`, `defaultWireColor` по ПУЭ (`L1 #854d0e`, `L2 #1e293b`, `L3 #64748b`, `N #2563eb`, `PE #16a34a`, сигнал `#dc2626`).
- Для труб: `pipeDiameterDn`, `pipeThread`, `flowDirection` (`inlet | outlet | bidirectional`), `medium` (`hot_water | cold_water | mixed_water | glycol | universal`), `defaultWireColor` (`#ef4444` / `#0284c7` / `#f97316`).
- `pos2d` и `pos3d`, проверенные по формуле из раздела 2.

> **Важно для разных классов оборудования**:
> - На стандартных DIN-аппаратах (автоматы, УЗО, реле) `pos2d.y = 0` сверху и `pos2d.y = frameH` снизу.
> - На многоярусных шинных блоках (`EKF_SHRB_160`) и контроллерах со ступенчатыми карманами (`WIREN_BOARD_8`, `WB_MAP12E`, `ZENTEC_M303`) `pos2d` ставится **строго в центр головки соответствующего винта**, а `pos3d.y` — на глубину реальной клеммной колодки.
> - На трубной арматуре (`STOUT_SVM_0003`) `pos2d` ставится на торец патрубка (`x = 0`, `x = frameW`, `y = 0`), а `pos3d.y` — строго на центр оси трубы (`pipeAxisYMm`).

### Шаг 4. Создай `3d.json` (и при необходимости `3d.js`)
Обязательный каркас `3d.json`:
```json
{
  "version": 1,
  "units": "mm",
  "coordinateSystem": "din_center_x_back_y_center_z",
  "componentCode": "CODE_NAME",
  "dimensionsMm": { "width": 89, "height": 85, "depth": 67.5 },
  "materials": {
    "body": { "color": "#f1f5f9", "roughness": 0.36, "metalness": 0.04 },
    "steel": { "color": "#cbd5e1", "roughness": 0.24, "metalness": 0.88 }
  },
  "nodes": []
}
```
Правила узлов `nodes`:
1. **`extrudeProfile`** — ступенчатый профиль корпуса в плоскости `(Z, Y)` с вырезом под DIN-рейку TS 35×7.5 (`z` от `-17.5` до `+17.5`, `y` от `2.2` до `8.5` мм).
   - **Критично**: не делай длинных наклонных скосов над клеммными карманами! Скос может пересечь высоту `pos3d.y` и «проглотить» 3D-винты клемм. Делай прямые ступени под `90°` над клеммами.
2. **`box`** — клеммные колодки, экраны, перегородки, DIN-защёлка, монтажные фланцы.
3. **`cylinder`** — клеммные винты (`material: "steel"`), кнопки, светодиоды, патрубки и шестигранники под ключ (`radialSegments: 6`). Ось цилиндра по умолчанию вдоль `Y`. Для электрики у каждого коннектора в `connectors.json` обязан существовать стальной винт с совпадающим `positionMm[0] = pos3d.x`, выступающий над колодкой на `+0.2..0.4 мм`.
4. **`faceLabel`** — лицевая накладка-маркировка / шкала: ставь `positionMm[1] = depth + 0.25..0.35`, чтобы исключить Z-fighting.
5. Все имена материалов в `nodes` обязаны быть объявлены в `materials`.
6. Если нужна живая анимация или параметрика (экран, меню, рычаг, шток клапана, X-Ray разрез), добавь `3d.js` с экспортом `export default function createModel(THREE)` и методом `updateState(state)` (единицы в Three.js = `мм / 10`).

### Шаг 5. Создай `2d.svg`
- `viewBox="0 0 <frameW> <frameH>"`, `width="<frameW>mm"`, `height="<frameH>mm"`.
- Уникальный `id` корневого `<svg>` и **префикс `<COMPONENT_CODE>_` у всех `id` внутри `<defs>`** (`<linearGradient>`, `<radialGradient>`, `<g>`), иначе градиенты разных аппаратов на одном листе конфликтуют.
- **Разметка коннекторов**: на группе/элементе каждого коннектора поставь разрешённые `data-*` атрибуты (включая `data-inward-offset`):
  ```xml
  <g data-point-id="L1_in" data-terminal="L1" data-role="Phase" data-type="target" data-inward-offset="12">
    <use href="#CODE_NAME_screw" x="33.375" y="77.8" />
  </g>
  ```
  - `data-point-id` обязан **буквально совпадать** с `id` в `connectors.json`.
  - Для трубных портов дополнительно можно указывать `data-connector-kind="pipe"`, `data-pipe-dn`, `data-pipe-thread`, `data-flow-dir`, `data-medium`, `data-inward-offset`.
  - Не используй `<script>`, `<style>`, `on*`-обработчики и внешние ссылки `http...`. Не рисуй цветные маркеры пинов поверх чертежа — их отрисует интерфейс.

### Шаг 6. Создай `ugo.svg`
- Строго чёрно-белое УГО по ГОСТ 2.755 / 2.756 / 2.710 / 21.613 (`stroke="#0f172a"`, `fill="none"`, основные линии `0.5–0.65`, вспомогательные `0.35`, узлы-точки `r="0.9"` с `fill="#0f172a"`).
- Позиционное обозначение по ГОСТ 2.710 (`QF`, `QFD`, `QS`, `KM`, `KV`, `KA`, `KT`, `FV`, `PI`/`Wh`, `XT`, `A`), для арматуры — стандартный символ клапана с треугольниками портов и обозначением прохода (`L-port` / `T-port`).
- Никаких цветных фоновых заливок и градиентов.

---

## 5. Проверка и добавление в каталог + SQLite `library.db`

### 5.1 Обязательная проверка валидатором
Запусти скрипт проверки для позиции каталога RuBIM (электрика и гидравлика):
```bash
node skills/electrical-component-bundle/scripts/validate-component.mjs "library/<Категория>/<COMPONENT_CODE>" --strict
```
Пока скрипт не выдаст `[OK]`, исправь все `[ERR]` и `[WARN]`.

При необходимости строгой проверки под IQ220 (флаг `--iq220`) или выгрузки единого пакета обмена (`_bundle.json` с авто-санитайзингом атрибутов):
```bash
node skills/electrical-component-bundle/scripts/validate-component.mjs "library/<Категория>/<COMPONENT_CODE>" --strict --emit-bundle "out/<COMPONENT_CODE>_bundle.json"
```

### 5.2 Добавление в каталог и `library.db`
В приложении работают два синхронизированных способа добавления:

1. **Через папку `/library/<Категория>/<COMPONENT_CODE>/` (основной для агента)**:
   - Положи все файлы компонента в папку `/library/<Категория>/<COMPONENT_CODE>/`.
   - При обращении к `GET /api/library` сканер `lib/library-scanner.ts` автоматически вычисляет SHA-1 хэш файлов на диске и синхронизирует компонент в SQLite-базу `library.db`.
   - Проверь синхронизацию командой:
     ```bash
     node -e '(async () => { const r = await fetch("http://localhost:3000/api/library"); const d = await r.json(); const c = d.components?.find(x => x.code === "<COMPONENT_CODE>"); console.log(r.status, !!c, c?.meta?.domain, c?.connectors?.length, c?.has2d, c?.hasUgo, c?.has3dJson); })();'
     ```

2. **Через HTTP API (`POST /api/library` или `POST /api/library/import`)**:
   - Если компонент передаётся программно из внешнего сервиса, отправь JSON в `POST /api/library` с полями `category`, `code`, `meta`, `connectors`, `svgContent`, `ugoSvgContent`, `geometry3dContent`, `code3dContent` — сервер запишет запись в `library.db` и сохранит файлы на диск.

---

## 6. Финальный чек-лист агента

- [ ] Папка `/library/<Категория>/<COMPONENT_CODE>/` содержит `meta.json`, `connectors.json`, `3d.json`, `2d.svg`, `ugo.svg` (и опционально `3d.js`).
- [ ] В `meta.json` задан `domain` (`"electrical"` или `"hydraulic"`), `dimensionsMm` согласованы с `3d.json` и `viewBox` в `2d.svg`.
- [ ] Для каждого коннектора: `pos3d.x = pos2d.x - frameW / 2`, `pos3d.z = pos2d.y - frameH / 2`, `pos2d.side === pos3d.side`, задан `inwardOffsetMm >= 0`.
- [ ] Для электрических аппаратов в `3d.json` у каждого коннектора есть стальной винт с совпадающим `X`, не перекрытый наклонной стенкой корпуса.
- [ ] В `2d.svg` у каждого коннектора задан `data-point-id` и `data-inward-offset`, все `<defs>` имеют префикс `<CODE>_`, отсутствуют `<script>`, `<style>`, `on*`.
- [ ] `ugo.svg` выполнен в строгом чёрно-белом стандарте ГОСТ ЕСКД.
- [ ] `validate-component.mjs --strict` завершился с `[OK]`.
- [ ] Компонент виден в `GET /api/library` (`has2d: true`, `hasUgo: true`, `has3dJson: true`, все коннекторы с `inwardOffsetMm`).
