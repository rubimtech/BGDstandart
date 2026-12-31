import { evaluateNumericScalar, isReservedExpressionIdentifier, type ExprValue } from './expression';
import { BGD_LIMITS } from './limits';
import type { BgdConnectorDef, BgdDiagnostic, BgdDocument } from './types';

type ConnectorCandidate = {
  connector: BgdConnectorDef;
  path: string;
  scope: Record<string, ExprValue>;
};

export function resolveConnectorCandidates(
  doc: BgdDocument,
  scope: Record<string, ExprValue>,
  diagnostics: BgdDiagnostic[],
): ConnectorCandidate[] {
  const literals = (doc.connectors ?? []).map((connector, index) => ({ connector, path: `/connectors/${index}`, scope }));
  const patterns = doc.connectorPatterns ?? [];
  if (!patterns.length) return literals;

  const error = (code: string, path: string, message: string) =>
    diagnostics.push({ code, path, message, severity: 'error', category: 'semantic' });
  const patternIds = new Set<string>();
  const plans = patterns.map((pattern, index) => {
    const path = `/connectorPatterns/${index}`;
    if (patternIds.has(pattern.id)) error('DUPLICATE_CONNECTOR_PATTERN_ID', `${path}/id`, `Duplicate pattern '${pattern.id}'`);
    patternIds.add(pattern.id);
    if (Object.hasOwn(scope, pattern.index) || isReservedExpressionIdentifier(pattern.index)) {
      error('CONNECTOR_PATTERN_INDEX_CONFLICT', `${path}/index`, `Index '${pattern.index}' is already reserved`);
    }

    let count = 0;
    try {
      count = evaluateNumericScalar(pattern.count, scope);
      if (!Number.isInteger(count) || count < 0 || count > BGD_LIMITS.maxPatternCount) {
        throw new Error(`Expected an integer between 0 and ${BGD_LIMITS.maxPatternCount}`);
      }
    } catch (failure) {
      error('INVALID_CONNECTOR_PATTERN_COUNT', `${path}/count`, failure instanceof Error ? failure.message : String(failure));
    }
    return { pattern, path, count };
  });
  if (diagnostics.some((diagnostic) => diagnostic.severity === 'error')) return literals;
  const candidateCount = plans.reduce((total, { pattern, count }) => total + count * pattern.members.length, literals.length);
  if (candidateCount > BGD_LIMITS.maxConnectors) {
    error('CONNECTOR_PATTERN_LIMIT', '/connectorPatterns', `Maximum ${BGD_LIMITS.maxConnectors} connector candidates`);
    return literals;
  }

  const ids = new Set(literals.map(({ connector }) => connector.id));
  const candidates: ConnectorCandidate[] = [...literals];
  for (const { pattern, path, count } of plans) {
    for (let ordinal = 1; ordinal <= count; ordinal += 1) {
      const localScope = { ...scope, [pattern.index]: ordinal };
      pattern.members.forEach(({ idTemplate, ...member }, index) => {
        const memberPath = `${path}/members/${index}`;
        const id = idTemplate.replace('{index}', String(ordinal));
        if (id.length > 120 || ids.has(id)) {
          error(id.length > 120 ? 'INVALID_CONNECTOR_PATTERN_ID' : 'DUPLICATE_CONNECTOR_ID',
            `${memberPath}/idTemplate`, `Invalid or duplicate connector ID '${id}' at ordinal ${ordinal}`);
          return;
        }
        ids.add(id);
        candidates.push({ connector: { ...member, id }, path: memberPath, scope: localScope });
      });
    }
  }
  return candidates;
}
