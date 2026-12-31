import React, { Suspense } from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { defaultFileCatalogRepo } from '@/lib/catalog-repo/file-catalog-repository';
import { BgdCompareView, type CompareCatalogOption } from '@/components/bgd/BgdCompareView';

export const dynamic = 'force-dynamic';

function loadAllowlistedLegacyOptions(): CompareCatalogOption[] {
  const reportPath = path.resolve(process.cwd(), 'catalog/parity-report.json');
  if (!fs.existsSync(reportPath)) return [];
  try {
    const report = JSON.parse(fs.readFileSync(reportPath, 'utf8')) as {
      items?: Array<{
        bgdId: string;
        sourceCode: string;
        schemaVersion: string | null;
        parityStatus: CompareCatalogOption['parityStatus'];
      }>;
    };
    return (report.items ?? []).map((it) => ({
      id: it.bgdId,
      sourceCode: it.sourceCode,
      schemaVersion: it.schemaVersion ?? '0.4.0',
      parityStatus: it.parityStatus,
    }));
  } catch {
    return [];
  }
}

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  const params = await searchParams;
  const legacyOptions = loadAllowlistedLegacyOptions();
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
        legacyOptions={legacyOptions}
      />
    </Suspense>
  );
}
