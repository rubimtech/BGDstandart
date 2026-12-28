# Changelog

## 0.2.0 — Stage 01 + Stage 02 (BGD Viewer, Core 0.2, Playground, SDK)

### Added
- **Specifications**: JSON Schema Draft 2020-12 для `0.1.0` и `0.2.0` (`spec/0.1/`, `spec/0.2/`).
- **@bgd/core**: безопасный вычислитель выражений (без `eval`/`Function`), детектор дублирующихся JSON-ключей, валидация через Ajv 2020-12, миграция `0.1.0 → 0.2.0`, валидация профилей (CCW/CW, self-intersection, hole-inside-outer), топологическая сортировка параметров и DAG, ограничения (`constraints`), канонический IR и SHA-256 хеш.
- **@bgd/adapter-sdk & @bgd/adapter-three**: реальные булевы операции `subtract`/`union`/`intersect` через `three-bvh-csg`, `extrude`, `rotate` с pivot, `linearPattern`, оценка объёма с явным флагом точности.
- **Catalog & Fixtures**: 18 синтетических моделей (9 × `0.1.0`, 9 × `0.2.0`), манифест `catalog/index.json`, 12 изолированных невалидных fixtures (`lib/invalid-fixtures.ts`), 8 аналитических fixtures для Stage 03 (`tests/fixtures/stage03-conformance.json`).
- **@bgd/editor-core & @bgd/host-bridge**: Undo/Redo с coalescing, безопасное удаление/атомарное переименование узлов, защищённый `postMessage`-протокол с точным сопоставлением `origin`, `sessionId`, `instanceId`, лимитом размера/частоты и `readOnly`.
- **@bgd/viewer-sdk & UI Routes**: `/`, `/playground`, `/embed`, `/integration-demo` с единым `BgdViewer` и лёгким JSON-редактором без Monaco.
- **Tests**: Vitest-набор из 5 файлов (30 тестов: core, CSG conformance с raycast-пробами полостей, editor-core, host-bridge, package boundaries).

### Fixed
- Исправлен расчёт глубины вложенности парсера выражений (подсчёт только на скобках, вызовах функций, унарных и степенных узлах вместо каждого уровня приоритета).
- Проверка `hasSelfIntersection` вынесена перед `PROFILE_ZERO_AREA`, чтобы симметричные самопересекающиеся полигоны («бабочка») корректно диагностировались как `PROFILE_SELF_INTERSECTION`.
- Исправлена ориентация двутавра в `catalog/structures/i-beam-profile.bgd.json` (повороты `+90°` вокруг X и `+90°` вокруг Z).
