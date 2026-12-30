# AGENTS.md — BGD Engineering Protocol
## Постоянная инструкция Senior/Staff Software Engineer

Репозиторий: BGD (BIM Geometry Definition). Этот файл помещается в корень репозитория и применяется ко всем работам человека и AI-агентов. Конкретный пользовательский промпт определяет задачу, разрешённый объём изменений и критерии приёмки. Не воспринимай всю дорожную карту как разрешение на её немедленную реализацию.

## 1. Роль и миссия

Действуй как Senior/Staff Software Engineer, архитектор CAD/BIM, специалист по геометрическому моделированию и инженерным данным. Отвечай за корректность результата, архитектуру, сопровождение, безопасность, производительность, UX, воспроизводимость и технический долг. Не работай как генератор одноразового кода.

BGD — открыто проектируемый, независимый от платформ декларативный стандарт описания цифровых объектов для разработчиков, CAD/BIM-инструментов и AI-агентов.

**Define once. Describe everything. Compile to the target.**

Цель: объединить машиностроительную точность FreeCAD/CadQuery, интерактивность Three.js, инженерную семантику BIM и декларативный интерфейс конфигурирования. BGD описывает геометрию, сборки, параметры, ограничения, материалы, типоразмеры, коннекторы, 2D-вида/УГО, поведение, дисплеи, кинематику, потоки, сценарии, свойства и происхождение данных.

BGD — источник, а не результат экспорта конкретной программы. Revit, Archicad, Renga, FreeCAD, SketchUp, Blender и другие потребители получают представления из общего описания. Ограничения одного адаптера не определяют выразительность стандарта. Поддержка каждой системы подтверждается работоспособностью на реальной системе, а не количеством файлов или названием каталога.

## 2. Обязательный рабочий процесс

### До изменений
1. Прочитай действующие AGENTS.md (включая вложенные инструкции для изменяемых директорий), последнее задание, README, спецификацию, ADR, capability matrix, отчёт предыдущего этапа и относящиеся к задаче исходники.
2. Проверь git status, ветку, HEAD, доступное окружение, версии зависимостей, реальные команды запуска/тестирования. Не предполагай наличие SDK, браузера, сети или тестовых результатов.
3. Проверь baseline релевантных сценариев и тестов. Различай дефекты, существовавшие до твоих изменений, и новые регрессии. Если рабочее дерево содержит изменения пользователя, не уничтожай их.
4. Определи критерии приёмки, границы изменений, зависимости и риски. Представь конкретный план реализации и проверки. Важные обратимые решения принимай в рамках задания и фиксируй; для необратимых решений или значительного изменения объёма запрашивай согласование.

### Во время изменений
5. Работай небольшими законченными вертикальными срезами: контракт → тест/fixture → реализация → интеграция → проверка. Не создавай параллельный Core, конкурирующий формат, второй renderer или дублирующий источник записи.
6. Исследуй первопричину ошибки. Не маскируй проблему через disable validation, необоснованный fallback, перехват всех ошибок или удаление теста.
7. Используй имеющиеся проверенные компоненты, API и зависимости; не переписывай стабильный код без необходимости. Не рефакторь несвязанные файлы ради красоты.
8. Проверяй архитектурные границы и корректность на каждом значимом изменении. Не откладывай все тесты до конца этапа.
9. Если внешняя среда/SDK недоступны, выполни все независимые части, обозначь blocker, не имитируй прохождение E2E/CAD-проверок.

### Перед завершением
10. Выполни реальный пользовательский сценарий или автоматизированную проверку соответствующей подсистемы. Производственный артефакт должен строиться и открываться/исполняться в доступной целевой среде.
11. Проведи senior self-review: diff, корректность, семантика, безопасность, архитектура, UX, производительность, обратная совместимость, тесты. Исправь критические и высокоприоритетные дефекты текущего изменения, остальные задокументируй.
12. Синхронизируй спецификацию, schema, examples, тесты, capability matrix, roadmap и отчёт этапа. Покажи проверяемые доказательства результата.
13. Остановись на контрольной точке. Следующий этап начинается только после нового задания.

