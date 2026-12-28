using System.Text.Json.Serialization;

namespace RuBIM.RevitPlugin.Models;

public sealed class RubimManifest
{
    [JsonPropertyName("format")] public string? Format { get; set; }
    [JsonPropertyName("packageKind")] public string? PackageKind { get; set; }
    [JsonPropertyName("version")] public int Version { get; set; } = 1;
    [JsonPropertyName("exportedAt")] public string? ExportedAt { get; set; }
    [JsonPropertyName("sourceDatabase")] public string? SourceDatabase { get; set; }
    [JsonPropertyName("revitMinCurveLengthMm")] public double RevitMinCurveLengthMm { get; set; } = 0.85;
    [JsonPropertyName("component")] public RubimSingleComponentHeader? Component { get; set; }
    [JsonPropertyName("files")] public Dictionary<string, string>? Files { get; set; }
    [JsonPropertyName("revitSanitization")] public RevitSanitizationReport? RevitSanitization { get; set; }
    [JsonPropertyName("totalComponents")] public int TotalComponents { get; set; }
    [JsonPropertyName("components")] public List<RubimBundleItemHeader>? Components { get; set; }
}

public sealed class RubimSingleComponentHeader
{
    [JsonPropertyName("id")] public string Id { get; set; } = string.Empty;
    [JsonPropertyName("code")] public string Code { get; set; } = string.Empty;
    [JsonPropertyName("categoryPath")] public List<string> CategoryPath { get; set; } = [];
    [JsonPropertyName("domain")] public string Domain { get; set; } = "electrical";
    [JsonPropertyName("dimensionsMm")] public DimensionsMm? DimensionsMm { get; set; }
}

public sealed class RubimBundleItemHeader
{
    [JsonPropertyName("id")] public string Id { get; set; } = string.Empty;
    [JsonPropertyName("code")] public string Code { get; set; } = string.Empty;
    [JsonPropertyName("categoryPath")] public List<string> CategoryPath { get; set; } = [];
    [JsonPropertyName("folder")] public string Folder { get; set; } = string.Empty;
    [JsonPropertyName("revitSanitization")] public RevitSanitizationReport? RevitSanitization { get; set; }
}

public sealed class RevitSanitizationReport
{
    [JsonPropertyName("minCurveToleranceMm")] public double MinCurveToleranceMm { get; set; } = 0.85;
    [JsonPropertyName("originalNodesCount")] public int OriginalNodesCount { get; set; }
    [JsonPropertyName("revitNodesCount")] public int RevitNodesCount { get; set; }
    [JsonPropertyName("simplifiedLoopsCount")] public int SimplifiedLoopsCount { get; set; }
    [JsonPropertyName("mergedShortVerticesCount")] public int MergedShortVerticesCount { get; set; }
    [JsonPropertyName("droppedMicroHolesCount")] public int DroppedMicroHolesCount { get; set; }
    [JsonPropertyName("clampedDimensionsCount")] public int ClampedDimensionsCount { get; set; }
    [JsonPropertyName("droppedMicroNodesCount")] public int DroppedMicroNodesCount { get; set; }
    [JsonPropertyName("notes")] public List<string> Notes { get; set; } = [];
}

public sealed class DimensionsMm
{
    [JsonPropertyName("width")] public double Width { get; set; } = 36;
    [JsonPropertyName("height")] public double Height { get; set; } = 85;
    [JsonPropertyName("depth")] public double Depth { get; set; } = 67.5;
}

public sealed class ParametricValveSpec
{
    [JsonPropertyName("kind")] public string? Kind { get; set; }
    [JsonPropertyName("defaultDn")] public int DefaultDn { get; set; } = 20;
    [JsonPropertyName("defaultMixPosition")] public int DefaultMixPosition { get; set; } = 5;
    [JsonPropertyName("defaultPortMode")] public string? DefaultPortMode { get; set; }
    [JsonPropertyName("defaultHandleAngleDeg")] public double? DefaultHandleAngleDeg { get; set; }
    [JsonPropertyName("defaultInwardOffsetMm")] public double? DefaultInwardOffsetMm { get; set; }
    [JsonPropertyName("dnOptions")] public List<int>? DnOptions { get; set; }
}

