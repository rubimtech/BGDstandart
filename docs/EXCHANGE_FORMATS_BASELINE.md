# Exchange Format Preservation Baseline

**Status:** completed inventory snapshot; not a claim of runtime support.  
**Audit input:** `BGD-CONF-01` agent report, baseline `248f70b3d393e324d3534d98284472ddee5827b9`.  
**Current repository baseline checked for this preparation:** `main` at `6d33b5f7d861221e2b8688af5afcfba5e8af5745` (30 December 2026). Its parent is the audit baseline; the intervening commit changes documentation only, including restoring/adding `CONFORMANCE.md §6` and retaining `BGD-CONF-01` in `TASK_GRAPH.md`.

## 1. Executive conclusion

BGD 0.5 has target-profile declarations and asset-reference primitives, but no BGD-native production importer/exporter for IFC, STEP, glTF/GLB, SVG or DXF. Existing profile metadata is not an executable adapter. Legacy conversion code under `lib/cad-converter.ts` produces RuBIM Component Viewer artifacts, not `BgdDocument`, and must not be presented as BGD exchange support.

The five formats have different semantic purposes. BGD must preserve the source and report what it can interpret, transform, approximate or cannot interpret. A mesh preview is not a BRep; a rendered drawing is not an editable CAD drawing; a valid JSON document is not proof of round-trip fidelity.

## 2. Current support snapshot

| Format | Current BGD status | Evidence in repository | Main gap |
|---|---|---|---|
| IFC | `contract-only` profile `ifc/bim` | `packages/adapter-sdk/src/profiles.ts`, `ADAPTER_REGISTRY.md` | No BGD IFC parser/writer, entity mapping, spatial hierarchy, relationship/pset preservation or IFC fixtures |
| STEP / ISO 10303-21 | `contract-only` profile `step/brep` | profile plus `step-brep` asset role; legacy OCCT conversion path | Legacy path triangulates to meshes for RuBIM; no BGD importer/exporter, exact BRep round-trip or structured PMI/loss preservation |
| glTF / GLB | `contract-only` profile `gltf/mesh` | profile, `gltf` asset role and MIME handling | Legacy parser reads a narrow mesh subset into RuBIM; no BGD scene importer/exporter or complete hierarchy/material/animation/extension preservation |
| SVG | `planned`; no target profile | BGD `views2d`/symbols subset, `reference-svg` asset role, legacy SVG handling | No BGD SVG importer/exporter; vector subset is not full SVG; SVG MIME is intentionally rejected by the current asset allowlist |
| DXF | `planned`; no target profile | Legacy `dxf-parser` conversion to RuBIM | No BGD DXF importer/exporter, source asset role, complete entity/layer/block/handle/XData/3D preservation |

**Status wording:** `contract-only` means a declaration exists, not that an importer/exporter exists. `planned` means neither implementation nor verified support is established. Do not promote any format to `implemented & tested` or `verified-runtime` without the evidence required by [CONFORMANCE.md](../CONFORMANCE.md).

## 3. Shared implementation gaps

1. **Immutable source preservation:** current `BgdAssetRefDef` has a closed role list and does not provide a complete generic original-source contract for IFC/DXF and other future formats. Catalog assets are currently small, local references; the repository implementation has a 10 MiB cap and restrictive MIME allowlist. These are implementation constraints, not reasons to weaken security.
2. **Provenance:** current provenance fields are mostly optional/free-form and do not provide a required structured link from source asset hash to import run, BGD revision, toolchain and mapping/loss report.
3. **Identity mapping:** no shared stable mapping contract covers source-native IDs (IFC GlobalId, STEP product/entity IDs, glTF node identity, SVG element IDs, DXF handles) to BGD IDs.
4. **Loss reporting:** `compileTargetProfile` exposes profile-level preservation/omission metadata, not a per-source-entity, versioned import/export mapping and loss report with evidence.
5. **Coordinates:** BGD uses mm/deg and Z-up conventions in its current Core. A complete source-frame/4×4 transform/CRS model is not yet available. CRS/georeferencing belongs to the GIS workstream; exchange must consume its canonical contract, not invent a parallel one.
6. **Geometry fidelity:** BGD procedural geometry, exact CAD BRep, tessellated render meshes and vector drawings are distinct representations. They must not be silently substituted for one another.
7. **Conformance evidence:** no exchange-format golden fixture pack, systematic negative-loss tests or independent round-trip harness exists for these five formats.

