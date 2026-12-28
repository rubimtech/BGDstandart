using Autodesk.Revit.Attributes;
using Autodesk.Revit.UI;
using Nice3point.Revit.Toolkit.External;
using RuBIM.RevitPlugin.UI;

namespace RuBIM.RevitPlugin.Commands;

[Transaction(TransactionMode.Manual)]
public class SyncToServerCommand : ExternalCommand
{
    public override void Execute()
    {
        var uiDoc = UiDocument;
        if (uiDoc?.Document == null)
        {
            TaskDialog.Show("RuBIM", "Откройте семейство (.rfa) или проект (.rvt) для обратной синхронизации в RuBIM.");
            return;
        }

        var window = new SyncToServerWindow(uiDoc);
        window.ShowDialog();
    }
}
