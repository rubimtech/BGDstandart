# Environment Snapshot

> **Historical snapshot (Stages 01–02).** Not current: on 2026-12-30 the local environment is Node.js `v24.15.0`, npm `11.16.0`, a git repository and local Chromium `1255` (see `reports/STAGE_02_6_REPORT.md`). Значения ниже сохранены как свидетельство среды Stage 01–02.

- **Node.js**: `v22.24.0`
- **npm**: `10.9.9`
- **Git**: не инициализирован в рабочей среде (`fatal: not a git repository`)
- **Ключевые установленные пакеты**:
  - `three-bvh-csg`: `0.0.19` (совместим с `three@0.187.0`)
  - `ajv`: `8.21.0` (Draft 2020-12 через `ajv/dist/2020.js`)
  - `vitest`: `5.1.2`
- **Playwright / headless browser E2E**: недоступен в контейнере сборки (статус браузерного E2E: `blocked`).
- **CAD SDK (FreeCAD / CadQuery / Revit)**: вне области Stage 01–02; актуально — `planned` (Stage 04 — FreeCAD/CAD, Stage 05 — native BIM по `docs/roadmap.md`).
