# RuBIM.RevitPlugin (Nice3point Revit Template)

> **Статус:** legacy-плагин для пакетов `.rubim` (формат RuBIM Component Viewer). Это не BGD Stage 05 native adapter; нативные BGD-адаптеры Revit остаются в планах (`ADAPTER_REGISTRY.md`).

Плагин для **Autodesk Revit 2022–2026**, собранный по шаблону **Nice3point (`Nice3point.Revit.Sdk` + `Nice3point.Revit.Toolkit` + `Nice3point.Revit.Extensions`)**.

## Возможности

1. **Импорт пакетов `.rubim` (одиночный `<CODE>.rubim` и пакетный `rubim-library.rubim`)**:
   - Читает `manifest.json`, `revit/3d.revit.json` (уже адаптировано под порог Revit `>= 0.85 мм`), `revit/2d.detail.json`, `revit/ugo.detail.json`, `meta.json` и `connectors.json`.
   - Дополнительно страхует геометрию от `ShortCurveTolerance` на стороне Revit API.
2. **Построение параметрических семейств (`.rfa`)**:
   - Создаёт 6 габаритных опорных плоскостей (`RuBIM_Left`, `RuBIM_Right`, `RuBIM_Back`, `RuBIM_Front`, `RuBIM_Top`, `RuBIM_Bottom`) и центральные плоскости с линейными размерами (`RuBIM_Width`, `RuBIM_Depth`, `RuBIM_Height`) и равенством `EQ`.
   - Генерирует нативные примитивы:
     - `extrudeProfile` (вдоль `x / y / z`, с внутренними вырезами `holes`), привязывает глубину выдавливания к `FamilyParameter` и выравнивает грани (`NewAlignment`) по опорным плоскостям `lockedPlanes`.
     - `box` (ориентированные блоки с поворотом `rotationDeg` или параметрической привязкой граней).
     - `cylinder` (круглые цилиндры, шестигранники `radialSegments = 6` под ключ и усечённые конусы через `NewRevolve`), с привязкой длины и радиуса к параметрам семейства.
     - `faceLabel` (шильда + 3D-текст `NewModelText`).
   - Для параметрической арматуры (`STOUT_SVM_0003`, `three_way_mixing_valve`) автоматически генерирует все типоразмеры **`DN15`, `DN20`, `DN25`, `DN32`, `DN40`, `DN50`** с точными `L`, `H`, резьбой, `Kvs` и `RuBIM_InwardOffset_mm`.
   - Разделяет графику по уровням детализации: `2d.detail.json` (`Fine`), `ugo.detail.json` (`Coarse`/`Medium`), 3D-тела (`Medium`/`Fine`).
   - Создаёт MEP-коннекторы (`ConnectorElement.CreatePipeConnector` / `CreateElectricalConnector`) с правильной нормалью выхода `outDir`, привязкой диаметра к параметру и сохранением `inwardOffsetMm` в `RBS_CONNECTOR_DESCRIPTION` и параметрах семейства.
3. **Прямая загрузка с сервера RuBIM Component Viewer**:
   - В окне плагина можно указать URL сервера (по умолчанию `http://localhost:3000`), получить список из `/api/library` и скачать нужный `.rubim` пакет одним кликом.
4. **Пересчёт точных длин резки труб в проекте (`inwardOffsetMm`)**:
   - Команда `Длины (inward)` обходит трубы (`Pipe`) в активном проекте Revit и вычисляет `RuBIM_CutLength_mm = L_model + inwardA + inwardB`.

## Сборка (Visual Studio / Rider / dotnet CLI на Windows)

Выберите конфигурацию под нужную версию Revit:
- `Debug.R22` / `Release.R22` — Revit 2022 (`.NET Framework 4.8`)
- `Debug.R23` / `Release.R23` — Revit 2023 (`.NET Framework 4.8`)
- `Debug.R24` / `Release.R24` — Revit 2024 (`.NET Framework 4.8`)
- `Debug.R25` / `Release.R25` — Revit 2025 (`.NET 8`)
- `Debug.R26` / `Release.R26` — Revit 2026 (`.NET 8`)

```powershell
dotnet build source\RuBIM.RevitPlugin\RuBIM.RevitPlugin.csproj -c Release.R24
# или для Revit 2025:
dotnet build source\RuBIM.RevitPlugin\RuBIM.RevitPlugin.csproj -c Release.R25
```

При `<DeployAddin>true</DeployAddin>` `Nice3point.Revit.Sdk` автоматически копирует сборку и `.addin` манифест в `%AppData%\Autodesk\Revit\Addins\<RevitVersion>\`.
