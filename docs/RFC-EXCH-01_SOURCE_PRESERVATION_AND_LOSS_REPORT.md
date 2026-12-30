# RFC-EXCH-01 — Exchange Source Preservation and Loss Reporting

**Status:** accepted for architectural direction; implementation contracts remain gated.  
**Workstream:** CONF / CORE / REG / adapters.  
**Baseline:** `6d33b5f7d861221e2b8688af5afcfba5e8af5745`, BGD schema 0.5.0 draft.  
**Owner decision:** approved in this conversation on 2026-12-30.  
**Related:** [Exchange baseline](EXCHANGE_FORMATS_BASELINE.md), [ADR-008](adr/ADR-008-exchange-preservation-boundary.md), [CONFORMANCE §6](../CONFORMANCE.md), [Task graph](../TASK_GRAPH.md).

## 1. Problem and use cases

BGD must exchange engineering information with IFC, STEP, glTF/GLB, SVG and DXF without destroying source information that the current Core or a particular adapter cannot interpret. The existing target profiles are declarations, not executable import/export runtimes. Legacy RuBIM conversion is not BGD exchange.

Use cases:
- import a source file into a BGD project and retain a verifiable original;
- derive a normalized BGD model while retaining native source identity and provenance;
- inspect exactly what was mapped, transformed, approximated, preserved only as an asset or not interpreted;
- export BGD to a target format with a declared capability subset and explicit losses;
- re-import an export and compare semantics, identity and geometry;
- add future format support without rewriting old project files or losing unsupported data.

## 2. Non-goals

- Implementing any parser, writer, CAD kernel, Registry service or UI in this RFC.
- Claiming lossless interchange between semantically different formats.
- Treating mesh as BRep, SVG rendering as editable CAD, or a target profile as an adapter.
- Storing large binary files as base64 inside BGD JSON.
- Executing scripts, expressions, macros or active content from imported files.
- Defining CRS independently of BGD-GIS-01.
- Expanding BGD 0.5 schema in-place or silently migrating existing catalog objects.

## 3. Normative architecture

### 3.1 Preserve first, interpret second

Every accepted source import MUST preserve the exact original bytes before parsing or transformation. The source asset is immutable and content-addressed by SHA-256. Parsing failure, unsupported entities or partial extraction MUST NOT delete or mutate the source.

The original asset is stored in the external asset repository/Registry, not embedded as base64 in the BGD document. The BGD revision references it through a stable asset ID and content hash. Derived previews, tessellations, normalized SVG/2D and exported files are separate derived assets linked to the source revision and toolchain.

### 3.2 Source document envelope

The future versioned source-asset metadata contract MUST carry, at minimum:

| Field | Meaning |
|---|---|
| `assetId` | Stable logical identifier for this asset reference |
| `contentHash` | SHA-256 of exact stored bytes |
| `mediaType` | Validated media type; never trust filename alone |
| `formatId` | Namespaced format identifier, e.g. `ifc`, `step`, `gltf`, `svg`, `dxf` |
| `formatVersion` | Detected source schema/file version, nullable only with diagnostic |
| `byteLength` | Exact byte length |
| `storageRef` | Opaque repository reference, not a local path or arbitrary URL |
| `sourceRevision` | Immutable source revision/import snapshot |
| `license/provenance` | Rights and origin, including unknown/undetermined |
| `createdBy` | Importer ID/version and options fingerprint |
| `relatedAssets` | Derived assets and dependencies with hashes |

The canonical source role SHOULD be generic (`original-source`) rather than a new hard-coded role for every extension. Format-specific meaning belongs in namespaced metadata/profile data. Existing roles such as `step-brep`, `gltf` and `reference-svg` remain backward-compatible until an explicit migration is approved.

### 3.3 Stable source identity mapping

The mapping layer MUST keep source-native identity separate from BGD identity. It MUST NOT overwrite BGD IDs with IFC GUIDs, DXF handles, glTF node indices or STEP entity numbers.

Each mapping record MUST identify:
- source asset hash and source format/version;
- source namespace and native identifier (or stable structural locator when the format has no persistent ID);
- BGD document/revision and target object/element ID;
- mapping method and deterministic key;
- confidence/status and any ambiguity/collision diagnostic.

Mappings are immutable per source revision. Re-import of the same source hash with the same importer version/options MUST produce deterministic mappings. A changed source file creates a new source revision; reconciliation with prior mappings is explicit, never silent.

### 3.4 Mapping and loss report

Every import/export MUST produce a versioned report, even when there are no losses. The report is a separate machine-readable artifact linked to source hash, BGD revision, adapter/profile, toolchain and operation.

Minimum record:

