# ADR-010 — Bounded connector patterns

Accepted for the Stage 02.7 BGD 0.6.0 draft following the owner's decision to require a dynamic connector count. See [RFC-PORTS-01](../RFC-PORTS-01_REPEATED_CONNECTORS.md) and [BGD-027-01](../../TASK_GRAPH.md).

The schema defines repeated connectors with bounded counts and stable template IDs. Conditional 2D pins allow configurations to reference only the ports present in each configuration. Preserve the existing IR version and resolved connector record shape. Older inputs retain their version and compile through the existing pipeline.

The manifold's legacy placeholder IDs `LOOP_1_SUP` and `LOOP_N_SUP` are replaced by physical circuit IDs. Migrate references to explicit circuit IDs using the saved configuration. `LOOP_N_SUP` must resolve to the last circuit in that configuration. Retain the source revision alongside migrated assembly references.

The [0.6.0 specification](../../spec/0.6/specification.md) defines the implemented contract. Stage 02.7 conformance and G0 determine release readiness.
