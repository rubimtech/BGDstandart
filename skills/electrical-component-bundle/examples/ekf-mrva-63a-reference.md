# Эталонный пример создания компонента: `EKF_MRVA_63A` (и `EKF_SHRB_160`)

Используй этот разбор как образец при создании нового компонента электрооборудования: от расчёта координат и коннекторов до готовых файлов `meta.json`, `connectors.json`, `3d.json`, `2d.svg`, `ugo.svg` и добавления в каталог.

---

## 1. Классический модульный DIN-аппарат: `EKF_MRVA_63A`

Папка в каталоге: `/library/Реле контроля и защиты/EKF_MRVA_63A/`

### Шаг 1. Геометрия и расчёт клемм (миллиметры)
- Габариты по паспорту: **`width = 89` мм**, **`height = 85` мм**, **`depth = 67.5` мм**, `5` DIN-модулей.
- Рамка `2d.svg`: `viewBox="0 0 89 85"` (`frameW = 89`, `frameH = 85`, центр `(44.5, 42.5)`).
- 4 полюса (`N`, `L1`, `L2`, `L3`) расположены в 4 ячейках по `22.25` мм (`89 / 4`):
  - центры по X в 2D: `11.125`, `33.375`, `55.625`, `77.875`;
  - пересчёт в 3D (`pos3d.x = pos2d.x - frameW / 2`):
    - `11.125 - 44.5 = -33.375`
    - `33.375 - 44.5 = -11.125`
    - `55.625 - 44.5 = +11.125`
    - `77.875 - 44.5 = +33.375`
- Пересчёт по вертикали (`pos3d.z = pos2d.y - frameH / 2`):
  - Верхний ряд (выход): `pos2d.y = 0`, `side = "top"`, `direction2d = { dx: 0, dy: -1 }` → `pos3d.z = 0 - 42.5 = -42.5`, `direction3d = { dx: 0, dy: 0, dz: -1 }`.
  - Нижний ряд (вход): `pos2d.y = 85`, `side = "bottom"`, `direction2d = { dx: 0, dy: 1 }` → `pos3d.z = 85 - 42.5 = +42.5`, `direction3d = { dx: 0, dy: 0, dz: 1 }`.
- Глубина контактного зажима от задней стены (DIN-рейки): `pos3d.y = 27.5` мм.
- Винты в `3d.json` ставим цилиндрами `material: "steel"` на уступе корпуса (`y = 49.0` мм, `z = ±34.5` мм) строго с теми же `X`: `-33.375, -11.125, +11.125, +33.375`.

---

### Шаг 2. `meta.json`

```json
{
  "componentCode": "EKF_MRVA_63A",
  "title": "Трёхфазное реле напряжения и тока EKF MRVA 63A",
  "manufacturer": "EKF",
  "article": "MRVA 63A",
  "category": "relay",
  "modules": 5,
  "poleCount": 4,
  "poles": "3P + N",
  "ratedCurrent": "63 А",
  "ratedCurrentA": 63,
  "voltage": "3×230 / 400 В ~ 50 Гц",
  "dinRail": true,
  "dimensionsMm": {
    "width": 89,
    "height": 85,
    "depth": 67.5
  },
  "mounting": "DIN-рейка 35 мм",
  "description": "Многофункциональное трёхфазное реле контроля напряжения, перекоса фаз и максимального тока со встроенным силовым контактором 63 А и светодиодным 7-сегментным дисплеем.",
  "interactiveFeatures": ["power", "displayMode", "faultSim"]
}
```

---

### Шаг 3. `connectors.json` (точки трассировки для 2D и 3D)

