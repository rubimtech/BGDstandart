# Справочник по генерации геометрии, параметров и коннекторов для Revit и Archicad

Этот справочник содержит точные структуры данных RuBIM Component Viewer, готовые паттерны кода на **C# (Autodesk Revit API 2022–2025)** и **GDL / XML (Graphisoft Archicad 25–28)**, а также два эталонных разбора:
- **Гидравлика (параметрическая арматура):** `STOUT_SVM_0003` (`domain: "hydraulic"`)
- **Электрика (щитовой прибор на DIN-рейку):** `EKF_MRVA_63A` (`domain: "electrical"`)

---

## 1. JSON-контракт экспорта RuBIM Component Viewer

Запрос `GET /api/library/export?format=component&id=Трубопроводная арматура/STOUT_SVM_0003` возвращает JSON:

```json
{
  "format": "electro-library-component",
  "version": 1,
  "id": "Трубопроводная арматура/STOUT_SVM_0003",
  "code": "STOUT_SVM_0003",
  "categoryPath": ["Трубопроводная арматура"],
  "meta": {
    "title": "3-ходовой смесительный клапан STOUT SVM-0003",
    "domain": "hydraulic",
    "dinRail": false,
    "manufacturer": "STOUT",
    "article": "SVM-0003-20",
    "dimensionsMm": { "width": 80, "height": 70.1, "depth": 86.5 },
    "parametricSpec": {
      "kind": "three_way_mixing_valve",
      "defaultDn": 20,
      "defaultMixPosition": 5,
      "defaultPortMode": "L",
      "defaultInwardOffsetMm": 13.5,
      "dnOptions": [15, 20, 25, 32, 40, 50]
    }
  },
  "svg2d": "<svg ...>...</svg>",
  "svgUgo": "<svg ...>...</svg>",
  "code3dJs": "...",
  "geometry3dJson": {
    "version": 1,
    "units": "mm",
    "coordinateSystem": "din_center_x_back_y_center_z",
    "dimensionsMm": { "width": 80, "height": 70.1, "depth": 86.5 },
    "materials": { "...": { "color": "#c89b3c", "roughness": 0.56, "metalness": 0.76 } },
    "nodes": [ "..." ]
  },
  "connectors": [
    {
      "id": "PIPE_MIX",
      "connectorKind": "pipe",
      "label": "MIX G 3/4\"",
      "role": "pipe_mix_out",
      "clampType": "thread_female",
      "pipeDiameterDn": 20,
      "pipeThread": "G 3/4\"",
      "flowDirection": "outlet",
      "medium": "mixed_water",
      "inwardOffsetMm": 13.5,
      "pos2d": { "x": 0, "y": 37.6, "side": "left", "direction": { "dx": -1, "dy": 0 } },
      "pos3d": { "x": -40, "y": 14.5, "z": 2.55, "side": "left", "direction": { "dx": -1, "dy": 0, "dz": 0 } }
    }
  ]
}
```

*(Примечание: ключ `format` со значением `"electro-library-component"` / `"electro-library-sqlite-export"` сохранён для обратной совместимости импорта).*

---

## 2. Реализация плагина для Autodesk Revit (C# .NET)

### 2.1. Вспомогательный класс координат и преобразования единиц

```csharp
using Autodesk.Revit.DB;
using System;

namespace RuBIM.RevitImporter
{
    public enum RuBimOrientationMode
    {
        VerticalDinOrWall,   // electrical / dinRail = true
        HorizontalPipePlan   // hydraulic (трубопроводная арматура)
    }

    public static class RuBimCoords
    {
        public const double MmToFeet = 1.0 / 304.8;

        public static double Mm(double valueMm) => valueMm * MmToFeet;

        public static XYZ ToRevitPoint(
            double xMm, double yMm, double zMm,
            RuBimOrientationMode mode,
            double pipeAxisYMm = 0.0,
            double pipeAxisZMm = 0.0)
        {
            if (mode == RuBimOrientationMode.HorizontalPipePlan)
            {
                // Ось трубы X-Z лежит в плане (Z_revit = 0), шток (+Y RuBIM) направлен вверх (+Z_revit)
                return new XYZ(
                    Mm(xMm),
                    Mm(-(zMm - pipeAxisZMm)),
                    Mm(yMm - pipeAxisYMm)
                );
            }

            // Вертикальный монтаж (DIN-рейка на Y=0, фасад к +Y, верх к +Z)
            return new XYZ(
                Mm(xMm),
                Mm(yMm),
                Mm(-zMm)
            );
        }

        public static XYZ ToRevitDirection(double dx, double dy, double dz, RuBimOrientationMode mode)
        {
            XYZ v = mode == RuBimOrientationMode.HorizontalPipePlan
                ? new XYZ(dx, -dz, dy)
                : new XYZ(dx, dy, -dz);
            return v.IsZeroLength() ? XYZ.BasisX : v.Normalize();
        }
    }
}
```