public sealed class ParametricFrameSpec
{
    [JsonPropertyName("kind")] public string? Kind { get; set; }
    [JsonPropertyName("minPosts")] public int MinPosts { get; set; } = 1;
    [JsonPropertyName("maxPosts")] public int MaxPosts { get; set; } = 5;
    [JsonPropertyName("defaultPostsCount")] public int DefaultPostsCount { get; set; } = 3;
    [JsonPropertyName("defaultOrientation")] public string? DefaultOrientation { get; set; }
    [JsonPropertyName("defaultInstallationType")] public string? DefaultInstallationType { get; set; }
    [JsonPropertyName("defaultAlwaysDeepForSwitches")] public bool? DefaultAlwaysDeepForSwitches { get; set; }
    [JsonPropertyName("defaultBaseBackboxDepthMm")] public int? DefaultBaseBackboxDepthMm { get; set; }
    [JsonPropertyName("defaultColor")] public string? DefaultColor { get; set; }
    [JsonPropertyName("defaultModules")] public List<string>? DefaultModules { get; set; }
    [JsonPropertyName("defaultInwardOffsetMm")] public double? DefaultInwardOffsetMm { get; set; }
}

public sealed class ParametricFloorBoxSpec
{
    [JsonPropertyName("kind")] public string? Kind { get; set; }
    [JsonPropertyName("minBays")] public int MinBays { get; set; } = 1;
    [JsonPropertyName("maxBays")] public int MaxBays { get; set; } = 3;
    [JsonPropertyName("defaultBaysCount")] public int DefaultBaysCount { get; set; } = 2;
    [JsonPropertyName("defaultLidOpen")] public bool? DefaultLidOpen { get; set; }
    [JsonPropertyName("defaultFloorType")] public string? DefaultFloorType { get; set; }
    [JsonPropertyName("defaultFinish")] public string? DefaultFinish { get; set; }
    [JsonPropertyName("defaultSlots")] public List<string>? DefaultSlots { get; set; }
    [JsonPropertyName("defaultInwardOffsetMm")] public double? DefaultInwardOffsetMm { get; set; }
}

public sealed class ComponentMeta
{
    [JsonPropertyName("title")] public string? Title { get; set; }
    [JsonPropertyName("domain")] public string? Domain { get; set; }
    [JsonPropertyName("dinRail")] public bool? DinRail { get; set; }
    [JsonPropertyName("manufacturer")] public string? Manufacturer { get; set; }
    [JsonPropertyName("article")] public string? Article { get; set; }
    [JsonPropertyName("modules")] public double? Modules { get; set; }
    [JsonPropertyName("poles")] public string? Poles { get; set; }
    [JsonPropertyName("ratedCurrent")] public string? RatedCurrent { get; set; }
    [JsonPropertyName("voltage")] public string? Voltage { get; set; }
    [JsonPropertyName("breakingCapacity")] public string? BreakingCapacity { get; set; }
    [JsonPropertyName("finish")] public string? Finish { get; set; }
    [JsonPropertyName("dimensionsMm")] public DimensionsMm? DimensionsMm { get; set; }
    [JsonPropertyName("mounting")] public string? Mounting { get; set; }
    [JsonPropertyName("description")] public string? Description { get; set; }
    [JsonPropertyName("parametricSpec")] public ParametricValveSpec? ParametricSpec { get; set; }
    [JsonPropertyName("parametricFrameSpec")] public ParametricFrameSpec? ParametricFrameSpec { get; set; }
    [JsonPropertyName("parametricFloorBoxSpec")] public ParametricFloorBoxSpec? ParametricFloorBoxSpec { get; set; }
}

