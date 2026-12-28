using System.IO;
using System.IO.Compression;
using System.Text.Json;
using RuBIM.RevitPlugin.Models;

namespace RuBIM.RevitPlugin.Services;

public static class RubimPackageReader
{
    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        PropertyNameCaseInsensitive = true,
        ReadCommentHandling = JsonCommentHandling.Skip,
        AllowTrailingCommas = true
    };

    public static List<RubimComponentPackage> ReadArchive(string rubimFilePath)
    {
        using var fs = File.OpenRead(rubimFilePath);
        return ReadArchive(fs);
    }

    public static List<RubimComponentPackage> ReadArchive(byte[] bytes)
    {
        using var ms = new MemoryStream(bytes);
        return ReadArchive(ms);
    }

    public static List<RubimComponentPackage> ReadArchive(Stream stream)
    {
        using var zip = new ZipArchive(stream, ZipArchiveMode.Read, leaveOpen: true);

        var manifest = ReadEntryJson<RubimManifest>(zip, "manifest.json");
        string? rootSharedParams = ReadEntryText(zip, "revit/RuBIM_SharedParameters.txt");
        var result = new List<RubimComponentPackage>();

        if (manifest?.PackageKind == "library-bundle" && manifest.Components is { Count: > 0 })
        {
            foreach (var item in manifest.Components)
            {
                string prefix = NormalizePrefix(item.Folder);
                var pkg = ReadComponentFromPrefix(
                    zip,
                    prefix,
                    item.Id,
                    item.Code,
                    item.CategoryPath,
                    item.RevitSanitization,
                    rootSharedParams);
                if (pkg != null) result.Add(pkg);
            }
            return result;
        }

        // Single component (.rubim)
        var single = ReadComponentFromPrefix(
            zip,
            string.Empty,
            manifest?.Component?.Id ?? "RuBIM_Component",
            manifest?.Component?.Code ?? "RuBIM_Component",
            manifest?.Component?.CategoryPath ?? ["Оборудование"],
            manifest?.RevitSanitization,
            rootSharedParams);

        if (single != null)
            result.Add(single);

        return result;
    }

    private static RubimComponentPackage? ReadComponentFromPrefix(
        ZipArchive zip,
        string prefix,
        string id,
        string code,
        List<string> categoryPath,
        RevitSanitizationReport? report,
        string? fallbackSharedParams)
    {
        var meta = ReadEntryJson<ComponentMeta>(zip, prefix + "meta.json") ?? new ComponentMeta();
        var connectors = ReadEntryJson<List<ComponentConnector>>(zip, prefix + "connectors.json") ?? [];
        var geom3d = ReadEntryJson<Geometry3DSpec>(zip, prefix + "revit/3d.revit.json")
                     ?? ReadEntryJson<Geometry3DSpec>(zip, prefix + "3d.json");

        if (geom3d == null)
        {
            var dims = meta.DimensionsMm ?? new DimensionsMm();
            geom3d = CreateFallbackGeometry3D(code, dims);
        }

        var detail2d = ReadEntryJson<RevitDetail2DCurvesSpec>(zip, prefix + "revit/2d.detail.json");
        var detailUgo = ReadEntryJson<RevitDetail2DCurvesSpec>(zip, prefix + "revit/ugo.detail.json");
        string? sharedParamsTxt = ReadEntryText(zip, prefix + "revit/RuBIM_SharedParameters.txt") ?? fallbackSharedParams;

        return new RubimComponentPackage
        {
            Id = id,
            Code = code,
            CategoryPath = categoryPath,
            Meta = meta,
            Connectors = connectors,
            Geometry3D = geom3d,
            Detail2D = detail2d,
            DetailUgo = detailUgo,
            SanitizationReport = report,
            SharedParametersTxt = sharedParamsTxt
        };
    }

    private static Geometry3DSpec CreateFallbackGeometry3D(string code, DimensionsMm dims)
    {
        return new Geometry3DSpec
        {
            Version = 1,
            Units = "mm",
            ComponentCode = code,
            DimensionsMm = dims,
            Materials = new Dictionary<string, Material3DDef>
            {
                ["body"] = new() { Color = "#cbd5e1", Roughness = 0.45, Metalness = 0.1 }
            },
            Nodes =
            [
                new Primitive3DNodeDto
                {
                    Type = "box",
                    Name = "FallbackBody",
                    Material = "body",
                    SizeMm = [Math.Max(1.0, dims.Width), Math.Max(1.0, dims.Depth), Math.Max(1.0, dims.Height)],
                    PositionMm = [0, dims.Depth / 2.0, 0]
                }
            ]
        };
    }

    private static string NormalizePrefix(string folder)
    {
        if (string.IsNullOrWhiteSpace(folder)) return string.Empty;
        string p = folder.Replace('\\', '/').Trim('/');
        return string.IsNullOrEmpty(p) ? string.Empty : p + "/";
    }

    private static T? ReadEntryJson<T>(ZipArchive zip, string entryPath) where T : class
    {
        var entry = zip.Entries.FirstOrDefault(e =>
            string.Equals(e.FullName.Replace('\\', '/'), entryPath, StringComparison.OrdinalIgnoreCase));
        if (entry == null) return null;

        using var s = entry.Open();
        return JsonSerializer.Deserialize<T>(s, JsonOpts);
    }

    private static string? ReadEntryText(ZipArchive zip, string entryPath)
    {
        var entry = zip.Entries.FirstOrDefault(e =>
            string.Equals(e.FullName.Replace('\\', '/'), entryPath, StringComparison.OrdinalIgnoreCase));
        if (entry == null) return null;

        using var s = entry.Open();
        using var sr = new StreamReader(s);
        return sr.ReadToEnd();
    }
}
