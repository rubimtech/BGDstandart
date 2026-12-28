import { NextRequest, NextResponse } from 'next/server';
import { defaultFileCatalogRepo } from '@/lib/catalog-repo/file-catalog-repository';

export const dynamic = 'force-dynamic';

const SAFE_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,120}$/;

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ categoryId: string }> }
) {
  const { categoryId } = await context.params;
  if (!categoryId || !SAFE_ID_RE.test(categoryId)) {
    return NextResponse.json({ error: 'Invalid categoryId' }, { status: 400 });
  }
  const offsetRaw = Number(request.nextUrl.searchParams.get('offset') ?? '0');
  const limitRaw = request.nextUrl.searchParams.get('limit');
  const offset = Number.isFinite(offsetRaw) && offsetRaw >= 0 ? Math.floor(offsetRaw) : 0;
  const limit =
    limitRaw && Number.isFinite(Number(limitRaw)) ? Math.max(1, Math.min(500, Math.floor(Number(limitRaw)))) : undefined;

  const branch = await defaultFileCatalogRepo.listChildren(categoryId, { offset, limit });
  if (branch.total === 0) {
    return NextResponse.json({ error: 'Category not found' }, { status: 404 });
  }
  return NextResponse.json(branch, { headers: { 'Cache-Control': 'no-store' } });
}