public sealed class Vec2Dir
{
    [JsonPropertyName("dx")] public double Dx { get; set; }
    [JsonPropertyName("dy")] public double Dy { get; set; }
}

public sealed class Vec3Dir
{
    [JsonPropertyName("dx")] public double Dx { get; set; }
    [JsonPropertyName("dy")] public double Dy { get; set; }
    [JsonPropertyName("dz")] public double Dz { get; set; }
}

public sealed class Connector2DPoint
{
    [JsonPropertyName("x")] public double X { get; set; }
    [JsonPropertyName("y")] public double Y { get; set; }
    [JsonPropertyName("side")] public string? Side { get; set; }
    [JsonPropertyName("direction")] public Vec2Dir? Direction { get; set; }
}

public sealed class Connector3DPoint
{
    [JsonPropertyName("x")] public double X { get; set; }
    [JsonPropertyName("y")] public double Y { get; set; }
    [JsonPropertyName("z")] public double Z { get; set; }
    [JsonPropertyName("side")] public string? Side { get; set; }
    [JsonPropertyName("direction")] public Vec3Dir? Direction { get; set; }
}

public sealed class ComponentConnector
{
    [JsonPropertyName("id")] public string Id { get; set; } = string.Empty;
    [JsonPropertyName("connectorKind")] public string? ConnectorKind { get; set; }
    [JsonPropertyName("label")] public string Label { get; set; } = string.Empty;
    [JsonPropertyName("terminalGroup")] public string? TerminalGroup { get; set; }
    [JsonPropertyName("role")] public string Role { get; set; } = "universal";
    [JsonPropertyName("clampType")] public string? ClampType { get; set; }
    [JsonPropertyName("wireSectionMinMm2")] public double? WireSectionMinMm2 { get; set; }
    [JsonPropertyName("wireSectionMaxMm2")] public double? WireSectionMaxMm2 { get; set; }
    [JsonPropertyName("torqueNm")] public double? TorqueNm { get; set; }
    [JsonPropertyName("defaultWireColor")] public string? DefaultWireColor { get; set; }
    [JsonPropertyName("pipeDiameterDn")] public double? PipeDiameterDn { get; set; }
    [JsonPropertyName("pipeThread")] public string? PipeThread { get; set; }
    [JsonPropertyName("flowDirection")] public string? FlowDirection { get; set; }
    [JsonPropertyName("medium")] public string? Medium { get; set; }
    [JsonPropertyName("inwardOffsetMm")] public double? InwardOffsetMm { get; set; }
    [JsonPropertyName("pos2d")] public Connector2DPoint? Pos2d { get; set; }
    [JsonPropertyName("pos3d")] public Connector3DPoint? Pos3d { get; set; }
}

public sealed class Material3DDef
{
    [JsonPropertyName("color")] public string Color { get; set; } = "#cbd5e1";
    [JsonPropertyName("roughness")] public double? Roughness { get; set; }
    [JsonPropertyName("metalness")] public double? Metalness { get; set; }
}

public sealed class ReferencePlanesSpec
{
    [JsonPropertyName("leftX")] public double LeftX { get; set; }
    [JsonPropertyName("centerX")] public double CenterX { get; set; }
    [JsonPropertyName("rightX")] public double RightX { get; set; }
    [JsonPropertyName("backY")] public double BackY { get; set; }
    [JsonPropertyName("frontY")] public double FrontY { get; set; }
    [JsonPropertyName("topZ")] public double TopZ { get; set; }
    [JsonPropertyName("centerZ")] public double CenterZ { get; set; }
    [JsonPropertyName("bottomZ")] public double BottomZ { get; set; }
}

