import { NextRequest, NextResponse } from 'next/server';
import { scanComponentLibrary } from '@/lib/library-scanner';
import { getRevitSyncLogs } from '@/lib/library-db';
import {
  syncRevitItemsToLibrary,
  type RevitReverseSyncItem,
} from '@/lib/revit-reverse-sync';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  try {
    await scanComponentLibrary();
    const limitParam = Number(req.nextUrl.searchParams.get('limit') || '20');
    const logs = getRevitSyncLogs(Number.isFinite(limitParam) ? limitParam : 20);

    return NextResponse.json({
      ok: true,
      endpoint: '/api/library/sync-from-revit',
      method: 'POST',
      description:
        'Обратная синхронизация из Autodesk Revit (.rfa / .rvt) в библиотеку RuBIM (SQLite library.db + /library/<Категория>/<CODE>/).',
      supportedGeometryPolicies: ['auto', 'flex_dimensions', 'replace_geometry'],
      coordinateSystem: 'din_center_x_back_y_center_z (mm)',
      logs,
    });
  } catch (err) {
    console.error('Ошибка GET /api/library/sync-from-revit:', err);
    return NextResponse.json(
      { error: 'Не удалось получить журнал синхронизации Revit' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    await scanComponentLibrary();
    const body = (await req.json()) as {
      items?: RevitReverseSyncItem[];
    } & Partial<RevitReverseSyncItem>;

    let items: RevitReverseSyncItem[] = [];
    if (Array.isArray(body?.items)) {
      items = body.items;
    } else if (body && typeof body.code === 'string') {
      items = [body as RevitReverseSyncItem];
    } else {
      return NextResponse.json(
        {
          error:
            'Некорректный формат тела запроса. Ожидается { items: [...] } или объект семейства с полем code.',
        },
        { status: 400 }
      );
    }

    const result = await syncRevitItemsToLibrary(items);
    const logs = getRevitSyncLogs(20);

    return NextResponse.json({
      ...result,
      logs,
    });
  } catch (err) {
    console.error('Ошибка POST /api/library/sync-from-revit:', err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Ошибка обратной синхронизации из Revit',
      },
      { status: 400 }
    );
  }
}
