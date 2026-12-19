import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { SearchCatalogClient } from '@/components/SearchCatalogClient';

export const metadata: Metadata = {
  title: 'Toate anunțurile locale din România',
  description:
    'Caută anunțuri aproape de tine cu filtrare după oraș, rază în km, stare, preț și specificații detaliate. Fără diacritice necesare.',
};

export default function AllListingsPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-12 text-sm text-[var(--text-muted)]">Se încarcă anunțurile...</div>}>
      <SearchCatalogClient />
    </Suspense>
  );
}
