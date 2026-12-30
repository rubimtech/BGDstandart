# RFC-EXCH-02 — Versioned Exchange Package, Identity Mapping and Loss Report Contracts

**Status:** proposed for review; no implementation authorization.  
**Workstream:** BGD-EXCH-02 (CORE / CONF / REG boundary).  
**Baseline:** BGD 0.5.0 draft; main baseline `3f07004c3976d5062fbee5e4cdaf3b2b3f9e563c`.  
**Parent:** [RFC-EXCH-01](RFC-EXCH-01_SOURCE_PRESERVATION_AND_LOSS_REPORT.md), [ADR-008](adr/ADR-008-exchange-preservation-boundary.md).  
**Related:** [Exchange baseline](EXCHANGE_FORMATS_BASELINE.md), [RFC process](../BGD_RFC_PROCESS.md), [CONFORMANCE](../CONFORMANCE.md).

## 1. Problem and design objective

BGD 0.5 currently has:
- `BgdAssetRefDef` with a closed role enum, a URI, hash, MIME, byte size and limited format/unit/frame metadata;
- `BgdProvenanceDef` with optional source kind, hashes, import method, assumptions and free-form `knownLosses`;
- `ImportedExtractionResult` with a source kind, hashes, normalized draft, preserved asset refs, string losses and diagnostics;
- `ObjectManifest` for component dependencies/assets.

These are useful primitives, but none is a complete exchange transaction contract. They do not model immutable source asset identity/revision, a stable mapping from source-native locators to BGD IDs, per-entity dispositions, structured loss evidence, exact toolchain/options, or import/export symmetry. The existing `knownLosses: string[]` must remain backward compatible but cannot be the canonical loss-report format.

The objective is a shared contract usable by IFC, STEP, glTF/GLB, SVG, DXF and future formats without duplicating per-format registries, mapping engines or loss-report implementations.

## 2. Proposed decision

Adopt a **sidecar Exchange Package Manifest** as the first shared contract, independent of `BgdDocument` schema version.

- Schema identifier: `https://bgd.ru/schema/exchange-package/1.0.0`
- File convention: `exchange.manifest.json`
- Report schema identifier: `https://bgd.ru/schema/exchange-report/1.0.0`
- Report file convention: `reports/<operation-id>.exchange-report.json`

The manifest and reports are canonical JSON documents with their own versioned schemas. They are stored as ordinary package/Registry artifacts, not embedded as base64 in BGD JSON. The manifest references the exact BGD document revision/hash and immutable source/derived assets. The BGD document remains a self-contained component definition; exchange history and per-entity mappings live in the exchange package.

This is preferred over adding a large `exchange` object to every `BgdDocument`, expanding the Core IR with source-file bookkeeping, or placing arbitrary source payloads in `extensions`.

**Compatibility proposal:** do not bump BGD schema 0.5 solely to introduce the exchange sidecar. Existing `BgdAssetRefDef`, `BgdProvenanceDef`, `ObjectManifest` and `knownLosses` remain valid and readable. If a later requirement needs an inline BGD document reference or new Core semantics, that change requires a separate schema RFC and migration decision.

## 3. Package model

One exchange package describes one source-to-target operation lineage and may contain multiple source assets, derived assets, mapping entries and reports. The package is immutable by revision: any changed source bytes, target BGD revision, toolchain, options or mapping creates a new package revision. Reports are immutable outputs of a specific operation.

### 3.1 Top-level manifest

```json
{
  "$schema": "https://bgd.ru/schema/exchange-package/1.0.0",
  "packageVersion": "1.0.0",
  "packageId": "exch_01J...",
  "revision": 1,
  "createdAt": "2026-12-30T18:00:00Z",
  "projectRef": { "id": "project-id", "revision": "r17" },
  "target": {
    "kind": "bgd-document",
    "id": "pump-assembly",
    "revision": "r8",
    "schemaVersion": "0.5.0",
    "contentHash": "sha256:<64 lowercase hex>"
  },
  "operations": [{
    "operationId": "op_01J...",
    "direction": "import",
    "status": "partial",
    "sourceAssetIds": ["asset_source_1"],
    "targetAssetIds": ["asset_preview_1"],
    "toolchain": {
      "adapterId": "bgd.exchange.ifc",
      "adapterVersion": "0.1.0",
      "parser": { "name": "example-parser", "version": "1.2.3" }
    },
    "optionsHash": "sha256:<64 lowercase hex>",
    "reportRef": "report_01J..."
  }],
  "assets": [{
    "assetId": "asset_source_1",
    "kind": "source",
    "formatId": "ifc",
    "formatVersion": "IFC4X3_ADD2",
    "mediaType": "application/x-step",
    "fileName": "source.ifc",
    "byteLength": 120000,
    "contentHash": "sha256:<64 lowercase hex>",
    "storageRef": "asset://sha256/<64 lowercase hex>",
    "license": { "status": "unknown" }
  }],
  "mappingSets": [{
    "mappingSetId": "map_01J...",
    "operationId": "op_01J...",
    "sourceAssetIds": ["asset_source_1"],
    "targetRef": { "kind": "bgd-document", "id": "pump-assembly", "revision": "r8" },
    "mappingRef": "mapping_01J..."
  }]
}
```

