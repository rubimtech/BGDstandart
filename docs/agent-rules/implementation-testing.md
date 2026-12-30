# Engineering Implementation and Testing

Normative rules for code quality, errors, determinism, performance and evidence. Universal invariants and links to other rules are in [AGENTS.md](../../AGENTS.md).

## Engineering implementation

- Apply SOLID/KISS/DRY/YAGNI pragmatically. Prefer cohesive modules and composition; avoid god objects, speculative frameworks and generic managers without a second real use case.
- Public APIs are typed, versioned and explicitly exported. Keep dependency direction one-way; no cyclic imports.
- TypeScript strict: prefer unknown + narrowing, discriminated unions and exhaustive handling. No unjustified any, ts-ignore, casts or disabled checks.
- For Python/C#/.NET/C++ use repository conventions and supported formatter, linter, static analysis and dependency tooling. Preserve the lockfile.
- Keep calculations deterministic/pure where possible. Make side effects explicit behind ports. Propagate cancellation; bound concurrency, retries, timeouts, memory and payload sizes.
- Errors carry stable code, severity, path/context and actionable diagnostics. Do not swallow exceptions or expose stack traces/secrets to users.
- Measure before optimizing. Record environment and method for performance claims.
- Update docs, examples, changelog, ADR, schema, fixtures and capability matrix only where the implementation changes them. Do not create competing status documents.

## Testing and evidence

Choose relevant levels: unit, regression, schema/semantic contract, conformance, integration, E2E, target-host CAD and security/performance tests.

Required principles:
- Every fixed defect gets a regression test that fails on the old behaviour.
- Use independent expected values/oracles; do not let the generator validate itself.
- Include negative, boundary, missing-dependency, invalid-unit, duplicate-ID, unsupported-capability and failure-path tests as relevant.
- Never auto-regenerate golden fixtures to hide regressions. Do not replace real pipeline tests with mocks.
- Keep CAD/SDK jobs isolated from JSON-only CI and report when target runtime is unavailable.
- Distinguish not run, failed, skipped, local pass, CI pass and verified-runtime. Blocked is not passed.

Run the actual commands declared in [package.json](../../package.json); the root [AGENTS.md](../../AGENTS.md) quick reference lists them. Run targeted checks first; run the full relevant suite before completion. Do not claim a command or test passed unless executed and observed.