### 2.2. Построение параметрических примитивов из `geometry3dJson` (`nodes` + `parametricSchema`)

Каждый `extrudeProfile` может иметь ось выдавливания `extrudeAxis` (`"x" | "y" | "z"`, по умолчанию `"x"`), внутренние вырезы `holes[][]` и блок привязок `paramBinding` (связь с параметрами из `geometry3dJson.parametricSchema.parameters` и опорными плоскостями `referencePlanes`):

```csharp
// Внутри Transaction в Family Document (.rfa):
public Dictionary<string, FamilyParameter> EnsureRuBimParameters(
    Document famDoc, ParametricGeometrySchema schema)
{
    var map = new Dictionary<string, FamilyParameter>();
    if (schema?.Parameters == null) return map;

    FamilyManager fm = famDoc.FamilyManager;
    foreach (var p in schema.Parameters)
    {
        FamilyParameter fp = fm.get_Parameter(p.Name);
        if (fp == null)
        {
            ForgeTypeId specType = p.ValueType == "integer"
                ? SpecTypeId.Int.Integer
                : p.ValueType == "text"
                    ? SpecTypeId.String.Text
                    : SpecTypeId.Length;
            fp = fm.AddParameter(p.Name, GroupTypeId.Geometry, specType, p.IsInstance);
        }
        if (p.ValueType == "length_mm" && double.TryParse(p.DefaultValue?.ToString(), out double mm))
            fm.Set(fp, RuBimCoords.Mm(mm));
        map[p.Name] = fp;
    }
    return map;
}

public void Build3DJsonNodes(Document famDoc, Geometry3DSpec spec, RuBimOrientationMode mode,
    double pipeAxisYMm = 0, double pipeAxisZMm = 0)
{
    var famParams = EnsureRuBimParameters(famDoc, spec.ParametricSchema);

    foreach (var node in spec.Nodes)
    {
        switch (node.Type)
        {
            case "extrudeProfile":
                // points: внешний контур, holes: массив внутренних вырезов (отверстий)
                // extrudeAxis = "x" -> [zMm, yMm], "y" -> [xMm, zMm], "z" -> [xMm, yMm]
                string axis = node.ExtrudeAxis ?? "x";
                double[] pos = node.PositionMm ?? new[] { 0.0, 0.0, 0.0 };

                XYZ MapSketchPt(double uMm, double vMm, double extrudeStartMm)
                {
                    return axis switch
                    {
                        "y" => RuBimCoords.ToRevitPoint(pos[0] + uMm, pos[1] + extrudeStartMm, pos[2] + vMm, mode, pipeAxisYMm, pipeAxisZMm),
                        "z" => RuBimCoords.ToRevitPoint(pos[0] + uMm, pos[1] + vMm, pos[2] + extrudeStartMm, mode, pipeAxisYMm, pipeAxisZMm),
                        _   => RuBimCoords.ToRevitPoint(pos[0] + extrudeStartMm, pos[1] + vMm, pos[2] + uMm, mode, pipeAxisYMm, pipeAxisZMm),
                    };
                }

                CurveArrArray profile = new CurveArrArray();
                void AppendLoop(List<double[]> pts)
                {
                    var loop = new CurveArray();
                    for (int i = 0; i < pts.Count; i++)
                    {
                        var p0 = pts[i];
                        var p1 = pts[(i + 1) % pts.Count];
                        XYZ a = MapSketchPt(p0[0], p0[1], -node.WidthMm / 2.0);
                        XYZ b = MapSketchPt(p1[0], p1[1], -node.WidthMm / 2.0);
                        if (!a.IsAlmostEqualTo(b)) loop.Append(Line.CreateBound(a, b));
                    }
                    if (loop.Size >= 3) profile.Append(loop);
                }

                AppendLoop(node.Points);
                if (node.Holes != null)
                    foreach (var hole in node.Holes) AppendLoop(hole);

                XYZ normalDir = axis switch
                {
                    "y" => RuBimCoords.ToRevitDirection(0, 1, 0, mode),
                    "z" => RuBimCoords.ToRevitDirection(0, 0, 1, mode),
                    _   => RuBimCoords.ToRevitDirection(1, 0, 0, mode),
                };
                XYZ origin = MapSketchPt(0, 0, -node.WidthMm / 2.0);
                SketchPlane sp = SketchPlane.Create(famDoc, Plane.CreateByNormalAndOrigin(normalDir, origin));
                Extrusion ext = famDoc.FamilyCreate.NewExtrusion(true, profile, sp, RuBimCoords.Mm(node.WidthMm));

                // Привязка глубины выдавливания к параметру семейства (если задан в paramBinding)
                string depthParamKey = axis == "x" ? node.ParamBinding?.WidthExpr
                    : axis == "y" ? node.ParamBinding?.DepthExpr : node.ParamBinding?.HeightExpr;
                if (!string.IsNullOrEmpty(depthParamKey) && famParams.TryGetValue(depthParamKey, out var fpDepth))
                {
                    Parameter pEnd = ext.get_Parameter(BuiltInParameter.EXTRUSION_END_PARAM);
                    if (pEnd != null && famDoc.FamilyManager.CanElementParameterBeAssociated(pEnd))
                        famDoc.FamilyManager.AssociateElementParameterToFamilyParameter(pEnd, fpDepth);
                }
                AssignMaterial(famDoc, ext, spec.Materials[node.Material]);
                break;

            case "box":
                CreateOrientedBox(famDoc, node, spec.Materials[node.Material], mode, pipeAxisYMm, pipeAxisZMm);
                break;

            case "cylinder":
                // radialSegments == 6 -> правильный 6-угольник (штуцер под ключ)
                // radiusTopMm == radiusBottomMm -> круговое выдавливание (привязка радиуса к paramBinding.RadiusExpr)
                // иначе -> Revolve (усечённый конус)
                CreateOrientedCylinderOrHex(famDoc, node, spec.Materials[node.Material], mode, pipeAxisYMm, pipeAxisZMm);
                break;

            case "faceLabel":
                CreateFacePlateAndText(famDoc, node, mode, pipeAxisYMm, pipeAxisZMm);
                break;
        }
    }
}
```

