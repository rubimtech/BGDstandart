---
name: bgd-schema-authoring
description: Create, review and evolve versioned BGD documents and schema contracts without breaking historical documents or confusing structural validation with semantic correctness.
tags: [bgd, schema, json, versioning, core]
---

# BGD schema authoring

## Trigger
Use when creating or changing a BGD document, JSON Schema, public field, operation contract, parameter type, coordinate/unit rule, migration or compatibility behaviour.

## Canonical sources
Read `AGENTS.md`, `spec/<version>/bgd.schema.json`, `packages/core/src/schema.ts`, `packages/core/src/limits.ts`, relevant Core types/validators, examples, compatibility tests and [BGD RFC process](../../../BGD_RFC_PROCESS.md). The latest schema is not automatically the version every historical document should use. Confirm the target version from the task.

## Procedure
1. Establish baseline: branch/HEAD, dirty files, supported schema versions, imports, tests and current document examples.
2. Classify the task: author one document, add a field/operation, fix validation, migrate a document, or change public semantics. A document authoring task must not silently become a standard change.
3. For document authoring, start from a minimal valid example of the selected version. Preserve required fields, IDs, canonical units and coordinate conventions. Use only fields defined by that exact schema version.
4. For a standard change, write the semantic contract first: meaning, types, units, defaults, valid ranges, references, evaluation order, failure diagnostics, extension policy and compatibility. Compare alternatives and create/update an RFC/ADR when required.
5. Update the versioned schema and Core runtime together. Add imports/version dispatch only where the architecture requires it. Do not edit old schemas to make new documents pass.
6. Keep structural and semantic validation separate. JSON Schema validates shape; Core semantic validation must validate references, dimensions, graph constraints, parameter resolution, ranges and capabilities.
7. Add positive, negative, boundary and backward-compatibility fixtures. Test unknown fields, missing references, duplicate IDs, invalid numbers, unsupported operations, cycles and oversized input.
8. Update examples, docs, capability references and migration notes. Historical examples must be labelled with their actual schema version.

## Guardrails
- Never invent a field because a downstream adapter wants it. BGD source semantics must remain platform-neutral.
- Never silently coerce units, axes, null/zero, enums or missing values.
- No eval/Function/exec, implicit code execution or unbounded expressions.
- Do not silently upgrade schemaVersion or rewrite golden fixtures.
- A schema-valid document is not automatically semantically valid, geometrically correct or adapter-conformant.

## Validation
Run the repository's exact scripts from package.json, normally:
```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run build
```
For a schema-only change, run targeted schema/core tests first and then the full relevant suite. Include compatibility tests where supported versions are touched.

## Deliverable
Report target schema version, changed contract and rationale, compatibility/migration impact, fixtures, exact commands/results, unsupported cases and remaining risks. Never claim tests that were not run.
