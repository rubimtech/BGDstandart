import Ajv2020, { type ErrorObject, type ValidateFunction } from 'ajv/dist/2020.js';
import schemaV01 from '../../../spec/0.1/bgd.schema.json';
import schemaV02 from '../../../spec/0.2/bgd.schema.json';
import schemaV03 from '../../../spec/0.3/bgd.schema.json';
import schemaV04 from '../../../spec/0.4/bgd.schema.json';
import schemaV05 from '../../../spec/0.5/bgd.schema.json';
import schemaV06 from '../../../spec/0.6/bgd.schema.json';
import { SUPPORTED_SCHEMA_VERSIONS, type SupportedSchemaVersion } from './limits';
import type { BgdDiagnostic } from './types';

let cachedAjv: Ajv2020 | null = null;
const validatorCache = new Map<SupportedSchemaVersion, ValidateFunction>();

function getAjv(): Ajv2020 {
  if (!cachedAjv) {
    cachedAjv = new Ajv2020({
      allErrors: true,
      strict: false,
      allowUnionTypes: true,
    });
  }
  return cachedAjv;
}

function getValidator(version: SupportedSchemaVersion): ValidateFunction {
  const existing = validatorCache.get(version);
  if (existing) return existing;
  const ajv = getAjv();
  const schema =
    version === '0.1.0'
      ? schemaV01
      : version === '0.2.0'
        ? schemaV02
        : version === '0.3.0'
          ? schemaV03
          : version === '0.4.0'
            ? schemaV04
            : version === '0.5.0' ? schemaV05 : schemaV06;
  const validate = ajv.compile(schema);
  validatorCache.set(version, validate);
  return validate;
}

function formatAjvError(err: ErrorObject): BgdDiagnostic {
  const instancePath = err.instancePath || '/';
  const extraProp =
    err.keyword === 'additionalProperties' && typeof err.params?.additionalProperty === 'string'
      ? ` ('${err.params.additionalProperty}')`
      : '';
  const missingProp =
    err.keyword === 'required' && typeof err.params?.missingProperty === 'string'
      ? ` '${err.params.missingProperty}'`
      : '';

  const nodeMatch = /^\/geometry\/nodes\/(\d+)/.exec(instancePath);
  const path =
    err.keyword === 'required' && missingProp
      ? `${instancePath === '/' ? '' : instancePath}/${err.params.missingProperty}`
      : instancePath;

  return {
    code: err.keyword === 'const' && path === '/schemaVersion' ? 'UNSUPPORTED_SCHEMA_VERSION' : 'SCHEMA_VALIDATION_ERROR',
    severity: 'error',
    category: 'schema',
    path: path || '/',
    message: `${err.message ?? 'Schema violation'}${extraProp}${missingProp}`.trim(),
    ...(nodeMatch ? { nodeId: `node[${nodeMatch[1]}]` } : {}),
  };
}

export function detectSchemaVersion(input: unknown): {
  version: SupportedSchemaVersion | null;
  error?: BgdDiagnostic;
} {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    return {
      version: null,
      error: {
        code: 'INVALID_DOCUMENT_ROOT',
        severity: 'error',
        category: 'schema',
        path: '/',
        message: 'BGD document must be a JSON object',
      },
    };
  }

  const rawVersion = (input as Record<string, unknown>).schemaVersion;
  if (typeof rawVersion !== 'string') {
    return {
      version: null,
      error: {
        code: 'MISSING_SCHEMA_VERSION',
        severity: 'error',
        category: 'schema',
        path: '/schemaVersion',
        message: "Required field 'schemaVersion' must be a string (supported: 0.1.0, 0.2.0)",
      },
    };
  }

  if (!SUPPORTED_SCHEMA_VERSIONS.includes(rawVersion as SupportedSchemaVersion)) {
    return {
      version: null,
      error: {
        code: 'UNSUPPORTED_SCHEMA_VERSION',
        severity: 'error',
        category: 'schema',
        path: '/schemaVersion',
        message: `Unsupported schemaVersion '${rawVersion}'. Supported versions: ${SUPPORTED_SCHEMA_VERSIONS.join(', ')}`,
      },
    };
  }

  return { version: rawVersion as SupportedSchemaVersion };
}

export function validateDocumentSchema(input: unknown): {
  valid: boolean;
  version: SupportedSchemaVersion | null;
  diagnostics: BgdDiagnostic[];
} {
  const detected = detectSchemaVersion(input);
  if (!detected.version) {
    return {
      valid: false,
      version: null,
      diagnostics: detected.error ? [detected.error] : [],
    };
  }

  const validate = getValidator(detected.version);
  const valid = Boolean(validate(input));
  if (valid) {
    return { valid: true, version: detected.version, diagnostics: [] };
  }

  const errors = validate.errors ?? [];
  // Deduplicate noisy oneOf branch errors when there is a concise root message
  const seen = new Set<string>();
  const diagnostics: BgdDiagnostic[] = [];
  for (const err of errors) {
    if (err.keyword === 'oneOf' && errors.length > 1) continue;
    const d = formatAjvError(err);
    const key = `${d.code}:${d.path}:${d.message}`;
    if (!seen.has(key)) {
      seen.add(key);
      diagnostics.push(d);
    }
  }
  if (diagnostics.length === 0 && errors.length > 0) {
    diagnostics.push(formatAjvError(errors[0]));
  }

  return { valid: false, version: detected.version, diagnostics };
}
