---
name: bgd-archicad-object-adapter
description: Map BGD components to native Archicad library objects using GDL parameters/scripts, 2D/3D representations, properties and MEP ports.
tags: [bgd, archicad, gdl, bim, mep]
---

# BGD Archicad object adapter

## Trigger and gate
Use for an authorized Archicad/GDL adapter task. Read `bgd-cad-adapter-development`, current Archicad profile and `ADAPTER_REGISTRY.md`. The current profile is contract-only unless actual host evidence says otherwise.

## Baseline
Record Archicad version/build, OS, GDL environment, Library Development Kit/API, LP_XMLConverter availability and licence. Check exact syntax and command-line behaviour against the installed official documentation.

## Mapping workflow
1. Validate BGD and resolve parameters/configuration in Core.
2. Map object identity, parameter types/defaults/ranges, properties and classification without conflating display labels with stable IDs.
3. Translate supported geometry to native GDL 3D commands and 2D scripts. Preserve local coordinate frame, units, origin and transforms. Explicitly label any mesh/static fallback.
4. Keep 2D symbol, 3D model, hotspots, labels and physical MEP interfaces semantically related but distinct.
5. Map declared ports to supported Archicad MEP connector/port semantics and verify orientation, system, dimension and connection behaviour in host. Never treat a drawn circle/line as a live port.
6. Define parameter dependencies and visibility rules without recursive or unsafe script behaviour. Keep scripts bounded and deterministic.
7. Package library parts with required metadata and assets. Validate XML/GDL syntax using the actual converter/compiler available for the target release.
8. Load the object in Archicad, inspect 2D/3D, edit parameters, place instances, schedule properties and test MEP connections where claimed.
9. Test library migration/compatibility across declared versions and report unsupported commands/features.
10. Preserve BGD source hash, adapter version and loss diagnostics.

## Guardrails
- Generated GDL text alone is not a verified Archicad object.
- Do not claim native MEP connectivity without a host test.
- Do not flatten parametric behavior without a loss report.
- Do not copy proprietary library parts or vendor assets without redistribution rights.

## Deliverable
Provide version/toolchain matrix, parameter/geometry/2D/port mapping, compile/load evidence, tested workflows, compatibility and known losses.
