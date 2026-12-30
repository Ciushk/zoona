import { isListingPubliclyVisible } from '@/lib/listing-visibility';
import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getCategoryBySlug } from '@/lib/categories';
import { findCityByNameOrSlug } from '@/lib/locations';
import { computeActiveListingSeoCounts, MIN_INDEXABLE_LISTINGS } from '@/lib/seo-config';
import { getActiveListingSeoCounts, getServerInitialListings } from '@/lib/server-listings';
import { SearchCatalogClient, type CatalogActiveCityLink } from '@/components/SearchCatalogClient';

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
  const canonicalUrl = `https://zoona.ro/anunturi/${categorie}`;
  const title = `${cat.name} — Anunțuri locale`;

  return {
    title,
    description: cat.description,
    robots: {
      index: isIndexable,
      follow: true,
    },
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      url: canonicalUrl,
      title,
      description: cat.description,
      images: ['https://zoona.ro/logo/zoona-icon.png'],
      type: 'website',
    },
    twitter: {
      card: 'summary',
      title,
      description: cat.description,
      images: ['https://zoona.ro/logo/zoona-icon.png'],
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
  const activeInCategory = initialListings.filter(
    (l) => isListingPubliclyVisible(l) && (l.category_id === cat.id || l.category_id === cat.slug)
  );
  const counts = computeActiveListingSeoCounts(initialListings);
  const activeCityLinks: CatalogActiveCityLink[] = Array.from(
    counts.byCategoryCitySlug.entries()
  )
    .filter(([key, count]) => key.startsWith(`${categorie}::`) && count >= MIN_INDEXABLE_LISTINGS)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 16)
    .map(([key, count]) => {
      const citySlug = key.split('::')[1];
      const cityObj = findCityByNameOrSlug(citySlug);
      return {
        catSlug: categorie,
        citySlug,
        cityName: cityObj?.name || citySlug,
        count,
      };
    });

  const jsonLd =
    activeInCategory.length >= MIN_INDEXABLE_LISTINGS
      ? [
          {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Acasă', item: 'https://zoona.ro/' },
              {
                '@type': 'ListItem',
                position: 2,
                name: 'Anunțuri',
                item: 'https://zoona.ro/anunturi',
              },
              {
                '@type': 'ListItem',
                position: 3,
                name: cat.name,
                item: `https://zoona.ro/anunturi/${cat.slug}`,
              },
            ],
          },
          {
            '@context': 'https://schema.org',
            '@type': 'ItemList',
            name: `${cat.name} pe Zoona`,
            numberOfItems: Math.min(activeInCategory.length, 30),
            itemListElement: activeInCategory.slice(0, 30).map((item, idx) => ({
              '@type': 'ListItem',
              position: idx + 1,
              name: item.title,
              url: `https://zoona.ro/anunt/${item.slug}-${item.id}`,
            })),
          },
        ]
      : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c'),
          }}
        />
      )}
      <SearchCatalogClient
        initialCategorySlug={categorie}
        initialListings={initialListings}
        activeCityLinks={activeCityLinks}
      />
    </>
  );
}
