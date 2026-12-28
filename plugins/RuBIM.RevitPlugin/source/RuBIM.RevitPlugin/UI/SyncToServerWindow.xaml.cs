using System.Collections.ObjectModel;
using System.ComponentModel;
using System.Windows;
using System.Windows.Controls;
using Autodesk.Revit.DB;
using Autodesk.Revit.UI;
using RuBIM.RevitPlugin.Models;
using RuBIM.RevitPlugin.Services;

namespace RuBIM.RevitPlugin.UI;

public sealed class SyncFamilyRow : INotifyPropertyChanged
{
    private bool _isSelected;
    private string _targetCode = string.Empty;
    private string _targetCategory = string.Empty;

    public bool IsSelected
    {
        get => _isSelected;
        set
        {
            if (_isSelected == value) return;
            _isSelected = value;
            PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(nameof(IsSelected)));
        }
    }

    public string TargetCode
    {
        get => _targetCode;
        set
        {
            if (_targetCode == value) return;
            _targetCode = value;
            PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(nameof(TargetCode)));
        }
    }

    public string TargetCategory
    {
        get => _targetCategory;
        set
        {
            if (_targetCategory == value) return;
            _targetCategory = value;
            PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(nameof(TargetCategory)));
        }
    }

    public event PropertyChangedEventHandler? PropertyChanged;

    public bool IsActiveFamilyDoc { get; set; }
    public Family? ProjectFamily { get; set; }
    public string FamilyName { get; set; } = string.Empty;
    public string Domain { get; set; } = "electrical";
    public string RevitCategory { get; set; } = string.Empty;
    public bool IsHighlighted { get; set; }
    public string ActiveTypeName { get; set; } = string.Empty;
    public string SelectionTag { get; set; } = string.Empty;
}

public partial class SyncToServerWindow : Window
{
    private readonly UIDocument _uiDoc;
    private readonly Document _doc;
    private readonly ObservableCollection<SyncFamilyRow> _rows = [];

    public SyncToServerWindow(UIDocument uiDoc)
    {
        InitializeComponent();
        _uiDoc = uiDoc;
        _doc = uiDoc.Document;
        FamiliesGrid.ItemsSource = _rows;
        LoadCandidates();
    }

    private void LoadCandidates()
    {
        _rows.Clear();
        if (_doc.IsFamilyDocument)
        {
            var preview = RevitReverseExtractor.ExtractFromFamilyDocument(_doc);
            string famName = preview.FamilyName ?? preview.Code;
            DocModeLabel.Text = "Активный документ редактора семейства (.rfa):";

            _rows.Add(new SyncFamilyRow
            {
                IsSelected = true,
                IsActiveFamilyDoc = true,
                FamilyName = famName,
                TargetCode = preview.Code,
                TargetCategory = preview.Domain == "hydraulic"
                    ? "Трубопроводная арматура"
                    : "Синхронизировано из Revit",
                Domain = preview.Domain,
                RevitCategory = preview.RevitCategory ?? "-",
                IsHighlighted = true,
                ActiveTypeName = preview.ActiveTypeName ?? string.Empty,
                SelectionTag = $"{preview.Meshes.Count} тел / {preview.Connectors.Count} кон."
            });

            AppendLog(
                $"Открыто семейство {famName} (CODE={preview.Code}): " +
                $"{preview.DimensionsMm?.Width:0.#}×{preview.DimensionsMm?.Height:0.#}×{preview.DimensionsMm?.Depth:0.#} мм, " +
                $"тел: {preview.Meshes.Count}, выдавливаний: {preview.Extrusions.Count}, коннекторов: {preview.Connectors.Count}.");
        }
        else
        {
            DocModeLabel.Text = "Семейства активного проекта (.rvt):";
            var selectedIds = _uiDoc.Selection.GetElementIds();
            var candidates = RevitReverseExtractor.ListProjectFamilies(_doc, selectedIds);
            bool anyHighlighted = candidates.Any(c => c.IsInCurrentSelection);

            foreach (var c in candidates)
            {
                _rows.Add(new SyncFamilyRow
                {
                    IsSelected = anyHighlighted ? c.IsInCurrentSelection : false,
                    IsActiveFamilyDoc = false,
                    ProjectFamily = c.Family,
                    FamilyName = c.Name,
                    TargetCode = RuBimCoords.SanitizeRevitIdentifier(c.Name, "REVIT_FAMILY"),
                    TargetCategory = c.Domain == "hydraulic"
                        ? "Трубопроводная арматура"
                        : "Синхронизировано из Revit",
                    Domain = c.Domain,
                    RevitCategory = c.CategoryName,
                    IsHighlighted = c.IsInCurrentSelection,
                    ActiveTypeName = c.ActiveTypeName,
                    SelectionTag = c.IsInCurrentSelection
                        ? $"Выбрано ({c.InstancesInProject} шт.)"
                        : $"В проекте: {c.InstancesInProject} шт."
                });
            }

            AppendLog($"Найдено MEP/оборудования в проекте: {candidates.Count} семейств (выделено: {candidates.Count(c => c.IsInCurrentSelection)}).");
        }

        UpdateSummary();
    }

