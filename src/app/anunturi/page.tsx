import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { SearchCatalogClient } from '@/components/SearchCatalogClient';
import { getServerInitialListings } from '@/lib/server-listings';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Toate anunțurile locale din România',
  description:
    'Caută anunțuri aproape de tine cu filtrare după oraș, rază în km, stare, preț și specificații detaliate. Fără diacritice necesare.',
  alternates: {
    canonical: 'https://zoona.ro/anunturi',
  },
};

export default async function AllListingsPage() {
  const initialListings = await getServerInitialListings();
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-6">
          <div className="mb-4 h-12 animate-pulse rounded-2xl bg-[var(--surface-muted)]" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="animate-pulse overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
              >
                <div className="aspect-[4/3] w-full bg-[var(--surface-muted)]" />
                <div className="space-y-2 p-3">
                  <div className="h-3.5 w-3/4 rounded bg-[var(--surface-muted)]" />
                  <div className="h-4 w-1/2 rounded bg-[var(--surface-muted)]" />
                </div>
              </div>
            ))}
          </div>
        </div>
      }
    >
      <SearchCatalogClient initialListings={initialListings} />
    </Suspense>
  );
}
