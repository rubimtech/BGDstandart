import { NextRequest, NextResponse } from 'next/server';
import { scanComponentLibrary } from '@/lib/library-scanner';
import {
  deleteSchemeFromDb,
  readSchemesFromDb,
  upsertSchemeInDb,
} from '@/lib/library-db';
import type { SchemeRecord } from '@/lib/scheme-types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try {
    await scanComponentLibrary();
    const schemes = readSchemesFromDb();
    return NextResponse.json({ schemes });
  } catch (err) {
    console.error('Ошибка чтения схем из library.db:', err);
    return NextResponse.json(
      { error: 'Не удалось загрузить схемы из library.db' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    await scanComponentLibrary();
    const body = (await req.json()) as Partial<SchemeRecord>;
    if (!body.code?.trim() || !body.title?.trim()) {
      return NextResponse.json(
        { error: 'Укажите шифр и наименование схемы' },
        { status: 400 }
      );
    }

    const scheme: SchemeRecord = {
      id: body.id?.trim() || `SCH_${Date.now()}`,
      code: body.code.trim(),
      title: body.title.trim(),
      schemeType:
        body.schemeType === 'weak_current_structural'
          ? 'weak_current_structural'
          : 'single_line_power',
      standard: body.standard?.trim() || 'ГОСТ 2.702 / ГОСТ 21.613 (цветная)',
      voltageSystem: body.voltageSystem?.trim() || '3~ 400/230 В, TN-C-S',
      sheetNumber: body.sheetNumber?.trim() || 'Лист 1',
      designer: body.designer?.trim() || 'Инженер',
      description: body.description?.trim() || undefined,
      nodes: Array.isArray(body.nodes) ? body.nodes : [],
      edges: Array.isArray(body.edges) ? body.edges : [],
      updatedAt: new Date().toISOString(),
    };

    const schemes = upsertSchemeInDb(scheme);
    return NextResponse.json({ ok: true, id: scheme.id, schemes });
  } catch (err) {
    console.error('Ошибка сохранения схемы в library.db:', err);
    return NextResponse.json(
      { error: 'Не удалось сохранить схему в library.db' },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  return POST(req);
}

export async function DELETE(req: NextRequest) {
  try {
    await scanComponentLibrary();
    const id = req.nextUrl.searchParams.get('id') || '';
    if (!id) {
      return NextResponse.json({ error: 'Укажите id схемы' }, { status: 400 });
    }
    const schemes = deleteSchemeFromDb(id);
    return NextResponse.json({ ok: true, id, schemes });
  } catch (err) {
    console.error('Ошибка удаления схемы:', err);
    return NextResponse.json(
      { error: 'Не удалось удалить схему из library.db' },
      { status: 500 }
    );
  }
}