public sealed class ParametricParameterDef
{
    [JsonPropertyName("name")] public string Name { get; set; } = string.Empty;
    [JsonPropertyName("label")] public string Label { get; set; } = string.Empty;
    [JsonPropertyName("valueType")] public string ValueType { get; set; } = "length_mm";
    [JsonPropertyName("defaultValue")] public object? DefaultValue { get; set; }
    [JsonPropertyName("isInstance")] public bool? IsInstance { get; set; }
    [JsonPropertyName("role")] public string Role { get; set; } = "part_dimension";
    [JsonPropertyName("linkedConnectorId")] public string? LinkedConnectorId { get; set; }
}

public sealed class ParametricGeometrySchema
{
    [JsonPropertyName("version")] public int Version { get; set; } = 1;
    [JsonPropertyName("referencePlanes")] public ReferencePlanesSpec? ReferencePlanes { get; set; }
    [JsonPropertyName("parameters")] public List<ParametricParameterDef> Parameters { get; set; } = [];
}

public sealed class NodeParamBinding
{
    [JsonPropertyName("detectedKind")] public string? DetectedKind { get; set; }
    [JsonPropertyName("confidence")] public double Confidence { get; set; }
    [JsonPropertyName("lockedPlanes")] public List<string>? LockedPlanes { get; set; }
    [JsonPropertyName("widthExpr")] public string? WidthExpr { get; set; }
    [JsonPropertyName("heightExpr")] public string? HeightExpr { get; set; }
    [JsonPropertyName("depthExpr")] public string? DepthExpr { get; set; }
    [JsonPropertyName("radiusExpr")] public string? RadiusExpr { get; set; }
    [JsonPropertyName("normalizedCenter")] public double[]? NormalizedCenter { get; set; }
    [JsonPropertyName("linkedConnectorId")] public string? LinkedConnectorId { get; set; }
}

public sealed class Primitive3DNodeDto
{
    [JsonPropertyName("type")] public string Type { get; set; } = string.Empty;
    [JsonPropertyName("name")] public string? Name { get; set; }
    [JsonPropertyName("material")] public string? Material { get; set; }

    // extrudeProfile
    [JsonPropertyName("extrudeAxis")] public string? ExtrudeAxis { get; set; }
    [JsonPropertyName("points")] public List<double[]>? Points { get; set; }
    [JsonPropertyName("holes")] public List<List<double[]>>? Holes { get; set; }
    [JsonPropertyName("widthMm")] public double? WidthMm { get; set; }
    [JsonPropertyName("bevelMm")] public double? BevelMm { get; set; }

    // box & faceLabel (box = 3 items, faceLabel = 2 items)
    [JsonPropertyName("sizeMm")] public double[]? SizeMm { get; set; }
    [JsonPropertyName("positionMm")] public double[]? PositionMm { get; set; }
    [JsonPropertyName("rotationDeg")] public double[]? RotationDeg { get; set; }

    // cylinder / cone / hex
    [JsonPropertyName("radiusTopMm")] public double? RadiusTopMm { get; set; }
    [JsonPropertyName("radiusBottomMm")] public double? RadiusBottomMm { get; set; }
    [JsonPropertyName("heightMm")] public double? HeightMm { get; set; }
    [JsonPropertyName("radialSegments")] public int? RadialSegments { get; set; }

    // faceLabel
    [JsonPropertyName("bgColor")] public string? BgColor { get; set; }
    [JsonPropertyName("accentColor")] public string? AccentColor { get; set; }
    [JsonPropertyName("title")] public string? Title { get; set; }
    [JsonPropertyName("subtitle")] public string? Subtitle { get; set; }
    [JsonPropertyName("badge")] public string? Badge { get; set; }

    [JsonPropertyName("paramBinding")] public NodeParamBinding? ParamBinding { get; set; }
}

