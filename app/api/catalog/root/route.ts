import { NextResponse } from 'next/server';
import { defaultFileCatalogRepo } from '@/lib/catalog-repo/file-catalog-repository';

export const dynamic = 'force-dynamic';

export async function GET() {
  const root = await defaultFileCatalogRepo.listCategories();
  return NextResponse.json(root, { headers: { 'Cache-Control': 'no-store' } });
}
