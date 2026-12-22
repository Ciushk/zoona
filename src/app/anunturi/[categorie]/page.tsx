import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getCategoryBySlug } from '@/lib/categories';
import { SearchCatalogClient } from '@/components/SearchCatalogClient';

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
  return {
    title: `${cat.name} — Anunțuri locale`,
    description: cat.description,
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
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-12 text-sm text-[var(--text-muted)]">Se încarcă categoria...</div>}>
      <SearchCatalogClient initialCategorySlug={categorie} />
    </Suspense>
  );
}
