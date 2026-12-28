import React, { Suspense } from 'react';
import { defaultFileCatalogRepo } from '@/lib/catalog-repo/file-catalog-repository';
import { BgdEmbedClient } from '@/components/bgd/BgdEmbedClient';

export const dynamic = 'force-dynamic';

export default async function EmbedPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  const params = await searchParams;
  const targetId = params.id ?? 'duct-damper-body';
  const loaded = await defaultFileCatalogRepo.getDocument(targetId);
  const initialDoc = loaded?.document ?? null;

  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-slate-50 text-xs text-slate-500">
          Загрузка BGD Embed…
        </div>
      }
    >
      <BgdEmbedClient initialDoc={initialDoc} />
    </Suspense>
  );
}
