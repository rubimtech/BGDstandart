# BGD RFC Process

RFC (Request for Comments) — открытое предложение изменения стандарта или длительного интерфейсного контракта. ADR — запись принятого архитектурного решения. Использовать текущий docs/adr/, не создавать конкурирующие журналы.

## Когда RFC обязателен

Новая/изменённая семантика schema/IR, units/coordinates, feature/assembly/ports, expression language, version/migration policy, public SDK, target/solver/profile extension, dependency lock/packaging, Registry/MCP contract, automation/lifecycle boundaries, существенная безопасность или incompatibility. Исправление документации, локальный refactor и багфикс существующей семантики — обычный Issue/PR.

## Жизненный цикл

1. proposed: Issue с use case и разрывом возможностей; назначить ID после проверки дубликатов.
2. draft: автор готовит Markdown и минимальный пример, сравнивает alternatives; RFC не разрешает production реализацию.
3. review: Core + затронутые workstreams + domain reviewer (по необходимости), вопросы semantics/validation/tests/security/license.
4. accepted/rejected/deferred: явное решение владельца, recorded rationale; acceptance не равно код/релиз. Для accepted — ADR, task IDs, rollout/gates.
5. implementing: отдельный scoped PR, schema/version/migration и conformance evidence.
6. implemented/superseded: фактический SHA, tests, limitations, links. Не переписывать принятое решение; новый RFC/ADR supersedes.

Черновики допустимо вести в Issues или docs/rfc/ с согласованным именем RFC-NNNN-slug.md; не назначать задним числом номера существующим ADR. Новая операция не добавляется в стабильную schema, пока семантика и тесты не определены.

## Шаблон RFC

```markdown
# RFC-NNNN — Title
Status: proposed
Author / reviewers:
Workstream / task IDs:
Baseline SHA / schema / IR versions:
Affected contracts / dependencies:

## Problem and use cases
## Existing capabilities and actual gap
## Non-goals
## Proposed semantics (normative rules, units, IDs, limits)
## Schema/IR examples (valid, invalid, edge cases)
## Alternatives and tradeoffs
## Compatibility, versioning, migration
## Target profile mapping and loss diagnostics
## Evidence and conformance tests
## Security, resource limits, provenance/license
## Rollout, rollback and ownership
## Open questions / decision / ADR / final SHA
```

## Критерии качества RFC

- Не повторяет уже существующие behavior/assembly/flow/IR механизмы без доказанного разрыва.
- Ортогонален текущему Core; vendor-specific данные лежат в versioned profile namespace.
- Описывает differential behavior и unsupported cases; examples не подменяют нормативные правила.
- Определяет тестируемые инварианты, независимые эталоны, tolerances и negative cases.
- Не обещает нативную точность из mesh, не включает секреты/операционные полномочия в portable definition.
- Не открывает следующий этап в обход [roadmap](docs/roadmap.md), [governance](GOVERNANCE.md) и [conformance](CONFORMANCE.md).
