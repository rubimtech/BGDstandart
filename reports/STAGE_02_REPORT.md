# Stage 02 Report — Format Playground, Core 0.2, Analytical Fixtures

> **Historical report (Stage 02).** Нумерация Stage 03/04 ниже отражает план на момент Stage 02; актуальная карта — `docs/roadmap.md` (Stage 03 — Registry/MCP, Stage 04 — FreeCAD/CAD, Stage 05 — BIM).

## Сводка требований и статусов

| Требование | Статус | Проверяемое свидетельство |
|---|---|---|
| JSON Schema 0.2.0 (Draft 2020-12) и спецификация | `implemented & tested` | `spec/0.2/bgd.schema.json`, `spec/0.2/specification.md`, `tests/unit/core.test.ts` |
| Операции `extrude`, `rotate` (pivot), `linearPattern`, `intersect` | `implemented & tested` | `packages/adapter-three/src/builder.ts`, `tests/conformance/geometry.test.ts` |
| Профили с отверстиями, нормализация обхода и self-intersection | `implemented & tested` | `packages/core/src/profile-validation.ts`, `tests/unit/core.test.ts` |
| Материалы, `coarse`/`detailed`, `integer`/`boolean`, `constraints`, `rect`-порты | `implemented & tested` | `catalog/index.json` (9 × 0.2.0 объектов), `tests/conformance/geometry.test.ts` |
| Миграция `0.1.0 → 0.2.0` с `MigrationReport` | `implemented & tested` | `packages/core/src/migration.ts`, `tests/unit/core.test.ts` |
| 12 изолированных невалидных fixtures | `implemented & tested` | `lib/invalid-fixtures.ts`, `tests/unit/core.test.ts` |
| 8 аналитических fixtures для CAD conformance (`tests/fixtures/stage03-conformance.json`; имя файла историческое) | `implemented & tested` | `tests/conformance/geometry.test.ts` (DN100/200/315, rect duct, I-beam, anchor plate, window unit) |
| `@bgd/editor-core` (Undo/Redo, coalescing, safe delete, atomic rename) | `implemented & tested` | `packages/editor-core/src/index.ts`, `tests/unit/editor-core.test.ts` |
| Format Playground (`/playground`) + ленивый `BgdLightweightJsonEditor` | `implemented & unverified` | `app/playground/page.tsx`, `components/bgd/BgdPlayground.tsx` (браузерный E2E `blocked`) |

## Исправленные дефекты при верификации

1. `packages/core/src/expression.ts` — глубина вложенности считалась на каждом уровне приоритета операторов, что ломало выражение двутавра `(2 * B * Tf + (H - 2 * Tf) * Tw) / 100`. Исправлено: счётчик глубины увеличивается только на скобках, вызовах функций, унарных и степенных узлах.
2. `packages/core/src/profile-validation.ts` — проверка `hasSelfIntersection` переставлена перед `PROFILE_ZERO_AREA` для точной диагностики самопересекающегося полигона («бабочка»).
3. `catalog/structures/i-beam-profile.bgd.json` — исправлена ориентация двутавра (повороты `+90°` вокруг X и `+90°` вокруг Z), чтобы высота `H=240` шла по `+Z`, ширина полки `B=140` по `Y`, длина `L=900` по `X`.
4. `packages/host-bridge/src/index.ts` — расширен тип параметра `createRateLimiter(maxPerSecond: number)`.

## Проверенные команды

- `npm test` — `5 passed (5)`, `30 passed (30)` (`4.23s`).
- `npm run typecheck` — `exit 0` (`tsc --noEmit`).

## Оставшиеся задачи (не выполнялись согласно границам этапа)

- Stage 03: Registry/API/MCP; Stage 04: подключение CadQuery/build123d/FreeCAD для BRep-верификации и экспорта STEP/FCStd.
- Stage 05+: интеграция с Revit, Archicad, Renga, Blender.
- Автоматизированный браузерный E2E (Playwright) — `blocked` в текущем контейнере.
