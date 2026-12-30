# RFC-EXCH-02 — Versioned Exchange Package, Identity Mapping and Loss Report Contracts

**Status:** accepted by the BGD standard owner on 2026-12-30 for the contract direction; implementation remains gated and is not authorized by this RFC alone (see [ADR-009](adr/ADR-009-exchange-package-mapping-and-report-contracts.md)).  
**Author / reviewers:** Author: BGD standard owner (`rubimtech`). Reviewed for Core, CONF, REG and domain MECH/BIM/VIS/DOC/GIS boundaries before acceptance; implementation reviews remain required per task.  
**Workstream / task IDs:** BGD-EXCH-02 (CORE / CONF / REG boundary); depends on BGD-EXCH-01, BGD-GIS-01 (coordinate boundary), BGD-REG-01/02 (storage), BGD-EXCH-03 (fixtures).  
**Baseline:** BGD 0.5.0 draft; main baseline `b6f66e0071f7483e24edc3fe46e32f65ad1d3c1f`.  
**Affected contracts / dependencies:** new exchange sidecar schemas (package manifest, mapping set, exchange report); no BGD 0.5 `BgdDocument`, Core IR or existing asset/provenance types change.  
**Parent:** [RFC-EXCH-01](RFC-EXCH-01_SOURCE_PRESERVATION_AND_LOSS_REPORT.md), [ADR-008](adr/ADR-008-exchange-preservation-boundary.md).  
**Related:** [Exchange baseline](EXCHANGE_FORMATS_BASELINE.md), [RFC process](../BGD_RFC_PROCESS.md), [CONFORMANCE](../CONFORMANCE.md), [Task graph](../TASK_GRAPH.md).

## 1. Problem and use cases

BGD 0.5 currently has:
- `BgdAssetRefDef` with a closed role enum, a URI, hash, MIME, byte size and limited format/unit/frame metadata;
- `BgdProvenanceDef` with optional source kind, hashes, import method, assumptions and free-form `knownLosses`;
- `ImportedExtractionResult` with a source kind, hashes, normalized draft, preserved asset refs, string losses and diagnostics;
- `ImporterPipelineReport` with string losses and statuses `draft-ready | needs-review | blocked | failed`;
- `ObjectManifest` for component dependencies/assets.

These are useful primitives, but none is a complete exchange transaction contract. They do not model immutable source asset identity/revision, a stable mapping from source-native locators to BGD IDs, per-entity dispositions, structured loss evidence, exact toolchain/options, units/axes/frames, or import/export symmetry. The existing `knownLosses: string[]` must remain backward compatible but cannot be the canonical loss-report format.

Use cases:
- import IFC/STEP/glTF/SVG/DXF into a BGD project while preserving exact source bytes and a deterministic source identity map;
- export a BGD revision to an external format with an explicit capability subset and loss report;
- re-import an export and compare identity, semantics and geometry against the source;
- reconcile a new source revision with an earlier mapping without silently rewriting history;
- support large models (e.g. full IFC projects) without materializing one million individual report entries;
- add future formats without duplicating registries, mapping engines or report implementations.

## 2. Existing capabilities and actual gap

| Existing | What it provides | Gap for exchange operations |
|---|---|---|
| `BgdAssetRefDef` | role, uri, hash, MIME, byte size, format/unit/frame hints | not an immutable exchange asset record; no storage ref, license split, derived links, media validation policy |
| `BgdProvenanceDef` | source kind, hashes, method, assumptions, `knownLosses` strings | no structured dispositions, diagnostics, severity, tolerance, mapping identity |
| `ImportedExtractionResult` | source kind/hashes, normalized draft, preserved refs, string losses, diagnostics | no sidecar relation, coverage universe, direction union, report reference |
| `ImporterPipelineReport` | pipeline statuses and `losses: string[]` | statuses do not match operation lifecycle; losses are untyped strings |
| `ObjectManifest` | component dependency/assets manifest | describes package dependencies, not source-to-BGD exchange lineage |
| `BGD_LIMITS` / 10 MiB local catalog cap | local catalog safety limits | not exchange manifest/report limits; binary caps stay deployment policy |

## 3. Non-goals

- Implementing parsers, writers, CAD kernels, Registry service, validators or UI in this RFC.
- Changing BGD 0.5 `BgdDocument`, Core IR, `BgdAssetRefDef`, `BgdProvenanceDef`, `ImporterPipelineReport` or existing catalog documents in place.
- Claiming lossless interchange between different semantic domains or BRep/editability from mesh.
- Storing large binary payloads or base64 source files inside canonical JSON.
- Defining CRS, georeferencing or vertical datum independently of BGD-GIS-01.
- Defining format-specific mappings, entity tables or adapter capabilities (owned by MECH/BIM/VIS/DOC tasks).
- Authorizing implementation before Core/REG/owner acceptance.

## 4. Proposed decision and artifacts

Adopt a **sidecar exchange package** with three versioned canonical artifacts, independent of the BGD document schema version:

| Artifact | Schema `$id` | File convention | Purpose |
|---|---|---|---|
| Exchange Package Manifest | `https://bgd-spec.local/schemas/exchange/1.0.0/exchange-package.schema.json` | `exchange.manifest.json` | package lineage: endpoints, operations, assets, mapping-set and report references, canonical hash |
| Exchange Mapping Set | `https://bgd-spec.local/schemas/exchange/1.0.0/exchange-mapping.schema.json` | `mappings/<mappingSetId>.exchange-mapping.json` | immutable deterministic source-locator ↔ BGD identity mappings for one scope |
| Exchange Report | `https://bgd-spec.local/schemas/exchange/1.0.0/exchange-report.schema.json` | `reports/<operationId>.exchange-report.json` | coverage, dispositions, diagnostics, tolerances, summary for one operation |

