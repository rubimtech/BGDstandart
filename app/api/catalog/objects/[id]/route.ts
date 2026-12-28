import { NextRequest, NextResponse } from 'next/server';
import { defaultFileCatalogRepo } from '@/lib/catalog-repo/file-catalog-repository';

export const dynamic = 'force-dynamic';

const SAFE_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,120}$/;

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || !SAFE_ID_RE.test(id)) {
    return NextResponse.json({ error: 'Invalid object id' }, { status: 400 });
  }
  const revision = request.nextUrl.searchParams.get('revision')?.trim() || undefined;
  const loaded = await defaultFileCatalogRepo.getDocument(id, revision);
  if (!loaded) {
    return NextResponse.json(
      { error: `Object '${id}'${revision ? `@${revision}` : ''} not found` },
      { status: 404 }
    );
  }
  const summary = defaultFileCatalogRepo.getSummaryByIdSync(id);
  return NextResponse.json(
    { ...loaded, summary },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
