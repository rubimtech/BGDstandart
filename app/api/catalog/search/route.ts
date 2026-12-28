import { NextRequest, NextResponse } from 'next/server';
import { defaultFileCatalogRepo } from '@/lib/catalog-repo/file-catalog-repository';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get('q') ?? '').trim();
  const limitRaw = Number(request.nextUrl.searchParams.get('limit') ?? '30');
  const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(100, Math.floor(limitRaw))) : 30;
  if (!q) {
    return NextResponse.json({ items: [] }, { headers: { 'Cache-Control': 'no-store' } });
  }
  const items = await defaultFileCatalogRepo.searchMetadata(q, { limit });
  return NextResponse.json({ items, query: q }, { headers: { 'Cache-Control': 'no-store' } });
}
