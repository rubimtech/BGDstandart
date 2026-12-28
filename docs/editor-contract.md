# Editor Contract (`@bgd/editor-core`)

- Все структурные мутации работают поверх чистого TypeScript-документа `BgdDocument` без зависимости от React, DOM или Three.js.
- **История Undo/Redo**: ограниченный стек снимков (`EDITOR_HISTORY_LIMIT = 100`) с группировкой частых правок (`coalesceKey`, окно 600 мс) и сбросом redo-стека при новом коммите.
- **Безопасное удаление узла (`deleteNodeSafe`)**: возвращает `NodeDependencyReport` (`dependentNodes`, `usedInOutputs`, `usedInRepresentations`) и блокирует удаление без явного `force = true`.
- **Атомарное переименование узла (`renameNodeAtomic`)**: проверяет уникальность нового ID и синхронно обновляет все ссылки `source`, `target`, `tool`, `outputs` и `representations.coarse` / `representations.detailed`.
- **Редактирование JSON-черновика в Playground**: выполняется изолированно от активной 3D-сцены. При наличии ошибок последняя валидная сцена сохраняется с явным баннером устаревшего предпросмотра (`stalePreview`), применение возможно только атомарно через кнопку «Применить».
