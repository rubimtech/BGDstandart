import React, { Suspense } from 'react';
import { defaultFileCatalogRepo } from '@/lib/catalog-repo/file-catalog-repository';
import { BgdCompareView } from '@/components/bgd/BgdCompareView';

export const dynamic = 'force-dynamic';

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  const params = await searchParams;
  const targetId = params.id ?? 'rubim-ekf_mrva_63a';
  const loaded = await defaultFileCatalogRepo.getDocument(targetId);
  const legacyCode = loaded?.document.provenance?.sourceCode ?? null;

  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-slate-50 text-xs text-slate-500">
          Загрузка инструмента сравнения…
        </div>
      }
    >
      <BgdCompareView
        initialId={targetId}
        initialDoc={loaded?.document ?? null}
        legacySourceCode={legacyCode}
      />
    </Suspense>
  );
}