### 2.3. Создание MEP-коннекторов и привязка `inwardOffsetMm` в Revit

В Revit коннекторы создаются на **планарных гранях** (`PlanarFace`). Если в точке `pos3d` нет прямой грани (или она смещена), проще всего создать **невидимую опорную коробку/патрубок-заглушку (`Solid`)** или найти ближайшую `PlanarFace`, чья нормаль совпадает с `outDir`:

```csharp
public void CreateRuBimConnector(
    Document famDoc,
    ComponentConnector conn,
    PlanarFace hostFace,
    FamilyParameter dnParam = null,
    FamilyParameter inwardParam = null)
{
    ConnectorElement revitConn;

    if (conn.ConnectorKind == "pipe")
    {
        PipeSystemType sysType = conn.Role switch
        {
            "pipe_hot_in"  => PipeSystemType.HydronicSupply,
            "pipe_cold_in" => PipeSystemType.HydronicReturn,
            _              => PipeSystemType.OtherPipe
        };

        revitConn = ConnectorElement.CreatePipeConnector(famDoc, sysType, hostFace.Reference);

        if (dnParam != null)
        {
            // Привязываем диаметр/радиус к параметру семейства (для параметрического клапана!)
            Parameter pDiam = revitConn.get_Parameter(BuiltInParameter.CONNECTOR_DIAMETER);
            if (pDiam != null && famDoc.FamilyManager.CanElementParameterBeAssociated(pDiam))
                famDoc.FamilyManager.AssociateElementParameterToFamilyParameter(pDiam, dnParam);
        }
        else if (conn.PipeDiameterDn.HasValue)
        {
            revitConn.Radius = RuBimCoords.Mm(conn.PipeDiameterDn.Value / 2.0);
        }

        revitConn.FlowDirection = conn.FlowDirection switch
        {
            "inlet"  => FlowDirectionType.In,
            "outlet" => FlowDirectionType.Out,
            _        => FlowDirectionType.Bidirectional
        };
    }
    else
    {
        ElectricalSystemType elecType = conn.Role == "control"
            ? ElectricalSystemType.Controls
            : ElectricalSystemType.PowerCircuit;

        revitConn = ConnectorElement.CreateElectricalConnector(famDoc, elecType, hostFace.Reference);
    }

    // Сохраняем метаданные порта и inwardOffsetMm в Description коннектора
    var descParam = revitConn.get_Parameter(BuiltInParameter.RBS_CONNECTOR_DESCRIPTION);
    descParam?.Set($"{conn.Id} ({conn.Label}) | role={conn.Role} | inwardMm={conn.InwardOffsetMm ?? 0}");
}
```

