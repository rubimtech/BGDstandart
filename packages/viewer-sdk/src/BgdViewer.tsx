'use client';

import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import {
  advanceBehaviorTime,
  applyBehaviorScenario,
  applyBgdPatch,
  compileBgd,
  createBehaviorRuntimeState,
  dispatchBehaviorEvent,
  evaluateBooleanExpression,
  resetBehaviorState,
  setBehaviorSignal,
  type BehaviorRuntimeState,
  type BgdCanonicalIR,
  type BgdDiagnostic,
  type BgdDocument,
  type BgdPatchRequest,
  type BgdRepresentationName,
  type ExprValue,
  type ResolvedAssemblyEntry,
} from '@bgd/core';
import {
  buildThreeArtifactFromIr,
  buildThreeAssemblyArtifactFromIr,
  THREE_ADAPTER_CAPABILITIES,
  type ThreeBuildArtifact,
} from '@bgd/adapter-three';
import { BgdConfigForm } from './forms/BgdConfigForm';
import { Box, DraftingCompass, SlidersHorizontal, Spline } from 'lucide-react';
import type { AdapterBuildReport } from '@bgd/adapter-sdk';
import { BgdViewport3D, type BgdViewport3DHandle } from './viewport/BgdViewport3D';
import { BgdInspector } from './inspector/BgdInspector';
import { BgdSymbolPanel, BgdView2DPanel } from './views/BgdVectorRenderer';
import type {
  BgdChangeOrigin,
  BgdCommandResponse,
  BgdViewerController,
  BgdViewerEvent,
  BgdViewerProps,
  BgdViewerSnapshot,
} from './types';

function makeInitialSnapshot(readOnly: boolean): BgdViewerSnapshot {
  return {
    documentId: null,
    documentName: null,
    schemaVersion: null,
    revision: 0,
    irHash: null,
    activeTypeId: null,
    overrides: {},
    representation: 'default',
    computedParameters: {},
    readOnly,
    stalePreview: false,
    diagnostics: [],
    buildReport: null,
    capabilities: THREE_ADAPTER_CAPABILITIES,
  };
}

function buildSnapshotFromState(params: {
  document: BgdDocument | null;
  ir: BgdCanonicalIR | null;
  revision: number;
  activeTypeId: string | null;
  overrides: Record<string, number | boolean>;
  representation: BgdRepresentationName | 'default';
  readOnly: boolean;
  stalePreview: boolean;
  diagnostics: BgdDiagnostic[];
  buildReport: AdapterBuildReport | null;
}): BgdViewerSnapshot {
  const computedParameters: Record<string, number | boolean | string> = {};
  if (params.ir) {
    for (const [key, def] of Object.entries(params.ir.parameters)) {
      computedParameters[key] = def.value;
    }
  }
  return {
    documentId: params.ir?.object.id ?? params.document?.object.id ?? null,
    documentName: params.ir?.object.name ?? params.document?.object.name ?? null,
    schemaVersion: params.ir?.sourceSchemaVersion ?? params.document?.schemaVersion ?? null,
    revision: params.revision,
    irHash: params.ir?.hash ?? null,
    activeTypeId: params.activeTypeId,
    overrides: { ...params.overrides },
    representation: params.representation,
    computedParameters,
    readOnly: params.readOnly,
    stalePreview: params.stalePreview,
    diagnostics: [...params.diagnostics],
    buildReport: params.buildReport,
    capabilities: THREE_ADAPTER_CAPABILITIES,
  };
}

function safeCloneJson(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return value;
  }
}

