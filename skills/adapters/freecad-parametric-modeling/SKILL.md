---
name: bgd-freecad-parametric-modeling
description: Build and verify editable FreeCAD/OCCT parametric models and assemblies from BGD with exact geometry, constraints, ports and exchange evidence.
tags: [bgd, freecad, occt, cad, parametric, step]
---

# BGD FreeCAD parametric modeling

## Trigger and gate
Use for FreeCAD/OCCT implementation, exact mechanical geometry, editable feature trees, assembly generation or STEP/FCStd exchange. Read `bgd-cad-adapter-development`. Follow Stage 04 authorization; a reference runner or local prototype is not automatically a production adapter.

## Baseline
Record FreeCAD, OCCT, Python, workbench/add-on, OS and export versions. Confirm headless/GUI availability, installed modules and licence constraints. Never assume a Python package matches the FreeCAD-bundled interpreter.

## Workflow
1. Validate BGD schema and Core semantics; resolve parameters/configuration before geometry construction.
2. Map supported BGD operations to native feature operations (sketch/pad/pocket/revolve/sweep/loft/pattern/fillet/chamfer etc.) only where semantics are equivalent. Maintain an explicit unsupported/approximation matrix.
3. Prefer editable native features and meaningful constraints over opaque Part::Feature solids. Use stable labels/IDs and a traceable relation to source nodes.
4. Establish coordinate frames, units, origin and transform order. Convert mm/deg explicitly and avoid mixed global/local transforms.
5. Build sketches with fully defined constraints where intended. Avoid overconstraint and hidden fixed geometry masquerading as parametric design.
6. Build exact BRep solids. Validate shape validity, null solids, self-intersections where supported, volume, area, bounds, topology and feature recompute status.
7. Model physical connectors as actual axes/ports with identity and mating metadata, not visual cylinders alone. Verify position/direction against independent source dimensions.
8. Build assemblies from pinned definitions and instances; preserve transforms, mates, configuration and BOM. Do not flatten unless an explicit target profile requires it and reports the loss.
9. Export STEP/other formats with units, names, colours and placement checks. Reopen exports in an independent process/kernel; compare volume/bounds/solid count and record tolerance.
10. Save FCStd, reopen, recompute and verify editability. Test parameter changes at boundaries and verify dependent geometry rebuilds correctly.
11. Produce machine-readable validation evidence and a loss report for unsupported feature history, constraints, behavior or metadata.

## Numerical policy
Keep engineering tolerances, OCCT modelling tolerance and export comparison tolerance separate. Declare expected tolerances before testing. Do not relax tolerances after a failure merely to pass. Use independent analytical references for simple parts (cylinders, holes, plates, flanges).

## Failure conditions
Do not claim exact CAD if only a tessellated mesh exists. Do not call a model parametric if changing its declared parameters does not rebuild the intended geometry. Do not call a STEP round-trip lossless without measuring it.

## Deliverable
Report environment, BGD source hash, feature tree mapping, parameter/constraint coverage, geometry checks, connector checks, FCStd reopen/recompute, STEP round-trip, evidence paths and known losses.
