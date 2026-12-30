---
name: bgd-viewer-sdk-development
description: Develop the BGD data-driven Viewer and reusable Three.js SDK with correct lifecycle, lazy loading, parameter updates, host isolation and measured performance.
tags: [bgd, viewer, threejs, sdk, react, performance]
---

# BGD Viewer SDK development

## Trigger
Use for Three.js rendering, Viewer SDK, embedded viewer, catalog lazy loading, editor/viewer separation, host bridge or configuration UI.

## Sources
Read `AGENTS.md`, `packages/adapter-three`, `packages/viewer-sdk`, `packages/editor-core`, `packages/host-bridge`, package exports, existing E2E and capability contracts. Do not assume package names or exports without checking the tree.

## Architecture rules
- BGD document and canonical IR are the source. Three.js objects, meshes and materials are render outputs, never canonical data.
- Keep parsing, schema/semantic validation and parameter resolution outside rendering components.
- Keep Viewer independent from Next.js router, application global state and mandatory network access.
- Separate source geometry, resolved configuration, runtime signals, editor history and camera state.
- Lazy-load metadata/catalog index first, then the selected document and its dependency closure. Avoid downloading unrelated geometry/assets.
- A parameter change must rebuild or resolve the correct geometry; scaling a static mesh is not a substitute for parametric recomputation.

## Implementation procedure
1. Trace current lifecycle and API from mount through document load, IR, renderer creation, updates and unmount.
2. Define typed SDK inputs/outputs, errors, events and version compatibility. Preserve public exports and peer dependency boundaries.
3. Implement safe renderer lifecycle: mount/unmount, resize, context loss, animation loop, disposal of geometry/material/texture/render targets and multiple independent instances.
4. Keep controls bound to stable BGD parameter/signal IDs. Validate input and permissions at the same Core boundary used elsewhere.
5. For host bridge, validate exact origin and source, session/instance IDs, message schema, action allowlist, correlation IDs, revision, size/rate limits and timeout. No wildcard origin or arbitrary command/URL/path.
6. Provide accessible keyboard/focus behaviour, explicit loading/empty/error/stale states, unit-aware labels and actionable diagnostics.
7. Measure cold start, selected document/dependency transfer, render/build time, memory/GPU lifecycle and bundle size in a fixed environment.
8. Add unit tests for data flow/lifecycle and browser E2E for actual user flows, multiple instances, rapid switching, failed loads and teardown.
9. Verify standalone and embedded usage; a screenshot or Storybook render alone is not E2E evidence.

## Guardrails
No raw executable SVG/HTML, eval, Function, dynamic code from BGD, unbounded assets, unbounded event loops or hidden mutation of source definitions. Never report lazy loading without network/request evidence.

## Deliverable
Describe changed packages/public APIs, lifecycle and state model, accessibility, performance measurements, tests and exact environment, known limitations and compatibility.
