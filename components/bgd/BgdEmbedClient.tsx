'use client';

import React, { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  BgdViewer,
  type BgdViewerController,
  type BgdViewerEvent,
} from '@bgd/viewer-sdk';
import {
  checkCommandCapability,
  createEventMessage,
  createRateLimiter,
  createResultMessage,
  isExactOriginAllowed,
  validateBridgeMessage,
  type BridgeCommandEnvelope,
} from '@bgd/host-bridge';
import type { BgdDocument, BgdRepresentationName } from '@bgd/core';

export interface BgdEmbedClientProps {
  initialDoc: BgdDocument | null;
}

const emptySubscribe = () => () => {};
const getClientOrigin = () => window.location.origin;
const getServerOrigin = () => '';
const getClientInIframe = () => window.parent !== window;
const getServerInIframe = () => false;

export function BgdEmbedClient({ initialDoc }: BgdEmbedClientProps) {
  const searchParams = useSearchParams();
  const viewerRef = useRef<BgdViewerController | null>(null);
  const rateLimiterRef = useRef(createRateLimiter());

  const sessionId = searchParams.get('sessionId') ?? 'default-session';
  const instanceId = searchParams.get('instanceId') ?? 'bgd-embed-1';
  const readOnly = searchParams.get('readOnly') === 'true' || searchParams.get('readOnly') === '1';
  const allowLoadInReadOnly =
    searchParams.get('allowLoad') === 'true' || searchParams.get('allowLoad') === '1';
  const showInspector = searchParams.get('inspector') !== 'false' && searchParams.get('inspector') !== '0';
  const explicitOrigin = searchParams.get('allowedOrigin') ?? '';

  const selfOrigin = useSyncExternalStore(emptySubscribe, getClientOrigin, getServerOrigin);
  const bridgeActive = useSyncExternalStore(emptySubscribe, getClientInIframe, getServerInIframe);

  // Resolve allowed origin safely: default strictly to current origin, NEVER '*'
  const hostOrigin = useMemo(() => {
    if (!selfOrigin) return '';
    if (explicitOrigin && explicitOrigin !== '*' && explicitOrigin !== 'null') {
      try {
        return new URL(explicitOrigin).origin;
      } catch {
        return selfOrigin;
      }
    }
    return selfOrigin;
  }, [selfOrigin, explicitOrigin]);

  const sendToParent = useCallback(
    (payload: unknown) => {
      if (!hostOrigin || window.parent === window) return;
      if (hostOrigin === '*' || hostOrigin === 'null') return;
      window.parent.postMessage(payload, hostOrigin);
    },
    [hostOrigin]
  );

  // Forward Viewer events to host via bridge envelope
  const handleViewerEvent = useCallback(
    (event: BgdViewerEvent) => {
      if (!bridgeActive) return;
      const msg = createEventMessage({
        instanceId,
        sessionId,
        action: event.type,
        payload: event,
      });
      sendToParent(msg);
    },
    [bridgeActive, instanceId, sessionId, sendToParent]
  );

  // Listen for host commands strictly validating origin, source, session, instance, rate limit, readOnly
  useEffect(() => {
    if (!hostOrigin) return;

    const handleMessage = (event: MessageEvent): void => {
      if (event.source !== window.parent || window.parent === window) return;
      if (!isExactOriginAllowed(event.origin, hostOrigin)) return;

      if (!rateLimiterRef.current.allow()) {
        const rawReqId =
          event.data && typeof event.data === 'object' && 'requestId' in event.data
            ? String((event.data as Record<string, unknown>).requestId)
            : 'rate-limit';
        sendToParent(
          createResultMessage({
            instanceId,
            sessionId,
            requestId: rawReqId,
            action: 'getSnapshot',
            ok: false,
            error: {
              code: 'BRIDGE_RATE_LIMITED',
              message: 'Too many bridge messages per second',
            },
          })
        );
        return;
      }

      const validation = validateBridgeMessage(event.data, {
        expectedSessionId: sessionId,
        expectedInstanceId: instanceId,
      });

      if (!validation.ok) {
        const rawObj =
          event.data && typeof event.data === 'object' ? (event.data as Record<string, unknown>) : null;
        if (rawObj && rawObj.kind === 'command' && typeof rawObj.requestId === 'string') {
          sendToParent(
            createResultMessage({
              instanceId,
              sessionId,
              requestId: rawObj.requestId,
              action: 'getSnapshot',
              ok: false,
              error: { code: validation.code, message: validation.message },
            })
          );
        }
        return;
      }

      if (validation.message.kind !== 'command') return;
      const cmd: BridgeCommandEnvelope = validation.message;
      const controller = viewerRef.current;

      if (!controller) {
        sendToParent(
          createResultMessage({
            instanceId,
            sessionId,
            requestId: cmd.requestId,
            action: cmd.action,
            ok: false,
            error: { code: 'VIEWER_NOT_READY', message: 'Viewer controller not mounted' },
          })
        );
        return;
      }

      // Enforce readOnly capability at bridge boundary as well
      const cap = checkCommandCapability(cmd.action, { readOnly, allowLoadInReadOnly });
      if (!cap.allowed) {
        sendToParent(
          createResultMessage({
            instanceId,
            sessionId,
            requestId: cmd.requestId,
            action: cmd.action,
            ok: false,
            error: { code: cap.code, message: cap.message },
          })
        );
        return;
      }

      const p = cmd.payload ?? {};
      let res;
      switch (cmd.action) {
        case 'loadDocument':
          res = controller.loadDocument(p.document, {
            typeId: typeof p.typeId === 'string' || p.typeId === null ? (p.typeId as string | null) : undefined,
            overrides:
              p.overrides && typeof p.overrides === 'object' && !Array.isArray(p.overrides)
                ? (p.overrides as Record<string, number | boolean>)
                : undefined,
            representation:
              p.representation === 'coarse' || p.representation === 'detailed' || p.representation === 'default'
                ? (p.representation as BgdRepresentationName | 'default')
                : undefined,
            expectedRevision: typeof p.expectedRevision === 'number' ? p.expectedRevision : undefined,
            origin: 'host',
          });
          break;
        case 'validateDocument':
          res = controller.validateDocument(p.document);
          break;
        case 'selectType':
          res = controller.selectType(
            typeof p.typeId === 'string' || p.typeId === null ? (p.typeId as string | null) : null,
            'host'
          );
          break;
        case 'setParameters':
          res = controller.setParameters(
            p.overrides && typeof p.overrides === 'object' && !Array.isArray(p.overrides)
              ? (p.overrides as Record<string, number | boolean>)
              : {},
            { replace: Boolean(p.replace), origin: 'host' }
          );
          break;
        case 'setRepresentation':
          res = controller.setRepresentation(
            p.representation === 'coarse' || p.representation === 'detailed'
              ? p.representation
              : 'default',
            'host'
          );
          break;
        case 'fitCamera':
          res = controller.fitCamera();
          break;
        case 'getDiagnostics':
          res = controller.getDiagnostics();
          break;
        case 'getSnapshot':
          res = controller.getSnapshot();
          break;
        case 'getDocument':
          res = controller.getDocument();
          break;
        case 'dispatchBehaviorEvent':
          res = controller.dispatchBehaviorEvent(String(cmd.payload?.event ?? ''));
          break;
        case 'setRuntimeSignal':
          res = controller.setRuntimeSignal(
            String(cmd.payload?.signalId ?? ''),
            (cmd.payload?.value as number | boolean | string) ?? false
          );
          break;
        case 'getRuntimeState':
          res = controller.getRuntimeState();
          break;
        case 'applyPatch':
          res = controller.applyPatch(cmd.payload as unknown as import('@bgd/core').BgdPatchRequest);
          break;
      }

      sendToParent(
        createResultMessage({
          instanceId,
          sessionId,
          requestId: cmd.requestId,
          action: cmd.action,
          ok: res.ok,
          payload: res.ok ? res.data : undefined,
          error: res.ok
            ? undefined
            : {
                code: res.code ?? 'COMMAND_FAILED',
                message: res.message ?? 'Command failed',
                diagnostics: res.diagnostics,
              },
        })
      );
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [hostOrigin, sessionId, instanceId, readOnly, allowLoadInReadOnly, sendToParent]);

  const stableDoc = useMemo(() => initialDoc, [initialDoc]);

  return (
    <div className="h-screen w-screen overflow-hidden bg-slate-50">
      <BgdViewer
        ref={viewerRef}
        document={stableDoc}
        mode="embedded"
        readOnly={readOnly}
        allowLoadInReadOnly={allowLoadInReadOnly}
        showInspector={showInspector}
        onEvent={handleViewerEvent}
      />
    </div>
  );
}
