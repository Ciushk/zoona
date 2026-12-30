import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { isListingPubliclyVisible } from '@/lib/listing-visibility';
import { filterAndSortListings } from '@/lib/search';
import { findLocality } from '@/lib/localities-server';
import { approximateListingPoint } from '@/lib/map-approx';
import { getCategoryMapStyle } from '@/lib/category-map-style';
import { resolveListingCategory } from '@/lib/categories';
import { formatListingPriceText } from '@/lib/diacritics';
import type { Currency, Listing, ListingCondition, SellerType, SortOption } from '@/lib/types';

export const dynamic = 'force-dynamic';

function splitList(value: string | null): string[] {
  if (!value) return [];
  return value.split(',').map((item) => item.trim()).filter(Boolean);
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ ok: false, items: [], error: 'Harta nu este disponibilă momentan.' }, { status: 503 });
  }

  let source: Listing[] = [];
  try {
    const snap = await adminDb.collection('listings').where('status', '==', 'active').limit(3000).get();
    source = snap.docs
      .map((doc) => ({ ...(doc.data() as Listing), id: doc.id }))
      .filter((item) => isListingPubliclyVisible(item));
  } catch {
    return NextResponse.json({ ok: false, items: [], error: 'Nu am putut încărca anunțurile pentru hartă.' }, { status: 500 });
  }

  const dynamicMultiAttributes: Record<string, string[]> = {};
  const dynamicRangeAttributes: Record<string, { min?: number; max?: number }> = {};
  searchParams.forEach((value, key) => {
    if (!key.startsWith('attr_') || !value) return;
    if (key.endsWith('_min')) {
      const name = key.slice(5, -4);
      const min = Number(value);
      if (Number.isFinite(min)) dynamicRangeAttributes[name] = { ...dynamicRangeAttributes[name], min };
      return;
    }
    if (key.endsWith('_max')) {
      const name = key.slice(5, -4);
      const max = Number(value);
      if (Number.isFinite(max)) dynamicRangeAttributes[name] = { ...dynamicRangeAttributes[name], max };
      return;
    }
    dynamicMultiAttributes[key.slice(5)] = splitList(value);
  });

  const city = searchParams.get('oras') || undefined;
  const county = searchParams.get('judet') || undefined;
  const conditions = splitList(searchParams.get('stari')) as ListingCondition[];
  const offer = searchParams.get('oferta');
  const offerType =
    offer === 'schimb' ? 'exchange' : offer === 'gratuit' ? 'free' : offer === 'cu_pret' ? 'priced' : 'all';

  const result = filterAndSortListings(source, {
    q: searchParams.get('q') || undefined,
    searchInDescription: searchParams.get('desc') !== '0',
    category: searchParams.get('categorie') || undefined,
    subcategory: searchParams.get('subcategorie') || undefined,
    city,
    county,
    locationCenter: city ? findLocality(city, county, true) : undefined,
    radiusKm: searchParams.get('raza') ? Number(searchParams.get('raza')) : -1,
    minPrice: searchParams.get('min') ? Number(searchParams.get('min')) : undefined,
    maxPrice: searchParams.get('max') ? Number(searchParams.get('max')) : undefined,
    currency: (searchParams.get('moneda') as Currency) || 'RON',
    includeFreeOrNegotiable: searchParams.get('neg_gratuit') === '1',
    withPriceOnly: searchParams.get('cu_pret') === '1',
    offerType,
    conditions: conditions.length > 0 ? conditions : undefined,
    sellerType: (searchParams.get('vanzator') as SellerType) || undefined,
    productScope: (searchParams.get('tip') as 'all' | 'main' | 'accessory') || 'all',
    shipsByCourier: searchParams.get('curier') === '1',
    withPhotosOnly: searchParams.get('poze') === '1',
    sort: (searchParams.get('sort') as SortOption) || 'relevanta',
    dynamicMultiAttributes: Object.keys(dynamicMultiAttributes).length ? dynamicMultiAttributes : undefined,
    dynamicRangeAttributes: Object.keys(dynamicRangeAttributes).length ? dynamicRangeAttributes : undefined,
  });

  const items = result.items.map((item) => {
    const resolved = resolveListingCategory(item.category_id, item.subcategorySlug || item.subcategory);
    const categoryId = resolved.categoryId || item.category_id;
    const style = getCategoryMapStyle(categoryId);
    const point = approximateListingPoint(item.id, item.city || '', item.county || '');
    const thumb =
      item.thumbnailUrl ||
      item.imageThumbs?.[0] ||
      item.images?.[0]?.thumbUrl ||
      item.images?.[0]?.url ||
      '';
    return {
      id: item.id,
      slug: item.slug,
      title: item.title,
      city: item.city,
      priceType: item.priceType || null,
      priceLabel:
        item.priceType === 'on_request'
          ? 'Preț la cerere'
          : formatListingPriceText(item, (searchParams.get('moneda') as Currency) || 'RON'),
      thumbnail: typeof thumb === 'string' && /^https?:\/\//i.test(thumb) ? thumb : '',
      categoryId,
      categoryLabel: style.label,
      icon: style.icon,
      color: style.color,
      lat: point.lat,
      lng: point.lng,
    };
  });

  return NextResponse.json(
    { ok: true, total: items.length, items },
    { headers: { 'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=30' } }
  );
}
