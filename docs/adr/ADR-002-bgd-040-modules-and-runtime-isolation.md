# ADR-002: BGD 0.4.0 Modular Schema, Behavior Runtime & Display/Flow Separation

- **Status:** Accepted (Stage 02.5)
- **Context:** BGD 0.3.0 added static `views2d`, `symbols`, `kinematics`, flat `flows`, and static `decals`. Real RuBIM legacy models revealed two critical expressiveness gaps:
  1. Interactive multi-column 7-segment displays, LED indicators, terminal markings, and state machines (`EKF_MRVA_63A`, breakers, AVR, controllers) collapsed into static dark rectangles or passive decals.
  2. Linear slot diffuser airflow (`RUBIM_VENT_SLOT_DIFFUSER_KSD`, `RUBIM_VENT_SLOT_SHADOW_KSD`) collapsed from multi-slice Coanda/angled/vertical/exhaust plumes with mounting cutout context, velocity legend, and empirical aerodynamic metrics into a single flat particle cloud.
  3. Existing BGD documents exposed disconnected `W/D/H` parameters for static devices.
- **Decision:**
  - Introduce **BGD `0.4.0`** (JSON Schema Draft 2020-12) keeping `0.1.0`, `0.2.0`, and `0.3.0` fully supported via deterministic migration to `IR v0.4.0` preserving `sourceSchemaVersion`.
  - Add optional, strictly declarative modules: `signals`, `behavior` (FSM + guards + bounded effects + deterministic seeded telemetry tick + controls + scenarios), `displays` (vector 2D/3D layout with `sevenSegment`, `indicator`, `bar`, `graph`, `button`, `path`, `text`, `rect`, `line`), 4-layer `flows` (`topology`, `model`, `field`, `visualization` with explicit `fidelity` & `provenance`), `assembly`, `precision` (tolerances, threads, tessellation policy), `assets` (package-relative SHA-256 references), `provenance`, and `configurationUI`.
  - Separate **authoritative document definition** from **instance runtime state** (`BgdBehaviorRuntime` in `@bgd/core`). Runtime signals/telemetry never mutate the source BGD document.
  - Keep `@bgd/core` free of React, Three.js, DOM, SQL, filesystem, network, `eval`, `Function`, or raw HTML.
  - Extend the safe AST expression engine with single-quoted enum string literals **only** for `==` / `!=` comparisons (safe alphabet, max 64 chars); no property chains, indexing, arbitrary functions, or `if()` in numeric expressions.
  - Ban any `object.id`-specific rendering branches in `@bgd/core`, `@bgd/adapter-three`, and `@bgd/viewer-sdk`.
- **Consequences:**
  - Every interactive device and airflow visualization executes deterministically from pure JSON data without running legacy `3d.js`.
  - Target profiles (e.g. Revit/Archicad) can strip or flatten runtime-only displays/effects without losing the authoritative behavioral description.
- **Limitations:**
  - Flow models in legacy/demo pilots are explicitly tagged `analytic-empirical` or `demo`, never presented as 3D CFD solver output.
  - Relay protection behavior in `EKF_MRVA_63A` is explicitly tagged `demo: true`, not certified electrical protection logic.