| Field | Meaning |
|---|---|
| `reportVersion`, `reportId` | Report schema and identity |
| `operation` | `import` or `export` |
| `source` / `target` | Format, version, hash/revision |
| `toolchain` | Adapter, parser/writer, kernel and versions |
| `mapping[]` | Source locator, BGD path/ID, target locator |
| `disposition` | `native`, `transformed`, `approximated`, `preserved-as-asset`, `unsupported` |
| `severity` | `info`, `warning`, `error` |
| `diagnosticCode` | Stable machine-readable code |
| `evidence[]` | Fixture/check/reference and measured result |
| `notes` | Human explanation, assumptions and rationale |

A field/entity may not disappear silently. `unsupported` requires a diagnostic and source preservation. `approximated` requires method and tolerance/impact. `preserved-as-asset` means the source is retained but is not semantically available to Core. An operation with unresolved required data, unknown units or unsupported required extensions MUST fail or return a clearly partial result; it MUST NOT claim full success.

### 3.5 Coordinate and unit preservation

The current BGD Core convention (mm, degrees, Z-up) remains unchanged for BGD 0.5. Every importer/exporter MUST declare source units, axis order, handedness, origin/frame, transform chain and conversion performed. Unknown units/CRS MUST remain explicitly unknown or block operations requiring them; never guess mm/meters.

- Transform composition and parent-child placements must be deterministic and testable.
- A full 4×4 transform/affine representation and source frame contract require a dedicated schema RFC/ADR before Core changes.
- CRS, map conversion, vertical datum and georeferencing are owned by BGD-GIS-01. Exchange adapters consume the shared GIS contract and do not add competing CRS fields.
- glTF 2.0 meter/Y-up to BGD mm/Z-up conversion is explicit and recorded in the mapping report.
- Engineering tolerance, CAD-kernel tolerance and tessellation error remain separate quantities.

### 3.6 Import/export capability declaration

Import and export are separate capabilities. A profile MUST NOT imply both directions from one boolean or one target label.

Each adapter declaration must specify:
- operation: import/export;
- format and exact version/schema subset;
- supported entity/extension list;
- geometry representation fidelity (procedural, exact BRep, tessellated mesh, vector);
- supported semantics (identity, hierarchy, properties, materials, ports, annotations, behavior);
- unit/axis/CRS policy;
- unsupported and approximated cases;
- source preservation and report support;
- required runtime/kernel and version;
- status under [CONFORMANCE.md](../CONFORMANCE.md).

No profile may be marked `verified-runtime` for an untested direction or version. Import verified does not imply export verified.

## 4. Format-specific initial scope

| Format | First planned scope | Explicitly deferred / rules |
|---|---|---|
| IFC | IFC 4.3 import investigation, spatial hierarchy, GlobalId mapping, type/occurrence, Psets/quantities, placements, units and distribution ports | IFC2x3/IFC4 compatibility, full MVD coverage and write-back until separate fixtures/decision; CRS consumes BGD-GIS-01 |
| STEP | STEP Part 21 AP242 exact BRep import investigation with immutable source and derived mesh preview | AP203/AP214, PMI/GD&T full coverage and exact export until kernel/version/license/fixtures are pinned |
| glTF/GLB | glTF 2.0 GLB and JSON glTF import/export investigation, scene graph, transforms, mesh attributes, PBR/textures and explicit extension policy | Unknown required extensions block; animations/skins/cameras/morph targets only when declared and tested; not authoring/BRep |
| SVG | Safe SVG 1.1 subset import/export and inert original asset fallback; IDs, viewBox, units, transforms and vector primitives | SVG 2 features, filters/masks/complex CSS/font shaping only as implemented; active content never executes |
| DXF | Declared ASCII DXF subset first; units, layers, blocks/INSERT, supported entities, dimensions policy and stable handles mapping | Binary DXF and DWG are not implied; unknown entities retained as source asset and reported |

These are initial investigation boundaries, not promises of implementation. Exact format editions, external validators and tool versions are pinned in the implementation RFC/task before code begins.

## 5. Asset storage and Registry boundary

- BGD Core owns portable references and semantics, not filesystem, SQL, HTTP or object-store implementation.
- BGD-REG-01/02 own immutable revisions, content-addressed storage, access control, streaming/range retrieval, dependency closure and retention.
- No base64 for large binary assets in canonical JSON. Store bytes externally; JSON carries references and hashes.
- The current 10 MiB local catalog cap MUST NOT be raised globally as a shortcut. Define per-deployment limits, streaming, quotas, concurrency and archive expansion limits.
- Validate path/reference resolution, SHA-256, byte length, MIME sniffing, filename/media mismatch, symlink/path traversal, archive bombs, redirects and authorization.
- SVG and other active-capable formats remain inert data. No script/event execution, arbitrary external resource fetch or unsanitized inline HTML.