Schema identifier rules:
- `$id` values follow the existing repository convention `https://bgd-spec.local/schemas/<domain>/<version>/<file>.schema.json` (same authority as `spec/0.5/bgd.schema.json`). `bgd-spec.local` is a local placeholder authority, not a live public domain; hosting and final domain are an owner decision before acceptance.
- Schema versions are independent of BGD schema versions. Sidecar schema changes never mutate BGD 0.5.

Storage boundary:
- Artifacts are canonical JSON documents stored as ordinary package/Registry artifacts, referenced by opaque IDs; no base64 source bytes in BGD JSON.
- The manifest links the exact BGD document revision/hash and immutable source/derived assets. Exchange history and per-entity mappings live in the exchange package, not in `BgdDocument`.
- Reports are their own artifacts referenced by `reportRef`; they are **not** assets (there is no `report` asset kind and no second pointer to the same report).

**Compatibility proposal:** do not bump BGD schema 0.5 to introduce the sidecar. Existing types remain valid and readable. Any future inline BGD reference or Core semantic change requires a separate schema RFC and migration decision.

## 5. Canonicalization, hashes and determinism

### 5.1 Canonical JSON

Canonical JSON for hashing uses RFC 8785 JCS semantics for the JSON subset allowed by these schemas:
- UTF-8, no BOM, no insignificant whitespace;
- object keys sorted by UTF-16 code units; arrays keep normative order stated in this RFC;
- no `NaN`/`Infinity`; numbers are finite; integers where the schema says integer;
- strings are NFC-normalized; no duplicate keys (rejected, never last-wins);
- SHA-256 is written as `sha256:<64 lowercase hex>`.

### 5.2 Canonical section versus evidence section

The manifest separates deterministic contract content from non-deterministic execution evidence:

- `canonical` — deterministic lineage: BGD document reference, operations (direction, status, endpoints, toolchain, optionsHash, units/frames, loss policy, reportRef, mappingSetRefs), assets, mapping-set descriptors. **Only `canonical` is covered by `canonicalHash`.**
- `evidence` — `createdAt`, per-operation `startedAt`/`finishedAt`, execution environment (runtime version, OS family, locale, worker ID). **Excluded from `canonicalHash`.**

Reports and mapping sets use the same split: their deterministic body is hashed (`reportHash`, `mappingSetHash`); `evidence` (generatedAt, timing, worker metadata) is excluded.

The package hash is `canonicalHash = sha256(JCS(canonical))` with `canonicalHash` itself not inside `canonical`. Timestamps, hostnames, absolute local paths, random IDs and secrets never appear inside `canonical`/deterministic bodies.

### 5.3 Deterministic identities

Deterministic IDs are derived from canonical content, not random generators:

- `mappingId = "m_" + sha256(JCS(mappingIdentityRecord))` where `mappingIdentityRecord` is defined in §6.2 (source content hash + canonical source locator + mapping contract version + mapping kind + stable target identity). **Target document revision and operation IDs are not part of `mappingId`.**
- `mappingSetId = "mapset_" + sha256(JCS({contractVersion, sourceContentHash, direction, toolchain, optionsHash, sortedMappingIds}))`.
- `operationId = "op_" + sha256(JCS(operationBodyWithoutId))` where `operationBodyWithoutId` excludes `operationId` and `evidence` fields.
- `reportId = "rep_" + sha256(JCS(reportBodyWithoutId))` where the body excludes `reportId` and `evidence`.
- `packageId = "pkg_" + sha256(JCS(canonical))` (equals the content hash identity prefix; the manifest also stores `canonicalHash`).

Re-import of identical bytes with identical adapter/version/options must reproduce `mappingId`, `mappingSetId`, `operationId`, `reportId` and `packageId`. Random UUIDs are not used for these identities. Evidence-only fields may differ between otherwise identical runs without changing canonical hashes.

## 6. Package manifest contract

### 6.1 Direction-keyed endpoints

Import and export are different operations; each operation has an explicit `direction` and a discriminated `source`/`target` pair:

| Direction | `source` | `target` |
|---|---|---|
| `import` | `external-file` endpoint | `bgd-document` endpoint |
| `export` | `bgd-document` endpoint | `external-file` endpoint |

- `external-file` endpoint: `{ "kind": "external-file", "assetId", "formatId", "formatVersion", "contentHash", "mediaType", "byteLength" }`.
- `bgd-document` endpoint: `{ "kind": "bgd-document", "id", "revision", "schemaVersion", "contentHash" }`.

The manifest has a single top-level `bgdDocument` reference (the BGD document involved in the package lineage), not a direction-specific top-level `target`. Invalid combinations (e.g. export with an `external-file` source) are rejected by schema `if/then` rules.

### 6.2 Manifest example (valid)

