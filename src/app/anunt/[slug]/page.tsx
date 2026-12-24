import { cache } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getCategoryById } from '@/lib/categories';
import { getAdminDb } from '@/lib/firebase-admin';
import { findCityByNameOrSlug } from '@/lib/locations';
import { SEED_LISTINGS } from '@/lib/seed-data';
import { sanitizePublicListing } from '@/lib/server-listings';
import type { Listing } from '@/lib/types';
import { ListingDetailClient } from '@/components/ListingDetailClient';

export const revalidate = 60;

function extractListingId(slugParam: string): string {
  const match = slugParam.match(/(lst-[a-zA-Z0-9-]+)$/);
  return match ? match[1] : slugParam;
}

const getCachedListing = cache(async (id: string): Promise<Listing | null> => {
  const seed = SEED_LISTINGS.find((l) => l.id === id);
  if (seed) return seed;

  const adminDb = getAdminDb();
  if (!adminDb) return null;

  try {
    const snap = await adminDb.collection('listings').doc(id).get();
    if (!snap.exists) return null;
    const data = snap.data() as Listing;
    return {
      ...data,
      id: snap.id,
    };
  } catch {
    return null;
  }
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const id = extractListingId(slug);
  const listing = await getCachedListing(id);
  if (!listing) {
    return { title: 'Anunț negăsit' };
  }
  const publicOgImages = listing.images
    .map((i) => i.url)
    .filter((url) => /^https?:\/\//i.test(url));
  return {
    title: `${listing.title} — ${listing.city}`,
    description: listing.description.slice(0, 155),
    alternates: {
      canonical: `https://zoona.ro/anunt/${listing.slug}-${listing.id}`,
    },
    openGraph: {
      title: listing.title,
      description: listing.description.slice(0, 155),
      images: publicOgImages[0] ? [publicOgImages[0]] : [],
    },
  };
}

export default async function ListingDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const id = extractListingId(slug);
  const listing = await getCachedListing(id);
  if (!listing || (listing.status as string) === 'deleted') {
    notFound();
  }
  const category = getCategoryById(listing.category_id);

  const publicImageUrls = listing.images
    .map((i) => i.url)
    .filter((url) => /^https?:\/\//i.test(url));

  const shouldEmitOffer =
    listing.priceType !== 'on_request' &&
    !(listing.priceType === 'exchange' && (!listing.price || listing.price <= 0));

  const publicListing = sanitizePublicListing(listing);
  const resolvedCity = findCityByNameOrSlug(listing.city);
  const breadcrumbItems = [
    { '@type': 'ListItem', position: 1, name: 'Acasă', item: 'https://zoona.ro/' },
    ...(category
      ? [
          {
            '@type': 'ListItem',
            position: 2,
            name: category.name,
            item: `https://zoona.ro/anunturi/${category.slug}`,
          },
        ]
      : []),
    ...(resolvedCity && category
      ? [
          {
            '@type': 'ListItem',
            position: 3,
            name: resolvedCity.name,
            item: `https://zoona.ro/anunturi/${category.slug}/${resolvedCity.slug}`,
          },
        ]
      : []),
    {
      '@type': 'ListItem',
      position: (category ? 2 : 1) + (resolvedCity && category ? 1 : 0) + 1,
      name: listing.title,
      item: `https://zoona.ro/anunt/${listing.slug}-${listing.id}`,
    },
  ];

  // Schema.org JSON-LD (Product, Offer, BreadcrumbList)
  const jsonLd = listing
    ? [
        {
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: listing.title,
          description: listing.description,
          image: publicImageUrls,
          ...(shouldEmitOffer
            ? {
                offers: {
                  '@type': 'Offer',
                  price: listing.price,
                  priceCurrency: listing.currency,
                  availability:
                    listing.status === 'sold' || listing.status === 'expired'
                      ? 'https://schema.org/OutOfStock'
                      : 'https://schema.org/InStock',
                  itemCondition:
                    listing.condition === 'nou'
                      ? 'https://schema.org/NewCondition'
                      : 'https://schema.org/UsedCondition',
                  url: `https://zoona.ro/anunt/${listing.slug}-${listing.id}`,
                },
              }
            : {}),
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: breadcrumbItems,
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
      <ListingDetailClient listingId={id} initialListing={sanitizePublicListing(listing)} />
    </>
  );
}
