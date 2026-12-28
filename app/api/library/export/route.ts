import { NextRequest, NextResponse } from 'next/server';
import { scanComponentLibrary } from '@/lib/library-scanner';
import {
  exportDatabaseBuffer,
  exportLibraryAsJson,
  exportSingleComponentAsJson,
  readLibraryFromDb,
} from '@/lib/library-db';
import {
  buildFullLibraryRubimArchive,
  buildSingleComponentRubimArchive,
} from '@/lib/rubim-package';
import { buildRevitSharedParametersTxt } from '@/lib/revit-shared-params';
import { generateArchicadGdlBundle } from '@/lib/archicad-gdl-generator';
import { generateRevitFamilyBlueprint } from '@/lib/revit-family-generator';
import {
  applyFrameConfigToComponent,
  parseFrameStateFromSearchParams,
} from '@/lib/parametric-frame';
import {
  applyFloorBoxConfigToComponent,
  parseFloorBoxStateFromSearchParams,
} from '@/lib/parametric-floor-box';
import {
  applyLightingConfigToComponent,
  parseLightingStateFromSearchParams,
} from '@/lib/parametric-lighting';
import {
  applySlotDiffuserConfigToComponent,
  parseSlotDiffuserStateFromSearchParams,
} from '@/lib/parametric-ventilation';
import {
  applyStoutAngleValveConfigToComponent,
  parseAngleValveStateFromSearchParams,
} from '@/lib/parametric-angle-valve';
import {
  applyWaterOutletConfigToComponent,
  parseWaterOutletStateFromSearchParams,
} from '@/lib/parametric-water-outlet';
import {
  applyManifoldConfigToComponent,
  parseManifoldStateFromSearchParams,
} from '@/lib/parametric-manifold';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: NextRequest) {
  try {
    await scanComponentLibrary();
    const format = req.nextUrl.searchParams.get('format') || 'json';
    const id = req.nextUrl.searchParams.get('id') || '';

    if (format === 'gdl' || format === 'gdl-xml' || format === 'revit-cs') {
      if (!id) {
        return NextResponse.json({ error: `Параметр id обязателен для format=${format}` }, { status: 400 });
      }
      const lib = readLibraryFromDb();
      const rawComp = lib.components.find((c) => c.id === id || c.code === id);
      if (!rawComp) {
        return NextResponse.json({ error: 'Компонент не найден в library.db' }, { status: 404 });
      }
      const parsedAngleValve =
        rawComp.meta.parametricSpec?.kind === 'angle_ball_valve_union'
          ? parseAngleValveStateFromSearchParams(req.nextUrl.searchParams, rawComp.meta.parametricSpec)
          : null;
      const parsedWaterOutlet = rawComp.meta.parametricWaterOutletSpec
        ? parseWaterOutletStateFromSearchParams(
            req.nextUrl.searchParams,
            rawComp.meta.parametricWaterOutletSpec
          )
        : null;
      const parsedManifold = rawComp.meta.parametricManifoldSpec
        ? parseManifoldStateFromSearchParams(
            req.nextUrl.searchParams,
            rawComp.meta.parametricManifoldSpec
          )
        : null;
      const comp = parsedAngleValve
        ? applyStoutAngleValveConfigToComponent(rawComp, parsedAngleValve)
        : parsedWaterOutlet
        ? applyWaterOutletConfigToComponent(rawComp, parsedWaterOutlet)
        : parsedManifold
        ? applyManifoldConfigToComponent(rawComp, parsedManifold)
        : rawComp;
      const safeName = comp.code.replace(/[^a-zA-Z0-9_.-]/g, '_');

      if (format === 'revit-cs') {
        const bp = generateRevitFamilyBlueprint(comp);
        return new NextResponse(bp.csharpCode, {
          status: 200,
          headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Content-Disposition': `attachment; filename="${safeName}_FamilyBuilder.cs"`,
            'Cache-Control': 'no-store',
          },
        });
      }

      const gdl = generateArchicadGdlBundle(comp);
      const isXml = format === 'gdl-xml';
      return new NextResponse(isXml ? gdl.lpXml : gdl.combinedGdl, {
        status: 200,
        headers: {
          'Content-Type': isXml ? 'application/xml; charset=utf-8' : 'text/plain; charset=utf-8',
          'Content-Disposition': `attachment; filename="${safeName}.${isXml ? 'xml' : 'gdl'}"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    if (format === 'shared-params') {
      const lib = readLibraryFromDb();
      const targetComps = id
        ? lib.components.filter((c) => c.id === id || c.code === id)
        : lib.components;
      const txt = buildRevitSharedParametersTxt(targetComps);
      return new NextResponse(txt, {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Content-Disposition': 'attachment; filename="RuBIM_SharedParameters.txt"',
          'Cache-Control': 'no-store',
        },
      });
    }

    if (format === 'db') {
      const buf = exportDatabaseBuffer();
      return new NextResponse(new Uint8Array(buf), {
        status: 200,
        headers: {
          'Content-Type': 'application/x-sqlite3',
          'Content-Disposition': 'attachment; filename="library.db"',
          'Content-Length': String(buf.length),
          'Cache-Control': 'no-store',
        },
      });
    }

    if (format === 'rubim') {
      if (!id) {
        return NextResponse.json({ error: 'Параметр id обязателен для format=rubim' }, { status: 400 });
      }
      const lib = readLibraryFromDb();
      const rawComp = lib.components.find((c) => c.id === id || c.code === id);
      if (!rawComp) {
        return NextResponse.json({ error: 'Компонент не найден в library.db' }, { status: 404 });
      }
      const parsedFrameState =
        rawComp.meta.parametricFrameSpec?.kind === 'electrical_frame_1_5'
          ? parseFrameStateFromSearchParams(req.nextUrl.searchParams, rawComp.meta.parametricFrameSpec)
          : null;
      const parsedFloorBoxState =
        rawComp.meta.parametricFloorBoxSpec?.kind === 'floor_popup_box'
          ? parseFloorBoxStateFromSearchParams(
              req.nextUrl.searchParams,
              rawComp.meta.parametricFloorBoxSpec
            )
          : null;
      const parsedLightingState = rawComp.meta.parametricLightingSpec
        ? parseLightingStateFromSearchParams(
            req.nextUrl.searchParams,
            rawComp.meta.parametricLightingSpec
          )
        : null;
      const parsedVentState = rawComp.meta.parametricSlotDiffuserSpec
        ? parseSlotDiffuserStateFromSearchParams(
            req.nextUrl.searchParams,
            rawComp.meta.parametricSlotDiffuserSpec
          )
        : null;
      const parsedAngleValve =
        rawComp.meta.parametricSpec?.kind === 'angle_ball_valve_union'
          ? parseAngleValveStateFromSearchParams(req.nextUrl.searchParams, rawComp.meta.parametricSpec)
          : null;
      const parsedWaterOutlet = rawComp.meta.parametricWaterOutletSpec
        ? parseWaterOutletStateFromSearchParams(
            req.nextUrl.searchParams,
            rawComp.meta.parametricWaterOutletSpec
          )
        : null;
      const parsedManifold = rawComp.meta.parametricManifoldSpec
        ? parseManifoldStateFromSearchParams(
            req.nextUrl.searchParams,
            rawComp.meta.parametricManifoldSpec
          )
        : null;
      const comp = parsedAngleValve
        ? applyStoutAngleValveConfigToComponent(rawComp, parsedAngleValve)
        : parsedWaterOutlet
        ? applyWaterOutletConfigToComponent(rawComp, parsedWaterOutlet)
        : parsedManifold
        ? applyManifoldConfigToComponent(rawComp, parsedManifold)
        : parsedFrameState
        ? applyFrameConfigToComponent(rawComp, parsedFrameState)
        : parsedFloorBoxState
        ? applyFloorBoxConfigToComponent(rawComp, parsedFloorBoxState)
        : parsedLightingState
        ? applyLightingConfigToComponent(rawComp, parsedLightingState)
        : parsedVentState
        ? applySlotDiffuserConfigToComponent(rawComp, parsedVentState)
        : rawComp;
      const zipBuf = await buildSingleComponentRubimArchive(comp);
      const safeName = comp.code.replace(/[^a-zA-Z0-9_.-]/g, '_');
      return new NextResponse(new Uint8Array(zipBuf), {
        status: 200,
        headers: {
          'Content-Type': 'application/vnd.rubim.package+zip',
          'Content-Disposition': `attachment; filename="${safeName}.rubim"`,
          'Content-Length': String(zipBuf.length),
          'Cache-Control': 'no-store',
        },
      });
    }

    if (format === 'rubim-all') {
      const lib = readLibraryFromDb();
      const zipBuf = await buildFullLibraryRubimArchive(lib.components);
      return new NextResponse(new Uint8Array(zipBuf), {
        status: 200,
        headers: {
          'Content-Type': 'application/vnd.rubim.package+zip',
          'Content-Disposition': 'attachment; filename="rubim-library.rubim"',
          'Content-Length': String(zipBuf.length),
          'Cache-Control': 'no-store',
        },
      });
    }

    if (format === 'component') {
      if (!id) {
        return NextResponse.json({ error: 'Параметр id обязателен для format=component' }, { status: 400 });
      }
      const single = exportSingleComponentAsJson(id);
      if (!single) {
        return NextResponse.json({ error: 'Компонент не найден в library.db' }, { status: 404 });
      }
      const safeName = single.code.replace(/[^a-zA-Z0-9_.-]/g, '_');
      const bodyStr = JSON.stringify(single, null, 2);
      return new NextResponse(bodyStr, {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="${safeName}.component.json"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    const bundle = exportLibraryAsJson();
    const bodyStr = JSON.stringify(bundle, null, 2);
    return new NextResponse(bodyStr, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': 'attachment; filename="rubim-library.json"',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('Ошибка экспорта библиотеки:', err);
    return NextResponse.json(
      { error: 'Не удалось выполнить экспорт библиотеки' },
      { status: 500 }
    );
  }
}
