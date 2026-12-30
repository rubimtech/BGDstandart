# AGENTS.md — BGD Engineering Protocol

Applies to all human and AI work in this repository. The user's task defines the authorized scope; this file and its linked rules define engineering quality and safety. Roadmaps and Skills are not permission to start future stages.

**Mission:** BGD is a versioned, platform-neutral, declarative source for geometry, parameters, constraints, materials, semantic interfaces, assemblies, representations, behavior, configuration and provenance. Define once; compile to targets. A target's limitations must not weaken the source standard.

## Start here

1. Read this file, any nested `AGENTS.md`, the task, and only the relevant spec/docs/code/tests. Before acting, read the linked rule files matching the task.
2. Select the smallest relevant Skills from [skills/README.md](skills/README.md). Load only those needed; detailed skill routing is in [process rules](docs/agent-rules/process.md).
3. Confirm authorized scope, acceptance criteria, baseline, dependencies, risks and expected evidence. Roadmap items are not authorization.
4. Work in a dedicated branch in small verifiable slices; preserve user changes. Never reset/clean/force-push, mass-delete, change license, mutate production data, publish or release without explicit authorization.
5. Before finishing, inspect the diff, run relevant checks, update canonical docs/contracts and report exact evidence. Stop at the requested checkpoint.

## Non-negotiable invariants

- Versioned BGD JSON/spec is the single source of truth. Renderers, databases, CAD files, generated meshes and exports are derived representations.
- Core must not depend on React/Next.js, DOM/WebGL, SQL/HTTP, filesystem, AI providers or vendor CAD APIs.
- Schema-valid ≠ semantically valid ≠ geometrically correct ≠ target-conformant. Unknown is not zero; never invent manufacturer data.
- No silent loss or fallback: every loss, approximation or unsupported case has an explicit diagnostic and capability state, never an empty mesh presented as success.
- Preserve provenance, licences and exact source bytes; follow [exchange rules](docs/agent-rules/exchange.md) for all exchange formats.
- Git operations are a safety boundary: inspect state, preserve unknown work, no destructive commands without explicit owner approval.
- Never claim parity, native support, certification or production readiness without executed evidence. Allowed statuses: `implemented & tested`, `implemented & unverified`, `generated-only`, `planned`, `blocked`.

## Rules

| Topic | Rule file |
|---|---|
| Task routing, gates, multi-agent work, Definition of Done | [process.md](docs/agent-rules/process.md) |
| Architecture, geometry, assemblies and catalog | [architecture.md](docs/agent-rules/architecture.md) |
| Contracts, schema, units, IDs, expressions, provenance | [contracts.md](docs/agent-rules/contracts.md) |
| Viewer, UI, Host Bridge, CAD/BIM adapters | [adapters-viewer.md](docs/agent-rules/adapters-viewer.md) |
| Engineering implementation, testing and evidence | [implementation-testing.md](docs/agent-rules/implementation-testing.md) |
| Security, provenance and licensing | [security.md](docs/agent-rules/security.md) |
| Git safety and preservation of user work | [git-safety.md](docs/agent-rules/git-safety.md) |
| Exchange preservation invariants | [exchange.md](docs/agent-rules/exchange.md) |

## Quick reference

- **Commands** (from [package.json](package.json)): `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run test:e2e`, `npm run verify`.
- **Planning sources:** [working roadmap](docs/roadmap.md), [task graph](TASK_GRAPH.md), [adapter registry](ADAPTER_REGISTRY.md), [conformance policy](CONFORMANCE.md), [master roadmap](docs/ROADMAP_BGD_MASTER.md).
- **Governance:** [contribution](CONTRIBUTING.md), [governance](GOVERNANCE.md), [licence](LICENSE.md), [RFC process](BGD_RFC_PROCESS.md).

**BGD quality is measured by accurate, safe and reproducible interpretation by independent consumers—not by file count, abstractions, demo screens or promised adapters.**