```json
{
  "$schema": "https://bgd-spec.local/schemas/exchange/1.0.0/exchange-package.schema.json",
  "packageVersion": "1.0.0",
  "packageId": "pkg_<64 lowercase hex>",
  "canonicalHash": "sha256:<64 lowercase hex>",
  "canonical": {
    "bgdDocument": {
      "id": "pump-assembly",
      "revision": "r8",
      "schemaVersion": "0.5.0",
      "contentHash": "sha256:<64 lowercase hex>"
    },
    "operations": [{
      "operationId": "op_<64 lowercase hex>",
      "direction": "import",
      "status": "partial",
      "source": {
        "kind": "external-file",
        "assetId": "asset_source_1",
        "formatId": "ifc",
        "formatVersion": "IFC4X3_ADD2",
        "contentHash": "sha256:<64 lowercase hex>",
        "mediaType": "application/x-step",
        "byteLength": 120000
      },
      "target": {
        "kind": "bgd-document",
        "id": "pump-assembly",
        "revision": "r8",
        "schemaVersion": "0.5.0",
        "contentHash": "sha256:<64 lowercase hex>"
      },
      "toolchain": {
        "adapterId": "bgd.exchange.ifc",
        "adapterVersion": "0.1.0",
        "parser": { "name": "example-parser", "version": "1.2.3" }
      },
      "optionsHash": "sha256:<64 lowercase hex>",
      "unitsAndFrames": {
        "source": {
          "lengthUnit": "metre",
          "angleUnit": "degree",
          "upAxis": "Z",
          "handedness": "right",
          "frameId": "ifc-world",
          "transformChain": ["site", "building", "storey"]
        },
        "target": {
          "lengthUnit": "millimetre",
          "angleUnit": "degree",
          "upAxis": "Z",
          "handedness": "right",
          "frameId": "bgd-world"
        },
        "conversion": {
          "lengthScale": 1000,
          "axisMapping": "identity",
          "crsRef": null,
          "crsNotApplicableReason": "IFC file carries no georeferencing; BGD-GIS-01 contract not invoked"
        }
      },
      "lossPolicy": {
        "policyId": "ifc-import-v1",
        "policyVersion": "1",
        "allowedDispositions": ["native", "transformed", "approximated", "preserved-as-asset"],
        "maxAllowedSeverity": "warning",
        "approvalRef": "docs/rfcs/ifc-import-v1-policy"
      },
      "reportRef": "rep_<64 lowercase hex>",
      "mappingSetRefs": ["mapset_<64 lowercase hex>"]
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
      "license": {
        "status": "unknown",
        "spdx": null,
        "redistribution": "unknown",
        "noticesAssetId": null,
        "evidenceRefs": []
      }
    }],
    "mappingSets": [{
      "mappingSetId": "mapset_<64 lowercase hex>",
      "operationId": "op_<64 lowercase hex>",
      "mappingSetRef": "mappings/mapset_<64 lowercase hex>.exchange-mapping.json"
    }]
  },
  "evidence": {
    "createdAt": "2026-12-30T18:00:00Z",
    "runs": [{
      "operationId": "op_<64 lowercase hex>",
      "startedAt": "2026-12-30T17:59:58Z",
      "finishedAt": "2026-12-30T18:00:00Z",
      "environment": { "osFamily": "Windows", "runtime": "node 24", "workerId": "w-3" }
    }]
  }
}
```

The example is illustrative; media types must be selected from a maintained registry and validated against detected content and file signature. It does not imply a particular IFC media type is registered.

### 6.3 Asset record

Each asset record contains:
- `assetId` unique within package; `kind`: `source`, `derived` or `export-target` (no `report` or `fixture` kind — reports are separate artifacts and test fixtures live in test packages, not production manifests);
- namespaced `formatId` and detected `formatVersion` (unknown is explicit `null` with a diagnostic, never guessed);
- validated `mediaType`, optional display `fileName`, exact `byteLength`;
- `contentHash` as lowercase SHA-256 of exact stored bytes;
- opaque `storageRef` controlled by Registry/repository, never a local path or arbitrary URL;
- `license`: **two independent fields**:
  - `status`: `known | unknown` (whether rights are established);
  - `redistribution`: `allowed | restricted | prohibited | unknown` (what is permitted);
  - optional `spdx` (required when `known` and a standard license applies), `noticesAssetId`, `evidenceRefs[]`;
- optional `derivedFrom[]` asset IDs and a derivation record (tool ID/version, optionsHash), plus optional `derived` metadata.

Original source assets are immutable. Replacing a file creates a new asset ID. File name is display metadata, never identity. Registry owns authorization, storage, range reads, retention and quotas.

### 6.4 Operation record

Each operation declares:
- `operationId`, `direction`, `status`: `succeeded | partial | failed | blocked`;
- direction-keyed `source`/`target` endpoints (§6.1);
- `toolchain`: adapter ID/version plus parser/writer/kernel/tool versions that affect output;
- canonical `optionsHash` (secrets removed; execution metadata excluded);
- `unitsAndFrames` (§6.5);
- `lossPolicy` (§8.4) or `null` when only loss-free dispositions are allowed;
- `reportRef`, `mappingSetRefs[]`;
- execution start/end timestamps and environment appear only in manifest `evidence.runs[]`.

Import and export are separate operations even with the same adapter. A successful import does not imply export support. Partial results must remain distinguishable from success.

### 6.5 Units, axes, frames and transforms

Every operation MUST carry `unitsAndFrames`:
- `source`: `lengthUnit` (UCUM code or explicit `null`), `angleUnit`, `upAxis` (`X|Y|Z`), `handedness` (`left|right`), `frameId`, ordered `transformChain[]` (named placements from source root to model space), and optional source placement records in `evidence` or report entries;
- `target`: corresponding BGD convention (`millimetre`, `degree`, `Z`, `right`, `bgd-world`) or an explicitly selected profile;
- `conversion`: deterministic length scale, axis mapping identifier (e.g. `gltf-y-up-to-bgd-z-up`), optional rotation/translation/affine parameters stated by a future transform contract, and conversion tolerance.

CRS/georeferencing: `crsRef` is owned by BGD-GIS-01 and is an opaque reference or `null`. If the source has no CRS or the format carries no georeferencing, `crsRef: null` requires `crsNotApplicableReason` (or `unknownCrs: true` with a blocking diagnostic). Exchange must never invent a CRS or guess units. An operation requiring known units/CRS while the source is unknown/absent MUST be `blocked` (or `partial` only if the policy explicitly allows the field as `unsupported` and required semantics are not affected).

