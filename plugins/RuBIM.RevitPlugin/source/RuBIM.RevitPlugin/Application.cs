using Nice3point.Revit.Extensions;
using Nice3point.Revit.Toolkit.External;
using RuBIM.RevitPlugin.Commands;

namespace RuBIM.RevitPlugin;

public class Application : ExternalApplication
{
    public override void OnStartup()
    {
        var panel = Application.CreatePanel("Импорт .rubim", "RuBIM");

        panel.AddPushButton<ImportRubimCommand>("Импорт\n.rubim")
            .SetToolTip("Преобразовать файл .rubim в параметрическое семейство Revit (.rfa)");

        panel.AddPushButton<ImportFromServerCommand>("Сервер\nRuBIM")
            .SetToolTip("Загрузить компоненты с сервера RuBIM Component Viewer");

        panel.AddPushButton<SyncToServerCommand>("В сервер\nRuBIM")
            .SetToolTip("Обратная синхронизация семейства Revit (.rfa / .rvt) в библиотеку RuBIM");

        panel.AddPushButton<CalculateInwardLengthsCommand>("Длины\n(inward)")
            .SetToolTip("Пересчитать монтажные длины резки труб с учётом inwardOffsetMm");
    }
}
