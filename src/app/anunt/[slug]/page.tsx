import { isListingPubliclyVisible } from '@/lib/listing-visibility';
import { cache } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getCategoryById, resolveListingCategory } from '@/lib/categories';
import { getAdminDb } from '@/lib/firebase-admin';
import { findCityByNameOrSlug } from '@/lib/locations';
import { SEED_LISTINGS } from '@/lib/seed-data';
import { sanitizePublicListing } from '@/lib/server-listings';
import type { Listing } from '@/lib/types';
import { ListingDetailGate } from '@/components/ListingDetailGate';

export const dynamic = 'force-dynamic';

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
  if (!isListingPubliclyVisible(listing, { allowInactive: true })) {
    return {
      title: 'Anunț indisponibil',
      robots: { index: false, follow: false },
    };
  }
  const publicOgImages = listing.images
    .map((i) => i.url)
    .filter((url) => /^https?:\/\//i.test(url));
  const canonicalUrl = `https://zoona.ro/anunt/${listing.slug}-${listing.id}`;
  const ogImage = publicOgImages[0] || 'https://zoona.ro/logo/zoona-icon.png';
  const desc = listing.description.slice(0, 155);
  return {
    title: `${listing.title} — ${listing.city}`,
    description: desc,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      url: canonicalUrl,
      title: listing.title,
      description: desc,
      images: [ogImage],
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title: listing.title,
      description: desc,
      images: [ogImage],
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
  if (!listing) {
    notFound();
  }
  if (!isListingPubliclyVisible(listing, { allowInactive: true })) {
    return <ListingDetailGate listingId={id} />;
  }
  const resolvedCat = resolveListingCategory(
    listing.category_id,
    listing.subcategorySlug || listing.subcategory
  );
  const category = resolvedCat.category;

  const publicImageUrls = listing.images
    .map((i) => i.url)
    .filter((url) => /^https?:\/\//i.test(url));

  const shouldEmitOffer =
    listing.priceType !== 'on_request' &&
    !(listing.priceType === 'exchange' && (!listing.price || listing.price <= 0));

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

  const catSlug = category?.slug || '';
  const isVehicle = catSlug === 'auto-moto';
  const isRealEstate = catSlug === 'imobiliare';
  const isJob = catSlug === 'locuri-de-munca';
  const isService = catSlug === 'servicii' || catSlug === 'servicii-meseriasi';
  const isStay = catSlug === 'cazare-turism';
  const isRental =
    Boolean(listing.subcategorySlug?.includes('inchirier')) ||
    Boolean(listing.subcategorySlug?.includes('chiri'));
  const omitItemCondition = isRealEstate || isRental || isService || isJob || isStay;

  const mainEntityJsonLd = isJob
    ? {
        '@context': 'https://schema.org',
        '@type': 'JobPosting',
        title: listing.title,
        description: listing.description,
        ...(listing.created_at ? { datePosted: listing.created_at } : {}),
        jobLocation: {
          '@type': 'Place',
          address: {
            '@type': 'PostalAddress',
            addressLocality: resolvedCity?.name || listing.city,
            addressCountry: 'RO',
          },
        },
      }
    : {
        '@context': 'https://schema.org',
        '@type': isVehicle
          ? 'Vehicle'
          : isRealEstate
          ? 'RealEstateListing'
          : isStay
          ? 'LodgingBusiness'
          : isService
          ? 'Service'
          : 'Product',
        name: listing.title,
        description: listing.description,
        ...(publicImageUrls.length > 0 ? { image: publicImageUrls } : {}),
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
                ...(!omitItemCondition
                  ? {
                      itemCondition:
                        listing.condition === 'nou'
                          ? 'https://schema.org/NewCondition'
                          : 'https://schema.org/UsedCondition',
                    }
                  : {}),
                url: `https://zoona.ro/anunt/${listing.slug}-${listing.id}`,
              },
            }
          : {}),
      };

  // Schema.org JSON-LD (Entity + BreadcrumbList)
  const jsonLd = listing
    ? [
        mainEntityJsonLd,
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
      <ListingDetailGate listingId={id} initialListing={sanitizePublicListing(listing)} />
    </>
  );
}