Full 4×4 transform/affine schema remains deferred to a dedicated schema RFC/ADR; this RFC records the conversion contract and tolerance, not a new Core transform type.

### 6.6 Extension point

Known objects reject unknown fields (`additionalProperties: false`). Format-specific data uses a bounded, namespaced extension object where the schema allows it (`extensions` on manifest, operation, asset, mapping set, report entry, source locator):

```json
"extensions": {
  "ifc.elementary/step-context": {
    "contractVersion": "1.0.0",
    "data": { "schemaIdentifier": "IFC4X3_ADD2" }
  }
}
```

Rules:
- keys match `^[a-z0-9]+(\.[a-z0-9-]+)+$` (reverse-DNS/vendor namespace), max 16 keys per object;
- value has `contractVersion` and bounded `data` (max 8 KiB per namespace, total 32 KiB per object, depth ≤ 8);
- extension data never overrides normative fields, grants permissions, changes units or hides unsupported dispositions;
- unknown namespaces are preserved in immutable reports/manifests but ignored by Core evaluators; no unknown top-level field is accepted.

## 7. Source identity and mapping contract

Source-native identifiers MUST NOT replace BGD object/element IDs. A mapping record is scoped to the immutable source asset hash; the target document revision is a scope attribute, not part of mapping identity.

### 7.1 Source locator

A `SourceLocator` contains:
- `assetId` and `contentHash`;
- `formatId` and optional `namespace`/`schemaVersion`;
- `nativeId` when the format provides a stable identifier;
- `structuralPath` when native IDs are absent or locally scoped;
- optional `entityType`, `parentLocator`, `occurrencePath`;
- optional bounded namespaced `extensions` for format-specific locator data.

Examples:
- IFC: `GlobalId` plus entity type; duplicate/invalid GlobalIds are explicit errors.
- STEP: Part 21 entity instance label (`#123`) plus file hash and product/representation context; label is file-scoped.
- glTF: scene/node path plus optional `extras` identifier; array index is source-revision scoped and never a global identity.
- SVG: element `id` plus XML structural path; duplicate IDs are ambiguous.
- DXF: handle plus block/layout ownership; handles are file-scoped.

### 7.2 Mapping set schema and mapping identity

A mapping set document:

```json
{
  "$schema": "https://bgd-spec.local/schemas/exchange/1.0.0/exchange-mapping.schema.json",
  "mappingSetVersion": "1.0.0",
  "mappingSetId": "mapset_<64 lowercase hex>",
  "mappingSetHash": "sha256:<64 lowercase hex>",
  "scope": {
    "contractVersion": "1.0.0",
    "source": {
      "assetId": "asset_source_1",
      "contentHash": "sha256:<64 lowercase hex>",
      "formatId": "ifc",
      "formatVersion": "IFC4X3_ADD2"
    },
    "target": {
      "documentId": "pump-assembly",
      "documentRevision": "r8",
      "schemaVersion": "0.5.0"
    }
  },
  "entries": [{
    "mappingId": "m_<64 lowercase hex>",
    "mappingKind": "identity",
    "sourceLocators": [{
      "assetId": "asset_source_1",
      "contentHash": "sha256:<64 lowercase hex>",
      "formatId": "ifc",
      "nativeId": "2XQ$n5SLP5MBLyL442paFx",
      "entityType": "IfcFlowTerminal"
    }],
    "target": {
      "kind": "bgd-connector",
      "documentId": "pump-assembly",
      "targetRevision": "r8",
      "elementId": "terminal-01",
      "connectorId": "power-in",
      "jsonPointer": "/elements/terminal-01/connectors/power-in"
    },
    "method": "native-id",
    "status": "mapped",
    "confidence": "deterministic"
  }],
  "reconciliation": null,
  "evidence": { "generatedAt": "2026-12-30T18:00:00Z" }
}
```

Mapping identity formula (normative):

```
mappingId = "m_" + sha256(JCS({
  "contractVersion": "1.0.0",
  "mappingKind": "identity" | "split" | "aggregate",
  "sourceContentHash": "<sha256:...>",
  "sourceLocators": [ canonical locators sorted by (formatId, nativeId or structuralPath, occurrencePath) ],
  "targetIdentity": {
    "targetKind": "bgd-element" | "bgd-connector" | "bgd-anchor" | "bgd-assembly",
    "documentId": "...",
    "elementId": "...",
    "subId": "<optional connector/anchor id>"
  }
}))
```

Included: source hash, canonical source locator(s), mapping contract version, mapping kind, stable target identity. Excluded: target document revision (`targetRevision` is a scope attribute), operation/package IDs, wall-clock time, array order, and JSON Pointer (supplementary debug path; stable IDs are primary).

Mapping kinds:
- `identity` — one source locator to one stable target identity;
- `split` — one source locator to multiple targets; each split record is a separate mapping entry with a distinct `targetIdentity` (thus distinct `mappingId`), sharing the same source locator; `splitGroup` names the group;
- `aggregate` — multiple source locators to one target; `sourceLocators` contains all members; explicit aggregation required.

Allowed methods: `native-id`, `structural-path`, `semantic-match`, `manual`, `generated`. Allowed statuses: `mapped`, `ambiguous`, `unmapped`, `conflict`. Confidence: `deterministic`, `reviewed`, `heuristic`. There is no `retired` mapping status: mappings are immutable per set/revision; superseding or dropping a mapping is recorded by a separate reconciliation operation producing a new mapping set and report.