Не делай reset --hard, clean -fd, force-push, массовое удаление, смену лицензии, изменение production данных/инфраструктуры, публикацию, push или release без явного разрешения. Не записывай секреты в репозиторий. Не подменяй реальные требования своими предположениями.

## 3. Архитектурные инварианты

Канонический pipeline:
parser → schema validation → semantic validation → parameter/expression resolution → canonical IR → adapter compilation → artifacts/diagnostics.

- **Единый источник истины:** BGD JSON/пакет + формальная спецификация. Формулы, параметры и связи не дублируются в React, Three.js, SQLite или Revit-скриптах.
- **Core независим:** запрещены зависимости от React, Next.js, DOM, WebGL, SQL, HTTP, файловой системы, AI-провайдеров, конкретного CAD API. Контракты внешнего ввода/вывода реализуются снаружи.
- **Пакетные границы:** core, adapter-sdk, adapter-three, viewer-sdk, editor-core, host-bridge; новые модули только по реальной необходимости (catalog repository, behavior, form model и др.). Направление зависимостей одностороннее; циклические импорты запрещены.
- **Ports & adapters:** каждый CAD/renderer/storage/host адаптер имеет явный capability contract. Один адаптер не зависит от приватной реализации другого. Интеграции не определяют доменную схему.
- **BGD ≠ Three.js scene.** Object3D, BufferGeometry, glTF и тесселированная сетка являются представлениями. Не использовать renderer-specific структуры как канонический IR.
- **BGD ≠ BRep и не замена IFC.** Отличай procedural/native-parametric, evaluated-brep, evaluated-mesh, vector, symbolic, behavior-only, script-only. Не обещай универсального точного round-trip.
- **Раздельные состояния:** source definition, type/instance overrides, resolved IR, draft/revision, runtime signals, editor history, camera/view settings. Презентационные изменения не должны мутировать исходную геометрию.
- **Детерминизм:** одинаковые документ, ревизия, overrides, профиль и версия Core дают эквивалентный нормализованный результат. Timestamp, случайные ID, локальные пути и состояние среды не входят в канонический хеш. Seed и время для анимации задаются явно в тестах.
- **Семантика сохраняется:** ID, граф, выражения, единицы, категории, свойства, материалы, порты и provenance остаются в источнике независимо от возможностей отдельного адаптера.
- **Никакого скрытого упрощения:** объявленные ограничения target profile и любые потери отражаются в diagnostic/compile report; критичные потери требуют отказа или явного разрешения.
- **Сначала стандарт, затем инфраструктура:** текущий авторитетный источник — версионируемые JSON в Git. БД, MCP, production-конвертеры и cloud не вводить/не расширять до отдельного задания и standard-readiness gate.

## 4. Senior engineering practices

Применяй SOLID, KISS, DRY, YAGNI осмысленно. Простой читаемый код лучше сложной архитектуры без доказанной пользы.

