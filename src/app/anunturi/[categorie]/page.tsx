import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getCategoryBySlug } from '@/lib/categories';
import { MIN_INDEXABLE_LISTINGS } from '@/lib/seo-config';
import { getActiveListingSeoCounts, getServerInitialListings } from '@/lib/server-listings';
import { SearchCatalogClient } from '@/components/SearchCatalogClient';

export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ categorie: string }>;
}): Promise<Metadata> {
  const { categorie } = await params;
  const cat = getCategoryBySlug(categorie);
  if (!cat) {
    return {
      title: 'Categorie negăsită',
    };
  }
  const counts = await getActiveListingSeoCounts();
  const activeCount = counts.byCategorySlug.get(categorie) || 0;
  const isIndexable = activeCount >= MIN_INDEXABLE_LISTINGS;

  return {
    title: `${cat.name} — Anunțuri locale`,
    description: cat.description,
    robots: {
      index: isIndexable,
      follow: true,
    },
    alternates: {
      canonical: `https://zoona.ro/anunturi/${categorie}`,
    },
  };
}

export default async function CategoryListingsPage({
  params,
}: {
  params: Promise<{ categorie: string }>;
}) {
  const { categorie } = await params;
  const cat = getCategoryBySlug(categorie);
  if (!cat) {
    notFound();
  }
  const initialListings = await getServerInitialListings();
  return <SearchCatalogClient initialCategorySlug={categorie} initialListings={initialListings} />;
}
