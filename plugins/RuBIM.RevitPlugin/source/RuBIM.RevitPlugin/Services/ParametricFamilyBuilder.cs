using System.Globalization;
using System.IO;
using Autodesk.Revit.DB;
using Autodesk.Revit.DB.Electrical;
using Autodesk.Revit.DB.Plumbing;
using RuBIM.RevitPlugin.Models;
using RevitApp = Autodesk.Revit.ApplicationServices.Application;

namespace RuBIM.RevitPlugin.Services;

public sealed class FamilyBuildOptions
{
    public string OutputDirectory { get; set; } = string.Empty;
    public string? CustomTemplatePath { get; set; }
    public bool OverwriteExisting { get; set; } = true;
    public bool LoadIntoActiveProject { get; set; } = true;
    public bool BuildParametricConstraints { get; set; } = true;
    public bool Create2DAndUgoDetails { get; set; } = true;
}

public sealed class FamilyBuildResult
{
    public string Code { get; set; } = string.Empty;
    public string RfaPath { get; set; } = string.Empty;
    public bool LoadedIntoProject { get; set; }
    public int CreatedSolidsCount { get; set; }
    public int CreatedConnectorsCount { get; set; }
    public int CreatedParametersCount { get; set; }
    public int AlignedConstraintsCount { get; set; }
    public int CreatedDetailCurvesCount { get; set; }
    public List<string> Warnings { get; set; } = [];
}

internal sealed class RubimFamilyLoadOptions : IFamilyLoadOptions
{
    public bool OnFamilyFound(bool familyInUse, out bool overwriteParameterValues)
    {
        overwriteParameterValues = true;
        return true;
    }

    public bool OnSharedFamilyFound(Family sharedFamily, bool familyInUse, out FamilySource source, out bool overwriteParameterValues)
    {
        source = FamilySource.Family;
        overwriteParameterValues = true;
        return true;
    }
}

public sealed class ParametricFamilyBuilder
{
    private readonly RevitApp _app;
    private readonly Document? _projectDoc;

    public ParametricFamilyBuilder(RevitApp app, Document? projectDoc = null)
    {
        _app = app;
        _projectDoc = projectDoc != null && !projectDoc.IsFamilyDocument ? projectDoc : null;
    }

    public FamilyBuildResult BuildFamily(RubimComponentPackage pkg, FamilyBuildOptions options)
    {
        var result = new FamilyBuildResult { Code = pkg.Code };
        string templatePath = ResolveTemplatePath(pkg.Meta, options.CustomTemplatePath);
        if (string.IsNullOrEmpty(templatePath) || !File.Exists(templatePath))
            throw new FileNotFoundException("Не найден шаблон семейства Revit (.rft). Укажите путь к шаблону вручную.");

        Document famDoc = _app.NewFamilyDocument(templatePath);
        try
        {
            var mode = RuBimCoords.ResolveOrientation(pkg.Meta);
            var dims = pkg.Geometry3D.DimensionsMm ?? pkg.Meta.DimensionsMm ?? new DimensionsMm();
            var (pipeAxisYMm, pipeAxisZMm) = RuBimCoords.ResolvePipeAxes(mode, pkg.Connectors, dims);

            var views = CollectViews(famDoc);
            var refPlanes = new Dictionary<string, ReferencePlane>(StringComparer.OrdinalIgnoreCase);
            var famParams = new Dictionary<string, FamilyParameter>(StringComparer.OrdinalIgnoreCase);
            var materials = new Dictionary<string, ElementId>(StringComparer.OrdinalIgnoreCase);
            var createdSolids = new List<GenericForm>();
            var connectorHostPads = new List<GenericForm>();
            var pendingCylinderRadii = new List<(Extrusion Cyl, string RadiusParam, XYZ Normal)>();

            using (var tx = new Transaction(famDoc, $"RuBIM: Построение семейства {pkg.Code}"))
            {
                tx.Start();

                TryAssignCategory(famDoc, pkg.Meta, result.Warnings);
                EnsureDefaultType(famDoc, pkg.Code);

                var sharedDefs = LoadSharedParameterDefinitions(pkg.SharedParametersTxt, result.Warnings);

                // 1. Создание общих параметров ФОП + параметров семейства
                EnsureAllParameters(famDoc, pkg, sharedDefs, famParams, result);

                // 2. Создание опорных плоскостей и линейных размеров (RuBIM_Width, RuBIM_Depth, RuBIM_Height)
                if (options.BuildParametricConstraints)
                {
                    BuildBoundingReferencePlanesAndDimensions(
                        famDoc, dims, mode, pipeAxisYMm, pipeAxisZMm,
                        views, famParams, refPlanes, result.Warnings);
                }

                // 3. Создание материалов
                CreateMaterials(famDoc, pkg.Geometry3D, materials);

                // 4. Построение параметрических 3D-примитивов
                bool hasUgo = pkg.DetailUgo != null && (pkg.DetailUgo.Polylines.Count > 0 || pkg.DetailUgo.Circles.Count > 0);
                Build3DNodes(
                    famDoc, pkg, mode, pipeAxisYMm, pipeAxisZMm,
                    views, refPlanes, famParams, materials,
                    options.BuildParametricConstraints, hasUgo,
                    createdSolids, pendingCylinderRadii, result);

                // 5. Создание типоразмеров для параметрической арматуры (например STOUT_SVM_0003 DN15..DN50)
                BuildParametricValveTypes(famDoc, pkg, famParams, result.Warnings);

                // 6. Построение 2D-чертежа (Fine) и УГО ГОСТ (Coarse/Medium)
                if (options.Create2DAndUgoDetails)
                {
                    Build2DDetailViews(famDoc, pkg, mode, pipeAxisYMm, pipeAxisZMm, views, result);
                }

                // 7. Создание MEP-коннекторов и привязка диаметров / inwardOffsetMm
                BuildMepConnectors(
                    famDoc, pkg, mode, pipeAxisYMm, pipeAxisZMm,
                    createdSolids, connectorHostPads, famParams, result);

                tx.Commit();
            }

            if (options.BuildParametricConstraints && pendingCylinderRadii.Count > 0)
            {
                BindPendingCylinderRadii(famDoc, pendingCylinderRadii, famParams, views, result);
            }

            // 8. Сохранение .rfa на диск
            string categoryFolder = pkg.CategoryPath.Count > 0
                ? Path.Combine(pkg.CategoryPath.Select(p => RuBimCoords.SanitizeRevitIdentifier(p, "Category")).ToArray())
                : "RuBIM";
            string targetDir = Path.Combine(options.OutputDirectory, categoryFolder);
            Directory.CreateDirectory(targetDir);

            string safeFile = RuBimCoords.SanitizeRevitIdentifier(pkg.Code, "RuBIM_Component") + ".rfa";
            string rfaPath = Path.Combine(targetDir, safeFile);

            var saveOpts = new SaveAsOptions { OverwriteExistingFile = options.OverwriteExisting };
            famDoc.SaveAs(rfaPath, saveOpts);
            result.RfaPath = rfaPath;

            // 9. Загрузка в активный проект Revit (если открыт проект)
            if (options.LoadIntoActiveProject && _projectDoc != null)
            {
                famDoc.LoadFamily(_projectDoc, new RubimFamilyLoadOptions());
                result.LoadedIntoProject = true;
            }
        }
        finally
        {
            famDoc.Close(false);
        }

        return result;
    }

    private sealed class FamilyViews
    {
        public ViewPlan? PlanView { get; set; }
        public View? FrontView { get; set; }
        public View? RightView { get; set; }
    }

    private static FamilyViews CollectViews(Document famDoc)
    {
        var allViews = new FilteredElementCollector(famDoc)
            .OfClass(typeof(View))
            .Cast<View>()
            .Where(v => !v.IsTemplate)
            .ToList();

        var plan = allViews.OfType<ViewPlan>()
            .FirstOrDefault(v => v.ViewType == ViewType.FloorPlan)
            ?? allViews.OfType<ViewPlan>().FirstOrDefault();

        var front = allViews.FirstOrDefault(v =>
                        v.ViewType == ViewType.Elevation &&
                        (v.Name.Equals("Front", StringComparison.OrdinalIgnoreCase) ||
                         v.Name.Equals("Спереди", StringComparison.OrdinalIgnoreCase) ||
                         Math.Abs(v.ViewDirection.Y) > 0.9))
                    ?? allViews.FirstOrDefault(v => v.ViewType == ViewType.Elevation);

        var right = allViews.FirstOrDefault(v =>
            v.ViewType == ViewType.Elevation &&
            (v.Name.Equals("Right", StringComparison.OrdinalIgnoreCase) ||
             v.Name.Equals("Справа", StringComparison.OrdinalIgnoreCase) ||
             Math.Abs(v.ViewDirection.X) > 0.9));

        return new FamilyViews { PlanView = plan, FrontView = front, RightView = right };
    }