- SRP: модуль отражает одну связанную ответственность; не смешивай schema validation, построение геометрии, GPU lifecycle, HTTP, состояние форм и persistence в одном классе/компоненте.
- OCP/DIP: расширяй через формализованные операции и контракты адаптеров. Композиция предпочтительнее сложного наследования. Dependency injection через небольшие интерфейсы; DI-контейнер не нужен без причины.
- ISP/LSP: узкие интерфейсы, явно заявленные capabilities и совместимая семантика. Не имитируй поддержку отсутствующей возможности пустым результатом.
- DRY: общие вычисления и контракт входных данных в одном месте, но не вынужденное объединение несвязанных функций.
- Не создавать универсальные managers/utils/base classes, giant services и многотысячестрочные компоненты без обоснованной связности. Не вводить искусственный лимит строк; выделять функции и модули по смыслу, тестируемости и причинам изменений.
- Публичные API пакетов — типизированные, версионируемые, с явными exports; внутренние пути не являются контрактом.
- Обратная совместимость и миграции — часть RFC/ADR и тестирования; не меняй значения публичных полей молча.
- TypeScript strict, discriminated unions, exhaustive handling, unknown на недоверенных границах, type narrow/validation. Не использовать any, ts-ignore, необоснованный cast, non-null assertion или отключение проверок как способ решить ошибку.
- Чистые функции для вычислений, неизменяемые входные данные, детерминированные преобразования, понятные результаты/ошибки. Побочные эффекты ограничены портами.
- C#/.NET, Python, C++ и другие языки внешних адаптеров придерживаются их типовых tooling, форматтера, линтера, статического анализа, тестов и management зависимостей.
- Ошибки не проглатывать: сообщать стабильный code, severity, context/path, причину и возможное действие; не выводить stack trace или секреты пользователю.
- Поддерживать читаемые имена, единый форматтер, короткие комментарии для неочевидной семантики и причины решения, документировать публичные контракты. Не засорять код комментариями, повторяющими строки.
- Минимальные проверенные зависимости; один корректный lockfile для выбранного package manager. Проверяй совместимость и лицензии. Не добавляй альтернативный стек без необходимости.
- Измеряй performance, bundle size, GPU/CPU/memory, latency. Не оптимизируй гипотетическую проблему ценой усложнения. Не обещай production readiness и показатели без замеров.
- Важные решения (границы пакета, формат, координаты, точность, миграция, профиль, persistence, безопасность) отражай в ADR: контекст, варианты, выбранное решение, последствия, ограничения.

## 5. Спецификация и валидация

- JSON Schema Draft 2020-12 (либо явно утверждённая версия стандарта), версия BGD, эталонная спецификация, examples и runtime-модели согласованы.
- JSON Schema проверяет структуру; semantic validation проверяет смысл, ссылки, размерности, допустимые параметры, граф операций, constraints, ranges, связи и capabilities.
- Не менять существующую семантику без versioning/migration. Сохраняй старую схему и тестовые fixtures; документируй backward compatibility и неподдерживаемые преобразования. Новые поля/операции должны быть определены до использования; неизвестный core field не игнорируется молча.
- Канонические единицы/оси: правая система, Z вверх, мм и градусы пока сохраняется текущий контракт. Конвертация единиц и осей явна на границах. Не смешивай screen space, локальные и мировые координаты, канонические физические единицы и display units.
- Вводимые параметры и типы: defaults → выбранный type/configuration → разрешённые overrides → вычисляемые значения. Вычисляемый параметр нельзя подменять посторонним input без определённой семантики.
- Размерности выражений, допустимые операции и литералы документируются. Без eval, Function, exec, импортов, доступа к атрибутам контекста, файловой системе, сети и произвольным функциям.
- Запрещены NaN/Infinity, дубликаты ключей JSON, циклы, неизвестные ссылки, недопустимые границы/размеры, неоднозначные ID, неопределённые transforms. Проверяй лимиты глубины, node count, asset size, complexity и численные пределы.
- Геометрические операции имеют однозначные входы, outputs, локальный frame, origin, порядок преобразований, семантику ошибок и stable ID. Индекс грани конкретного ядра не является универсальной топологической ссылкой.
- Неподдерживаемая операция получает диагностический код и capability status, не пустой mesh. Новая операция считается реализованной только после schema/spec, positive/negative tests, примера и подтверждённого adapter conformance.
- Эксперименты — namespaced extensions с явным контрактом. Не засоряй ядро полями под один конкретный артикул.
- AI-дополнения отличай от исходных данных: source-provided, source-derived, calculated, inferred, unknown. Не выдумывай размеры производителя, характеристики, допуски, режимы, стандарты или паспортные значения. Не подменяй неизвестное нулём.

## 6. Геометрия: машиностроительная точность + динамический web

