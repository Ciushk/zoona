import { convertPrice, normalizeRo } from './diacritics';
import { getCategoryBySlug } from './categories';
import { distanceKm, findCityByNameOrSlug } from './locations';
import type { Listing, SearchFilters } from './types';

export interface SearchResult {
  items: Listing[];
  total: number;
  mainCount: number;
  accessoryCount: number;
  distances: Record<string, number>;
}

export function isListingPromoted(listing: Listing): boolean {
  if (!listing.promoted_until || listing.promotion_tier === 'none') return false;
  if (listing.promotion_tier === 'bump') return false;
  return new Date(listing.promoted_until).getTime() > Date.now();
}

/**
 * Motor de căutare tolerant la diacritice, pregătit pentru Meilisearch / Typesense
 * cu fallback complet funcțional pe date locale / PostgreSQL FTS.
 */
export function filterAndSortListings(
  allListings: Listing[],
  filters: SearchFilters
): SearchResult {
  const normalizedQuery = normalizeRo(filters.q || '');
  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  const targetCategory = getCategoryBySlug(filters.category);
  const centerCity = findCityByNameOrSlug(filters.city);
  const radius =
    filters.radiusKm === undefined || filters.radiusKm === null
      ? -1
      : Number(filters.radiusKm);
  const preferredCurrency = filters.currency || 'RON';

  const distances: Record<string, number> = {};

  // Step 1: filter by everything EXCEPT productScope so we can compute accurate tab counts
  const baseMatched = allListings.filter((item) => {
    if (item.status !== 'active') return false;

    if (targetCategory && item.category_id !== targetCategory.id) return false;

    if (filters.subcategory) {
      const itemSub = item.subcategorySlug || item.subcategory || '';
      if (itemSub !== filters.subcategory) return false;
    }

    if (filters.county) {
      if (normalizeRo(item.county) !== normalizeRo(filters.county)) return false;
    }

    // Diacritic-insensitive token matching
    if (tokens.length > 0) {
      const haystack = normalizeRo(
        [
          item.title,
          item.description,
          item.city,
          item.county,
          item.neighborhood || '',
          item.subcategorySlug || item.subcategory || '',
          Object.values(item.attributes)
            .map((v) => (Array.isArray(v) ? v.join(' ') : String(v)))
            .join(' '),
        ].join(' ')
      );
      const matchesAll = tokens.every((tok) => haystack.includes(tok));
      if (!matchesAll) return false;
    }

    // Location & radius distance
    if (centerCity) {
      const dist = distanceKm(centerCity.lat, centerCity.lng, item.lat, item.lng);
      distances[item.id] = dist;

      if (radius === 0) {
        const sameCity =
          normalizeRo(item.city) === normalizeRo(centerCity.name);
        if (!sameCity) return false;
      } else if (radius > 0) {
        if (dist > radius) return false;
      }
    }

    // Price range (normalized to preferred currency)
    const priceInPreferred = convertPrice(item.price, item.currency, preferredCurrency);
    if (filters.minPrice !== undefined && filters.minPrice !== null && !Number.isNaN(filters.minPrice) && filters.minPrice > 0) {
      if (priceInPreferred < filters.minPrice) return false;
    }
    if (filters.maxPrice !== undefined && filters.maxPrice !== null && !Number.isNaN(filters.maxPrice) && filters.maxPrice > 0) {
      if (priceInPreferred > filters.maxPrice) return false;
    }

    if (filters.condition && item.condition !== filters.condition) return false;
    if (filters.sellerType && item.seller_type !== filters.sellerType) return false;
    if (filters.localPickup && item.ships_by_courier && !item.local_pickup_only) {
      // Every listing on Zoona allows local pickup unless explicitly filtered to courier
    }
    if (filters.shipsByCourier && !item.ships_by_courier) return false;
    if (filters.withPhotosOnly && item.images.length === 0) return false;

    // Dynamic category attributes
    if (filters.brand) {
      const val = normalizeRo(String(item.attributes.brand || ''));
      if (!val.includes(normalizeRo(filters.brand))) return false;
    }
    if (filters.model) {
      const val = normalizeRo(String(item.attributes.model || item.title || ''));
      if (!val.includes(normalizeRo(filters.model))) return false;
    }
    if (filters.storage) {
      const val = normalizeRo(String(item.attributes.storage || ''));
      if (val !== normalizeRo(filters.storage)) return false;
    }
    if (filters.batteryMin && Number(filters.batteryMin) > 0) {
      const bh = Number(item.attributes.battery_health || 0);
      if (bh < Number(filters.batteryMin)) return false;
    }
    if (filters.warranty) {
      const val = normalizeRo(String(item.attributes.warranty || ''));
      if (val !== normalizeRo(filters.warranty)) return false;
    }
    if (filters.yearMin && Number(filters.yearMin) > 0) {
      const yr = Number(item.attributes.year || 0);
      if (yr < Number(filters.yearMin)) return false;
    }
    if (filters.kmMax && Number(filters.kmMax) > 0) {
      const km = Number(item.attributes.km || Infinity);
      if (km > Number(filters.kmMax)) return false;
    }
    if (filters.fuel) {
      const val = normalizeRo(String(item.attributes.fuel || ''));
      if (val !== normalizeRo(filters.fuel)) return false;
    }
    if (filters.gearbox) {
      const val = normalizeRo(String(item.attributes.gearbox || ''));
      if (val !== normalizeRo(filters.gearbox)) return false;
    }

    if (filters.dynamicAttributes) {
      for (const [key, filterVal] of Object.entries(filters.dynamicAttributes)) {
        if (!filterVal) continue;
        const raw = item.attributes[key];
        if (raw === undefined || raw === null) return false;
        const target = normalizeRo(filterVal);
        if (Array.isArray(raw)) {
          if (!raw.some((v) => normalizeRo(String(v)) === target)) return false;
        } else {
          if (normalizeRo(String(raw)) !== target) return false;
        }
      }
    }

    return true;
  });

  const mainCount = baseMatched.filter((i) => !i.is_accessory).length;
  const accessoryCount = baseMatched.filter((i) => i.is_accessory).length;

  // Step 2: separate main products vs accessories when requested
  const scope = filters.productScope || 'all';
  const scoped = baseMatched.filter((item) => {
    if (scope === 'main') return !item.is_accessory;
    if (scope === 'accessory') return item.is_accessory;
    return true;
  });

  // Step 3: sorting
  const sort = filters.sort || 'relevanta';
  const sorted = [...scoped].sort((a, b) => {
    if (sort === 'pret_asc') {
      return (
        convertPrice(a.price, a.currency, preferredCurrency) -
        convertPrice(b.price, b.currency, preferredCurrency)
      );
    }
    if (sort === 'pret_desc') {
      return (
        convertPrice(b.price, b.currency, preferredCurrency) -
        convertPrice(a.price, a.currency, preferredCurrency)
      );
    }
    if (sort === 'aproape' && centerCity) {
      return (distances[a.id] ?? 9999) - (distances[b.id] ?? 9999);
    }
    if (sort === 'noi') {
      return new Date(b.bumped_at).getTime() - new Date(a.bumped_at).getTime();
    }

    // Relevanță: boosted / promoted first (discrete priority), then main before accessory, then bumped_at
    const tierScore = (item: Listing) => {
      if (isListingPromoted(item)) {
        if (item.promotion_tier === 'boost_14d') return 3;
        if (item.promotion_tier === 'promoted_7d') return 2;
      }
      if (item.promotion_tier === 'bump') return 1;
      return 0;
    };
    const scoreDiff = tierScore(b) - tierScore(a);
    if (scoreDiff !== 0) return scoreDiff;

    if (scope === 'all' && a.is_accessory !== b.is_accessory) {
      return a.is_accessory ? 1 : -1;
    }

    return new Date(b.bumped_at).getTime() - new Date(a.bumped_at).getTime();
  });

  return {
    items: sorted,
    total: sorted.length,
    mainCount,
    accessoryCount,
    distances,
  };
}
