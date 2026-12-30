---
name: bgd-revit-family-adapter
description: Map BGD components to native Autodesk Revit families with typed parameters, reference geometry, MEP connectors and in-host verification.
tags: [bgd, revit, rfa, bim, mep, csharp]
---

# BGD Revit family adapter

## Trigger and gate
Use only for an authorized Revit adapter task. Read `bgd-cad-adapter-development`, current Revit profile and `ADAPTER_REGISTRY.md`. The current profile is contract-only unless the registry and evidence say otherwise.

## Baseline
Record Revit year/build, .NET runtime, Revit API SDK, Nice3point or other project tooling, Windows version, family template and test harness. Verify exact API signatures against installed official SDK docs. Never assume a method exists across R22–R27.

## Mapping workflow
1. Validate BGD and resolve parameters/instances in Core before opening a Revit transaction.
2. Map semantic categories, type/instance parameters, units/spec types, materials, reference planes and stable identifiers. Use Shared Parameters only when required by the agreed contract.
3. Build native family geometry from supported operations. Distinguish native parametric forms from baked DirectShape/mesh fallback and report the latter.
4. Establish family origin, local axes, reference planes and transform conventions. Convert mm to Revit internal units with the official UnitUtils API for the target version.
5. Create MEP connectors only from declared physical ports. Set domain, shape, system classification, flow direction, dimensions and orientation according to actual Revit API semantics.
6. Verify connector origin and direction in family and project context. Test connection compatibility, routing and resulting pipe/duct/conduit behavior; decorative markers are not connectors.
7. Use transactions/subtransactions correctly. Handle rollback, regeneration, document lifecycle and API thread affinity. Do not call Revit API from background threads.
8. Test family reload, type duplication, parameter changes, host placement, schedule/tag visibility and supported Revit versions.
9. Reopen generated RFA in the target Revit build. Validate geometry, parameters, connectors and warnings in-host; record screenshots/logs and fixture hashes.
10. Report unsupported behavior, dynamic displays, flows, constraints and any geometry converted to static form.

## Guardrails
- No fake verification through stubs or mocked Revit API.
- Never claim support for a Revit version that was not built and tested.
- Do not discard BGD port IDs or source provenance.
- No unsafe macros, arbitrary embedded code or untrusted family templates.

## Deliverable
Provide version matrix, family/template used, BGD-to-Revit mapping, native/fallback table, parameter/connector checks, actual in-host test evidence, warnings and limitations.
