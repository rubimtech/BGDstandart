import React, { Suspense } from 'react';
import { defaultFileCatalogRepo } from '@/lib/catalog-repo/file-catalog-repository';
import { BgdPlayground } from '@/components/bgd/BgdPlayground';
import type { LoadedCatalogItem } from '@/lib/catalog-data';

export const dynamic = 'force-dynamic';

export default async function PlaygroundPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  const params = await searchParams;
  const targetId = params.id ?? 'rubim-rubim_vent_slot_diffuser_ksd';
  const root = await defaultFileCatalogRepo.listCategories();

  // Gather lightweight metadata summaries only (zero unrelated full BGD JSONs in SSR payload)
  const summaries: Array<{
    id: string;
    name: string;
    categoryId: string;
    subcategory: string;
    path: string;
    schemaVersion: '0.1.0' | '0.2.0' | '0.3.0' | '0.4.0' | '0.5.0';
    stage: '01' | '02' | '03' | '02.5' | '02.6';
    source: 'synthetic' | 'rubim-legacy' | 'mechanical-fixture';
    status: 'supported' | 'planned';
    operations: string[];
  }> = [];
  for (const cat of root.categories) {
    const branch = await defaultFileCatalogRepo.listChildren(cat.id);
    for (const s of branch.items) {
      summaries.push({
        id: s.id,
        name: s.name,
        categoryId: s.categoryId,
        subcategory: s.subcategory,
        path: s.path,
        schemaVersion: s.schemaVersion,
        stage: s.stage,
        source: s.source,
        status: s.status,
        operations: s.operations,
      });
    }
  }

  const initialLoaded =
    (await defaultFileCatalogRepo.getDocument(targetId)) ??
    (await defaultFileCatalogRepo.getDocument('duct-damper-body'));

  const initialItems: LoadedCatalogItem[] = initialLoaded
    ? [
        {
          id: initialLoaded.document.object.id,
          name: initialLoaded.document.object.name,
          categoryId: initialLoaded.document.object.category,
          subcategory: '',
          path: '',
          schemaVersion: initialLoaded.document.schemaVersion,
          stage: initialLoaded.document.schemaVersion === '0.5.0' ? '02.6' : '02.5',
          source: 'synthetic',
          status: 'supported',
          operations: [],
          document: initialLoaded.document,
          rawJson: JSON.stringify(initialLoaded.document, null, 2),
        },
      ]
    : [];

  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
          Загрузка BGD Playground…
        </div>
      }
    >
      <BgdPlayground catalogItems={initialItems} catalogSummaries={summaries} />
    </Suspense>
  );
}
