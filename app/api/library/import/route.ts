import { NextRequest, NextResponse } from 'next/server';
import { collectDiskComponentRecords, scanComponentLibrary } from '@/lib/library-scanner';
import {
  importDatabaseBufferToDb,
  importJsonBundleToDb,
  safeParseGeometry3D,
  updateComponentFilesInDbAndDisk,
} from '@/lib/library-db';
import type { ComponentConnector, ComponentMeta } from '@/lib/library-types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get('content-type') || '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('file');
      const kind = String(formData.get('kind') || 'auto').toLowerCase();
      const mode = String(formData.get('mode') || 'merge') === 'replace' ? 'replace' : 'merge';
      const componentId = String(formData.get('componentId') || '').trim();

      if (!(file instanceof File)) {
        return NextResponse.json({ error: 'Файл для импорта не передан' }, { status: 400 });
      }

      const fileNameLower = file.name.toLowerCase();
      const buf = Buffer.from(await file.arrayBuffer());

      // 1. Импорт бинарной базы SQLite (.db / .sqlite / .sqlite3)
      if (
        kind === 'db' ||
        fileNameLower.endsWith('.db') ||
        fileNameLower.endsWith('.sqlite') ||
        fileNameLower.endsWith('.sqlite3')
      ) {
        const diskRecords = await collectDiskComponentRecords();
        const library = await importDatabaseBufferToDb(buf, diskRecords);
        return NextResponse.json({
          ok: true,
          kind: 'db',
          importedCount: library.totalComponents,
          library,
        });
      }

      const text = buf.toString('utf-8');

      // 2. Обновление конкретного файла выбранного компонента (.svg / .js / 3d.json / connectors.json / meta.json)
      if (
        componentId &&
        ['2d.svg', 'ugo.svg', '3d.js', '3d.json', 'connectors.json', 'meta.json'].includes(kind)
      ) {
        await scanComponentLibrary();
        const patch: {
          svgContent?: string;
          ugoSvgContent?: string;
          code3dContent?: string;
          geometry3dContent?: string;
          meta?: ComponentMeta;
          connectors?: ComponentConnector[];
        } = {};

        if (kind === '2d.svg') patch.svgContent = text;
        else if (kind === 'ugo.svg') patch.ugoSvgContent = text;
        else if (kind === '3d.js') patch.code3dContent = text;
        else if (kind === '3d.json') {
          if (!safeParseGeometry3D(text)) {
            return NextResponse.json(
              { error: 'Некорректный 3d.json: требуется объект с массивом nodes' },
              { status: 400 }
            );
          }
          patch.geometry3dContent = text;
        } else if (kind === 'meta.json') {
          patch.meta = JSON.parse(text) as ComponentMeta;
        } else if (kind === 'connectors.json') {
          const parsed = JSON.parse(text);
          patch.connectors = Array.isArray(parsed) ? parsed : parsed?.connectors ?? [];
        }

        const library = await updateComponentFilesInDbAndDisk(componentId, patch);
        if (!library) {
          return NextResponse.json({ error: 'Компонент не найден в library.db' }, { status: 404 });
        }
        return NextResponse.json({ ok: true, kind, importedCount: 1, library });
      }

      // 3. Импорт JSON-пакета библиотеки или одного компонента (.json)
      if (kind === 'json' || fileNameLower.endsWith('.json')) {
        await scanComponentLibrary();
        const parsed = JSON.parse(text);
        const result = importJsonBundleToDb(parsed, mode);
        return NextResponse.json({
          ok: true,
          kind: 'json',
          importedCount: result.importedCount,
          library: result.library,
        });
      }

      return NextResponse.json(
        { error: 'Неподдерживаемый тип файла. Используйте .db, .sqlite или .json' },
        { status: 400 }
      );
    }

    // JSON-тело запроса напрямую
    await scanComponentLibrary();
    const body = await req.json();
    const mode = body?.mode === 'replace' ? 'replace' : 'merge';
    const payload = body?.payload ?? body;
    const result = importJsonBundleToDb(payload, mode);
    return NextResponse.json({
      ok: true,
      kind: 'json',
      importedCount: result.importedCount,
      library: result.library,
    });
  } catch (err) {
    console.error('Ошибка импорта в library.db:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Ошибка импорта данных в library.db' },
      { status: 400 }
    );
  }
}