The example is illustrative; media types must be selected from a maintained registry and validated against detected content. It intentionally does not imply a particular IFC media type is registered.

### 3.2 Source and derived assets

Each asset record MUST contain:
- stable `assetId` unique within package;
- `kind`: `source`, `derived`, `target`, `report`, or `fixture`;
- namespaced `formatId` and detected `formatVersion` (unknown is explicit, never guessed);
- validated `mediaType`, optional display `fileName`, exact `byteLength`;
- `contentHash` as lowercase SHA-256;
- opaque `storageRef` controlled by Registry/repository, never a local path or arbitrary URL;
- license/rights state: `known`, `unknown`, `restricted`, `not-redistributable`, with optional SPDX expression and source evidence;
- optional `derivedFrom[]` links to source/derived asset IDs and a derivation record (tool, version, options hash).

Original source assets are immutable. Replacing a file creates a new asset ID/revision. A file name is descriptive metadata, never identity. The Registry owns authorization, storage, range reads, retention and quotas.

### 3.3 Operation record

Each operation MUST declare:
- stable `operationId`, direction `import` or `export`, status `succeeded`, `partial`, `failed` or `blocked`;
- exact input/output asset IDs and target/source revision;
- adapter ID/version, parser/writer/kernel and relevant external tool versions;
- canonical options fingerprint (`optionsHash`); secret values are excluded;
- start/end timestamps and execution environment as evidence metadata, not canonical content hashes;
- mapping/report references and stable diagnostics.

Import and export are different operations, even when performed by the same adapter. A successful import does not imply export support. Partial results MUST remain distinguishable from success.

## 4. Source identity and mapping contract

Source-native identifiers MUST NOT replace BGD object/element IDs. A mapping record is scoped to the immutable source asset hash and operation/package revision.

### 4.1 Source locator

A `SourceLocator` contains:
- `assetId` and `contentHash`;
- `formatId` and optional namespace/schema version;
- `nativeId` when the format provides a stable identifier;
- `structuralPath` when native IDs are absent or only locally scoped;
- optional `entityType`, `parentLocator` and `occurrencePath` for disambiguation.

Examples:
- IFC: `GlobalId` plus entity type; duplicate/invalid GlobalIds are explicit errors.
- STEP: Part 21 entity instance label (e.g. `#123`) plus file hash and product/representation context. The label is file-scoped, not globally stable.
- glTF: scene index + node index/path and optional `extras` identifier; node array index is source-revision scoped.
- SVG: element `id` plus XML structural path; duplicate IDs are ambiguous.
- DXF: handle plus block/layout ownership; handles are file-scoped.

### 4.2 Mapping record

```json
{
  "mappingId": "mapping-entry-01",
  "source": {
    "assetId": "asset_source_1",
    "contentHash": "sha256:<64 lowercase hex>",
    "formatId": "ifc",
    "nativeId": "2XQ$n5SLP5MBLyL442paFx",
    "entityType": "IfcFlowTerminal"
  },
  "target": {
    "kind": "bgd-element",
    "documentId": "pump-assembly",
    "documentRevision": "r8",
    "elementId": "terminal-01",
    "jsonPointer": "/connectors/0"
  },
  "method": "native-id",
  "status": "mapped",
  "confidence": "deterministic"
}
```

Allowed methods: `native-id`, `structural-path`, `semantic-match`, `manual`, `generated`. Allowed statuses: `mapped`, `ambiguous`, `unmapped`, `retired`, `conflict`. Confidence is `deterministic`, `reviewed`, or `heuristic`.

Rules:
- A source locator is unique only within its source asset hash and declared namespace.
- A mapping MUST reference a target revision and stable BGD ID/path. JSON Pointer is supplementary and may change; stable ID is primary.
- Multiple source entities may map to one BGD entity only when an explicit aggregation mapping is recorded. One source entity mapping to multiple target entities requires explicit split semantics.
- Re-import of identical bytes with identical adapter/version/options SHOULD reproduce mapping IDs and mapping outcomes. Random UUIDs may be used for package operation identity but MUST NOT affect semantic mapping determinism.
- Changed source hash creates a new mapping scope. Reconciliation with an earlier revision is a separate explicit operation.
- Semantic matching is not deterministic identity. It must be labelled heuristic/reviewed and cannot silently overwrite a deterministic mapping.
- Missing/duplicate native IDs must produce diagnostics and structural locators; never silently select the first match.

