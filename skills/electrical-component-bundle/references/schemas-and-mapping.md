# Схемы данных, атрибуты SVG и маппинг каталога ↔ IQ220

## 1. Схема `meta.json`

### Поля каталога (`/library/.../meta.json` и SQLite `library.db`)
```json
{
  "title": "Трёхфазное реле напряжения и тока EKF MRVA 63A",
  "manufacturer": "EKF",
  "article": "MRVA 63A",
  "modules": 5,
  "poles": "3P + N",
  "ratedCurrent": "63 А",
  "voltage": "3×230 / 400 В ~ 50 Гц",
  "breakingCapacity": "6 кА",
  "dimensionsMm": { "width": 89, "height": 85, "depth": 67.5 },
  "mounting": "DIN-рейка 35 мм",
  "description": "Краткое техническое описание по паспорту.",
  "interactiveFeatures": ["power", "displayMode", "faultSim"]
}
```

### Дополнительные поля для IQ220 (`bundle.json`)
```json
{
  "componentCode": "EKF_MRVA_63A",
  "category": "relay",
  "poleCount": 4,
  "ratedCurrentA": 63,
  "ratedVoltage": "3×230 / 400 В",
  "dinRail": true,
  "library": {
    "baseWidthModules": 5,
    "componentWidthMm": 90,
    "componentHeightMm": 90,
    "bodyInsetMm": { "x": 0.5, "y": 2.5 }
  }
}
```

Допустимые значения `category` в IQ220 (`COMPONENT_CATEGORIES`):
`breaker` | `rcd` | `relay` | `meter` | `smart` | `contactor` | `spd` | `other` | `user` | `test`.

---

## 2. Таблица маппинга ролей и типов зажима/присоединения

### 2.1 Электрические клеммы (`connectorKind: "electrical"`)
| Каталог (`lib/library-types.ts`) | Bundle IQ220 (`connectorsSpec`) | Электрический тип IQ220 | Цвет по умолчанию (ПУЭ / ГОСТ Р 50462) |
|---|---|---|---|
| `power_in` | `power_in` | `Phase` (`target`) | `L1 #854d0e`, `L2 #1e293b`, `L3 #64748b` |
| `power_out` | `power_out` | `Phase` (`source`) | `L1 #854d0e`, `L2 #1e293b`, `L3 #64748b` |
| `neutral` | `neutral` | `Neutral` (`_in` → `target`, `_out` → `source`) | `#2563eb` |
| `pe` | `pe` | `PE` | `#16a34a` |
| `control` | `control_in` / `control_out` / `aux_no` / `aux_nc` / `signal` | `Signal` | `#dc2626` |
| `universal` | `signal` / `power_out` | `Generic` | `#475569` |

### 2.2 Трубные патрубки (`connectorKind: "pipe"`)
| Роль `role` | Назначение | `flowDirection` | `medium` | Рекомендуемый цвет |
|---|---|---|---|---|
| `pipe_hot_in` | Подача горячего теплоносителя | `inlet` | `hot_water` | `#ef4444` |
| `pipe_cold_in` | Подача холодного / обратка | `inlet` | `cold_water` | `#0284c7` |
| `pipe_mix_out` | Смешанный выход (клапаны) | `outlet` | `mixed_water` | `#f97316` |
| `pipe_supply` | Подающий патрубок | `inlet` / `bidirectional` | `hot_water` / `universal` | `#ef4444` |
| `pipe_return` | Обратный патрубок | `outlet` / `bidirectional` | `cold_water` | `#0284c7` |
| `pipe_drain` | Дренаж / слив | `outlet` | `universal` | `#64748b` |

Дополнительные поля трубного коннектора:
- `pipeDiameterDn` (`15`, `20`, `25`, `32`, `40`, `50`…),
- `pipeThread` (например, `"G 3/4\""`, `"Rp 1\""`, `"DN50 PN16"`),
- `inwardOffsetMm` — глубина захода трубы в резьбу/фитинг (мм) или провода в клемму (мм), используется в Revit/Archicad для точного расчёта длин: `L_cut = L_model + inwardOffsetMm_A + inwardOffsetMm_B`.

Допустимые `clampType`:
- для электрики: `screw`, `spring`, `busbar`, `lug` (в IQ220 `busbar`/`lug` приводятся к `screw`);
- для труб: `thread_female`, `thread_male`, `flange`, `press_fit`, `compression`.

---

## 3. Разрешённые `data-*` атрибуты в `2d.svg` (`SVG_TERMINAL_DATA_ATTRS`)

Санитайзеры и валидатор сохраняют этот белый список атрибутов:
```text
data-role           data-terminal      data-point-id       data-label
data-position       data-type          data-normal         data-x
data-y              data-group         data-terminal-id    data-polarity
data-max-section    data-max-current   data-interface-role
data-attachment     data-tooth
data-connector-kind data-pipe-dn       data-pipe-thread    data-flow-dir
data-medium         data-inward-offset
```
- `data-point-id` **обязателен** и должен строго совпадать с `id` в `connectors.json`.
- `data-inward-offset` задаёт глубину захода трубы/провода внутрь в мм (синхронизируется с `inwardOffsetMm`).
- `data-role`: `Phase | Neutral | PE | Positive | Negative | Signal | Common | Data_H | Data_L | Generic` (для труб допускается также роль коннектора или `Generic`).
- `data-type`: `target` (вход) или `source` (выход).

Пример корректной группы клеммы / патрубка в `2d.svg`:
```xml
<g data-point-id="L1_in" data-terminal="1/L1" data-role="Phase" data-type="target" data-inward-offset="12">
  <use href="#EKF_MRVA_63A_screw" x="33.375" y="75.5" />
</g>
```

---

## 4. Типовые допущения по паспортам (если данные не заданы явно)

| Класс изделия | Сечение / DN и резьба | Момент затяжки / `inwardOffsetMm` | Глубина `pos3d.y`, мм |
|---|---|---|---|
| Модульный АВ 6–63 А (1P–4P) | `1.0 – 25 мм²` | `2.0 – 2.5 Н·м` / `10 – 14 мм` | `22 – 28` |
| УЗО / Дифавтомат 16–63 А | `1.0 – 25 мм²` | `2.0 – 2.5 Н·м` / `10 – 14 мм` | `23 – 28` |
| Реле напряжения / АВР | сил. `1.5 – 25`, упр. `0.5 – 2.5 мм²` | сил. `2.5 Н·м`, `12 мм` / упр. `0.6 Н·м`, `8 мм` | `25 – 30` |
| Контактор модульный 20–63 А | сил. `1.5 – 16`, катушка `0.5 – 2.5 мм²` | `1.2 – 2.0 Н·м` / `10 – 12 мм` | `22 – 32` |
| Шинный блок / кросс-модуль 125–160 А | ввод `10 – 35`, отвод `2.5 – 16 мм²` | `4.0` / `2.5 Н·м`, `12 – 15 мм` | по ступеньке шины |
| Клемма проходная 2.5–4 мм² | `0.2 – 4 мм²` | `0.5 – 0.8 Н·м` / `8 – 10 мм` | `20 – 26` |
| Счётчик 1Ф / 3Ф | `1.5 – 25` (прямой), `0.5 – 4 мм²` (ТТ) | `2.5` / `0.8 Н·м`, `12 мм` | `20 – 26` |
| Резьбовая арматура (клапан, кран) | `DN15 (G 1/2") .. DN50 (G 2")` | заход резьбы `12 / 13.5 / 15 / 16.5 / 18 / 20 мм` | по оси трубы (`pipeAxisYMm`) |
