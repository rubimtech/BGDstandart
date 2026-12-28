# Stage 01 Report — Viewer-first, Core 0.1, Synthetic Catalog, Embed SDK

## Сводка требований и статусов

| Требование | Статус | Проверяемое свидетельство |
|---|---|---|
| JSON Schema 0.1.0 (Draft 2020-12) и спецификация | `implemented & tested` | `spec/0.1/bgd.schema.json`, `spec/0.1/specification.md`, `tests/unit/core.test.ts` |
| Чистое ядро `@bgd/core` (без React/Next/Three/DOM) | `implemented & tested` | `packages/core/src/`, `tests/unit/boundaries.test.ts` |
| Безопасный парсер выражений и детерминизм IR/SHA-256 | `implemented & tested` | `packages/core/src/expression.ts`, `packages/core/src/hash.ts`, `tests/unit/core.test.ts` |
| Адаптер `@bgd/adapter-three` (реальный CSG, Z-up → Y-up) | `implemented & tested` | `packages/adapter-three/src/`, `tests/conformance/geometry.test.ts` |
| 9 синтетических объектов 0.1.0 в каталоге | `implemented & tested` | `catalog/index.json`, `tests/conformance/geometry.test.ts` |
| Standalone Viewer (`/`) с data-driven деревом и `?id=` | `implemented & unverified` | `app/page.tsx`, `components/bgd/BgdCatalogViewer.tsx` (браузерный E2E `blocked`) |
| `@bgd/viewer-sdk` (`BgdViewer`, контроллер, WebGL fallback) | `implemented & unverified` | `packages/viewer-sdk/src/BgdViewer.tsx`, `BgdViewport3D.tsx`, `BgdInspector.tsx` |
| `@bgd/host-bridge` (`postMessage` security contract) | `implemented & tested` | `packages/host-bridge/src/index.ts`, `tests/unit/host-bridge.test.ts` |
| Маршруты `/embed` и `/integration-demo` | `implemented & unverified` | `app/embed/page.tsx`, `app/integration-demo/page.tsx` (браузерный E2E `blocked`) |

## Проверенные команды

- `npm test` — `5 passed (5)`, `30 passed (30)` (`4.23s`).
- `npm run typecheck` — `exit 0` (`tsc --noEmit`).

## Ограничения

- Geometry output в Three.js имеет честный статус `tessellated-mesh` (не BRep и не нативная история САПР).
- Автоматический браузерный E2E (Playwright) не выполнялся (`blocked` из-за отсутствия headless-браузера в контейнере).
