import { NextRequest, NextResponse } from 'next/server';
import { scanComponentLibrary } from '@/lib/library-scanner';
import { updateConnectorsInDbAndDisk } from '@/lib/library-db';
import type { ComponentConnector } from '@/lib/library-types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const componentId = String(body.componentId || '').trim();
    const connectors = Array.isArray(body.connectors)
      ? (body.connectors as ComponentConnector[])
      : null;

    if (!componentId || !connectors) {
      return NextResponse.json(
        { error: 'Укажите componentId и массив connectors' },
        { status: 400 }
      );
    }

    // Гарантируем, что БД синхронизирована
    await scanComponentLibrary();

    const updatedLibrary = await updateConnectorsInDbAndDisk(componentId, connectors);
    if (!updatedLibrary) {
      return NextResponse.json(
        { error: `Компонент "${componentId}" не найден в library.db` },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      id: componentId,
      library: updatedLibrary,
    });
  } catch (err) {
    console.error('Ошибка сохранения коннекторов в library.db:', err);
    return NextResponse.json(
      { error: 'Не удалось сохранить коннекторы в library.db' },
      { status: 500 }
    );
  }
}