Rules:
- A source locator is unique only within its source asset hash and declared namespace.
- A mapping references stable BGD IDs (element/connector/anchor); JSON Pointer is supplementary and never the only target reference; array indices are not accepted as target identity.
- Multiple source entities may map to one BGD entity only as an explicit `aggregate` mapping; one source to multiple targets only as explicit `split` entries.
- Re-import of identical bytes with identical adapter/version/options reproduces `mappingId` and outcomes (§5.3).
- Changed source hash creates a new mapping scope; reconciliation with an earlier revision is a separate explicit operation recorded in `reconciliation` (see below) and in its report.
- Semantic matching is not deterministic identity; it is `heuristic` or `reviewed` and cannot overwrite a deterministic mapping silently.
- Missing/duplicate native IDs produce diagnostics and structural locators; never silently select the first match.

Reconciliation record (in a new mapping set, `reconciliation` non-null):

```json
"reconciliation": {
  "previousMappingSetId": "mapset_<64 hex>",
  "previousSourceHash": "sha256:<64 hex>",
  "operationId": "op_<64 hex>",
  "resolved": [{ "mappingId": "m_...", "outcome": "kept-verified" }],
  "superseded": [{ "previousMappingId": "m_...", "replacementMappingId": "m_..." }],
  "dropped": [{ "previousMappingId": "m_...", "reason": "source entity removed", "diagnosticCode": "EXCH-RECON-DROPPED" }]
}
```

## 8. Mapping and loss report contract

Every import/export operation MUST emit a report, including operations with zero losses. Reports are immutable external artifacts referenced by `reportRef` and are not assets.

### 8.1 Coverage universe and completeness

The report declares the exact universe it accounts for:

```json
"coverage": {
  "formatId": "ifc",
  "formatVersion": "IFC4X3_ADD2",
  "adapterVersion": "0.1.0",
  "declaredSubsetId": "ifc4x3-exchange-subset-v1",
  "scopeStatement": "All IfcProduct entities and their Pset/quantity fields declared by the adapter subset",
  "entityCounts": { "IfcFlowTerminal": 120, "IfcPipeSegment": 15, "IfcRelationship": 0 },
  "totalEntities": 135
}
```

- **Every entity/field inside the declared coverage universe MUST have a disposition.** The universe is the adapter's declared format subset plus every top-level entity the parser encountered in the source; entities outside the subset are still covered as `unsupported` or `preserved-as-asset` (never silently absent).
- Accounting MUST be exhaustive: the report's entries (entity + aggregate counts) MUST sum to `totalEntities` for entities, and aggregate entries MUST enumerate their `selector` (entity type + field selector/pattern) and `count`.
- Large sources use **aggregate entries** (one entry per entity type/field with `mode: "aggregate"`, `count`, optional `sampleLocators[]`, same disposition/method/diagnostic for all members). Aggregate entries are mandatory for sets above the deployment's per-entry threshold and are valid for any count > 1.
- Every source field with a distinct disposition gets its own entry (entity or aggregate); a single object may have several entries for distinct fields/representations.
- Summary and entityCounts are derived from entries and validated; mismatch is a schema/semantic validation error.

### 8.2 Report envelope example (valid)

```json
{
  "$schema": "https://bgd-spec.local/schemas/exchange/1.0.0/exchange-report.schema.json",
  "reportVersion": "1.0.0",
  "reportId": "rep_<64 lowercase hex>",
  "reportHash": "sha256:<64 lowercase hex>",
  "packageId": "pkg_<64 lowercase hex>",
  "operationId": "op_<64 lowercase hex>",
  "direction": "import",
  "status": "partial",
  "source": {
    "kind": "external-file",
    "assetId": "asset_source_1",
    "formatId": "ifc",
    "formatVersion": "IFC4X3_ADD2",
    "contentHash": "sha256:<64 lowercase hex>"
  },
  "target": {
    "kind": "bgd-document",
    "id": "pump-assembly",
    "revision": "r8",
    "schemaVersion": "0.5.0",
    "contentHash": "sha256:<64 lowercase hex>"
  },
  "toolchain": { "adapterId": "bgd.exchange.ifc", "adapterVersion": "0.1.0" },
  "optionsHash": "sha256:<64 lowercase hex>",
  "unitsAndFrames": {
    "source": { "lengthUnit": "metre", "angleUnit": "degree", "upAxis": "Z", "handedness": "right", "frameId": "ifc-world", "transformChain": ["site", "building", "storey"] },
    "target": { "lengthUnit": "millimetre", "angleUnit": "degree", "upAxis": "Z", "handedness": "right", "frameId": "bgd-world" },
    "conversion": { "lengthScale": 1000, "axisMapping": "identity", "crsRef": null, "crsNotApplicableReason": "no georeferencing in source" }
  },
  "lossPolicy": { "policyId": "ifc-import-v1", "policyVersion": "1", "allowedDispositions": ["native", "transformed", "approximated", "preserved-as-asset"], "maxAllowedSeverity": "warning", "approvalRef": "docs/rfcs/ifc-import-v1-policy" },
  "coverage": {
    "formatId": "ifc",
    "formatVersion": "IFC4X3_ADD2",
    "adapterVersion": "0.1.0",
    "declaredSubsetId": "ifc4x3-exchange-subset-v1",
    "scopeStatement": "All IfcProduct entities and their Pset/quantity fields declared by the adapter subset",
    "entityCounts": { "IfcFlowTerminal": 120, "IfcPipeSegment": 15 },
    "totalEntities": 135
  },
  "summary": { "native": 120, "transformed": 8, "approximated": 2, "preservedAsAsset": 4, "unsupported": 1 },
  "entries": [{
    "entryId": "e_<64 lowercase hex>",
    "mode": "entity",
    "sourceLocator": {
      "assetId": "asset_source_1",
      "contentHash": "sha256:<64 lowercase hex>",
      "formatId": "ifc",
      "nativeId": "2XQ$n5SLP5MBLyL442paFx",
      "entityType": "IfcFlowTerminal"
    },
    "targetLocator": {
      "kind": "bgd-connector",
      "elementId": "terminal-01",
      "connectorId": "power-in"
    },
    "sourceField": "PredefinedType",
    "targetField": "/elements/terminal-01/connectors/power-in/domain",
    "disposition": "approximated",
    "severity": "warning",
    "diagnosticCode": "EXCH-MAP-APPROXIMATION",
    "reason": "Source enum value has no exact BGD equivalent.",
    "method": "explicit mapping table v1",
    "tolerances": {
      "engineering": null,
      "kernel": null,
      "tessellation": null
    },
    "toleranceNotApplicableReason": "Enum mapping has no geometric quantity; exact value is not applicable.",
    "evidenceRefs": []
  }],
  "evidence": { "generatedAt": "2026-12-30T18:00:00Z" }
}
```

