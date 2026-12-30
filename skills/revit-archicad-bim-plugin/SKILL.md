> **LEGACY SCOPE:** This Skill is retained for RuBIM Component Viewer compatibility and migration. New canonical components must be authored using the BGD-native Skills in [skills/README.md](../README.md). Legacy JSON/SVG validation is not BGD conformance and does not prove a native CAD/BIM adapter.

---

---
name: revit-archicad-bim-plugin
description: "Архитектурный и инженерный скилл для ИИ-агента, разрабатывающего плагины для Autodesk Revit (C# .NET Revit API) и Graphisoft Archicad (C++ APIDevKit / GDL / XML), которые импортируют компоненты из RuBIM Component Viewer, строят нативную 3D/2D/УГО геометрию, переносят параметры, создают MEP-коннекторы и рассчитывают точные длины труб и проводов с учётом inwardOffsetMm."
---

# Разработка плагинов Revit и Archicad для библиотеки RuBIM Component Viewer

Ты — ведущий BIM-разработчик (Autodesk Revit API `.NET C#` и Graphisoft Archicad `C++ APIDevKit / GDL / LP_XMLConverter`).  
Твоя задача — написать или доработать плагин для **Revit** и/или **Archicad**, который:
1. Подключается к **RuBIM Component Viewer** (через HTTP API, файл `library.db` SQLite или каталог `/library/<Категория>/<CODE>/`).
2. Преобразует декларативную и параметрическую геометрию (`3d.json`, `3d.js`, `2d.svg`, `ugo.svg`) в **нативные семейства Revit (`.rfa`)** и **библиотечные элементы Archicad (`.gsm` / GDL)**.
3. Переносит все инженерные атрибуты (`meta.json`, `parametricSpec`, `connectors`) в **общие параметры (Shared Parameters / Типоразмеры)** и **GDL-параметры / Свойства**.
4. Создаёт **MEP-коннекторы** (электрические клеммы и трубные патрубки) с правильной осью направления потока/подключения и параметром захода внутрь `inwardOffsetMm` для **точного расчёта длин подключаемых труб и кабелей/проводов**.