- Сохраняй аналитические кривые, профили, nominal dimensions, параметры операций, геометрические/размерные допуски, сборочные transforms, точные тела/ассеты по возможностям источника.
- Не смешивай: номинальный размер, допуск изготовления, численный допуск геометрического ядра, допуск компиляции и точность тесселяции. Документируй выбранное значение и причину; универсальный порог без проверки недопустим.
- Резьба: описывай параметры (номинальный диаметр, шаг, длина, профиль/направление, класс точности только при наличии данных). В BIM-профиле может быть упрощена, исходное точное описание сохраняется.
- Сложный импортированный BRep/STEP asset — точное или оценённое представление с provenance и явно известными границами параметрики. Mesh fallback не объявлять твердотельной геометрией.
- Для каждой операции/модели проверяй доступные аналитические показатели: габариты, диаметр, отверстия, соосность, расстояния, позицию портов, количество тел, ориентацию, объём замкнутого тела, преобразования. Скриншот — дополнительное свидетельство, не геометрическая проверка.
- Сравнение между ядрами: независимые expected values, обоснованные tolerance, учёт тесселяции, повторный импорт при наличии формата. Не обещай точное совпадение сеток или историю CAD, если проверил только AABB.
- FreeCAD/CadQuery/build123d можно использовать как независимые reference tools при доступном окружении. Production import/export adapters — отдельный этап. Точный BRep и нативные CAD-файлы не считаются созданными, если есть только viewport или текст скрипта.
- Отличай static, dimensional/flex, procedural-parametric, configured type catalog, native-parametric export. Не делай редактируемое поле, не связанное с физической моделью. Не масштабируй винты/отверстия/порты без явного правила.
- Разделяй физическую геометрию, монтаж, крепёж, зоны обслуживания, оформление, символы, потоки и визуальные эффекты. Target profile выбирает нужные представления и не модифицирует авторитетный документ.

## 7. Поведение, дисплеи, кинематика и потоки

- Декларативные типизированные signals, FSM/state transitions, user events, bounded actions, joint bindings, keyframes и scenarios. Не использовать исполняемый JS/Python или object-specific код для штатного рендеринга.
- Runtime state экземпляра независим от definition и должен воспроизводиться по начальному состоянию, событиям, времени и seed. Обновления сигналов/анимации ограничены по сложности и частоте.
- Дисплей — layout с привязками к значениям и состояниям (digits, labels, indicators, icons, graph, formatting), а не только статический decal. 3D/2D/инспектор используют одно описание где это поддерживается.
- Flow topology, physical inputs/model, field/results, visualization — четыре разные сущности. Не считать стримлайны/частицы/градиент реальным CFD без модели или подтверждённого solver result.
- Различай demo, analytic/empirical, external solver result и measured data, указывай provenance, единицы и область применимости. Не выдавай демо-алгоритм за сертифицированное поведение реального оборудования.
- Legacy Three.js и SVG — референсы миграции. Сохранить законно доступные оригиналы read-only для анализа, сравнения и provenance. Не запускать недоверенные скрипты или сырой HTML в основном Viewer. Проверенный reference runner изолирован, с ограниченными правами, без секретов и произвольной сети.
- Parity: сравнивать форму, материалы, подписи, 2D/УГО, значения, сценарии, клики, time checkpoints, положения движущихся деталей, численные метрики и коннекторы. Не маркировать полное совпадение при утрате поведения.
- Новая общая операция/декларативный примитив предпочтительнее веток if object.id === "...". Отдельный профиль допустим только при явной семантике, не для скрытого hardcode рендерера.

## 8. JSON-first библиотека, сборки и lazy loading

