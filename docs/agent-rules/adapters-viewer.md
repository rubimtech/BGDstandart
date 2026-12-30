# Viewer, UI, Host Bridge and CAD/BIM Adapters

Normative rules for data-driven viewers, UI binding, host bridge trust boundaries and target-specific adapters. Universal invariants and links to other rules are in [AGENTS.md](../../AGENTS.md).

## Viewer, UI and Host Bridge

- Viewer is data-driven and consumes validated/resolved BGD/IR; it must not hardcode component identities or treat Three.js objects as source.
- UI binds to stable parameter/signal IDs and canonical constraints. Distinguish design configuration from runtime signals and camera state.
- Recompute parametric geometry when parameters change; scaling a static mesh is not a substitute.
- Reusable SDK must support correct mount/unmount/resize, multiple instances, cleanup of GPU resources, explicit loading/error/stale states and no mandatory Next.js/global app state.
- Host Bridge uses versioned messages, exact origin/source checks, session/instance IDs, payload schemas, action allowlists, correlation IDs, revision checks, size/rate limits and timeouts. No wildcard origin or arbitrary command/URL/path.
- UI must be accessible, unit-aware and usable without devtools. Screenshot/mockup is not E2E proof.

## CAD/BIM adapters

- Verify official docs, exact SDK/API, target version, OS, licence and actual runtime before implementation. Never guess method availability across releases.
- Implement at adapter boundaries through Adapter SDK and canonical IR. Core must not import vendor APIs.
- Publish a mapping matrix for geometry, parameters, types/instances, materials, ports, assemblies, 2D, behavior and UI. Mark each native/converted/approximated/omitted/unsupported.
- Preserve IDs, source hash and provenance. Record adapter version, profile and target application version in evidence.
- Test in the real target host/kernel for verified-runtime claims. Generated text, a parser pass, mock API or exported file alone is not native verification.
- Revit API work runs inside the supported Revit/Windows runtime with proper transactions and thread affinity. FreeCAD work validates actual OCCT BRep, feature recompute and reopen. Archicad GDL must compile/load in the target host.
- Round-trip, editability and semantic preservation are separate claims and need separate tests.
