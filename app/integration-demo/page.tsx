import React from 'react';
import { loadBgdCatalog } from '@/lib/catalog-data';
import { BgdIntegrationDemo } from '@/components/bgd/BgdIntegrationDemo';

export const dynamic = 'force-dynamic';

export default function IntegrationDemoPage() {
  const { items } = loadBgdCatalog();
  return <BgdIntegrationDemo items={items} />;
}
