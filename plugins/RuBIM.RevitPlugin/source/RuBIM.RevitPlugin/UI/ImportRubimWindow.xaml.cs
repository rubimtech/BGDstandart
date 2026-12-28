using System.Collections.ObjectModel;
using System.ComponentModel;
using System.IO;
using System.Windows;
using Microsoft.Win32;
using RuBIM.RevitPlugin.Models;
using RuBIM.RevitPlugin.Services;
using RevitApp = Autodesk.Revit.ApplicationServices.Application;
using RevitDoc = Autodesk.Revit.DB.Document;

namespace RuBIM.RevitPlugin.UI;

public sealed class SelectableComponentItem : INotifyPropertyChanged
{
    private bool _isSelected = true;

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

    public event PropertyChangedEventHandler? PropertyChanged;

    public string Id { get; set; } = string.Empty;
    public string Code { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Domain { get; set; } = "electrical";
    public string DimensionsText { get; set; } = string.Empty;
    public string NodesSummary { get; set; } = string.Empty;
    public RubimComponentPackage? LocalPackage { get; set; }
    public ServerCatalogItem? ServerItem { get; set; }
}

public partial class ImportRubimWindow : Window
{
    private readonly RevitApp _app;
    private readonly RevitDoc? _activeDoc;
    private readonly ObservableCollection<SelectableComponentItem> _items = [];

    public ImportRubimWindow(RevitApp app, RevitDoc? activeDoc, bool startOnServerTab = false)
    {
        InitializeComponent();
        _app = app;
        _activeDoc = activeDoc;

        ComponentsGrid.ItemsSource = _items;

        string docsDir = Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
        OutputFolderBox.Text = Path.Combine(docsDir, "RuBIM Families");

        bool hasProjectDoc = _activeDoc != null && !_activeDoc.IsFamilyDocument;
        LoadIntoProjectCheck.IsEnabled = hasProjectDoc;
        LoadIntoProjectCheck.IsChecked = hasProjectDoc;

        if (startOnServerTab)
            SourceTabs.SelectedIndex = 1;
    }

    private void AppendLog(string msg)
    {
        LogTextBox.AppendText(Environment.NewLine + msg);
        LogTextBox.ScrollToEnd();
    }

    private void UpdateSummary()
    {
        int selected = _items.Count(i => i.IsSelected);
        SelectionSummaryText.Text = $" ({selected} из {_items.Count})";
    }

    private void BrowseRubimFile_Click(object sender, RoutedEventArgs e)
    {
        var dlg = new OpenFileDialog
        {
            Title = "Выберите пакет .rubim (одиночный или rubim-library.rubim)",
            Filter = "Пакеты RuBIM (*.rubim;*.zip)|*.rubim;*.zip|Все файлы (*.*)|*.*"
        };
        if (dlg.ShowDialog() != true) return;

        try
        {
            RubimFilePathBox.Text = dlg.FileName;
            var packages = RubimPackageReader.ReadArchive(dlg.FileName);
            _items.Clear();

            foreach (var pkg in packages)
            {
                var dims = pkg.Geometry3D.DimensionsMm ?? pkg.Meta.DimensionsMm ?? new DimensionsMm();
                _items.Add(new SelectableComponentItem
                {
                    IsSelected = true,
                    Id = pkg.Id,
                    Code = pkg.Code,
                    Title = pkg.Meta.Title ?? pkg.Code,
                    Domain = pkg.Meta.Domain ?? "electrical",
                    DimensionsText = $"{dims.Width:0.#} × {dims.Depth:0.#} × {dims.Height:0.#}",
                    NodesSummary = $"{pkg.Geometry3D.Nodes.Count} узлов / {pkg.Connectors.Count} кон.",
                    LocalPackage = pkg
                });
            }

            UpdateSummary();
            AppendLog($"Открыт пакет {Path.GetFileName(dlg.FileName)}: найдено компонентов — {packages.Count}.");
        }
        catch (Exception ex)
        {
            AppendLog($"ОШИБКА чтения .rubim: {ex.Message}");
            MessageBox.Show($"Не удалось прочитать пакет .rubim:\n{ex.Message}", "RuBIM", MessageBoxButton.OK, MessageBoxImage.Error);
        }
    }

