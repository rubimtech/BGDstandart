# RFC-PORTS-01 — Bounded repeated connectors

Status: accepted for the BGD 0.6.0 draft. Task: `BGD-027-01`. Baseline: `41059404951ae3bbfb927bc636dbc3146457c13a`, BGD schema and IR `0.5.0`. See [ADR-010](adr/ADR-010-bounded-connector-patterns.md) for the recorded decision.

## Use case and existing gap

`RUBIM_HEATING_MANIFOLD` exposes two main connections and a supply/return pair per circuit. The [RuBIM reference](../lib/parametric-manifold.ts) supports 2–12 circuits and uses `MAIN_SUPPLY`, `MAIN_RETURN`, `LOOP_1_SUPPLY`, `LOOP_1_RETURN`, through `LOOP_12_SUPPLY` and `LOOP_12_RETURN`. BGD 0.5.0 uses `linearPattern` for geometry and `when` for individual connectors. The [BGD document](../catalog/legacy/rubim-rubim_heating_manifold.bgd.json) declares four connectors and carries snapshot pins with references to undeclared circuit ports. The computed connector count parameter describes intent. Assembly, views and adapter compilation consume the resolved connector list.

Explicitly declaring and guarding 24 circuit ports is feasible in BGD 0.5.0. It duplicates expressions and reference definitions for each index. A connector pattern would express the repeated engineering intent and preserve stable references when count changes. Deriving ports from the geometry pattern would couple semantic identities to feature node identities and cannot express multiple distinct ports for one repeated shape.

A local baseline probe ran the RuBIM `generateManifoldConnectors` reference and the BGD compiler for all 11 circuit counts with the same configuration. RuBIM resolved 6–26 ports, including 14 at the default count. BGD resolved four in every case and emitted 12 `UNKNOWN_PIN_CONNECTOR` warnings per configuration. Only the two main port IDs were shared with the reference.

## Proposed contract

Add an optional document-level `connectorPatterns` array. Each pattern has a unique `id`, a `count` numeric literal or scalar expression, an `index` identifier, and an ordered non-empty `members` array of standard connector definitions with `idTemplate` in place of `id`. A member uses the existing round/rectangular connector, frame, anchor and `when` semantics. Only one repetition level is allowed.

1. Process patterns after parameter/type/override resolution and anchor resolution, before connector-to-pin, flow and assembly reference validation. Evaluate `count` once per pattern against the document parameter context. It must be an integer in `[0, 32]`. Reject fractional, out-of-range, non-numeric and non-finite results without coercion.
2. Expand indices from `1` to `count` inclusive. A fresh lexical binding exposes the integer `index` to the member's numeric expressions and guard. Reject an index that collides with a parameter, built-in expression name or reserved identifier. Count evaluation has no binding for the pattern index. An anchor reference uses a literal existing anchor ID. Generated anchors, arbitrary string interpolation and nested expressions that construct new expressions are outside this contract.
3. Each `idTemplate` contains exactly one `{index}` marker. Substitute the unpadded base-10 ordinal, then validate the result against the existing connector ID contract. Check collisions with all explicitly declared connector IDs and other generated IDs in the configured range, including guarded members. A pattern's own `id` is diagnostic context. It is not part of emitted connector IDs. Increasing the count adds higher indices. Reducing the count removes higher indices. Remaining IDs are unchanged, and restoring a count restores the same IDs.
4. Preflight the number of literal connector candidates plus `sum(count × members.length)` against the Core connector limit of `64`. Count candidates before evaluating member guards. Exceeding the limit is a semantic error and prevents expansion. Apply the existing scalar, AST, coordinate, shape and direction validation with the lexical binding. Evaluate guards before resolving a member's frame. Report errors with the pattern/member JSON path and one-based ordinal. Keep the existing rules for generated ports with missing or inactive references. Never select an alternative connector implicitly.
5. Keep literal connectors in current declaration order. Append generated connectors in pattern declaration order, then ascending ordinal, then member declaration order. The resolved list uses existing `IrConnector` records. Recompiling the same document, type and overrides must produce the same IDs, order and canonical IR hash. Retain the declarative pattern in the source document and do not infer it when reading flattened IR.

### Illustrative fragment

The host document defines `OutletsCount`, `FirstCircuitX`, `CircuitPitch`, `SupplyY`, `SupplyZ`, `ReturnY` and `ReturnZ`. Coordinates are local, right-handed, Z-up and in mm. This fragment illustrates the two member frames only. The manifold conversion must verify these parameters and connector interface metadata against the RuBIM reference.

```json
{
  "connectorPatterns": [
    {
      "id": "circuits",
      "count": "OutletsCount",
      "index": "circuitIndex",
      "members": [
        {
          "idTemplate": "LOOP_{index}_SUPPLY",
          "domain": "plumbing",
          "shape": "round",
          "diameter": 20,
          "origin": ["FirstCircuitX + (circuitIndex - 1) * CircuitPitch", "SupplyY", "SupplyZ"],
          "direction": [0, 0, -1]
        },
        {
          "idTemplate": "LOOP_{index}_RETURN",
          "domain": "plumbing",
          "shape": "round",
          "diameter": 20,
          "origin": ["FirstCircuitX + (circuitIndex - 1) * CircuitPitch", "ReturnY", "ReturnZ"],
          "direction": [0, 0, -1]
        }
      ]
    }
  ]
}
```

## Compatibility, target mapping and acceptance

- Published BGD 0.1–0.5 schemas and exact source documents remain frozen. Upgrade old connectors without reordering or renaming them. Whether the compiled IR requires a new version is part of review. A compatible adapter can consume the expanded connector array while reporting any loss of editable pattern intent explicitly. A downgrade must either preserve the pattern in the original source with a loss report for a pinned, flattened configuration or reject the operation.
- Cover count 0, 1, 32 and 33; negative, fractional, invalid expression and non-finite counts; invalid marker, reserved index, duplicate literal/generated IDs, invalid frames, aggregate overflow and member guard semantics. Check old-schema fixture behavior, deterministic IR and active/dangling references from pins, flows and assemblies. A pattern containing both supply and return remains bounded before any guard runs.
- The pilot must compile every manifold count from 2 through 12 and verify `2 + 2 × count` ports, stable IDs on a `2 → 12 → 2 → 12` change sequence, 50 mm adjacent pitch and matched port poses at minimum/default/maximum across supported connection-side and valve configurations. Use the independent RuBIM reference under the same configuration. Perturb a port and remove a pin target to demonstrate sensitivity. Verify source-supplied plumbing semantics separately from coordinate alignment.
- [ADR-010](adr/ADR-010-bounded-connector-patterns.md) records the schema and IR version decision and the migration rule for configuration-dependent `LOOP_N_SUP` references. References to inactive connectors follow the existing diagnostics. Release acceptance uses Stage 02.7 evidence.