    private void AppendLog(string msg)
    {
        LogTextBox.AppendText(Environment.NewLine + msg);
        LogTextBox.ScrollToEnd();
    }

    private void UpdateSummary()
    {
        SelectionSummaryText.Text = $" ({_rows.Count(r => r.IsSelected)} из {_rows.Count})";
    }

    private void SelectHighlightedOnly_Click(object sender, RoutedEventArgs e)
    {
        foreach (var r in _rows) r.IsSelected = r.IsHighlighted;
        FamiliesGrid.Items.Refresh();
        UpdateSummary();
    }

    private void SelectAll_Click(object sender, RoutedEventArgs e)
    {
        foreach (var r in _rows) r.IsSelected = true;
        FamiliesGrid.Items.Refresh();
        UpdateSummary();
    }

    private void DeselectAll_Click(object sender, RoutedEventArgs e)
    {
        foreach (var r in _rows) r.IsSelected = false;
        FamiliesGrid.Items.Refresh();
        UpdateSummary();
    }

    private async void SyncToServer_Click(object sender, RoutedEventArgs e)
    {
        var selected = _rows.Where(r => r.IsSelected).ToList();
        if (selected.Count == 0)
        {
            MessageBox.Show("Отметьте хотя бы одно семейство для обратной синхронизации.", "RuBIM", MessageBoxButton.OK, MessageBoxImage.Information);
            return;
        }

        string serverUrl = ServerUrlBox.Text.Trim();
        string policy = (GeometryPolicyBox.SelectedItem as ComboBoxItem)?.Tag?.ToString() ?? "auto";

        SyncButton.IsEnabled = false;
        StatusText.Text = "Извлечение геометрии и параметров из Revit...";

        try
        {
            // Извлечение Revit API строго синхронно в потоке команды Revit до async HTTP-запроса
            var items = new List<RevitReverseSyncItemDto>();
            foreach (var row in selected)
            {
                try
                {
                    RevitReverseSyncItemDto dto = row.IsActiveFamilyDoc
                        ? RevitReverseExtractor.ExtractFromFamilyDocument(
                            _doc,
                            _doc.Application.VersionNumber,
                            policy,
                            row.TargetCode,
                            row.TargetCategory,
                            row.Domain,
                            row.ActiveTypeName)
                        : RevitReverseExtractor.ExtractFromProjectFamily(
                            _doc,
                            row.ProjectFamily!,
                            policy,
                            row.TargetCode,
                            row.TargetCategory,
                            row.Domain,
                            row.ActiveTypeName);

                    items.Add(dto);
                    AppendLog($"[EXTRACT] {dto.Code}: {dto.DimensionsMm?.Width:0.#}×{dto.DimensionsMm?.Height:0.#}×{dto.DimensionsMm?.Depth:0.#} мм, тел {dto.Meshes.Count}, коннекторов {dto.Connectors.Count}.");
                }
                catch (Exception ex)
                {
                    AppendLog($"[ERR] Извлечение {row.FamilyName}: {ex.Message}");
                }
            }

            if (items.Count == 0)
            {
                StatusText.Text = "Не удалось извлечь ни одного семейства.";
                return;
            }

            StatusText.Text = $"Отправка {items.Count} семейств на сервер RuBIM...";
            var response = await RuBimApiClient.PushSyncFromRevitAsync(
                serverUrl,
                new RevitReverseSyncRequestDto { Items = items });

            foreach (var res in response.Results)
            {
                string diffSummary = res.Changes.Count > 0 ? string.Join("; ", res.Changes) : "без изменений";
                AppendLog($"[SYNC:{res.Action.ToUpperInvariant()}] {res.Code} ({res.AppliedGeometryMode}) → {diffSummary}");
                foreach (var w in res.Warnings)
                {
                    AppendLog($"   [WARN] {w}");
                }
            }

            StatusText.Text = $"Синхронизировано: {response.SyncedCount} (создано: {response.CreatedCount}, обновлено: {response.UpdatedCount}).";
            MessageBox.Show(
                $"Обратная синхронизация завершена.\nСоздано: {response.CreatedCount}, обновлено: {response.UpdatedCount}.\nВеб-просмотрщик RuBIM автоматически обновится.",
                "RuBIM.RevitPlugin",
                MessageBoxButton.OK,
                MessageBoxImage.Information);
        }
        catch (Exception ex)
        {
            AppendLog($"[HTTP ERR] {ex.Message}");
            StatusText.Text = "Ошибка отправки на сервер RuBIM.";
            MessageBox.Show($"Ошибка синхронизации с сервером:\n{ex.Message}", "RuBIM", MessageBoxButton.OK, MessageBoxImage.Error);
        }
        finally
        {
            SyncButton.IsEnabled = true;
        }
    }

    private void Close_Click(object sender, RoutedEventArgs e) => Close();
}