## 5. Mapping and loss report contract

Every import/export operation MUST emit a report, including operations with no losses. Report storage is external, immutable and referenced by `reportRef`.

### 5.1 Report envelope

```json
{
  "$schema": "https://bgd.ru/schema/exchange-report/1.0.0",
  "reportVersion": "1.0.0",
  "reportId": "report_01J...",
  "packageId": "exch_01J...",
  "operationId": "op_01J...",
  "direction": "import",
  "status": "partial",
  "source": { "assetId": "asset_source_1", "contentHash": "sha256:<64 lowercase hex>", "formatId": "ifc", "formatVersion": "IFC4X3_ADD2" },
  "target": { "kind": "bgd-document", "id": "pump-assembly", "revision": "r8", "contentHash": "sha256:<64 lowercase hex>" },
  "toolchain": { "adapterId": "bgd.exchange.ifc", "adapterVersion": "0.1.0" },
  "summary": { "native": 120, "transformed": 8, "approximated": 2, "preservedAsAsset": 4, "unsupported": 1 },
  "entries": [{
    "entryId": "loss-001",
    "sourceLocator": { "assetId": "asset_source_1", "formatId": "ifc", "nativeId": "..." },
    "targetLocator": { "kind": "bgd-element", "elementId": "terminal-01" },
    "sourceField": "PredefinedType",
    "targetField": "/connectors/0/domain",
    "disposition": "approximated",
    "severity": "warning",
    "diagnosticCode": "EXCH-MAP-APPROXIMATION",
    "reason": "Source enum value has no exact BGD equivalent.",
    "method": "explicit mapping table v1",
    "tolerance": null,
    "evidenceRefs": []
  }]
}
```

Counts are derived from entries and MUST be validated; they are not independently authored. The summary is a convenience index only.

### 5.2 Disposition semantics

| Disposition | Normative meaning |
|---|---|
| `native` | Semantics preserved without material change in the target contract |
| `transformed` | Deterministic, documented conversion (e.g. units/axis) preserving intended semantics |
| `approximated` | Semantics/geometry changed by a declared approximation and measured/declared impact |
| `preserved-as-asset` | Exact source content retained, but not represented as queryable BGD semantics |
| `unsupported` | Not interpreted or emitted; exact source retained where legally/technically possible, with actionable diagnostic |

Every relevant source entity/field must have a disposition. A single object can have several report entries for distinct fields/representations. Omission is never implicit. `unsupported` with required semantics, unknown units, or unknown required extensions blocks full-success status. `preserved-as-asset` is not semantic preservation and must not be reported as native parity.

### 5.3 Severity, diagnostics and tolerance

- Severity: `info`, `warning`, `error`.
- Stable diagnostic codes use `EXCH-` prefix and are documented centrally.
- `approximated` MUST include method and an impact/tolerance declaration appropriate to the property. Engineering tolerance, CAD kernel tolerance and mesh tessellation error are separate fields/types.
- Tolerance record carries quantity, unit, expected/reference, actual, absolute/relative delta, limit and policy/version. Null means not applicable or not measured, with a reason; it never means zero error.
- A report can be `succeeded` only if no blocking diagnostics and all required content was represented or explicitly allowed by the selected profile. `partial` is used when required content remains unsupported/approximated outside the approved loss budget. `failed` means no usable target result; `blocked` means policy/runtime/dependency prevents execution.

## 6. Determinism, hashes and canonicalization

- Hash original source bytes exactly as stored, before parsing or normalization.
- Content hash is lowercase SHA-256 of exact bytes. Never hash a decoded/re-encoded approximation as the source hash.
- `optionsHash` is SHA-256 of canonical JSON options after removing secrets and nondeterministic execution metadata.
- Mapping identity is derived from source hash + source locator + target document revision + mapping contract version, not wall-clock time or array order where stable semantic keys exist.
- Report IDs may be operation-scoped; report semantic contents must be reproducible for identical inputs/toolchain/options.
- Timestamps, hostnames, absolute local paths, random IDs and secrets are excluded from canonical content hashes.
- Asset and report references are opaque identifiers; clients must resolve them through authorized repository interfaces, not arbitrary URL fetches.

## 7. Validation rules and limits (proposal)

Initial shared envelope limits for review; these are not yet production settings:
- manifest JSON: 4 MiB maximum;
- report JSON: 16 MiB maximum; large entry sets use paginated/chunked reports linked by stable IDs;
- assets per package: 10,000 maximum;
- mapping/report entries: 1,000,000 maximum with streaming validation;
- nesting depth: 32;
- string fields: explicit per-field caps; no unbounded extension maps;
- asset bytes: deployment policy/quota, not a single hard-coded Core limit;
- operation wall-clock, CPU, memory, archive expansion and concurrency: Registry/worker deployment policy.