> Полные примеры кода (C# Revit API, GDL-скрипты, XML для `LP_XMLConverter`, таблицы преобразований для `STOUT_SVM_0003` и `EKF_MRVA_63A`) вынесены в справочник:  
> `skills/revit-archicad-bim-plugin/references/revit-archicad-geometry-and-parameters.md`
>
> Готовый проект плагина для Autodesk Revit 2022–2026 на шаблоне **Nice3point (`Nice3point.Revit.Sdk`)**: `/plugins/RuBIM.RevitPlugin/` (также доступен для скачивания через `GET /api/plugin/revit`).

---

## 1. Источники данных RuBIM Component Viewer

Плагин должен уметь читать данные из любого из трёх эквивалентных источников:

### 1.1. HTTP API сервера RuBIM Component Viewer (порт `3000` по умолчанию)
- `GET /api/library` — полный каталог: `categories[]`, `components[]`, `storageInfo`. Поддерживает кэширование через `?fingerprint=<hash>` (`{ unchanged: true }`).
- `GET /api/library/export?format=rubim&id=<CATEGORY/CODE>` — **пакет `<CODE>.rubim`** (стандартный ZIP-архив со своим расширением для плагина Revit/Archicad), внутри:
  - `manifest.json` — метаданные пакета и отчёт упрощения геометрии `revitSanitization` (`minCurveToleranceMm: 0.85`).
  - `revit/3d.revit.json` — 3D-примитивы (`extrudeProfile` с `holes`, `cylinder`, `box`, `parametricSchema`), **уже очищенные под лимит Revit ≥ 0.85 мм** (удалены микроотверстия, слиты короткие сегменты `< 0.85 мм`, поджаты минимальные толщины).
  - `revit/2d.detail.json` и `revit/ugo.detail.json` — готовые 2D-кривые (полилинии, окружности, тексты) для `NewDetailCurve`, также упрощённые до `>= 0.85 мм` и очищенные от `rubim-connectors-layer`.
  - Исходники: `meta.json`, `connectors.json`, `3d.json`, `3d.js`, `2d.svg`, `ugo.svg`.
- `GET /api/library/export?format=rubim-all` — единый ZIP-архив `rubim-library.rubim` со всеми компонентами базы (`components/<Категория>/<CODE>/...`).
- `GET /api/library/export?format=json` — единый JSON-бандл всей базы (`components[]` + `schemes[]`).
- `GET /api/library/export?format=component&id=<CATEGORY/CODE>` — экспорт одного компонента (`id`, `code`, `categoryPath`, `meta`, `svg2d`, `svgUgo`, `code3dJs`, `geometry3dJson`, `connectors`).
- `GET /api/library/export?format=db` — бинарный SQLite-файл `library.db` для автономной работы плагина без сети.

### 1.2. SQLite база `library.db` (автономный режим / кэш плагина)
Таблица `components`:
- `id`, `code`, `category_path_json`, `meta_json`, `svg_2d`, `svg_ugo`, `code_3d_js`, `geometry_3d_json`, `updated_at`.

Таблица `connectors` (связана по `component_id`):
- `id`, `connector_kind` (`'electrical' | 'pipe'`), `label`, `terminal_group`, `role`, `clamp_type`,
- электрика: `wire_section_min_mm2`, `wire_section_max_mm2`, `torque_nm`, `default_wire_color`,
- трубопроводы: `pipe_diameter_dn`, `pipe_thread`, `flow_direction` (`'inlet' | 'outlet' | 'bidirectional'`), `medium`,
- точная длина подключения: `inward_offset_mm` (`REAL`),
- координаты: `pos2d_json`, `pos3d_json`.

### 1.3. Файловая структура `/library/<Категория>/<CODE>/`
- `meta.json` — паспорт изделия, габариты `dimensionsMm`, `domain` (`"electrical"` или `"hydraulic"`), `dinRail`, `parametricSpec`.
- `connectors.json` — массив клемм/патрубков.
- `3d.json` — декларативная геометрия из примитивов (`units: "mm"`, `coordinateSystem: "din_center_x_back_y_center_z"`).
- `3d.js` — опциональный параметрический или высокодетализированный скрипт Three.js (`1 unit = 10 mm`).
- `2d.svg` — масштабируемый фронтальный чертёж в мм (`viewBox="0 0 W H"`).
- `ugo.svg` — условное графическое обозначение по ГОСТ 2.755 / 2.702 / 21.613.

---

## 2. Единая система координат RuBIM и пересчёт в Revit / Archicad

### 2.1. Координаты RuBIM (`din_center_x_back_y_center_z`)
Все размеры в `meta.json`, `3d.json`, `connectors.json` и `2d.svg` задаются **в миллиметрах (мм)**:
- **Ось `X`**: ширина слева (`-width/2`) направо (`+width/2`). Центр по ширине `X = 0`.
- **Ось `Y`**: глубина от задней/монтажной плоскости (`Y = 0`, плоскость DIN-рейки или монтажная спинка) **вперёд к фасаду** (`+depth`).
- **Ось `Z`**: высота **сверху вниз**: верхняя грань `Z = -height/2`, нижняя грань `Z = +height/2` (**внимание: знак `-Z` — это верх!**).
- **Переход из `2d.svg` (`viewBox="0 0 W H"`) в 3D**:
  ```
  X_3d = x_2d - W / 2
  Z_3d = y_2d - H / 2
  ```
- **В файле `3d.js` (Three.js)**: используется масштаб `1 unit = 10 mm` (`position_mm = position_threejs * 10`).

### 2.2. Пересчёт в Autodesk Revit (внутренние единицы — футы: `1 ft = 304.8 mm`)

В Revit обязательно выбирать **ориентацию шаблона семейства** в зависимости от `meta.domain` и `meta.dinRail`:

1. **Профиль A — Аппарат на DIN-рейку / вертикальный щитовой прибор** (`domain: "electrical"` или `dinRail: true`):
   - Фасад смотрит на пользователя в `Front/Back` или от стены `+Y`, верх прибора — `+Z` в Revit, задняя стенка (DIN-рейка) лежит на плоскости `Y = 0` (или `Wall` / `Reference Plane Back`).
   ```csharp
   const double MM_TO_FT = 1.0 / 304.8;
   XYZ ToRevitVertical(double xMm, double yMm, double zMm) =>
       new XYZ(xMm * MM_TO_FT, yMm * MM_TO_FT, -zMm * MM_TO_FT);
   ```
   *(Обратите внимание на `-zMm`: в RuBIM `+Z` направлен вниз, а в Revit `+Z` направлен вверх!)*

2. **Профиль B — Трубопроводная арматура в плане / горизонтальная установка** (`domain: "hydraulic"`, например `STOUT_SVM_0003`):
   - В шаблон `Metric Pipe Accessory.rft` / `Generic Model` горизонтальная магистраль (MIX <-> HOT) должна лежать на оси `X` в уровне этажа (`Z_rev = 0`), верхний отвод (COLD) — уходить в `+Y` на плане, а шток/рукоятка управления (`+Y` в RuBIM) смотреть вверх по `+Z` (или по оси трубы в зависимости от конвенции семейства).
   - Точка привязки по оси трубы `pipeAxisYMm` берётся из `connectors[0].pos3d.y` (например, `14.5 мм` для `STOUT_SVM_0003` DN20).
   ```csharp
   XYZ ToRevitPipePlan(double xMm, double yMm, double zMm, double pipeAxisYMm, double pipeAxisZMm) =>
       new XYZ(
           xMm * MM_TO_FT,
           -(zMm - pipeAxisZMm) * MM_TO_FT,
           (yMm - pipeAxisYMm) * MM_TO_FT
       );
   ```
   При таком отображении оси `PIPE_MIX` (`dx=-1`) и `PIPE_HOT` (`dx=+1`) лежат строго на оси `X` при `Z_rev = 0` (центр врезки в трубу), а `PIPE_COLD` (`dz=-1` в RuBIM) направлен строго в `+Y` в Revit.

### 2.3. Пересчёт в Graphisoft Archicad / GDL (внутренние единицы — метры: `1 m = 1000 mm`)

В GDL-скриптах все линейные величины переводятся как `mm * 0.001`:
- **Профиль A — Щитовой электроприбор в 3D (вертикальный монтаж на DIN-рейке / стене)**:
  ```gdl
  x_ac =  x_mm * 0.001
  y_ac =  y_mm * 0.001   ! глубина от стены вперёд (или -y_mm при монтаже лицом к +Y)
  z_ac = -z_mm * 0.001   ! верх = +Z, низ = -Z
  ```
- **Профиль B — Трубопроводная арматура (горизонтальный план этажа, как 2D-вид сверху)**:
  ```gdl
  x_ac =  x_mm * 0.001
  y_ac = -z_mm * 0.001   ! верх 2d.svg (-Z) совпадает с +Y плана Archicad
  z_ac =  y_mm * 0.001   ! рукоятка/привод (+Y RuBIM) направлены вверх по +Z
  ```

---

## 3. Преобразование 3D-геометрии (`3d.json` и `3d.js`)

### 3.1. Прямая трансляция примитивов `3d.json` (рекомендуемый нативный путь)

`3d.json` содержит массив `nodes[]` и словарь `materials`. Каждый тип узла отображается в нативный CAD-примитив:

| Тип узла `3d.json` | Смысл в RuBIM | Нативный примитив Revit API | Нативный примитив Archicad GDL |
|---|---|---|---|
| `extrudeProfile` | Профиль `[zMm, yMm][]`, выдавленный вдоль `X` на `widthMm` (с фаской `bevelMm`) | `FamilyCreate.NewExtrusion(true, curveArrArray, sketchPlane, widthMm * MM_TO_FT)` в плоскости `YZ` с центром `-width/2..+width/2` | `ROTY 90` + `ADDZ -width_m/2` + `PRISM_ n, width_m, ...` (точки `z_m, y_m`) + `DEL 2` |
| `box` | Параллелепипед `sizeMm [sx, sy, sz]` в `positionMm`, поворот `rotationDeg` | Прямоугольный `NewExtrusion` от `-sz/2` до `+sz/2` + `ElementTransformUtils.RotateElement` | `ADD x, y, z` + повороты `ROTX/ROTY/ROTZ` + `ADD -sx/2, -sy/2, -sz/2` + `BLOCK sx, sy, sz` |
| `cylinder` (`radialSegments != 6`) | Цилиндр или усечённый конус (`radiusTopMm != radiusBottomMm`), ось по `Y` до `rotationDeg` | При равных радиусах — круговой `NewExtrusion`; при конусе (`rTop != rBot`) — `NewRevolve` вокруг локальной оси | `RESOL radialSegments` + `CYLIND height_m, radius_m` (или `CONE height_m, rBot_m, rTop_m, 90, 90`) |
| `cylinder` (`radialSegments == 6`) | Шестигранник под ключ (штуцер/гайка патрубка) | `NewExtrusion` правильного 6-угольника (6 `Line.CreateBound`) | `RESOL 6` + `CYLIND height_m, radius_m` (в GDL `RESOL 6` + `CYLIND` строит идеальную призму) |
| `faceLabel` | Лицевая шильда/панель с текстом `title`, `subtitle`, `badge` | Тонкий `Extrusion` толщ. `0.4 мм` с цветом `bgColor` + `FamilyCreate.NewModelText(...)` | Тонкий `BLOCK` толщ. `0.0004` + `DEFINE STYLE` + `TEXT 0.001, 0, title` |

> **Критично по поворотам в `3d.json`**: в Three.js ось цилиндра до поворота — локальная `Y` (в RuBIM — глубина от задней стенки к фасаду). Поворот `rotationDeg: [rx, ry, rz]` применяется в порядке Euler `'XYZ'` (сначала вокруг X, затем Y, затем Z). В GDL обратный порядок трансформаций: `ADD` → `ROTX rx` → `ROTY ry` → `ROTZ rz` → `ADDY -h/2` → `ROTX -90` (чтобы перевести GDL-ось цилиндра `Z` на ось `Y`) → `CYLIND`.

### 3.2. Работа с параметрическими и скрипт-компонентами (`3d.js` + `parametricSpec`)

Если у компонента задан `meta.parametricSpec` (например, `kind: "three_way_mixing_valve"` у `STOUT_SVM_0003`):
1. **Не запекай один статический меш для всех DN!** Вместо этого:
   - **В Revit**: создай **параметрическое семейство** (размеры корпуса `L`, `H`, `H1`, `H2`, диаметр патрубка `DN`, длина резьбы `inwardOffsetMm`, угол поворота ручки `MixPosition * 9°`) и привяжи их к **Таблице поиска (Lookup Table CSV)** или к набору **Типоразмеров (`FamilyType`)** для `DN15, DN20, DN25, DN32, DN40, DN50`.
   - **В Archicad**: вынеси `dn_nom` (`VALUES "dn_nom" 15, 20, 25, 32, 40, 50`), `mix_pos` (`VALUES "mix_pos" RANGE [0, 10] STEP 1`), `port_mode` (`VALUES "port_mode" "L-port", "T-port"`) и `inward_offset_mm` в `PARAMETERS` и `PARAMETER SCRIPT` (`LOCK` автоматических параметров или расчёт по `dn_nom`), а 3D-скрипт строй процедурно.
2. Если у компонента есть только произвольный `3d.js` без `3d.json` (например, сложный корпус контроллера `Wiren_Board_8` или `Gidrolock_Standard_Radio_WiFi`):
   - Либо парси AST / выполняй `3d.js` в headless Node.js / WebView2 (`buildScene(THREE)` → `GLTFExporter` / `OBJExporter` / треугольники),
   - И импортируй геометрию в Revit как `TessellatedShapeBuilder` / `FreeFormElement` (или `DirectShape` внутри `.rfa` с назначением материалов `Material`), а в Archicad — как `TEVE` / `VERT` + `EDGE` + `PGON` + `BODY` в `3D SCRIPT` (или через `LP_XMLConverter` `<Section_3D>`).
   - Коннекторы при этом **всегда** строятся нативными объектами (`ConnectorElement` / MEP Port) по данным из `connectors.json`, а не из треугольников меша!

---

## 4. Преобразование `2d.svg` и `ugo.svg` в 2D-виды и аннотации

В RuBIM каждый компонент несёт два 2D-представления:
- **`2d.svg`** — точный масштабный чертёж (Высокая детализация / `Fine`): корпус, клеммы/патрубки, маркировка, шкала.
- **`ugo.svg`** — условное графическое обозначение по ГОСТ (Низкая/Средняя детализация / `Coarse` / схемный вид).

### 4.1. Маппинг в Autodesk Revit
1. **Детальное 2D-представление (`Fine` / Фасад или План)**:
   - Парси SVG DOM (`<rect>`, `<circle>`, `<line>`, `<polyline>`, `<polygon>`, `<path>`), применяй матрицу `transform` и переводи координаты `(x, y)` в футы:
     - На плане арматуры (`domain: "hydraulic"`): `X_rev = (x - W/2) * MM_TO_FT`, `Y_rev = -(y - H/2) * MM_TO_FT`.
     - На фасаде щитового прибора (`domain: "electrical"`): `X_rev = (x - W/2) * MM_TO_FT`, `Z_rev = -(y - H/2) * MM_TO_FT` (в плоскости Front/Back).
   - Создавай `FamilyCreate.NewDetailCurve(view, curve)` (линии/дуги) и `FilledRegion` для цветных заливок, задавая `Visibility.SetVisibility()` только для `DetailLevel == Fine`.
2. **УГО (`ugo.svg` → `Coarse` / Схема)**:
   - Помещай линии/окружности `ugo.svg` в вложенное семейство `Generic Annotation` (или `DetailCurve` в семействе) и включай видимость **только при `Coarse` (Низкая детализация)**, а 3D-геометрию скрывай на планах/фасадах в режиме `Coarse` (`FamilyElementVisibility` -> `IsShownInCoarse = false`).
   - Важно: пропусти слой `<g id="rubim-connectors-layer">` при рисовании декоративных линий — коннекторы в Revit отображаются системными значками коннекторов.

### 4.2. Маппинг в Graphisoft Archicad (GDL `2D SCRIPT`)
В `2D SCRIPT` GDL используй встроенный масштаб/MVO (`GLOB_SCALE`) или булевый параметр `bShowUgo`:
- Если `bShowUgo` включён (или `GLOB_SCALE >= 50` при автоматическом режиме): выполняй блок трансляции `ugo.svg` (`LINE2`, `CIRCLE2`, `ARC2`, `POLY2_B`, `TEXT2` — с опциональной масштабируемостью в мм бумаги для мелких масштабов).
- Иначе: выполняй блок трансляции `2d.svg` в реальных миллиметрах (`* 0.001`), сохраняя `PEN` и `FILL` по цветам SVG.

---

## 5. Перенос параметров (`meta.json`, `parametricSpec`, `connectors`)

### 5.1. Категории и параметры в Revit
| `meta.domain` / категория | Revit BuiltInCategory | Общие параметры (`Shared Parameters`) |
|---|---|---|
| `electrical` | `OST_ElectricalEquipment` или `OST_ElectricalFixtures` | `RuBIM_Code`, `RuBIM_Manufacturer`, `RuBIM_Article`, `RuBIM_Modules`, `RuBIM_Poles`, `RuBIM_RatedCurrent`, `RuBIM_Voltage`, `RuBIM_BreakingCapacity`, `RuBIM_DIN_Rail`, `RuBIM_Width_mm`, `RuBIM_Height_mm`, `RuBIM_Depth_mm`, `RuBIM_InwardOffset_mm` |
| `hydraulic` | `OST_PipeAccessory` (или `OST_PipeFitting` для тройников) | `RuBIM_Code`, `RuBIM_Manufacturer`, `RuBIM_Article`, `RuBIM_DN`, `RuBIM_Thread`, `RuBIM_Kvs`, `RuBIM_PN`, `RuBIM_Tmax`, `RuBIM_PortMode` (`L`/`T`), `RuBIM_MixPosition` (`0..10`), `RuBIM_InwardOffset_mm` |

- Все параметры группируй в общий ФОП (`SharedParameterFile`) с детерминированными GUID (например, UUIDv5 от `RuBIM.<ParamName>`), чтобы спецификации (Schedules) работали одинаково на любых проектах.
- Для числовых габаритов и `RuBIM_InwardOffset_mm` используй `SpecTypeId.Length` (единицы длины, мм), а для текстовых/строковых — `SpecTypeId.String.Text` или `SpecTypeId.Int.Integer` (для `DN`, `MixPosition`).

### 5.2. Параметры в Archicad GDL (`PARAMETERS` + `Properties`)
- Системные габаритные параметры: `A` (ширина, `width * 0.001`), `B` (высота/длина плана), `ZZYZX` (глубина/высота 3D).
- Инженерные параметры с префиксом `rubim_`: `rubim_code`, `rubim_mfr`, `rubim_article`, `rubim_domain`, `rubim_dn`, `rubim_thread`, `rubim_kvs`, `rubim_mix_pos`, `rubim_port_mode`, `rubim_inward_mm` (`Length`, в метрах в GDL: `13.5 мм = 0.0135`).
- Для передачи значений в каталоги (Interactive Schedules) и IFC-экспорт добавь скрипт `PROPERTIES` или маппинг через C++ API `ACAPI_Element_SetPropertyValue`.

---

## 6. MEP-коннекторы и расчёт точных длин с `inwardOffsetMm`

### 6.1. Создание коннекторов в Revit
Для каждого элемента в `connectors[]`:
1. Переведи `pos3d` `(x, y, z)` в точку Revit `originPt` (в футах) и `pos3d.direction` `(dx, dy, dz)` в вектор направления наружу `outDir`.
   - **Критическое правило Revit**: коннектор в Revit привязывается к `PlanarFace` (или `ReferencePlane`). Ось коннектора `ConnectorElement.CoordinateSystem.BasisZ` должна совпадать с вектором **наружу** `outDir`!
   - Если `connectorKind === 'pipe'`:
     - Создай `ConnectorElement.CreatePipeConnector(doc, PipeSystemType.HydronicSupply / HydronicReturn / OtherPipe, face.Reference)`.
     - Задай `Radius = (pipeDiameterDn / 2.0) * MM_TO_FT` (или свяжи `Radius` с параметром семейства `DN / 2`).
     - Задай `FlowDirection` из `flowDirection` (`In`, `Out`, `Bidirectional`) и `PipeFlowConfigurationType`.
   - Если `connectorKind === 'electrical'` (или не указано для электрощита):
     - Создай `ConnectorElement.CreateElectricalConnector(doc, ElectricalSystemType.PowerCircuit / Controls / Data, face.Reference)`.
     - Перенеси в `Description` коннектора строку вида: `"{id}|{label}|{role}|S={wireSectionMinMm2}-{wireSectionMaxMm2}|inward={inwardOffsetMm}"`, либо привяжи к параметру семейства.

### 6.2. Создание портов в Archicad (GDL / MEP Modeler)
- Для трубных компонентов (`connectorKind === 'pipe'`) в `3D SCRIPT` вызывай стандартный MEP-макрос подключения (`MEP_Connection` / `MEPPipeConnection` или `HOTSPOT` + параметры `MEP_ConnPos_i`, `MEP_ConnDir_i`, `MEP_ConnDiam_i` в зависимости от целевой версии библиотеки Archicad MEP 25–28).
- На каждую точку входа/выхода дополнительно ставь **редактируемый `HOTSPOT`** в 2D и 3D:
  - Внешний торец (`pos3d`) — точка стыка с трассой в CAD (`HOTSPOT` / `HOTSPOT2`).
  - Глубина захода внутрь (`effectiveEnd = pos3d - normalize(dir) * inwardOffsetMm`) — точка расчёта чистой заготовки трубы/провода!

### 6.3. Точный расчёт длины подключаемых труб и проводов по `inwardOffsetMm`

Поле `inwardOffsetMm` (в БД `inward_offset_mm`, в `2d.svg` атрибут `data-inward-offset`) задаёт, **на сколько миллиметров труба заходит в резьбовую муфту / фитинг, или жила провода заходит в клеммный зажим** относительно внешней опорной грани корпуса (`pos3d`).

Базовая формула для плагина при расчёте спецификации (длины резки):

$$\vec{P}_{\text{end}} = \vec{P}_{\text{conn}} - \hat{d}_{\text{out}} \cdot d_{\text{inward}}$$

где:
- $\vec{P}_{\text{conn}}$ — координата `pos3d` на внешней грани коннектора (куда Revit/Archicad дотягивает ось сегмента `Pipe` / `Wire` / трассы);
- $\hat{d}_{\text{out}}$ — нормализованный вектор `pos3d.direction` (направлен наружу из компонента);
- $d_{\text{inward}}$ — значение `inwardOffsetMm` (мм).

Отсюда **итоговая монтажная длина участка (трубы или провода)** между двумя коннекторами $A$ и $B$:

$$L_{\text{cut}} = L_{\text{model}} + d_{\text{inward}, A} + d_{\text{inward}, B}$$

- **Для труб (`connectorKind: "pipe"`)**: в Revit стандартный параметр элемента `Pipe` (`CURVE_ELEM_LENGTH`) измеряет расстояние *между* внешними коннекторами арматуры (или до центра фитинга). Плагин должен:
  1. Найти два соединённых `Connector` на концах участка `Pipe` (через `pipe.ConnectorManager.Connectors` -> `AllRefs`).
  2. Прочитать у родительского `FamilyInstance` параметр захода (`RuBIM_InwardOffset_mm` или конкретно по ID порта из JSON/словаря).
  3. Вычислить и записать в общий параметр трубы `RuBIM_CutLength_mm = Length_mm + inwardA + inwardB` (используется в спецификации заготовки труб!).
- **Для проводов/жил в электрощите (`connectorKind: "electrical"`)**: при трассировке от клеммы `A` автомата/реле (`inwardOffsetMm`, например `10–14 мм` зачистки под зажим) до клеммы `B`:
  1. Трасса строится между внешними точками `pos3d` клемм по каналам щита.
  2. К геометрической длине трассы прибавляется `inwardOffsetMm_A + inwardOffsetMm_B` (припуск на заход провода в зажим клеммы, аналогично зачистке НШВИ).

---

## 7. Чек-лист готовности плагина

Перед завершением разработки плагина агент должен проверить:
1. [ ] Плагин корректно читает `/api/library` или `library.db` и фильтрует домены `electrical` / `hydraulic`.
2. [ ] Ось `-Z` в RuBIM корректно инвертирована в `+Z` Revit/Archicad (прибор не «вверх ногами»).
3. [ ] Для гидравлической арматуры (`STOUT_SVM_0003`) ось `PIPE_MIX <-> PIPE_HOT` совмещена с `Z = 0` (ось трубы в плане), а не со спинкой корпуса.
4. [ ] Для `STOUT_SVM_0003` создаются параметрические типоразмеры `DN15..DN50` (а не жёстко зашитый `DN20`), а `inwardOffsetMm` меняется вместе с `DN` (`12, 13.5, 15, 16.5, 18, 20 мм`).
5. [ ] Видимость `2d.svg` и `ugo.svg` разделена по уровням детализации (`Fine` vs `Coarse` в Revit; `MVO / GLOB_SCALE` в Archicad).
6. [ ] Каждый коннектор имеет корректную нормаль `outDir` и переносит `inwardOffsetMm` в параметры расчёта длин труб и проводов.