```json
{
  "version": 1,
  "units": "mm",
  "componentCode": "EKF_MRVA_63A",
  "connectors": [
    {
      "id": "N_out",
      "label": "N OUT",
      "terminal": "N",
      "terminalGroup": "N",
      "role": "neutral",
      "clampType": "screw",
      "wireSectionMinMm2": 1.5,
      "wireSectionMaxMm2": 25,
      "torqueNm": 2.5,
      "defaultWireColor": "#2563eb",
      "pos2d": { "x": 11.125, "y": 0, "side": "top", "direction": { "dx": 0, "dy": -1 } },
      "pos3d": { "x": -33.375, "y": 27.5, "z": -42.5, "side": "top", "direction": { "dx": 0, "dy": 0, "dz": -1 } }
    },
    {
      "id": "L1_out",
      "label": "L1 OUT",
      "terminal": "L1",
      "terminalGroup": "L1",
      "role": "power_out",
      "clampType": "screw",
      "wireSectionMinMm2": 1.5,
      "wireSectionMaxMm2": 25,
      "torqueNm": 2.5,
      "defaultWireColor": "#854d0e",
      "pos2d": { "x": 33.375, "y": 0, "side": "top", "direction": { "dx": 0, "dy": -1 } },
      "pos3d": { "x": -11.125, "y": 27.5, "z": -42.5, "side": "top", "direction": { "dx": 0, "dy": 0, "dz": -1 } }
    },
    {
      "id": "L2_out",
      "label": "L2 OUT",
      "terminal": "L2",
      "terminalGroup": "L2",
      "role": "power_out",
      "clampType": "screw",
      "wireSectionMinMm2": 1.5,
      "wireSectionMaxMm2": 25,
      "torqueNm": 2.5,
      "defaultWireColor": "#1e293b",
      "pos2d": { "x": 55.625, "y": 0, "side": "top", "direction": { "dx": 0, "dy": -1 } },
      "pos3d": { "x": 11.125, "y": 27.5, "z": -42.5, "side": "top", "direction": { "dx": 0, "dy": 0, "dz": -1 } }
    },
    {
      "id": "L3_out",
      "label": "L3 OUT",
      "terminal": "L3",
      "terminalGroup": "L3",
      "role": "power_out",
      "clampType": "screw",
      "wireSectionMinMm2": 1.5,
      "wireSectionMaxMm2": 25,
      "torqueNm": 2.5,
      "defaultWireColor": "#64748b",
      "pos2d": { "x": 77.875, "y": 0, "side": "top", "direction": { "dx": 0, "dy": -1 } },
      "pos3d": { "x": 33.375, "y": 27.5, "z": -42.5, "side": "top", "direction": { "dx": 0, "dy": 0, "dz": -1 } }
    },
    {
      "id": "N_in",
      "label": "N IN",
      "terminal": "N",
      "terminalGroup": "N",
      "role": "neutral",
      "clampType": "screw",
      "wireSectionMinMm2": 1.5,
      "wireSectionMaxMm2": 25,
      "torqueNm": 2.5,
      "defaultWireColor": "#2563eb",
      "pos2d": { "x": 11.125, "y": 85, "side": "bottom", "direction": { "dx": 0, "dy": 1 } },
      "pos3d": { "x": -33.375, "y": 27.5, "z": 42.5, "side": "bottom", "direction": { "dx": 0, "dy": 0, "dz": 1 } }
    },
    {
      "id": "L1_in",
      "label": "L1 IN",
      "terminal": "L1",
      "terminalGroup": "L1",
      "role": "power_in",
      "clampType": "screw",
      "wireSectionMinMm2": 1.5,
      "wireSectionMaxMm2": 25,
      "torqueNm": 2.5,
      "defaultWireColor": "#854d0e",
      "pos2d": { "x": 33.375, "y": 85, "side": "bottom", "direction": { "dx": 0, "dy": 1 } },
      "pos3d": { "x": -11.125, "y": 27.5, "z": 42.5, "side": "bottom", "direction": { "dx": 0, "dy": 0, "dz": 1 } }
    },
    {
      "id": "L2_in",
      "label": "L2 IN",
      "terminal": "L2",
      "terminalGroup": "L2",
      "role": "power_in",
      "clampType": "screw",
      "wireSectionMinMm2": 1.5,
      "wireSectionMaxMm2": 25,
      "torqueNm": 2.5,
      "defaultWireColor": "#1e293b",
      "pos2d": { "x": 55.625, "y": 85, "side": "bottom", "direction": { "dx": 0, "dy": 1 } },
      "pos3d": { "x": 11.125, "y": 27.5, "z": 42.5, "side": "bottom", "direction": { "dx": 0, "dy": 0, "dz": 1 } }
    },
    {
      "id": "L3_in",
      "label": "L3 IN",
      "terminal": "L3",
      "terminalGroup": "L3",
      "role": "power_in",
      "clampType": "screw",
      "wireSectionMinMm2": 1.5,
      "wireSectionMaxMm2": 25,
      "torqueNm": 2.5,
      "defaultWireColor": "#64748b",
      "pos2d": { "x": 77.875, "y": 85, "side": "bottom", "direction": { "dx": 0, "dy": 1 } },
      "pos3d": { "x": 33.375, "y": 27.5, "z": 42.5, "side": "bottom", "direction": { "dx": 0, "dy": 0, "dz": 1 } }
    }
  ]
}
```

