# KAZAR R08 — reference fixture (not BGD conformance)

User-provided/authorized engineering reconstruction fixture, not a released design or code-compliant building. The original source PDF is not distributed. Source and scripts are intentionally supplied for reproducible adapter development; verify their license/provenance before redistributing beyond this repository. Do not build, procure, or perform certified engineering calculations from this conceptual reconstruction. No full structural calculation, soils beyond a hypothesis, or validated thermal envelope.

Files:
- `KAZAR_R08.FCStd`: original FreeCAD file (3,923,594 bytes), SHA-256 `f9bd6cef646b012dcc8078f10a29da6cee3eb14741c6fc7be5aafe53ec4d79ba`.
- `KAZAR_R01_R08_Pipeline_Source.zip`: source scripts and revision evidence (1,090,828 bytes), SHA-256 `1206be8eaf29164f8870b8c6af93e3b7460a31c0dd046e8610f819d69f963306`; scripts are archived for reference, not automatically executed. Full regeneration requires earlier native files and environment; not verified.
- `R08_verify.json`: previous native model check.
- `extract_fcstd_reference.py`: read-only reference extraction, *not* production FCStd→BGD converter. Captures source objects, typed links/properties, BRep metrics, loss diagnostics; optional derived GLB preview of visible leaves only. Does not read untrusted FCStd safely; use trusted fixture and isolated worker with no network in production.
- `reference.report.json`, `verification.json`: observed evidence.
- `verify_reference.py`: separate stdlib verification of fixed fixture structure, GLB byte structure, index ranges, mapping and world bounds.
- `preview.glb`, `preview.scene.json`: reference-only derived viewer asset and candidate ApexCAD SceneManifest using documented 1.0.0 runtime contract. ApexCAD real load not tested. No BGD canonical JSON/ZIP created; do not rename into a BGD package. Direct GLB opens in a compatible glTF viewer; selection semantics through candidate SceneManifest (requires actual ApexCAD test). Default preview only 313 visible leaf meshes (not all 680), no hidden rebar/room geometry or exact CAD appearance. Category palette and no per-face materials. Geometry of all leaves stays in FCStd. No native parametric rebuild claim.

## Repeat from fixture directory
FreeCAD 1.0.0 / OCCT 7.8.1; use the Python runtime matching the installed FreeCAD library.
```bash
/usr/bin/python3 extract_fcstd_reference.py KAZAR_R08.FCStd --output /tmp/kazar-ref --freecad-lib /usr/lib/freecad-python3/lib --trusted-fixture --preview
python3 verify_reference.py /tmp/kazar-ref KAZAR_R08.FCStd
/usr/bin/python3 extract_fcstd_reference.py KAZAR_R08.FCStd --output /tmp/kazar-ref2 --freecad-lib /usr/lib/freecad-python3/lib --trusted-fixture --preview
cmp /tmp/kazar-ref/reference.inventory.json /tmp/kazar-ref2/reference.inventory.json
cmp /tmp/kazar-ref/preview.glb /tmp/kazar-ref2/preview.glb
cmp /tmp/kazar-ref/reference.report.json /tmp/kazar-ref2/reference.report.json
```
Observed: all three cmp commands passed; reference checks passed, 313 nodes / 51,976 triangles; max difference of per-node axis-aligned evaluated BRep vs preview mesh bounds 0.0932216644 mm (not a Hausdorff/surface error). Reference inventory 1,684 records, 680 independent shapes, 15 group cache shapes, 28 spaces, 186 rebar sets / 5,623 bars, 917 inherited boundary objects; no dangling native links. Omitted raw material objects (680) and Python Proxy objects (931) listed as unsupported; exact bytes remain in FCStd. Material/Proxy loss not resolved. R08 reference source includes stale analytical links after floor design change; not solver-ready. 
No official Khronos glTF validator or real ApexCAD/SiteAPP runtime executed. The independent verification is not a BGD schema/semantic validation. Production gate: [task](../../docs/KAZAR_R08_FREECAD_EXCHANGE_TASK.md).
