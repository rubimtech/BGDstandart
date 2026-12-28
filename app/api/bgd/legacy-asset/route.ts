import { NextRequest, NextResponse } from 'next/server';
import { readComponentByCodeFromDb } from '@/lib/library-db';
import { scanComponentLibrary } from '@/lib/library-scanner';

export const dynamic = 'force-dynamic';

const SAFE_COMPONENT_CODE = /^[A-Za-z0-9_-]{1,80}$/;

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code')?.trim() ?? '';
  if (!code || !SAFE_COMPONENT_CODE.test(code)) {
    return NextResponse.json(
      { error: 'Некорректный код компонента.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    let component = readComponentByCodeFromDb(code);
    if (!component) {
      const scanResult = await scanComponentLibrary();
      component = scanResult.components.find((item) => item.code === code) ?? null;
    }

    if (!component) {
      return NextResponse.json(
        { error: 'Компонент не найден в библиотеке.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json(
      { component },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[api/bgd/legacy-asset] Failed to load component:', err);
    return NextResponse.json(
      { error: 'Не удалось загрузить ресурсы компонента.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
