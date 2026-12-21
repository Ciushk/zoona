import { getCategoryBySlug } from './categories';
import { getAdminDb } from './firebase-admin';
import { notifyUser } from './notifications';
import { filterAndSortListings } from './search';
import type { Listing, SavedSearch, SearchFilters } from './types';

export async function notifySavedSearchMatchesForListing(listing: Listing): Promise<void> {
  const adminDb = getAdminDb();
  if (!adminDb || listing.status !== 'active') return;

  try {
    const prefsSnap = await adminDb.collection('user_preferences').get();
    for (const docSnap of prefsSnap.docs) {
      const uid = docSnap.id;
      if (uid === listing.user_id) continue;

      const data = docSnap.data() as { savedSearches?: SavedSearch[] };
      const searches = Array.isArray(data.savedSearches) ? data.savedSearches : [];
      if (searches.length === 0) continue;

      for (const s of searches) {
        const cat = s.category_slug ? getCategoryBySlug(s.category_slug) : undefined;
        const filters: SearchFilters = {
          q: s.query || undefined,
          category: cat?.slug || s.category_slug || undefined,
          subcategory: s.subcategory_slug || undefined,
          county: s.county || undefined,
          city: s.city || undefined,
          radiusKm: typeof s.radius_km === 'number' ? s.radius_km : undefined,
          minPrice: s.filters?.min ? Number(s.filters.min) : undefined,
          maxPrice: s.filters?.max ? Number(s.filters.max) : undefined,
        };

        const matched = filterAndSortListings([listing], filters);
        if (matched.total > 0) {
          await notifyUser(uid, {
            category: 'saved_searches',
            title: `Anunț nou pentru „${s.label}”`,
            body: `${listing.title} — ${listing.price > 0 ? `${listing.price} ${listing.currency}` : 'Gratuit'} (${listing.city})`,
            url: `/anunt/${listing.slug}-${listing.id}`,
            tag: `saved-search-${listing.id}`,
            emailSubject: `Anunț nou pentru căutarea ta: ${listing.title}`,
            ctaLabel: 'Vezi anunțul',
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
    if (listing.status !== 'active') return;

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
