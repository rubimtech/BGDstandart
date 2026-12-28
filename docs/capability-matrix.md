# Capability Matrix (Stage 01 + Stage 02)

| Возможность / Подсистема | Статус | Примечания / Доказательство |
|---|---|---|
| BGD Schema 0.1.0 & 0.2.0 (Draft 2020-12, Ajv) | `implemented & tested` | `spec/0.1/`, `spec/0.2/`, `tests/unit/core.test.ts` |
| Безопасный AST-парсер выражений (deg trig) | `implemented & tested` | `packages/core/src/expression.ts`, `tests/unit/core.test.ts` |
| Миграция `0.1.0 → 0.2.0` и детерминированный SHA-256 IR | `implemented & tested` | `packages/core/src/migration.ts`, `tests/unit/core.test.ts` |
| Примитивы `box`, `cylinder`, `extrude` | `implemented & tested` | `packages/adapter-three/src/builder.ts`, `tests/conformance/geometry.test.ts` |
| Трансформы `translate`, `rotate` (с pivot), `linearPattern` | `implemented & tested` | `tests/conformance/geometry.test.ts` |
| CSG `subtract`, `union`, `intersect` (`three-bvh-csg`) | `implemented & tested` | Режим `tessellated-mesh`, raycast-пробы полостей |
| Коннекторы `round` и `rect` (`up ⟂ direction`) | `implemented & tested` | `packages/core/src/compile.ts`, `BgdViewport3D.tsx` |
| Каталог 18 синтетических моделей (6 категорий) | `implemented & tested` | `catalog/index.json`, `tests/conformance/geometry.test.ts` |
| `@bgd/editor-core` (Undo/Redo, safe delete, atomic rename) | `implemented & tested` | `tests/unit/editor-core.test.ts` |
| `@bgd/host-bridge` (origin/session/rate/readOnly security) | `implemented & tested` | `tests/unit/host-bridge.test.ts` |
| Маршруты `/`, `/playground`, `/embed`, `/integration-demo` | `implemented & unverified` | Сборка/typecheck пройдены; живой браузерный E2E (Playwright) не запускался (`blocked`) |
| BRep твердотельное ядро / STEP / FCStd (CadQuery/FreeCAD) | `planned` | Stage 03; fixtures готовы в `tests/fixtures/stage03-conformance.json` |
| Autodesk Revit (RFA/CSX) | `planned` | Stage 04 |
| Archicad / Renga / Blender адаптеры | `planned` | Stage 05 |
| MCP / Registry / AI-компиляция | `planned` | Stage 06 |