public sealed class Geometry3DSpec
{
    [JsonPropertyName("version")] public int Version { get; set; } = 1;
    [JsonPropertyName("units")] public string Units { get; set; } = "mm";
    [JsonPropertyName("coordinateSystem")] public string? CoordinateSystem { get; set; }
    [JsonPropertyName("componentCode")] public string? ComponentCode { get; set; }
    [JsonPropertyName("dimensionsMm")] public DimensionsMm? DimensionsMm { get; set; }
    [JsonPropertyName("materials")] public Dictionary<string, Material3DDef> Materials { get; set; } = new();
    [JsonPropertyName("nodes")] public List<Primitive3DNodeDto> Nodes { get; set; } = [];
    [JsonPropertyName("parametricSchema")] public ParametricGeometrySchema? ParametricSchema { get; set; }
}

public sealed class DetailViewBoxDto
{
    [JsonPropertyName("width")] public double Width { get; set; }
    [JsonPropertyName("height")] public double Height { get; set; }
}

public sealed class DetailPolylineDto
{
    [JsonPropertyName("points")] public List<double[]> Points { get; set; } = [];
    [JsonPropertyName("closed")] public bool Closed { get; set; }
    [JsonPropertyName("stroke")] public string? Stroke { get; set; }
    [JsonPropertyName("fill")] public string? Fill { get; set; }
}

public sealed class DetailCircleDto
{
    [JsonPropertyName("cx")] public double Cx { get; set; }
    [JsonPropertyName("cy")] public double Cy { get; set; }
    [JsonPropertyName("r")] public double R { get; set; }
    [JsonPropertyName("stroke")] public string? Stroke { get; set; }
    [JsonPropertyName("fill")] public string? Fill { get; set; }
}

public sealed class DetailTextDto
{
    [JsonPropertyName("text")] public string Text { get; set; } = string.Empty;
    [JsonPropertyName("x")] public double X { get; set; }
    [JsonPropertyName("y")] public double Y { get; set; }
}

public sealed class RevitDetail2DCurvesSpec
{
    [JsonPropertyName("version")] public int Version { get; set; } = 1;
    [JsonPropertyName("units")] public string Units { get; set; } = "mm";
    [JsonPropertyName("minCurveToleranceMm")] public double MinCurveToleranceMm { get; set; } = 0.85;
    [JsonPropertyName("viewBox")] public DetailViewBoxDto? ViewBox { get; set; }
    [JsonPropertyName("polylines")] public List<DetailPolylineDto> Polylines { get; set; } = [];
    [JsonPropertyName("circles")] public List<DetailCircleDto> Circles { get; set; } = [];
    [JsonPropertyName("texts")] public List<DetailTextDto> Texts { get; set; } = [];
}

public sealed class RubimComponentPackage
{
    public string Id { get; set; } = string.Empty;
    public string Code { get; set; } = string.Empty;
    public List<string> CategoryPath { get; set; } = [];
    public ComponentMeta Meta { get; set; } = new();
    public List<ComponentConnector> Connectors { get; set; } = [];
    public Geometry3DSpec Geometry3D { get; set; } = new();
    public RevitDetail2DCurvesSpec? Detail2D { get; set; }
    public RevitDetail2DCurvesSpec? DetailUgo { get; set; }
    public RevitSanitizationReport? SanitizationReport { get; set; }
    public string? SharedParametersTxt { get; set; }
}

public sealed class RevitExtractedParameterDto
{
    [JsonPropertyName("name")] public string Name { get; set; } = string.Empty;
    [JsonPropertyName("valueType")] public string ValueType { get; set; } = "text";
    [JsonPropertyName("value")] public object? Value { get; set; }
    [JsonPropertyName("isInstance")] public bool IsInstance { get; set; }
}

public sealed class RevitExtractedExtrusionDto
{
    [JsonPropertyName("name")] public string? Name { get; set; }
    [JsonPropertyName("extrudeAxis")] public string ExtrudeAxis { get; set; } = "y";
    [JsonPropertyName("widthMm")] public double WidthMm { get; set; }
    [JsonPropertyName("positionMm")] public double[] PositionMm { get; set; } = [0, 0, 0];
    [JsonPropertyName("points")] public List<double[]> Points { get; set; } = [];
    [JsonPropertyName("holes")] public List<List<double[]>>? Holes { get; set; }
    [JsonPropertyName("materialName")] public string? MaterialName { get; set; }
    [JsonPropertyName("colorHex")] public string? ColorHex { get; set; }
}

