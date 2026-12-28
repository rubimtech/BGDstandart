using System.Globalization;
using System.Text.RegularExpressions;
using Autodesk.Revit.DB;
using Autodesk.Revit.DB.Plumbing;

namespace RuBIM.RevitPlugin.Services;

public sealed class PipeCutLengthSummary
{
    public int TotalPipesChecked { get; set; }
    public int PipesWithInwardOffset { get; set; }
    public int UpdatedParameterCount { get; set; }
    public double TotalModelLengthMm { get; set; }
    public double TotalCutLengthMm { get; set; }
}

public static class InwardCutLengthService
{
    private static readonly Regex InwardRx = new(@"inwardMm\s*=\s*([-+]?\d+(?:[.,]\d+)?)", RegexOptions.IgnoreCase | RegexOptions.Compiled);

    public static PipeCutLengthSummary RecalculateActiveProject(Document doc)
    {
        var summary = new PipeCutLengthSummary();
        if (doc.IsFamilyDocument) return summary;

        var pipes = new FilteredElementCollector(doc)
            .OfClass(typeof(Pipe))
            .Cast<Pipe>()
            .ToList();

        summary.TotalPipesChecked = pipes.Count;

        using var tx = new Transaction(doc, "RuBIM: Расчёт длин резки труб с inwardOffsetMm");
        tx.Start();

        foreach (Pipe pipe in pipes)
        {
            Parameter? lenParam = pipe.get_Parameter(BuiltInParameter.CURVE_ELEM_LENGTH);
            if (lenParam == null) continue;

            double modelLengthMm = lenParam.AsDouble() * RuBimCoords.FeetToMm;
            double extraInwardMm = 0.0;

            foreach (Connector pipeConn in pipe.ConnectorManager.Connectors)
            {
                if (!pipeConn.IsConnected) continue;
                foreach (Connector peer in pipeConn.AllRefs)
                {
                    if (peer.Owner.Id == pipe.Id) continue;
                    double peerInward = ResolveConnectorInwardMm(peer);
                    if (peerInward > 0)
                        extraInwardMm += peerInward;
                }
            }

            if (extraInwardMm > 0) summary.PipesWithInwardOffset++;

            double cutLengthMm = Math.Round(modelLengthMm + extraInwardMm, 1);
            summary.TotalModelLengthMm += modelLengthMm;
            summary.TotalCutLengthMm += cutLengthMm;

            Parameter? cutParam = pipe.LookupParameter("RuBIM_CutLength_mm");
            if (cutParam != null && !cutParam.IsReadOnly)
            {
                cutParam.Set(cutParam.StorageType == StorageType.Double
                    ? RuBimCoords.Mm(cutLengthMm)
                    : cutLengthMm);
                summary.UpdatedParameterCount++;
            }
        }

        tx.Commit();
        return summary;
    }

    private static double ResolveConnectorInwardMm(Connector peer)
    {
        if (!string.IsNullOrEmpty(peer.Description))
        {
            var m = InwardRx.Match(peer.Description);
            if (m.Success && double.TryParse(m.Groups[1].Value.Replace(',', '.'), NumberStyles.Any, CultureInfo.InvariantCulture, out double descVal))
                return descVal;
        }

        if (peer.Owner is FamilyInstance fi)
        {
            Parameter? p = fi.LookupParameter("RuBIM_InwardOffset_mm")
                           ?? fi.Symbol?.LookupParameter("RuBIM_InwardOffset_mm");
            if (p != null && p.HasValue)
            {
                return p.StorageType == StorageType.Double
                    ? p.AsDouble() * RuBimCoords.FeetToMm
                    : p.AsDouble();
            }
        }

        return 0.0;
    }
}
