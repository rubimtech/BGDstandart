# Process, Gates and Multi-Agent Work

Normative rules for starting work, selecting Skills, gates, multi-agent coordination and completing a task. Universal invariants and links to other rules are in [AGENTS.md](../../AGENTS.md).

## Start here: task routing

1. Read root [AGENTS.md](../../AGENTS.md), any nested `AGENTS.md`, the task, and only the relevant spec/docs/code/tests. Check branch, HEAD, dirty state, package manager, available runtimes/SDKs and actual test commands.
2. Select the smallest relevant Skills from [skills/README.md](../../skills/README.md). Load only those needed; do not inject the whole catalogue into every agent. Detailed routing is in the table below.
3. Identify the authorized scope, acceptance criteria, baseline, dependencies, risks and expected evidence. Do not treat roadmap items as authorization.
4. Work in a dedicated branch and small verifiable slices. Preserve user changes. Never reset/clean/force-push, mass-delete, change license, mutate production data, publish or release without explicit authorization. See [Git safety](git-safety.md).
5. Before finishing, inspect the diff, run relevant checks, update canonical docs/contracts and report exact evidence. Stop at the requested checkpoint.

### Skill routing

| Task | Skills |
|---|---|
| Create/edit a BGD document or public schema | `bgd-schema-authoring`, `bgd-component-authoring` |
| Research manufacturer data | `bgd-source-research-and-provenance`, then component authoring |
| Create/review assemblies | `bgd-assembly-authoring`, `bgd-conformance-review` |
| Verify component/adapter correctness | `bgd-conformance-review`; add `bgd-security-review` when trust boundaries change |
| Implement any CAD/BIM target | `bgd-cad-adapter-development` + one target-specific adapter Skill |
| FreeCAD/OCCT exact geometry | `bgd-freecad-parametric-modeling` |
| Revit / Archicad | `bgd-revit-family-adapter` / `bgd-archicad-object-adapter` |
| Viewer, Three.js, embed, bridge | `bgd-viewer-sdk-development` |
| Import, parsing, SVG, expressions, tools, auth | `bgd-security-review` |

Legacy RuBIM Skills are only for legacy import/export or migration tasks. They do not define canonical BGD authoring or prove adapter support.

## Roadmap, gates and multi-agent work

Authoritative planning sources: [working roadmap](../roadmap.md), [task graph](../../TASK_GRAPH.md), [adapter registry](../../ADAPTER_REGISTRY.md), [conformance policy](../../CONFORMANCE.md), [master roadmap](../ROADMAP_BGD_MASTER.md). Follow [contribution](../../CONTRIBUTING.md), [governance](../../GOVERNANCE.md), [licence](../../LICENSE.md) and [RFC process](../../BGD_RFC_PROCESS.md).

- Current project gate is defined by the working roadmap. Verify its current status before work. A roadmap is not authorization.
- Do not start Stage 03+ infrastructure, production adapters, MCP, solver integration, deployment or new standard semantics unless explicitly authorized and gate prerequisites are met.
- Cross-agent work must have a task ID, baseline SHA, bounded scope, owner, dependencies, output paths and evidence. Use separate branches and avoid overlapping writes.
- Before adding a feature, search existing code/tests/task IDs and master ownership matrix. Extend the canonical owner; do not create duplicate implementations.
- Source definition, desired deployment, as-built state and telemetry are separate domains. Actual equipment operations require separate authorization and safeguards.

## Definition of Done

A task is done only when:
- acceptance criteria and scope are met in the correct architectural layer;
- no hidden stubs, silent fallback, duplicate source of truth or unreported loss remains;
- relevant schema/spec/docs/examples/tests/capability records are synchronized;
- positive, negative, boundary and compatibility checks are covered;
- relevant lint/typecheck/tests/build/E2E/host checks ran or a concrete blocker is documented;
- self-review is complete and critical/high findings are fixed;
- no user work, secrets, licences or production state were mishandled.

Final report to the owner:
1. Baseline SHA/branch and changed scope.
2. Files/contracts/decisions changed.
3. Requirement → status → evidence → next action.
4. Exact commands, versions and test results, including skips/failures.
5. Geometry/adapter tolerances, loss/unsupported cases and measured performance where relevant.
6. Blockers, residual risks and next checkpoint.

Allowed statuses: `implemented & tested`, `implemented & unverified`, `generated-only`, `planned`, `blocked`. Never claim complete parity, native support, certification or production readiness without the corresponding evidence.