    private async void FetchServerCatalog_Click(object sender, RoutedEventArgs e)
    {
        string url = ServerUrlBox.Text;
        FetchCatalogBtn.IsEnabled = false;
        StatusText.Text = "Подключение к серверу RuBIM...";

        try
        {
            var catalog = await RuBimApiClient.FetchCatalogAsync(url);
            _items.Clear();

            foreach (var c in catalog)
            {
                var dims = c.Meta?.DimensionsMm ?? new DimensionsMm();
                _items.Add(new SelectableComponentItem
                {
                    IsSelected = false,
                    Id = c.Id,
                    Code = c.Code,
                    Title = c.Meta?.Title ?? c.Code,
                    Domain = c.Meta?.Domain ?? "electrical",
                    DimensionsText = $"{dims.Width:0.#} × {dims.Depth:0.#} × {dims.Height:0.#}",
                    NodesSummary = "с сервера (.rubim)",
                    ServerItem = c
                });
            }

            UpdateSummary();
            AppendLog($"Загружен каталог с {url}: {catalog.Count} компонентов.");
            StatusText.Text = $"Каталог получен: {catalog.Count} компонентов.";
        }
        catch (Exception ex)
        {
            AppendLog($"ОШИБКА сервера {url}: {ex.Message}");
            StatusText.Text = "Не удалось подключиться к серверу.";
            MessageBox.Show($"Ошибка загрузки каталога:\n{ex.Message}", "RuBIM", MessageBoxButton.OK, MessageBoxImage.Warning);
        }
        finally
        {
            FetchCatalogBtn.IsEnabled = true;
        }
    }

    private void BrowseOutputFolder_Click(object sender, RoutedEventArgs e)
    {
        var dlg = new SaveFileDialog
        {
            Title = "Выберите папку сохранения семейств .rfa",
            FileName = "Выберите_папку_и_нажмите_Сохранить",
            Filter = "Папка|*.folder",
            CheckFileExists = false,
            CheckPathExists = true
        };
        if (Directory.Exists(OutputFolderBox.Text))
            dlg.InitialDirectory = OutputFolderBox.Text;

        if (dlg.ShowDialog() == true)
        {
            string? dir = Path.GetDirectoryName(dlg.FileName);
            if (!string.IsNullOrEmpty(dir))
                OutputFolderBox.Text = dir!;
        }
    }

    private void SelectAll_Click(object sender, RoutedEventArgs e)
    {
        foreach (var item in _items) item.IsSelected = true;
        ComponentsGrid.Items.Refresh();
        UpdateSummary();
    }

    private void DeselectAll_Click(object sender, RoutedEventArgs e)
    {
        foreach (var item in _items) item.IsSelected = false;
        ComponentsGrid.Items.Refresh();
        UpdateSummary();
    }

    private async void BuildFamilies_Click(object sender, RoutedEventArgs e)
    {
        var selected = _items.Where(i => i.IsSelected).ToList();
        if (selected.Count == 0)
        {
            MessageBox.Show("Отметьте хотя бы один компонент в таблице.", "RuBIM", MessageBoxButton.OK, MessageBoxImage.Information);
            return;
        }

        string outDir = OutputFolderBox.Text.Trim();
        if (string.IsNullOrEmpty(outDir))
        {
            MessageBox.Show("Укажите папку для сохранения .rfa файлов.", "RuBIM", MessageBoxButton.OK, MessageBoxImage.Warning);
            return;
        }

        BuildButton.IsEnabled = false;
        var options = new FamilyBuildOptions
        {
            OutputDirectory = outDir,
            OverwriteExisting = true,
            LoadIntoActiveProject = LoadIntoProjectCheck.IsChecked == true,
            BuildParametricConstraints = ParamConstraintsCheck.IsChecked == true,
            Create2DAndUgoDetails = Detail2DCheck.IsChecked == true
        };

        var builder = new ParametricFamilyBuilder(_app, _activeDoc);
        int okCount = 0;

        foreach (var item in selected)
        {
            try
            {
                StatusText.Text = $"Построение семейства {item.Code}...";
                RubimComponentPackage? pkg = item.LocalPackage;

                if (pkg == null && item.ServerItem != null)
                {
                    byte[] rubimBytes = await RuBimApiClient.DownloadComponentRubimAsync(ServerUrlBox.Text, item.ServerItem.Id);
                    pkg = RubimPackageReader.ReadArchive(rubimBytes).FirstOrDefault();
                }

                if (pkg == null)
                {
                    AppendLog($"[SKIP] {item.Code}: пустой пакет.");
                    continue;
                }

                var res = builder.BuildFamily(pkg, options);
                okCount++;

                AppendLog($"[OK] {res.Code} -> {res.RfaPath} (тел: {res.CreatedSolidsCount}, параметров: {res.CreatedParametersCount}, связей: {res.AlignedConstraintsCount}, коннекторов: {res.CreatedConnectorsCount}, 2D: {res.CreatedDetailCurvesCount}, в проект: {(res.LoadedIntoProject ? "да" : "нет")})");
                foreach (var w in res.Warnings)
                {
                    AppendLog($"   [WARN] {w}");
                }
            }
            catch (Exception ex)
            {
                AppendLog($"[ERR] {item.Code}: {ex.Message}");
            }
        }

        StatusText.Text = $"Готово: создано семейств {okCount} из {selected.Count}.";
        BuildButton.IsEnabled = true;

        MessageBox.Show(
            $"Сборка семейств завершена.\nУспешно: {okCount} из {selected.Count}\nПапка: {outDir}",
            "RuBIM.RevitPlugin",
            MessageBoxButton.OK,
            MessageBoxImage.Information);
    }

    private void Close_Click(object sender, RoutedEventArgs e) => Close();
}
