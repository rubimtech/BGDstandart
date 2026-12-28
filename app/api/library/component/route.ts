import { NextRequest, NextResponse } from 'next/server';
import { scanComponentLibrary } from '@/lib/library-scanner';
import {
  deleteComponentFromDb,
  safeParseGeometry3D,
  updateComponentFilesInDbAndDisk,
} from '@/lib/library-db';
import type { ComponentConnector, ComponentMeta } from '@/lib/library-types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function PUT(req: NextRequest) {
  try {
    await scanComponentLibrary();
    const body = await req.json();
    const componentId = String(body.componentId || '').trim();
    if (!componentId) {
      return NextResponse.json({ error: 'Укажите componentId' }, { status: 400 });
    }

    if (typeof body.geometry3dContent === 'string' && body.geometry3dContent.trim()) {
      if (!safeParseGeometry3D(body.geometry3dContent)) {
        return NextResponse.json(
          { error: 'Некорректный JSON в 3d.json: требуется объект с массивом nodes' },
          { status: 400 }
        );
      }
    }

    const updated = await updateComponentFilesInDbAndDisk(componentId, {
      svgContent: typeof body.svgContent === 'string' ? body.svgContent : undefined,
      ugoSvgContent: typeof body.ugoSvgContent === 'string' ? body.ugoSvgContent : undefined,
      code3dContent: typeof body.code3dContent === 'string' ? body.code3dContent : undefined,
      geometry3dContent:
        typeof body.geometry3dContent === 'string' ? body.geometry3dContent : undefined,
      meta: body.meta && typeof body.meta === 'object' ? (body.meta as ComponentMeta) : undefined,
      connectors: Array.isArray(body.connectors)
        ? (body.connectors as ComponentConnector[])
        : undefined,
    });

    if (!updated) {
      return NextResponse.json({ error: 'Компонент не найден в library.db' }, { status: 404 });
    }

    return NextResponse.json({ ok: true, id: componentId, library: updated });
  } catch (err) {
    console.error('Ошибка обновления компонента:', err);
    return NextResponse.json(
      { error: 'Не удалось обновить файлы компонента в library.db' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await scanComponentLibrary();
    const id = req.nextUrl.searchParams.get('id') || '';
    if (!id) {
      return NextResponse.json({ error: 'Укажите id компонента' }, { status: 400 });
    }
    const updated = deleteComponentFromDb(id);
    return NextResponse.json({ ok: true, id, library: updated });
  } catch (err) {
    console.error('Ошибка удаления компонента из library.db:', err);
    return NextResponse.json(
      { error: 'Не удалось удалить компонент из library.db' },
      { status: 500 }
    );
  }
}
