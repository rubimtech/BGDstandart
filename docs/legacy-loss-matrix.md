# Legacy Parity Evidence — Stage 02.7

**44 objects**. Full parity: **0**. Partial: **6**. Unverified: **38**. Blocked: **0**.

Static snapshots: **34** extent comparisons (0 outside the 2.5 mm per-axis tolerance) and **34** active connector count comparisons (0 mismatches).

Extents come from meshes built by the RuBIM JSON renderer and the BGD Three adapter. Matching extents leave topology and placement open. Matching counts leave connector identities, poses and interfaces open. Parametric defaults need an explicitly matched reference configuration. Other subsystems require their own measurements.

Run `node scripts/evaluate-parity.mjs` to regenerate the matrix and `catalog/parity-report.json`. The `--check` option verifies both artifacts against current inputs.

| Source | Schema | Overall | Extent check | Connector count check | Known losses |
|---|---|---|---|---|---|
| `ABB_S201_C16` | 0.4.0 | partial-parity | within-tolerance | equivalent | Fine faceplate typography simplified relative to CanvasTexture in legacy 3d.js. |
| `BAXI_LUNA_PLATINUM_PLUS_24_33_GA` | 0.5.0 | partial-parity | within-tolerance | equivalent | Legacy boiler casing graphic texture converted to declarative vector LCD panel. |
| `EKF_AVR_3` | 0.4.0 | unverified | within-tolerance | equivalent | — |
| `EKF_MRVA_63A` | 0.4.0 | unverified | within-tolerance | equivalent | — |
| `EKF_SHRB_160` | 0.4.0 | unverified | within-tolerance | equivalent | — |
| `EKF_VA47_29_3P_C25` | 0.4.0 | partial-parity | within-tolerance | equivalent | Fine faceplate typography simplified relative to CanvasTexture in legacy 3d.js. |
| `GIDROLOCK_STD_RADIO_WIFI` | 0.4.0 | unverified | within-tolerance | equivalent | — |
| `IEK_KM25_20` | 0.4.0 | partial-parity | within-tolerance | equivalent | Fine faceplate typography simplified relative to CanvasTexture in legacy 3d.js. |
| `MORNSUN_LI60_20BxxPR2` | 0.4.0 | unverified | within-tolerance | equivalent | — |
| `RUBIM_COMBO_SOCKET_LAN_TV` | 0.4.0 | unverified | within-tolerance | equivalent | — |
| `RUBIM_COMBO_SOCKET_SWITCH_1` | 0.4.0 | unverified | within-tolerance | equivalent | — |
| `RUBIM_COMBO_SOCKET_SWITCH_2` | 0.4.0 | unverified | within-tolerance | equivalent | — |
| `RUBIM_EUI_FRAME_1_5P` | 0.5.0 | unverified | unverified | unverified | — |
| `RUBIM_EUI_SOCKET_2PE` | 0.5.0 | unverified | within-tolerance | equivalent | — |
| `RUBIM_EUI_SOCKET_3PE` | 0.4.0 | unverified | within-tolerance | equivalent | — |
| `RUBIM_EUI_SOCKET_BLOCK_QI` | 0.4.0 | unverified | within-tolerance | equivalent | — |
| `RUBIM_HEATING_MANIFOLD` | 0.6.0 | partial-parity | unverified | unverified | Circuit port identities and spacing are preserved. The legacy 2D drawing remains a snapshot and the BGD port frame follows BGD geometry. Legacy threaded-interface and flow metadata are not encoded by the round connector contract. |
| `RUBIM_LIGHT_CHANDELIER` | 0.5.0 | unverified | within-tolerance | equivalent | — |
| `RUBIM_LIGHT_EMERGENCY_EXIT` | 0.4.0 | unverified | within-tolerance | equivalent | — |
| `RUBIM_LIGHT_FACADE` | 0.5.0 | unverified | within-tolerance | equivalent | — |
| `RUBIM_LIGHT_FLOODLIGHT` | 0.5.0 | unverified | within-tolerance | equivalent | — |
| `RUBIM_LIGHT_LED_PROFILE` | 0.5.0 | unverified | unverified | unverified | — |
| `RUBIM_LIGHT_LINEAR_PENDANT` | 0.4.0 | unverified | within-tolerance | equivalent | — |
| `RUBIM_LIGHT_PANEL_600` | 0.4.0 | unverified | within-tolerance | equivalent | — |
| `RUBIM_LIGHT_RECESSED_CEILING` | 0.5.0 | unverified | within-tolerance | equivalent | — |
| `RUBIM_LIGHT_SCONCE` | 0.5.0 | unverified | within-tolerance | equivalent | — |
| `RUBIM_LIGHT_SURFACE_CEILING` | 0.5.0 | unverified | within-tolerance | equivalent | — |
| `RUBIM_LIGHT_TRACK` | 0.5.0 | unverified | unverified | unverified | — |
| `RUBIM_NTC_FLOOR_SENSOR` | 0.4.0 | unverified | within-tolerance | equivalent | — |
| `RUBIM_POPUP_FLOOR_BOX` | 0.5.0 | unverified | unverified | unverified | — |
| `RUBIM_POWER_KIT_32A` | 0.5.0 | unverified | within-tolerance | equivalent | — |
| `RUBIM_POWER_SOCKET_32A_1P` | 0.5.0 | unverified | within-tolerance | equivalent | — |
| `RUBIM_POWER_SOCKET_32A_3P` | 0.5.0 | unverified | within-tolerance | equivalent | — |
| `RUBIM_VENT_SLOT_DIFFUSER_KSD` | 0.5.0 | unverified | unverified | unverified | — |
| `RUBIM_VENT_SLOT_SHADOW_KSD` | 0.5.0 | unverified | unverified | unverified | — |
| `RUBIM_WATER_OUTLET_BAR` | 0.5.0 | unverified | unverified | unverified | — |
| `RUBIM_WERKEL_RETRO_CORD_SET` | 0.5.0 | unverified | within-tolerance | equivalent | — |
| `Schneider_Acti9_iID_2P_40A` | 0.4.0 | partial-parity | within-tolerance | equivalent | Fine faceplate typography simplified relative to CanvasTexture in legacy 3d.js. |
| `STOUT_SVB_0008` | 0.5.0 | unverified | unverified | unverified | — |
| `STOUT_SVM_0003` | 0.5.0 | unverified | unverified | unverified | — |
| `TDM_SHN_6x9_8` | 0.4.0 | unverified | within-tolerance | equivalent | — |
| `WB_MAP12E` | 0.4.0 | unverified | within-tolerance | equivalent | — |
| `WIREN_BOARD_8` | 0.4.0 | unverified | within-tolerance | equivalent | — |
| `ZENTEC_M303` | 0.4.0 | unverified | within-tolerance | equivalent | — |
