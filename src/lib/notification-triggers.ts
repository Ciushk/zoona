import { isListingPubliclyVisible } from '@/lib/listing-visibility';
import { formatListingPriceText } from './diacritics';
import type { SavedSearchEmailListing } from './email';
import { getAdminDb } from './firebase-admin';
import { notifyUser } from './notifications';
import { getListingThumbnailUrl, savedSearchToFilters } from './saved-search-utils';
import { filterAndSortListings } from './search';
import { findLocality } from './localities-server';
import type { Listing, SavedSearch } from './types';

export function toSavedSearchEmailListing(listing: Listing): SavedSearchEmailListing {
  return {
    title: listing.title,
    price: listing.price,
    currency: listing.currency,
    priceType: listing.priceType,
    city: listing.city,
    county: listing.county,
    slug: `${listing.slug}-${listing.id}`,
    thumbnailUrl: getListingThumbnailUrl(listing),
  };
}

export async function notifySavedSearchDigestForUser(params: {
  uid: string;
  listings: Listing[];
  searchLabel?: string;
  totalCount?: number;
}): Promise<void> {
  if (params.listings.length === 0) return;

  const sorted = [...params.listings].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
  const total = Math.max(params.totalCount ?? sorted.length, sorted.length);
  const first = sorted[0];

  await notifyUser(params.uid, {
    category: 'saved_searches',
    title:
      total === 1
        ? params.searchLabel
          ? `Anunț nou pentru „${params.searchLabel}”`
          : 'Anunț nou în căutările tale salvate'
        : `${total} anunțuri noi în căutările tale salvate`,
    body:
      total === 1
        ? `${first.title} — ${formatListingPriceText(first)} (${first.city})`
        : `${first.title} și încă ${total - 1} ${total - 1 === 1 ? 'anunț nou' : 'anunțuri noi'} pe Zoona.`,
    url: total === 1 ? `/anunt/${first.slug}-${first.id}` : '/cont?tab=salvari&highlight=new',
    tag: total === 1 ? `saved-search-${first.id}` : `saved-search-digest-${params.uid}`,
    emailSubject:
      total === 1
        ? `Anunț nou în căutările tale salvate: ${first.title}`
        : `${total} anunțuri noi în căutările tale salvate — Zoona`,
    savedSearchEmail: {
      listings: sorted.map(toSavedSearchEmailListing),
      totalCount: total,
      searchLabel: params.searchLabel,
    },
  });
}

export async function notifySavedSearchMatchesForListing(listing: Listing): Promise<void> {
  const adminDb = getAdminDb();
  if (!adminDb || !isListingPubliclyVisible(listing)) return;

  try {
    const prefsSnap = await adminDb.collection('user_preferences').get();
    for (const docSnap of prefsSnap.docs) {
      const uid = docSnap.id;
      if (uid === listing.user_id) continue;

      const data = docSnap.data() as { savedSearches?: SavedSearch[] };
      const searches = Array.isArray(data.savedSearches) ? data.savedSearches : [];
      if (searches.length === 0) continue;

      for (const s of searches) {
        const filters = savedSearchToFilters(s);
        if (filters.city) {
          filters.locationCenter = findLocality(filters.city, filters.county, true);
        }
        const matched = filterAndSortListings([listing], filters);
        if (matched.total > 0) {
          await notifySavedSearchDigestForUser({
            uid,
            listings: [listing],
            searchLabel: s.label,
            totalCount: 1,
          });
          break; // max 1 notification per user per listing
        }
      }
    }
  } catch (err) {
    console.warn('[Zoona SavedSearch Trigger] Non-blocking error:', err);
  }
}

export async function notifyPriceDropForListing(params: {
  listingId: string;
  oldPrice: number;
  newPrice: number;
}): Promise<void> {
  const adminDb = getAdminDb();
  if (!adminDb || params.newPrice >= params.oldPrice || params.newPrice < 0) return;

  try {
    const listingSnap = await adminDb.collection('listings').doc(params.listingId).get();
    if (!listingSnap.exists) return;
    const listing = listingSnap.data() as Listing;
    if (!isListingPubliclyVisible(listing)) return;

    const prefsSnap = await adminDb
      .collection('user_preferences')
      .where('favorites', 'array-contains', params.listingId)
      .get();

    for (const docSnap of prefsSnap.docs) {
      const uid = docSnap.id;
      if (uid === listing.user_id) continue;

      await notifyUser(uid, {
        category: 'price_drops',
        title: `Reducere de preț: ${listing.title}`,
        body: `Prețul a scăzut de la ${params.oldPrice} ${listing.currency} la ${params.newPrice} ${listing.currency}.`,
        url: `/anunt/${listing.slug}-${listing.id}`,
        tag: `price-drop-${listing.id}`,
        emailSubject: `Preț redus la un anunț favorit: ${listing.title}`,
        ctaLabel: 'Vezi noul preț',
      });
    }
  } catch (err) {
    console.warn('[Zoona PriceDrop Trigger] Non-blocking error:', err);
  }
}
