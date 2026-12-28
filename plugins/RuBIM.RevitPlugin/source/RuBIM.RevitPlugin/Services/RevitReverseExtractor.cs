using System.Globalization;
using System.Text.RegularExpressions;
using Autodesk.Revit.DB;
using Autodesk.Revit.DB.Electrical;
using Autodesk.Revit.DB.Plumbing;
using RuBIM.RevitPlugin.Models;

namespace RuBIM.RevitPlugin.Services;

public sealed class ProjectFamilyCandidate
{
    public string FamilyId { get; set; } = string.Empty;
    public Family Family { get; set; } = null!;
    public string Name { get; set; } = string.Empty;
    public string CategoryName { get; set; } = string.Empty;
    public string Domain { get; set; } = "electrical";
    public int InstancesInProject { get; set; }
    public bool IsInCurrentSelection { get; set; }
    public string ActiveTypeName { get; set; } = string.Empty;
}

public static class RevitReverseExtractor
{
    private static readonly int[] StandardDnList = [10, 15, 20, 25, 32, 40, 50, 65, 80, 100, 125, 150];

    public static List<ProjectFamilyCandidate> ListProjectFamilies(
        Document doc,
        ICollection<ElementId>? selectedIds = null)
    {
        if (doc.IsFamilyDocument) return [];

        var selectedSet = selectedIds != null ? new HashSet<ElementId>(selectedIds) : [];
        var selectedFamilies = new HashSet<ElementId>();
        var instanceCounts = new Dictionary<ElementId, int>();
        var activeTypeByFam = new Dictionary<ElementId, string>();

        var instances = new FilteredElementCollector(doc)
            .OfClass(typeof(FamilyInstance))
            .Cast<FamilyInstance>()
            .ToList();

        foreach (var fi in instances)
        {
            var fam = fi.Symbol?.Family;
            if (fam == null) continue;
            if (selectedSet.Contains(fi.Id)) selectedFamilies.Add(fam.Id);

            instanceCounts[fam.Id] = instanceCounts.TryGetValue(fam.Id, out int cnt) ? cnt + 1 : 1;
            if (!activeTypeByFam.ContainsKey(fam.Id) && fi.Symbol != null)
                activeTypeByFam[fam.Id] = fi.Symbol.Name;
        }

        var candidates = new List<ProjectFamilyCandidate>();
        var families = new FilteredElementCollector(doc)
            .OfClass(typeof(Family))
            .Cast<Family>()
            .Where(f => f.IsEditable && !f.IsInPlace)
            .ToList();

        foreach (var fam in families)
        {
            var cat = fam.FamilyCategory;
            if (cat == null || cat.CategoryType != CategoryType.Model) continue;

            // Пропускаем стандартные аннотации/профили/архитектуру без MEP-интереса, если не выделены явно
            bool isSel = selectedFamilies.Contains(fam.Id);
            bool isMepOrElec = IsMepOrEquipmentCategory(cat);
            if (!isSel && !isMepOrElec) continue;

            string domain = InferDomainFromCategory(cat);
            int count = instanceCounts.TryGetValue(fam.Id, out int c) ? c : 0;
            string typeName = activeTypeByFam.TryGetValue(fam.Id, out var tn) ? tn : string.Empty;

            candidates.Add(new ProjectFamilyCandidate
            {
                FamilyId = fam.UniqueId,
                Family = fam,
                Name = fam.Name,
                CategoryName = cat.Name,
                Domain = domain,
                InstancesInProject = count,
                IsInCurrentSelection = isSel,
                ActiveTypeName = typeName
            });
        }

        return candidates
            .OrderByDescending(c => c.IsInCurrentSelection)
            .ThenByDescending(c => c.InstancesInProject)
            .ThenBy(c => c.Name, StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    public static RevitReverseSyncItemDto ExtractFromProjectFamily(
        Document projectDoc,
        Family family,
        string geometryPolicy = "auto",
        string? codeOverride = null,
        string? categoryOverride = null,
        string? domainOverride = null,
        string? activeTypeName = null)
    {
        if (!family.IsEditable)
            throw new InvalidOperationException($"Семейство \"{family.Name}\" недоступно для редактирования (in-place или системное).");

        Document famDoc = projectDoc.EditFamily(family);
        try
        {
            return ExtractFromFamilyDocument(
                famDoc,
                projectDoc.Application.VersionNumber,
                geometryPolicy,
                codeOverride,
                categoryOverride,
                domainOverride,
                activeTypeName);
        }
        finally
        {
            famDoc.Close(false);
        }
    }

    public static RevitReverseSyncItemDto ExtractFromFamilyDocument(
        Document famDoc,
        string revitVersion = "",
        string geometryPolicy = "auto",
        string? codeOverride = null,
        string? categoryOverride = null,
        string? domainOverride = null,
        string? preferredTypeName = null)
    {
        if (!famDoc.IsFamilyDocument)
            throw new InvalidOperationException("Документ не является редактором семейства (.rfa).");

        var fm = famDoc.FamilyManager;
        if (!string.IsNullOrWhiteSpace(preferredTypeName) && fm != null)
        {
            var matchedType = fm.Types.Cast<FamilyType>()
                .FirstOrDefault(t => t.Name.Equals(preferredTypeName, StringComparison.OrdinalIgnoreCase));
            if (matchedType != null)
            {
                try { fm.CurrentType = matchedType; } catch { }
            }
        }

        string familyName = famDoc.OwnerFamily?.Name ?? System.IO.Path.GetFileNameWithoutExtension(famDoc.Title);
        var famCategory = famDoc.OwnerFamily?.FamilyCategory;
        string revitCatName = famCategory?.Name ?? string.Empty;

        var extractedParams = ReadFamilyParameters(fm);
        string? paramCode = FindStringParam(extractedParams, "RuBIM_Code");
        string? paramDomain = FindStringParam(extractedParams, "RuBIM_Domain");
        string? paramTitle = FindStringParam(extractedParams, "RuBIM_Title");
        string? paramMfg = FindStringParam(extractedParams, "RuBIM_Manufacturer");
        string? paramArticle = FindStringParam(extractedParams, "RuBIM_Article");
        string? paramPoles = FindStringParam(extractedParams, "RuBIM_Poles");
        string? paramRated = FindStringParam(extractedParams, "RuBIM_RatedCurrent");
        string? paramVoltage = FindStringParam(extractedParams, "RuBIM_Voltage");
        string? paramBreaking = FindStringParam(extractedParams, "RuBIM_BreakingCapacity");
        string? paramThread = FindStringParam(extractedParams, "RuBIM_Thread");

        double? paramW = FindNumParam(extractedParams, "RuBIM_Width");
        double? paramH = FindNumParam(extractedParams, "RuBIM_Height");
        double? paramD = FindNumParam(extractedParams, "RuBIM_Depth");
        double? paramInward = FindNumParam(extractedParams, "RuBIM_InwardOffset_mm");
        double? paramModules = FindNumParam(extractedParams, "RuBIM_Modules");
        double? paramDn = FindNumParam(extractedParams, "RuBIM_DN");
        bool? paramDinRail = FindBoolParam(extractedParams, "RuBIM_DIN_Rail");

        string domain = !string.IsNullOrWhiteSpace(domainOverride)
            ? domainOverride!
            : !string.IsNullOrWhiteSpace(paramDomain)
            ? paramDomain!
            : InferDomainFromCategory(famCategory);

        var mode = string.Equals(domain, "hydraulic", StringComparison.OrdinalIgnoreCase)
            ? RuBimOrientationMode.HorizontalPipePlan
            : RuBimOrientationMode.VerticalDinOrWall;

        string code = !string.IsNullOrWhiteSpace(codeOverride)
            ? codeOverride!.Trim()
            : !string.IsNullOrWhiteSpace(paramCode)
            ? paramCode!
            : RuBimCoords.SanitizeRevitIdentifier(familyName, "REVIT_FAMILY");

        var meshes = ExtractSolidMeshes(famDoc, mode);
        var extrusions = ExtractExtrusions(famDoc, mode);
        var connectors = ExtractConnectors(famDoc, mode, domain, paramInward ?? (domain == "hydraulic" ? 13.5 : 10.0), paramThread, paramDn);

        // Вычисляем реальный габарит по геометрии в миллиметрах (fallback -> параметры)
        var meshBounds = ComputeMeshBounds(meshes);
        double geomW = meshBounds.HasBounds ? Math.Round(meshBounds.MaxX - meshBounds.MinX, 2) : 0;
        double geomD = meshBounds.HasBounds ? Math.Round(meshBounds.MaxY - meshBounds.MinY, 2) : 0;
        double geomH = meshBounds.HasBounds ? Math.Round(meshBounds.MaxZ - meshBounds.MinZ, 2) : 0;

        var dims = new DimensionsMm
        {
            Width = Math.Max(1.0, geomW > 0.5 ? geomW : (paramW ?? 36.0)),
            Height = Math.Max(1.0, geomH > 0.5 ? geomH : (paramH ?? 85.0)),
            Depth = Math.Max(1.0, geomD > 0.5 ? geomD : (paramD ?? 67.5))
        };

        var meta = new ComponentMeta
        {
            Title = !string.IsNullOrWhiteSpace(paramTitle) ? paramTitle : familyName,
            Domain = domain,
            DinRail = paramDinRail ?? (domain == "electrical"),
            Manufacturer = !string.IsNullOrWhiteSpace(paramMfg) ? paramMfg : "Autodesk Revit",
            Article = !string.IsNullOrWhiteSpace(paramArticle) ? paramArticle : code,
            Modules = paramModules.HasValue ? Math.Round(paramModules.Value) : null,
            Poles = paramPoles,
            RatedCurrent = paramRated,
            Voltage = paramVoltage,
            BreakingCapacity = paramBreaking,
            DimensionsMm = dims
        };

        List<string>? catPath = !string.IsNullOrWhiteSpace(categoryOverride)
            ? categoryOverride!.Split(['/', '\\'], StringSplitOptions.RemoveEmptyEntries).Select(s => s.Trim()).ToList()
            : null;

        return new RevitReverseSyncItemDto
        {
            Code = code,
            CategoryPath = catPath is { Count: > 0 } ? catPath : null,
            Domain = domain,
            FamilyName = familyName,
            RevitCategory = revitCatName,
            ActiveTypeName = fm?.CurrentType?.Name,
            RevitVersion = revitVersion,
            GeometryPolicy = geometryPolicy,
            ReplaceConnectors = true,
            Meta = meta,
            DimensionsMm = dims,
            Parameters = extractedParams,
            Connectors = connectors,
            Extrusions = extrusions,
            Meshes = meshes
        };
    }

    private static bool IsMepOrEquipmentCategory(Category cat)
    {
        ElementId id = cat.Id;
        return id == new ElementId(BuiltInCategory.OST_ElectricalEquipment)
               || id == new ElementId(BuiltInCategory.OST_ElectricalFixtures)
               || id == new ElementId(BuiltInCategory.OST_LightingFixtures)
               || id == new ElementId(BuiltInCategory.OST_LightingDevices)
               || id == new ElementId(BuiltInCategory.OST_CommunicationDevices)
               || id == new ElementId(BuiltInCategory.OST_FireAlarmDevices)
               || id == new ElementId(BuiltInCategory.OST_DataDevices)
               || id == new ElementId(BuiltInCategory.OST_PipeAccessory)
               || id == new ElementId(BuiltInCategory.OST_PipeFitting)
               || id == new ElementId(BuiltInCategory.OST_PlumbingFixtures)
               || id == new ElementId(BuiltInCategory.OST_MechanicalEquipment)
               || id == new ElementId(BuiltInCategory.OST_GenericModel);
    }

    private static string InferDomainFromCategory(Category? cat)
    {
        if (cat == null) return "electrical";
        ElementId id = cat.Id;
        if (id == new ElementId(BuiltInCategory.OST_PipeAccessory)
            || id == new ElementId(BuiltInCategory.OST_PipeFitting)
            || id == new ElementId(BuiltInCategory.OST_PlumbingFixtures))
        {
            return "hydraulic";
        }

        string lower = cat.Name.ToLowerInvariant();
        if (lower.Contains("pipe") || lower.Contains("арматур") || lower.Contains("труб") || lower.Contains("сантех"))
            return "hydraulic";

        return "electrical";
    }

    private static List<RevitExtractedParameterDto> ReadFamilyParameters(FamilyManager? fm)
    {
        var list = new List<RevitExtractedParameterDto>();
        if (fm == null) return list;

        var activeType = fm.CurrentType ?? fm.Types.Cast<FamilyType>().FirstOrDefault();
        if (activeType == null) return list;

        foreach (FamilyParameter fp in fm.Parameters)
        {
            string name = fp.Definition?.Name ?? string.Empty;
            if (string.IsNullOrWhiteSpace(name)) continue;

            try
            {
                ForgeTypeId dt = fp.Definition!.GetDataType();
                string valType;
                object? val = null;

                if (dt == SpecTypeId.Length)
                {
                    valType = "length_mm";
                    double? ft = activeType.AsDouble(fp);
                    if (ft.HasValue) val = Math.Round(RuBimCoords.ToMm(ft.Value), 2);
                }
                else if (dt == SpecTypeId.Angle)
                {
                    valType = "angle_deg";
                    double? rad = activeType.AsDouble(fp);
                    if (rad.HasValue) val = Math.Round(rad.Value * 180.0 / Math.PI, 2);
                }
                else if (dt == SpecTypeId.Int.Integer)
                {
                    valType = "integer";
                    val = activeType.AsInteger(fp);
                }
                else if (dt == SpecTypeId.Boolean.YesNo)
                {
                    valType = "boolean";
                    int? bv = activeType.AsInteger(fp);
                    if (bv.HasValue) val = bv.Value != 0;
                }
                else
                {
                    valType = "text";
                    val = activeType.AsString(fp) ?? activeType.AsValueString(fp);
                }

                if (val == null) continue;
                list.Add(new RevitExtractedParameterDto
                {
                    Name = name,
                    ValueType = valType,
                    Value = val,
                    IsInstance = fp.IsInstance
                });
            }
            catch
            {
                // Skip built-in or unreadable formula parameter
            }
        }

        return list;
    }

    private static List<RevitExtractedExtrusionDto> ExtractExtrusions(Document famDoc, RuBimOrientationMode mode)
    {
        var result = new List<RevitExtractedExtrusionDto>();
        var extrusions = new FilteredElementCollector(famDoc)
            .OfClass(typeof(Extrusion))
            .Cast<Extrusion>()
            .Where(e => e.IsSolid)
            .ToList();

        foreach (var ext in extrusions)
        {
            try
            {
                Parameter? vis = ext.get_Parameter(BuiltInParameter.IS_VISIBLE_PARAM);
                if (vis != null && vis.AsInteger() == 0) continue;

                var sketch = ext.Sketch;
                var plane = sketch?.SketchPlane?.GetPlane();
                var profile = sketch?.Profile;
                if (plane == null || profile == null || profile.Size == 0) continue;

                XYZ normal = plane.Normal.Normalize();
                var (ndx, ndy, ndz) = RuBimCoords.FromRevitDirection(normal, mode);

                string axis = Math.Abs(ndx) >= Math.Abs(ndy) && Math.Abs(ndx) >= Math.Abs(ndz)
                    ? "x"
                    : Math.Abs(ndz) >= Math.Abs(ndx) && Math.Abs(ndz) >= Math.Abs(ndy)
                    ? "z"
                    : "y";

                double midOffsetFt = (ext.StartOffset + ext.EndOffset) * 0.5;
                double depthMm = Math.Round(Math.Abs(RuBimCoords.ToMm(ext.EndOffset - ext.StartOffset)), 2);
                if (depthMm < 0.85) continue;

                XYZ midOrigin = plane.Origin + normal * midOffsetFt;
                var (ox, oy, oz) = RuBimCoords.FromRevitPoint(midOrigin, mode);

                var loops2d = new List<List<double[]>>();
                foreach (CurveArray arr in profile)
                {
                    var pts2d = new List<double[]>();
                    foreach (Curve curve in arr)
                    {
                        IList<XYZ> tess = curve.Tessellate();
                        for (int i = 0; i < tess.Count - 1; i++)
                        {
                            XYZ ptOnMid = tess[i] + normal * midOffsetFt;
                            var (px, py, pz) = RuBimCoords.FromRevitPoint(ptOnMid, mode);
                            double[] uv = axis switch
                            {
                                "x" => [Math.Round(pz - oz, 2), Math.Round(py - oy, 2)],
                                "z" => [Math.Round(px - ox, 2), Math.Round(py - oy, 2)],
                                _ => [Math.Round(px - ox, 2), Math.Round(pz - oz, 2)]
                            };
                            if (pts2d.Count == 0 ||
                                MathExt.hypot2(pts2d[^1][0] - uv[0], pts2d[^1][1] - uv[1]) > 0.15)
                            {
                                pts2d.Add(uv);
                            }
                        }
                    }
                    if (pts2d.Count >= 3) loops2d.Add(pts2d);
                }

                if (loops2d.Count == 0) continue;

                string colorHex = "#cbd5e1";
                string? matName = null;
                var matParam = ext.get_Parameter(BuiltInParameter.MATERIAL_ID_PARAM);
                if (matParam != null && matParam.AsElementId() != ElementId.InvalidElementId)
                {
                    if (famDoc.GetElement(matParam.AsElementId()) is Material mat)
                    {
                        matName = mat.Name;
                        colorHex = ColorToHex(mat.Color);
                    }
                }

                result.Add(new RevitExtractedExtrusionDto
                {
                    Name = ext.Name,
                    ExtrudeAxis = axis,
                    WidthMm = depthMm,
                    PositionMm = [ox, oy, oz],
                    Points = loops2d[0],
                    Holes = loops2d.Count > 1 ? loops2d.Skip(1).ToList() : null,
                    MaterialName = matName,
                    ColorHex = colorHex
                });
            }
            catch
            {
                // Skip complex sketch extrusion; mesh extraction still captures its 3D solid
            }
        }

        return result;
    }

    private static List<RevitExtractedMeshDto> ExtractSolidMeshes(Document famDoc, RuBimOrientationMode mode)
    {
        var groupedByColor = new Dictionary<string, (List<double> Pos, List<int> Idx)>(StringComparer.OrdinalIgnoreCase);
        var opts = new Options
        {
            DetailLevel = ViewDetailLevel.Medium,
            ComputeReferences = false,
            IncludeNonVisibleObjects = false
        };

        var forms = new FilteredElementCollector(famDoc)
            .OfClass(typeof(GenericForm))
            .Cast<GenericForm>()
            .ToList();

        foreach (var form in forms)
        {
            if (!form.IsSolid) continue;
            Parameter? vis = form.get_Parameter(BuiltInParameter.IS_VISIBLE_PARAM);
            if (vis != null && vis.AsInteger() == 0) continue;

            GeometryElement? geom = form.get_Geometry(opts);
            if (geom == null) continue;
            AppendGeometryElement(famDoc, geom, Transform.Identity, mode, groupedByColor);
        }

        // Если в семействе только вложенные FamilyInstance (без top-level GenericForm)
        if (groupedByColor.Count == 0)
        {
            var nested = new FilteredElementCollector(famDoc)
                .OfClass(typeof(FamilyInstance))
                .Cast<FamilyInstance>()
                .ToList();
            foreach (var fi in nested)
            {
                GeometryElement? geom = fi.get_Geometry(opts);
                if (geom != null)
                    AppendGeometryElement(famDoc, geom, Transform.Identity, mode, groupedByColor);
            }
        }

        var list = new List<RevitExtractedMeshDto>();
        int idx = 1;
        foreach (var kv in groupedByColor)
        {
            if (kv.Value.Idx.Count < 3) continue;
            list.Add(new RevitExtractedMeshDto
            {
                Name = $"Revit_Part_{idx++}",
                ColorHex = kv.Key,
                PositionsMm = kv.Value.Pos,
                Indices = kv.Value.Idx
            });
        }

        return list;
    }

    private static void AppendGeometryElement(
        Document doc,
        GeometryElement geom,
        Transform tr,
        RuBimOrientationMode mode,
        Dictionary<string, (List<double> Pos, List<int> Idx)> buckets)
    {
        foreach (GeometryObject obj in geom)
        {
            if (obj is Solid solid)
            {
                if (solid.Volume <= 1e-11 || solid.Faces.Size == 0) continue;
                foreach (Face face in solid.Faces)
                {
                    Mesh? mesh = face.Triangulate(0.45);
                    if (mesh == null || mesh.NumTriangles == 0) continue;

                    string colorHex = "#cbd5e1";
                    if (face.MaterialElementId != ElementId.InvalidElementId &&
                        doc.GetElement(face.MaterialElementId) is Material mat)
                    {
                        colorHex = ColorToHex(mat.Color);
                    }

                    if (!buckets.TryGetValue(colorHex, out var bucket))
                    {
                        bucket = ([], []);
                        buckets[colorHex] = bucket;
                    }

                    int baseVert = bucket.Pos.Count / 3;
                    for (int vi = 0; vi < mesh.Vertices.Count; vi++)
                    {
                        XYZ wpt = tr.OfPoint(mesh.Vertices[vi]);
                        var (xMm, yMm, zMm) = RuBimCoords.FromRevitPoint(wpt, mode);
                        bucket.Pos.Add(xMm);
                        bucket.Pos.Add(yMm);
                        bucket.Pos.Add(zMm);
                    }

                    for (int ti = 0; ti < mesh.NumTriangles; ti++)
                    {
                        MeshTriangle tri = mesh.get_Triangle(ti);
                        bucket.Idx.Add(baseVert + (int)tri.get_Index(0));
                        bucket.Idx.Add(baseVert + (int)tri.get_Index(1));
                        bucket.Idx.Add(baseVert + (int)tri.get_Index(2));
                    }
                }
            }
            else if (obj is GeometryInstance gi)
            {
                GeometryElement? sub = gi.GetSymbolGeometry();
                if (sub != null)
                    AppendGeometryElement(doc, sub, tr.Multiply(gi.Transform), mode, buckets);
            }
        }
    }

    private static List<ComponentConnector> ExtractConnectors(
        Document famDoc,
        RuBimOrientationMode mode,
        string domain,
        double fallbackInwardMm,
        string? defaultThread,
        double? defaultDn)
    {
        var list = new List<ComponentConnector>();
        var elems = new FilteredElementCollector(famDoc)
            .OfClass(typeof(ConnectorElement))
            .Cast<ConnectorElement>()
            .ToList();

        int idx = 0;
        foreach (var ce in elems)
        {
            idx++;
            XYZ origin = ce.Origin;
            XYZ normal = ce.CoordinateSystem.BasisZ;
            var (xMm, yMm, zMm) = RuBimCoords.FromRevitPoint(origin, mode);
            var (dx, dy, dz) = RuBimCoords.FromRevitDirection(normal, mode);

            bool isPipe = ce.Domain == Autodesk.Revit.DB.Domain.DomainPiping
                          || (ce.Domain != Autodesk.Revit.DB.Domain.DomainElectrical && domain == "hydraulic");

            string rawDesc = ce.get_Parameter(BuiltInParameter.RBS_CONNECTOR_DESCRIPTION)?.AsString() ?? string.Empty;
            var (descId, descLabel, descRole, descInward) = ParseConnectorDescription(rawDesc);

            string id = !string.IsNullOrWhiteSpace(descId) ? descId! : $"REVIT_{idx}";
            string label = !string.IsNullOrWhiteSpace(descLabel) ? descLabel! : id;
            double inward = descInward ?? fallbackInwardMm;

            int? pipeDn = null;
            string? flowDir = null;
            string role = descRole ?? (isPipe ? "pipe_supply" : "power_in");

            if (isPipe)
            {
                try
                {
                    double diamMm = RuBimCoords.ToMm(ce.Radius * 2.0);
                    pipeDn = diamMm > 1.0 ? SnapStandardDn(diamMm) : (defaultDn.HasValue ? (int)Math.Round(defaultDn.Value) : 20);
                }
                catch
                {
                    pipeDn = defaultDn.HasValue ? (int)Math.Round(defaultDn.Value) : 20;
                }

                try
                {
                    flowDir = ce.FlowDirection switch
                    {
                        FlowDirectionType.In => "inlet",
                        FlowDirectionType.Out => "outlet",
                        _ => "bidirectional"
                    };
                }
                catch
                {
                    flowDir = "bidirectional";
                }

                if (string.IsNullOrWhiteSpace(descRole))
                {
                    role = ce.SystemClassification switch
                    {
                        MEPSystemClassification.SupplyHydronic => "pipe_hot_in",
                        MEPSystemClassification.ReturnHydronic => "pipe_cold_in",
                        _ => flowDir == "outlet" ? "pipe_mix_out" : "pipe_supply"
                    };
                }
            }
            else if (string.IsNullOrWhiteSpace(descRole))
            {
                role = ce.SystemClassification == MEPSystemClassification.Controls
                    ? "control"
                    : idx % 2 == 1 ? "power_in" : "power_out";
            }

            string side3d = RuBimCoords.InferSide3D(dx, dy, dz);
            string side2d = RuBimCoords.InferSide2D(dx, dz);

            list.Add(new ComponentConnector
            {
                Id = id,
                ConnectorKind = isPipe ? "pipe" : "electrical",
                Label = label,
                Role = role,
                ClampType = isPipe ? "thread_female" : "screw",
                PipeDiameterDn = pipeDn,
                PipeThread = isPipe ? defaultThread : null,
                FlowDirection = flowDir,
                InwardOffsetMm = Math.Round(inward, 2),
                Pos3d = new Connector3DPoint
                {
                    X = xMm,
                    Y = yMm,
                    Z = zMm,
                    Side = side3d,
                    Direction = new Vec3Dir { Dx = dx, Dy = dy, Dz = dz }
                },
                Pos2d = new Connector2DPoint
                {
                    X = 0,
                    Y = 0,
                    Side = side2d,
                    Direction = new Vec2Dir { Dx = dx, Dy = dz }
                }
            });
        }

        return list;
    }

    private static (string? Id, string? Label, string? Role, double? InwardMm) ParseConnectorDescription(string desc)
    {
        if (string.IsNullOrWhiteSpace(desc)) return (null, null, null, null);
        string[] parts = desc.Split('|');
        string? id = parts.Length >= 1 && !string.IsNullOrWhiteSpace(parts[0]) ? parts[0].Trim() : null;
        string? label = parts.Length >= 2 && !string.IsNullOrWhiteSpace(parts[1]) ? parts[1].Trim() : null;
        string? role = null;
        double? inward = null;

        var roleMatch = Regex.Match(desc, @"role=([a-zA-Z0-9_]+)");
        if (roleMatch.Success) role = roleMatch.Groups[1].Value;

        var inwMatch = Regex.Match(desc, @"inwardMm=([-+]?\d+(?:\.\d+)?)");
        if (inwMatch.Success &&
            double.TryParse(inwMatch.Groups[1].Value, NumberStyles.Any, CultureInfo.InvariantCulture, out double parsedInw))
        {
            inward = parsedInw;
        }

        return (id, label, role, inward);
    }

    private static int SnapStandardDn(double mm)
    {
        int best = (int)Math.Round(mm);
        double bestDiff = 3.0;
        foreach (int std in StandardDnList)
        {
            double diff = Math.Abs(std - mm);
            if (diff < bestDiff)
            {
                bestDiff = diff;
                best = std;
            }
        }
        return best;
    }

    private static string ColorToHex(Color? color)
    {
        if (color == null || !color.IsValid) return "#cbd5e1";
        return $"#{color.Red:X2}{color.Green:X2}{color.Blue:X2}";
    }

    private static (bool HasBounds, double MinX, double MaxX, double MinY, double MaxY, double MinZ, double MaxZ) ComputeMeshBounds(
        List<RevitExtractedMeshDto> meshes)
    {
        double minX = double.PositiveInfinity, maxX = double.NegativeInfinity;
        double minY = double.PositiveInfinity, maxY = double.NegativeInfinity;
        double minZ = double.PositiveInfinity, maxZ = double.NegativeInfinity;

        foreach (var m in meshes)
        {
            for (int i = 0; i + 2 < m.PositionsMm.Count; i += 3)
            {
                double x = m.PositionsMm[i];
                double y = m.PositionsMm[i + 1];
                double z = m.PositionsMm[i + 2];
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
                if (z < minZ) minZ = z;
                if (z > maxZ) maxZ = z;
            }
        }

        bool has = !double.IsInfinity(minX) && !double.IsInfinity(maxX);
        return (has, minX, maxX, minY, maxY, minZ, maxZ);
    }

    private static string? FindStringParam(List<RevitExtractedParameterDto> list, string name)
    {
        var p = list.FirstOrDefault(x => x.Name.Equals(name, StringComparison.OrdinalIgnoreCase));
        return p?.Value?.ToString();
    }

    private static double? FindNumParam(List<RevitExtractedParameterDto> list, string name)
    {
        var p = list.FirstOrDefault(x => x.Name.Equals(name, StringComparison.OrdinalIgnoreCase));
        if (p?.Value == null) return null;
        return double.TryParse(Convert.ToString(p.Value, CultureInfo.InvariantCulture), NumberStyles.Any, CultureInfo.InvariantCulture, out double d)
            ? d
            : null;
    }

    private static bool? FindBoolParam(List<RevitExtractedParameterDto> list, string name)
    {
        var p = list.FirstOrDefault(x => x.Name.Equals(name, StringComparison.OrdinalIgnoreCase));
        if (p?.Value is bool b) return b;
        return null;
    }
}

internal static class MathExt
{
    public static double hypot2(double dx, double dy) => Math.Sqrt(dx * dx + dy * dy);
}
