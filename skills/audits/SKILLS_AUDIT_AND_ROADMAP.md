# Skills audit and development roadmap

> Audit date: 2026-12-30  
> Scope: current contents of /skills, repository instructions, BGD 0.5.0 schema/Core, adapter profiles, conformance policy, roadmap and test commands.  
> This audit distinguishes instruction authoring from implementation of the software capabilities described by those instructions. A Skill is a workflow guide, not evidence that an adapter/runtime exists.

> **Implementation update — 2026-12-30:** All 11 BGD-native Skills listed in this audit have now been created as portable Markdown procedures under `skills/bgd/`, `skills/quality/`, `skills/adapters/` and `skills/viewer/`. The catalogue and routing are in [skills/README.md](../README.md). Root [AGENTS.md](../../AGENTS.md) has been condensed and now routes agents to Skills selectively. The two legacy RuBIM Skills remain preserved and are explicitly marked compatibility-only. This completes authoring and repository wiring, **not** runtime integration or conformance certification: each Skill still requires validation against representative real tasks and target environments. No adapter implementation or future roadmap stage was started by this documentation change.


## 1. Executive conclusion

The repository needs Skills, but the current catalogue is still largely a legacy RuBIM Component Viewer authoring guide. The repository has evolved into a versioned, JSON-first BGD standard and an adapter/conformance platform. The current two skills remain useful as historical domain knowledge, but they are not sufficient as the primary instructions for future BGD work.

**Do not simply add more generic coding prompts.** The highest-value Skills must encode the repository's actual engineering contracts: BGD schema/versioning, semantic component authoring, assembly references, independent conformance evidence, adapter capability/loss reporting, and source provenance.

The existing Skill files should not be deleted or blindly rewritten. First preserve their useful electrical, connector, GOST and Revit/Archicad domain material; then migrate the authoritative workflow to BGD 0.5.0 and explicitly label the old export formats as compatibility/legacy inputs.

## 2. Current catalogue audit

| Current skill | Useful content | Main mismatch / risk | Recommendation |
|---|---|---|---|
| electrical-component-bundle | Component research, electrical terminals, pipe ports, inward offsets, 2D/3D/UGO consistency, GOST references, validation script | Treats meta.json + 3d.json + connectors.json + SVG and SQLite library.db as the primary authoring contract. Current BGD documents use schemaVersion 0.5.0, object/units/parameters/geometry and versioned semantic structures. | Keep as a legacy RuBIM import/export skill. Add a BGD-native component-authoring skill. Migrate the useful connector/UGO rules into referenced BGD guidance only after checking them against spec/0.5 and current fixtures. |
| revit-archicad-bim-plugin | Coordinate mapping, native family/object concepts, parameters, ports, Revit/Archicad domain detail | Explicitly targets old RuBIM HTTP/SQLite and legacy geometry3dJson/meta.json contract; Revit and Archicad are bundled into one broad skill. Current adapter-sdk defines separate revit/family and archicad/object profiles, both contract-only. | Preserve as legacy migration reference. Split future native adapter guidance into separate Revit and Archicad skills, driven by adapter-sdk contracts and conformance evidence. |
| electrical-component-bundle/scripts/validate-component.mjs | Useful validation for the legacy folder/bundle format | It is not the authoritative BGD 0.5 schema + semantic validator. Passing it cannot prove BGD conformance. | Keep explicitly scoped to legacy format; do not present it as BGD validator. Add cross-links to Core validation and BGD conformance workflow. |

### Key observed mismatch

- Current canonical schema: spec/0.5/bgd.schema.json (BGD 0.5.0).
- Runtime schema selection/validation: packages/core/src/schema.ts.
- Adapter capability contracts: packages/adapter-sdk/src/profiles.ts.
- Conformance policy: CONFORMANCE.md.
- Adapter status inventory: ADAPTER_REGISTRY.md.
- Active roadmap: docs/roadmap.md; Stage 02.7 is active/not verified, CAD BRep conformance is blocked, and Stage 04/05 adapter work is planned.
- The legacy component validator reads legacy component folders and bundle JSON. It must not be used as evidence that a BGD document or target adapter is conformant.

## 3. Skills that should exist

### P0 — build these first

