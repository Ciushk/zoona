import { getCategoryBySlug } from './categories';
import type { Listing, ListingCondition, SavedSearch, SearchFilters, SellerType } from './types';

export function savedSearchToFilters(s: SavedSearch): SearchFilters {
  const cat = s.category_slug ? getCategoryBySlug(s.category_slug) : undefined;
  const f = s.filters || {};

  const minRaw = f.minPrice ?? f.min;
  const maxRaw = f.maxPrice ?? f.max;
  const minPrice = minRaw !== undefined && minRaw !== '' ? Number(minRaw) : undefined;
  const maxPrice = maxRaw !== undefined && maxRaw !== '' ? Number(maxRaw) : undefined;

  const dynamicAttributes: Record<string, string> = {};
  const dynamicMultiAttributes: Record<string, string[]> = {};

  for (const [k, v] of Object.entries(f)) {
    if (k.startsWith('attr_') && v) {
      const attrKey = k.slice(5);
      if (v.includes(',')) {
        dynamicMultiAttributes[attrKey] = v
          .split(',')
          .map((part) => part.trim())
          .filter(Boolean);
      } else {
        dynamicAttributes[attrKey] = v;
      }
    }
  }

  return {
    q: s.query || undefined,
    category: cat?.slug || s.category_slug || undefined,
    subcategory: s.subcategory_slug || undefined,
    county: s.county || undefined,
    city: s.city || undefined,
    radiusKm: typeof s.radius_km === 'number' ? s.radius_km : undefined,
    minPrice: Number.isFinite(minPrice) ? minPrice : undefined,
    maxPrice: Number.isFinite(maxPrice) ? maxPrice : undefined,
    condition: (f.condition as ListingCondition | undefined) || undefined,
    sellerType: (f.sellerType as SellerType | undefined) || undefined,
    productScope:
      f.productScope === 'main' || f.productScope === 'accessory' ? f.productScope : undefined,
    shipsByCourier: f.shipsByCourier === '1' ? true : undefined,
    withPhotosOnly: f.withPhotosOnly === '1' ? true : undefined,
    ...(Object.keys(dynamicAttributes).length > 0 ? { dynamicAttributes } : {}),
    ...(Object.keys(dynamicMultiAttributes).length > 0 ? { dynamicMultiAttributes } : {}),
  };
}

export function buildSavedSearchHref(ss: SavedSearch): string {
  if (ss.url) return ss.url;
  const params = new URLSearchParams();
  if (ss.query) params.set('q', ss.query);
  if (ss.subcategory_slug) params.set('subcategorie', ss.subcategory_slug);
  if (ss.county) params.set('judet', ss.county);
  if (ss.city) params.set('oras', ss.city);
  if (ss.radius_km && ss.radius_km >= 0) params.set('raza', String(ss.radius_km));
  if (ss.filters?.minPrice || ss.filters?.min) {
    params.set('min', ss.filters.minPrice || ss.filters.min);
  }
  if (ss.filters?.maxPrice || ss.filters?.max) {
    params.set('max', ss.filters.maxPrice || ss.filters.max);
  }
  if (ss.filters?.sort && ss.filters.sort !== 'relevanta') params.set('sort', ss.filters.sort);
  if (ss.filters?.condition) params.set('stare', ss.filters.condition);
  if (ss.filters?.sellerType) params.set('vanzator', ss.filters.sellerType);
  if (ss.filters?.productScope && ss.filters.productScope !== 'all') {
    params.set('tip', ss.filters.productScope);
  }
  if (ss.filters?.shipsByCourier === '1') params.set('curier', '1');
  if (ss.filters?.withPhotosOnly === '1') params.set('poze', '1');
  Object.entries(ss.filters || {}).forEach(([k, v]) => {
    if (k.startsWith('attr_') && v) params.set(k, v);
  });
  const qs = params.toString();
  return ss.category_slug
    ? `/anunturi/${ss.category_slug}${qs ? `?${qs}` : ''}`
    : `/anunturi${qs ? `?${qs}` : ''}`;
}

export function getListingThumbnailUrl(listing: Listing): string | null {
  return (
    listing.thumbnailUrl ||
    listing.imageThumbs?.[0] ||
    listing.images?.[0]?.thumbUrl ||
    listing.images?.[0]?.url ||
    null
  );
}
