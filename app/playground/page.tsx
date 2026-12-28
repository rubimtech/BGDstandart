import React, { Suspense } from 'react';
import { loadFullBgdCatalog } from '@/lib/catalog-data';
import { BgdPlayground } from '@/components/bgd/BgdPlayground';

export const dynamic = 'force-dynamic';

export default function PlaygroundPage() {
  const { items } = loadFullBgdCatalog();

  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
          Загрузка BGD Playground…
        </div>
      }
    >
      <BgdPlayground catalogItems={items} />
    </Suspense>
  );
}
