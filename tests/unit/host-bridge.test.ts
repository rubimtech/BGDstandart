import { describe, expect, it } from 'vitest';
import {
  BGD_BRIDGE_CHANNEL,
  BGD_BRIDGE_PROTOCOL_VERSION,
  checkCommandCapability,
  createCommandMessage,
  createRateLimiter,
  isExactOriginAllowed,
  validateBridgeMessage,
} from '@bgd/host-bridge';

describe('@bgd/host-bridge security contract', () => {
  it('enforces exact origin matching and blocks wildcard or null origins', () => {
    expect(isExactOriginAllowed('https://app.example.com', 'https://app.example.com')).toBe(true);
    expect(isExactOriginAllowed('https://evil.example.com', 'https://app.example.com')).toBe(false);
    expect(isExactOriginAllowed('https://app.example.com', '*')).toBe(false);
    expect(isExactOriginAllowed('null', 'null')).toBe(false);
    expect(isExactOriginAllowed('null', 'https://app.example.com')).toBe(false);
  });

  it('validates command envelopes and rejects tampered protocol, session, or unknown actions', () => {
    const valid = createCommandMessage({
      instanceId: 'v1',
      sessionId: 's1',
      requestId: 'r1',
      action: 'getSnapshot',
    });
    expect(validateBridgeMessage(valid, { expectedInstanceId: 'v1', expectedSessionId: 's1' }).ok).toBe(true);

    expect(
      validateBridgeMessage({ ...valid, protocolVersion: '9.9.9' }, { expectedSessionId: 's1' }).ok
    ).toBe(false);
    expect(
      validateBridgeMessage({ ...valid, channel: 'wrong' }, { expectedSessionId: 's1' }).ok
    ).toBe(false);
    expect(
      validateBridgeMessage(valid, { expectedSessionId: 'different-session' }).ok
    ).toBe(false);
    expect(
      validateBridgeMessage(
        {
          protocolVersion: BGD_BRIDGE_PROTOCOL_VERSION,
          channel: BGD_BRIDGE_CHANNEL,
          instanceId: 'v1',
          sessionId: 's1',
          requestId: 'r2',
          kind: 'command',
          action: 'evalShell',
        },
        { expectedSessionId: 's1' }
      ).ok
    ).toBe(false);
  });

  it('enforces payload size limits and rate limiting', () => {
    const huge = createCommandMessage({
      instanceId: 'v1',
      sessionId: 's1',
      requestId: 'r3',
      action: 'loadDocument',
      payload: { blob: 'x'.repeat(2048) },
    });
    const res = validateBridgeMessage(huge, { maxBytes: 512 });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('BRIDGE_MESSAGE_TOO_LARGE');

    const limiter = createRateLimiter(2);
    expect(limiter.allow(1000)).toBe(true);
    expect(limiter.allow(1100)).toBe(true);
    expect(limiter.allow(1200)).toBe(false);
    expect(limiter.allow(2200)).toBe(true);
  });

  it('denies mutations in readOnly mode unless explicitly permitted for loadDocument', () => {
    expect(checkCommandCapability('setParameters', { readOnly: true }).allowed).toBe(false);
    expect(checkCommandCapability('selectType', { readOnly: true }).allowed).toBe(false);
    expect(checkCommandCapability('setRepresentation', { readOnly: true }).allowed).toBe(false);
    expect(checkCommandCapability('loadDocument', { readOnly: true, allowLoadInReadOnly: false }).allowed).toBe(false);
    expect(checkCommandCapability('loadDocument', { readOnly: true, allowLoadInReadOnly: true }).allowed).toBe(true);
    expect(checkCommandCapability('getSnapshot', { readOnly: true }).allowed).toBe(true);
  });
});