---

### Шаг 4. `3d.json` (декларативная 3D-геометрия)

```json
{
  "version": 1,
  "units": "mm",
  "coordinateSystem": "din_center_x_back_y_center_z",
  "componentCode": "EKF_MRVA_63A",
  "dimensionsMm": { "width": 89, "height": 85, "depth": 67.5 },
  "materials": {
    "body": { "color": "#f1f5f9", "roughness": 0.36, "metalness": 0.04 },
    "screen": { "color": "#0f172a", "roughness": 0.2, "metalness": 0.1 },
    "btnRed": { "color": "#dc2626", "roughness": 0.35, "metalness": 0.05 },
    "steel": { "color": "#cbd5e1", "roughness": 0.24, "metalness": 0.88 }
  },
  "nodes": [
    {
      "type": "extrudeProfile",
      "name": "mrva_housing",
      "material": "body",
      "widthMm": 89,
      "bevelMm": 0.28,
      "points": [
        [-41.1, 2.2], [-42.5, 11], [-42.5, 48.0],
        [-22.5, 50.0], [-22.5, 66.5], [-21.2, 67.5],
        [21.2, 67.5], [22.5, 66.5], [22.5, 50.0],
        [42.5, 48.0], [42.5, 11], [41.1, 2.2],
        [17.5, 2.2], [17.5, 8.5], [-17.5, 8.5], [-17.5, 2.2]
      ]
    },
    {
      "type": "faceLabel",
      "name": "front_plate",
      "sizeMm": [87, 43],
      "positionMm": [0, 67.75, 0],
      "bgColor": "#f8fafc",
      "accentColor": "#dc2626",
      "title": "EKF MRVA 63A",
      "subtitle": "3×230/400V ~ 63A",
      "badge": "230V / 16.0A",
      "footerText": "N  L1  L2  L3"
    },
    { "type": "box", "name": "led_display", "material": "screen", "sizeMm": [72, 1.5, 17], "positionMm": [0, 68.1, -3.5] },
    { "type": "cylinder", "name": "btn_set", "material": "btnRed", "radiusTopMm": 2.8, "radiusBottomMm": 2.8, "heightMm": 1.6, "positionMm": [-22, 68.2, 13.5] },
    { "type": "cylinder", "name": "btn_up", "material": "btnRed", "radiusTopMm": 2.8, "radiusBottomMm": 2.8, "heightMm": 1.6, "positionMm": [-7.5, 68.2, 13.5] },
    { "type": "cylinder", "name": "btn_down", "material": "btnRed", "radiusTopMm": 2.8, "radiusBottomMm": 2.8, "heightMm": 1.6, "positionMm": [7.5, 68.2, 13.5] },
    { "type": "cylinder", "name": "btn_power", "material": "btnRed", "radiusTopMm": 2.8, "radiusBottomMm": 2.8, "heightMm": 1.6, "positionMm": [22, 68.2, 13.5] },
    { "type": "cylinder", "name": "screw_n_out", "material": "steel", "radiusTopMm": 3.1, "radiusBottomMm": 3.1, "heightMm": 1.2, "positionMm": [-33.375, 49.0, -34.5] },
    { "type": "cylinder", "name": "screw_l1_out", "material": "steel", "radiusTopMm": 3.1, "radiusBottomMm": 3.1, "heightMm": 1.2, "positionMm": [-11.125, 49.0, -34.5] },
    { "type": "cylinder", "name": "screw_l2_out", "material": "steel", "radiusTopMm": 3.1, "radiusBottomMm": 3.1, "heightMm": 1.2, "positionMm": [11.125, 49.0, -34.5] },
    { "type": "cylinder", "name": "screw_l3_out", "material": "steel", "radiusTopMm": 3.1, "radiusBottomMm": 3.1, "heightMm": 1.2, "positionMm": [33.375, 49.0, -34.5] },
    { "type": "cylinder", "name": "screw_n_in", "material": "steel", "radiusTopMm": 3.1, "radiusBottomMm": 3.1, "heightMm": 1.2, "positionMm": [-33.375, 49.0, 34.5] },
    { "type": "cylinder", "name": "screw_l1_in", "material": "steel", "radiusTopMm": 3.1, "radiusBottomMm": 3.1, "heightMm": 1.2, "positionMm": [-11.125, 49.0, 34.5] },
    { "type": "cylinder", "name": "screw_l2_in", "material": "steel", "radiusTopMm": 3.1, "radiusBottomMm": 3.1, "heightMm": 1.2, "positionMm": [11.125, 49.0, 34.5] },
    { "type": "cylinder", "name": "screw_l3_in", "material": "steel", "radiusTopMm": 3.1, "radiusBottomMm": 3.1, "heightMm": 1.2, "positionMm": [33.375, 49.0, 34.5] }
  ]
}
```