### 2.4. Пост-обработка длин труб/проводов в проекте Revit (IUpdater / Команда пересчёта)

При расчёте спецификации труб в модели проекта Revit плагин обходит `Pipe` (и привязанные фитинги/арматуру):

```csharp
public static double GetExactPipeCutLengthMm(Pipe pipe)
{
    double modelLengthMm = pipe.get_Parameter(BuiltInParameter.CURVE_ELEM_LENGTH).AsDouble() * 304.8;
    double extraInwardMm = 0.0;

    foreach (Connector pipeEnd in pipe.ConnectorManager.Connectors)
    {
        if (!pipeEnd.IsConnected) continue;
        foreach (Connector peer in pipeEnd.AllRefs)
        {
            if (peer.Owner.Id == pipe.Id) continue;
            if (peer.Owner is FamilyInstance fi)
            {
                // 1) Читаем общий параметр RuBIM_InwardOffset_mm у экземпляра (учитывает выбранный типоразмер DN!)
                Parameter pInward = fi.LookupParameter("RuBIM_InwardOffset_mm");
                if (pInward != null && pInward.HasValue)
                {
                    extraInwardMm += pInward.AsDouble() * 304.8;
                }
                else
                {
                    // 2) Fallback: парсим inwardMm= из RBS_CONNECTOR_DESCRIPTION
                    extraInwardMm += ParseInwardMmFromDescription(peer.Description);
                }
            }
        }
    }

    return Math.Round(modelLengthMm + extraInwardMm, 1);
}
```

---

## 3. Реализация для Graphisoft Archicad (GDL + `LP_XMLConverter` / C++ API)

Archicad позволяет создавать `.gsm` элементы **без ручного клика в GUI** двумя способами:
1. Генерация XML-файла объекта (`.xml`) из плагина / CLI и компиляция в `.gsm` через официальную утилиту `LP_XMLConverter xml2gsm out.xml out.gsm`.
2. Прямое размещение и параметризация через C++ `APIDevKit` (`ACAPI_Element_Create` + `ACAPI_LibPart_Create`).

### 3.1. Эталон 1 — Параметрический клапан `STOUT_SVM_0003` (GDL)

#### Таблица параметров RuBIM для `STOUT_SVM_0003`:
| DN | Резьба | `L` (мм) | `H` (мм) | `H1` (мм) | `H2` (мм) | `inwardOffsetMm` | `Kvs` |
|---|---|---|---|---|---|---|---|
| 15 | G 1/2" | 80 | 72 | 28 | 35 | **12.0** | 2.5 м³/ч |
| 20 | G 3/4" | 80 | 72 | 28 | 35 | **13.5** | 6.3 м³/ч |
| 25 | G 1" | 82 | 72 | 28 | 35 | **15.0** | 10.0 м³/ч |
| 32 | G 1 1/4" | 85 | 74 | 28 | 37 | **16.5** | 16.0 м³/ч |
| 40 | G 1 1/2" | 116 | 80 | 28 | 42 | **18.0** | 25.0 м³/ч |
| 50 | G 2" | 125 | 80 | 28 | 43 | **20.0** | 40.0 м³/ч |

