export const BGD_BRIDGE_PROTOCOL_VERSION = '1.0.0' as const;
export const BGD_BRIDGE_CHANNEL = 'bgd-viewer-bridge' as const;

export const BGD_BRIDGE_LIMITS = {
  maxMessageBytes: 600 * 1024, // 600 KiB
  maxMessagesPerSecond: 30,
  defaultTimeoutMs: 5000,
} as const;

export const ALLOWED_BRIDGE_COMMANDS = [
  'loadDocument',
  'validateDocument',
  'selectType',
  'setParameters',
  'setRepresentation',
  'fitCamera',
  'getDiagnostics',
  'getSnapshot',
  'getDocument',
  'dispatchBehaviorEvent',
  'setRuntimeSignal',
  'getRuntimeState',
  'applyPatch',
] as const;

export type BridgeCommandAction = (typeof ALLOWED_BRIDGE_COMMANDS)[number];

export const ALLOWED_BRIDGE_EVENTS = [
  'ready',
  'documentLoaded',
  'modelUpdated',
  'parametersChanged',
  'selectionChanged',
  'diagnosticsChanged',
  'error',
] as const;

export type BridgeEventAction = (typeof ALLOWED_BRIDGE_EVENTS)[number];

export interface BridgeCommandEnvelope {
  protocolVersion: typeof BGD_BRIDGE_PROTOCOL_VERSION;
  channel: typeof BGD_BRIDGE_CHANNEL;
  instanceId: string;
  sessionId: string;
  requestId: string;
  kind: 'command';
  action: BridgeCommandAction;
  payload?: Record<string, unknown>;
}

export interface BridgeResultEnvelope {
  protocolVersion: typeof BGD_BRIDGE_PROTOCOL_VERSION;
  channel: typeof BGD_BRIDGE_CHANNEL;
  instanceId: string;
  sessionId: string;
  requestId: string;
  kind: 'result';
  action: BridgeCommandAction;
  ok: boolean;
  payload?: unknown;
  error?: {
    code: string;
    message: string;
    diagnostics?: unknown[];
  };
}

export interface BridgeEventEnvelope {
  protocolVersion: typeof BGD_BRIDGE_PROTOCOL_VERSION;
  channel: typeof BGD_BRIDGE_CHANNEL;
  instanceId: string;
  sessionId: string;
  kind: 'event';
  action: BridgeEventAction;
  payload?: unknown;
}

export type BridgeMessage = BridgeCommandEnvelope | BridgeResultEnvelope | BridgeEventEnvelope;

export type BridgeValidationResult =
  | { ok: true; message: BridgeMessage }
  | { ok: false; code: string; message: string };

export interface BridgeRateLimiter {
  allow(nowMs?: number): boolean;
  reset(): void;
}

export function createRateLimiter(maxPerSecond: number = BGD_BRIDGE_LIMITS.maxMessagesPerSecond): BridgeRateLimiter {
  let timestamps: number[] = [];
  return {
    allow(nowMs = Date.now()): boolean {
      const cutoff = nowMs - 1000;
      timestamps = timestamps.filter((t) => t > cutoff);
      if (timestamps.length >= maxPerSecond) return false;
      timestamps.push(nowMs);
      return true;
    },
    reset(): void {
      timestamps = [];
    },
  };
}

export function isExactOriginAllowed(incomingOrigin: string, allowedOrigin: string): boolean {
  if (!incomingOrigin || !allowedOrigin) return false;
  // Strictly disallow wildcard or opaque 'null' origin bypass
  if (allowedOrigin === '*' || incomingOrigin === 'null' || allowedOrigin === 'null') return false;
  return incomingOrigin === allowedOrigin;
}

