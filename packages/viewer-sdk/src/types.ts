import type {
  BgdCanonicalIR,
  BgdDiagnostic,
  BgdDocument,
  BgdRepresentationName,
} from '@bgd/core';
import type { AdapterBuildReport, AdapterCapabilities } from '@bgd/adapter-sdk';

export type BgdViewerMode = 'full' | 'embedded';
export type BgdChangeOrigin = 'user' | 'host';

export interface BgdViewerThemeTokens {
  surface?: string;
  panel?: string;
  border?: string;
  text?: string;
  muted?: string;
  accent?: string;
  viewportBg?: string;
}

export interface BgdViewerSnapshot {
  documentId: string | null;
  documentName: string | null;
  schemaVersion: string | null;
  revision: number;
  irHash: string | null;
  activeTypeId: string | null;
  overrides: Record<string, number | boolean>;
  representation: BgdRepresentationName | 'default';
  computedParameters: Record<string, number | boolean | string>;
  readOnly: boolean;
  stalePreview: boolean;
  diagnostics: BgdDiagnostic[];
  buildReport: AdapterBuildReport | null;
  capabilities: AdapterCapabilities;
}

export type BgdViewerEvent =
  | { type: 'ready'; snapshot: BgdViewerSnapshot }
  | { type: 'documentLoaded'; origin: BgdChangeOrigin; snapshot: BgdViewerSnapshot }
  | { type: 'modelUpdated'; origin: BgdChangeOrigin; snapshot: BgdViewerSnapshot }
  | {
      type: 'parametersChanged';
      origin: BgdChangeOrigin;
      typeId: string | null;
      overrides: Record<string, number | boolean>;
      snapshot: BgdViewerSnapshot;
    }
  | { type: 'selectionChanged'; origin: BgdChangeOrigin; outputId: string | null; snapshot: BgdViewerSnapshot }
  | { type: 'diagnosticsChanged'; diagnostics: BgdDiagnostic[]; snapshot: BgdViewerSnapshot }
  | { type: 'error'; code: string; message: string; diagnostics?: BgdDiagnostic[] };

export interface BgdCommandResponse<T = unknown> {
  ok: boolean;
  code?: string;
  message?: string;
  data?: T;
  diagnostics?: BgdDiagnostic[];
}

export interface BgdViewerController {
  loadDocument(
    doc: unknown,
    options?: {
      typeId?: string | null;
      overrides?: Record<string, number | boolean>;
      representation?: BgdRepresentationName | 'default';
      expectedRevision?: number;
      origin?: BgdChangeOrigin;
    }
  ): BgdCommandResponse<BgdViewerSnapshot>;
  validateDocument(doc: unknown): BgdCommandResponse<{ valid: boolean; diagnostics: BgdDiagnostic[]; irHash?: string }>;
  selectType(typeId: string | null, origin?: BgdChangeOrigin): BgdCommandResponse<BgdViewerSnapshot>;
  setParameters(
    overrides: Record<string, number | boolean>,
    options?: { replace?: boolean; origin?: BgdChangeOrigin }
  ): BgdCommandResponse<BgdViewerSnapshot>;
  setRepresentation(
    representation: BgdRepresentationName | 'default',
    origin?: BgdChangeOrigin
  ): BgdCommandResponse<BgdViewerSnapshot>;
  fitCamera(): BgdCommandResponse<{ fitted: boolean }>;
  getDiagnostics(): BgdCommandResponse<BgdDiagnostic[]>;
  getSnapshot(): BgdCommandResponse<BgdViewerSnapshot>;
  getDocument(): BgdCommandResponse<{ document: BgdDocument | null; ir: BgdCanonicalIR | null; revision: number }>;
  dispatchBehaviorEvent(event: string): BgdCommandResponse<{ state: string; signals: Record<string, number | boolean | string> }>;
  setRuntimeSignal(signalId: string, value: number | boolean | string): BgdCommandResponse<{ state: string; signals: Record<string, number | boolean | string> }>;
  getRuntimeState(): BgdCommandResponse<{ state: string; signals: Record<string, number | boolean | string>; elapsedSec: number } | null>;
  applyPatch(patch: import('@bgd/core').BgdPatchRequest): BgdCommandResponse<BgdViewerSnapshot>;
  dispose(): void;
}

export interface BgdViewerProps {
  /** Initial or controlled BGD document (validated strictly on entry) */
  document: unknown;
  /** Compact embedded mode hides secondary chrome */
  mode?: BgdViewerMode;
  /** Blocks mutations at the command contract level */
  readOnly?: boolean;
  /** Allows host `loadDocument` even when `readOnly` is true */
  allowLoadInReadOnly?: boolean;
  /** Selected type ID */
  typeId?: string | null;
  /** Initial/controlled parameter overrides */
  overrides?: Record<string, number | boolean>;
  /** Representation level (default, coarse, detailed) */
  representation?: BgdRepresentationName | 'default';
  /** Whether the inspector sidebar is shown */
  showInspector?: boolean;
  /** Optional revision counter managed by parent (e.g. Playground) */
  externalRevision?: number;
  /** Optional diagnostic stale-preview flag managed by parent draft state */
  externalStalePreview?: boolean;
  /** Optional extra diagnostics from external editor draft */
  externalDiagnostics?: BgdDiagnostic[];
  /** Optional resolved definitions map for referenced BGD 0.4.0 assemblies */
  assemblyDefinitions?: Record<string, import('@bgd/core').ResolvedAssemblyEntry>;
  /** Optional assembly resolution completeness status */
  assemblyStatus?: 'complete' | 'incomplete';
  /** Optional deterministic fixed timestamp (sec) for reproducible comparison captures */
  deterministicTimeSec?: number;
  /** Optional synchronized orbit camera state (scale-independent direction + distRatio) */
  syncedCamera?: import('./viewport/BgdViewport3D').SyncedOrbitCamera | null;
  /** Callback emitted when the user orbits/zooms this viewport */
  onCameraChange?: (camera: import('./viewport/BgdViewport3D').SyncedOrbitCamera) => void;
  /** Optional external behavior state patch to synchronize compare viewports */
  externalBehaviorScenario?: string | null;
  /** Currently highlighted output/node ID */
  selectedOutputId?: string | null;
  /** Callback when user selects an output mesh in viewport or inspector */
  onSelectOutput?: (outputId: string | null) => void;
  /** Callback when user clicks a diagnostic entry */
  onSelectDiagnostic?: (diagnostic: BgdDiagnostic) => void;
  /** Optional theme overrides */
  theme?: BgdViewerThemeTokens;
  /** Event emitter for host integration */
  onEvent?: (event: BgdViewerEvent) => void;
}