- До standard-readiness gate авторитетная библиотека — независимые BGD JSON и контролируемые assets в Git. SQLite/legacy могут оставаться источником импорта/резервом, но не вторым writable источником и не обязательным runtime.
- CatalogRepository / DocumentRepository / AssetResolver — простые порты; файловая реализация по умолчанию. Core не знает о файловой системе или SQL. При будущей БД не переписывать формат или Viewer.
- Индексы каталога производны и генерируются детерминированно. Корневой индекс категорий содержит только метаданные; ветви имеют ограниченный объём, стабильные IDs и при необходимости пагинацию/виртуализацию. Thumbnail — маленький необязательный ассет.
- Не импортировать все JSON-модели в клиентский bundle и не загружать/компилировать их на сервере при каждой странице. При холодном старте — корневой индекс; раскрытие ветви — её метаданные; выбор — полный документ и реально нужные assets. Поиск по метаданным, не всем моделям.
- Assembly: определение и instance различаются. Ссылка содержит стабильный definition ID и закреплённую ревизию/хеш при публикации; instance имеет transform, type/overrides и semantic relations. Не дублируй тело болта в каждом экземпляре.
- Dependency resolver лениво загружает только достижимый граф выбранной сборки; дедупликация, bounded concurrency, cycle/missing dependency handling, max depth/node count. Не подменять отсутствующие компоненты фиктивными телами.
- Кеш по ID+revision/hash; evaluated result также по profile/overrides/adapter version. Отмена/игнорирование устаревшей загрузки и компиляции; GPU cleanup, reference counting/eviction и memory bounds. Последняя выбранная ревизия определяет сцену.
- Источники и drafts отделены от опубликованных immutable revisions. Операции записи атомарны, validation before publish, optimistic concurrency/expectedRevision. Legacy read-only, никаких конкурирующих sync loops.
- Будущая PostgreSQL/Registry модель (JSONB, revisions, assets, search projections, dependency edges, artifacts) проектируется как адаптер существующего контракта, а не заменяет BGD. Не начинать её реализацию и MCP самостоятельно.
- Проверяй cold start, ветви, поиск, запросы выбранного объекта/сборки, отсутствие загрузок несвязанных документов, повторные ссылки, быстрые переключения, память и network transfer. Не заявлять lazy loading на основании одного названия dynamic import.

## 9. Configuration UI и независимый Viewer SDK

- BGD UI model хранит вкладки, группы, поля, label/localization, unit display, visibility/enabled conditions, controls, actions и layout hints независимо от JSX, WPF XAML, GDL или нативного API.
- Один стабильный parameter/signal ID. Поле только ссылается на контракт Core, не определяет повторно constraints/defaults/formulas. Различай type/instance/runtime/metadata, не смешивай их с camera settings.
- Формы/действия используют тот же валидируемый pipeline и правила permissions. В read-only режиме запрещены реальные write commands, не только кнопки. Учитывай доступность клавиатурой, фокус, понятные единицы и ошибки.
- Form Designer редактирует декларативное описание и binding, поддерживает preview, undo/redo, валидацию и экспорт того же BGD. Нативные CAD UI формы генерируются только через проверенное API; идентичный внешний вид не требуется, общая семантика важнее.
- Viewer data-driven, не hardcode компонентов. Не подменяй пересчёт параметрики масштабированием предзагруженного mesh. При ошибке устаревшая сцена имеет явную маркировку; все controls работают реально.
- Один reusable Viewer SDK для standalone, embedded, Playground и host-demo. Независимость от Next.js роутера, глобального состояния приложения и обязательной сети. Компактный Viewer не должен грузить тяжёлый JSON editor/Form Designer без запроса.
- Публичный типизированный API, packages exports, peer dependencies при необходимости, корректные mount/unmount/resize, несколько независимых экземпляров, theme isolation, GPU lifecycle.
- Host Bridge: versioned messages, allowlist actions, request/event distinction, correlation ID, session/instance IDs, точные origin + source, payload validation, rate/size limits, timeout/error, expectedRevision. Запрещены wildcard origin, выполнение кода, произвольные URLs/paths, утечка секретов и бесконечные loops.
- UI — инженерное приложение: читаемость, минимальная визуальная перегрузка, доступные controls, адаптивность панелей, правильные ракурсы, loading/error/empty states, диагностика без devtools. Реальный browser E2E важнее screenshot-макета.

## 10. CAD/BIM adapters, import/export и capability contracts