public sealed class RevitExtractedMeshDto
{
    [JsonPropertyName("name")] public string Name { get; set; } = "Revit_Solid";
    [JsonPropertyName("colorHex")] public string ColorHex { get; set; } = "#cbd5e1";
    [JsonPropertyName("positionsMm")] public List<double> PositionsMm { get; set; } = [];
    [JsonPropertyName("indices")] public List<int> Indices { get; set; } = [];
}

public sealed class RevitReverseSyncItemDto
{
    [JsonPropertyName("componentId")] public string? ComponentId { get; set; }
    [JsonPropertyName("code")] public string Code { get; set; } = string.Empty;
    [JsonPropertyName("category")] public string? Category { get; set; }
    [JsonPropertyName("categoryPath")] public List<string>? CategoryPath { get; set; }
    [JsonPropertyName("domain")] public string Domain { get; set; } = "electrical";
    [JsonPropertyName("familyName")] public string? FamilyName { get; set; }
    [JsonPropertyName("revitCategory")] public string? RevitCategory { get; set; }
    [JsonPropertyName("activeTypeName")] public string? ActiveTypeName { get; set; }
    [JsonPropertyName("revitVersion")] public string? RevitVersion { get; set; }
    [JsonPropertyName("geometryPolicy")] public string GeometryPolicy { get; set; } = "auto";
    [JsonPropertyName("replaceConnectors")] public bool ReplaceConnectors { get; set; } = true;
    [JsonPropertyName("meta")] public ComponentMeta? Meta { get; set; }
    [JsonPropertyName("dimensionsMm")] public DimensionsMm? DimensionsMm { get; set; }
    [JsonPropertyName("parameters")] public List<RevitExtractedParameterDto> Parameters { get; set; } = [];
    [JsonPropertyName("connectors")] public List<ComponentConnector> Connectors { get; set; } = [];
    [JsonPropertyName("extrusions")] public List<RevitExtractedExtrusionDto> Extrusions { get; set; } = [];
    [JsonPropertyName("meshes")] public List<RevitExtractedMeshDto> Meshes { get; set; } = [];
}

public sealed class RevitReverseSyncRequestDto
{
    [JsonPropertyName("items")] public List<RevitReverseSyncItemDto> Items { get; set; } = [];
}

public sealed class RevitSyncItemResultDto
{
    [JsonPropertyName("componentId")] public string ComponentId { get; set; } = string.Empty;
    [JsonPropertyName("code")] public string Code { get; set; } = string.Empty;
    [JsonPropertyName("action")] public string Action { get; set; } = string.Empty;
    [JsonPropertyName("appliedGeometryMode")] public string AppliedGeometryMode { get; set; } = string.Empty;
    [JsonPropertyName("dimensionsMm")] public DimensionsMm? DimensionsMm { get; set; }
    [JsonPropertyName("connectorsCount")] public int ConnectorsCount { get; set; }
    [JsonPropertyName("nodesCount")] public int NodesCount { get; set; }
    [JsonPropertyName("changes")] public List<string> Changes { get; set; } = [];
    [JsonPropertyName("warnings")] public List<string> Warnings { get; set; } = [];
}

public sealed class RevitReverseSyncResponseDto
{
    [JsonPropertyName("ok")] public bool Ok { get; set; }
    [JsonPropertyName("syncedCount")] public int SyncedCount { get; set; }
    [JsonPropertyName("createdCount")] public int CreatedCount { get; set; }
    [JsonPropertyName("updatedCount")] public int UpdatedCount { get; set; }
    [JsonPropertyName("results")] public List<RevitSyncItemResultDto> Results { get; set; } = [];
    [JsonPropertyName("error")] public string? Error { get; set; }
}