export const BgdViewer = React.forwardRef<BgdViewerController, BgdViewerProps>(function BgdViewer(
  {
    document: documentProp,
    mode = 'full',
    readOnly = false,
    allowLoadInReadOnly = false,
    typeId: typeIdProp = null,
    overrides: overridesProp,
    representation: representationProp = 'default',
    showInspector = true,
    externalRevision,
    externalStalePreview = false,
    externalDiagnostics,
    assemblyDefinitions,
    assemblyStatus,
    deterministicTimeSec,
    syncedCamera,
    onCameraChange,
    externalBehaviorScenario,
    selectedOutputId: controlledSelectedOutputId,
    onSelectOutput,
    onSelectDiagnostic,
    theme,
    onEvent,
  },
  ref
) {
  const viewportRef = useRef<BgdViewport3DHandle | null>(null);
  const artifactRef = useRef<ThreeBuildArtifact | null>(null);
  const readyEmittedRef = useRef(false);
  const onEventRef = useRef(onEvent);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  const [internalDoc, setInternalDoc] = useState<BgdDocument | null>(null);
  const [internalIr, setInternalIr] = useState<BgdCanonicalIR | null>(null);
  const [artifact, setArtifact] = useState<ThreeBuildArtifact | null>(null);
  const [buildReport, setBuildReport] = useState<AdapterBuildReport | null>(null);
  const [diagnostics, setDiagnostics] = useState<BgdDiagnostic[]>([]);
  const [revision, setRevision] = useState<number>(0);
  const [activeTypeId, setActiveTypeId] = useState<string | null>(typeIdProp);
  const [overrides, setOverrides] = useState<Record<string, number | boolean>>(() => ({
    ...(overridesProp ?? {}),
  }));
  const [representation, setRepresentation] = useState<BgdRepresentationName | 'default'>(representationProp);
  const [internalStalePreview, setInternalStalePreview] = useState<boolean>(false);
  const [errorOverlay, setErrorOverlay] = useState<string | null>(null);
  const [uncontrolledSelectedOutputId, setUncontrolledSelectedOutputId] = useState<string | null>(null);
  const [activeViewTab, setActiveViewTab] = useState<'3d' | '2d' | 'symbol'>('3d');
  const [activeView2DName, setActiveView2DName] = useState<'front' | 'top' | 'side' | 'plan'>('front');
  const [activeSymbolId, setActiveSymbolId] = useState<string>('');
  const [jointValues, setJointValues] = useState<Record<string, number>>({});
  const [jointsOpen, setJointsOpen] = useState(false);
  const [runtimeState, setRuntimeState] = useState<BehaviorRuntimeState | null>(null);
  const runtimeStateRef = useRef<BehaviorRuntimeState | null>(null);
  useEffect(() => {
    runtimeStateRef.current = runtimeState;
  }, [runtimeState]);

  const selectedOutputId =
    controlledSelectedOutputId !== undefined ? controlledSelectedOutputId : uncontrolledSelectedOutputId;

  const stateRef = useRef({
    document: internalDoc,
    ir: internalIr,
    revision,
    activeTypeId,
    overrides,
    representation,
    readOnly,
    allowLoadInReadOnly,
    stalePreview: internalStalePreview || externalStalePreview,
    diagnostics,
    buildReport,
  });

  useEffect(() => {
    stateRef.current = {
      document: internalDoc,
      ir: internalIr,
      revision,
      activeTypeId,
      overrides,
      representation,
      readOnly,
      allowLoadInReadOnly,
      stalePreview: internalStalePreview || externalStalePreview,
      diagnostics,
      buildReport,
    };
  }, [
    internalDoc,
    internalIr,
    revision,
    activeTypeId,
    overrides,
    representation,
    readOnly,
    allowLoadInReadOnly,
    internalStalePreview,
    externalStalePreview,
    diagnostics,
    buildReport,
  ]);

  const emitEvent = useCallback((event: BgdViewerEvent) => {
    onEventRef.current?.(event);
  }, []);

  const disposeArtifact = useCallback((target: ThreeBuildArtifact | null) => {
    if (target) {
      target.dispose();
    }
  }, []);

  // Core compile + Three.js build pipeline (never replaces valid scene with broken one without marking stale)
  const runPipeline = useCallback(
    (
      rawDoc: unknown,
      opts: {
        typeId: string | null;
        overrides: Record<string, number | boolean>;
        representation: BgdRepresentationName | 'default';
        origin: BgdChangeOrigin;
        isLoad: boolean;
        bumpRevision: boolean;
      }
    ): BgdCommandResponse<BgdViewerSnapshot> => {
      if (rawDoc === null || rawDoc === undefined) {
        disposeArtifact(artifactRef.current);
        artifactRef.current = null;
        setArtifact(null);
        setInternalDoc(null);
        setInternalIr(null);
        setBuildReport(null);
        setDiagnostics([]);
        setInternalStalePreview(false);
        setErrorOverlay(null);
        const snap = makeInitialSnapshot(readOnly);
        return { ok: true, data: snap };
      }

      const compileRes = compileBgd(safeCloneJson(rawDoc), {
        typeId: opts.typeId ?? undefined,
        overrides: opts.overrides,
        representation: opts.representation === 'default' ? undefined : opts.representation,
      });

      if (!compileRes.ok) {
        const hadValid = artifactRef.current !== null;
        setDiagnostics(compileRes.diagnostics);
        setInternalStalePreview(hadValid);
        const firstErr = compileRes.diagnostics.find((d) => d.severity === 'error');
        setErrorOverlay(firstErr?.message ?? 'Ошибка компиляции BGD');

        const snap = buildSnapshotFromState({
          document: stateRef.current.document,
          ir: stateRef.current.ir,
          revision: stateRef.current.revision,
          activeTypeId: stateRef.current.activeTypeId,
          overrides: stateRef.current.overrides,
          representation: stateRef.current.representation,
          readOnly,
          stalePreview: hadValid,
          diagnostics: compileRes.diagnostics,
          buildReport: stateRef.current.buildReport,
        });
        emitEvent({ type: 'diagnosticsChanged', diagnostics: compileRes.diagnostics, snapshot: snap });
        emitEvent({
          type: 'error',
          code: firstErr?.code ?? 'COMPILE_FAILED',
          message: firstErr?.message ?? 'Ошибка компиляции BGD',
          diagnostics: compileRes.diagnostics,
        });
        return {
          ok: false,
          code: firstErr?.code ?? 'COMPILE_FAILED',
          message: firstErr?.message ?? 'Ошибка компиляции BGD',
          diagnostics: compileRes.diagnostics,
        };
      }

      // Build Three.js artifact using real CSG (or referenced assembly builder)
      let builtArtifact: ThreeBuildArtifact;
      let builtReport: AdapterBuildReport;
      try {
        const built =
          compileRes.ir.assembly && assemblyDefinitions
            ? buildThreeAssemblyArtifactFromIr(compileRes.ir, assemblyDefinitions)
            : buildThreeArtifactFromIr(compileRes.ir);
        builtArtifact = built.artifact;
        builtReport = built.report;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const diag: BgdDiagnostic = {
          code: 'CSG_BUILD_ERROR',
          severity: 'error',
          category: 'adapter',
          path: '/geometry',
          message: `Ошибка построения Three.js/CSG: ${msg}`,
        };
        const allDiags = [...compileRes.diagnostics, diag];
        const hadValid = artifactRef.current !== null;
        setDiagnostics(allDiags);
        setInternalStalePreview(hadValid);
        setErrorOverlay(diag.message);
        const snap = buildSnapshotFromState({
          document: stateRef.current.document,
          ir: stateRef.current.ir,
          revision: stateRef.current.revision,
          activeTypeId: stateRef.current.activeTypeId,
          overrides: stateRef.current.overrides,
          representation: stateRef.current.representation,
          readOnly,
          stalePreview: hadValid,
          diagnostics: allDiags,
          buildReport: stateRef.current.buildReport,
        });
        emitEvent({ type: 'diagnosticsChanged', diagnostics: allDiags, snapshot: snap });
        emitEvent({ type: 'error', code: diag.code, message: diag.message, diagnostics: allDiags });
        return { ok: false, code: diag.code, message: diag.message, diagnostics: allDiags };
      }

      // Swap GPU artifact cleanly
      const prev = artifactRef.current;
      artifactRef.current = builtArtifact;
      if (prev) prev.dispose();

      const nextRev = opts.bumpRevision ? stateRef.current.revision + 1 : stateRef.current.revision;
      const mergedDiags = [...compileRes.diagnostics, ...builtReport.diagnostics];

      setInternalDoc(compileRes.document);
      setInternalIr(compileRes.ir);
      setArtifact(builtArtifact);
      setBuildReport(builtReport);
      setDiagnostics(mergedDiags);

      // Initialize independent instance runtime state (never mutates source BGD)
      const nextRt =
        compileRes.ir.behavior || Object.keys(compileRes.ir.signals).length > 0
          ? createBehaviorRuntimeState(compileRes.ir)
          : null;
      setRuntimeState(nextRt);
      if (nextRt) {
        const rtWithTime =
          deterministicTimeSec !== undefined
            ? advanceBehaviorTime(compileRes.ir, nextRt, deterministicTimeSec)
            : nextRt;
        builtArtifact.applyBehaviorState(compileRes.ir, rtWithTime);
        if (deterministicTimeSec !== undefined) {
          builtArtifact.setTime(deterministicTimeSec);
          setRuntimeState(rtWithTime);
        }
      } else if (deterministicTimeSec !== undefined) {
        builtArtifact.setTime(deterministicTimeSec);
      }
      setActiveTypeId(compileRes.ir.activeTypeId);
      setOverrides({ ...opts.overrides });
      setRepresentation(compileRes.ir.activeRepresentation);
      setInternalStalePreview(false);
      setErrorOverlay(null);
      if (opts.bumpRevision) {
        setRevision(nextRev);
      }

      const snap = buildSnapshotFromState({
        document: compileRes.document,
        ir: compileRes.ir,
        revision: nextRev,
        activeTypeId: compileRes.ir.activeTypeId,
        overrides: opts.overrides,
        representation: compileRes.ir.activeRepresentation,
        readOnly,
        stalePreview: externalStalePreview,
        diagnostics: mergedDiags,
        buildReport: builtReport,
      });

      emitEvent({ type: 'diagnosticsChanged', diagnostics: mergedDiags, snapshot: snap });
      if (opts.isLoad) {
        emitEvent({ type: 'documentLoaded', origin: opts.origin, snapshot: snap });
      } else {
        emitEvent({ type: 'modelUpdated', origin: opts.origin, snapshot: snap });
        emitEvent({
          type: 'parametersChanged',
          origin: opts.origin,
          typeId: compileRes.ir.activeTypeId,
          overrides: { ...opts.overrides },
          snapshot: snap,
        });
      }

      return { ok: true, data: snap, diagnostics: mergedDiags };
    },
    [disposeArtifact, emitEvent, externalStalePreview, readOnly, assemblyDefinitions, deterministicTimeSec]
  );

  // Dispose GPU resources on unmount
  useEffect(() => {
    return () => {
      if (artifactRef.current) {
        artifactRef.current.dispose();
        artifactRef.current = null;
      }
    };
  }, []);

  // Recompile whenever controlled `document` prop changes
  const prevDocRef = useRef<unknown>(undefined);
  useEffect(() => {
    if (documentProp === prevDocRef.current) return;
    prevDocRef.current = documentProp;

    const initialType = typeIdProp ?? null;
    const initialOverrides = { ...(overridesProp ?? {}) };
    const initialRep = representationProp ?? 'default';

    runPipeline(documentProp, {
      typeId: initialType,
      overrides: initialOverrides,
      representation: initialRep,
      origin: 'host',
      isLoad: true,
      bumpRevision: externalRevision === undefined,
    });

    if (!readyEmittedRef.current) {
      readyEmittedRef.current = true;
      emitEvent({
        type: 'ready',
        snapshot: buildSnapshotFromState({
          ...stateRef.current,
          readOnly,
        }),
      });
    }
  }, [documentProp, typeIdProp, overridesProp, representationProp, externalRevision, runPipeline, emitEvent, readOnly]);

  // Sync external revision if parent manages it (e.g., Playground)
  useEffect(() => {
    if (externalRevision !== undefined && externalRevision !== revision) {
      setRevision(externalRevision);
    }
  }, [externalRevision, revision]);

  // Handlers for Inspector / Viewport user actions
  const handleSelectOutput = useCallback(
    (outputId: string | null) => {
      if (controlledSelectedOutputId === undefined) {
        setUncontrolledSelectedOutputId(outputId);
      }
      onSelectOutput?.(outputId);
      emitEvent({
        type: 'selectionChanged',
        origin: 'user',
        outputId,
        snapshot: buildSnapshotFromState({
          ...stateRef.current,
          readOnly,
        }),
      });
    },
    [controlledSelectedOutputId, emitEvent, onSelectOutput, readOnly]
  );

  const handleSelectType = useCallback(
    (nextTypeId: string | null) => {
      if (readOnly || !stateRef.current.document) return;
      runPipeline(stateRef.current.document, {
        typeId: nextTypeId,
        overrides: {},
        representation: stateRef.current.representation,
        origin: 'user',
        isLoad: false,
        bumpRevision: true,
      });
    },
    [readOnly, runPipeline]
  );

  const handleChangeParameter = useCallback(
    (name: string, value: number | boolean) => {
      if (readOnly || !stateRef.current.document) return;
      const nextOverrides = { ...stateRef.current.overrides, [name]: value };
      runPipeline(stateRef.current.document, {
        typeId: stateRef.current.activeTypeId,
        overrides: nextOverrides,
        representation: stateRef.current.representation,
        origin: 'user',
        isLoad: false,
        bumpRevision: true,
      });
    },
    [readOnly, runPipeline]
  );

  const handleResetParameters = useCallback(() => {
    if (readOnly || !stateRef.current.document) return;
    runPipeline(stateRef.current.document, {
      typeId: stateRef.current.activeTypeId,
      overrides: {},
      representation: stateRef.current.representation,
      origin: 'user',
      isLoad: false,
      bumpRevision: true,
    });
  }, [readOnly, runPipeline]);

  const handleSelectRepresentation = useCallback(
    (nextRep: BgdRepresentationName | 'default') => {
      if (readOnly || !stateRef.current.document) return;
      runPipeline(stateRef.current.document, {
        typeId: stateRef.current.activeTypeId,
        overrides: stateRef.current.overrides,
        representation: nextRep,
        origin: 'user',
        isLoad: false,
        bumpRevision: true,
      });
    },
    [readOnly, runPipeline]
  );

  // Imperative SDK Controller
  useImperativeHandle(
    ref,
    () => ({
      loadDocument(doc, options) {
        if (stateRef.current.readOnly && !stateRef.current.allowLoadInReadOnly) {
          return {
            ok: false,
            code: 'READ_ONLY_DENIED',
            message: 'loadDocument rejected: viewer is in readOnly mode',
          };
        }
        if (
          options?.expectedRevision !== undefined &&
          options.expectedRevision !== stateRef.current.revision
        ) {
          return {
            ok: false,
            code: 'REVISION_CONFLICT',
            message: `Expected revision ${options.expectedRevision}, current revision is ${stateRef.current.revision}`,
          };
        }
        return runPipeline(doc, {
          typeId: options?.typeId ?? null,
          overrides: { ...(options?.overrides ?? {}) },
          representation: options?.representation ?? 'default',
          origin: options?.origin ?? 'host',
          isLoad: true,
          bumpRevision: true,
        });
      },

      validateDocument(doc) {
        const res = compileBgd(safeCloneJson(doc));
        if (!res.ok) {
          return {
            ok: true,
            data: { valid: false, diagnostics: res.diagnostics },
            diagnostics: res.diagnostics,
          };
        }
        return {
          ok: true,
          data: { valid: true, diagnostics: res.diagnostics, irHash: res.ir.hash },
          diagnostics: res.diagnostics,
        };
      },

      selectType(nextTypeId, origin = 'host') {
        if (stateRef.current.readOnly) {
          return {
            ok: false,
            code: 'READ_ONLY_DENIED',
            message: 'selectType rejected: viewer is in readOnly mode',
          };
        }
        if (!stateRef.current.document) {
          return { ok: false, code: 'NO_DOCUMENT', message: 'No document loaded' };
        }
        return runPipeline(stateRef.current.document, {
          typeId: nextTypeId,
          overrides: {},
          representation: stateRef.current.representation,
          origin,
          isLoad: false,
          bumpRevision: true,
        });
      },

      setParameters(nextOverrides, options) {
        if (stateRef.current.readOnly) {
          return {
            ok: false,
            code: 'READ_ONLY_DENIED',
            message: 'setParameters rejected: viewer is in readOnly mode',
          };
        }
        if (!stateRef.current.document) {
          return { ok: false, code: 'NO_DOCUMENT', message: 'No document loaded' };
        }
        const merged = options?.replace
          ? { ...nextOverrides }
          : { ...stateRef.current.overrides, ...nextOverrides };
        return runPipeline(stateRef.current.document, {
          typeId: stateRef.current.activeTypeId,
          overrides: merged,
          representation: stateRef.current.representation,
          origin: options?.origin ?? 'host',
          isLoad: false,
          bumpRevision: true,
        });
      },

      setRepresentation(nextRep, origin = 'host') {
        if (stateRef.current.readOnly) {
          return {
            ok: false,
            code: 'READ_ONLY_DENIED',
            message: 'setRepresentation rejected: viewer is in readOnly mode',
          };
        }
        if (!stateRef.current.document) {
          return { ok: false, code: 'NO_DOCUMENT', message: 'No document loaded' };
        }
        return runPipeline(stateRef.current.document, {
          typeId: stateRef.current.activeTypeId,
          overrides: stateRef.current.overrides,
          representation: nextRep,
          origin,
          isLoad: false,
          bumpRevision: true,
        });
      },

      fitCamera() {
        viewportRef.current?.fitToObject(false);
        return { ok: true, data: { fitted: true } };
      },

      getDiagnostics() {
        return { ok: true, data: [...stateRef.current.diagnostics] };
      },

      getSnapshot() {
        return {
          ok: true,
          data: buildSnapshotFromState({
            ...stateRef.current,
            readOnly: stateRef.current.readOnly,
          }),
        };
      },

      getDocument() {
        return {
          ok: true,
          data: {
            document: stateRef.current.document,
            ir: stateRef.current.ir,
            revision: stateRef.current.revision,
          },
        };
      },

      dispose() {
        if (artifactRef.current) {
          artifactRef.current.dispose();
          artifactRef.current = null;
        }
      },

      dispatchBehaviorEvent(event: string) {
        if (!stateRef.current.ir) {
          return { ok: false, code: 'NO_DOCUMENT', message: 'No active BGD document' };
        }
        const irNow = stateRef.current.ir;
        const curRt = runtimeStateRef.current ?? createBehaviorRuntimeState(irNow);
        const nextRt = event.startsWith('scenario:')
          ? applyBehaviorScenario(irNow, curRt, event.slice('scenario:'.length))
          : event === 'reset'
            ? resetBehaviorState(irNow)
            : dispatchBehaviorEvent(irNow, curRt, event);
        runtimeStateRef.current = nextRt;
        setRuntimeState(nextRt);
        return { ok: true, data: { state: nextRt.state, signals: { ...nextRt.signals } } };
      },

      setRuntimeSignal(signalId: string, value: number | boolean | string) {
        if (!stateRef.current.ir) {
          return { ok: false, code: 'NO_DOCUMENT', message: 'No active BGD document' };
        }
        const irNow = stateRef.current.ir;
        const curRt = runtimeStateRef.current ?? createBehaviorRuntimeState(irNow);
        const nextRt = setBehaviorSignal(irNow, curRt, signalId, value);
        runtimeStateRef.current = nextRt;
        setRuntimeState(nextRt);
        return { ok: true, data: { state: nextRt.state, signals: { ...nextRt.signals } } };
      },

      getRuntimeState() {
        const rt = runtimeStateRef.current;
        if (!rt) return { ok: true, data: null };
        return {
          ok: true,
          data: { state: rt.state, signals: { ...rt.signals }, elapsedSec: rt.elapsedSec },
        };
      },

      applyPatch(patch: BgdPatchRequest) {
        if (stateRef.current.readOnly) {
          return { ok: false, code: 'READ_ONLY', message: 'Viewer is in read-only mode' };
        }
        if (!stateRef.current.document) {
          return { ok: false, code: 'NO_DOCUMENT', message: 'No active BGD document' };
        }
        const res = applyBgdPatch(stateRef.current.document, stateRef.current.revision, patch);
        if (!res.ok) {
          return { ok: false, code: res.code, message: res.message, diagnostics: res.diagnostics };
        }
        return runPipeline(res.document, {
          typeId: stateRef.current.activeTypeId,
          overrides: stateRef.current.overrides,
          representation: stateRef.current.representation,
          origin: 'host',
          isLoad: false,
          bumpRevision: true,
        });
      },
    }),
    [runPipeline]
  );

  const combinedDiagnostics = useMemo(() => {
    if (!externalDiagnostics || externalDiagnostics.length === 0) return diagnostics;
    return [...externalDiagnostics, ...diagnostics];
  }, [diagnostics, externalDiagnostics]);

  const staleBanner = useMemo(() => {
    if (externalStalePreview) {
      return 'Показана последняя валидная версия. Черновик JSON содержит ошибки — исправьте и нажмите «Применить».';
    }
    if (internalStalePreview) {
      return 'Показана последняя валидная геометрия. Текущие параметры или документ содержат ошибки.';
    }
    return null;
  }, [externalStalePreview, internalStalePreview]);

  const fitKey = internalIr?.object.id ?? 'empty';
  const isCompact = mode === 'embedded';

  const availableView2DNames = useMemo(() => {
    const v = internalIr?.views2d;
    if (!v) return [] as Array<'front' | 'top' | 'side' | 'plan'>;
    return (['front', 'top', 'side', 'plan'] as const).filter((k) => Boolean(v[k]));
  }, [internalIr]);

  const availableSymbolIds = useMemo(() => {
    return Object.keys(internalIr?.symbols ?? {});
  }, [internalIr]);

  const has2D = availableView2DNames.length > 0;
  const hasSymbols = availableSymbolIds.length > 0;
  const effectiveTab: '3d' | '2d' | 'symbol' =
    activeViewTab === '2d' && has2D
      ? '2d'
      : activeViewTab === 'symbol' && hasSymbols
        ? 'symbol'
        : '3d';

  const selectedView2DKey = availableView2DNames.includes(activeView2DName)
    ? activeView2DName
    : availableView2DNames[0];
  const activeView2D = selectedView2DKey ? internalIr?.views2d?.[selectedView2DKey] : undefined;

  const selectedSymbolKey = availableSymbolIds.includes(activeSymbolId)
    ? activeSymbolId
    : availableSymbolIds[0];
  const activeSymbol = selectedSymbolKey ? internalIr?.symbols?.[selectedSymbolKey] : undefined;

  const kinematicsList = internalIr?.kinematics ?? [];

  // Apply runtime state updates (signals/FSM/telemetry) to 3D displays, flows, materials, visibility & joints
  useEffect(() => {
    if (!artifact || !internalIr || !runtimeState) return;
    artifact.applyBehaviorState(internalIr, runtimeState);
  }, [artifact, internalIr, runtimeState]);

  // Deterministic telemetry tick when behavior declares telemetryTick (disabled when fixed deterministicTimeSec is passed)
  useEffect(() => {
    if (!internalIr?.behavior?.telemetryTick || deterministicTimeSec !== undefined) return;
    const periodMs = Math.max(250, internalIr.behavior.telemetryTick.periodSec * 1000);
    let elapsed = 0;
    const timer = window.setInterval(() => {
      elapsed += periodMs / 1000;
      setRuntimeState((prev) => (prev ? advanceBehaviorTime(internalIr, prev, elapsed) : prev));
    }, periodMs);
    return () => window.clearInterval(timer);
  }, [internalIr, deterministicTimeSec]);

  // Apply explicit deterministic time scrubber updates for side-by-side comparison
  useEffect(() => {
    if (deterministicTimeSec === undefined || !artifact || !internalIr) return;
    artifact.setTime(deterministicTimeSec);
    setRuntimeState((prev) => (prev ? advanceBehaviorTime(internalIr, prev, deterministicTimeSec) : prev));
  }, [deterministicTimeSec, artifact, internalIr]);

  // Apply external scenario sync (e.g. /compare normal/fault/off)
  useEffect(() => {
    if (!externalBehaviorScenario || !internalIr?.behavior) return;
    const scId = externalBehaviorScenario;
    setRuntimeState((prev) => {
      const base = prev ?? createBehaviorRuntimeState(internalIr);
      if (scId === 'reset') return resetBehaviorState(internalIr);
      if (internalIr.behavior!.scenarios.some((s) => s.id === scId)) {
        return applyBehaviorScenario(internalIr, base, scId);
      }
      if (internalIr.behavior!.states[scId]) {
        return { ...base, state: scId };
      }
      return base;
    });
  }, [externalBehaviorScenario, internalIr]);

  const handleDispatchBehaviorEvent = useCallback(
    (event: string) => {
      if (!internalIr) return;
      if (event.startsWith('scenario:')) {
        const scId = event.slice('scenario:'.length);
        setRuntimeState((prev) =>
          applyBehaviorScenario(internalIr, prev ?? createBehaviorRuntimeState(internalIr), scId)
        );
        return;
      }
      if (event === 'reset') {
        setRuntimeState(resetBehaviorState(internalIr));
        return;
      }
      setRuntimeState((prev) =>
        dispatchBehaviorEvent(internalIr, prev ?? createBehaviorRuntimeState(internalIr), event)
      );
    },
    [internalIr]
  );

  const handleChangeRuntimeSignal = useCallback(
    (signalId: string, value: ExprValue) => {
      if (!internalIr) return;
      setRuntimeState((prev) =>
        setBehaviorSignal(internalIr, prev ?? createBehaviorRuntimeState(internalIr), signalId, value)
      );
    },
    [internalIr]
  );

  const handleJointChange = (jointId: string, nextVal: number): void => {
    const key = `${fitKey}:${jointId}`;
    setJointValues((prev) => ({ ...prev, [key]: nextVal }));
    artifact?.setJointValue(jointId, nextVal);
  };

  return (
    <div
      className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-slate-50 lg:flex-row"
      style={
        theme?.viewportBg
          ? ({ '--bgd-viewport-bg': theme.viewportBg } as React.CSSProperties)
          : undefined
      }
    >
      {/* Unified BGD Viewport Pane (3D / 2D / UGO) */}
      <div className="relative flex min-h-[300px] min-w-0 flex-1 flex-col">
        {(has2D || hasSymbols) && (
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-1.5">
            <div className="flex items-center gap-1" role="tablist" aria-label="Представления BGD">
              <button
                type="button"
                role="tab"
                aria-selected={effectiveTab === '3d'}
                onClick={() => setActiveViewTab('3d')}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  effectiveTab === '3d'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Box className="h-3.5 w-3.5" />
                <span>3D</span>
              </button>
              {has2D && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={effectiveTab === '2d'}
                  onClick={() => setActiveViewTab('2d')}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    effectiveTab === '2d'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <DraftingCompass className="h-3.5 w-3.5" />
                  <span>2D Чертёж</span>
                </button>
              )}
              {hasSymbols && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={effectiveTab === 'symbol'}
                  onClick={() => setActiveViewTab('symbol')}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    effectiveTab === 'symbol'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Spline className="h-3.5 w-3.5" />
                  <span>УГО</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {effectiveTab === '2d' && availableView2DNames.length > 1 && (
                <select
                  aria-label="Выбор 2D-вида"
                  value={selectedView2DKey}
                  onChange={(e) => setActiveView2DName(e.target.value as 'front' | 'top' | 'side' | 'plan')}
                  className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700"
                >
                  {availableView2DNames.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              )}
              {effectiveTab === 'symbol' && availableSymbolIds.length > 1 && (
                <select
                  aria-label="Выбор символа УГО"
                  value={selectedSymbolKey}
                  onChange={(e) => setActiveSymbolId(e.target.value)}
                  className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700"
                >
                  {availableSymbolIds.map((sid) => (
                    <option key={sid} value={sid}>
                      {internalIr?.symbols[sid]?.label || sid}
                    </option>
                  ))}
                </select>
              )}
              <span className="hidden whitespace-nowrap font-mono text-[10px] text-slate-400 sm:inline">
                BGD IR v{internalIr?.irVersion}
              </span>
            </div>
          </div>
        )}

        <div className="relative min-h-0 flex-1">
          {effectiveTab === '2d' && activeView2D ? (
            <BgdView2DPanel view={activeView2D} runtimeState={runtimeState} />
          ) : effectiveTab === 'symbol' && activeSymbol ? (
            <BgdSymbolPanel symbol={activeSymbol} runtimeState={runtimeState} />
          ) : (
            <>
              <BgdViewport3D
                ref={viewportRef}
                artifact={artifact}
                fitKey={fitKey}
                selectedOutputId={selectedOutputId}
                onSelectOutput={handleSelectOutput}
                onDisplayButtonEvent={handleDispatchBehaviorEvent}
                syncedCamera={syncedCamera}
                onCameraChange={onCameraChange}
                viewportBg={theme?.viewportBg ?? '#eef2f6'}
                compact={isCompact}
                staleBanner={staleBanner}
                errorOverlay={errorOverlay}
              />

              {/* Assembly incomplete warning banner */}
              {assemblyStatus === 'incomplete' && (
                <div
                  role="alert"
                  className="pointer-events-auto absolute left-3 top-3 z-20 rounded-md border border-amber-300 bg-amber-50/95 px-2.5 py-1.5 text-[11px] font-medium text-amber-900 shadow-sm"
                >
                  Сборка неполная: отсутствуют зависимости (см. диагностику)
                </div>
              )}

              {/* Behavior scenario & state bar (declarative BGD 0.4.0 FSM) */}
              {internalIr?.behavior && runtimeState && (
                <div
                  data-bgd-behavior-bar
                  className="pointer-events-auto absolute left-3 top-10 z-20 flex max-w-[340px] flex-wrap items-center gap-1 rounded-md border border-slate-200 bg-white/95 px-2 py-1.5 shadow-sm backdrop-blur-xs"
                >
                  <span
                    data-bgd-behavior-state={runtimeState.state}
                    className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white"
                  >
                    {internalIr.behavior.states[runtimeState.state]?.label.ru ?? runtimeState.state}
                  </span>
                  {internalIr.behavior.demo && (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-800">
                      DEMO
                    </span>
                  )}
                  {internalIr.behavior.scenarios.map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      data-bgd-scenario={sc.id}
                      onClick={() => handleDispatchBehaviorEvent(`scenario:${sc.id}`)}
                      className={`rounded border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                        runtimeState.state === sc.state
                          ? 'border-blue-600 bg-blue-50 text-blue-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {sc.label.ru}
                    </button>
                  ))}
                  {internalIr.behavior.controls.length > 0 && internalIr.behavior.scenarios.length === 0 &&
                    internalIr.behavior.controls.map((c) =>
                      c.event ? (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => handleDispatchBehaviorEvent(c.event!)}
                          className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-700 hover:bg-slate-50"
                        >
                          {c.label.ru}
                        </button>
                      ) : null
                    )}
                </div>
              )}

              {/* Flow velocity legend & engineering metrics HUD (declarative BGD 0.4.0 flows) */}
              {internalIr?.flowsV04 &&
                internalIr.flowsV04.some((f) => f.visualization.showLegend) && (() => {
                  const legendFlow = internalIr.flowsV04.find((f) => f.visualization.showLegend)!;
                  const evalEnv: Record<string, ExprValue> = {};
                  for (const [k, p] of Object.entries(internalIr.parameters)) evalEnv[k] = p.value;
                  if (runtimeState) {
                    for (const [k, v] of Object.entries(runtimeState.signals)) evalEnv[k] = v;
                    evalEnv.state = runtimeState.state;
                  }
                  const dirSig = legendFlow.topology.directionSignal
                    ? String(runtimeState?.signals[legendFlow.topology.directionSignal] ?? legendFlow.topology.direction)
                    : legendFlow.topology.direction;
                  const isExhaust = dirSig === 'exhaust';
                  const gradientCss = isExhaust
                    ? 'linear-gradient(90deg, #3b82f6 0%, #06b6d4 50%, #10b981 100%)'
                    : 'linear-gradient(90deg, #3b82f6 0%, #06b6d4 25%, #84cc16 50%, #f97316 75%, #ef4444 100%)';
                  const visibleMetrics = legendFlow.field.metrics.filter((m) => {
                    if (!m.visibleWhen) return true;
                    try {
                      return evaluateBooleanExpression(m.visibleWhen, evalEnv);
                    } catch {
                      return false;
                    }
                  });
                  return (
                    <div
                      data-bgd-flow-legend
                      className="pointer-events-auto absolute right-3 top-3 z-20 w-[210px] space-y-1.5 rounded-md border border-slate-200 bg-white/95 p-2.5 text-[10px] shadow-sm backdrop-blur-xs"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-semibold text-slate-800">
                          {isExhaust ? 'Вытяжка (м/с)' : 'Скорость струи (м/с)'}
                        </span>
                        <span className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[9px] text-slate-600">
                          {legendFlow.model.fidelity}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded" style={{ background: gradientCss }} />
                      <div className="flex justify-between font-mono text-[9px] tabular-nums text-slate-500">
                        <span>{legendFlow.field.velocityMinMs}</span>
                        <span>{((legendFlow.field.velocityMinMs + legendFlow.field.velocityMaxMs) / 2).toFixed(1)}</span>
                        <span>{legendFlow.field.velocityMaxMs}</span>
                      </div>
                      {visibleMetrics.length > 0 && (
                        <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 border-t border-slate-100 pt-1.5 font-mono text-[10px] tabular-nums">
                          {visibleMetrics.map((m) => (
                            <div key={m.id} data-bgd-metric={m.id} className="flex justify-between gap-1">
                              <span className="text-slate-500">{m.label.ru}</span>
                              <span className="font-semibold text-slate-900">
                                {Number.isInteger(m.value) ? m.value : m.value.toFixed(2)} {m.unit ?? ''}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}

              {kinematicsList.length > 0 && (
                <div className="pointer-events-auto absolute bottom-14 left-3 z-20 max-w-[260px]">
                  <button
                    type="button"
                    onClick={() => setJointsOpen((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-800 shadow-sm hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5 text-blue-700" />
                    <span>Кинематика ({kinematicsList.length})</span>
                  </button>
                  {jointsOpen && (
                    <div className="mt-1.5 space-y-2 rounded-md border border-slate-200 bg-white p-2.5 shadow-sm">
                      {kinematicsList.map((j) => {
                        const isRev = j.kind === 'revolute';
                        const min = isRev ? j.minDeg : j.minMm;
                        const max = isRev ? j.maxDeg : j.maxMm;
                        const def = isRev ? j.valueDeg : j.valueMm;
                        const val = jointValues[`${fitKey}:${j.id}`] ?? def;
                        const unit = isRev ? '°' : ' мм';
                        return (
                          <div key={j.id} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="truncate font-medium text-slate-800">
                                {j.label || j.id}
                              </span>
                              <span className="shrink-0 font-mono tabular-nums text-slate-500">
                                {Math.round(val * 10) / 10}
                                {unit}
                              </span>
                            </div>
                            <input
                              type="range"
                              min={min}
                              max={max}
                              step={isRev ? 1 : 0.5}
                              value={val}
                              onChange={(e) => handleJointChange(j.id, Number(e.target.value))}
                              className="h-1.5 w-full cursor-pointer accent-blue-700"
                              aria-label={j.label || j.id}
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Inspector panel */}
      {showInspector && (
        <div
          className={`shrink-0 border-t border-slate-200 lg:border-t-0 ${
            isCompact ? 'h-[260px] w-full lg:h-full lg:w-[290px]' : 'h-[320px] w-full lg:h-full lg:w-[340px]'
          }`}
        >
          <BgdInspector
            document={internalDoc}
            ir={internalIr}
            report={buildReport}
            diagnostics={combinedDiagnostics}
            activeTypeId={activeTypeId}
            overrides={overrides}
            representation={representation}
            readOnly={readOnly}
            selectedOutputId={selectedOutputId}
            onSelectType={handleSelectType}
            onChangeParameter={handleChangeParameter}
            onResetParameters={handleResetParameters}
            onSelectRepresentation={handleSelectRepresentation}
            onSelectOutput={handleSelectOutput}
            onSelectDiagnostic={onSelectDiagnostic}
            runtimeState={runtimeState}
            onChangeSignal={handleChangeRuntimeSignal}
            onDispatchEvent={handleDispatchBehaviorEvent}
            compact={isCompact}
          />
        </div>
      )}
    </div>
  );
});
