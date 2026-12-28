import fs from 'node:fs';
import { NextRequest, NextResponse } from 'next/server';
import { defaultFileCatalogRepo } from '@/lib/catalog-repo/file-catalog-repository';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string; assetId: string }> }
) {
  const { id, assetId } = await context.params;
  const resolved = defaultFileCatalogRepo.resolveAssetSafe(id, assetId);
  if (!resolved.ok) {
    return NextResponse.json(
      { code: resolved.code, error: resolved.message },
      { status: resolved.status }
    );
  }
  const bytes = fs.readFileSync(resolved.absPath);
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      'Content-Type': resolved.mime,
      'X-BGD-SHA256': resolved.sha256,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cache-Control': 'no-store',
    },
  });
}