export function validateBridgeMessage(
  raw: unknown,
  context: {
    expectedSessionId?: string;
    expectedInstanceId?: string;
    maxBytes?: number;
  } = {}
): BridgeValidationResult {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, code: 'BRIDGE_INVALID_SHAPE', message: 'Bridge message must be a plain object' };
  }

  let sizeBytes = 0;
  try {
    sizeBytes = new TextEncoder().encode(JSON.stringify(raw)).length;
  } catch {
    return { ok: false, code: 'BRIDGE_NOT_SERIALIZABLE', message: 'Bridge message is not JSON-serializable' };
  }
  const maxBytes = context.maxBytes ?? BGD_BRIDGE_LIMITS.maxMessageBytes;
  if (sizeBytes > maxBytes) {
    return {
      ok: false,
      code: 'BRIDGE_MESSAGE_TOO_LARGE',
      message: `Bridge message (${sizeBytes} bytes) exceeds limit (${maxBytes} bytes)`,
    };
  }

  const msg = raw as Record<string, unknown>;
  if (msg.channel !== BGD_BRIDGE_CHANNEL) {
    return { ok: false, code: 'BRIDGE_INVALID_CHANNEL', message: `Invalid channel '${String(msg.channel)}'` };
  }
  if (msg.protocolVersion !== BGD_BRIDGE_PROTOCOL_VERSION) {
    return {
      ok: false,
      code: 'BRIDGE_UNSUPPORTED_PROTOCOL',
      message: `Unsupported protocolVersion '${String(msg.protocolVersion)}' (expected ${BGD_BRIDGE_PROTOCOL_VERSION})`,
    };
  }
  if (typeof msg.instanceId !== 'string' || !msg.instanceId) {
    return { ok: false, code: 'BRIDGE_MISSING_INSTANCE_ID', message: 'instanceId must be a non-empty string' };
  }
  if (typeof msg.sessionId !== 'string' || !msg.sessionId) {
    return { ok: false, code: 'BRIDGE_MISSING_SESSION_ID', message: 'sessionId must be a non-empty string' };
  }
  if (context.expectedSessionId && msg.sessionId !== context.expectedSessionId) {
    return { ok: false, code: 'BRIDGE_SESSION_MISMATCH', message: 'sessionId does not match active bridge session' };
  }
  if (context.expectedInstanceId && msg.instanceId !== context.expectedInstanceId) {
    return { ok: false, code: 'BRIDGE_INSTANCE_MISMATCH', message: 'instanceId does not match target viewer instance' };
  }

  const kind = msg.kind;
  if (kind === 'command') {
    if (typeof msg.requestId !== 'string' || !msg.requestId) {
      return { ok: false, code: 'BRIDGE_MISSING_REQUEST_ID', message: 'Command requires requestId' };
    }
    if (typeof msg.action !== 'string' || !ALLOWED_BRIDGE_COMMANDS.includes(msg.action as BridgeCommandAction)) {
      return { ok: false, code: 'BRIDGE_UNKNOWN_COMMAND', message: `Disallowed or unknown command '${String(msg.action)}'` };
    }
    if (msg.payload !== undefined && (msg.payload === null || typeof msg.payload !== 'object' || Array.isArray(msg.payload))) {
      return { ok: false, code: 'BRIDGE_INVALID_PAYLOAD', message: 'Command payload must be an object' };
    }
    return { ok: true, message: raw as BridgeCommandEnvelope };
  }

  if (kind === 'result') {
    if (typeof msg.requestId !== 'string' || !msg.requestId) {
      return { ok: false, code: 'BRIDGE_MISSING_REQUEST_ID', message: 'Result requires requestId' };
    }
    if (typeof msg.action !== 'string' || !ALLOWED_BRIDGE_COMMANDS.includes(msg.action as BridgeCommandAction)) {
      return { ok: false, code: 'BRIDGE_UNKNOWN_COMMAND', message: `Unknown result action '${String(msg.action)}'` };
    }
    if (typeof msg.ok !== 'boolean') {
      return { ok: false, code: 'BRIDGE_INVALID_RESULT', message: 'Result message requires boolean ok field' };
    }
    return { ok: true, message: raw as BridgeResultEnvelope };
  }

  if (kind === 'event') {
    if (typeof msg.action !== 'string' || !ALLOWED_BRIDGE_EVENTS.includes(msg.action as BridgeEventAction)) {
      return { ok: false, code: 'BRIDGE_UNKNOWN_EVENT', message: `Unknown event action '${String(msg.action)}'` };
    }
    return { ok: true, message: raw as BridgeEventEnvelope };
  }

  return { ok: false, code: 'BRIDGE_INVALID_KIND', message: `Invalid message kind '${String(kind)}'` };
}

export function createCommandMessage(params: {
  instanceId: string;
  sessionId: string;
  requestId: string;
  action: BridgeCommandAction;
  payload?: Record<string, unknown>;
}): BridgeCommandEnvelope {
  return {
    protocolVersion: BGD_BRIDGE_PROTOCOL_VERSION,
    channel: BGD_BRIDGE_CHANNEL,
    instanceId: params.instanceId,
    sessionId: params.sessionId,
    requestId: params.requestId,
    kind: 'command',
    action: params.action,
    ...(params.payload ? { payload: params.payload } : {}),
  };
}

export function createResultMessage(params: {
  instanceId: string;
  sessionId: string;
  requestId: string;
  action: BridgeCommandAction;
  ok: boolean;
  payload?: unknown;
  error?: { code: string; message: string; diagnostics?: unknown[] };
}): BridgeResultEnvelope {
  return {
    protocolVersion: BGD_BRIDGE_PROTOCOL_VERSION,
    channel: BGD_BRIDGE_CHANNEL,
    instanceId: params.instanceId,
    sessionId: params.sessionId,
    requestId: params.requestId,
    kind: 'result',
    action: params.action,
    ok: params.ok,
    ...(params.payload !== undefined ? { payload: params.payload } : {}),
    ...(params.error ? { error: params.error } : {}),
  };
}

export function createEventMessage(params: {
  instanceId: string;
  sessionId: string;
  action: BridgeEventAction;
  payload?: unknown;
}): BridgeEventEnvelope {
  return {
    protocolVersion: BGD_BRIDGE_PROTOCOL_VERSION,
    channel: BGD_BRIDGE_CHANNEL,
    instanceId: params.instanceId,
    sessionId: params.sessionId,
    kind: 'event',
    action: params.action,
    ...(params.payload !== undefined ? { payload: params.payload } : {}),
  };
}

/**
 * Checks whether a command is allowed when the viewer is in readOnly mode.
 * Parameter/type mutations are strictly rejected at the contract level;
 * loadDocument is controlled explicitly by host policy (`allowLoadDocument`).
 */
export function checkCommandCapability(
  action: BridgeCommandAction,
  options: { readOnly: boolean; allowLoadInReadOnly?: boolean }
): { allowed: true } | { allowed: false; code: string; message: string } {
  if (!options.readOnly) return { allowed: true };
  if (action === 'selectType' || action === 'setParameters' || action === 'setRepresentation') {
    return {
      allowed: false,
      code: 'READ_ONLY_DENIED',
      message: `Command '${action}' is rejected because viewer instance is in readOnly mode`,
    };
  }
  if (action === 'loadDocument' && !options.allowLoadInReadOnly) {
    return {
      allowed: false,
      code: 'READ_ONLY_DENIED',
      message: "Command 'loadDocument' is rejected in readOnly mode (host policy allowLoadInReadOnly=false)",
    };
  }
  return { allowed: true };
}
