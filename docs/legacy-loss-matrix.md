# Legacy RuBIM Inventory & Loss Matrix (BGD 0.3.0 -> 0.4.0)

Сгенерировано детерминированно скриптом `scripts/audit-legacy-inventory.mjs` из исходных файлов в `library/`.

## Сводка по 44 legacy-компонентам

| Метрика | Количество |
|---|---:|
| Всего компонентов | 44 |
| С исходным `3d.js` | 19 |
| С `updateState()` | 17 |
| С `tick()` (анимация) | 3 |
| С процедурным `CanvasTexture` | 18 |
| С 7-сегментным дисплеем | 1 |
| С `interactiveFeatures` в `meta.json` | 20 |
| С `parametric*Spec` | 10 |
| С `2d.svg` | 44 |
| С `ugo.svg` | 44 |
| Режим параметрики: `static` | 34 |
| Режим параметрики: `procedural-parametric` | 8 |
| Режим параметрики: `configured-type-catalog` | 2 |

## Потребность в общих декларативных примитивах BGD 0.4.0

| Модуль / возможность | Компонентов |
|---|---:|
| `behavior` | 22 |
| `signals` | 22 |
| `displays` | 18 |
| `configurationUI` | 10 |
| `parametric-bindings` | 10 |
| `kinematics` | 7 |
| `flows` | 2 |
| `types` | 2 |

## Пообъектная таблица потерь и целевых возможностей