| Proposed skill | Responsibility | Primary users | Required source of truth |
|---|---|---|---|
| bgd-schema-authoring | Create and change BGD documents against the selected schema version; distinguish schema validation from semantic validation; preserve units, coordinate frames, IDs, constraints and migration compatibility. | Component authors, Core contributors, AI authoring agents | spec/<version>/bgd.schema.json, packages/core, AGENTS.md |
| bgd-component-authoring | Author a complete BGD part/device: provenance-backed properties, parameter model, geometry graph, outputs, materials, semantic anchors, ports/connectors, representations and configuration UI where supported. | Domain engineers, component-generation agents | BGD schema, Core compiler, fixtures, examples, catalog conventions |
| bgd-conformance-review | Independently verify schema, semantics, geometry, parametric invariants, ports, assemblies, UI/behaviour and evidence. Produce explicit partial/unsupported/unverified results and a loss report. | Reviewer / QA agent | CONFORMANCE.md, tests/conformance, fixtures, adapter profiles |
| bgd-source-research-and-provenance | Research manufacturer/source documents and record source URL, document revision/date, exact page/figure/table, extracted value, units and confidence. Separate source-provided, source-derived, calculated, inferred and unknown data. | Research agent, component author | AGENTS.md provenance rules, component metadata contract, primary sources |

### P1 — add when the corresponding workstream is authorized

| Proposed skill | Responsibility | Gate / dependency |
|---|---|---|
| bgd-assembly-authoring | Separate reusable definitions from instances; pinned definition revision/hash, transforms, anchors, mates, dependency closure, cycles/missing refs, BOM and collision evidence. | BGD 0.5 assembly contract and approved fixtures |
| bgd-cad-adapter-development | Implement target adapters through adapter-sdk; capability matrix, exact-vs-approximate mapping, loss reports, native host tests and reproducible export/import. | G0 and approved adapter task |
| bgd-freecad-parametric-modeling | Generate actual editable FreeCAD/OCCT solids and feature trees, constraints, assemblies and STEP/FCStd exchange; measure geometry independently. | Stage 04 authorization; FreeCAD runtime available |
| bgd-revit-family-adapter | Revit family parameters, reference planes, native solids, connectors, units, transactions, API version matrix and in-host validation. | Stage 05 task and supported Revit SDK |
| bgd-archicad-object-adapter | GDL object parameters, 2D/3D scripts, library packaging, properties, ports and target-version validation. | Stage 05 task and supported Archicad SDK |
| bgd-viewer-sdk-development | Core/Three.js/Viewer SDK separation, lazy loading, rendering lifecycle, host bridge, UI bindings, accessibility and performance. | Viewer SDK task |
| bgd-security-review | Treat BGD JSON, SVG, imported CAD, expressions, source files and model/tool output as untrusted; enforce resource limits, sandboxing and safe rendering. | Cross-cutting; use for import/runtime/security changes |

### Do not create yet

- A universal "do everything in BGD" Skill. It would be enormous and would mix schema authoring, mechanical design, BIM export and QA.
- A generic "senior developer" Skill duplicated from repository AGENTS.md. Keep global engineering rules in AGENTS.md; Skills should describe task-specific procedures and decision gates.
- A solver/CFD skill that claims to run OpenFOAM, Radiance or other solvers before the relevant adapter, fixtures and evidence pipeline exist.
- An autonomous deployment/automation skill. Device operations and deployment require separate permissions, safety boundaries and explicit approval.

## 4. Recommended catalogue layout

Suggested structure, not an instruction to create all directories immediately:

```text
skills/
  README.md
  audits/
    SKILLS_AUDIT_AND_ROADMAP.md
  bgd/
    schema-authoring/SKILL.md
    component-authoring/SKILL.md
    assembly-authoring/SKILL.md
    source-research-and-provenance/SKILL.md
  quality/
    conformance-review/SKILL.md
    security-review/SKILL.md
  adapters/
    adapter-development/SKILL.md
    freecad-parametric-modeling/SKILL.md
    revit-family-adapter/SKILL.md
    archicad-object-adapter/SKILL.md
  viewer/
    viewer-sdk-development/SKILL.md
  legacy-rubim/
    electrical-component-bundle/
    revit-archicad-bim-plugin/
```

Every Skill should have a narrow trigger, prerequisites, source-of-truth links, ordered procedure, required output format, validation commands, failure/refusal conditions and explicit non-goals. Keep long tables, code samples and vendor-specific details in referenced files rather than loading all of them into every agent context.

## 5. Rules for every BGD Skill