---

### Шаг 5. Каноническая разметка клемм в `2d.svg`

Для новых компонентов (и совместимости с `--strict --iq220`) градиенты и шаблоны `<defs>` префиксируются именем компонента (`EKF_MRVA_63A_...`), а каждая клемма размечается разрешёнными атрибутами `data-point-id`, `data-terminal`, `data-role`, `data-type`:

```xml
<svg xmlns="http://www.w3.org/2000/svg" width="89mm" height="85mm" viewBox="0 0 89 85" id="EKF_MRVA_63A_Front">
  <defs>
    <radialGradient id="EKF_MRVA_63A_screw_metal" cx="35%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#ffffff" />
      <stop offset="55%" stop-color="#cbd5e1" />
      <stop offset="100%" stop-color="#64748b" />
    </radialGradient>
    <g id="EKF_MRVA_63A_screw_terminal">
      <circle cx="0" cy="0" r="3.8" fill="#475569" stroke="#1e293b" stroke-width="0.22" />
      <circle cx="0" cy="0" r="3.15" fill="url(#EKF_MRVA_63A_screw_metal)" stroke="#334155" stroke-width="0.25" />
    </g>
  </defs>

  <!-- Корпус, дисплей, кнопки... -->

  <!-- Клеммы с каноническим data-point-id (совпадает с id в connectors.json) -->
  <g id="layer_terminals_pins">
    <g data-point-id="N_out" data-terminal="N" data-role="Neutral" data-type="source">
      <use href="#EKF_MRVA_63A_screw_terminal" x="11.125" y="7.2" />
    </g>
    <g data-point-id="L1_out" data-terminal="L1" data-role="Phase" data-type="source">
      <use href="#EKF_MRVA_63A_screw_terminal" x="33.375" y="7.2" />
    </g>
    <g data-point-id="L2_out" data-terminal="L2" data-role="Phase" data-type="source">
      <use href="#EKF_MRVA_63A_screw_terminal" x="55.625" y="7.2" />
    </g>
    <g data-point-id="L3_out" data-terminal="L3" data-role="Phase" data-type="source">
      <use href="#EKF_MRVA_63A_screw_terminal" x="77.875" y="7.2" />
    </g>

    <g data-point-id="N_in" data-terminal="N" data-role="Neutral" data-type="target">
      <use href="#EKF_MRVA_63A_screw_terminal" x="11.125" y="77.8" />
    </g>
    <g data-point-id="L1_in" data-terminal="L1" data-role="Phase" data-type="target">
      <use href="#EKF_MRVA_63A_screw_terminal" x="33.375" y="77.8" />
    </g>
    <g data-point-id="L2_in" data-terminal="L2" data-role="Phase" data-type="target">
      <use href="#EKF_MRVA_63A_screw_terminal" x="55.625" y="77.8" />
    </g>
    <g data-point-id="L3_in" data-terminal="L3" data-role="Phase" data-type="target">
      <use href="#EKF_MRVA_63A_screw_terminal" x="77.875" y="77.8" />
    </g>
  </g>
</svg>
```

