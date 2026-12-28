import { NextRequest, NextResponse } from 'next/server';
import type { ComponentMeta } from '@/lib/library-types';
import { convertThreeJsModelTo3DJson } from '@/lib/threejs-to-3djson';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      code?: string;
      meta?: ComponentMeta;
      code3dContent?: string;
      minCurveMm?: number;
    };

    const code3dContent = typeof body.code3dContent === 'string' ? body.code3dContent.trim() : '';
    if (!code3dContent) {
      return NextResponse.json(
        { error: 'Не передан исходный код Three.js (3d.js) для конвертации.' },
        { status: 400 }
      );
    }

    const code = String(body.code || 'RUBIM_COMPONENT').trim() || 'RUBIM_COMPONENT';
    const result = convertThreeJsModelTo3DJson(code3dContent, {
      code,
      meta: body.meta,
      minCurveMm:
        typeof body.minCurveMm === 'number' && body.minCurveMm >= 0.5 ? body.minCurveMm : undefined,
    });

    return NextResponse.json({
      ok: true,
      spec: result.spec,
      stats: result.stats,
    });
  } catch (err) {
    console.error('Ошибка генерации 3d.json из оригинального 3d.js:', err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Не удалось преобразовать оригинальную 3D-модель 3d.js в декларативный 3d.json',
      },
      { status: 500 }
    );
  }
}