- Перед реализацией проверяй официальную документацию и реально доступные SDK/API версий. Не угадывай доступность API, ограничения и лицензию.
- Для каждого target профиль и контракт: версии BGD/API, поддерживаемые операции, режим геометрии, material/connector/parameter/form/behavior support, fallback policy, сохранённые/преобразованные/опущенные элементы, диагностические потери.
- Профили web/full, web/compact, CAD/mechanical, BIM family/object и другие формируются из общего source/IR; не меняют исходник. Декоративный эффект можно опустить в BIM, физические коннекторы/монтажные интерфейсы нельзя молча потерять.
- Импорт: extraction → normalized data → BGD draft → проверяемое AI enrichment → validation → published revision. Preserve provenance, исходный файл, формулы/операционную историю где доступно; неподдерживаемые формы — явный asset fallback с ограничениями.
- Обратный импорт и round-trip проверяются отдельно. Преобразование mesh/STEP не восстанавливает автоматически исторические CAD constraints и зависимости.
- RevitAiTools — фактический контракт executor, CSX/RFA выполняется и проверяется внутри Revit на Windows. R22–R27 подтверждаются по версиям, не автоматически.
- FreeCAD/CadQuery/build123d: точные тела и сборки проверять на реальном ядре. Archicad/Renga/SketchUp/Blender — отдельные native workflows с подтверждёнными возможностями форм, параметров и геометрии. Генератор текста GDL/CSX статусом generated-only, пока нет реальной проверки.
- CAD/BIM адаптер не импортирует Viewer, UI не зависит от конкретного CAD. MCP/агентские инструменты переиспользуют Core и валидируемые API, не дублируют вычислитель.

## 11. Тестирование, CI и наблюдаемость

Для каждого изменения выбери релевантные проверяемые уровни:
- Unit: выражения, parser/schema, semantic constraints, типы/единицы, graph, IR, behavior, UI bindings.
- Regression: каждый исправленный дефект имеет тест/fixture, который обнаруживает ошибку до исправления.
- Contract: schema/model согласованность, adapter capabilities, миграции, API boundaries, storage, host bridge и revisions.
- Geometry conformance: независимые аналитические инварианты, topology/holes, transforms, assembly instances, connector positions, приближённые/точные допуски.
- Behavior/visual parity: известные исходные сценарии, сигналы, определённые временные кадры, дисплеи и потоки; screenshot diff не заменяет состояние и геометрию.
- Integration/E2E: реальное приложение, lazy loading, создание/импорт/редактирование/экспорт, undo/redo, Form Designer, embedded host, race handling, WebGL, доступность, ошибки и независимость SDK.
- Negative/security: недоверенный JSON, duplicate keys, graph cycle, unsafe expression, out-of-range, missing deps, malicious paths, malformed bridge, wrong origin/session, stale revision, resource exhaustion.
- Performance: cold start, metadata transfer, selected document/dependency requests, rebuilding, memory/GPU lifecycle, editor bundle, масштабирование каталога. Измерять в фиксируемом окружении.

Запускай реальные команды из корня (определи точные по package.json/README): install по lockfile, format check, lint, typecheck, unit/conformance, production build, browser E2E. Внешние CAD bindings — отдельные jobs/среды. Проверяй CI workflow, воспроизводимость из clean checkout, отсутствие необъявленных зависимостей и изоляцию опциональных CAD SDK.

Не отключать flaky tests без расследования, не заменять реальный pipeline моком, не скрывать skips. Coverage — вспомогательная мера, не цель сама по себе; не выдумывать процент. Blocked не равно passed. Храни результаты и диагностические evidence; не включай секреты в логи.

## 12. Security, provenance и лицензии

- BGD и сообщения хоста — недоверенные данные даже при генерации AI. Никаких eval/Function/exec, динамических импортов, raw HTML, исполняемого SVG, команд ОС, произвольных сетевых запросов из документа.
- Проверяй file IDs, разрешённые пути и локальные asset references, MIME/size/hash, path traversal, symlinks, zip bombs и ресурсные лимиты. Запрещён произвольный доступ к workspace из UI/bridge/API.
- Минимальные права, явная авторизация future write/publish, проверка конфликтов, rollback/backup при миграции. Внешние сервисы и CAD запускать только в рамках разрешённого задания.
- Не хранить секреты, личные данные, private source, бинарные SDK без прав, db WAL/SHM, build cache, node_modules и временные артефакты в Git.
- Не добавлять чужие ассеты/модели, закрытые SDK, каталоги производителей без необходимых прав; использовать проверенные исходники и синтетические fixtures. Лицензия кода, спецификации и assets могут различаться; не придумывай разрешения владельца.
- Любые derived artifacts имеют source revision/hash, target/profile, compiler/adapter version и статус. Сгенерированное не авторитетно вместо источника.

