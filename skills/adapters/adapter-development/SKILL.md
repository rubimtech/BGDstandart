---
name: bgd-cad-adapter-development
description: Design and implement a BGD target adapter through the shared Adapter SDK with explicit capabilities, deterministic mapping, diagnostics and measured loss reporting.
tags: [bgd, adapter, cad, bim, sdk, interoperability]
---

# BGD CAD/BIM adapter development

## Trigger
Use for a new or changed target adapter, profile, import/export path or native host integration. Select one target-specific Skill as well.

## Gate and sources
Read `AGENTS.md`, `ADAPTER_REGISTRY.md`, `CONFORMANCE.md`, `packages/adapter-sdk`, canonical IR, target profile and roadmap. Check the actual task authorization and stage gate. A planned adapter is not permission to implement a production integration.

## Procedure
1. Confirm target application, exact versions, OS, SDK availability, licence, automation interface and repeatable test environment.
2. Write a mapping matrix for identity, parameters, types/instances, geometry operations, exact/mesh representations, materials, ports, assemblies, UI, behavior, 2D and assets.
3. Classify each mapping as native, converted, approximated, omitted or unsupported. Define diagnostics and fail/allow policy for critical losses.
4. Implement at the adapter boundary. Core must remain independent of vendor SDKs and host APIs. Reuse Core/IR and SDK contracts; do not duplicate parsing, expression evaluation or geometry semantics.
5. Preserve source IDs and provenance. Keep source document immutable. Record target application/version, adapter version and profile in output metadata.
6. Make conversion deterministic where possible. Normalize units, axes, transforms, names and numeric precision explicitly. Avoid hidden fallbacks.
7. Handle cancellation, partial failure, transactions, resource cleanup, timeouts and idempotent retry according to host semantics.
8. Add contract tests and independent fixtures; test missing/unsupported fields, loss diagnostics, units, ports, references and round-trip separately.
9. Run in the real host/kernel for any verified-runtime claim. A generated file, successful parser or mocked API is not native verification.
10. Update adapter registry/capability matrix only with evidence and exact supported versions. Do not promote contract-only to verified-runtime by documentation alone.

## Security
Treat BGD documents, imported files, scripts and assets as untrusted. Enforce file/asset limits, path allowlists, safe parsers, least privilege and no arbitrary code execution. Vendor tools must not inherit unrestricted network/filesystem privileges.

## Deliverable
Provide target/version matrix, mapping/loss table, capability declaration, source/target fixtures, actual commands, host evidence, limitations, security notes and registry updates.
