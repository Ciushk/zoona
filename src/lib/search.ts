import { isListingPubliclyVisible } from '@/lib/listing-visibility';
import { convertPrice, normalizeRo } from './diacritics';
import { getCategoryBySlug, normalizeSubcategorySlug, resolveListingCategory } from './categories';
import {
  getEffectiveListingStatus,
  isListingPromoted,
} from './listing-lifecycle';
import { distanceKm, findCityByNameOrSlug } from './locations';
import type { Listing, SearchFilters } from './types';

export { isListingPromoted };

export interface SearchResult {
  items: Listing[];
  total: number;
  mainCount: number;
  accessoryCount: number;
  distances: Record<string, number>;
}

function parseNumericAttr(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string') {
    const cleaned = raw.replace(/\s+/g, '').replace(',', '.');
    const match = cleaned.match(/-?\d+(\.\d+)?/);
    if (match) {
      const n = Number(match[0]);
      return Number.isFinite(n) ? n : null;
    }
  }
  return null;
}

const ACCESSORY_TERM =
  '(?:jante|janta|jande|jante|roti|roata|anvelope|anvelopa|cauciucuri|piese|piesa|accesorii|accesoriu|husa|huse|incarcator|incarcatoare|cablu|cabluri|folii protectie)';
const ACCESSORY_ANY = new RegExp('\\b' + ACCESSORY_TERM + '\\b');
const ACCESSORY_START = new RegExp(
  '^(?:(?:vand|vanzare|set|pereche|noi|nou|de|din|pentru|[0-9]+)\\s+)*' + ACCESSORY_TERM + '\\b'
);

export function isAccessoryListing(item: Listing): boolean {
  if (item.is_accessory) return true;
  const resolved = resolveListingCategory(item.category_id, item.subcategorySlug || item.subcategory);
  const category = normalizeRo(resolved.categorySlug || item.category_id || '');
  const subcat = normalizeRo(resolved.subcategorySlug || item.subcategorySlug || item.subcategory || '');

  if (category === 'piese-accesorii' || item.category_id === 'cat-piese') return true;
  if (
    subcat.startsWith('piese') ||
    subcat.startsWith('accesorii') ||
    subcat === 'jante-anvelope'
  ) {
    return true;
  }

  if (
    ['imobiliare', 'servicii', 'locuri-de-munca', 'cazare'].includes(category) ||
    ['cat-imobiliare', 'cat-servicii', 'cat-munca', 'cat-cazare'].includes(item.category_id)
  ) {
    return false;
  }

  // Ignore mentions of accessories included with a main product.
  let title = normalizeRo(item.title || '');
  title = title.replace(
    new RegExp('\\b(?:cu|include|inclusiv|fara|plus)\\s+(?:toate\\s+|si\\s+)?(?:\\d+\\s+)?' + ACCESSORY_TERM + '\\b.*'),
    ' '
  );
  title = title.replace(/[+&].*$/, (m) => (new RegExp(ACCESSORY_TERM).test(m) ? ' ' : m));
  title = title.replace(/[^a-z0-9]+/g, ' ').trim();

  if (category === 'auto' || item.category_id === 'cat-auto') {
    return ACCESSORY_START.test(title);
  }
  return ACCESSORY_ANY.test(title);
}

/**
 * Motor unificat de căutare și filtrare tolerant la diacritice.
 */