> **Примечание**: в историческом файле `/library/Реле контроля и защиты/EKF_MRVA_63A/2d.svg` изначально использовался устаревший слой `<g id="layer_connectors">` с `data-connector-id`. В новых компонентах используй именно `data-point-id` (как показано выше). Скрипт `validate-component.mjs --emit-bundle` автоматически конвертирует `data-connector-id` в `data-point-id`.

---

### Шаг 6. `ugo.svg` (чёрно-белое УГО по ГОСТ 2.755 / 2.710)

```xml
<svg xmlns="http://www.w3.org/2000/svg" width="74mm" height="84mm" viewBox="0 0 74 84" id="GOST_KV_MRVA_63A">
  <g stroke="#0f172a" stroke-width="0.6" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <line x1="48" y1="6" x2="48" y2="28" />
    <line x1="48" y1="54" x2="48" y2="78" />
    <line x1="45.2" y1="12.0" x2="50.8" y2="9.6" stroke-width="0.5" />
    <line x1="45.2" y1="14.5" x2="50.8" y2="12.1" stroke-width="0.5" />
    <line x1="45.2" y1="17.0" x2="50.8" y2="14.6" stroke-width="0.5" />
    <line x1="45.2" y1="19.5" x2="50.8" y2="17.1" stroke-width="0.5" />
    <circle cx="48" cy="28" r="0.9" fill="#0f172a" />
    <circle cx="48" cy="54" r="0.9" fill="#0f172a" />
    <line x1="48" y1="54" x2="40" y2="30" />
    <line x1="44" y1="42" x2="34" y2="42" stroke-dasharray="2.0,1.5" stroke-width="0.45" />
    <rect x="8" y="29" width="26" height="26" stroke-width="0.6" />
    <line x1="8" y1="37.5" x2="34" y2="37.5" stroke-width="0.45" />
    <polyline points="48,66 21,66 21,55" stroke-width="0.45" />
    <circle cx="48" cy="66" r="0.9" fill="#0f172a" />
  </g>
  <g font-family="Arial, sans-serif" fill="#0f172a">
    <text x="21" y="34.8" font-size="3.8" font-weight="bold" text-anchor="middle">KV / KA</text>
    <text x="21" y="44.2" font-size="3.4" font-weight="bold" text-anchor="middle">U&lt;  U&gt;</text>
    <text x="21" y="51.2" font-size="3.4" font-weight="bold" text-anchor="middle">I&gt; · ΔU</text>
    <text x="54" y="34" font-size="4.6" font-weight="bold">KV</text>
    <text x="54" y="40.5" font-size="3.4">MRVA 63A</text>
    <text x="54" y="45.5" font-size="3.4" font-weight="bold">63А · 3P+N</text>
    <text x="54" y="50.5" font-size="3.0" fill="#475569">3×230/400В</text>
  </g>
</svg>
```

---

## 2. Нестандартный ступенчатый шинный блок: `EKF_SHRB_160`

Папка: `/library/Клеммы и шины/EKF_SHRB_160/`
- Габариты: `183 × 136 × 72 мм`.
- 4 латунные шины (`N`, `L1`, `L2`, `L3`) расположены лесенкой на разных высотах `Z` и глубинах `Y`.
- Поэтому:
  - в `2d.svg` и `connectors.json` координаты `pos2d.y` заданы **по оси винтов каждой шины** (`14`, `41`, `68`, `95` мм от верха корпуса `136 мм`);
  - в `pos3d` вычислена точная высота `z = pos2d.y - 68` (`-54`, `-27`, `0`, `+27` мм) и глубина шины `pos3d.y` (`22`, `30`, `38`, `46` мм).

## 3. Проверка валидатором

```bash
node skills/electrical-component-bundle/scripts/validate-component.mjs "library/Реле контроля и защиты/EKF_MRVA_63A" --strict
node skills/electrical-component-bundle/scripts/validate-component.mjs "library/Клеммы и шины/EKF_SHRB_160" --strict --iq220
```
