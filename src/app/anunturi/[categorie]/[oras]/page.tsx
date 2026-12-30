import { isListingPubliclyVisible } from '@/lib/listing-visibility';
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
  const canonicalUrl = `https://zoona.ro/anunturi/${categorie}/${city.slug}`;
  const title = `${cat.name} în ${city.name}`;
  const description = getCategorySeoDescription(categorie, cat.name, city.name);

  return {
    title,
    description,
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
      description,
      images: ['https://zoona.ro/logo/zoona-icon.png'],
      type: 'website',
    },
    twitter: {
      card: 'summary',
      title,
      description,
      images: ['https://zoona.ro/logo/zoona-icon.png'],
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
  const activeInCatCity = initialListings.filter((l) => {
    if (!isListingPubliclyVisible(l)) return false;
    if (l.category_id !== cat.id && l.category_id !== cat.slug) return false;
    const resolved = l.city ? findCityByNameOrSlug(l.city) : undefined;
    return resolved?.slug === city.slug;
  });

  const jsonLd =
    activeInCatCity.length >= MIN_INDEXABLE_LISTINGS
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
              {
                '@type': 'ListItem',
                position: 4,
                name: city.name,
                item: `https://zoona.ro/anunturi/${cat.slug}/${city.slug}`,
              },
            ],
          },
          {
            '@context': 'https://schema.org',
            '@type': 'ItemList',
            name: `${cat.name} în ${city.name}`,
            numberOfItems: Math.min(activeInCatCity.length, 30),
            itemListElement: activeInCatCity.slice(0, 30).map((item, idx) => ({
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
        initialCitySlug={city.slug}
        initialListings={initialListings}
      />
    </>
  );
}
