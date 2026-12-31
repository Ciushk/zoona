import { isListingPubliclyVisible } from '@/lib/listing-visibility';
import { resolveListingCategory } from './categories';
import { getAdminDb } from './firebase-admin';
import { computeActiveListingSeoCounts, type ListingSeoCounts } from './seo-config';
import type { Listing } from './types';

const CACHE_TTL_MS = 10_000;

declare global {
  var __zoonaServerListingsCache:
    | { items: Listing[]; expiresAt: number; version?: number }
    | undefined;
  var __zoonaListingsGeneration: number | undefined;
  var __zoonaListingsLastTouched: number | undefined;
  var __zoonaListingsInflight:
    | Map<string, Promise<Listing[]>>
    | undefined;
}

export function invalidateServerListingsCache(): void {
  globalThis.__zoonaServerListingsCache = undefined;
  globalThis.__zoonaListingsGeneration = (globalThis.__zoonaListingsGeneration ?? 0) + 1;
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
  delete sanitized.website;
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
  version?: number;
  throwOnError?: boolean;
}): Promise<Listing[]> {
  const now = Date.now();
  const cached = globalThis.__zoonaServerListingsCache;
  if (!options?.bypassCache && cached) {
    if (options?.version !== undefined) {
      // The version changes only when a listing changes, so the same version can be reused.
      if (cached.version === options.version) return cached.items;
    } else if (cached.expiresAt > now) {
      return cached.items;
    }
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    if (options?.throwOnError && !cached) throw new Error('Firebase Admin unavailable');
    return cached?.items ?? [];
  }

  const generation = globalThis.__zoonaListingsGeneration ?? 0;
  const inflight = globalThis.__zoonaListingsInflight ?? new Map<string, Promise<Listing[]>>();
  globalThis.__zoonaListingsInflight = inflight;
    const key = String(generation) + ':' + String(options?.version ?? 'default');
  const existing = inflight.get(key);
  if (existing && !options?.bypassCache) {
    try {
      return await existing;
    } catch (err) {
      if (options?.throwOnError) throw err;
      return globalThis.__zoonaServerListingsCache?.items ?? cached?.items ?? [];
    }
  }

  const promise = (async () => {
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

    const visibleItems = items.filter(
      (item) =>
        item.category_id !== 'locuri-de-munca' &&
        item.category_id !== 'cat-munca' &&
        isListingPubliclyVisible(item, { allowInactive: true })
    );

    if ((globalThis.__zoonaListingsGeneration ?? 0) === generation) {
      globalThis.__zoonaServerListingsCache = {
        items: visibleItems,
        expiresAt: Date.now() + CACHE_TTL_MS,
        ...(options?.version !== undefined ? { version: options.version } : {}),
      };
    }
    return visibleItems;
  })();

  inflight.set(key, promise);
  try {
    return await promise;
  } catch (err) {
    if (options?.throwOnError) throw err;
    return cached?.items ?? [];
  } finally {
    if (inflight.get(key) === promise) inflight.delete(key);
  }
}