#### GDL `PARAMETER SCRIPT`:
```gdl
VALUES "rubim_dn" 15, 20, 25, 32, 40, 50
VALUES "rubim_port_mode" "L", "T"
VALUES "rubim_mix_pos" RANGE [0, 10] STEP 1
VALUES "rubim_view_mode" "Авто (по масштабу)", "2D Чертёж", "УГО ГОСТ"

! Пересчёт габаритов и глубины захода резьбы по выбранному DN
IF rubim_dn = 15 THEN _L = 0.080 : _H = 0.072 : _inw = 0.0120 : _thread = "G 1/2\"" : _kvs = "2.5 м3/ч"
IF rubim_dn = 20 THEN _L = 0.080 : _H = 0.072 : _inw = 0.0135 : _thread = "G 3/4\"" : _kvs = "6.3 м3/ч"
IF rubim_dn = 25 THEN _L = 0.082 : _H = 0.072 : _inw = 0.0150 : _thread = "G 1\""   : _kvs = "10.0 м3/ч"
IF rubim_dn = 32 THEN _L = 0.085 : _H = 0.074 : _inw = 0.0165 : _thread = "G 1 1/4\"" : _kvs = "16.0 м3/ч"
IF rubim_dn = 40 THEN _L = 0.116 : _H = 0.080 : _inw = 0.0180 : _thread = "G 1 1/2\"" : _kvs = "25.0 м3/ч"
IF rubim_dn = 50 THEN _L = 0.125 : _H = 0.080 : _inw = 0.0200 : _thread = "G 2\""     : _kvs = "40.0 м3/ч"

PARAMETERS A = _L, B = _L * 0.47 + 0.0325, ZZYZX = _H + (0.0125 + (rubim_dn - 15) * 0.00026) * 1.05
PARAMETERS rubim_thread = _thread, rubim_kvs = _kvs
IF NOT(rubim_custom_inward) THEN
    PARAMETERS rubim_inward_mm = _inw
ENDIF
LOCK "A", "B", "ZZYZX", "rubim_thread", "rubim_kvs"
```

#### GDL `3D SCRIPT` (перевод `RuBIM` -> `Archicad Plan`: `x_ac = x`, `y_ac = -z`, `z_ac = y`):
```gdl
! Координатная база: (0, 0, 0) = центр смесительной камеры на оси горизонтальной магистрали
_portR = 0.0125 + (rubim_dn - 15) * 0.00026
_hexR  = _portR * 1.16
_halfL = A / 2
_topH  = 0.47 * A
_inw   = rubim_inward_mm  ! длина захода трубы внутрь патрубка (м)

! 1. Материалы
DEFINE MATERIAL "RuBIM_BrassCast" 2, 0.78, 0.61, 0.24
DEFINE MATERIAL "RuBIM_BrassHex"  2, 0.87, 0.71, 0.35
DEFINE MATERIAL "RuBIM_BlackKnob" 2, 0.10, 0.11, 0.12

! 2. Центральная камера (ось вдоль +Z Archicad)
MATERIAL "RuBIM_BrassCast"
RESOL 32
CYLIND 0.045, _portR * 1.28

! 3. Горизонтальный канал MIX (-X) <-> HOT (+X)
ROTY 90
ADDZ -_halfL + 0.014
CYLIND A - 0.028, _portR * 0.92
DEL 2

! 4. Шестигранные штуцеры под ключ (RESOL 6)
MATERIAL "RuBIM_BrassHex"
RESOL 6
! MIX (левый, -X)
ADDX -_halfL
ROTY 90
CYLIND 0.015, _hexR
DEL 2
! HOT (правый, +X)
ADDX _halfL - 0.015
ROTY 90
CYLIND 0.015, _hexR
DEL 2
! COLD (верхний в плане, +Y)
ADDY _topH - 0.014
ROTX -90
CYLIND 0.014, _hexR
DEL 2

! 5. Поворотная ручка (поворот по шкале 0..10 = 0..90 deg)
MATERIAL "RuBIM_BlackKnob"
RESOL 32
ADDZ 0.038
ROTZ -rubim_mix_pos * 9
CYLIND 0.032, 0.012
DEL 2

! 6. Хотспоты коннекторов: внешняя грань И точка захода трубы внутрь (effectiveEnd)
HOTSPOT -_halfL,        0, 0, 101   ! PIPE_MIX торец
HOTSPOT -_halfL + _inw, 0, 0, 102   ! PIPE_MIX конец трубы внутри резьбы
HOTSPOT  _halfL,        0, 0, 201   ! PIPE_HOT торец
HOTSPOT  _halfL - _inw, 0, 0, 202   ! PIPE_HOT конец трубы внутри резьбы
HOTSPOT  0,  _topH,        0, 301   ! PIPE_COLD торец
HOTSPOT  0,  _topH - _inw, 0, 302   ! PIPE_COLD конец трубы внутри резьбы
```

