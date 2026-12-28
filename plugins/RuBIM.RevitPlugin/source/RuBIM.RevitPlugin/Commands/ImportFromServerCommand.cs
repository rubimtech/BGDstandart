using Autodesk.Revit.Attributes;
using Nice3point.Revit.Toolkit.External;
using RuBIM.RevitPlugin.UI;

namespace RuBIM.RevitPlugin.Commands;

[Transaction(TransactionMode.Manual)]
public class ImportFromServerCommand : ExternalCommand
{
    public override void Execute()
    {
        var window = new ImportRubimWindow(UiApplication.Application, UiDocument?.Document, startOnServerTab: true);
        window.ShowDialog();
    }
}
