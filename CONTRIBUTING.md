# Contributing to BGD

BGD invites CAD/BIM/CAE developers, engineers, manufacturers and AI-agent users to contribute independent, demonstrably correct implementations. Описание участия на русском; идентификаторы, API и имена операций — на английском.

## 1. Перед началом

1. Ознакомьтесь с [README](README.md), [AGENTS.md](AGENTS.md), [roadmap](docs/roadmap.md), [task graph](TASK_GRAPH.md), [governance](GOVERNANCE.md), [conformance](CONFORMANCE.md) и [лицензионными границами](LICENSE.md).
2. Найдите существующий Issue/задачу. Предложите короткий scope, workstream, зависимости, целевую платформу/версию и expected evidence. Если задача новая — сначала обсуждение; не дублировать существующий adapter/Core.
3. Согласуйте изменение публичного контракта через [RFC](BGD_RFC_PROCESS.md). Малые багфиксы не требуют отдельного RFC.
4. Зафиксируйте baseline SHA, ветку и git status. Работайте в своей ветке, не сбрасывайте чужие изменения. Не пушьте в main без разрешения владельца.

## 2. Локальная разработка

```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e
# или существующий npm run verify
```

Проверить реальные scripts в package.json на своём HEAD. E2E требует совместимый Chromium; внешние CAD SDK требуют отдельно описанную среду. Основной pipeline должен работать без library.db; необязательная legacy compatibility проверка отделена. Не отключать диагностику ради зелёного теста. Проверить clean checkout и lockfile. Не менять существующую библиотеку исходников без отдельной задачи.

## 3. Правила реализации

- Strict TypeScript, тестируемые небольшие модули, pure Core без DOM/JS runtime, Three.js, DB, filesystem, network и vendor APIs. Использовать текущие IR/repository/adapter contracts.
- Геометрия, units, координаты, tolerance, semantic IDs и parameter dependencies однозначны. Не выдавать mesh за BRep, статичный импорт за нативную параметрику, демо-поток за CFD.
- Для нового schema op: semantics, validation, migration, examples, IR, supported subsets, negative tests и updated capability matrix. Не исполнять произвольный код из BGD.
- Для нового адаптера: target version/SDK, mapping matrix, round-trip limitations, loss diagnostics, independent evidence. Профиль без запуска — contract-only.
- Для компонента: авторитетный JSON, минимальный reproducible example, источник размеров/портов, конфигурации, provenance и per-item license. Использовать dependency references; не дублировать сборки и типоразмеры.
- Для расчётного профиля: declared inputs/outputs, units, solver/version, applicability, независимый эталон, качество/неопределённость; external solver отделён от Core.
- Для AI-вклада: указать, какие артефакты были сгенерированы/проверены, какие известны допущения. Человек отвечает за соответствие scope и правам.

## 4. Issue и PR

Issue: title, stable task ID или proposed, problem/use case, affected contracts, expected/actual, reproduction, dependency, acceptance criteria, platform/version, source/fixture rights.

PR:
- ссылка на Issue/RFC/ADR и baseline SHA;
- краткое описание, scope/non-goals, compatibility и risks;
- changed files, commands/exit codes, test evidence, screenshots только если полезны;
- measured geometry/ports/behavior или relevant tests, known losses, blockers;
- миграции, docs/release notes, проверка лицензий зависимостей и ассетов.

Малые PR предпочтительнее гигантских переписок. Не коммитить node_modules, .next, caches, secrets, лишние binaries; локальные файлы и generated reports — только согласованные. Review и CI должны соответствовать точному SHA.

## 5. Лицензии, безопасность

Сохраняйте применимые notices и происхождение материалов, соблюдайте [LICENSE.md](LICENSE.md). Не отправляйте материалы, на которые у вас нет необходимых прав; не назначайте модели/ассету лицензию по умолчанию. При неясности использовать synthetic fixture с явно подтверждёнными правами или описать blocker. Уязвимости и приватные данные — непублично владельцу. Не отправляйте рабочие credentials; управляющие команды реального оборудования не включаются в тесты.

Merge/release и переход этапа — только после необходимых проверок и разрешения владельца. Состояние planned/contract-only/unverified/blocked не является неудачей, если указано честно.
