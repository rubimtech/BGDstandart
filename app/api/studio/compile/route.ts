import { NextRequest, NextResponse } from 'next/server';
import type { ComponentConnector, ComponentMeta, Geometry3DSpec, LibraryComponent } from '@/lib/library-types';
import { sanitizeGeometry3DForRevit } from '@/lib/revit-geometry-sanitizer';
import { buildRevitSharedParametersTxt } from '@/lib/revit-shared-params';
import { generateArchicadGdlBundle } from '@/lib/archicad-gdl-generator';
import { generateRevitFamilyBlueprint } from '@/lib/revit-family-generator';
import { parseCategoryPath } from '@/lib/category-profiles';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      code?: string;
      category?: string;
      meta?: ComponentMeta;
      geometry3dJson?: Geometry3DSpec;
      connectors?: ComponentConnector[];
      svgContent?: string | null;
      ugoSvgContent?: string | null;
    };

    const code = String(body.code || 'RUBIM_CUSTOM').trim() || 'RUBIM_CUSTOM';
    const categoryPath = parseCategoryPath(body.category, 'Новые компоненты');
    const meta: ComponentMeta = body.meta ?? { title: code, domain: 'electrical' };
    const connectors: ComponentConnector[] = Array.isArray(body.connectors) ? body.connectors : [];
    const geometry3dJson = body.geometry3dJson ?? null;

    const tempComp: LibraryComponent = {
      id: `${categoryPath.join('/')}/${code}`,
      code,
      categoryPath,
      relativePath: `library/${categoryPath.join('/')}/${code}`,
      files: [],
      has2d: Boolean(body.svgContent),
      hasUgo: Boolean(body.ugoSvgContent),
      has3d: Boolean(geometry3dJson),
      has3dJson: Boolean(geometry3dJson),
      hasConnectors: connectors.length > 0,
      svgContent: body.svgContent ?? null,
      ugoSvgContent: body.ugoSvgContent ?? null,
      code3dContent: null,
      geometry3dContent: geometry3dJson ? JSON.stringify(geometry3dJson, null, 2) : null,
      geometry3dJson,
      connectors,
      meta,
    };

    const revitSanitized = geometry3dJson
      ? sanitizeGeometry3DForRevit(geometry3dJson)
      : null;
    const revitBlueprint = generateRevitFamilyBlueprint(tempComp, geometry3dJson, connectors);
    const revitSharedParamsTxt = buildRevitSharedParametersTxt([tempComp]);
    const archicadBundle = generateArchicadGdlBundle(tempComp, geometry3dJson, connectors);

    return NextResponse.json({
      ok: true,
      revit: {
        blueprint: revitBlueprint,
        sanitization: revitSanitized?.report ?? null,
        sanitizedSpec: revitSanitized?.spec ?? null,
        sharedParametersTxt: revitSharedParamsTxt,
      },
      archicad: archicadBundle,
    });
  } catch (err) {
    console.error('Ошибка компиляции BIM-пакета в Студии:', err);
    return NextResponse.json(
      { error: 'Не удалось скомпилировать код для Revit / Archicad' },
      { status: 500 }
    );
  }
}
