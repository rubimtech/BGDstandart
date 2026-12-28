# Roadmap (Updated at Stage 02.5)

- **Stage 01–02** (выполнено): базовый Viewer/SDK, Playground, схемы `0.1/0.2/0.3`, CSG-адаптер Three.js, `editor-core`, `host-bridge`, конвертация RuBIM.
- **Stage 02.5** (текущая контрольная точка): BGD `0.4.0`, JSON-first ленивый каталог (`root/branch/search` без обязательной БД), ссылочные сборки с дедупликацией, `signals`/`behavior`/`displays` (пилот `EKF_MRVA_63A`), 4-уровневые `flows` (пилот `RUBIM_VENT_SLOT_DIFFUSER_KSD`), миграция 44 legacy-моделей с честным отчётом потерь, целевые профили, Importer SDK контракт, `configurationUI` + `BgdConfigForm` + минимальный `Form Designer`, точные механические fixtures (втулка, фланец, болт М8 с резьбой ISO 261, сборка), реальный браузерный E2E.
- **Stage 02.6** (опционально, по решению владельца): расширение геометрических примитивов (`revolve`, `sweep`, `fillet/chamfer`) для оставшихся 15 `partial-parity` legacy-объектов, углубление `Form Designer`, расширенные сборочные ограничения.
- **Standard-readiness gate**: подтверждённая полнота и непротиворечивость базового профиля стандарта, миграций, нейтральных IR и контрактов адаптеров. Версию `1.0` утверждает владелец.
- **Stage 03** (после gate): перенос файловой библиотеки в PostgreSQL (JSONB, revisions, content-addressed assets, search API), MCP и агентные инструменты поверх `@bgd/core`.
- **Stage 04**: двусторонние адаптеры FreeCAD / CadQuery / build123d (точные тела/сборки, STEP/FCStd, cross-kernel conformance).
- **Stage 05**: нативная генерация и обратное чтение Revit, Archicad, Renga, SketchUp, Blender и отображение `IrConfigurationUI` по возможностям хоста.
- **Stage 06**: AI SDK и нативные агентные плагины.
- **Stage 07**: AI-native 3D creation, обогащение импортов, процедурные сцены.
- **Stage 08**: независимый аудит архитектуры, безопасности, тестов, UX и CAD-геометрии.
