using Autodesk.Revit.Attributes;
using Autodesk.Revit.UI;
using Nice3point.Revit.Toolkit.External;
using RuBIM.RevitPlugin.Services;

namespace RuBIM.RevitPlugin.Commands;

[Transaction(TransactionMode.Manual)]
public class CalculateInwardLengthsCommand : ExternalCommand
{
    public override void Execute()
    {
        var doc = UiDocument?.Document;
        if (doc == null || doc.IsFamilyDocument)
        {
            TaskDialog.Show("RuBIM", "Откройте проектный документ Revit (.rvt) для расчёта длин резки труб.");
            return;
        }

        var summary = InwardCutLengthService.RecalculateActiveProject(doc);
        TaskDialog.Show(
            "RuBIM — Расчёт длин резки (inwardOffsetMm)",
            $"Проверено труб: {summary.TotalPipesChecked}\n" +
            $"Труб с заходом в арматуру: {summary.PipesWithInwardOffset}\n" +
            $"Обновлено параметра RuBIM_CutLength_mm: {summary.UpdatedParameterCount}\n" +
            $"Суммарная длина по модели: {summary.TotalModelLengthMm:0.#} мм\n" +
            $"Суммарная длина резки с припуском: {summary.TotalCutLengthMm:0.#} мм");
    }
}
