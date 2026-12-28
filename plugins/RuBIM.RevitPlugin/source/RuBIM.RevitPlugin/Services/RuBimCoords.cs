using Autodesk.Revit.DB;
using RuBIM.RevitPlugin.Models;

namespace RuBIM.RevitPlugin.Services;

public enum RuBimOrientationMode
{
    VerticalDinOrWall,
    HorizontalPipePlan
}

public static class RuBimCoords
{
    public const double MmToFeet = 1.0 / 304.8;
    public const double FeetToMm = 304.8;
    public const double SafeMinCurveMm = 0.85;

    public static double Mm(double valueMm) => valueMm * MmToFeet;

    public static double ToMm(double valueFeet) => valueFeet * FeetToMm;

    public static RuBimOrientationMode ResolveOrientation(ComponentMeta meta)
    {
        if (string.Equals(meta.Domain, "hydraulic", StringComparison.OrdinalIgnoreCase))
        {
            bool isWallMounted =
                (!string.IsNullOrWhiteSpace(meta.Mounting) &&
                 (meta.Mounting.IndexOf("настен", StringComparison.OrdinalIgnoreCase) >= 0 ||
                  meta.Mounting.IndexOf("wall", StringComparison.OrdinalIgnoreCase) >= 0 ||
                  meta.Mounting.IndexOf("вертик", StringComparison.OrdinalIgnoreCase) >= 0)) ||
                (meta.DimensionsMm != null && meta.DimensionsMm.Height >= meta.DimensionsMm.Depth * 1.5 && meta.DimensionsMm.Height >= 300);

            return isWallMounted
                ? RuBimOrientationMode.VerticalDinOrWall
                : RuBimOrientationMode.HorizontalPipePlan;
        }

        return RuBimOrientationMode.VerticalDinOrWall;
    }

    public static (double PipeAxisYMm, double PipeAxisZMm) ResolvePipeAxes(
        RuBimOrientationMode mode,
        IReadOnlyList<ComponentConnector> connectors,
        DimensionsMm dims)
    {
        if (mode != RuBimOrientationMode.HorizontalPipePlan || connectors.Count == 0)
            return (0.0, 0.0);

        var mainPipe = connectors.FirstOrDefault(c => c.Pos3d != null && c.ConnectorKind == "pipe")
                       ?? connectors.FirstOrDefault(c => c.Pos3d != null);

        if (mainPipe?.Pos3d == null)
            return (dims.Depth * 0.25, 0.0);

        return (mainPipe.Pos3d.Y, mainPipe.Pos3d.Z);
    }

    public static XYZ ToRevitPoint(
        double xMm,
        double yMm,
        double zMm,
        RuBimOrientationMode mode,
        double pipeAxisYMm = 0.0,
        double pipeAxisZMm = 0.0)
    {
        if (mode == RuBimOrientationMode.HorizontalPipePlan)
        {
            return new XYZ(
                Mm(xMm),
                Mm(-(zMm - pipeAxisZMm)),
                Mm(yMm - pipeAxisYMm));
        }

        return new XYZ(
            Mm(xMm),
            Mm(yMm),
            Mm(-zMm));
    }

    public static XYZ ToRevitDirection(double dx, double dy, double dz, RuBimOrientationMode mode)
    {
        XYZ v = mode == RuBimOrientationMode.HorizontalPipePlan
            ? new XYZ(dx, -dz, dy)
            : new XYZ(dx, dy, -dz);

        return v.IsZeroLength() ? XYZ.BasisX : v.Normalize();
    }

