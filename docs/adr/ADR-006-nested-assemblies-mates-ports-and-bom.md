# ADR-006: Nested Referenced Assemblies, Declarative Mates, Port Bindings & Configuration-Aware BOM

- **Status:** Accepted (Stage 02.6)
- **Context:** In BGD `0.4.0`:
  1. `buildThreeAssemblyArtifactFromIr` only resolved 1 nesting level of referenced definitions.
  2. Automatic BOM aggregation merged instances solely by `definition.id`, losing distinctions between `revision`, `typeId`, and `overrides`.
  3. `portBindings` checked only that `targetInstanceId` existed, without verifying connector existence, domain/shape/size compatibility, direction alignment, or global port frames.
  4. Multi-part assemblies lacked declarative `mates` (`fixed`, `revolute`, `prismatic`, `rigid`).
- **Decision:**
  - Support **multi-level recursive assemblies** (`>= 2` levels) with immutable references `{ id, revision, sha256? }`. Silent fallback to `latest` is forbidden; revision conflicts emit explicit `REVISION_CONFLICT` diagnostics.
  - Namespace nested instance paths deterministically as `parentInst/childInst`.
  - Key geometry compilation cache by `(definitionId@revision, typeId, canonicalOverridesHash, representation)`. Runtime state remains isolated per instance.
  - Fix **BOM policy** to group strictly by `(definitionId, revision, typeId, canonicalOverridesHash)` and retain `instanceIds` and `quantity`. Provide recursive hierarchical BOM aggregation across resolved nested sub-assemblies.
  - Extend **`validateResolvedAssembly`** to verify every `portBinding`: source/target instances and connectors exist, domains match, shapes match, sizes match within tolerance (`PORT_SIZE_MISMATCH`), directions oppose/align (`PORT_DIRECTION_MISMATCH`), and compute transformed global port frames.
  - Add declarative **`assembly.mates`** (`fixed`, `revolute`, `prismatic`, `rigid`) referencing instance IDs (`root` or child instance) and semantic `anchors`, with explicit `min`/`max`/`initialValue` bounds and `parameter` binding. Cyclic or coupled constraint chains emit `UNSUPPORTED_CONSTRAINT_SOLVER` instead of guessing.
- **Consequences:**
  - Referenced assemblies accurately represent multi-level mechanical/MEP sub-assemblies without duplicating part geometry.
  - BOM outputs accurately reflect different configurations and overrides.
- **Limitations:**
  - Closed-loop kinematic/physics constraint solving is explicitly unsupported in Stage 02.6.