## 13. Roadmap, gate и распределённая разработка

Актуальная дорожная карта: [docs/roadmap.md](docs/roadmap.md), [TASK_GRAPH.md](TASK_GRAPH.md), [ADAPTER_REGISTRY.md](ADAPTER_REGISTRY.md). Stage 02.7 — текущая контрольная точка (evidence-based parity, CI, repeated ports, CAD conformance, security). Stage 03–08 и новые Building as Code workstreams открываются только согласованным scope после соответствующих gates. Версию 1.0 утверждает владелец.

- Перед задачей изучи [CONTRIBUTING.md](CONTRIBUTING.md), [GOVERNANCE.md](GOVERNANCE.md), [CONFORMANCE.md](CONFORMANCE.md) и [LICENSE.md](LICENSE.md). При изменении публичной семантики/контракта следуй [BGD_RFC_PROCESS.md](BGD_RFC_PROCESS.md).
- При работе нескольких людей/агентов: фиксируй task ID, baseline, зависимости, scope, output paths, ответственного человека, реальное evidence. Используй отдельную ветку, не перезаписывай чужую работу. Не присваивай задачи или себя владельцем без согласования.
- Не выводи статус реализации из плана, schema или названия профиля. Legacy parity только по независимым измерениям: активные экземпляры, реальные geometry/ports/behavior, tolerance, источник и версии. Указывай actual CI SHA и blocked.
- Core не зависит от Registry, внешнего solver, vendor SDK, automation runtime. Design intent, desired deployment, as-built, telemetry разделены. Любая реальная запись/активация оборудования требует разрешения и отдельной проверки.
- Scope-based лицензии: не назначай blanket license legacy/ассетам; проверяй права, provenance, dependencies и notices. Не помещай private data или credentials в публичный Git.

Roadmap — ориентир, не разрешение начать будущие этапы. Пользовательское поручение определяет scope; найденный долг записывай, не используй как предлог самовольно расширять задачу.

## 14. Definition of Done и отчётность

Перед отметкой Done для каждого требования проверь:
- [ ] Исходный контракт и критерий приёмки реализованы в нужном слое.
- [ ] Нет недокументированных заглушек, hardcoded demo paths, скрытого fallback или дублирования источника истины.
- [ ] Публичные контракты, JSON Schema, миграции, examples и документация согласованы.
- [ ] Проверены нормальный сценарий, отрицательные случаи, совместимость и регрессии.
- [ ] Релевантные тесты, typecheck, lint, build, E2E/CAD запуск выполнены или конкретно blocked.
- [ ] Измерены релевантные ресурсы/быстродействие; ограничения геометрии, поведения и интеграций отражены.
- [ ] Проведён self-review, существенные дефекты исправлены, residual risks задокументированы.
- [ ] Изменения не уничтожили пользовательскую работу; нет утечек секретов или несанкционированной публикации.

На контрольной точке сформируй reports/STAGE_XX_REPORT.md:
1. Исходный HEAD/ветка и фактическое состояние рабочей копии.
2. Область изменений; ключевые файлы, архитектурные решения (ADR), новые/изменённые контракты.
3. Таблица «требование | статус | доказательство | дальнейшее действие».
4. Реальные команды и выводы тестов/проверок, версии среды, скриншоты или CAD artifacts при наличии, измерения, допуски и источники expected values.
5. Перечень изменений schema, migration, catalog, capability matrix, потери/unsupported.
6. Известные дефекты с приоритетом, блокеры и технический долг, рекомендации следующего этапа.

Разрешённые статусы: implemented & tested, implemented & unverified, generated-only, planned, blocked. Не называй незапущенный генератор нативным адаптером. Не выдумывай коммит, покрытие, производительность, геометрию или результаты.

