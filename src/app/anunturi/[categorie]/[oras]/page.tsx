import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getCategoryBySlug } from '@/lib/categories';
import { getCategorySeoDescription } from '@/lib/category-ux';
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
  if (!cat || !city) {
    return { title: 'Pagină negăsită' };
  }
  return {
    title: `${cat.name} în ${city.name}`,
    description: getCategorySeoDescription(categorie, cat.name, city.name),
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
  const cat = getCategoryBySlug(categorie);
  const city = findCityByNameOrSlug(oras);
  if (!cat || !city) {
    notFound();
  }
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-12 text-sm text-[var(--text-muted)]">Se încarcă anunțurile...</div>}>
      <SearchCatalogClient initialCategorySlug={categorie} initialCitySlug={oras} />
    </Suspense>
  );
}
