import JSZip from 'jszip';
import type { Geometry3DSpec, LibraryComponent } from './library-types';
import { createDefault3DJsonFromDimensions } from './geometry3d-builder';
import { buildRevitSharedParametersTxt } from './revit-shared-params';
import {
  REVIT_MIN_CURVE_MM,
  simplifyPointsForRevit,
  sanitizeGeometry3DForRevit,
  type RevitSanitizationReport,
} from './revit-geometry-sanitizer';
import {
  extractRevitDetail2DFromSvg,
  type RevitDetail2DCurvesSpec,
} from './svg-detail-extractor';
import { generateArchicadGdlBundle } from './archicad-gdl-generator';
import { generateRevitFamilyBlueprint } from './revit-family-generator';

export {
  REVIT_MIN_CURVE_MM,
  simplifyPointsForRevit,
  sanitizeGeometry3DForRevit,
  extractRevitDetail2DFromSvg,
  type RevitSanitizationReport,
  type RevitDetail2DCurvesSpec,
};

function addComponentFilesToZipFolder(
  folder: JSZip,
  comp: LibraryComponent,
  minCurveMm = REVIT_MIN_CURVE_MM
): { report: RevitSanitizationReport; fileEntries: Record<string, string> } {
  const dims = comp.meta?.dimensionsMm ?? { width: 36, height: 85, depth: 67.5 };
  const raw3d: Geometry3DSpec =
    comp.geometry3dJson ??
    createDefault3DJsonFromDimensions(comp.code, dims, comp.meta?.title, comp.meta?.manufacturer);

  const sanitized3d = sanitizeGeometry3DForRevit(raw3d, minCurveMm);
  const detail2d = extractRevitDetail2DFromSvg(comp.svgContent, dims.width, dims.height, minCurveMm);
  const detailUgo = extractRevitDetail2DFromSvg(comp.ugoSvgContent, 32, 32, minCurveMm);
  const archicadBundle = generateArchicadGdlBundle(comp, raw3d, comp.connectors ?? []);
  const revitBlueprint = generateRevitFamilyBlueprint(comp, raw3d, comp.connectors ?? []);
  const safeCode = comp.code.replace(/[^a-zA-Z0-9_.-]/g, '_');

  folder.file('meta.json', JSON.stringify(comp.meta ?? {}, null, 2));
  folder.file('connectors.json', JSON.stringify(comp.connectors ?? [], null, 2));
  folder.file('3d.json', JSON.stringify(raw3d, null, 2));
  folder.file('revit/3d.revit.json', JSON.stringify(sanitized3d.spec, null, 2));
  folder.file(`revit/${safeCode}_FamilyBuilder.cs`, revitBlueprint.csharpCode);
  folder.file(`archicad/${safeCode}.gdl`, archicadBundle.combinedGdl);
  folder.file(`archicad/${safeCode}.xml`, archicadBundle.lpXml);

  const fileEntries: Record<string, string> = {
    meta: 'meta.json',
    connectors: 'connectors.json',
    geometry3dRaw: '3d.json',
    geometry3dRevit: 'revit/3d.revit.json',
    revitFamilyBuilderCs: `revit/${safeCode}_FamilyBuilder.cs`,
    archicadGdl: `archicad/${safeCode}.gdl`,
    archicadLpXml: `archicad/${safeCode}.xml`,
  };

  if (comp.code3dContent) {
    folder.file('3d.js', comp.code3dContent);
    fileEntries.code3dJs = '3d.js';
  }
  if (comp.svgContent) {
    folder.file('2d.svg', comp.svgContent);
    fileEntries.svg2d = '2d.svg';
  }
  if (comp.ugoSvgContent) {
    folder.file('ugo.svg', comp.ugoSvgContent);
    fileEntries.svgUgo = 'ugo.svg';
  }
  if (detail2d) {
    folder.file('revit/2d.detail.json', JSON.stringify(detail2d, null, 2));
    fileEntries.detail2dRevit = 'revit/2d.detail.json';
  }
  if (detailUgo) {
    folder.file('revit/ugo.detail.json', JSON.stringify(detailUgo, null, 2));
    fileEntries.detailUgoRevit = 'revit/ugo.detail.json';
  }

  return { report: sanitized3d.report, fileEntries };
}

export async function buildSingleComponentRubimArchive(comp: LibraryComponent): Promise<Buffer> {
  const zip = new JSZip();
  const { report, fileEntries } = addComponentFilesToZipFolder(zip, comp, REVIT_MIN_CURVE_MM);

  const manifest = {
    format: 'rubim-bim-package',
    packageKind: 'single-component',
    version: 2,
    exportedAt: new Date().toISOString(),
    sourceDatabase: 'library.db',
    supportedTargets: ['revit', 'archicad'],
    revitMinCurveLengthMm: REVIT_MIN_CURVE_MM,
    component: {
      id: comp.id,
      code: comp.code,
      categoryPath: comp.categoryPath,
      domain: comp.meta?.domain ?? 'electrical',
      dimensionsMm: comp.meta?.dimensionsMm ?? { width: 36, height: 85, depth: 67.5 },
    },
    files: {
      ...fileEntries,
      sharedParametersRevit: 'revit/RuBIM_SharedParameters.txt',
    },
    revitSanitization: report,
  };

  zip.file('revit/RuBIM_SharedParameters.txt', buildRevitSharedParametersTxt([comp]));
  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}

export async function buildFullLibraryRubimArchive(components: LibraryComponent[]): Promise<Buffer> {
  const zip = new JSZip();
  const items: Array<{
    id: string;
    code: string;
    categoryPath: string[];
    folder: string;
    revitSanitization: RevitSanitizationReport;
  }> = [];

  for (const comp of components) {
    const safeFolder = `components/${comp.categoryPath.join('/')}/${comp.code}`.replace(/\/+/g, '/');
    const sub = zip.folder(safeFolder);
    if (!sub) continue;
    const { report } = addComponentFilesToZipFolder(sub, comp, REVIT_MIN_CURVE_MM);
    items.push({
      id: comp.id,
      code: comp.code,
      categoryPath: comp.categoryPath,
      folder: safeFolder,
      revitSanitization: report,
    });
  }

  const manifest = {
    format: 'rubim-bim-package',
    packageKind: 'library-bundle',
    version: 2,
    exportedAt: new Date().toISOString(),
    sourceDatabase: 'library.db',
    supportedTargets: ['revit', 'archicad'],
    revitMinCurveLengthMm: REVIT_MIN_CURVE_MM,
    sharedParametersFile: 'revit/RuBIM_SharedParameters.txt',
    totalComponents: items.length,
    components: items,
  };

  zip.file('revit/RuBIM_SharedParameters.txt', buildRevitSharedParametersTxt(components));
  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}