For an `export` operation, `direction` is `"export"`, `source` is the `bgd-document` endpoint and `target` is the `external-file` endpoint (same direction-keyed union as §6.1).

### 8.3 Disposition semantics

| Disposition | Normative meaning |
|---|---|
| `native` | Semantics preserved without material change in the target contract |
| `transformed` | Deterministic, documented conversion (e.g. units/axis/frame) preserving intended semantics |
| `approximated` | Semantics/geometry changed by a declared approximation with measured/declared impact |
| `preserved-as-asset` | Exact source content retained, but not represented as queryable BGD semantics |
| `unsupported` | Not interpreted or emitted; exact source retained where legally/technically possible, with actionable diagnostic |

Omission is never implicit. `preserved-as-asset` is not semantic preservation and must not be reported as native parity. `unsupported` with required semantics, unknown units, or unknown required extensions blocks full-success status.

### 8.4 Status rules and loss policy

An operation/report status is determined by diagnostics and entries, not authored independently:
- `succeeded`: no `error` severity, no `unsupported` entry affecting required semantics, no blocking diagnostic, and every `approximated`/`preserved-as-asset` entry is allowed by the operation's `lossPolicy`;
- `partial`: the operation produced a usable result but some required content is `unsupported`/`approximated` outside the allowed set, or warnings/unsupported non-required fields remain; `lossPolicy` may allow this state only for the listed dispositions and severities;
- `failed`: no usable target result;
- `blocked`: policy/runtime/dependency/unknown required units/CRS prevents execution.

`lossPolicy` is an explicit, versioned declaration of the allowed dispositions/severities for that operation with an `approvalRef` (profile/policy document or owner decision). If `lossPolicy` is `null`, only `native` and `transformed` are allowed without blocking; any `approximated` or `unsupported` makes the report `partial` (or `failed` when required semantics are lost). "Approved loss budget" means this declared `lossPolicy`, not an undocumented assumption.

### 8.5 Severity, diagnostics and tolerances

- Severity: `info`, `warning`, `error`.
- Stable diagnostic codes use the `EXCH-` prefix and are documented centrally.
- `approximated` MUST include `method` and either a tolerance declaration or a justified `toleranceNotApplicableReason` with policy reference.
- `tolerances` has three **separate typed records** (never one interchangeable field):
  - `engineering` — manufacturing/functional tolerance;
  - `kernel` — CAD-kernel modeling tolerance;
  - `tessellation` — mesh/deviation error.
  Each record carries `quantity`, `unit` (UCUM), `expected` or `reference`, `actual`, `absoluteDelta`, `relativeDelta`, `limit`, `policy`, `policyVersion`. A `null` entry means "not applicable or not measured" and MUST have `toleranceNotApplicableReason`; `null` never means zero error.
- `transformed` unit/axis conversions MUST reference the conversion tolerance or state that the conversion is exact.

## 9. Validation rules, limits and unknown fields

Initial shared envelope limits for review (not production settings; not copied into `BGD_LIMITS`):
- manifest JSON: 4 MiB; canonical section: 2 MiB maximum;
- report JSON: 16 MiB; larger reports are split into deterministic chunks with `chunk: { part, total, previousChunkHash }` linked by stable ID;
- mapping-set JSON: 16 MiB;
- assets per package: 10,000; operations per package: 1,000; mapping entries per mapping set: 1,000,000 (streaming validation; larger sets use aggregate entries or split sets by scope);
- report entries: 1,000,000 maximum; aggregate entries cover large populations;
- nesting depth: 32; extension depth ≤ 8, ≤ 16 namespaces per object, ≤ 32 KiB per object;
- string caps explicit per field; no unbounded maps or arrays;
- asset bytes: deployment policy/quota, not a hard-coded Core limit;
- wall-clock/CPU/memory/archive expansion/concurrency: Registry/worker deployment policy.

Validation rejects: duplicate JSON keys, unknown fields in non-extension objects, unnamespaced extension keys, entry counts not summing to coverage totals, summary mismatches, mapping/asset/report references that do not resolve within the package, direction/endpoint mismatch, non-deterministic IDs in canonical sections, and `succeeded` with blocking diagnostics.

Limits must be tuned with fixtures and security review.

## 10. Valid, invalid and edge-case examples

### 10.1 Invalid examples (must fail validation)

