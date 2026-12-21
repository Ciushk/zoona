import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { getCategoryBySlug } from '@/lib/categories';
import { findCityByNameOrSlug } from '@/lib/locations';
import { SearchCatalogClient } from '@/components/SearchCatalogClient';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ categorie: string; oras: string }>;
}): Promise<Metadata> {
  const { categorie, oras } = await params;
  const cat = getCategoryBySlug(categorie);
  const city = findCityByNameOrSlug(oras);
  const catName = cat?.name || categorie;
  const cityName = city?.name || oras;
  return {
    title: `${catName} în ${cityName}`,
    description: `Vezi anunțuri din categoria ${catName} în ${cityName} și împrejurimi. Predare personală și publicare gratuită pe Zoona.ro.`,
    alternates: {
      canonical: `https://zoona.ro/anunturi/${categorie}/${oras}`,
    },
  };
}

export default async function CategoryCityListingsPage({
  params,
}: {
  params: Promise<{ categorie: string; oras: string }>;
}) {
  const { categorie, oras } = await params;
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-12 text-sm text-[var(--text-muted)]">Se încarcă anunțurile...</div>}>
      <SearchCatalogClient initialCategorySlug={categorie} initialCitySlug={oras} />
    </Suspense>
  );
}