    private string ResolveTemplatePath(ComponentMeta meta, string? customTemplatePath)
    {
        if (!string.IsNullOrWhiteSpace(customTemplatePath) && File.Exists(customTemplatePath))
            return customTemplatePath!;

        string baseDir = _app.FamilyTemplatePath;
        if (string.IsNullOrEmpty(baseDir) || !Directory.Exists(baseDir))
            return string.Empty;

        var allRft = Directory.GetFiles(baseDir, "*.rft", SearchOption.AllDirectories)
            .Where(f =>
            {
                string n = Path.GetFileName(f).ToLowerInvariant();
                return !n.Contains("annotation") && !n.Contains("profile") && !n.Contains("titleblock")
                       && !n.Contains("аннотац") && !n.Contains("профил") && !n.Contains("основная надпись")
                       && !n.Contains("detail") && !n.Contains("элемент узла");
            })
            .ToList();

        bool isHydraulic = string.Equals(meta.Domain, "hydraulic", StringComparison.OrdinalIgnoreCase);
        bool isMechanicalBoiler = isHydraulic &&
            RuBimCoords.ResolveOrientation(meta) == RuBimOrientationMode.VerticalDinOrWall;
        bool isElectricalFixture =
            string.Equals(meta.ParametricFrameSpec?.Kind, "electrical_frame_1_5", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(meta.ParametricFloorBoxSpec?.Kind, "floor_popup_box", StringComparison.OrdinalIgnoreCase);

        string[] preferred = isMechanicalBoiler
            ? ["mechanical equipment", "механическое оборудован", "pipe accessory", "арматур", "generic model", "типовая модель"]
            : isHydraulic
            ? ["pipe accessory", "арматур", "pipe fitting", "generic model", "типовая модель"]
            : isElectricalFixture
            ? ["electrical fixture", "электроприбор", "electrical equipment", "электрооборудован", "generic model", "типовая модель"]
            : ["electrical equipment", "электрооборудован", "electrical fixture", "электроприбор", "generic model", "типовая модель"];

        foreach (string kw in preferred)
        {
            var match = allRft.FirstOrDefault(f =>
                Path.GetFileName(f).IndexOf(kw, StringComparison.OrdinalIgnoreCase) >= 0);
            if (match != null) return match;
        }

        return allRft.FirstOrDefault() ?? string.Empty;
    }

    private static void TryAssignCategory(Document famDoc, ComponentMeta meta, List<string> warnings)
    {
        try
        {
            bool isHydraulic = string.Equals(meta.Domain, "hydraulic", StringComparison.OrdinalIgnoreCase);
            bool isMechanicalBoiler = isHydraulic &&
                RuBimCoords.ResolveOrientation(meta) == RuBimOrientationMode.VerticalDinOrWall;
            bool isElectricalFixture =
                string.Equals(meta.ParametricFrameSpec?.Kind, "electrical_frame_1_5", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(meta.ParametricFloorBoxSpec?.Kind, "floor_popup_box", StringComparison.OrdinalIgnoreCase);

            BuiltInCategory targetCat = isMechanicalBoiler
                ? BuiltInCategory.OST_MechanicalEquipment
                : isHydraulic
                ? BuiltInCategory.OST_PipeAccessory
                : isElectricalFixture
                ? BuiltInCategory.OST_ElectricalFixtures
                : BuiltInCategory.OST_ElectricalEquipment;

            var cat = Category.GetCategory(famDoc, targetCat);
            if (cat != null && famDoc.OwnerFamily.FamilyCategory?.Id != cat.Id)
            {
                famDoc.OwnerFamily.FamilyCategory = cat;
            }
        }
        catch (Exception ex)
        {
            warnings.Add($"Категория семейства оставлена из шаблона: {ex.Message}");
        }
    }

    private static void EnsureDefaultType(Document famDoc, string code)
    {
        var fm = famDoc.FamilyManager;
        if (fm.CurrentType == null)
        {
            fm.NewType(string.IsNullOrWhiteSpace(code) ? "Стандартный" : code);
        }
    }

    private Dictionary<string, ExternalDefinition> LoadSharedParameterDefinitions(
        string? sharedParamsTxt,
        List<string> warnings)
    {
        var map = new Dictionary<string, ExternalDefinition>(StringComparer.OrdinalIgnoreCase);
        if (string.IsNullOrWhiteSpace(sharedParamsTxt)) return map;

        string prevFile = _app.SharedParametersFilename;
        string tempFop = Path.Combine(Path.GetTempPath(), $"RuBIM_SharedParameters_{Guid.NewGuid():N}.txt");
        try
        {
            File.WriteAllText(tempFop, sharedParamsTxt, System.Text.Encoding.UTF8);
            _app.SharedParametersFilename = tempFop;
            DefinitionFile? defFile = _app.OpenSharedParameterFile();
            if (defFile != null)
            {
                foreach (DefinitionGroup grp in defFile.Groups)
                {
                    foreach (Definition def in grp.Definitions)
                    {
                        if (def is ExternalDefinition extDef && !map.ContainsKey(extDef.Name))
                            map[extDef.Name] = extDef;
                    }
                }
            }
        }
        catch (Exception ex)
        {
            warnings.Add($"ФОП загружен частично (использованы параметры семейства): {ex.Message}");
        }
        finally
        {
            try { _app.SharedParametersFilename = prevFile; } catch { }
            try { if (File.Exists(tempFop)) File.Delete(tempFop); } catch { }
        }
        return map;
    }

    private static FamilyParameter EnsureParam(
        FamilyManager fm,
        Dictionary<string, ExternalDefinition> sharedDefs,
        Dictionary<string, FamilyParameter> cache,
        string name,
        string valueType,
        bool isInstance,
        bool isGeometryGroup)
    {
        if (cache.TryGetValue(name, out var existing))
            return existing;

        var existingInDoc = fm.get_Parameter(name);
        if (existingInDoc != null)
        {
            cache[name] = existingInDoc;
            return existingInDoc;
        }

        ForgeTypeId specType = valueType switch
        {
            "integer" => SpecTypeId.Int.Integer,
            "text" => SpecTypeId.String.Text,
            "angle_deg" => SpecTypeId.Angle,
            "boolean" => SpecTypeId.Boolean.YesNo,
            _ => SpecTypeId.Length
        };

#if REVIT2024_OR_GREATER
        ForgeTypeId groupId = isGeometryGroup ? GroupTypeId.Geometry : GroupTypeId.Data;
        FamilyParameter fp = sharedDefs.TryGetValue(name, out var extDef)
            ? fm.AddParameter(extDef, groupId, isInstance)
            : fm.AddParameter(name, groupId, specType, isInstance);
#else
        BuiltInParameterGroup groupId = isGeometryGroup
            ? BuiltInParameterGroup.PG_GEOMETRY
            : BuiltInParameterGroup.PG_DATA;
        FamilyParameter fp = sharedDefs.TryGetValue(name, out var extDef)
            ? fm.AddParameter(extDef, groupId, isInstance)
            : fm.AddParameter(name, groupId, specType, isInstance);
#endif
        cache[name] = fp;
        return fp;
    }

    private static void SetParamValue(FamilyManager fm, FamilyParameter fp, string valueType, object? rawVal)
    {
        if (rawVal == null || fm.CurrentType == null) return;
        try
        {
            switch (valueType)
            {
                case "length_mm":
                    if (double.TryParse(Convert.ToString(rawVal, CultureInfo.InvariantCulture), NumberStyles.Any, CultureInfo.InvariantCulture, out double mm))
                        fm.Set(fp, RuBimCoords.Mm(mm));
                    break;
                case "angle_deg":
                    if (double.TryParse(Convert.ToString(rawVal, CultureInfo.InvariantCulture), NumberStyles.Any, CultureInfo.InvariantCulture, out double deg))
                        fm.Set(fp, deg * Math.PI / 180.0);
                    break;
                case "integer":
                    if (int.TryParse(Convert.ToString(rawVal, CultureInfo.InvariantCulture), NumberStyles.Any, CultureInfo.InvariantCulture, out int iv))
                        fm.Set(fp, iv);
                    break;
                case "boolean":
                    if (bool.TryParse(Convert.ToString(rawVal, CultureInfo.InvariantCulture), out bool bv))
                        fm.Set(fp, bv ? 1 : 0);
                    break;
                default:
                    fm.Set(fp, Convert.ToString(rawVal, CultureInfo.InvariantCulture) ?? string.Empty);
                    break;
            }
        }
        catch
        {
            // Ignore immutable formula/type mismatch
        }
    }

    private static void EnsureAllParameters(
        Document famDoc,
        RubimComponentPackage pkg,
        Dictionary<string, ExternalDefinition> sharedDefs,
        Dictionary<string, FamilyParameter> famParams,
        FamilyBuildResult result)
    {
        var fm = famDoc.FamilyManager;
        var dims = pkg.Geometry3D.DimensionsMm ?? pkg.Meta.DimensionsMm ?? new DimensionsMm();

        void Add(string name, string type, object? val, bool isInstance, bool geomGroup)
        {
            bool existed = famParams.ContainsKey(name) || fm.get_Parameter(name) != null;
            var fp = EnsureParam(fm, sharedDefs, famParams, name, type, isInstance, geomGroup);
            if (!existed) result.CreatedParametersCount++;
            if (val != null) SetParamValue(fm, fp, type, val);
        }

        // Основные габаритные параметры семейства
        Add("RuBIM_Width", "length_mm", Math.Max(1.0, dims.Width), false, true);
        Add("RuBIM_Height", "length_mm", Math.Max(1.0, dims.Height), false, true);
        Add("RuBIM_Depth", "length_mm", Math.Max(1.0, dims.Depth), false, true);

        // Паспортные параметры RuBIM
        Add("RuBIM_Code", "text", pkg.Code, false, false);
        Add("RuBIM_Domain", "text", pkg.Meta.Domain ?? "electrical", false, false);
        if (!string.IsNullOrWhiteSpace(pkg.Meta.Title)) Add("RuBIM_Title", "text", pkg.Meta.Title, false, false);
        if (!string.IsNullOrWhiteSpace(pkg.Meta.Manufacturer)) Add("RuBIM_Manufacturer", "text", pkg.Meta.Manufacturer, false, false);
        if (!string.IsNullOrWhiteSpace(pkg.Meta.Article)) Add("RuBIM_Article", "text", pkg.Meta.Article, false, false);

        double defaultInward = pkg.Meta.ParametricSpec?.DefaultInwardOffsetMm
                               ?? pkg.Meta.ParametricFrameSpec?.DefaultInwardOffsetMm
                               ?? pkg.Meta.ParametricFloorBoxSpec?.DefaultInwardOffsetMm
                               ?? pkg.Connectors.FirstOrDefault(c => c.InwardOffsetMm.HasValue)?.InwardOffsetMm
                               ?? 12.0;
        Add("RuBIM_InwardOffset_mm", "length_mm", defaultInward, false, false);

        if (string.Equals(pkg.Meta.Domain, "hydraulic", StringComparison.OrdinalIgnoreCase))
        {
            int dn = pkg.Meta.ParametricSpec?.DefaultDn
                     ?? (int)(pkg.Connectors.FirstOrDefault(c => c.PipeDiameterDn.HasValue)?.PipeDiameterDn ?? 20);
            Add("RuBIM_DN", "integer", dn, false, false);
            Add("RuBIM_DN_Length", "length_mm", dn, false, true);
            Add("RuBIM_Thread", "text", pkg.Connectors.FirstOrDefault(c => !string.IsNullOrEmpty(c.PipeThread))?.PipeThread ?? "G 3/4\"", false, false);
            Add("RuBIM_Kvs", "text", "6.3 м³/ч", false, false);
            Add("RuBIM_PortMode", "text", pkg.Meta.ParametricSpec?.DefaultPortMode ?? "L", true, false);
            Add("RuBIM_MixPosition", "integer", pkg.Meta.ParametricSpec?.DefaultMixPosition ?? 5, true, false);
        }
        else
        {
            if (pkg.Meta.Modules.HasValue) Add("RuBIM_Modules", "integer", (int)Math.Round(pkg.Meta.Modules.Value), false, false);
            if (!string.IsNullOrWhiteSpace(pkg.Meta.Poles)) Add("RuBIM_Poles", "text", pkg.Meta.Poles, false, false);
            if (!string.IsNullOrWhiteSpace(pkg.Meta.RatedCurrent)) Add("RuBIM_RatedCurrent", "text", pkg.Meta.RatedCurrent, false, false);
            if (!string.IsNullOrWhiteSpace(pkg.Meta.Voltage)) Add("RuBIM_Voltage", "text", pkg.Meta.Voltage, false, false);
            if (!string.IsNullOrWhiteSpace(pkg.Meta.BreakingCapacity)) Add("RuBIM_BreakingCapacity", "text", pkg.Meta.BreakingCapacity, false, false);
            if (pkg.Meta.DinRail.HasValue) Add("RuBIM_DIN_Rail", "boolean", pkg.Meta.DinRail.Value, false, false);

            if (string.Equals(pkg.Meta.ParametricFrameSpec?.Kind, "electrical_frame_1_5", StringComparison.OrdinalIgnoreCase))
            {
                EnsureParametricFrameParameters(pkg, Add);
            }
            if (string.Equals(pkg.Meta.ParametricFloorBoxSpec?.Kind, "floor_popup_box", StringComparison.OrdinalIgnoreCase))
            {
                EnsureParametricFloorBoxParameters(pkg, Add);
            }
        }

        // Параметры из parametricSchema (созданной lib/cad-feature-extractor.ts)
        if (pkg.Geometry3D.ParametricSchema?.Parameters != null)
        {
            foreach (var p in pkg.Geometry3D.ParametricSchema.Parameters)
            {
                if (string.IsNullOrWhiteSpace(p.Name)) continue;
                bool isGeom = p.Role is "overall_dimension" or "part_dimension" or "connector_dn";
                Add(p.Name, p.ValueType, p.DefaultValue, p.IsInstance ?? false, isGeom);
            }
        }
    }

    private static (string Label, bool IsSwitch) ResolveFrameModuleInfo(string moduleId) =>
        moduleId switch
        {
            "socket_2p_pe" => ("Розетка 2P+PE (XS)", false),
            "socket_shutter" => ("Розетка IP44 с крышкой (XS)", false),
            "socket_usb" => ("Розетка 2P+PE + USB A/C (XSU)", false),
            "usb_charger" => ("Зарядка USB A+C PD 45Вт (USB)", false),
            "switch_1g" => ("Выключатель 1-кл (SA1)", true),
            "switch_2g" => ("Выключатель 2-кл (SA2)", true),
            "switch_3g" => ("Выключатель 3-кл (SA3)", true),
            "switch_pass" => ("Переключатель проходной 1-кл (SA6)", true),
            "switch_pass_2g" => ("Переключатель проходной 2-кл (SA6.2)", true),
            "switch_cross" => ("Переключатель перекрёстный 1-кл (SA7)", true),
            "switch_cross_2g" => ("Переключатель перекрёстный 2-кл (SA7.2)", true),
            "push_1g" => ("Кнопка возвратная 1-кл (SB1)", true),
            "push_2g" => ("Кнопка возвратная 2-кл (SB2)", true),
            "card_switch" => ("Выключатель карточный (SC)", true),
            "dimmer" => ("Диммер поворотный (VD)", true),
            "dimmer_push" => ("Диммер клавишный (VDP)", true),
            "blinds_switch" => ("Выключатель жалюзи ▲/▼ (SBL)", true),
            "thermostat" => ("Терморегулятор (TH)", true),
            "motion_sensor" => ("Датчик движения ИК (PIR)", true),
            "rj45" => ("Розетка RJ-45 1×Cat.6 (LAN1)", false),
            "rj45_2" => ("Розетка RJ-45 2×Cat.6 (LAN2)", false),
            "hdmi" => ("Розетка HDMI 2.1 (HDMI)", false),
            "audio_speaker" => ("Розетка Audio +/- (AUD)", false),
            "tv_sat" => ("Розетка TV/SAT коакс. (TV)", false),
            "cable_outlet" => ("Вывод кабеля (OUT)", false),
            "blank" => ("Заглушка глухая (BL)", false),
            _ => (moduleId, false)
        };

    private static void EnsureParametricFrameParameters(
        RubimComponentPackage pkg,
        Action<string, string, object?, bool, bool> add)
    {
        var spec = pkg.Meta.ParametricFrameSpec;
        if (spec == null) return;

        int postsCount = Math.Max(1, Math.Min(5, spec.DefaultPostsCount));
        string orient = string.Equals(spec.DefaultOrientation, "vertical", StringComparison.OrdinalIgnoreCase)
            ? "Вертикальная"
            : "Горизонтальная";

        string instId = (spec.DefaultInstallationType ?? "hollow_wall").ToLowerInvariant();
        string instLabel = instId switch
        {
            "solid_wall" => "Бетон / кирпич (сплошная стена)",
            "surface" => "Накладной монтаж (открытая проводка)",
            _ => "Гипсокартон / ГКЛ (полая стена)"
        };

        string colorLabel = !string.IsNullOrWhiteSpace(pkg.Meta.Finish)
            ? pkg.Meta.Finish!
            : (spec.DefaultColor ?? "white").ToLowerInvariant() switch
            {
                "ivory" => "Слоновая кость",
                "silver" => "Алюминий",
                "anthracite" => "Антрацит",
                _ => "Белый глянец"
            };

        bool alwaysDeepSwitches = spec.DefaultAlwaysDeepForSwitches ?? true;
        int baseDepthMm = spec.DefaultBaseBackboxDepthMm == 60 ? 60 : 45;

        add("RuBIM_Frame_PostsCount", "integer", postsCount, false, false);
        add("RuBIM_Frame_Orientation", "text", orient, false, false);
        add("RuBIM_Frame_Installation", "text", instLabel, false, false);
        add("RuBIM_Frame_Color", "text", colorLabel, false, false);
        add("RuBIM_Frame_AlwaysDeepSwitches", "boolean", alwaysDeepSwitches, false, false);
        add("RuBIM_Frame_BaseDepth_mm", "length_mm", baseDepthMm, false, false);

        var defaultMods = spec.DefaultModules ?? ["switch_1g", "switch_2g", "socket_2p_pe", "socket_2p_pe", "rj45"];
        var bomCounts = new Dictionary<string, int>(StringComparer.Ordinal);
        int deepCount = 0;
        int stdCount = 0;

        for (int i = 0; i < 5; i++)
        {
            int postNum = i + 1;
            if (i < postsCount)
            {
                string modId = i < defaultMods.Count ? defaultMods[i] : "socket_2p_pe";
                (string modLabel, bool isSwitch) = ResolveFrameModuleInfo(modId);
                bool isDeep = (isSwitch && alwaysDeepSwitches) || baseDepthMm == 60;

                int depthMm = instId == "surface"
                    ? (isDeep ? 48 : 38)
                    : (isDeep ? 60 : 45);

                string boxCode = instId switch
                {
                    "surface" => isDeep ? "НК-48 (48 мм)" : "НК-38 (38 мм)",
                    "solid_wall" => isDeep ? "КУ-68/60 (60 мм)" : "КУ-68/45 (45 мм)",
                    _ => isDeep ? "КП-68/60 ГКЛ (60 мм)" : "КП-68/45 ГКЛ (45 мм)"
                };

                if (isDeep) deepCount++;
                else stdCount++;

                bomCounts[boxCode] = bomCounts.TryGetValue(boxCode, out int prev) ? prev + 1 : 1;

                add($"RuBIM_Frame_Post{postNum}", "text", modLabel, false, false);
                add($"RuBIM_Frame_Post{postNum}_Box", "text", boxCode, false, false);
            }
            else
            {
                add($"RuBIM_Frame_Post{postNum}", "text", "—", false, false);
                add($"RuBIM_Frame_Post{postNum}_Box", "text", "—", false, false);
            }
        }

        string bomSummary = bomCounts.Count > 0
            ? string.Join(" + ", bomCounts.Select(kv => $"{kv.Value}× {kv.Key}"))
            : "—";

        add("RuBIM_Frame_Backbox_BOM", "text", bomSummary, false, false);
        add("RuBIM_Frame_DeepBoxesCount", "integer", deepCount, false, false);
        add("RuBIM_Frame_StdBoxesCount", "integer", stdCount, false, false);
    }

    private static (string Label, int KeystoneCount, bool IsPower) ResolveFloorBoxSlotInfo(string slotId) =>
        slotId switch
        {
            "keystone_2x_rj45" => ("2×Keystone RJ-45 Cat.6", 2, false),
            "keystone_1x_rj45" => ("1×Keystone RJ-45 Cat.6", 1, false),
            "keystone_rj45_hdmi" => ("Keystone RJ-45 + HDMI 2.1", 2, false),
            "keystone_2x_hdmi" => ("2×Keystone HDMI 2.1", 2, false),
            "keystone_usbc_rj45" => ("Keystone USB-C + RJ-45", 2, false),
            "keystone_audio" => ("2×Keystone Audio", 2, false),
            "keystone_tv_f" => ("Keystone TV/F коакс.", 1, false),
            "keystone_fiber_lc" => ("2×Keystone Оптика LC", 2, false),
            "power_schuko" => ("Розетка 2P+PE Schuko 16А", 0, true),
            "power_schuko_ups" => ("Розетка 2P+PE ИБП 16А", 0, true),
            "power_usb_ac" => ("Зарядка USB A+C PD 45Вт", 0, true),
            "keystone_blank" => ("Заглушка 45×45", 0, false),
            _ => (slotId, 0, false)
        };

    private static void EnsureParametricFloorBoxParameters(
        RubimComponentPackage pkg,
        Action<string, string, object?, bool, bool> add)
    {
        var spec = pkg.Meta.ParametricFloorBoxSpec;
        if (spec == null) return;

        int baysCount = Math.Max(1, Math.Min(3, spec.DefaultBaysCount));
        int modulesTotal = baysCount * 4;
        bool lidOpen = spec.DefaultLidOpen ?? true;
        string floorTypeId = (spec.DefaultFloorType ?? "screed").ToLowerInvariant();
        string floorTypeLabel = floorTypeId == "raised_floor"
            ? "Фальшпол (прижимные лапки)"
            : "Бетонная стяжка (встраиваемый короб)";

        string finishLabel = !string.IsNullOrWhiteSpace(pkg.Meta.Finish)
            ? pkg.Meta.Finish!
            : (spec.DefaultFinish ?? "brushed_alu").ToLowerInvariant() switch
            {
                "graphite" => "Графит / Антрацит",
                "champagne" => "Шампань / Титан",
                "matte_black" => "Матовый чёрный",
                _ => "Шлифованный алюминий"
            };

        int wMm = 156 + (baysCount - 1) * 112;
        int cutoutW = wMm - 20;
        int cutoutH = 128 - 22;
        string boxCode = floorTypeId == "raised_floor" ? $"КНФ-{modulesTotal}M" : $"КНП-{modulesTotal}M";
        string backboxLabel = $"{boxCode} ({cutoutW}×{cutoutH}×56 мм)";

        var defaultSlots = spec.DefaultSlots ?? [
            "keystone_2x_rj45",
            "power_schuko",
            "keystone_2x_rj45",
            "power_schuko",
            "keystone_2x_rj45",
            "power_schuko"
        ];

        int keystonesCount = 0;
        int socketsCount = 0;
        int activeSlots = baysCount * 2;

        for (int i = 0; i < 6; i++)
        {
            int slotNum = i + 1;
            if (i < activeSlots)
            {
                string slotId = i < defaultSlots.Count
                    ? defaultSlots[i]
                    : (i % 2 == 0 ? "keystone_2x_rj45" : "power_schuko");
                (string slotLabel, int ksCount, bool isPow) = ResolveFloorBoxSlotInfo(slotId);
                keystonesCount += ksCount;
                if (isPow) socketsCount++;
                add($"RuBIM_FloorBox_Slot{slotNum}", "text", slotLabel, false, false);
            }
            else
            {
                add($"RuBIM_FloorBox_Slot{slotNum}", "text", "—", false, false);
            }
        }

        add("RuBIM_FloorBox_BaysCount", "integer", baysCount, false, false);
        add("RuBIM_FloorBox_ModulesTotal", "integer", modulesTotal, false, false);
        add("RuBIM_FloorBox_FloorType", "text", floorTypeLabel, false, false);
        add("RuBIM_FloorBox_Finish", "text", finishLabel, false, false);
        add("RuBIM_FloorBox_LidOpen", "boolean", lidOpen, false, false);
        add("RuBIM_FloorBox_Backbox", "text", backboxLabel, false, false);
        add("RuBIM_FloorBox_KeystonesCount", "integer", keystonesCount, false, false);
        add("RuBIM_FloorBox_SocketsCount", "integer", socketsCount, false, false);
    }

    private static void BuildBoundingReferencePlanesAndDimensions(
        Document famDoc,
        DimensionsMm dims,
        RuBimOrientationMode mode,
        double pipeAxisYMm,
        double pipeAxisZMm,
        FamilyViews views,
        Dictionary<string, FamilyParameter> famParams,
        Dictionary<string, ReferencePlane> refPlanes,
        List<string> warnings)
    {
        if (views.PlanView == null)
        {
            warnings.Add("План этажа не найден в шаблоне — параметрические опорные плоскости пропущены.");
            return;
        }

        double ext = RuBimCoords.Mm(Math.Max(120.0, Math.Max(dims.Width, Math.Max(dims.Height, dims.Depth)) * 1.4));
        XYZ minCorner = RuBimCoords.ToRevitPoint(-dims.Width / 2.0, 0.0, dims.Height / 2.0, mode, pipeAxisYMm, pipeAxisZMm);
        XYZ maxCorner = RuBimCoords.ToRevitPoint(dims.Width / 2.0, dims.Depth, -dims.Height / 2.0, mode, pipeAxisYMm, pipeAxisZMm);

        double xMin = Math.Min(minCorner.X, maxCorner.X);
        double xMax = Math.Max(minCorner.X, maxCorner.X);
        double xMid = (xMin + xMax) * 0.5;

        double yMin = Math.Min(minCorner.Y, maxCorner.Y);
        double yMax = Math.Max(minCorner.Y, maxCorner.Y);
        double yMid = (yMin + yMax) * 0.5;

        double zMin = Math.Min(minCorner.Z, maxCorner.Z);
        double zMax = Math.Max(minCorner.Z, maxCorner.Z);

        ReferencePlane CreateVerticalXPlane(string name, double xFt)
        {
            var rp = famDoc.FamilyCreate.NewReferencePlane(
                new XYZ(xFt, yMid - ext, 0),
                new XYZ(xFt, yMid + ext, 0),
                XYZ.BasisZ,
                views.PlanView);
            rp.Name = name;
            refPlanes[name] = rp;
            return rp;
        }

        ReferencePlane CreateVerticalYPlane(string name, double yFt)
        {
            var rp = famDoc.FamilyCreate.NewReferencePlane(
                new XYZ(xMid - ext, yFt, 0),
                new XYZ(xMid + ext, yFt, 0),
                XYZ.BasisZ,
                views.PlanView);
            rp.Name = name;
            refPlanes[name] = rp;
            return rp;
        }

        var rpLeft = CreateVerticalXPlane("RuBIM_Left", xMin);
        var rpCenterX = CreateVerticalXPlane("RuBIM_CenterX", xMid);
        var rpRight = CreateVerticalXPlane("RuBIM_Right", xMax);

        ReferencePlane rpBack;
        ReferencePlane rpFront;
        if (mode == RuBimOrientationMode.HorizontalPipePlan)
        {
            // В горизонтальном плане Y Revit соответствует -Z RuBIM (top = +Y, bottom = -Y)
            rpBack = CreateVerticalYPlane("RuBIM_Bottom", yMin);
            rpFront = CreateVerticalYPlane("RuBIM_Top", yMax);
            refPlanes["RuBIM_CenterZ"] = CreateVerticalYPlane("RuBIM_CenterZ", yMid);
        }
        else
        {
            rpBack = CreateVerticalYPlane("RuBIM_Back", yMin);
            rpFront = CreateVerticalYPlane("RuBIM_Front", yMax);
        }

        // Ширина по X (Left <-> Right) + EQ
        try
        {
            double dimY = yMax + RuBimCoords.Mm(25);
            var raWidth = new ReferenceArray();
            raWidth.Append(rpLeft.GetReference());
            raWidth.Append(rpRight.GetReference());
            var dimWidth = famDoc.FamilyCreate.NewLinearDimension(
                views.PlanView,
                Line.CreateBound(new XYZ(xMin, dimY, 0), new XYZ(xMax, dimY, 0)),
                raWidth);
            if (famParams.TryGetValue("RuBIM_Width", out var fpW))
                dimWidth.FamilyLabel = fpW;

            var raEq = new ReferenceArray();
            raEq.Append(rpLeft.GetReference());
            raEq.Append(rpCenterX.GetReference());
            raEq.Append(rpRight.GetReference());
            double eqY = yMax + RuBimCoords.Mm(14);
            var dimEq = famDoc.FamilyCreate.NewLinearDimension(
                views.PlanView,
                Line.CreateBound(new XYZ(xMin, eqY, 0), new XYZ(xMax, eqY, 0)),
                raEq);
            dimEq.AreSegmentsEqual = true;
        }
        catch (Exception ex)
        {
            warnings.Add($"Предупреждение размера RuBIM_Width: {ex.Message}");
        }

        // Глубина или Высота по оси Y в плане
        try
        {
            double dimX = xMax + RuBimCoords.Mm(25);
            var raY = new ReferenceArray();
            raY.Append(rpBack.GetReference());
            raY.Append(rpFront.GetReference());
            var dimYObj = famDoc.FamilyCreate.NewLinearDimension(
                views.PlanView,
                Line.CreateBound(new XYZ(dimX, yMin, 0), new XYZ(dimX, yMax, 0)),
                raY);

            string paramKey = mode == RuBimOrientationMode.HorizontalPipePlan ? "RuBIM_Height" : "RuBIM_Depth";
            if (famParams.TryGetValue(paramKey, out var fpY))
                dimYObj.FamilyLabel = fpY;
        }
        catch (Exception ex)
        {
            warnings.Add($"Предупреждение размера по Y: {ex.Message}");
        }

        // Горизонтальные плоскости по Z на фасаде (Front)
        if (views.FrontView != null)
        {
            try
            {
                XYZ cutDir = views.FrontView.ViewDirection;
                if (Math.Abs(cutDir.Y) < 0.5) cutDir = XYZ.BasisY;

                ReferencePlane CreateHorizontalZPlane(string name, double zFt)
                {
                    var rp = famDoc.FamilyCreate.NewReferencePlane(
                        new XYZ(xMid - ext, 0, zFt),
                        new XYZ(xMid + ext, 0, zFt),
                        cutDir,
                        views.FrontView);
                    rp.Name = name;
                    refPlanes[name] = rp;
                    return rp;
                }

                ReferencePlane rpZLow;
                ReferencePlane rpZHigh;
                if (mode == RuBimOrientationMode.HorizontalPipePlan)
                {
                    rpZLow = CreateHorizontalZPlane("RuBIM_Back", zMin);
                    rpZHigh = CreateHorizontalZPlane("RuBIM_Front", zMax);
                }
                else
                {
                    rpZLow = CreateHorizontalZPlane("RuBIM_Bottom", zMin);
                    CreateHorizontalZPlane("RuBIM_CenterZ", (zMin + zMax) * 0.5);
                    rpZHigh = CreateHorizontalZPlane("RuBIM_Top", zMax);
                }

                double dimFrontX = xMax + RuBimCoords.Mm(25);
                var raZ = new ReferenceArray();
                raZ.Append(rpZLow.GetReference());
                raZ.Append(rpZHigh.GetReference());
                var dimZ = famDoc.FamilyCreate.NewLinearDimension(
                    views.FrontView,
                    Line.CreateBound(new XYZ(dimFrontX, 0, zMin), new XYZ(dimFrontX, 0, zMax)),
                    raZ);

                string zParamKey = mode == RuBimOrientationMode.HorizontalPipePlan ? "RuBIM_Depth" : "RuBIM_Height";
                if (famParams.TryGetValue(zParamKey, out var fpZ))
                    dimZ.FamilyLabel = fpZ;
            }
            catch (Exception ex)
            {
                warnings.Add($"Предупреждение фасадных плоскостей Z: {ex.Message}");
            }
        }
    }

    private static void CreateMaterials(
        Document famDoc,
        Geometry3DSpec spec,
        Dictionary<string, ElementId> materials)
    {
        var existingMats = new FilteredElementCollector(famDoc)
            .OfClass(typeof(Material))
            .Cast<Material>()
            .ToDictionary(m => m.Name, m => m.Id, StringComparer.OrdinalIgnoreCase);

        foreach (var kv in spec.Materials)
        {
            string matName = $"RuBIM_{RuBimCoords.SanitizeRevitIdentifier(kv.Key, "Mat")}";
            if (existingMats.TryGetValue(matName, out var exId))
            {
                materials[kv.Key] = exId;
                continue;
            }

            ElementId matId = Material.Create(famDoc, matName);
            if (famDoc.GetElement(matId) is Material mat)
            {
                mat.Color = ParseHexColor(kv.Value.Color);
                double smooth = (1.0 - (kv.Value.Roughness ?? 0.5)) * 100.0;
                mat.Smoothness = Math.Max(0, Math.Min(100, (int)Math.Round(smooth)));
                mat.Shininess = (int)Math.Round((kv.Value.Metalness ?? 0.1) * 128.0);
            }
            materials[kv.Key] = matId;
        }
    }

    private static Color ParseHexColor(string? hex)
    {
        if (string.IsNullOrWhiteSpace(hex)) return new Color(200, 205, 212);
        string h = hex!.Trim().TrimStart('#');
        if (h.Length == 3)
            h = $"{h[0]}{h[0]}{h[1]}{h[1]}{h[2]}{h[2]}";
        if (h.Length >= 6 &&
            byte.TryParse(h.Substring(0, 2), NumberStyles.HexNumber, CultureInfo.InvariantCulture, out byte r) &&
            byte.TryParse(h.Substring(2, 2), NumberStyles.HexNumber, CultureInfo.InvariantCulture, out byte g) &&
            byte.TryParse(h.Substring(4, 2), NumberStyles.HexNumber, CultureInfo.InvariantCulture, out byte b))
        {
            return new Color(r, g, b);
        }
        return new Color(200, 205, 212);
    }

    private void Build3DNodes(
        Document famDoc,
        RubimComponentPackage pkg,
        RuBimOrientationMode mode,
        double pipeAxisYMm,
        double pipeAxisZMm,
        FamilyViews views,
        Dictionary<string, ReferencePlane> refPlanes,
        Dictionary<string, FamilyParameter> famParams,
        Dictionary<string, ElementId> materials,
        bool buildConstraints,
        bool hide3dInCoarse,
        List<GenericForm> createdSolids,
        List<(Extrusion Cyl, string RadiusParam, XYZ Normal)> pendingCylinderRadii,
        FamilyBuildResult result)
    {
        double minCurveFeet = Math.Max(_app.ShortCurveTolerance * 1.1, RuBimCoords.Mm(RuBimCoords.SafeMinCurveMm));

        foreach (var node in pkg.Geometry3D.Nodes)
        {
            try
            {
                GenericForm? solid = node.Type switch
                {
                    "extrudeProfile" => BuildExtrudeProfile(
                        famDoc, node, mode, pipeAxisYMm, pipeAxisZMm, minCurveFeet,
                        views, refPlanes, famParams, buildConstraints, result),
                    "box" => BuildBox(
                        famDoc, node, mode, pipeAxisYMm, pipeAxisZMm, minCurveFeet,
                        views, refPlanes, famParams, buildConstraints, result),
                    "cylinder" => BuildCylinder(
                        famDoc, node, mode, pipeAxisYMm, pipeAxisZMm, minCurveFeet,
                        famParams, buildConstraints, pendingCylinderRadii),
                    "faceLabel" => BuildFaceLabel(
                        famDoc, node, mode, pipeAxisYMm, pipeAxisZMm, minCurveFeet),
                    _ => null
                };

                if (solid != null)
                {
                    if (!string.IsNullOrEmpty(node.Material) && materials.TryGetValue(node.Material!, out var matId))
                    {
                        var matParam = solid.get_Parameter(BuiltInParameter.MATERIAL_ID_PARAM);
                        if (matParam != null && !matParam.IsReadOnly)
                            matParam.Set(matId);
                    }

                    if (hide3dInCoarse)
                    {
                        var vis = new FamilyElementVisibility(FamilyElementVisibilityType.Model)
                        {
                            IsShownInCoarse = false,
                            IsShownInMedium = true,
                            IsShownInFine = true
                        };
                        solid.SetVisibility(vis);
                    }

                    createdSolids.Add(solid);
                    result.CreatedSolidsCount++;
                }
            }
            catch (Exception ex)
            {
                result.Warnings.Add($"Узел '{node.Name ?? node.Type}' пропущен: {ex.Message}");
            }
        }
    }

    private static GenericForm? BuildExtrudeProfile(
        Document famDoc,
        Primitive3DNodeDto node,
        RuBimOrientationMode mode,
        double pipeAxisYMm,
        double pipeAxisZMm,
        double minCurveFeet,
        FamilyViews views,
        Dictionary<string, ReferencePlane> refPlanes,
        Dictionary<string, FamilyParameter> famParams,
        bool buildConstraints,
        FamilyBuildResult result)
    {
        if (node.Points == null || node.Points.Count < 3) return null;
        double widthMm = Math.Max(RuBimCoords.SafeMinCurveMm, node.WidthMm ?? 10.0);
        string axis = (node.ExtrudeAxis ?? "x").ToLowerInvariant();
        double[] pos = node.PositionMm is { Length: >= 3 } ? node.PositionMm : [0.0, 0.0, 0.0];

        XYZ MapSketchPt(double uMm, double vMm, double offsetMm)
        {
            return axis switch
            {
                "y" => RuBimCoords.ToRevitPoint(pos[0] + uMm, pos[1] + offsetMm, pos[2] + vMm, mode, pipeAxisYMm, pipeAxisZMm),
                "z" => RuBimCoords.ToRevitPoint(pos[0] + uMm, pos[1] + vMm, pos[2] + offsetMm, mode, pipeAxisYMm, pipeAxisZMm),
                _ => RuBimCoords.ToRevitPoint(pos[0] + offsetMm, pos[1] + vMm, pos[2] + uMm, mode, pipeAxisYMm, pipeAxisZMm)
            };
        }

        double startOffsetMm = -widthMm / 2.0;
        var curveArrArray = new CurveArrArray();

        bool AppendLoop(List<double[]> rawPts)
        {
            var xyzPts = rawPts
                .Where(p => p.Length >= 2)
                .Select(p => MapSketchPt(p[0], p[1], startOffsetMm))
                .ToList();

            var clean = RuBimCoords.CleanLoopForRevit(xyzPts, minCurveFeet);
            if (clean.Count < 3) return false;

            var loop = new CurveArray();
            for (int i = 0; i < clean.Count; i++)
            {
                loop.Append(Line.CreateBound(clean[i], clean[(i + 1) % clean.Count]));
            }
            curveArrArray.Append(loop);
            return true;
        }

        if (!AppendLoop(node.Points)) return null;

        if (node.Holes != null)
        {
            foreach (var hole in node.Holes)
            {
                AppendLoop(hole);
            }
        }

        XYZ p0 = MapSketchPt(0, 0, startOffsetMm);
        XYZ p1 = MapSketchPt(0, 0, startOffsetMm + widthMm);
        XYZ extrudeDir = (p1 - p0).Normalize();

        SketchPlane sp = SketchPlane.Create(famDoc, Plane.CreateByNormalAndOrigin(extrudeDir, p0));
        Extrusion ext = famDoc.FamilyCreate.NewExtrusion(true, curveArrArray, sp, RuBimCoords.Mm(widthMm));

        if (buildConstraints && node.ParamBinding != null)
        {
            string? depthExpr = axis switch
            {
                "y" => node.ParamBinding.DepthExpr,
                "z" => node.ParamBinding.HeightExpr,
                _ => node.ParamBinding.WidthExpr
            };
            AssociateExtrusionDepth(famDoc, ext, depthExpr, famParams);
            famDoc.Regenerate();
            result.AlignedConstraintsCount += AlignExtrusionToLockedPlanes(
                famDoc, ext, node.ParamBinding.LockedPlanes, views, refPlanes);
        }

        return ext;
    }

    private static GenericForm? BuildBox(
        Document famDoc,
        Primitive3DNodeDto node,
        RuBimOrientationMode mode,
        double pipeAxisYMm,
        double pipeAxisZMm,
        double minCurveFeet,
        FamilyViews views,
        Dictionary<string, ReferencePlane> refPlanes,
        Dictionary<string, FamilyParameter> famParams,
        bool buildConstraints,
        FamilyBuildResult result)
    {
        if (node.SizeMm == null || node.SizeMm.Length < 3) return null;

        double sx = Math.Max(RuBimCoords.SafeMinCurveMm, node.SizeMm[0]);
        double sy = Math.Max(RuBimCoords.SafeMinCurveMm, node.SizeMm[1]);
        double sz = Math.Max(RuBimCoords.SafeMinCurveMm, node.SizeMm[2]);

        double[] pos = node.PositionMm is { Length: >= 3 } ? node.PositionMm : [0.0, 0.0, 0.0];
        double[] rot = node.RotationDeg is { Length: >= 3 } ? node.RotationDeg : [0.0, 0.0, 0.0];
        bool hasRotation = Math.Abs(rot[0]) > 0.05 || Math.Abs(rot[1]) > 0.05 || Math.Abs(rot[2]) > 0.05;

        double hx = sx * 0.5;
        double hy = sy * 0.5;
        double hz = sz * 0.5;

        double zStart = mode == RuBimOrientationMode.VerticalDinOrWall ? pos[2] + hz : pos[2] - hz;
        double zEnd = mode == RuBimOrientationMode.VerticalDinOrWall ? pos[2] - hz : pos[2] + hz;

        XYZ a = RuBimCoords.ToRevitPoint(pos[0] - hx, pos[1] - hy, zStart, mode, pipeAxisYMm, pipeAxisZMm);
        XYZ b = RuBimCoords.ToRevitPoint(pos[0] + hx, pos[1] - hy, zStart, mode, pipeAxisYMm, pipeAxisZMm);
        XYZ c = RuBimCoords.ToRevitPoint(pos[0] + hx, pos[1] + hy, zStart, mode, pipeAxisYMm, pipeAxisZMm);
        XYZ d = RuBimCoords.ToRevitPoint(pos[0] - hx, pos[1] + hy, zStart, mode, pipeAxisYMm, pipeAxisZMm);
        XYZ topTarget = RuBimCoords.ToRevitPoint(pos[0] - hx, pos[1] - hy, zEnd, mode, pipeAxisYMm, pipeAxisZMm);

        var clean = RuBimCoords.CleanLoopForRevit([a, b, c, d], minCurveFeet);
        if (clean.Count < 4) return null;

        XYZ extrudeVec = topTarget - a;
        double extrudeLen = extrudeVec.GetLength();
        if (extrudeLen < minCurveFeet) return null;

        var loop = new CurveArray();
        for (int i = 0; i < 4; i++)
            loop.Append(Line.CreateBound(clean[i], clean[(i + 1) % 4]));

        var profile = new CurveArrArray();
        profile.Append(loop);

        XYZ normal = extrudeVec.Normalize();
        SketchPlane sp = SketchPlane.Create(famDoc, Plane.CreateByNormalAndOrigin(normal, a));
        Extrusion ext = famDoc.FamilyCreate.NewExtrusion(true, profile, sp, extrudeLen);

        if (hasRotation)
        {
            XYZ center = RuBimCoords.ToRevitPoint(pos[0], pos[1], pos[2], mode, pipeAxisYMm, pipeAxisZMm);
            ApplyEulerRotation(famDoc, ext, center, rot, mode);
        }
        else if (buildConstraints && node.ParamBinding != null)
        {
            string? depthExpr = mode == RuBimOrientationMode.HorizontalPipePlan
                ? node.ParamBinding.DepthExpr
                : node.ParamBinding.HeightExpr;
            AssociateExtrusionDepth(famDoc, ext, depthExpr, famParams);
            famDoc.Regenerate();
            result.AlignedConstraintsCount += AlignExtrusionToLockedPlanes(
                famDoc, ext, node.ParamBinding.LockedPlanes, views, refPlanes);
        }

        return ext;
    }

    private static GenericForm? BuildCylinder(
        Document famDoc,
        Primitive3DNodeDto node,
        RuBimOrientationMode mode,
        double pipeAxisYMm,
        double pipeAxisZMm,
        double minCurveFeet,
        Dictionary<string, FamilyParameter> famParams,
        bool buildConstraints,
        List<(Extrusion Cyl, string RadiusParam, XYZ Normal)> pendingCylinderRadii)
    {
        double rTopMm = Math.Max(RuBimCoords.SafeMinCurveMm, node.RadiusTopMm ?? 5.0);
        double rBotMm = Math.Max(RuBimCoords.SafeMinCurveMm, node.RadiusBottomMm ?? rTopMm);
        double hMm = Math.Max(RuBimCoords.SafeMinCurveMm, node.HeightMm ?? 10.0);

        double[] pos = node.PositionMm is { Length: >= 3 } ? node.PositionMm : [0.0, 0.0, 0.0];
        double[] rot = node.RotationDeg is { Length: >= 3 } ? node.RotationDeg : [0.0, 0.0, 0.0];
        bool hasRotation = Math.Abs(rot[0]) > 0.05 || Math.Abs(rot[1]) > 0.05 || Math.Abs(rot[2]) > 0.05;

        // В RuBIM ось цилиндра до поворота — локальная Y (спереди назад).
        XYZ baseCenter = RuBimCoords.ToRevitPoint(pos[0], pos[1] - hMm * 0.5, pos[2], mode, pipeAxisYMm, pipeAxisZMm);
        XYZ topCenter = RuBimCoords.ToRevitPoint(pos[0], pos[1] + hMm * 0.5, pos[2], mode, pipeAxisYMm, pipeAxisZMm);
        XYZ axisVec = topCenter - baseCenter;
        double hFt = axisVec.GetLength();
        if (hFt < minCurveFeet) return null;

        XYZ axisDir = axisVec.Normalize();
        XYZ center = (baseCenter + topCenter) * 0.5;
        (XYZ uDir, XYZ vDir) = BuildOrthonormalBasis(axisDir);

        int segments = node.RadialSegments ?? 24;
        bool isHex = segments == 6;
        bool isCone = !isHex && Math.Abs(rTopMm - rBotMm) >= 0.25;

        GenericForm created;

        if (isCone)
        {
            // Усечённый конус через NewRevolve
            double rBotFt = RuBimCoords.Mm(rBotMm);
            double rTopFt = RuBimCoords.Mm(rTopMm);

            XYZ p0 = baseCenter;
            XYZ p1 = baseCenter + uDir * rBotFt;
            XYZ p2 = topCenter + uDir * rTopFt;
            XYZ p3 = topCenter;

            if (p1.DistanceTo(p2) < minCurveFeet || p0.DistanceTo(p1) < minCurveFeet || p2.DistanceTo(p3) < minCurveFeet)
                return null;

            var loop = new CurveArray();
            loop.Append(Line.CreateBound(p0, p1));
            loop.Append(Line.CreateBound(p1, p2));
            loop.Append(Line.CreateBound(p2, p3));
            loop.Append(Line.CreateBound(p3, p0));

            var prof = new CurveArrArray();
            prof.Append(loop);

            SketchPlane sp = SketchPlane.Create(famDoc, Plane.CreateByOriginAndBasis(baseCenter, uDir, axisDir));
            Line revAxis = Line.CreateBound(baseCenter, topCenter);
            created = famDoc.FamilyCreate.NewRevolve(true, prof, sp, revAxis, 0, Math.PI * 2.0);
        }
        else if (isHex)
        {
            double rFt = RuBimCoords.Mm(Math.Max(rTopMm, rBotMm));
            var hexPts = new List<XYZ>(6);
            for (int i = 0; i < 6; i++)
            {
                double a = i * Math.PI / 3.0;
                hexPts.Add(baseCenter + uDir * (rFt * Math.Cos(a)) + vDir * (rFt * Math.Sin(a)));
            }
            var clean = RuBimCoords.CleanLoopForRevit(hexPts, minCurveFeet);
            if (clean.Count < 3) return null;

            var loop = new CurveArray();
            for (int i = 0; i < clean.Count; i++)
                loop.Append(Line.CreateBound(clean[i], clean[(i + 1) % clean.Count]));

            var prof = new CurveArrArray();
            prof.Append(loop);

            SketchPlane sp = SketchPlane.Create(famDoc, Plane.CreateByNormalAndOrigin(axisDir, baseCenter));
            created = famDoc.FamilyCreate.NewExtrusion(true, prof, sp, hFt);
        }
        else
        {
            double rFt = RuBimCoords.Mm((rTopMm + rBotMm) * 0.5);
            Plane sketchPlaneDef = Plane.CreateByOriginAndBasis(baseCenter, uDir, vDir);
            SketchPlane sp = SketchPlane.Create(famDoc, sketchPlaneDef);

            var loop = new CurveArray();
            loop.Append(Arc.Create(sketchPlaneDef, rFt, 0, Math.PI));
            loop.Append(Arc.Create(sketchPlaneDef, rFt, Math.PI, Math.PI * 2.0));

            var prof = new CurveArrArray();
            prof.Append(loop);

            Extrusion cyl = famDoc.FamilyCreate.NewExtrusion(true, prof, sp, hFt);
            created = cyl;

            // Параметризация длины и радиуса цилиндра через эскиз
            if (buildConstraints && !hasRotation && node.ParamBinding != null)
            {
                AssociateExtrusionDepth(famDoc, cyl, node.ParamBinding.HeightExpr ?? node.ParamBinding.DepthExpr, famParams);
                string radKey = RuBimCoords.ExtractBaseParamName(node.ParamBinding.RadiusExpr);
                if (!string.IsNullOrEmpty(radKey) && famParams.ContainsKey(radKey))
                    pendingCylinderRadii.Add((cyl, radKey, axisDir));
            }
        }

        if (hasRotation)
        {
            ApplyEulerRotation(famDoc, created, center, rot, mode);
        }

        return created;
    }

    private static GenericForm? BuildFaceLabel(
        Document famDoc,
        Primitive3DNodeDto node,
        RuBimOrientationMode mode,
        double pipeAxisYMm,
        double pipeAxisZMm,
        double minCurveFeet)
    {
        if (node.SizeMm == null || node.SizeMm.Length < 2) return null;
        double wMm = Math.Max(RuBimCoords.SafeMinCurveMm, node.SizeMm[0]);
        double hMm = Math.Max(RuBimCoords.SafeMinCurveMm, node.SizeMm[1]);
        double tMm = RuBimCoords.SafeMinCurveMm;
        double[] pos = node.PositionMm is { Length: >= 3 } ? node.PositionMm : [0.0, 0.0, 0.0];

        double hw = wMm * 0.5;
        double hh = hMm * 0.5;

        // Выдавливаем шильдик внутрь от pos[1] (от pos[1] - tMm до pos[1]), чтобы его лицевая грань
        // совпадала с плоскостью pos[1] и не перекрывала дисплеи, рамки и кнопки на фасаде.
        double startYMm = pos[1] - tMm;

        XYZ a = RuBimCoords.ToRevitPoint(pos[0] - hw, startYMm, pos[2] - hh, mode, pipeAxisYMm, pipeAxisZMm);
        XYZ b = RuBimCoords.ToRevitPoint(pos[0] + hw, startYMm, pos[2] - hh, mode, pipeAxisYMm, pipeAxisZMm);
        XYZ c = RuBimCoords.ToRevitPoint(pos[0] + hw, startYMm, pos[2] + hh, mode, pipeAxisYMm, pipeAxisZMm);
        XYZ d = RuBimCoords.ToRevitPoint(pos[0] - hw, startYMm, pos[2] + hh, mode, pipeAxisYMm, pipeAxisZMm);
        XYZ extrudeTarget = RuBimCoords.ToRevitPoint(pos[0] - hw, pos[1], pos[2] - hh, mode, pipeAxisYMm, pipeAxisZMm);

        var clean = RuBimCoords.CleanLoopForRevit([a, b, c, d], minCurveFeet);
        if (clean.Count < 4) return null;

        XYZ n = (extrudeTarget - a).Normalize();
        var loop = new CurveArray();
        for (int i = 0; i < 4; i++) loop.Append(Line.CreateBound(clean[i], clean[(i + 1) % 4]));

        var prof = new CurveArrArray();
        prof.Append(loop);

        SketchPlane sp = SketchPlane.Create(famDoc, Plane.CreateByNormalAndOrigin(n, a));
        return famDoc.FamilyCreate.NewExtrusion(true, prof, sp, RuBimCoords.Mm(tMm));
    }

    private static void ApplyEulerRotation(
        Document famDoc,
        Element element,
        XYZ center,
        double[] rotDeg,
        RuBimOrientationMode mode)
    {
        // Порядок Three.js Euler 'XYZ' в системе RuBIM
        double rx = rotDeg[0] * Math.PI / 180.0;
        double ry = rotDeg[1] * Math.PI / 180.0;
        double rz = rotDeg[2] * Math.PI / 180.0;

        XYZ axisX = RuBimCoords.ToRevitDirection(1, 0, 0, mode);
        XYZ axisY = RuBimCoords.ToRevitDirection(0, 1, 0, mode);
        XYZ axisZ = RuBimCoords.ToRevitDirection(0, 0, 1, mode);

        if (Math.Abs(rx) > 1e-4)
            ElementTransformUtils.RotateElement(famDoc, element.Id, Line.CreateUnbound(center, axisX), rx);
        if (Math.Abs(ry) > 1e-4)
            ElementTransformUtils.RotateElement(famDoc, element.Id, Line.CreateUnbound(center, axisY), ry);
        if (Math.Abs(rz) > 1e-4)
            ElementTransformUtils.RotateElement(famDoc, element.Id, Line.CreateUnbound(center, axisZ), rz);
    }

    private static void AssociateExtrusionDepth(
        Document famDoc,
        Extrusion ext,
        string? expr,
        Dictionary<string, FamilyParameter> famParams)
    {
        string key = RuBimCoords.ExtractBaseParamName(expr);
        if (string.IsNullOrEmpty(key) || !famParams.TryGetValue(key, out var fp))
            return;

        Parameter? pEnd = ext.get_Parameter(BuiltInParameter.EXTRUSION_END_PARAM);
        if (pEnd != null && famDoc.FamilyManager.CanElementParameterBeAssociated(pEnd))
        {
            famDoc.FamilyManager.AssociateElementParameterToFamilyParameter(pEnd, fp);
        }
    }

    private sealed class IgnoreFailuresPreprocessor : IFailuresPreprocessor
    {
        public FailureProcessingResult PreprocessFailures(FailuresAccessor failuresAccessor) =>
            FailureProcessingResult.Continue;
    }

    private static void BindPendingCylinderRadii(
        Document famDoc,
        List<(Extrusion Cyl, string RadiusParam, XYZ Normal)> pending,
        Dictionary<string, FamilyParameter> famParams,
        FamilyViews views,
        FamilyBuildResult result)
    {
        var allViews = new View?[] { views.PlanView, views.FrontView, views.RightView }
            .Where(v => v != null)
            .Cast<View>()
            .ToList();

        foreach (var item in pending)
        {
            if (!famParams.TryGetValue(item.RadiusParam, out var fp)) continue;
            var view = allViews.FirstOrDefault(v => Math.Abs(v.ViewDirection.DotProduct(item.Normal)) > 0.98);
            if (view == null) continue;

            try
            {
                using var editScope = new SketchEditScope(famDoc, $"RuBIM: Радиус {item.RadiusParam}");
                editScope.Start(item.Cyl.SketchId);

                using (var subTx = new Transaction(famDoc, "RuBIM: Bind Radial Dimension"))
                {
                    subTx.Start();

                    var sketch = famDoc.GetElement(item.Cyl.SketchId) as Sketch;
                    ModelArc? modelArc = sketch?.GetAllElements()
                        .Select(id => famDoc.GetElement(id))
                        .OfType<ModelArc>()
                        .FirstOrDefault();

                    if (modelArc?.GeometryCurve is Arc arc && arc.Reference != null)
                    {
                        XYZ radialPt = arc.Evaluate(0.5, true);
                        Dimension radDim = famDoc.FamilyCreate.NewRadialDimension(view, arc.Reference, radialPt);
                        radDim.FamilyLabel = fp;
                        result.AlignedConstraintsCount++;
                    }

                    subTx.Commit();
                }

                editScope.Commit(new IgnoreFailuresPreprocessor());
            }
            catch (Exception ex)
            {
                result.Warnings.Add($"Радиальный размер '{item.RadiusParam}' не закреплён: {ex.Message}");
            }
        }
    }

    private static int AlignExtrusionToLockedPlanes(
        Document famDoc,
        GenericForm form,
        List<string>? lockedPlanes,
        FamilyViews views,
        Dictionary<string, ReferencePlane> refPlanes)
    {
        if (lockedPlanes == null || lockedPlanes.Count == 0) return 0;

        var geomOpts = new Options { ComputeReferences = true, DetailLevel = ViewDetailLevel.Fine };
        GeometryElement? geom = form.get_Geometry(geomOpts);
        if (geom == null) return 0;

        var planarFaces = new List<PlanarFace>();
        foreach (GeometryObject obj in geom)
        {
            if (obj is Solid s && s.Faces.Size > 0)
            {
                foreach (Face f in s.Faces)
                {
                    if (f is PlanarFace pf && pf.Reference != null)
                        planarFaces.Add(pf);
                }
            }
        }
        if (planarFaces.Count == 0) return 0;

        int aligned = 0;
        double tol = RuBimCoords.Mm(0.6);

        foreach (string planeKey in lockedPlanes)
        {
            string? rpName = planeKey switch
            {
                "left" => "RuBIM_Left",
                "right" => "RuBIM_Right",
                "back" => "RuBIM_Back",
                "front" => "RuBIM_Front",
                "top" => "RuBIM_Top",
                "bottom" => "RuBIM_Bottom",
                _ => null
            };
            if (rpName == null || !refPlanes.TryGetValue(rpName, out var rp))
                continue;

            Plane targetPlane = rp.GetPlane();
            PlanarFace? bestFace = planarFaces.FirstOrDefault(pf =>
            {
                double dot = Math.Abs(pf.FaceNormal.DotProduct(targetPlane.Normal));
                if (dot < 0.995) return false;
                double dist = Math.Abs((pf.Origin - targetPlane.Origin).DotProduct(targetPlane.Normal));
                return dist <= tol;
            });

            if (bestFace == null) continue;

            View? viewForAlign = Math.Abs(targetPlane.Normal.Z) > 0.9
                ? views.FrontView
                : views.PlanView;
            if (viewForAlign == null) continue;

            try
            {
                famDoc.FamilyCreate.NewAlignment(viewForAlign, rp.GetReference(), bestFace.Reference);
                aligned++;
            }
            catch
            {
                // Ignore if overconstrained by EXTRUSION_END_PARAM
            }
        }

        return aligned;
    }

    private static void BuildParametricValveTypes(
        Document famDoc,
        RubimComponentPackage pkg,
        Dictionary<string, FamilyParameter> famParams,
        List<string> warnings)
    {
        var kind = pkg.Meta.ParametricSpec?.Kind;
        if (kind != "three_way_mixing_valve" && kind != "angle_ball_valve_union") return;

        var valvePresets = kind == "angle_ball_valve_union"
            ? new[]
            {
                new { Dn = 15, L = 60.4, H = 69.5, D = 65.0, Inw = 14.9, Thread = "G 1/2\"", Kvs = "15.7 м³/ч", Pn = "50 бар" },
                new { Dn = 20, L = 66.7, H = 81.0, D = 65.0, Inw = 16.0, Thread = "G 3/4\"", Kvs = "26.5 м³/ч", Pn = "50 бар" },
                new { Dn = 25, L = 79.9, H = 96.5, D = 75.0, Inw = 14.0, Thread = "G 1\"", Kvs = "41.5 м³/ч", Pn = "40 бар" }
            }
            : new[]
            {
                new { Dn = 15, L = 80.0, H = 72.0, D = 82.0, Inw = 12.0, Thread = "G 1/2\"", Kvs = "2.5 м³/ч", Pn = "10 бар" },
                new { Dn = 20, L = 80.0, H = 72.0, D = 86.5, Inw = 13.5, Thread = "G 3/4\"", Kvs = "6.3 м³/ч", Pn = "10 бар" },
                new { Dn = 25, L = 82.0, H = 72.0, D = 90.0, Inw = 15.0, Thread = "G 1\"", Kvs = "10.0 м³/ч", Pn = "10 бар" },
                new { Dn = 32, L = 85.0, H = 74.0, D = 95.0, Inw = 16.5, Thread = "G 1 1/4\"", Kvs = "16.0 м³/ч", Pn = "10 бар" },
                new { Dn = 40, L = 116.0, H = 80.0, D = 102.0, Inw = 18.0, Thread = "G 1 1/2\"", Kvs = "25.0 м³/ч", Pn = "10 бар" },
                new { Dn = 50, L = 125.0, H = 80.0, D = 108.0, Inw = 20.0, Thread = "G 2\"", Kvs = "40.0 м³/ч", Pn = "10 бар" }
            };

        var fm = famDoc.FamilyManager;
        foreach (var preset in valvePresets)
        {
            string typeName = $"DN{preset.Dn} ({preset.Thread})";
            try
            {
                FamilyType? ft = fm.Types.Cast<FamilyType>().FirstOrDefault(t => t.Name == typeName);
                if (ft == null) ft = fm.NewType(typeName);
                fm.CurrentType = ft;

                if (famParams.TryGetValue("RuBIM_DN", out var fpDn)) SetParamValue(fm, fpDn, "integer", preset.Dn);
                if (famParams.TryGetValue("RuBIM_DN_Length", out var fpDnLen)) SetParamValue(fm, fpDnLen, "length_mm", preset.Dn);
                if (famParams.TryGetValue("RuBIM_Width", out var fpW)) SetParamValue(fm, fpW, "length_mm", preset.L);
                if (famParams.TryGetValue("RuBIM_Height", out var fpH)) SetParamValue(fm, fpH, "length_mm", preset.H);
                if (famParams.TryGetValue("RuBIM_Depth", out var fpD)) SetParamValue(fm, fpD, "length_mm", preset.D);
                if (famParams.TryGetValue("RuBIM_InwardOffset_mm", out var fpInw)) SetParamValue(fm, fpInw, "length_mm", preset.Inw);
                if (famParams.TryGetValue("RuBIM_Thread", out var fpThr)) SetParamValue(fm, fpThr, "text", preset.Thread);
                if (famParams.TryGetValue("RuBIM_Kvs", out var fpKvs)) SetParamValue(fm, fpKvs, "text", preset.Kvs);
                if (famParams.TryGetValue("RuBIM_PN", out var fpPn)) SetParamValue(fm, fpPn, "text", preset.Pn);
            }
            catch (Exception ex)
            {
                warnings.Add($"Типоразмер {typeName}: {ex.Message}");
            }
        }

        // Оставляем активным типоразмер по умолчанию (DN20)
        var defType = fm.Types.Cast<FamilyType>().FirstOrDefault(t => t.Name.StartsWith("DN20", StringComparison.OrdinalIgnoreCase));
        if (defType != null) fm.CurrentType = defType;
    }

    private void Build2DDetailViews(
        Document famDoc,
        RubimComponentPackage pkg,
        RuBimOrientationMode mode,
        double pipeAxisYMm,
        double pipeAxisZMm,
        FamilyViews views,
        FamilyBuildResult result)
    {
        View? targetView = mode == RuBimOrientationMode.HorizontalPipePlan
            ? views.PlanView
            : views.FrontView ?? views.PlanView;

        if (targetView == null) return;

        double minCurveFeet = Math.Max(_app.ShortCurveTolerance * 1.1, RuBimCoords.Mm(RuBimCoords.SafeMinCurveMm));
        var dims = pkg.Geometry3D.DimensionsMm ?? pkg.Meta.DimensionsMm ?? new DimensionsMm();

        if (pkg.Detail2D != null)
        {
            var visFine = new FamilyElementVisibility(FamilyElementVisibilityType.ViewSpecific)
            {
                IsShownInCoarse = false,
                IsShownInMedium = false,
                IsShownInFine = true
            };
            result.CreatedDetailCurvesCount += DrawDetailSpec(
                famDoc, targetView, pkg.Detail2D, mode, dims, pipeAxisYMm, pipeAxisZMm, minCurveFeet, visFine, isUgo: false);
        }

        if (pkg.DetailUgo != null)
        {
            var visCoarse = new FamilyElementVisibility(FamilyElementVisibilityType.ViewSpecific)
            {
                IsShownInCoarse = true,
                IsShownInMedium = true,
                IsShownInFine = false
            };
            result.CreatedDetailCurvesCount += DrawDetailSpec(
                famDoc, targetView, pkg.DetailUgo, mode, dims, pipeAxisYMm, pipeAxisZMm, minCurveFeet, visCoarse, isUgo: true);
        }
    }

    private static int DrawDetailSpec(
        Document famDoc,
        View targetView,
        RevitDetail2DCurvesSpec spec,
        RuBimOrientationMode mode,
        DimensionsMm dims,
        double pipeAxisYMm,
        double pipeAxisZMm,
        double minCurveFeet,
        FamilyElementVisibility visibility,
        bool isUgo)
    {
        double vw = spec.ViewBox?.Width > 0 ? spec.ViewBox.Width : (isUgo ? 32.0 : dims.Width);
        double vh = spec.ViewBox?.Height > 0 ? spec.ViewBox.Height : (isUgo ? 32.0 : dims.Height);

        // Для УГО на 2D-видах масштабируем в габарит компонента либо 1:1 к viewBox в мм
        double scale = isUgo
            ? Math.Max(1.0, Math.Min(dims.Width / vw, dims.Height / vh) * 0.75)
            : 1.0;

        XYZ Map2D(double xSvg, double ySvg)
        {
            double xMm = (xSvg - vw * 0.5) * scale;
            double zMm = (ySvg - vh * 0.5) * scale;

            if (targetView is ViewPlan)
            {
                return new XYZ(
                    RuBimCoords.Mm(xMm),
                    RuBimCoords.Mm(-(zMm - (isUgo ? 0 : pipeAxisZMm))),
                    0);
            }

            return RuBimCoords.ToRevitPoint(xMm, dims.Depth + 0.5, zMm, mode, pipeAxisYMm, pipeAxisZMm);
        }

        int count = 0;
        XYZ viewNormal = targetView.ViewDirection.Normalize();
        (XYZ uAxis, XYZ vAxis) = BuildOrthonormalBasis(viewNormal);

        foreach (var pl in spec.Polylines)
        {
            if (pl.Points.Count < 2) continue;
            var pts = pl.Points
                .Where(p => p.Length >= 2)
                .Select(p => Map2D(p[0], p[1]))
                .ToList();

            int segCount = pl.Closed ? pts.Count : pts.Count - 1;
            for (int i = 0; i < segCount; i++)
            {
                XYZ a = pts[i];
                XYZ b = pts[(i + 1) % pts.Count];
                if (a.DistanceTo(b) < minCurveFeet) continue;

                try
                {
                    DetailCurve dc = famDoc.FamilyCreate.NewDetailCurve(targetView, Line.CreateBound(a, b));
                    dc.SetVisibility(visibility);
                    count++;
                }
                catch
                {
                    // Skip invalid curve on view plane
                }
            }
        }

        foreach (var circle in spec.Circles)
        {
            double rFt = RuBimCoords.Mm(circle.R * scale);
            if (rFt * 2.0 < minCurveFeet) continue;

            XYZ center = Map2D(circle.Cx, circle.Cy);
            Plane arcPlane = Plane.CreateByOriginAndBasis(center, uAxis, vAxis);
            try
            {
                DetailCurve dc1 = famDoc.FamilyCreate.NewDetailCurve(targetView, Arc.Create(arcPlane, rFt, 0, Math.PI));
                DetailCurve dc2 = famDoc.FamilyCreate.NewDetailCurve(targetView, Arc.Create(arcPlane, rFt, Math.PI, Math.PI * 2.0));
                dc1.SetVisibility(visibility);
                dc2.SetVisibility(visibility);
                count += 2;
            }
            catch
            {
                // Ignore tiny arc
            }
        }

        return count;
    }

    private void BuildMepConnectors(
        Document famDoc,
        RubimComponentPackage pkg,
        RuBimOrientationMode mode,
        double pipeAxisYMm,
        double pipeAxisZMm,
        List<GenericForm> createdSolids,
        List<GenericForm> hostPads,
        Dictionary<string, FamilyParameter> famParams,
        FamilyBuildResult result)
    {
        if (pkg.Connectors.Count == 0) return;
        famDoc.Regenerate();

        var geomOpts = new Options { ComputeReferences = true, DetailLevel = ViewDetailLevel.Fine };
        var candidateFaces = new List<PlanarFace>();

        foreach (var form in createdSolids)
        {
            GeometryElement? geom = form.get_Geometry(geomOpts);
            if (geom == null) continue;
            foreach (GeometryObject obj in geom)
            {
                if (obj is Solid solid)
                {
                    foreach (Face f in solid.Faces)
                    {
                        if (f is PlanarFace pf && pf.Reference != null)
                            candidateFaces.Add(pf);
                    }
                }
            }
        }

        foreach (var conn in pkg.Connectors)
        {
            if (conn.Pos3d == null) continue;

            XYZ pt = RuBimCoords.ToRevitPoint(
                conn.Pos3d.X, conn.Pos3d.Y, conn.Pos3d.Z, mode, pipeAxisYMm, pipeAxisZMm);
            XYZ outDir = conn.Pos3d.Direction != null
                ? RuBimCoords.ToRevitDirection(conn.Pos3d.Direction.Dx, conn.Pos3d.Direction.Dy, conn.Pos3d.Direction.Dz, mode)
                : XYZ.BasisZ;

            // Ищем готовую плоскую грань в пределах 2 мм с тем же направлением нормали
            double searchTol = RuBimCoords.Mm(2.0);
            PlanarFace? hostFace = candidateFaces
                .Where(pf => pf.FaceNormal.DotProduct(outDir) > 0.98)
                .OrderBy(pf =>
                {
                    double planeDist = Math.Abs((pt - pf.Origin).DotProduct(pf.FaceNormal));
                    return planeDist + pf.Origin.DistanceTo(pt) * 0.1;
                })
                .FirstOrDefault(pf => Math.Abs((pt - pf.Origin).DotProduct(pf.FaceNormal)) <= searchTol);

            if (hostFace == null)
            {
                hostFace = CreateInvisibleConnectorHostFace(famDoc, pt, outDir, hostPads);
            }

            if (hostFace == null)
            {
                result.Warnings.Add($"Не удалось создать опорную грань для коннектора {conn.Id}.");
                continue;
            }

            try
            {
                ConnectorElement revitConn;
                if (string.Equals(conn.ConnectorKind, "pipe", StringComparison.OrdinalIgnoreCase))
                {
                    PipeSystemType sysType = conn.Role switch
                    {
                        "pipe_hot_in" => PipeSystemType.HydronicSupply,
                        "pipe_cold_in" => PipeSystemType.HydronicReturn,
                        _ => PipeSystemType.OtherPipe
                    };

                    revitConn = ConnectorElement.CreatePipeConnector(famDoc, sysType, hostFace.Reference);

                    bool boundDiam = false;
                    if (famParams.TryGetValue("RuBIM_DN_Length", out var fpDnLen))
                    {
                        var pDiam = revitConn.get_Parameter(BuiltInParameter.CONNECTOR_DIAMETER);
                        if (pDiam != null && famDoc.FamilyManager.CanElementParameterBeAssociated(pDiam))
                        {
                            famDoc.FamilyManager.AssociateElementParameterToFamilyParameter(pDiam, fpDnLen);
                            boundDiam = true;
                        }
                    }

                    if (!boundDiam && conn.PipeDiameterDn.HasValue)
                    {
                        revitConn.Radius = RuBimCoords.Mm(conn.PipeDiameterDn.Value * 0.5);
                    }

                    revitConn.FlowDirection = conn.FlowDirection switch
                    {
                        "inlet" => FlowDirectionType.In,
                        "outlet" => FlowDirectionType.Out,
                        _ => FlowDirectionType.Bidirectional
                    };
                }
                else
                {
                    ElectricalSystemType elecType = conn.Role == "control"
                        ? ElectricalSystemType.Controls
                        : ElectricalSystemType.PowerCircuit;

                    revitConn = ConnectorElement.CreateElectricalConnector(famDoc, elecType, hostFace.Reference);
                }

                var descParam = revitConn.get_Parameter(BuiltInParameter.RBS_CONNECTOR_DESCRIPTION);
                if (descParam != null && !descParam.IsReadOnly)
                {
                    double inward = conn.InwardOffsetMm ?? 0.0;
                    descParam.Set(string.Format(
                        CultureInfo.InvariantCulture,
                        "{0}|{1}|role={2}|inwardMm={3:0.##}",
                        conn.Id, conn.Label, conn.Role, inward));
                }

                result.CreatedConnectorsCount++;
            }
            catch (Exception ex)
            {
                result.Warnings.Add($"Коннектор {conn.Id}: {ex.Message}");
            }
        }
    }

    private static PlanarFace? CreateInvisibleConnectorHostFace(
        Document famDoc,
        XYZ outerPoint,
        XYZ outDir,
        List<GenericForm> hostPads)
    {
        double padHalf = RuBimCoords.Mm(1.0); // 2x2x2 мм (больше лимита 0.8 мм)
        double padDepth = RuBimCoords.Mm(2.0);
        (XYZ u, XYZ v) = BuildOrthonormalBasis(outDir);

        XYZ baseCenter = outerPoint - outDir * padDepth;
        XYZ p0 = baseCenter - u * padHalf - v * padHalf;
        XYZ p1 = baseCenter + u * padHalf - v * padHalf;
        XYZ p2 = baseCenter + u * padHalf + v * padHalf;
        XYZ p3 = baseCenter - u * padHalf + v * padHalf;

        var loop = new CurveArray();
        loop.Append(Line.CreateBound(p0, p1));
        loop.Append(Line.CreateBound(p1, p2));
        loop.Append(Line.CreateBound(p2, p3));
        loop.Append(Line.CreateBound(p3, p0));

        var prof = new CurveArrArray();
        prof.Append(loop);

        SketchPlane sp = SketchPlane.Create(famDoc, Plane.CreateByNormalAndOrigin(outDir, baseCenter));
        Extrusion pad = famDoc.FamilyCreate.NewExtrusion(true, prof, sp, padDepth);

        Parameter? visParam = pad.get_Parameter(BuiltInParameter.IS_VISIBLE_PARAM);
        if (visParam != null && !visParam.IsReadOnly)
            visParam.Set(0);

        hostPads.Add(pad);
        famDoc.Regenerate();

        var geomOpts = new Options { ComputeReferences = true, IncludeNonVisibleObjects = true };
        GeometryElement? geom = pad.get_Geometry(geomOpts);
        if (geom == null) return null;

        foreach (GeometryObject obj in geom)
        {
            if (obj is Solid solid)
            {
                foreach (Face f in solid.Faces)
                {
                    if (f is PlanarFace pf && pf.Reference != null && pf.FaceNormal.DotProduct(outDir) > 0.98)
                        return pf;
                }
            }
        }
        return null;
    }

    private static (XYZ U, XYZ V) BuildOrthonormalBasis(XYZ normal)
    {
        XYZ n = normal.Normalize();
        XYZ fallback = Math.Abs(n.Z) < 0.9 ? XYZ.BasisZ : XYZ.BasisX;
        XYZ u = fallback.CrossProduct(n).Normalize();
        XYZ v = n.CrossProduct(u).Normalize();
        return (u, v);
    }
}