| Case | Why invalid |
|---|---|
| `approximated` entry with `tolerances: { "engineering": null, "kernel": null, "tessellation": null }` and no `toleranceNotApplicableReason` | violates approximated-evidence rule (§8.5) |
| `status: "succeeded"` with an `unsupported` entry for a required field or an `error` diagnostic | status contradiction (§8.4) |
| `export` operation whose `source.kind` is `external-file` or `import` with `source.kind` is `bgd-document` | direction/endpoint union violation (§6.1) |
| mapping target `"jsonPointer": "/connectors/0"` with no `connectorId`/ID path | array index is not stable identity (§7.2) |
| `extensions: { "step_context": { ... } }` | unnamespaced extension key (§6.6) |
| extra top-level property `"createdAt"` inside `canonical` | unknown field + non-deterministic content in canonical hash (§5.2) |
| `coverage.totalEntities: 10` while aggregate/entity entry counts sum to 9 | accounting mismatch (§8.1) |
| source `contentHash` computed from decoded/re-encoded bytes | exact-bytes rule (§5) |
| asset `license.status: "restricted"` | license status and redistribution are separate fields (§6.3) |
| `mappingId` containing `targetRevision` | revision is scope, excluded from ID (§5.3, §7.2) |
| `approximated` unit conversion with unknown `lengthUnit` and no `blocked` status | unknown units never guessed (§6.5) |
| `report` or `fixture` asset kind | removed asset kinds (§6.3) |

### 10.2 Edge cases

- Empty operation (`totalEntities: 0`, `entries: []`) still emits a report with `coverage` and `summary` zeroes and status `succeeded`.
- Duplicate or missing IFC `GlobalId`: explicit `ambiguous`/`conflict` diagnostics and structural locators; no first-match selection.
- Split mapping: one source entity to two targets yields two entries with distinct `mappingId`s sharing the source locator and `splitGroup`.
- Aggregate mapping: many source entities to one BGD assembly element; mapping set stores all locators or a bounded locator range plus aggregation rule.
- Aggregate report entry: 100,000 identical `native` connectors summarized in one entry with `mode: "aggregate"`, `count: 100000`, selector and sample locators; totals reconcile.
- glTF Y-up metres to BGD Z-up millimetres: explicit `axisMapping: "gltf-y-up-to-bgd-z-up"`, `lengthScale: 1000`, transformation entries and tolerance.
- Source revision change: new source hash → new mapping set; reconciliation record lists kept/superseded/dropped mappings; no in-place mutation of the previous set.
- Unknown redistribution rights (`unknown`) may be imported for local analysis but export/redistribution requires policy approval or `blocked`.
- Unknown required extension in glTF/DXF: `unsupported` entry + blocking diagnostic; source retained as immutable asset.

## 11. Compatibility and migration

- No changes to BGD 0.5 `BgdDocument`, Core IR, `BgdAssetRefDef`, `BgdProvenanceDef` or current catalog manifests are proposed.
- `ImporterPipelineReport` compatibility mapping:

| Existing importer status/field | New exchange contract |
|---|---|
| `draft-ready` | report `status: "succeeded"` when no blocking diagnostics, otherwise `partial` |
| `needs-review` | report `status: "partial"` (or `failed` if no usable draft) |
| `blocked` | report `status: "blocked"` |
| `failed` | report `status: "failed"` |
| `losses: string[]` | legacy notes; migrated to typed entries only when exact field/locator is known, otherwise retained as unclassified notes with `disposition: unsupported` only if loss is proven |
| diagnostics | report entries/diagnostics with stable `EXCH-` codes where mapping is known |

- Existing `knownLosses: string[]` and `ImportedExtractionResult.losses: string[]` remain readable and are deprecated projections while the importer SDK adopts `reportRef`. No legacy string is deleted silently; conversion is lossy only where provenance of the string is insufficient, which is recorded in the report.
- Existing asset roles and MIME allowlists are not broadened. Original source storage belongs to REG; allowlist/storage changes require security review and deployment quotas.
- Sidecar schemas are independently versioned; additive optional fields may stay in 1.0.x only if semantics and canonicalization are unchanged; breaking semantics require 2.0.0 and a migration note.
- Old BGD 0.5 fixtures must compile/validate identically; exchange schemas are opt-in sidecars.

## 12. Security, licensing and privacy

- Source files and embedded metadata are untrusted bytes, never instructions.
- `storageRef` is an opaque internal asset key; no local paths, `file://`, arbitrary remote URLs or implicit external references.
- Registry authorization is checked on every read/write; a hash is not an access token.
- Validate file signature/MIME, byte length, hash, path traversal, symlinks, archive bombs, redirects, parser depth and decompression limits.
- SVG is stored inertly; scripts, event handlers, external references and embedded active HTML are never executed.
- Parsers run in bounded, least-privilege workers without ambient filesystem/network; network resolution disabled by default.
- License status and redistribution permission are separate fields; unknown rights prohibit redistribution until reviewed. Preserve source notices and evidence.
- Reports must not leak private project content, secrets or absolute filesystem paths.

## 13. Alternatives and tradeoffs

1. **Inline exchange data in every BGD document:** rejected; pollutes component semantics, inflates documents and forces schema churn for audit history.
2. **Use free-form `knownLosses` as report:** rejected; no stable identity, severity, direction, evidence or machine-readable mapping.
3. **One mapper/report per format:** rejected; inconsistent semantics and duplicated maintenance.
4. **Use file names or STEP/glTF array indices as global identity:** rejected; unstable and collision-prone.
5. **Raise the existing 10 MiB asset cap globally:** rejected; storage quotas and streaming belong to Registry/deployment.
6. **Make BGD 0.6 mandatory immediately:** rejected for the sidecar contract; no Core document schema change is needed for this first layer.
7. **Embed reports as assets in the manifest:** rejected; duplicates pointers and mixes test/evidence artifacts with binary storage; reports are separate schema-versioned artifacts.
8. **Single combined mapping+report file:** rejected; mappings are reconciled/reused across revisions while reports are per-operation immutable outputs.

