using Autodesk.Revit.Attributes;
using Nice3point.Revit.Toolkit.External;
using RuBIM.RevitPlugin.UI;

namespace RuBIM.RevitPlugin.Commands;

[Transaction(TransactionMode.Manual)]
public class ImportRubimCommand : ExternalCommand
{
    public override void Execute()
    {
        var window = new ImportRubimWindow(UiApplication.Application, UiDocument?.Document, startOnServerTab: false);
        window.ShowDialog();
    }
}