    public static (double XMm, double YMm, double ZMm) FromRevitPoint(
        XYZ pt,
        RuBimOrientationMode mode,
        double pipeAxisYMm = 0.0,
        double pipeAxisZMm = 0.0)
    {
        if (mode == RuBimOrientationMode.HorizontalPipePlan)
        {
            return (
                Math.Round(ToMm(pt.X), 2),
                Math.Round(ToMm(pt.Z) + pipeAxisYMm, 2),
                Math.Round(-ToMm(pt.Y) + pipeAxisZMm, 2)
            );
        }

        return (
            Math.Round(ToMm(pt.X), 2),
            Math.Round(ToMm(pt.Y), 2),
            Math.Round(-ToMm(pt.Z), 2)
        );
    }

    public static (double Dx, double Dy, double Dz) FromRevitDirection(XYZ dir, RuBimOrientationMode mode)
    {
        XYZ n = dir.IsZeroLength() ? XYZ.BasisZ : dir.Normalize();
        return mode == RuBimOrientationMode.HorizontalPipePlan
            ? (Math.Round(n.X, 4), Math.Round(n.Z, 4), Math.Round(-n.Y, 4))
            : (Math.Round(n.X, 4), Math.Round(n.Y, 4), Math.Round(-n.Z, 4));
    }

    public static string InferSide3D(double dx, double dy, double dz)
    {
        double ax = Math.Abs(dx);
        double ay = Math.Abs(dy);
        double az = Math.Abs(dz);
        if (ax >= ay && ax >= az) return dx >= 0 ? "right" : "left";
        if (az >= ax && az >= ay) return dz <= 0 ? "top" : "bottom";
        return dy >= 0 ? "front" : "back";
    }

    public static string InferSide2D(double dx, double dz)
    {
        if (Math.Abs(dx) >= Math.Abs(dz)) return dx >= 0 ? "right" : "left";
        return dz <= 0 ? "top" : "bottom";
    }

    /// <summary>
    /// Дополнительная страховка на стороне Revit API: гарантирует, что ни один сегмент эскиза не короче ShortCurveTolerance * 1.08.
    /// </summary>
    public static List<XYZ> CleanLoopForRevit(IReadOnlyList<XYZ> rawPts, double minCurveFeet)
    {
        var pts = new List<XYZ>(rawPts);
        if (pts.Count < 3) return [];

        if (pts.Count > 3 && pts[0].DistanceTo(pts[^1]) < minCurveFeet)
            pts.RemoveAt(pts.Count - 1);

        bool changed = true;
        while (changed && pts.Count > 3)
        {
            changed = false;
            int shortestIdx = -1;
            double shortest = minCurveFeet;

            for (int i = 0; i < pts.Count; i++)
            {
                var a = pts[i];
                var b = pts[(i + 1) % pts.Count];
                double d = a.DistanceTo(b);
                if (d < shortest)
                {
                    shortest = d;
                    shortestIdx = i;
                }
            }

            if (shortestIdx >= 0)
            {
                int nextIdx = (shortestIdx + 1) % pts.Count;
                pts[shortestIdx] = (pts[shortestIdx] + pts[nextIdx]) * 0.5;
                pts.RemoveAt(nextIdx);
                changed = true;
            }
        }

        if (pts.Count < 3) return [];

        for (int i = 0; i < pts.Count; i++)
        {
            if (pts[i].DistanceTo(pts[(i + 1) % pts.Count]) < minCurveFeet)
                return [];
        }

        return pts;
    }

    public static string SanitizeRevitIdentifier(string raw, string fallback)
    {
        if (string.IsNullOrWhiteSpace(raw)) return fallback;
        var chars = raw.Trim()
            .Select(ch => char.IsLetterOrDigit(ch) || ch == '_' ? ch : '_')
            .ToArray();
        var cleaned = new string(chars).Trim('_');
        return string.IsNullOrEmpty(cleaned) ? fallback : cleaned;
    }

    public static string ExtractBaseParamName(string? expr)
    {
        if (string.IsNullOrWhiteSpace(expr)) return string.Empty;
        int idx = expr!.IndexOf(' ', StringComparison.Ordinal);
        return idx > 0 ? expr.Substring(0, idx).Trim() : expr.Trim();
    }
}
