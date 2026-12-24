import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getCategoryBySlug } from '@/lib/categories';
import { getCategorySeoDescription } from '@/lib/category-ux';
import { findCityByNameOrSlug } from '@/lib/locations';
import { MIN_INDEXABLE_LISTINGS } from '@/lib/seo-config';
import { getActiveListingSeoCounts, getServerInitialListings } from '@/lib/server-listings';
import { SearchCatalogClient } from '@/components/SearchCatalogClient';

export const revalidate = 60;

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
  const counts = await getActiveListingSeoCounts();
  const activeCount = counts.byCategoryCitySlug.get(`${categorie}::${city.slug}`) || 0;
  const isIndexable = activeCount >= MIN_INDEXABLE_LISTINGS;

  return {
    title: `${cat.name} în ${city.name}`,
    description: getCategorySeoDescription(categorie, cat.name, city.name),
    robots: {
      index: isIndexable,
      follow: true,
    },
    alternates: {
      canonical: `https://zoona.ro/anunturi/${categorie}/${city.slug}`,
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
  const initialListings = await getServerInitialListings();
  return (
    <SearchCatalogClient
      initialCategorySlug={categorie}
      initialCitySlug={city.slug}
      initialListings={initialListings}
    />
  );
}