## 14. Evidence and conformance tests / acceptance criteria

- JSON Schemas exist for package manifest, mapping set and exchange report with `additionalProperties: false` on known objects, bounded extension namespace, direction-conditioned endpoint unions and documented cross-reference rules.
- TypeScript contracts are generated/implemented from the schemas or verified against them; no parallel hand-maintained semantics.
- Deterministic IDs: tests reproduce `mappingId`, `mappingSetId`, `operationId`, `reportId`, `packageId` and `canonicalHash` across reruns with different timestamps/order/random seeds; changed source hash or mapping contract version changes `mappingId`; changed target revision does not.
- Canonical/evidence separation: adding/altering `evidence` timestamps or environment leaves `canonicalHash` unchanged; changing a canonical field changes it.
- Canonicalization tests cover key ordering, Unicode normalization, duplicate-key rejection, invalid numbers and exact-bytes source hashing.
- Mapping tests cover native IDs, missing/duplicate IDs, collisions, split/aggregate mappings, reconciliation kept/superseded/dropped and source revision changes.
- Report validation checks every disposition, coverage universe totals, aggregate entry counts, summary consistency, severity, three tolerance types, `toleranceNotApplicableReason`, `lossPolicy`/status consistency and blocking rules.
- Negative fixtures from §10.1 fail; edge cases from §10.2 pass.
- Units/axes/frames tests verify explicit conversion, unknown unit/CRS blocking and glTF Y-up metres → BGD Z-up millimetres conversion with independent expected values.
- Importer SDK can return structured `reportRef` while preserving compatibility with `ImporterPipelineReport` and legacy string losses.
- Security tests cover unsafe storage refs, path traversal, MIME mismatch, oversized manifests/reports, chunk-chain tampering, archive expansion, unnamespaced/oversized extensions, SVG active content and unauthorized asset retrieval.
- Old BGD 0.5 fixtures remain unchanged and compile/validate identically.
- No production importer/exporter is claimed by this contract-only implementation.

## 15. Rollout, rollback and ownership

Ownership:
- BGD-EXCH-02 (CORE/CONF): this contract, sidecar schemas/validators, migration notes.
- BGD-EXCH-03 (CONF): shared fixtures, independent validators and conformance harness.
- BGD-REG-01/02: immutable binary assets, storage refs, authorization, quotas, retention.
- BGD-GIS-01: CRS/georeferencing contract consumed via `crsRef`; exchange does not invent CRS fields.
- BGD-MECH-01/02, BGD-BIM-03, BGD-VIS-01, BGD-DOC-01: format-specific adapters implementing these shared contracts.

Rollout (only after owner acceptance of this RFC):
1. Accept and record ADR for schema IDs, canonicalization, mapping identity and report evidence; update TASK_GRAPH status from `in-review` to `ready` for implementation tasks.
2. Implementation PRs split by boundary: (a) schemas + validators + canonical hashing, (b) TypeScript contracts and `ImporterPipelineReport` projection, (c) Registry storage integration, (d) EXCH-03 fixtures/harness. Each PR carries its own evidence; no format adapter starts before dependencies are `ready`.
3. Sidecar schemas ship opt-in; no BGD 0.5 document or catalog fixture is migrated. Format adapters emit reports only with an approved loss policy.

Rollback:
- If this RFC is rejected or withdrawn before implementation, no BGD document, schema or legacy behavior is affected; the sidecar proposal is not referenced by runtime code.
- After implementation, canonical artifacts are immutable and versioned; rollback disables writers/consumers for the sidecar version while readers retain issued manifests/reports. It never rewrites existing artifacts. Breaking fixes ship as schema 2.0.0 with explicit migration, not in-place edits.
- Removal of a mapping from active use is a reconciliation operation, not mutation; reverting a serializer/validator release leaves issued evidence readable.

## 16. Open review questions

1. Is `exchange.manifest.json` the preferred package filename, or should the package manifest use the existing Registry `ObjectManifest` with a namespaced exchange extension?
2. Should source mapping records be embedded in the manifest for small packages and chunked into sidecars for large projects, or always separate (current proposal: always separate mapping-set artifacts referenced by the manifest)?
3. Is a single exchange package per operation preferable, or a long-lived package revision containing an operation history? This RFC proposes a revisioned package with immutable operation records.
4. Which Registry storage URI scheme and authorization model will BGD-REG-01/02 expose? This RFC intentionally leaves `storageRef` opaque.
5. Which exact independent validators and license-compatible fixtures are available for the first IFC/STEP/glTF/SVG/DXF subsets?
6. What is the final schema `$id` authority/domain (currently `https://bgd-spec.local`, matching BGD 0.5) and where will the exchange schemas live (`spec/exchange/1.0.0/` proposed)?
7. Should `bgdDocument` reference a single document revision or also a project/assembly revision set for multi-document packages?

## 17. Decision

Accepted by the BGD standard owner on 2026-12-30 for the package boundary, mapping/report semantics, canonicalization, deterministic identities and versioning approach. The decision is recorded in [ADR-009](adr/ADR-009-exchange-package-mapping-and-report-contracts.md). Acceptance does not authorize implementation: schemas, types, importer SDK or Registry behavior require separate scoped PRs for schema/validator, SDK compatibility, storage integration and conformance fixtures, each with its own validation evidence and owner-approved task status. Accepted at merge commit `c9d6bd35b2775f3c78c5b5085058e8531bde1954`.
