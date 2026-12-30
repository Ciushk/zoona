import { isListingPubliclyVisible } from '@/lib/listing-visibility';
import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { filterAndSortListings } from '@/lib/search';
import { findLocality } from '@/lib/localities-server';
import { SEED_LISTINGS } from '@/lib/seed-data';
import type { Currency, Listing, SortOption } from '@/lib/types';

const HTTP_URL_RE = /^https?:\/\//i;

function compactListingImagesForSearch(listing: Listing): Listing {
  const imgs = Array.isArray(listing.images) ? listing.images : [];
  const httpsImgs = imgs.filter(
    (img) => typeof img?.url === 'string' && HTTP_URL_RE.test(img.url)
  );

  if (httpsImgs.length > 0) {
    const cleanThumbs = Array.isArray(listing.imageThumbs)
      ? listing.imageThumbs.filter((u) => typeof u === 'string' && HTTP_URL_RE.test(u))
      : undefined;
    const cleanThumbUrl =
      typeof listing.thumbnailUrl === 'string' && HTTP_URL_RE.test(listing.thumbnailUrl)
        ? listing.thumbnailUrl
        : httpsImgs[0].thumbUrl && HTTP_URL_RE.test(httpsImgs[0].thumbUrl)
        ? httpsImgs[0].thumbUrl
        : httpsImgs[0].url;

    return {
      ...listing,
      images: httpsImgs,
      thumbnailUrl: cleanThumbUrl,
      ...(cleanThumbs ? { imageThumbs: cleanThumbs } : { imageThumbs: undefined }),
    };
  }

  // Legacy listing with only base64 data:image/ — keep at most the first cover image
  const coverOnly = imgs.slice(0, 1);
  const coverThumbs = Array.isArray(listing.imageThumbs)
    ? listing.imageThumbs.slice(0, 1)
    : undefined;

  return {
    ...listing,
    images: coverOnly,
    ...(coverThumbs ? { imageThumbs: coverThumbs } : {}),
  };
}

/**
 * Endpoint căutare tolerantă la diacritice, alimentat din Firestore.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);

  let sourceListings: Listing[] = [];
  const adminDb = getAdminDb();
  if (adminDb) {
    try {
      const snap = await adminDb
        .collection('listings')
        .where('status', '==', 'active')
        .limit(500)
        .get();
      sourceListings = snap.docs
        .map((d) => ({ ...(d.data() as Listing), id: d.id }))
        .filter((item) => isListingPubliclyVisible(item));
    } catch {
      sourceListings = [];
    }
  } else {
    sourceListings = SEED_LISTINGS.filter((item) => isListingPubliclyVisible(item));
  }

  const result = filterAndSortListings(sourceListings, {
    q: searchParams.get('q') || undefined,
    category: searchParams.get('categorie') || undefined,
    city: searchParams.get('oras') || undefined,
    county: searchParams.get('judet') || undefined,
    locationCenter: searchParams.get('oras')
      ? findLocality(searchParams.get('oras'), searchParams.get('judet'), true)
      : undefined,
    radiusKm: searchParams.get('raza') ? Number(searchParams.get('raza')) : -1,
    minPrice: searchParams.get('min') ? Number(searchParams.get('min')) : undefined,
    maxPrice: searchParams.get('max') ? Number(searchParams.get('max')) : undefined,
    currency: (searchParams.get('moneda') as Currency) || 'RON',
    productScope: (searchParams.get('scope') as 'all' | 'main' | 'accessory') || 'all',
    sort: (searchParams.get('sort') as SortOption) || 'relevanta',
  });

  return NextResponse.json({
    engine: process.env.MEILISEARCH_HOST ? 'meilisearch_ready' : 'firestore',
    ...result,
    items: result.items.map(compactListingImagesForSearch),
  });
}
