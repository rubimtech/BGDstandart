import type {
  BgdAssetRefDef,
  BgdDiagnostic,
  BgdDocument,
  BgdProvenanceDef,
  DataProvenanceKind,
} from '@bgd/core';

/**
 * Formal Importer SDK contract (Stage 02.5).
 * Pipeline:
 *   source -> extraction -> normalized geometry + provenance
 *          -> BGD draft -> AI enrichment patch -> validation -> published revision
 *
 * NOTE: Real bilateral FreeCAD / CadQuery / Revit importers execute in Stages 04–05.
 */
export interface ImportedExtractionResult {
  sourceKind: 'rubim-legacy' | 'freecad-fcstd' | 'step' | 'cad-other';
  sourceId: string;
  sourceVersion?: string;
  sourceHashes: Record<string, string>;
  unitsDetected: string;
  normalizedDraft: BgdDocument;
  preservedAssets: BgdAssetRefDef[];
  losses: string[];
  diagnostics: BgdDiagnostic[];
}

export interface AiEnrichmentProposal {
  proposalId: string;
  targetObjectId: string;
  provenance: DataProvenanceKind;
  confidence: 'high' | 'medium' | 'low';
  rationale: string;
  proposedPatch: Array<{ op: 'set' | 'remove'; path: string; value?: unknown }>;
  requiresHumanReview: boolean;
}

export interface ImporterPipelineReport {
  importerId: string;
  importerVersion: string;
  sourceId: string;
  targetSchemaVersion: string;
  status: 'draft-ready' | 'needs-review' | 'blocked' | 'failed';
  provenance: BgdProvenanceDef;
  losses: string[];
  diagnostics: BgdDiagnostic[];
}

export interface BgdImporter<TSourceInput> {
  readonly id: string;
  readonly version: string;
  readonly sourceKind: ImportedExtractionResult['sourceKind'];
  readonly supportedExtensions: readonly string[];
  extract(input: TSourceInput): Promise<ImportedExtractionResult>;
}