#### GDL `2D SCRIPT` (переключение `2d.svg` ↔ `ugo.svg` по масштабу / `rubim_view_mode`):
```gdl
_useUgo = 0
IF rubim_view_mode = "УГО ГОСТ" THEN _useUgo = 1
IF rubim_view_mode = "Авто (по масштабу)" AND GLOB_SCALE >= 50 THEN _useUgo = 1

IF _useUgo THEN
    ! УГО 3-ходового клапана (треугольники портов + центральный круг + L/T канал)
    _u = A * 0.45
    _r = _u * 0.28
    CIRCLE2 0, 0, _r
    POLY2_B 3, 1+2, 1, 0, -_u, _u*0.42, -_u, -_u*0.42, -_r, 0
    POLY2_B 3, 1+2, 1, 0,  _u, _u*0.42,  _u, -_u*0.42,  _r, 0
    POLY2_B 3, 1+2, 1, 0, -_u*0.42, _u, _u*0.42, _u, 0, _r
    IF rubim_port_mode = "L" THEN
        LINE2 -_r, 0, 0, 0 : LINE2 0, 0, 0, _r
    ELSE
        LINE2 -_r, 0, _r, 0 : LINE2 0, 0, 0, _r
    ENDIF
ELSE
    ! Масштабный 2D-чертёж корпуса + хотспоты портов и захода inwardOffsetMm
    _halfL = A / 2 : _topH = 0.47 * A : _inw = rubim_inward_mm
    RECT2 -_halfL, -0.014, _halfL, 0.014
    RECT2 -0.014, 0, 0.014, _topH
    CIRCLE2 0, 0, 0.022
    HOTSPOT2 -_halfL, 0 : HOTSPOT2 -_halfL + _inw, 0
    HOTSPOT2  _halfL, 0 : HOTSPOT2  _halfL - _inw, 0
    HOTSPOT2  0, _topH  : HOTSPOT2  0, _topH - _inw
ENDIF
```

---

### 3.2. Эталон 2 — Щитовой прибор `EKF_MRVA_63A` (GDL + Revit)

`EKF_MRVA_63A` (`domain: "electrical"`, `dinRail: true`, `dimensionsMm: { width: 36, height: 85, depth: 67.5 }`):
- **Ось `X`**: `-18 .. +18 мм`.
- **Ось `Y`**: `0` (DIN-рейка TS35) `.. +67.5 мм` (лицевой тумблер/дисплей).
- **Ось `Z`**: `-42.5 мм` (верхние клеммы `1: N`, `2: L IN`) `.. +42.5 мм` (нижние клеммы `3: L OUT`, `4: N`).
- **Пересчёт в Revit (`RuBimOrientationMode.VerticalDinOrWall`)**:
  - Верхние клеммы `z = -42.5 мм` -> `Z_rev = +42.5 мм` (сверху).
  - Нижние клеммы `z = +42.5 мм` -> `Z_rev = -42.5 мм` (снизу).
  - Направление выхода провода из верхней клеммы `dz = -1` -> в Revit `BasisZ = (0, 0, +1)` (строго вверх).
  - `inwardOffsetMm` (например `12 мм` для зажима кабеля в клеммной клетке): учитывается при суммировании длины провода внутри щита.

---

## 4. Автоматический конвейер конвертации SVG → Revit Detail / GDL 2D

При реализации собственного SVG-парсера внутри плагина придерживайся следующих правил:
1. Извлеки `viewBox="minX minY W H"`. Если `viewBox` отсутствует — прочитай `width`/`height` с единицами `mm`.
2. **Игнорируй** `<g id="rubim-connectors-layer">` при генерации декоративных примитивов — вместо него используй структурированный массив `connectors[]` для создания реальных `ConnectorElement` / `HOTSPOT`.
3. **Игнорируй** `<metadata>` и `<style>` для визуальной геометрии, но извлекай атрибуты `data-role`, `data-inward-offset`, `data-connector-id`, если нужно сопоставить графику клеммы.
4. Для `<path d="...">` выполни **аппроксимацию кривых Безье (`C`, `Q`, `A`)** в полилинию с шагом `0.5 мм` (вполне достаточно для масштабов 1:1 — 1:20 в Revit и Archicad без раздувания числа примитивов).
5. Градиенты (`linearGradient` / `radialGradient`) своди к среднему сплошному цвету (`Color`) или материалу Revit `FilledRegionType` / Archicad `FILL`.