1. Read AGENTS.md and the task before acting. Check current HEAD and actual implementation; do not treat roadmap text as authorization.
2. Select the schema version explicitly. Never silently upgrade a document or rewrite historical fixtures.
3. Validate twice: JSON Schema for structure, Core semantic validation for meaning, references, units, ranges, graph and capabilities.
4. Preserve provenance. Never invent manufacturer dimensions, materials, tolerances, connection standards or operating limits. Unknown is not zero.
5. Keep nominal dimensions, manufacturing tolerances, kernel tolerances and tessellation tolerances separate.
6. Keep physical geometry, symbolic/2D representations, ports, UI, behavior and solver results distinct.
7. For ports/connectors, verify stable identity, coordinate frame, orientation, role, units and host mapping; do not infer a live connector from a decorative marker.
8. Treat assemblies as dependency graphs with pinned revisions, bounded resolution, cycle/missing-reference diagnostics and explicit transforms.
9. An adapter must declare native, approximated, omitted and unsupported capabilities. A schema field or successful file export does not prove target-runtime support.
10. Use independent expected values and negative fixtures for conformance. Never let the generator create its own oracle or silently regenerate golden data.
11. Report exact commands, environment, commit SHA, target application/kernel version and evidence. Distinguish not run, failed, locally passed, CI passed and verified-runtime.
12. Respect the roadmap gates and task ownership. Skills do not grant permission to change Core contracts, start a planned stage, deploy, publish or merge.

## 6. Skill loading and token strategy

The repository's global AGENTS.md remains the always-on engineering policy. Skills should be selected by task intent and loaded only when relevant.

Recommended routing:
- create/edit BGD JSON -> bgd-schema-authoring + bgd-component-authoring;
- research equipment -> bgd-source-research-and-provenance + bgd-component-authoring;
- review a component/adapter -> bgd-conformance-review, optionally bgd-security-review;
- assembly work -> bgd-assembly-authoring + bgd-conformance-review;
- native CAD/BIM implementation -> bgd-cad-adapter-development + one target-specific skill;
- Viewer/UI work -> bgd-viewer-sdk-development;
- legacy RuBIM migration -> the appropriate legacy skill plus bgd-schema-authoring.

Do not load all Skills into every agent. If the current agent runtime cannot select Skills dynamically, attach only a small baseline set and route specialized tasks to dedicated agents/subagents. Record the selected skill IDs in run metadata if/when the agent runtime supports that contract.

## 7. Implementation status and next validation

1. **Completed in this branch:** all 11 BGD-native Skills authored; skills catalogue and task routing published; root AGENTS.md optimized to remove repeated guidance and delegate task-specific procedures; legacy instructions explicitly labelled compatibility-only.
2. **Not claimed:** no runtime Skill loader, host integration, native CAD/BIM adapter or solver was implemented. The Skills are portable Markdown procedures selected by the agent runtime.
3. **Next validation:** exercise the catalogue on at least three representative repository tasks: a simple part, a connector-rich device and a parametric/nested assembly. Record whether the procedure finds the right canonical contracts, catches invalid cases and avoids unsupported claims.
4. **Target-host validation:** FreeCAD/OCCT, Revit and Archicad Skills require actual installed host/kernel tests before any verified-runtime claim. If the environment is unavailable, mark blocked/unverified.
5. **Maintenance:** when schema, profile, API or acceptance contracts change, review affected Skills in the same PR. Keep examples versioned and links checked. Do not build a bespoke Skill platform unless a demonstrated need appears.

## 8. Acceptance criteria for a Skill

A Skill is ready only when:
- its scope does not duplicate AGENTS.md or another Skill;
- all source links point to current canonical contracts;
- its examples validate against the current schema or are clearly labelled historical;
- it names the actual commands/tools available in this repository;
- it has explicit unsupported/blocked behaviour and cannot overstate readiness;
- a test task demonstrates that following it produces a better, verifiable result than the current baseline;
- its body is concise enough to load only for the relevant task.

## 9. Open questions

- Should BGD Skills use the same portable frontmatter conventions as the existing Hermes-style files, and which metadata fields are required by the intended agent hosts?
- Which agent runtime will own skill selection and run-level audit metadata: AIt Agents, Codex/IDE agents, or multiple hosts?
- Which real component and assembly fixtures are approved as canonical examples for authoring and conformance Skills?
- Which Revit/Archicad versions and local SDK/runtime environments are available for repeatable host verification?

Until those questions are resolved, keep Skills as portable Markdown procedures and do not invent a runtime loader or host integration.
