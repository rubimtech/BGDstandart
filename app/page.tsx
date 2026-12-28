import React, { Suspense } from 'react';
import { loadFullBgdCatalog } from '@/lib/catalog-data';
import { BgdCatalogViewer } from '@/components/bgd/BgdCatalogViewer';

export const dynamic = 'force-dynamic';

export default function HomePage() {
  const { manifest, items } = loadFullBgdCatalog();

  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
          Загрузка каталога BGD…
        </div>
      }
    >
      <BgdCatalogViewer manifest={manifest} items={items} />
    </Suspense>
  );
}