| Компонент | Категория | 3d.js | Конн. | Режим параметрики | Интерактив / Спек | Статус BGD 0.3 → 0.4 | Потери BGD 0.3 | Целевые модули 0.4 |
|---|---|---:|---:|---|---|---|---|---|
| `ABB_S201_C16` | Автоматические выключатели | 7K | 2 | `static` | switchToggle | `requires-040-modules` | Procedural CanvasTexture faceplate/label/indicators flattened or approximated as decal; Interactive runtime state lost (switchToggle); Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `behavior`, `displays`, `kinematics`, `signals` |
| `BAXI_LUNA_PLATINUM_PLUS_24_33_GA` | Отопительное оборудование | 14K | 7 | `static` | power, faultSim | `requires-040-modules` | Procedural CanvasTexture faceplate/label/indicators flattened or approximated as decal; Interactive runtime state lost (power, faultSim); Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `behavior`, `displays`, `signals` |
| `EKF_AVR_3` | Реле контроля и защиты | 9K | 17 | `static` | avrSource | `requires-040-modules` | Procedural CanvasTexture faceplate/label/indicators flattened or approximated as decal; Interactive runtime state lost (avrSource); Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `behavior`, `displays`, `signals` |
| `EKF_MRVA_63A` | Реле контроля и защиты | 18K | 8 | `static` | power, displayMode, faultSim | `pilot-required` | 7-segment LCD display flattened to static dark box; Interactive runtime state lost (power, displayMode, faultSim); Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `behavior`, `displays`, `signals` |
| `EKF_SHRB_160` | Клеммы и шины | 9K | 12 | `static` | — | `geometry-and-2d-only` | Procedural CanvasTexture faceplate/label/indicators flattened or approximated as decal; Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `displays` |
| `EKF_VA47_29_3P_C25` | Автоматические выключатели | 5K | 6 | `static` | switchToggle | `requires-040-modules` | Procedural CanvasTexture faceplate/label/indicators flattened or approximated as decal; Interactive runtime state lost (switchToggle); Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `behavior`, `displays`, `kinematics`, `signals` |
| `GIDROLOCK_STD_RADIO_WIFI` | Контроллеры и автоматика | 8K | 13 | `static` | power, faultSim | `requires-040-modules` | Procedural CanvasTexture faceplate/label/indicators flattened or approximated as decal; Interactive runtime state lost (power, faultSim); Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `behavior`, `displays`, `signals` |
| `IEK_KM25_20` | Коммутационное оборудование | 4K | 4 | `static` | switchToggle | `requires-040-modules` | Procedural CanvasTexture faceplate/label/indicators flattened or approximated as decal; Interactive runtime state lost (switchToggle); Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `behavior`, `displays`, `kinematics`, `signals` |
| `MORNSUN_LI60_20BxxPR2` | Источники питания | 8K | 6 | `static` | power | `requires-040-modules` | Procedural CanvasTexture faceplate/label/indicators flattened or approximated as decal; Interactive runtime state lost (power); Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `behavior`, `displays`, `signals` |
| `RUBIM_COMBO_SOCKET_LAN_TV` | Электрика | — | 5 | `static` | — | `geometry-and-2d-only` | Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `geometry` |
| `RUBIM_COMBO_SOCKET_SWITCH_1` | Электрика | — | 4 | `static` | — | `geometry-and-2d-only` | Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `geometry` |
| `RUBIM_COMBO_SOCKET_SWITCH_2` | Электрика | — | 5 | `static` | — | `geometry-and-2d-only` | Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `geometry` |
| `RUBIM_EUI_FRAME_1_5P` | Электрика | 40K | 8 | `procedural-parametric` | xrayCut, parametricFrameSpec | `requires-040-modules` | Procedural CanvasTexture faceplate/label/indicators flattened or approximated as decal; Interactive runtime state lost (xrayCut); Parametric builder logic disconnected (parametricFrameSpec); W/D/H not wired to geometry | `behavior`, `configurationUI`, `displays`, `parametric-bindings`, `signals` |
| `RUBIM_EUI_SOCKET_2PE` | Электрика | — | 3 | `static` | — | `geometry-and-2d-only` | Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `geometry` |
| `RUBIM_EUI_SOCKET_3PE` | Электрика | — | 3 | `static` | — | `geometry-and-2d-only` | Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `geometry` |
| `RUBIM_EUI_SOCKET_BLOCK_QI` | Электрика | — | 3 | `static` | — | `geometry-and-2d-only` | Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `geometry` |
| `RUBIM_HEATING_MANIFOLD` | Трубопроводная арматура | — | 14 | `procedural-parametric` | xrayCut, parametricManifoldSpec | `requires-040-modules` | Interactive runtime state lost (xrayCut); Parametric builder logic disconnected (parametricManifoldSpec); W/D/H not wired to geometry | `behavior`, `configurationUI`, `parametric-bindings`, `signals` |
| `RUBIM_LIGHT_CHANDELIER` | Электрика | — | 4 | `static` | — | `geometry-and-2d-only` | Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `geometry` |
| `RUBIM_LIGHT_EMERGENCY_EXIT` | Электрика | — | 4 | `static` | — | `geometry-and-2d-only` | Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `geometry` |
| `RUBIM_LIGHT_FACADE` | Электрика | — | 3 | `static` | — | `geometry-and-2d-only` | Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `geometry` |
| `RUBIM_LIGHT_FLOODLIGHT` | Электрика | — | 3 | `static` | — | `geometry-and-2d-only` | Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `geometry` |
| `RUBIM_LIGHT_LED_PROFILE` | Электрика | — | 2 | `procedural-parametric` | parametricLighting, parametricLightingSpec | `requires-040-modules` | Interactive runtime state lost (parametricLighting); Parametric builder logic disconnected (parametricLightingSpec); W/D/H not wired to geometry | `behavior`, `configurationUI`, `parametric-bindings`, `signals` |
| `RUBIM_LIGHT_LINEAR_PENDANT` | Электрика | — | 3 | `static` | — | `geometry-and-2d-only` | Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `geometry` |
| `RUBIM_LIGHT_PANEL_600` | Электрика | — | 3 | `static` | — | `geometry-and-2d-only` | Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `geometry` |
| `RUBIM_LIGHT_RECESSED_CEILING` | Электрика | — | 3 | `static` | — | `geometry-and-2d-only` | Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `geometry` |
| `RUBIM_LIGHT_SCONCE` | Электрика | — | 3 | `static` | — | `geometry-and-2d-only` | Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `geometry` |
| `RUBIM_LIGHT_SURFACE_CEILING` | Электрика | — | 3 | `static` | — | `geometry-and-2d-only` | Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `geometry` |
| `RUBIM_LIGHT_TRACK` | Электрика | — | 3 | `procedural-parametric` | parametricLighting, parametricLightingSpec | `requires-040-modules` | Interactive runtime state lost (parametricLighting); Parametric builder logic disconnected (parametricLightingSpec); W/D/H not wired to geometry | `behavior`, `configurationUI`, `parametric-bindings`, `signals` |
| `RUBIM_NTC_FLOOR_SENSOR` | Электрика | — | 2 | `static` | — | `geometry-and-2d-only` | Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `geometry` |
| `RUBIM_POPUP_FLOOR_BOX` | Электрика | 25K | 10 | `procedural-parametric` | xrayCut, parametricFloorBoxSpec | `requires-040-modules` | Procedural CanvasTexture faceplate/label/indicators flattened or approximated as decal; Interactive runtime state lost (xrayCut); Continuous animation tick() lost or simplified; Parametric builder logic disconnected (parametricFloorBoxSpec); W/D/H not wired to geometry | `behavior`, `configurationUI`, `displays`, `kinematics`, `parametric-bindings`, `signals` |
| `RUBIM_POWER_KIT_32A` | Электрика | — | 3 | `static` | — | `geometry-and-2d-only` | Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `geometry` |
| `RUBIM_POWER_SOCKET_32A_1P` | Электрика | — | 3 | `static` | — | `geometry-and-2d-only` | Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `geometry` |
| `RUBIM_POWER_SOCKET_32A_3P` | Электрика | — | 5 | `static` | — | `geometry-and-2d-only` | Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `geometry` |
| `RUBIM_VENT_SLOT_DIFFUSER_KSD` | Вентиляция | — | 2 | `procedural-parametric` | parametricSlotDiffuserSpec | `pilot-required` | Coanda/angled/vertical/exhaust multi-slice velocity plume ribbons, mounting context (ceiling/wall cutout), legend & aerodynamic metrics replaced by simple particle cloud | `behavior`, `configurationUI`, `flows`, `parametric-bindings`, `signals` |
| `RUBIM_VENT_SLOT_SHADOW_KSD` | Вентиляция | — | 1 | `procedural-parametric` | parametricSlotDiffuserSpec | `pilot-required` | Coanda/angled/vertical/exhaust multi-slice velocity plume ribbons, mounting context (ceiling/wall cutout), legend & aerodynamic metrics replaced by simple particle cloud | `behavior`, `configurationUI`, `flows`, `parametric-bindings`, `signals` |
| `RUBIM_WATER_OUTLET_BAR` | Трубопроводная арматура | 31K | 3 | `procedural-parametric` | xrayCut, parametricWaterOutletSpec | `requires-040-modules` | Procedural CanvasTexture faceplate/label/indicators flattened or approximated as decal; Interactive runtime state lost (xrayCut); Parametric builder logic disconnected (parametricWaterOutletSpec); W/D/H not wired to geometry; Exact revolve/LatheGeometry, sweep/TubeGeometry approximated via primitives/extrude | `behavior`, `configurationUI`, `displays`, `parametric-bindings`, `signals` |
| `RUBIM_WERKEL_RETRO_CORD_SET` | Электрика | — | 4 | `static` | — | `geometry-and-2d-only` | Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `geometry` |
| `Schneider_Acti9_iID_2P_40A` | УЗО и дифавтоматы | 5K | 4 | `static` | switchToggle | `requires-040-modules` | Procedural CanvasTexture faceplate/label/indicators flattened or approximated as decal; Interactive runtime state lost (switchToggle); Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `behavior`, `displays`, `kinematics`, `signals` |
| `STOUT_SVB_0008` | Трубопроводная арматура | 24K | 2 | `configured-type-catalog` | dnSelector, xrayCut, parametricSpec | `requires-040-modules` | Procedural CanvasTexture faceplate/label/indicators flattened or approximated as decal; Interactive runtime state lost (dnSelector, xrayCut); Continuous animation tick() lost or simplified; Parametric builder logic disconnected (parametricSpec); W/D/H not wired to geometry | `behavior`, `configurationUI`, `displays`, `kinematics`, `parametric-bindings`, `signals`, `types` |
| `STOUT_SVM_0003` | Трубопроводная арматура | 27K | 3 | `configured-type-catalog` | dnSelector, mixScale, xrayCut, portType, parametricSpec | `requires-040-modules` | Procedural CanvasTexture faceplate/label/indicators flattened or approximated as decal; Interactive runtime state lost (dnSelector, mixScale, xrayCut, portType); Continuous animation tick() lost or simplified; Parametric builder logic disconnected (parametricSpec); W/D/H not wired to geometry | `behavior`, `configurationUI`, `displays`, `kinematics`, `parametric-bindings`, `signals`, `types` |
| `TDM_SHN_6x9_8` | Клеммы и шины | 2K | 8 | `static` | — | `geometry-and-2d-only` | Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `geometry` |
| `WB_MAP12E` | Счётчики и измерение | 12K | 33 | `static` | power | `requires-040-modules` | Procedural CanvasTexture faceplate/label/indicators flattened or approximated as decal; Interactive runtime state lost (power); Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `behavior`, `displays`, `signals` |
| `WIREN_BOARD_8` | Контроллеры и автоматика | 8K | 31 | `static` | power | `requires-040-modules` | Procedural CanvasTexture faceplate/label/indicators flattened or approximated as decal; Interactive runtime state lost (power); Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `behavior`, `displays`, `signals` |
| `ZENTEC_M303` | Контроллеры и автоматика | 12K | 44 | `static` | power, displayMode | `requires-040-modules` | Procedural CanvasTexture faceplate/label/indicators flattened or approximated as decal; Interactive runtime state lost (power, displayMode); Legacy BGD 0.3 exposed disconnected editable W/D/H parameters | `behavior`, `displays`, `signals` |
