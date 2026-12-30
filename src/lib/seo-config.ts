import { isListingPubliclyVisible } from '@/lib/listing-visibility';
import { getCategoryById, getCategoryBySlug } from '@/lib/categories';
import { findCityByNameOrSlug } from '@/lib/locations';
import type { Listing } from '@/lib/types';

export const MIN_INDEXABLE_LISTINGS = 1;

export interface ListingSeoCounts {
  byCategorySlug: Map<string, number>;
  byCategoryCitySlug: Map<string, number>;
}

export function computeActiveListingSeoCounts(listings: Listing[]): ListingSeoCounts {
  const byCategorySlug = new Map<string, number>();
  const byCategoryCitySlug = new Map<string, number>();

  for (const l of listings) {
    if (!isListingPubliclyVisible(l)) continue;
    const cat = getCategoryById(l.category_id) || getCategoryBySlug(l.category_id);
    if (!cat) continue;
    const catSlug = cat.slug;
    byCategorySlug.set(catSlug, (byCategorySlug.get(catSlug) || 0) + 1);

    const resolvedCity = l.city ? findCityByNameOrSlug(l.city) : undefined;
    if (resolvedCity) {
      const key = `${catSlug}::${resolvedCity.slug}`;
      byCategoryCitySlug.set(key, (byCategoryCitySlug.get(key) || 0) + 1);
    }
  }

  return { byCategorySlug, byCategoryCitySlug };
}