export function filterAndSortListings(
  allListings: Listing[],
  filters: SearchFilters
): SearchResult {
  const normalizedQuery = normalizeRo(filters.q || '');
  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  const targetCategory = getCategoryBySlug(filters.category);
  const legacyCenter = findCityByNameOrSlug(filters.city);
  const centerCity =
    filters.locationCenter ||
    (legacyCenter &&
    (!filters.county || normalizeRo(legacyCenter.county) === normalizeRo(filters.county))
      ? legacyCenter
      : undefined);
  const radius =
    filters.radiusKm === undefined || filters.radiusKm === null
      ? -1
      : Number(filters.radiusKm);
  const preferredCurrency = filters.currency || 'RON';
  const includeDesc = filters.searchInDescription !== false;

  const distances: Record<string, number> = {};

  // Step 1: filter by everything EXCEPT productScope so we can compute accurate tab counts
  const baseMatched = allListings.filter((item) => {
    if (!isListingPubliclyVisible(item)) return false;

    const resolvedCat = resolveListingCategory(
      item.category_id,
      item.subcategorySlug || item.subcategory
    );
    const effectiveCategoryId = resolvedCat.categoryId;

    if (targetCategory && effectiveCategoryId !== targetCategory.id) return false;
    if (!targetCategory && tokens.length === 0 && effectiveCategoryId === 'cat-munca') {
      return false;
    }

    if (filters.subcategory) {
      const itemSub = resolvedCat.subcategorySlug || item.subcategorySlug || item.subcategory || '';
      const normItemSub = normalizeSubcategorySlug(itemSub);
      const normFilterSub = normalizeSubcategorySlug(filters.subcategory);
      if (itemSub !== filters.subcategory && normItemSub !== normFilterSub) return false;
    }

    if (filters.county) {
      if (normalizeRo(item.county) !== normalizeRo(filters.county)) return false;
    }

    // Diacritic-insensitive token matching
    if (tokens.length > 0) {
      const haystack = normalizeRo(
        [
          item.title,
          includeDesc ? item.description : '',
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
    } else if (filters.city && filters.city !== 'Toată țara' && radius >= 0) {
      if (normalizeRo(item.city) !== normalizeRo(filters.city)) return false;
    }

    // Offer type filter (Toate / Cu preț / Schimb / Gratuit)
    if (filters.offerType && filters.offerType !== 'all') {
      if (filters.offerType === 'exchange' && item.priceType !== 'exchange') {
        return false;
      }
      if (
        filters.offerType === 'free' &&
        item.priceType !== 'free' &&
        !(item.price <= 0 && item.priceType !== 'exchange' && item.priceType !== 'on_request')
      ) {
        return false;
      }
      if (
        filters.offerType === 'priced' &&
        (item.price <= 0 ||
          item.priceType === 'free' ||
          item.priceType === 'on_request')
      ) {
        return false;
      }
    }

    // Price filters
    if (
      filters.withPriceOnly &&
      (item.price <= 0 ||
        item.priceType === 'free' ||
        item.priceType === 'on_request')
    ) {
      return false;
    }

    const priceInPreferred = convertPrice(item.price, item.currency, preferredCurrency);
    const hasMin =
      filters.minPrice !== undefined &&
      filters.minPrice !== null &&
      !Number.isNaN(filters.minPrice) &&
      filters.minPrice > 0;
    const hasMax =
      filters.maxPrice !== undefined &&
      filters.maxPrice !== null &&
      !Number.isNaN(filters.maxPrice) &&
      filters.maxPrice > 0;

    if (hasMin || hasMax) {
      if (
        item.priceType === 'on_request' &&
        item.category_id !== 'cat-munca' &&
        item.category_id !== 'locuri-de-munca'
      ) {
        return false;
      }
      const isJobItem =
        item.category_id === 'cat-munca' ||
        item.category_id === 'locuri-de-munca' ||
        item.salaryFrom !== undefined ||
        item.salaryTo !== undefined;
      if (isJobItem) {
        const salCurr = item.currency || 'RON';
        const rawLow = item.salaryFrom || item.salaryTo || item.price || 0;
        const rawHigh = item.salaryTo || item.salaryFrom || item.price || 0;
        if (rawLow <= 0 && rawHigh <= 0) {
          if (!filters.includeFreeOrNegotiable) return false;
        } else {
          const jobLow = convertPrice(rawLow, salCurr, preferredCurrency);
          const jobHigh = convertPrice(rawHigh, salCurr, preferredCurrency);
          if (hasMin && jobHigh < (filters.minPrice as number)) return false;
          if (hasMax && jobLow > (filters.maxPrice as number)) return false;
        }
      } else {
        if (
          item.priceType === 'on_request' ||
          (item.priceType === 'exchange' && item.price <= 0)
        ) {
          return false;
        }
        const isFreeOrNeg =
          item.priceType === 'free' ||
          item.price === 0 ||
          (item.priceType === 'exchange' && item.price <= 0);
        if (!(filters.includeFreeOrNegotiable && isFreeOrNeg)) {
          if (hasMin && priceInPreferred < (filters.minPrice as number)) return false;
          if (hasMax && priceInPreferred > (filters.maxPrice as number)) return false;
        }
      }
    }

    if (filters.conditions && filters.conditions.length > 0) {
      if (!item.condition || !filters.conditions.includes(item.condition)) return false;
    } else if (filters.condition && item.condition !== filters.condition) {
      return false;
    }

    if (filters.sellerType) {
      const listingIsBusiness =
        item.sellerType === 'business' ||
        (!item.sellerType && item.seller_type === 'firma');
      const filterWantsBusiness =
        filters.sellerType === 'firma' ||
        (filters.sellerType as string) === 'business';
      if (filterWantsBusiness !== listingIsBusiness) return false;
    }
    if (filters.shipsByCourier && !item.ships_by_courier) return false;
    if (filters.withPhotosOnly && item.images.length === 0) return false;

    // Legacy quick filters (kept for backward compatibility)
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
      const bh = parseNumericAttr(item.attributes.battery_health) ?? 0;
      if (bh < Number(filters.batteryMin)) return false;
    }
    if (filters.warranty) {
      const val = normalizeRo(String(item.attributes.warranty || ''));
      if (val !== normalizeRo(filters.warranty)) return false;
    }
    if (filters.yearMin && Number(filters.yearMin) > 0) {
      const yr = parseNumericAttr(item.attributes.year) ?? 0;
      if (yr < Number(filters.yearMin)) return false;
    }
    if (filters.kmMax && Number(filters.kmMax) > 0) {
      const km = parseNumericAttr(item.attributes.km) ?? Infinity;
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

    // Unified dynamic multi-select attributes
    if (filters.dynamicMultiAttributes) {
      const normalizeAttrVal = (attrKey: string, value: string): string => {
        const n = normalizeRo(value).trim();
        if (attrKey === 'rooms') {
          if (n === '2' || n === '2 camere') return '2 camere';
          if (n === '3' || n === '3 camere') return '3 camere';
          if (n === '4' || n === '4 camere' || n === '4+ camere') return '4 camere';
          if (n === '5' || n === '6+' || n === '5 camere' || n === '5+ camere' || n === '6+ camere') return '5+ camere';
        }
        if (attrKey === 'device_state') {
          if (n === 'nou sigilat' || n === 'nou / sigilat') return 'nou';
          if (n === 'folosit') return 'utilizat';
        }
        return n;
      };

      for (const [key, selectedList] of Object.entries(filters.dynamicMultiAttributes)) {
        if (!selectedList || selectedList.length === 0) continue;
        const raw =
          item.attributes[key] ??
          (key === 'device_state' ? item.attributes['item_state'] : undefined);
        if (raw === undefined || raw === null) return false;
        const targets = selectedList.map((v) => normalizeAttrVal(key, v));
        if (Array.isArray(raw)) {
          if (!raw.some((v) => targets.includes(normalizeAttrVal(key, String(v))))) return false;
        } else {
          if (!targets.includes(normalizeAttrVal(key, String(raw)))) return false;
        }
      }
    }

    // Unified dynamic range attributes (Min-Max)
    if (filters.dynamicRangeAttributes) {
      for (const [key, range] of Object.entries(filters.dynamicRangeAttributes)) {
        if (!range) continue;
        const hasRangeMin = range.min !== undefined && !Number.isNaN(range.min);
        const hasRangeMax = range.max !== undefined && !Number.isNaN(range.max);
        if (!hasRangeMin && !hasRangeMax) continue;
        const num = parseNumericAttr(item.attributes[key]);
        if (num === null) return false;
        if (hasRangeMin && num < (range.min as number)) return false;
        if (hasRangeMax && num > (range.max as number)) return false;
      }
    }

    // Single or comma-separated dynamicAttributes (backward compatible)
    if (filters.dynamicAttributes) {
      for (const [key, filterVal] of Object.entries(filters.dynamicAttributes)) {
        if (!filterVal) continue;
        const raw = item.attributes[key];
        if (raw === undefined || raw === null) return false;
        const targets = filterVal
          .split(',')
          .map((s) => normalizeRo(s.trim()))
          .filter(Boolean);
        if (targets.length === 0) continue;
        if (Array.isArray(raw)) {
          if (!raw.some((v) => targets.includes(normalizeRo(String(v))))) return false;
        } else {
          if (!targets.includes(normalizeRo(String(raw)))) return false;
        }
      }
    }

    return true;
  });

  const accessoryIds = new Set(baseMatched.filter(isAccessoryListing).map((i) => i.id));
  const accessoryCount = baseMatched.filter((i) => accessoryIds.has(i.id)).length;
  const mainCount = baseMatched.length - accessoryCount;

  // Step 2: separate main products vs accessories when requested
  const scope = filters.productScope || 'all';
  const scoped = baseMatched.filter((item) => {
    if (scope === 'main') return !accessoryIds.has(item.id);
    if (scope === 'accessory') return accessoryIds.has(item.id);
    return true;
  });

  // Step 3: sorting
  const sort = filters.sort || 'relevanta';
  const sorted = [...scoped].sort((a, b) => {
    if (
      (sort === 'pret_asc' || sort === 'pret_desc') &&
      (a.priceType === 'on_request' || b.priceType === 'on_request')
    ) {
      if (a.priceType === b.priceType) return 0;
      return a.priceType === 'on_request' ? 1 : -1;
    }
    if (sort === 'pret_asc') {
      const aUnpriced = a.priceType === 'on_request' || (a.priceType === 'exchange' && a.price <= 0);
      const bUnpriced = b.priceType === 'on_request' || (b.priceType === 'exchange' && b.price <= 0);
      if (aUnpriced !== bUnpriced) return aUnpriced ? 1 : -1;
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
      const distA = distances[a.id] ?? Number.POSITIVE_INFINITY;
      const distB = distances[b.id] ?? Number.POSITIVE_INFINITY;
      if (distA !== distB) return distA - distB;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    }
    if (sort === 'noi') {
      return new Date(b.bumped_at).getTime() - new Date(a.bumped_at).getTime();
    }

    // Relevanță: boosted / promoted first (discrete priority), then main before accessory, then bumped_at
    const tierScore = (item: Listing) => {
      if (isListingPromoted(item)) {
        if (item.promotion_tier === 'pro_30d' || item.promotion_tier === 'boost_14d') return 4;
        if (item.promotion_tier === 'standard_7d' || item.promotion_tier === 'promoted_7d') return 3;
        if (item.promotion_tier === 'start_3d') return 2;
      }
      return 0;
    };
    const scoreDiff = tierScore(b) - tierScore(a);
    if (scoreDiff !== 0) return scoreDiff;

    if (scope === 'all' && accessoryIds.has(a.id) !== accessoryIds.has(b.id)) {
      return accessoryIds.has(a.id) ? 1 : -1;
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
