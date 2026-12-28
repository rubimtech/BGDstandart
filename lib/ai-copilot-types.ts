import type {
  ComponentConnector,
  ComponentMeta,
  Geometry3DSpec,
} from './library-types';

export type AiThinkingMode = 'fast' | 'deep';

export type AttachmentKind = 'pdf' | 'image' | 'cad' | 'svg' | 'text';

export interface ChatFileAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  kind: AttachmentKind;
  /** Base64 без префикса data:...;base64, */
  base64?: string;
  /** Текстовое содержимое (для SVG, DXF, STEP, JSON, TXT, OBJ, glTF) */
  textContent?: string;
  /** Клиентский URL превью для изображений */
  previewUrl?: string;
}

export type PickedSceneElement =
  | {
      kind: '3d_part';
      id: string;
      componentId: string;
      nodeIndex: number;
      partIndex?: number;
      name: string;
      nodeType: 'box' | 'cylinder' | 'extrudeProfile' | 'faceLabel' | 'mesh';
      materialKey?: string;
      colorHex?: string;
      sizeMm?: [number, number, number];
      positionMm?: [number, number, number];
      summary: string;
    }
  | {
      kind: '2d_element';
      id: string;
      componentId: string;
      elementIndex: number;
      tagName: string;
      svgElementId?: string;
      bboxMm: {
        x: number;
        y: number;
        width: number;
        height: number;
      };
      stroke?: string;
      fill?: string;
      textSnippet?: string;
      outerSvgSnippet: string;
      summary: string;
    }
  | {
      kind: 'connector';
      id: string;
      componentId: string;
      connectorId: string;
      label: string;
      role: string;
      connectorKind: 'electrical' | 'pipe';
      inwardOffsetMm?: number;
      pos2d: { x: number; y: number; side: string };
      pos3d: { x: number; y: number; z: number; side: string };
      summary: string;
    };

export interface McpToolDefinition {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

export interface ExternalMcpServerConfig {
  id: string;
  name: string;
  url: string;
  authHeaderName?: string;
  authToken?: string;
  enabled: boolean;
  tools: McpToolDefinition[];
  status?: 'idle' | 'connected' | 'error';
  lastError?: string;
  lastSyncedAt?: string;
  serverTitle?: string;
  protocolVersion?: string;
}

export interface AiToolInvocationTrace {
  id: string;
  toolName: string;
  source: 'rubim' | 'external_mcp' | 'cad';
  serverName?: string;
  status: 'ok' | 'error';
  summary: string;
}

export interface AiComponentDraft {
  draftId: string;
  action: 'create_new' | 'patch_current';
  targetComponentId?: string;
  code: string;
  category: string;
  meta: ComponentMeta;
  geometry3dJson?: Geometry3DSpec | null;
  svgContent?: string | null;
  ugoSvgContent?: string | null;
  connectors: ComponentConnector[];
  changeSummary: string;
  qaSummary?: {
    status: 'pass' | 'warn' | 'fail';
    passCount: number;
    totalChecks: number;
    revitIssues: number;
    notes: string[];
  };
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  attachments?: Array<{
    id: string;
    name: string;
    kind: AttachmentKind;
    mimeType: string;
    sizeBytes: number;
  }>;
  pickedElements?: PickedSceneElement[];
  toolTraces?: AiToolInvocationTrace[];
  draft?: AiComponentDraft | null;
  error?: string;
  createdAt: string;
}