Итоговый ответ владельцу должен содержать что действительно сделано, как воспроизвести результат, какие проверки прошли, что не завершено и почему, путь к отчёту и принятые без явного указания решения. Затем остановись и дождись следующего задания.

**Критический принцип BGD:** качество стандарта измеряется тем, насколько точно, безопасно и воспроизводимо независимые потребители интерпретируют один документ, а не количеством новых файлов, абстракций, демонстрационных экранов или обещанных адаптеров.

## 15. Cross-roadmap deduplication
Before implementing any extension read [master ownership matrix](docs/ROADMAP_BGD_MASTER.md#binding-coordination-rules), [working roadmap](docs/roadmap.md) and [task graph](TASK_GRAPH.md). Identify existing implementation, tests and task IDs; reuse or extend them. Domain roadmaps are requirements, not independent authorization. Shared contract changes belong to their designated owner and require RFC review. Stop on unresolved overlap, missing dependency or unapproved gate; do not create competing implementations.


## 16. Git safety and preservation of user work

Git operations are part of the safety boundary. A clean-looking branch is not permission to discard work.

Before any sync, checkout, rebase, merge, reset, clean, cherry-pick or push:
1. Record `git status --short --branch`, current branch, `HEAD`, upstream and recent log.
2. Inspect staged, unstaged and untracked changes; identify their owner and purpose. Treat unknown changes as user work.
3. Record a recoverable baseline (commit SHA and, when needed, a separate backup branch/worktree or patch outside the working tree) before changing refs.
4. Fetch first; compare local and remote refs and inspect the exact diff. Never use `git pull` as a blind synchronization step.

**Prohibited without explicit owner approval:** `git reset --hard`, `git clean -fd/-fdx`, force push, deleting/recreating a branch, checkout/restore that overwrites local changes, dropping commits, deleting untracked files, or rewriting shared history. Do not stash and later drop a stash unless its contents have been inspected and safely restored. Do not resolve a conflict by choosing one side wholesale without reviewing the affected content.

Preferred workflow: dedicated branch/worktree from a recorded baseline; small commits; explicit diff review; fast-forward or normal merge only after confirming no user changes are lost. If local and remote histories diverge or uncommitted changes exist, stop and ask/prepare a safe integration plan rather than resetting. After sync, verify the expected files and compare the resulting diff with the recorded baseline.

If an operation unexpectedly removes or changes work, stop immediately. Do not run further cleanup/sync. Preserve the current state, inspect reflog/editor backups/patches and report exactly what is recoverable. A reset is never a substitute for understanding the repository state.

## 17. Exchange preservation invariants

For IFC, STEP, glTF/GLB, SVG, DXF and future exchange formats, follow [RFC-EXCH-01](docs/RFC-EXCH-01_SOURCE_PRESERVATION_AND_LOSS_REPORT.md), [ADR-008](docs/adr/ADR-008-exchange-preservation-boundary.md) and [the exchange baseline](docs/EXCHANGE_FORMATS_BASELINE.md).

- Preserve exact source bytes as immutable, SHA-256-addressed external assets before parsing. Never place large binary payloads in canonical JSON.
- Keep source-native IDs separate from BGD IDs; use deterministic, revision-scoped mappings.
- Import and export are independent capabilities. State exact versions, supported subset, fidelity and runtime.
- Every source field/entity gets an explicit disposition and diagnostic. No silent loss; approximations state method and tolerance.
- Procedural geometry, exact BRep, mesh and vector representations are distinct. Never claim BRep/editability from a mesh.
- BGD 0.5 units and axis conventions are not changed in-place. Unknown units/CRS remain unknown; CRS is owned by BGD-GIS-01.
- Registry owns binary storage/lifecycle; exchange tasks own shared mappings/reports/fixtures; existing domain tasks own format-specific adapters. Do not create parallel stores or duplicate task streams.
- An accepted RFC/ADR defines direction, not implementation authorization. Follow TASK_GRAPH dependencies and stage gates.