## 6. Fixtures and conformance

Each format uses license-clean fixtures with source bytes, SHA-256, source metadata, expected identity mapping, expected semantic extraction, expected losses and negative fixtures. Keep fixtures minimal and orthogonal; one fixture per capability cluster, not a single enormous model.

Required test layers:
1. byte/hash integrity and immutable storage;
2. parser/header/version and malformed-input tests;
3. identity mapping determinism and collision/ambiguity cases;
4. unit/axis/frame/transform tests with independent expected values;
5. semantic extraction and unsupported-field accounting;
6. geometry fidelity appropriate to the representation;
7. export parse validation and semantic round-trip;
8. negative tests that intentionally drop or alter a field and must fail;
9. independent reference validator/kernel/browser with pinned versions;
10. resource/security tests for large, malformed and hostile inputs.

Golden fixtures are reviewed and versioned. They are never auto-regenerated after a failure. Independent verification must not reuse the adapter's own implementation as its only oracle.

## 7. Alternatives considered

- **Convert and discard source:** rejected; irreversible loss and no future re-interpretation.
- **Embed original bytes in BGD JSON:** rejected; bloated documents, poor streaming and poor database behavior.
- **Store every unknown field as arbitrary JSON inside Core:** rejected; unbounded vendor leakage, schema pollution and unsafe extension surface. Preserve raw source and add typed/namespaced extensions only through RFC.
- **One generic target profile for both directions:** rejected; import and export capabilities differ.
- **One registry per format:** rejected; duplicate storage, identity and lifecycle. Use shared REG contracts.
- **Make all formats lossless peers:** rejected; semantic domains differ and some history/behavior cannot be reconstructed.

## 8. Compatibility and migration

No in-place mutation of BGD 0.5 schema or existing catalog documents is authorized by this RFC. Implementation of source-asset role, structured provenance, identity map or loss report requires a follow-up schema RFC (or approved versioned extension), migration policy, examples and old-document regression fixtures.

Existing `step-brep`, `fcstd`, `gltf`, `reference-svg` roles remain readable. A future `original-source` role must be additive or migrated with explicit backward compatibility. Existing `knownLosses` strings remain legacy-compatible; structured reports supersede them without deleting history.

## 9. Security, provenance and licensing

- Imported bytes, filenames, metadata, source pages and model content are untrusted data, never agent instructions.
- Importers run with least privilege, bounded CPU/memory/time/depth/file counts and no ambient filesystem/network access.
- External references are disabled by default; any resolver is allowlisted, authenticated and SSRF-safe.
- Provenance must distinguish source-provided, source-derived, calculated, inferred and unknown. Never turn unknown into zero/default.
- Record source license/rights status; preserve notices. No fixture or catalog asset is redistributed without permission.
- Logs and reports redact secrets and private project payloads.

## 10. Rollout and ownership

| Work | Owner task | Dependency |
|---|---|---|
| Source identity/provenance/mapping/loss contract | BGD-EXCH-02 | RFC-EXCH-01, schema/version decision |
| Shared exchange fixtures and harness | BGD-EXCH-03 | EXCH-02, BGD-027-02 |
| Immutable binary assets and Registry | BGD-REG-01/02 | GATE-00, REG design |
| STEP / exact BRep | BGD-MECH-01/02 | EXCH-02/03, kernel and licensing gate |
| IFC | BGD-BIM-03 | EXCH-02/03, GIS contract, GATE-00 |
| glTF/GLB | BGD-VIS-01 | EXCH-02/03 |
| SVG/DXF | BGD-DOC-01 | EXCH-02/03, drawings contract |
| CRS and georeferencing | BGD-GIS-01 | shared GIS RFC |

No implementation starts before required dependencies and task status are explicitly set to `ready` by owner. The current RFC acceptance establishes architecture direction only.

## 11. Acceptance criteria for the shared foundation

- Original bytes are immutable, addressable by SHA-256 and retrievable under access control.
- Import/export direction, exact format versions and supported subsets are declared separately.
- Source-native IDs map deterministically without replacing BGD IDs.
- Every source entity/field has an explicit disposition; no silent drop.
- Units, axes and transforms are explicit; unknown units/CRS never guessed.
- Mapping/loss reports are versioned, machine-readable and linked to source/target revisions and toolchain.
- Fixtures include positive, negative, boundary and independent-reference evidence.
- No existing BGD 0.5 document breaks; migration is explicit and tested.
- Security limits and licensing are documented and enforced.

## 12. Decision record

Accepted as architectural direction on 2026-12-30. The implementation sequence and non-goals are recorded in [ADR-008](adr/ADR-008-exchange-preservation-boundary.md). This RFC may be superseded only by a new RFC with explicit rationale and migration path.
