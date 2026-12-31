# BGD 0.6.0 draft

The [JSON Schema](bgd.schema.json) extends [BGD 0.5.0](../0.5/specification.md). Geometry, coordinates, units and the shape of the compiled IR remain at the 0.5.0 contract.

## Repeated connectors

A document may declare `connectorPatterns`. A pattern declares an `id`, a scalar expression or numeric literal `count`, an identifier `index`, and an ordered array of `members`. Each member has the fields of a round or rectangular connector, with `idTemplate` in place of `id`. Its template contains one literal `{index}` marker.

The compiler evaluates each count in the resolved document parameter context. Counts must be integers from 0 to 32. The index must be distinct from parameters and reserved expression identifiers. For each ordinal from one through count, the compiler exposes the ordinal through the index and replaces the marker with its decimal spelling. Numeric fields and member guards evaluate in that scope. Anchor IDs are literal strings. A pattern ID is used for diagnostics.

The sum of literal connectors and all generated candidates is limited to 64 per configuration, before any member guards. Generated IDs must satisfy the connector ID length limit and must be distinct from literal and generated IDs, including candidates whose guards are false. The compiler emits literal connectors first, then generated connectors in pattern, ordinal and member declaration order. Changing the count retains the IDs of remaining ordinal members.

## Conditional pins and references

A 2D view or symbol pin may declare a Boolean `when` expression in the document parameter context. The compiler omits inactive pins before coordinate evaluation and connector reference checks. Pin, flow and assembly references use emitted connector IDs. The existing diagnostic policy applies to active references whose connectors are absent.

See the [heating manifold](../../catalog/legacy/rubim-rubim_heating_manifold.bgd.json) and [conformance tests](../../tests/conformance/parity-invariants.test.ts).