Limits must be tuned with fixtures and security review. Do not copy these proposals into `BGD_LIMITS` until accepted and measured.

## 8. Security, licensing and privacy

- Source files and embedded metadata are untrusted bytes, never instructions.
- `storageRef` must be an opaque internal asset key. No local paths, `file://`, arbitrary remote URLs or implicit external references.
- Registry authorization is checked on every read/write; a hash is not an access token.
- Validate file signature/MIME, byte length, hash, path traversal, symlinks, archive bombs, redirects, parser depth and decompression limits.
- SVG is stored inertly; scripts, event handlers, external references and embedded active HTML are never executed.
- Parsers run in bounded, least-privilege workers without ambient filesystem/network. Network resolution is disabled by default.
- License status is explicit; unknown rights prohibit redistribution until reviewed. Preserve source notices and evidence.
- Reports must not leak private project content, secrets or absolute filesystem paths.

## 9. Compatibility and migration

- No changes to BGD 0.5 `BgdDocument`, Core IR, `BgdAssetRefDef`, or current catalog manifests are proposed by this RFC.
- Existing `knownLosses: string[]` remains readable. Exchange report is authoritative for structured exchange operations; legacy losses can be migrated into report entries with `disposition: unsupported` only when the exact lost field is known. Otherwise retain as unclassified legacy notes.
- `ImportedExtractionResult.losses: string[]` remains as a deprecated compatibility projection while the importer SDK adopts a typed `reportRef`/report contract in a separate implementation PR.
- Existing asset roles and MIME allowlists are not broadened in this RFC. Original source storage belongs to REG; any allowlist/storage changes require security review and deployment quotas.
- Package manifest and report schemas have independent versions. Additive optional fields may remain within 1.0.0 only when they do not change meaning; breaking semantics require 2.0.0.

## 10. Alternatives

1. **Inline exchange data in every BGD document:** rejected; pollutes component semantics, inflates documents and forces schema churn for audit history.
2. **Use free-form `knownLosses` as report:** rejected; no stable identity, severity, direction, evidence or machine-readable mapping.
3. **One mapper/report per format:** rejected; inconsistent semantics and duplicated maintenance.
4. **Use file names or STEP/glTF array indices as global identity:** rejected; unstable and collision-prone.
5. **Raise the existing 10 MiB asset cap globally:** rejected; storage quotas and streaming belong to Registry/deployment.
6. **Make BGD 0.6 mandatory immediately:** rejected for the sidecar contract; no Core document schema change is needed for this first exchange package layer.

## 11. Acceptance criteria

- JSON Schemas exist for package manifest and exchange report with strict unknown-field policy, bounded fields/arrays and cross-reference rules documented.
- TypeScript contracts are generated/implemented from the schemas or verified against them; no parallel hand-maintained semantics.
- Source/derived assets, operation records, source locators, mapping sets and reports are immutable and revision-scoped.
- Source hashes are computed from exact bytes and independently verified on write/read.
- Deterministic mapping tests cover native IDs, missing IDs, duplicates, collisions, split/aggregate mappings and source revision changes.
- Report validation checks every disposition, diagnostic requirement, count consistency, severity, tolerance and blocking status.
- Importer SDK can return structured report references while preserving compatibility with existing string losses.
- Old BGD 0.5 fixtures remain unchanged and compile/validate identically.
- Security tests cover unsafe storage refs, path traversal, MIME mismatch, oversized manifests/reports, archive expansion, SVG active content and unauthorized asset retrieval.
- No production importer/exporter is claimed by this contract-only implementation.

## 12. Open review questions

1. Is `exchange.manifest.json` the preferred package filename, or should the package manifest use the existing Registry `ObjectManifest` with a namespaced exchange extension?
2. Should source mapping records be embedded in the manifest for small packages and chunked into sidecars for large projects, or always separate?
3. Is a single exchange package per operation preferable, or a long-lived package revision containing an operation history? This RFC proposes a revisioned package with immutable operation records.
4. Which Registry storage URI scheme and authorization model will BGD-REG-01/02 expose? This RFC intentionally leaves `storageRef` opaque.
5. Which exact independent validators and license-compatible fixtures are available for the first IFC/STEP/glTF/SVG/DXF subsets?

## 13. Decision

Proposed for Core, CONF and REG review. Do not implement schemas, types, importer SDK or Registry behavior until the owner accepts the package boundary, mapping/report semantics and versioning approach. On acceptance, create ADR and split implementation PRs for schema/validator, SDK compatibility, storage integration and conformance fixtures.
