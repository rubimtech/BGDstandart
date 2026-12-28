import React, { Suspense } from 'react';
import { loadCatalogItemById, loadBgdCatalog } from '@/lib/catalog-data';
import { BgdEmbedClient } from '@/components/bgd/BgdEmbedClient';

export const dynamic = 'force-dynamic';

export default async function EmbedPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  const params = await searchParams;
  const requested = params.id ? loadCatalogItemById(params.id) : null;
  const fallback = loadBgdCatalog().items[0] ?? null;
  const initialDoc = requested?.document ?? fallback?.document ?? null;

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
