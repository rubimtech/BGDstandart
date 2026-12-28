import fs from 'node:fs';
import { NextRequest, NextResponse } from 'next/server';
import { defaultFileCatalogRepo } from '@/lib/catalog-repo/file-catalog-repository';

export const dynamic = 'force-dynamic';

const SAFE_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,120}$/;

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string; assetId: string }> }
) {
  const { id, assetId } = await context.params;
  if (!id || !SAFE_ID_RE.test(id) || !assetId || !SAFE_ID_RE.test(assetId)) {
    return NextResponse.json({ error: 'Invalid asset identifier' }, { status: 400 });
  }
  const resolved = defaultFileCatalogRepo.resolveAssetPathSync(id, assetId);
  if (!resolved) {
    return NextResponse.json({ error: 'Asset not found' }, { status: 404 });
  }
  const bytes = fs.readFileSync(resolved.absPath);
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      'Content-Type': resolved.mime,
      'X-BGD-SHA256': resolved.sha256,
      'Cache-Control': 'no-store',
    },
  });
}