## 4. Format-specific preservation checklist

### IFC
Preserve source schema/header and version; GlobalId mapping; entity class/type/predefined type; project/site/building/storey/space hierarchy; placements; property sets and quantities with units; classifications; material associations; relationships (containment, aggregation, type/occurrence, systems); geometry representation type; unit assignments; CRS/map conversion; distribution ports and system assignments; unsupported entity references. IFC 4.3 is the initial investigation target; IFC2x3/IFC4 compatibility must be explicit, not implied.

### STEP / ISO 10303-21
Preserve Part 21 header, AP/EXPRESS schema and edition; product definitions and assembly occurrences; source IDs/names; explicit units; coordinate systems and placements; exact BRep geometry/topology; colors/material associations; PMI/GD&T where supported; original file bytes. STEP AP242 is the first planned target, with exact edition/toolchain pinned before implementation. AP203/AP214 compatibility is a separate capability decision. Tessellated output is a derived preview only.

### glTF / GLB
Preserve scenes/nodes and parent-child hierarchy; TRS/matrix; mesh attributes and indices; PBR materials, textures and sampler/image references; morph targets; animations/skins/cameras according to declared support; `extensionsUsed`, `extensionsRequired`, `extras`; embedded and external buffers/images. glTF 2.0 uses meters and Y-up; conversion to BGD mm/Z-up must be explicit and reversible where mathematically possible. Unknown required extensions block semantic import; do not silently ignore them.

### SVG
Preserve XML source as an inert original asset; viewBox, dimensions and units; element IDs and `data-*`; transforms; paths and primitive geometry; styles, CSS inheritance, gradients, patterns, markers, clipping, masks, filters, text and font references. The BGD vector subset may represent only supported features. Unsupported features require an explicit diagnostic and original-asset fallback. Never execute scripts, event handlers or active external references.

### DXF
Preserve source version/encoding; header variables including units; layers, linetypes, lineweights and colors; blocks, INSERT transforms and attributes; entity types and coordinates including Z; text and dimensions; handles; XData and extension dictionaries; external references/images when permitted. Unknown units must remain unknown, not be guessed as mm. DWG is out of scope unless a separately licensed/verified implementation is approved.

## 5. Required fixtures and evidence

Use license-clean synthetic fixtures first, then real-world fixtures only with documented rights. Each format pack should contain:

```text
tests/fixtures/exchange/<format>/
  source.<ext>
  source.sha256
  source-metadata.json
  expected-identities.json
  expected-mapping.json
  expected-losses.json
  expected-semantics.json
  negative/
```

Required assertions:
- source bytes remain unchanged and SHA-256 matches;
- each source identity has a deterministic mapping or an explicit unsupported/ambiguous status;
- every relevant source field/entity is accounted for as native, transformed, approximated, preserved-as-asset, or unsupported-with-diagnostic;
- unknown required features do not silently pass;
- units, axis conventions, coordinate frames and transforms are checked against independent expected values;
- repeated imports are deterministic for the same source hash, importer version and options;
- export and re-import compare semantics and geometry, not only file parse success;
- intentionally dropped IDs, properties, geometry, units or extensions cause negative tests to fail;
- independent validators/reference tools are pinned and their availability is reported honestly.

## 6. Ownership and dependencies

- Shared source-asset storage and immutable revisions: **BGD-REG-01/02**.
- Shared source identity, provenance, mapping and loss semantics: **BGD-EXCH-02** (with Core/schema governance).
- Shared fixtures and exchange conformance harness: **BGD-EXCH-03**.
- CRS, georeferencing and vertical datum: **BGD-GIS-01**; exchange formats consume that contract.
- STEP/FCStd native kernel and editability: existing **BGD-MECH-01/02**.
- IFC BIM semantics and exchange: existing **BGD-BIM-03**.
- glTF/GLB render exchange: existing **BGD-VIS-01**.
- SVG/DXF drawings and documentation exchange: existing **BGD-DOC-01**.

This ownership map intentionally avoids new duplicate per-format tasks where an existing task already owns the deliverable.

## 7. Preparation decision

The audit baseline is complete. The architecture and shared preservation requirements are recorded in [RFC-EXCH-01](RFC-EXCH-01_SOURCE_PRESERVATION_AND_LOSS_REPORT.md) and [ADR-008](adr/ADR-008-exchange-preservation-boundary.md). This document does not authorize implementation of importers/exporters, Registry changes, Core schema changes or target-host integrations by itself.
