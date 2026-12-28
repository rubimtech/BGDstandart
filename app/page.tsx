import React, { Suspense } from 'react';
import { readRootCategoryMetaSync } from '@/lib/catalog-repo/file-catalog-repository';
import { BgdCatalogViewer } from '@/components/bgd/BgdCatalogViewer';

export const dynamic = 'force-dynamic';

/**
 * Cold-start SSR loads ONLY the lightweight root category metadata index (~3 KB).
 * Zero full BGD JSON documents, textures, or legacy JS are loaded or bundled on cold start.
 */
export default function HomePage() {
  const rootIndex = readRootCategoryMetaSync();

  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
          Загрузка индекса каталога BGD…
        </div>
      }
    >
      <BgdCatalogViewer rootIndex={rootIndex} />
    </Suspense>
  );
}
