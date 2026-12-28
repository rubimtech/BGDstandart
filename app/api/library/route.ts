import { NextRequest, NextResponse } from 'next/server';
import { scanComponentLibrary } from '@/lib/library-scanner';
import {
  getDb,
  persistComponentToDiskFolder,
  readLibraryFromDb,
  safeParseGeometry3D,
  upsertComponentRow,
} from '@/lib/library-db';
import { extractConnectorsFromSvg } from '@/lib/connectors-utils';
import { parseCategoryPath } from '@/lib/category-profiles';
import type { ComponentConnector, ComponentMeta, LibraryComponent } from '@/lib/library-types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: NextRequest) {
  try {
    const result = await scanComponentLibrary();
    const clientFingerprint = req.nextUrl.searchParams.get('fingerprint');

    if (clientFingerprint && clientFingerprint === result.fingerprint) {
      return NextResponse.json({
        unchanged: true,
        fingerprint: result.fingerprint,
      });
    }

    return NextResponse.json({
      unchanged: false,
      ...result,
    });
  } catch (err) {
    console.error('Ошибка чтения библиотеки из SQLite:', err);
    return NextResponse.json(
      { error: 'Не удалось прочитать библиотеку (library.db / каталог /library)' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const categoryPath = parseCategoryPath(
      typeof body.category === 'string' ? body.category : '',
      ''
    ).filter(Boolean);
    const code = String(body.code || '')
      .trim()
      .replace(/[/\\]+/g, '_')
      .replace(/\.{2,}/g, '_');
    const svgContent = typeof body.svgContent === 'string' ? body.svgContent : '';
    const ugoSvgContent = typeof body.ugoSvgContent === 'string' ? body.ugoSvgContent : '';
    const code3dContent = typeof body.code3dContent === 'string' ? body.code3dContent : '';
    const geometry3dContent =
      typeof body.geometry3dContent === 'string'
        ? body.geometry3dContent
        : body.geometry3dJson && typeof body.geometry3dJson === 'object'
        ? JSON.stringify(body.geometry3dJson, null, 2)
        : '';
    const meta: ComponentMeta =
      body.meta && typeof body.meta === 'object' ? (body.meta as ComponentMeta) : { title: code };

    if (
      categoryPath.length === 0 ||
      !code ||
      (!svgContent.trim() && !ugoSvgContent.trim() && !geometry3dContent.trim())
    ) {
      return NextResponse.json(
        {
          error:
            'Укажите категорию, код компонента и хотя бы одно представление (2d.svg, ugo.svg или 3d.json)',
        },
        { status: 400 }
      );
    }

    const geometry3dJson = geometry3dContent.trim()
      ? safeParseGeometry3D(geometry3dContent)
      : null;

    if (geometry3dContent.trim() && !geometry3dJson) {
      return NextResponse.json(
        { error: 'Некорректный формат 3d.json (ожидается JSON с полем nodes[])' },
        { status: 400 }
      );
    }

    const id = `${categoryPath.join('/')}/${code}`;
    const connectors: ComponentConnector[] = Array.isArray(body.connectors)
      ? body.connectors
      : svgContent.trim()
      ? extractConnectorsFromSvg(svgContent, meta.dimensionsMm)
      : [];

    const comp: LibraryComponent = {
      id,
      code,
      categoryPath,
      relativePath: `library/${categoryPath.join('/')}/${code}`,
      files: [],
      has2d: Boolean(svgContent.trim()),
      hasUgo: Boolean(ugoSvgContent.trim()),
      has3d: Boolean(code3dContent.trim() || geometry3dJson || svgContent.trim()),
      has3dJson: Boolean(geometry3dJson),
      hasConnectors: connectors.length > 0,
      svgContent: svgContent.trim() ? svgContent : null,
      ugoSvgContent: ugoSvgContent.trim() ? ugoSvgContent : null,
      code3dContent: code3dContent.trim() ? code3dContent : null,
      geometry3dContent: geometry3dContent.trim() ? geometry3dContent : null,
      geometry3dJson,
      connectors,
      meta,
    };

    const db = getDb();
    upsertComponentRow(db, comp, null);
    await persistComponentToDiskFolder(comp);

    const updated = readLibraryFromDb();
    return NextResponse.json({ ok: true, id, library: updated });
  } catch (err) {
    console.error('Ошибка добавления компонента:', err);
    return NextResponse.json(
      { error: 'Не удалось сохранить компонент в library.db и каталог' },
      { status: 500 }
    );
  }
}
