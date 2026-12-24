import { resolveListingCategory } from './categories';
import { getAdminDb } from './firebase-admin';
import { computeActiveListingSeoCounts, type ListingSeoCounts } from './seo-config';
import type { Listing } from './types';

const CACHE_TTL_MS = 10_000;

declare global {
  var __zoonaServerListingsCache:
    | { items: Listing[]; expiresAt: number }
    | undefined;
}

export function invalidateServerListingsCache(): void {
  globalThis.__zoonaServerListingsCache = undefined;
}

export function sanitizePublicListing(listing: Listing): Listing {
  const resolvedCat = resolveListingCategory(
    listing.category_id,
    listing.subcategorySlug || listing.subcategory
  );
  const baseListing: Listing =
    resolvedCat.redirected || resolvedCat.categoryId !== listing.category_id
      ? {
          ...listing,
          category_id: resolvedCat.categoryId,
          ...(resolvedCat.subcategorySlug ? { subcategorySlug: resolvedCat.subcategorySlug } : {}),
        }
      : listing;

  if (!baseListing.hideSellerProfile) return baseListing;
  const sanitized: Listing = {
    ...baseListing,
    user_id: 'private-seller',
  };
  delete sanitized.contact_name;
  delete sanitized.contact_email;
  delete sanitized.contact_phone;
  delete sanitized.whatsapp_phone;
  delete sanitized.company_name;
  delete sanitized.company_cui;
  delete sanitized.sellerSummary;
  return sanitized;
}

export function toFeedListing(listing: Listing): Listing {
  const safeListing = sanitizePublicListing(listing);
  const feedBase: Listing = { ...safeListing };
  delete feedBase.contact_phone;
  delete feedBase.contact_email;
  delete feedBase.whatsapp_phone;

  const rawImages = Array.isArray(feedBase.images) ? feedBase.images : [];
  const rawThumbs = Array.isArray(feedBase.imageThumbs) ? feedBase.imageThumbs : [];
  const firstThumb =
    feedBase.thumbnailUrl ||
    rawThumbs[0] ||
    rawImages[0]?.thumbUrl ||
    rawImages[0]?.url ||
    '';

  return {
    ...feedBase,
    ...(firstThumb ? { thumbnailUrl: firstThumb } : {}),
    ...(rawThumbs.length > 0 ? { imageThumbs: [rawThumbs[0]] } : {}),
    imagesCount: rawImages.length,
    images: firstThumb ? [] : rawImages.slice(0, 1),
  };
}

export async function getActiveListingSeoCounts(): Promise<ListingSeoCounts> {
  const items = await getServerInitialListings();
  return computeActiveListingSeoCounts(items);
}

export async function getServerInitialListings(options?: {
  bypassCache?: boolean;
}): Promise<Listing[]> {
  const now = Date.now();
  const cached = globalThis.__zoonaServerListingsCache;
  if (!options?.bypassCache && cached && cached.expiresAt > now) {
    return cached.items;
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return cached?.items ?? [];
  }

  try {
    const snap = await adminDb
      .collection('listings')
      .where('status', 'in', ['active', 'sold', 'expired', 'paused'])
      .orderBy('created_at', 'desc')
      .limit(250)
      .get();

    const items = snap.docs.map((d) =>
      toFeedListing({
        ...(d.data() as Listing),
        id: d.id,
      })
    );

    globalThis.__zoonaServerListingsCache = {
      items,
      expiresAt: now + CACHE_TTL_MS,
    };
    return items;
  } catch {
    return cached?.items ?? [];
  }
}
