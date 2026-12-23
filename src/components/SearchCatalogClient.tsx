'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Bookmark,
  ChevronRight,
  Grid,
  List,
  Map as MapIcon,
  MapPin,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  CATEGORIES,
  getCategoryBySlug,
  getFilterFieldsForSelection,
  getSubcategoryBySlug,
} from '@/lib/categories';
import { getCategoryUx } from '@/lib/category-ux';
import { formatListingPriceText } from '@/lib/diacritics';
import {
  distanceKm,
  findCityByNameOrSlug,
  getCitiesByCounty,
  RADIUS_OPTIONS,
  ROMANIAN_CITIES,
  ROMANIAN_COUNTIES,
} from '@/lib/locations';
import { filterAndSortListings } from '@/lib/search';
import type { Listing, ListingCondition, SearchFilters, SellerType, SortOption } from '@/lib/types';
import {
  ADS_CONFIG,
  fetchActiveSponsoredAds,
  interleaveAds,
  type SponsoredAd,
} from '@/lib/ads';
import { InFeedAdCard } from './InFeedAdCard';
import { ListingCard } from './ListingCard';
import { LocationCombobox, useCountyCities } from './LocationCombobox';
import { useMarketplace } from './MarketplaceProvider';
import { detectSearchCategoryIntent } from '@/lib/search-intent';

interface SearchCatalogClientProps {
  initialCategorySlug?: string;
  initialCitySlug?: string;
}

const PAGE_SIZE = 12;

function shuffleWithSeed<T>(items: T[], seed: number): T[] {
  const arr = [...items];
  let s = (seed || 1) >>> 0;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const CONDITION_LABELS: Record<ListingCondition, string> = {
  nou: 'Nou',
  ca_nou: 'Ca nou',
  folosit: 'Folosit',
  defect: 'Pentru piese',
};

export function SearchCatalogClient({
  initialCategorySlug,
  initialCitySlug,
}: SearchCatalogClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const {
    ready,
    currentUser,
    listings,
    currency,
    saveSearch,
    selectedCity,
    setSelectedCity,
    gpsCity,
    gpsLoading,
    requestGpsLocation,
  } = useMarketplace();

  const hasExplicitLocationInUrl = Boolean(
    initialCitySlug || searchParams.get('oras') || searchParams.get('judet')
  );
  const initialCityObj = findCityByNameOrSlug(initialCitySlug || searchParams.get('oras'));

  const initialAllCats = searchParams.get('all_cats') === '1';
  const initialRawCategory = initialCategorySlug || searchParams.get('categorie') || '';
  const initialRawQ = searchParams.get('q') || '';
  const initialIntent =
    !initialRawCategory && !initialAllCats && initialRawQ
      ? detectSearchCategoryIntent(initialRawQ)
      : null;

  const [allCatsOverride, setAllCatsOverride] = useState(initialAllCats);
  const [autoCategoryApplied, setAutoCategoryApplied] = useState(
    searchParams.get('auto_cat') === '1' || initialIntent?.mode === 'auto_category'
  );

  const [q, setQ] = useState(
    initialIntent?.mode === 'exact_category' ? '' : initialRawQ
  );
  const [searchInDescription, setSearchInDescription] = useState(
    searchParams.get('desc') !== '0'
  );
  const [categorySlug, setCategorySlug] = useState(
    initialRawCategory || initialIntent?.categorySlug || ''
  );
  const [subcategorySlug, setSubcategorySlug] = useState(
    searchParams.get('subcategorie') || ''
  );
  const [county, setCounty] = useState(
    searchParams.get('judet') || initialCityObj?.county || ''
  );
  const [city, setCity] = useState(initialCityObj?.name || searchParams.get('oras') || 'Toată țara');
  const [radiusKm, setRadiusKm] = useState<number>(
    searchParams.get('raza') ? Number(searchParams.get('raza')) : initialCityObj ? 25 : -1
  );
  const headerLocationSynced = useRef(hasExplicitLocationInUrl);

  useEffect(() => {
    if (!ready || headerLocationSynced.current) return;
    headerLocationSynced.current = true;
    if (selectedCity && selectedCity !== 'Toată țara') {
      let cancelled = false;
      queueMicrotask(() => {
        if (cancelled) return;
        const matched = findCityByNameOrSlug(selectedCity);
        setCity(matched?.name || selectedCity);
        if (matched?.county) setCounty(matched.county);
        setRadiusKm(25);
      });
      return () => {
        cancelled = true;
      };
    }
  }, [ready, selectedCity]);

  const [minPrice, setMinPrice] = useState(searchParams.get('min') || '');
  const [maxPrice, setMaxPrice] = useState(searchParams.get('max') || '');
  const [includeFreeOrNegotiable, setIncludeFreeOrNegotiable] = useState(
    searchParams.get('neg_gratuit') === '1'
  );
  const [withPriceOnly, setWithPriceOnly] = useState(searchParams.get('cu_pret') === '1');
  const [offerType, setOfferType] = useState<'all' | 'priced' | 'exchange' | 'free'>(() => {
    const raw = (searchParams.get('oferta') || searchParams.get('tip_pret') || '').toLowerCase();
    if (raw === 'schimb' || raw === 'exchange') return 'exchange';
    if (raw === 'gratuit' || raw === 'free') return 'free';
    if (raw === 'cu_pret' || raw === 'priced') return 'priced';
    return 'all';
  });
  const [conditions, setConditions] = useState<ListingCondition[]>(() => {
    const multi = searchParams.get('stari');
    if (multi) {
      return multi.split(',').filter(Boolean) as ListingCondition[];
    }
    const single = searchParams.get('stare');
    return single ? [single as ListingCondition] : [];
  });
  const [sellerType, setSellerType] = useState<SellerType | ''>(
    (searchParams.get('vanzator') as SellerType | '') || ''
  );
  const [productScope, setProductScope] = useState<'all' | 'main' | 'accessory'>(
    (searchParams.get('tip') as 'all' | 'main' | 'accessory') || 'all'
  );
  const [shipsByCourier, setShipsByCourier] = useState(searchParams.get('curier') === '1');
  const [withPhotosOnly, setWithPhotosOnly] = useState(searchParams.get('poze') === '1');
  const [sort, setSort] = useState<SortOption>(
    (searchParams.get('sort') as SortOption) || 'relevanta'
  );

  // Unified dynamic multi-select & text attributes (attr_<key>=val1,val2)
  const [dynamicMultiAttrs, setDynamicMultiAttrs] = useState<Record<string, string[]>>(() => {
    const initial: Record<string, string[]> = {};
    searchParams.forEach((v, k) => {
      if (k.startsWith('attr_') && !k.endsWith('_min') && !k.endsWith('_max') && v) {
        initial[k.slice(5)] = v.split(',').map((s) => s.trim()).filter(Boolean);
      }
    });
    // Legacy URL parameter compatibility
    const legacyBrand = searchParams.get('brand');
    if (legacyBrand && !initial.brand) initial.brand = [legacyBrand];
    const legacyStorage = searchParams.get('stocare');
    if (legacyStorage && !initial.storage) initial.storage = [legacyStorage];
    const legacyWarranty = searchParams.get('garantie');
    if (legacyWarranty && !initial.warranty) initial.warranty = [legacyWarranty];
    const legacyFuel = searchParams.get('combustibil');
    if (legacyFuel && !initial.fuel) initial.fuel = [legacyFuel];
    const legacyGearbox = searchParams.get('cutie');
    if (legacyGearbox && !initial.gearbox) initial.gearbox = [legacyGearbox];
    return initial;
  });

  // Unified dynamic range attributes (attr_<key>_min, attr_<key>_max)
  const [dynamicRangeAttrs, setDynamicRangeAttrs] = useState<
    Record<string, { min?: string; max?: string }>
  >(() => {
    const initial: Record<string, { min?: string; max?: string }> = {};
    searchParams.forEach((v, k) => {
      if (!v) return;
      if (k.startsWith('attr_') && k.endsWith('_min')) {
        const key = k.slice(5, -4);
        initial[key] = { ...initial[key], min: v };
      } else if (k.startsWith('attr_') && k.endsWith('_max')) {
        const key = k.slice(5, -4);
        initial[key] = { ...initial[key], max: v };
      }
    });
    // Legacy range URL params
    const legacyBat = searchParams.get('baterie');
    if (legacyBat && !initial.battery_health?.min) {
      initial.battery_health = { ...initial.battery_health, min: legacyBat };
    }
    const legacyYearMin = searchParams.get('an_min');
    if (legacyYearMin && !initial.year?.min) {
      initial.year = { ...initial.year, min: legacyYearMin };
    }
    const legacyKmMax = searchParams.get('km_max');
    if (legacyKmMax && !initial.km?.max) {
      initial.km = { ...initial.km, max: legacyKmMax };
    }
    return initial;
  });

  const [optionSearch, setOptionSearch] = useState<Record<string, string>>({});

  const selectedCategoryObj = categorySlug ? getCategoryBySlug(categorySlug) : undefined;
  const activeCategoryUx = selectedCategoryObj
    ? getCategoryUx(selectedCategoryObj.id, subcategorySlug || undefined)
    : null;
  const showConditionFilter =
    !activeCategoryUx ||
    (activeCategoryUx.showGenericCondition && activeCategoryUx.interactionMode !== 'vehicle');
  const showCourierFilter = !activeCategoryUx || activeCategoryUx.showCourierOption;

  // UI state
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const [showMap, setShowMap] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [page, setPage] = useState(1);
  const isFirstRender = useRef(true);

  // Sync state -> URL query params without scroll jump
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (!searchInDescription) params.set('desc', '0');
    if (categorySlug && subcategorySlug) params.set('subcategorie', subcategorySlug);
    if (allCatsOverride && !categorySlug) params.set('all_cats', '1');
    if (autoCategoryApplied && categorySlug) params.set('auto_cat', '1');
    if (county) params.set('judet', county);
    if (city && city !== 'Toată țara') {
      params.set('oras', city);
      if (radiusKm >= 0) params.set('raza', String(radiusKm));
    }
    if (minPrice) params.set('min', minPrice);
    if (maxPrice) params.set('max', maxPrice);
    if (includeFreeOrNegotiable) params.set('neg_gratuit', '1');
    if (withPriceOnly) params.set('cu_pret', '1');
    if (offerType !== 'all') {
      params.set(
        'oferta',
        offerType === 'exchange' ? 'schimb' : offerType === 'free' ? 'gratuit' : 'cu_pret'
      );
    }
    if (conditions.length > 0) params.set('stari', conditions.join(','));
    if (sellerType) params.set('vanzator', sellerType);
    if (productScope !== 'all') params.set('tip', productScope);
    if (shipsByCourier) params.set('curier', '1');
    if (withPhotosOnly) params.set('poze', '1');
    if (sort && sort !== 'relevanta') params.set('sort', sort);

    Object.entries(dynamicMultiAttrs).forEach(([k, vals]) => {
      if (vals && vals.length > 0) params.set(`attr_${k}`, vals.join(','));
    });
    Object.entries(dynamicRangeAttrs).forEach(([k, r]) => {
      if (r?.min) params.set(`attr_${k}_min`, r.min);
      if (r?.max) params.set(`attr_${k}_max`, r.max);
    });

    const basePath = categorySlug ? `/anunturi/${categorySlug}` : '/anunturi';
    const qs = params.toString();
    const targetUrl = qs ? `${basePath}?${qs}` : basePath;
    const currentQs = searchParams.toString();
    const currentUrl = currentQs ? `${pathname}?${currentQs}` : pathname;

    if (targetUrl !== currentUrl) {
      router.replace(targetUrl, { scroll: false });
    }
  }, [
    q,
    searchInDescription,
    categorySlug,
    subcategorySlug,
    allCatsOverride,
    autoCategoryApplied,
    county,
    city,
    radiusKm,
    minPrice,
    maxPrice,
    includeFreeOrNegotiable,
    withPriceOnly,
    offerType,
    conditions,
    sellerType,
    productScope,
    shipsByCourier,
    withPhotosOnly,
    sort,
    dynamicMultiAttrs,
    dynamicRangeAttrs,
    pathname,
    router,
    searchParams,
  ]);

  const activeCategory = getCategoryBySlug(categorySlug);
  const activeSubcategory = getSubcategoryBySlug(categorySlug, subcategorySlug);
  const unifiedFilterFields = useMemo(
    () => getFilterFieldsForSelection(categorySlug, subcategorySlug),
    [categorySlug, subcategorySlug]
  );
  const { cities: loadedCountyCities, loading: countyCitiesLoading } = useCountyCities(county);
  const availableCities = useMemo(
    () => (county ? loadedCountyCities : ROMANIAN_CITIES),
    [county, loadedCountyCities]
  );

  const filters: SearchFilters = useMemo(() => {
    const parsedRanges: Record<string, { min?: number; max?: number }> = {};
    for (const [k, r] of Object.entries(dynamicRangeAttrs)) {
      const min = r?.min ? Number(r.min) : undefined;
      const max = r?.max ? Number(r.max) : undefined;
      if ((min !== undefined && !Number.isNaN(min)) || (max !== undefined && !Number.isNaN(max))) {
        parsedRanges[k] = { min, max };
      }
    }
    return {
      q,
      searchInDescription,
      category: categorySlug || undefined,
      subcategory: subcategorySlug || undefined,
      county: county || undefined,
      city: city && city !== 'Toată țara' ? city : undefined,
      radiusKm: city && city !== 'Toată țara' ? radiusKm : -1,
      minPrice: minPrice ? Number(minPrice) : undefined,
      maxPrice: maxPrice ? Number(maxPrice) : undefined,
      currency,
      includeFreeOrNegotiable,
      withPriceOnly,
      offerType,
      conditions: conditions.length > 0 ? conditions : undefined,
      sellerType,
      productScope,
      shipsByCourier,
      withPhotosOnly,
      sort,
      dynamicMultiAttributes:
        Object.keys(dynamicMultiAttrs).length > 0 ? dynamicMultiAttrs : undefined,
      dynamicRangeAttributes:
        Object.keys(parsedRanges).length > 0 ? parsedRanges : undefined,
    };
  }, [
    q,
    searchInDescription,
    categorySlug,
    subcategorySlug,
    county,
    city,
    radiusKm,
    minPrice,
    maxPrice,
    currency,
    includeFreeOrNegotiable,
    withPriceOnly,
    offerType,
    conditions,
    sellerType,
    productScope,
    shipsByCourier,
    withPhotosOnly,
    sort,
    dynamicMultiAttrs,
    dynamicRangeAttrs,
  ]);

  const result = useMemo(() => filterAndSortListings(listings, filters), [listings, filters]);
  const hasLocationFilter = Boolean((city && city !== 'Toată țara') || county);
  const isJobsSearch = categorySlug === 'locuri-de-munca';

  const nationwideResult = useMemo(() => {
    if (!hasLocationFilter) return result;
    return filterAndSortListings(listings, {
      ...filters,
      county: undefined,
      city: undefined,
      radiusKm: -1,
    });
  }, [listings, filters, hasLocationFilter, result]);

  const similarOtherCities = useMemo(() => {
    if (!ready || !hasLocationFilter || result.total > 0 || nationwideResult.total === 0) {
      return { items: [] as Listing[], distances: {} as Record<string, number> };
    }

    const fallbackRefCityName =
      city && city !== 'Toată țara'
        ? city
        : county
        ? getCitiesByCounty(county)[0]?.name || gpsCity || selectedCity
        : gpsCity || selectedCity;
    const refCityObj = findCityByNameOrSlug(fallbackRefCityName);

    const distances: Record<string, number> = {};
    const withDist = nationwideResult.items.map((item) => {
      const dist = refCityObj
        ? distanceKm(refCityObj.lat, refCityObj.lng, item.lat, item.lng)
        : 0;
      distances[item.id] = dist;
      return { item, dist };
    });

    withDist.sort((a, b) => a.dist - b.dist);

    return {
      items: withDist.slice(0, 6).map((entry) => entry.item),
      distances,
    };
  }, [ready, hasLocationFilter, result.total, nationwideResult, city, county, gpsCity, selectedCity]);

  const displayResult = result;
  const extraNationwide = useMemo(() => {
    if (!hasLocationFilter) return 0;
    return Math.max(0, nationwideResult.total - result.total);
  }, [hasLocationFilter, nationwideResult.total, result.total]);
  const totalPages = Math.max(1, Math.ceil(displayResult.items.length / PAGE_SIZE));
  const paginatedItems = displayResult.items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const locationFallbackLabel = useMemo(() => {
    if (city && city !== 'Toată țara') {
      return radiusKm > 0 ? `${city} (+${radiusKm} km)` : city;
    }
    if (county) return county;
    return gpsCity || selectedCity || 'zona selectată';
  }, [city, radiusKm, county, gpsCity, selectedCity]);

  const [sponsoredAds, setSponsoredAds] = useState<SponsoredAd[]>([]);

  useEffect(() => {
    if (!ADS_CONFIG.enabled) return;
    let cancelled = false;
    fetchActiveSponsoredAds({
      categorySlug: categorySlug || undefined,
      county: county || undefined,
    }).then((ads) => {
      if (!cancelled) setSponsoredAds(ads);
    });
    return () => {
      cancelled = true;
    };
  }, [categorySlug, county]);

  const feedItems = useMemo(() => interleaveAds(paginatedItems), [paginatedItems]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setPage(1);
    });
    return () => {
      cancelled = true;
    };
  }, [filters]);

  const resetFilters = () => {
    setSubcategorySlug('');
    setCounty('');
    setCity('Toată țara');
    setRadiusKm(-1);
    setDynamicMultiAttrs({});
    setDynamicRangeAttrs({});
    setOptionSearch({});
    setMinPrice('');
    setMaxPrice('');
    setIncludeFreeOrNegotiable(false);
    setWithPriceOnly(false);
    setOfferType('all');
    setConditions([]);
    setSellerType('');
    setProductScope('all');
    setShipsByCourier(false);
    setWithPhotosOnly(false);
  };

  const handleSaveSearch = () => {
    const sortLabels: Record<SortOption, string> = {
      relevanta: 'Relevanță',
      noi: 'Cele mai noi',
      pret_asc: 'Preț crescător',
      pret_desc: 'Preț descrescător',
      aproape: 'Cele mai aproape',
    };
    const currSymbol = currency === 'EUR' ? '€' : 'lei';
    const summaryParts: string[] = [];

    if (activeCategory) {
      summaryParts.push(
        activeSubcategory
          ? `${activeCategory.name} › ${activeSubcategory.name}`
          : activeCategory.name
      );
    } else if (!q.trim()) {
      summaryParts.push('Toate anunțurile');
    }
    if (q.trim()) summaryParts.push(`„${q.trim()}”`);
    if (city && city !== 'Toată țara') {
      summaryParts.push(`${city}${radiusKm > 0 ? ` (+${radiusKm} km)` : ''}`);
    } else if (county) {
      summaryParts.push(`Jud. ${county}`);
    }
    if (minPrice || maxPrice) {
      const minStr = minPrice ? Number(minPrice).toLocaleString('ro-RO') : '0';
      const maxStr = maxPrice ? Number(maxPrice).toLocaleString('ro-RO') : '∞';
      summaryParts.push(`${minStr}–${maxStr} ${currSymbol}`);
    }
    if (sort && sort !== 'relevanta') {
      summaryParts.push(sortLabels[sort]);
    }
    if (conditions.length > 0) {
      summaryParts.push(`Stare: ${conditions.map((c) => CONDITION_LABELS[c]).join(', ')}`);
    }
    if (sellerType) summaryParts.push(sellerType === 'firma' ? 'Firmă' : 'Persoană fizică');
    if (withPhotosOnly) summaryParts.push('Doar cu poze');
    if (withPriceOnly) summaryParts.push('Doar cu preț');
    if (shipsByCourier) summaryParts.push('Trimite prin curier');

    Object.entries(dynamicMultiAttrs).forEach(([k, vals]) => {
      if (!vals || vals.length === 0) return;
      const field = unifiedFilterFields.find((f) => f.key === k);
      summaryParts.push(`${field?.label || k}: ${vals.join(', ')}`);
    });
    Object.entries(dynamicRangeAttrs).forEach(([k, r]) => {
      if (!r?.min && !r?.max) return;
      const field = unifiedFilterFields.find((f) => f.key === k);
      const unit = field?.unit ? ` ${field.unit}` : '';
      const rangeStr = r.min && r.max ? `${r.min}–${r.max}${unit}` : r.min ? `min ${r.min}${unit}` : `max ${r.max}${unit}`;
      summaryParts.push(`${field?.label || k}: ${rangeStr}`);
    });

    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (!searchInDescription) params.set('desc', '0');
    if (categorySlug && subcategorySlug) params.set('subcategorie', subcategorySlug);
    if (county) params.set('judet', county);
    if (city && city !== 'Toată țara') {
      params.set('oras', city);
      if (radiusKm >= 0) params.set('raza', String(radiusKm));
    }
    if (minPrice) params.set('min', minPrice);
    if (maxPrice) params.set('max', maxPrice);
    if (includeFreeOrNegotiable) params.set('neg_gratuit', '1');
    if (withPriceOnly) params.set('cu_pret', '1');
    if (conditions.length > 0) params.set('stari', conditions.join(','));
    if (sellerType) params.set('vanzator', sellerType);
    if (productScope !== 'all') params.set('tip', productScope);
    if (shipsByCourier) params.set('curier', '1');
    if (withPhotosOnly) params.set('poze', '1');
    if (sort && sort !== 'relevanta') params.set('sort', sort);

    const serializedDynamic: Record<string, string> = {};
    Object.entries(dynamicMultiAttrs).forEach(([k, vals]) => {
      if (vals && vals.length > 0) {
        const joined = vals.join(',');
        params.set(`attr_${k}`, joined);
        serializedDynamic[`attr_${k}`] = joined;
      }
    });
    Object.entries(dynamicRangeAttrs).forEach(([k, r]) => {
      if (r?.min) {
        params.set(`attr_${k}_min`, r.min);
        serializedDynamic[`attr_${k}_min`] = r.min;
      }
      if (r?.max) {
        params.set(`attr_${k}_max`, r.max);
        serializedDynamic[`attr_${k}_max`] = r.max;
      }
    });

    const qs = params.toString();
    const fullUrl = categorySlug
      ? `/anunturi/${categorySlug}${qs ? `?${qs}` : ''}`
      : `/anunturi${qs ? `?${qs}` : ''}`;

    saveSearch({
      label: summaryParts.join(' · '),
      query: q.trim(),
      category_slug: categorySlug || undefined,
      subcategory_slug: subcategorySlug || undefined,
      county: county || undefined,
      city: city !== 'Toată țara' ? city : undefined,
      radius_km: radiusKm,
      url: fullUrl,
      filters: {
        summary: summaryParts.join(' · '),
        currency,
        sort,
        productScope,
        stari: conditions.join(','),
        sellerType,
        minPrice,
        maxPrice,
        shipsByCourier: shipsByCourier ? '1' : '',
        withPhotosOnly: withPhotosOnly ? '1' : '',
        withPriceOnly: withPriceOnly ? '1' : '',
        ...serializedDynamic,
      },
    });
  };

  const handleCategoryChange = (slug: string) => {
    setCategorySlug(slug);
    setSubcategorySlug('');
    setDynamicMultiAttrs({});
    setDynamicRangeAttrs({});
    setOptionSearch({});
  };

  const activeChips = useMemo(() => {
    const chips: { id: string; label: string; onRemove: () => void }[] = [];
    if (activeSubcategory) {
      chips.push({
        id: 'subcat',
        label: activeSubcategory.name,
        onRemove: () => {
          setSubcategorySlug('');
          setDynamicMultiAttrs({});
          setDynamicRangeAttrs({});
        },
      });
    }
    if (city && city !== 'Toată țara') {
      chips.push({
        id: 'city',
        label: `${city}${radiusKm > 0 ? ` +${radiusKm} km` : ''}`,
        onRemove: () => {
          setCity('Toată țara');
          setCounty('');
          setRadiusKm(-1);
        },
      });
    } else if (county) {
      chips.push({
        id: 'county',
        label: `Jud. ${county}`,
        onRemove: () => setCounty(''),
      });
    }
    if (minPrice || maxPrice) {
      const sym = currency === 'EUR' ? '€' : 'RON';
      chips.push({
        id: 'price',
        label: `${minPrice || '0'}–${maxPrice || '∞'} ${sym}`,
        onRemove: () => {
          setMinPrice('');
          setMaxPrice('');
        },
      });
    }
    conditions.forEach((c) => {
      chips.push({
        id: `cond-${c}`,
        label: `Stare: ${CONDITION_LABELS[c]}`,
        onRemove: () => setConditions((prev) => prev.filter((item) => item !== c)),
      });
    });
    if (sellerType) {
      chips.push({
        id: 'seller',
        label: sellerType === 'firma' ? 'Firmă' : 'Persoană fizică',
        onRemove: () => setSellerType(''),
      });
    }
    if (withPhotosOnly) {
      chips.push({
        id: 'photos',
        label: 'Doar cu poze',
        onRemove: () => setWithPhotosOnly(false),
      });
    }
    if (offerType !== 'all') {
      const offerLabels: Record<'priced' | 'exchange' | 'free', string> = {
        priced: 'Cu preț',
        exchange: 'Doar la schimb',
        free: 'Gratuit',
      };
      chips.push({
        id: 'offer-type',
        label: offerLabels[offerType],
        onRemove: () => setOfferType('all'),
      });
    }
    if (withPriceOnly) {
      chips.push({
        id: 'with-price',
        label: 'Doar cu preț',
        onRemove: () => setWithPriceOnly(false),
      });
    }
    if (shipsByCourier) {
      chips.push({
        id: 'courier',
        label: 'Trimite prin curier',
        onRemove: () => setShipsByCourier(false),
      });
    }
    Object.entries(dynamicMultiAttrs).forEach(([k, vals]) => {
      if (!vals || vals.length === 0) return;
      const field = unifiedFilterFields.find((f) => f.key === k);
      chips.push({
        id: `multi-${k}`,
        label: `${field?.label || k}: ${vals.join(', ')}`,
        onRemove: () =>
          setDynamicMultiAttrs((prev) => {
            const next = { ...prev };
            delete next[k];
            return next;
          }),
      });
    });
    Object.entries(dynamicRangeAttrs).forEach(([k, r]) => {
      if (!r?.min && !r?.max) return;
      const field = unifiedFilterFields.find((f) => f.key === k);
      const unit = field?.unit ? ` ${field.unit}` : '';
      const rangeStr =
        r.min && r.max
          ? `${r.min}–${r.max}${unit}`
          : r.min
          ? `min ${r.min}${unit}`
          : `max ${r.max}${unit}`;
      chips.push({
        id: `range-${k}`,
        label: `${field?.label || k}: ${rangeStr}`,
        onRemove: () =>
          setDynamicRangeAttrs((prev) => {
            const next = { ...prev };
            delete next[k];
            return next;
          }),
      });
    });
    return chips;
  }, [
    activeSubcategory,
    city,
    county,
    radiusKm,
    minPrice,
    maxPrice,
    currency,
    conditions,
    sellerType,
    withPhotosOnly,
    withPriceOnly,
    shipsByCourier,
    dynamicMultiAttrs,
    dynamicRangeAttrs,
    unifiedFilterFields,
  ]);

  const activeFilterCount = activeChips.length;

  const mapCenter = useMemo(() => {
    if (city && city !== 'Toată țara') {
      const found = findCityByNameOrSlug(city);
      if (found) {
        return { name: found.name, lat: found.lat, lng: found.lng, latSpan: 0.2, lngSpan: 0.35 };
      }
    }
    if (county) {
      const countySeat = getCitiesByCounty(county)[0];
      if (countySeat) {
        return {
          name: `Județul ${county}`,
          lat: countySeat.lat,
          lng: countySeat.lng,
          latSpan: 0.45,
          lngSpan: 0.7,
        };
      }
    }
    return { name: 'România', lat: 45.9432, lng: 24.9668, latSpan: 2.2, lngSpan: 3.4 };
  }, [city, county]);

  const toggleCondition = (val: ListingCondition) => {
    setConditions((prev) =>
      prev.includes(val) ? prev.filter((item) => item !== val) : [...prev, val]
    );
  };

  const toggleDynamicMulti = (key: string, opt: string) => {
    setDynamicMultiAttrs((prev) => {
      const current = prev[key] || [];
      const next = current.includes(opt)
        ? current.filter((v) => v !== opt)
        : [...current, opt];
      if (next.length === 0) {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      }
      return { ...prev, [key]: next };
    });
  };

  const filterControls = (
    <div className="space-y-5">
      {/* Category */}
      <div>
        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]">
          Categorie
        </label>
        <select
          value={categorySlug}
          onChange={(e) => handleCategoryChange(e.target.value)}
          className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2.5 text-sm text-[var(--text)]"
        >
          <option value="">Toate categoriile</option>
          {CATEGORIES.map((cat) => (
            <option key={cat.id} value={cat.slug}>
              {cat.name}
            </option>
          ))}
        </select>
      </div>

      {/* Subcategory (dropdown + quick pills) */}
      {activeCategory && activeCategory.subcategories.length > 0 && (
        <div className="space-y-2">
          <label className="block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]">
            Subcategorie
          </label>
          <select
            value={subcategorySlug}
            onChange={(e) => {
              setSubcategorySlug(e.target.value);
              setDynamicMultiAttrs({});
              setDynamicRangeAttrs({});
              setOptionSearch({});
            }}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2.5 text-sm text-[var(--text)]"
          >
            <option value="">Toate subcategoriile</option>
            {activeCategory.subcategories.map((sub) => (
              <option key={sub.slug} value={sub.slug}>
                {sub.name}
              </option>
            ))}
          </select>
          {!isJobsSearch && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {activeCategory.subcategories.map((sub) => {
                const active = subcategorySlug === sub.slug;
                return (
                  <button
                    key={sub.slug}
                    type="button"
                    onClick={() => {
                      setSubcategorySlug(active ? '' : sub.slug);
                      setDynamicMultiAttrs({});
                      setDynamicRangeAttrs({});
                    }}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                      active
                        ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:border-[var(--primary)]/40'
                    }`}
                  >
                    {sub.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Location & Radius (2-step) — top bar already provides location on jobs */}
      {!isJobsSearch && (
        <div className="space-y-2">
          <label className="block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]">
            Zonă & Rază
          </label>
          <LocationCombobox
            title="Alege județul"
            value={county}
            placeholder="Toate județele"
            searchPlaceholder="Caută județul..."
            ariaLabel="Județ"
            options={[
              { value: '', label: 'Toate județele' },
              ...ROMANIAN_COUNTIES.map((c) => ({ value: c, label: c })),
            ]}
            onChange={(nextCounty) => {
              setCounty(nextCounty);
              setCity('Toată țara');
              setRadiusKm(-1);
            }}
            triggerClassName="bg-[var(--surface-muted)]"
          />

          {county && (
            <LocationCombobox
              title={`Alege orașul / satul (${county})`}
              value={city === 'Toată țara' ? '' : city}
              placeholder={`Tot județul ${county}`}
              searchPlaceholder="Caută oraș, comună sau sat..."
              loading={countyCitiesLoading}
              ariaLabel="Oraș / Sat / Sector"
              options={[
                { value: '', label: `Tot județul ${county}` },
                ...availableCities.map((c) => ({ value: c.name, label: c.name })),
              ]}
              onChange={(val) => {
                if (!val) {
                  setCity('Toată țara');
                  setRadiusKm(-1);
                } else {
                  setCity(val);
                  if (radiusKm < 0) setRadiusKm(25);
                }
              }}
              triggerClassName="bg-[var(--surface-muted)]"
            />
          )}

          {city && city !== 'Toată țara' && (
            <select
              value={String(radiusKm)}
              onChange={(e) => setRadiusKm(Number(e.target.value))}
              aria-label="Rază km"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-xs font-medium text-[var(--text)]"
            >
              {RADIUS_OPTIONS.map((r) => (
                <option key={r.value} value={String(r.value)}>
                  {r.label}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {/* Offer Type + Price (hidden for jobs, which use salary range) */}
      {!isJobsSearch && (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]">
              Tip ofertă
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'all', label: 'Toate' },
                  { id: 'priced', label: 'Cu preț' },
                  { id: 'exchange', label: 'Schimb' },
                  { id: 'free', label: 'Gratuit' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setOfferType(opt.id)}
                  className={`rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                    offerType === opt.id
                      ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                      : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)] hover:border-[var(--primary)]/40 hover:text-[var(--text)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
          <label className="block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]">
            Preț ({currency === 'EUR' ? '€' : 'lei'})
          </label>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min="0"
              placeholder="Min"
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--text)]"
            />
            <input
              type="number"
              min="0"
              placeholder="Max"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--text)]"
            />
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-muted)]">
            <input
              type="checkbox"
              checked={includeFreeOrNegotiable}
              onChange={(e) => setIncludeFreeOrNegotiable(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-[var(--primary)]"
            />
            <span>Include negociabil / gratuit</span>
          </label>
          </div>
        </div>
      )}

      {/* Unified Dynamic Category & Subcategory Filters */}
      {unifiedFilterFields.length > 0 && (
        <div className="space-y-3.5 rounded-2xl border border-[var(--border)] bg-[var(--primary-soft)]/40 p-3">
          <p className="text-xs font-bold text-[var(--primary)]">
            Filtre {activeSubcategory?.name || activeCategory?.name}
          </p>
          <div className="space-y-3">
            {unifiedFilterFields.map((field) => {
              const isRange =
                field.filterType === 'range' ||
                field.type === 'range' ||
                field.type === 'number';

              if (isRange) {
                const currentRange = dynamicRangeAttrs[field.key] || {};
                return (
                  <div key={field.key} className="space-y-1">
                    <label className="block text-[11px] font-semibold text-[var(--text-muted)]">
                      {field.label}
                      {field.unit ? ` (${field.unit})` : ''}
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="number"
                        value={currentRange.min || ''}
                        onChange={(e) =>
                          setDynamicRangeAttrs((prev) => ({
                            ...prev,
                            [field.key]: { ...prev[field.key], min: e.target.value },
                          }))
                        }
                        placeholder="Min"
                        aria-label={`${field.label} minim`}
                        className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-xs text-[var(--text)]"
                      />
                      <input
                        type="number"
                        value={currentRange.max || ''}
                        onChange={(e) =>
                          setDynamicRangeAttrs((prev) => ({
                            ...prev,
                            [field.key]: { ...prev[field.key], max: e.target.value },
                          }))
                        }
                        placeholder="Max"
                        aria-label={`${field.label} maxim`}
                        className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-xs text-[var(--text)]"
                      />
                    </div>
                  </div>
                );
              }

              if (field.type === 'boolean' || field.filterType === 'boolean') {
                const checked = (dynamicMultiAttrs[field.key] || []).includes('true');
                return (
                  <label
                    key={field.key}
                    className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--text)]"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setDynamicMultiAttrs((prev) => {
                          const next = { ...prev };
                          if (e.target.checked) next[field.key] = ['true'];
                          else delete next[field.key];
                          return next;
                        })
                      }
                      className="h-4 w-4 accent-[var(--primary)]"
                    />
                    <span>{field.label}</span>
                  </label>
                );
              }

              if (field.options && field.options.length > 0) {
                const selected = dynamicMultiAttrs[field.key] || [];
                const filterTxt = (optionSearch[field.key] || '').toLowerCase();
                const visibleOpts = filterTxt
                  ? field.options.filter((o) => o.toLowerCase().includes(filterTxt))
                  : field.options;

                return (
                  <div key={field.key} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] font-semibold text-[var(--text-muted)]">
                        {field.label}
                        {selected.length > 0 ? ` (${selected.length})` : ''}
                      </label>
                      {selected.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setDynamicMultiAttrs((prev) => {
                              const next = { ...prev };
                              delete next[field.key];
                              return next;
                            })
                          }
                          className="text-[10px] font-bold text-[var(--primary)] hover:underline"
                        >
                          Șterge
                        </button>
                      )}
                    </div>
                    {field.options.length > 10 && (
                      <input
                        type="text"
                        value={optionSearch[field.key] || ''}
                        onChange={(e) =>
                          setOptionSearch((prev) => ({
                            ...prev,
                            [field.key]: e.target.value,
                          }))
                        }
                        placeholder={`Caută ${field.label.toLowerCase()}...`}
                        className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)]"
                      />
                    )}
                    <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto py-0.5">
                      {visibleOpts.map((opt) => {
                        const active = selected.includes(opt);
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => toggleDynamicMulti(field.key, opt)}
                            className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                              active
                                ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:border-[var(--primary)]/50'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              }

              const val = (dynamicMultiAttrs[field.key] || [])[0] || '';
              return (
                <div key={field.key}>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                    {field.label}
                    {field.unit ? ` (${field.unit})` : ''}
                  </label>
                  <input
                    type="text"
                    value={val}
                    placeholder={field.placeholder || field.label}
                    onChange={(e) =>
                      setDynamicMultiAttrs((prev) => {
                        const next = { ...prev };
                        if (e.target.value) next[field.key] = [e.target.value];
                        else delete next[field.key];
                        return next;
                      })
                    }
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text)]"
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Condition (multi-select) */}
      {showConditionFilter && (
        <div>
          <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]">
            Stare produs
          </label>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(CONDITION_LABELS) as ListingCondition[]).map((c) => {
              const active = conditions.includes(c);
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => toggleCondition(c)}
                  className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                    active
                      ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)]'
                  }`}
                >
                  {active ? `✓ ${CONDITION_LABELS[c]}` : CONDITION_LABELS[c]}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Seller Type */}
      <div>
        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]">
          {activeCategoryUx ? activeCategoryUx.sellerLabel : 'Vânzător'}
        </label>
        <select
          value={sellerType}
          onChange={(e) => setSellerType(e.target.value as SellerType | '')}
          className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2.5 text-sm text-[var(--text)]"
        >
          <option value="">Toți</option>
          <option value="persoana_fizica">Persoană fizică</option>
          <option value="firma">Firmă</option>
        </select>
      </div>

      {/* Handover & Photos toggles */}
      <div className="space-y-2.5 border-t border-[var(--border)] pt-4">
        <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[var(--text)]">
          <input
            type="checkbox"
            checked={withPhotosOnly}
            onChange={(e) => setWithPhotosOnly(e.target.checked)}
            className="h-4 w-4 rounded accent-[var(--primary)]"
          />
          <span>Doar anunțuri cu poze</span>
        </label>
        {!isJobsSearch && (
          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[var(--text)]">
            <input
              type="checkbox"
              checked={withPriceOnly}
              onChange={(e) => setWithPriceOnly(e.target.checked)}
              className="h-4 w-4 rounded accent-[var(--primary)]"
            />
            <span>Doar cu preț afișat</span>
          </label>
        )}
        {showCourierFilter && (
          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[var(--text)]">
            <input
              type="checkbox"
              checked={shipsByCourier}
              onChange={(e) => setShipsByCourier(e.target.checked)}
              className="h-4 w-4 rounded accent-[var(--primary)]"
            />
            <span>{activeCategoryUx?.courierOptionLabel || 'Trimite și prin curier'} (la înțelegere)</span>
          </label>
        )}
      </div>

      {activeFilterCount > 0 && (
        <button
          type="button"
          onClick={resetFilters}
          className="w-full rounded-xl border border-[var(--border)] py-2 text-xs font-semibold text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)]"
        >
          Resetează filtrele ({activeFilterCount})
        </button>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-6">
      {/* Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1 text-xs text-[var(--text-muted)]">
        <Link href="/" className="hover:text-[var(--primary)]">Acasă</Link>
        <ChevronRight className="h-3.5 w-3.5 text-[var(--text-subtle)]" />
        <Link href="/anunturi" className="hover:text-[var(--primary)]">Anunțuri</Link>
        {activeCategory && (
          <>
            <ChevronRight className="h-3.5 w-3.5 text-[var(--text-subtle)]" />
            <span className="font-medium text-[var(--text)]">{activeCategory.name}</span>
          </>
        )}
        {city && city !== 'Toată țara' && (
          <>
            <ChevronRight className="h-3.5 w-3.5 text-[var(--text-subtle)]" />
            <span className="font-medium text-[var(--text)]">{city}</span>
          </>
        )}
      </nav>

      {/* Top search & location bar */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-sm sm:p-4">
        <div
          className={`grid grid-cols-1 gap-2 ${
            county ? 'sm:grid-cols-[1fr_180px_180px_130px]' : 'sm:grid-cols-[1fr_200px_140px]'
          }`}
        >
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-subtle)]" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !categorySlug && !allCatsOverride) {
                  const intent = detectSearchCategoryIntent(q);
                  if (intent?.mode === 'exact_category') {
                    setCategorySlug(intent.categorySlug);
                    setSubcategorySlug('');
                    setQ('');
                    setAutoCategoryApplied(false);
                  } else if (intent?.mode === 'auto_category') {
                    setCategorySlug(intent.categorySlug);
                    setSubcategorySlug('');
                    setAutoCategoryApplied(true);
                  }
                }
              }}
              placeholder="Caută (fără diacritice: masina, constanta, iphone 14...)"
              className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] pl-9 pr-3 text-sm text-[var(--text)]"
            />
          </div>

          <LocationCombobox
            id="catalog-county-select"
            title="Alege județul sau locația"
            value={county || (city === 'Toată țara' ? '' : '__gps__')}
            placeholder="Toată țara"
            searchPlaceholder="Caută județul..."
            ariaLabel="Locație sau județ"
            options={[
              { value: '', label: 'Toată țara' },
              {
                value: '__gps__',
                label: gpsLoading
                  ? 'Se detectează locația...'
                  : gpsCity
                  ? `Folosește locația mea (${gpsCity})`
                  : 'Folosește locația mea (GPS)',
              },
              ...ROMANIAN_COUNTIES.map((c) => ({ value: c, label: c })),
            ]}
            onChange={async (val) => {
              if (val === '') {
                setCounty('');
                setCity('Toată țara');
                setRadiusKm(-1);
              } else if (val === '__gps__') {
                const detected = await requestGpsLocation(false);
                if (detected) {
                  const matched = findCityByNameOrSlug(detected);
                  setCity(matched?.name || detected);
                  setCounty(matched?.county || '');
                  setRadiusKm(25);
                }
              } else {
                setCounty(val);
                setCity('Toată țara');
                setRadiusKm(-1);
              }
            }}
            triggerClassName="bg-[var(--surface-muted)]"
          />

          {county && (
            <LocationCombobox
              id="catalog-city-select"
              title={
                county === 'București'
                  ? 'Alege sectorul (București)'
                  : `Alege orașul / satul (${county})`
              }
              value={city}
              placeholder={
                county === 'București'
                  ? 'Toate sectoarele (București)'
                  : `Tot județul ${county}`
              }
              searchPlaceholder="Caută oraș, comună sau sat..."
              loading={countyCitiesLoading}
              ariaLabel={`Oraș sau sector din ${county}`}
              options={[
                {
                  value: 'Toată țara',
                  label:
                    county === 'București'
                      ? 'Toate sectoarele (București)'
                      : `Tot județul ${county}`,
                },
                ...availableCities.map((c) => ({ value: c.name, label: c.name })),
              ]}
              onChange={(val) => {
                setCity(val);
                if (val === 'Toată țara') setRadiusKm(-1);
                else if (radiusKm === -1) setRadiusKm(25);
              }}
              triggerClassName="border-[var(--primary)] bg-[var(--surface)]"
            />
          )}

          <select
            value={String(radiusKm)}
            onChange={(e) => setRadiusKm(Number(e.target.value))}
            disabled={city === 'Toată țara'}
            aria-label="Rază"
            className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-sm font-medium text-[var(--text)] disabled:opacity-50"
          >
            {RADIUS_OPTIONS.map((r) => (
              <option key={r.value} value={String(r.value)}>{r.label}</option>
            ))}
          </select>
        </div>

        {(county || city !== 'Toată țara') && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[var(--text-muted)]">
              Locație activă: <strong className="text-[var(--text)]">{city !== 'Toată țara' ? city : `Jud. ${county}`}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                setCounty('');
                setCity('Toată țara');
                setRadiusKm(-1);
                setSelectedCity('Toată țara');
              }}
              className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-muted)] px-2.5 py-0.5 font-semibold text-[var(--primary)] hover:bg-[var(--primary-soft)]"
            >
              <X className="h-3 w-3" />
              Reset la Toată țara
            </button>
          </div>
        )}

        {autoCategoryApplied && categorySlug && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[var(--text-muted)]">
              Categorie detectată automat:{' '}
              <strong className="text-[var(--text)]">{activeCategory?.name || categorySlug}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                setAllCatsOverride(true);
                setAutoCategoryApplied(false);
                setCategorySlug('');
                setSubcategorySlug('');
              }}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 py-0.5 font-semibold text-[var(--primary)] transition hover:border-[var(--primary)] hover:bg-[var(--primary-soft)]"
            >
              Caută în toate categoriile
            </button>
          </div>
        )}

        {/* Integrated toolbar: Product vs Accessory separation + Save Search + Sort + Map + Grid/List */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
          {/* Separation Main Product vs Accessories (only for product categories or global search) */}
          {(!activeCategoryUx || activeCategoryUx.interactionMode === 'product') ? (
            <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Separare produse și accesorii">
              <button
                type="button"
                onClick={() => setProductScope('all')}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  productScope === 'all'
                    ? 'bg-[var(--primary)] text-white'
                    : 'bg-[var(--surface-muted)] text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                Toate ({result.mainCount + result.accessoryCount})
              </button>
              <button
                type="button"
                onClick={() => setProductScope('main')}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  productScope === 'main'
                    ? 'bg-[var(--primary)] text-white'
                    : 'bg-[var(--surface-muted)] text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                Produse principale ({result.mainCount})
              </button>
              <button
                type="button"
                onClick={() => setProductScope('accessory')}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  productScope === 'accessory'
                    ? 'bg-[var(--primary)] text-white'
                    : 'bg-[var(--surface-muted)] text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                Accesorii / Piese ({result.accessoryCount})
              </button>
            </div>
          ) : (
            <div />
          )}

          <div className="flex flex-wrap items-center gap-2">
            {/* Mobile Filter Drawer button */}
            <button
              type="button"
              id="mobile-filters-btn"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] lg:hidden"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--primary)]" />
              Filtre{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </button>

            {/* Save Search integrated right in filter bar */}
            <button
              type="button"
              onClick={handleSaveSearch}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--primary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--primary)] transition hover:bg-[var(--primary)] hover:text-white"
            >
              <Bookmark className="h-3.5 w-3.5" />
              <span>Salvează căutarea</span>
            </button>

            <button
              type="button"
              onClick={() => setShowMap((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                showMap
                  ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{showMap ? 'Ascunde harta' : 'Vezi pe hartă'}</span>
            </button>

            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as SortOption)}
              aria-label="Sortare"
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text)]"
            >
              <option value="relevanta">Relevanță</option>
              <option value="noi">Cele mai noi</option>
              <option value="pret_asc">Preț crescător</option>
              <option value="pret_desc">Preț descrescător</option>
              <option value="aproape" disabled={city === 'Toată țara' && !county}>
                {city === 'Toată țara' && !county
                  ? 'Cele mai aproape (alege o locație)'
                  : 'Cele mai aproape'}
              </option>
            </select>

            <div className="hidden items-center rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-0.5 sm:flex">
              <button
                type="button"
                onClick={() => setLayout('grid')}
                aria-label="Vizualizare grilă"
                className={`rounded-lg p-1.5 ${
                  layout === 'grid' ? 'bg-[var(--surface)] text-[var(--primary)] shadow-sm' : 'text-[var(--text-subtle)]'
                }`}
              >
                <Grid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setLayout('list')}
                aria-label="Vizualizare listă"
                className={`rounded-lg p-1.5 ${
                  layout === 'list' ? 'bg-[var(--surface)] text-[var(--primary)] shadow-sm' : 'text-[var(--text-subtle)]'
                }`}
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main layout: Sidebar filters + Results */}
      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-[260px_1fr]">
        {/* Desktop Filters Sidebar */}
        <aside className="hidden h-fit rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 lg:block">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-heading text-sm font-bold text-[var(--text)]">Filtre</h2>
            <span className="text-xs text-[var(--text-subtle)]">{displayResult.total} rezultate</span>
          </div>
          {filterControls}
        </aside>

        {/* Results */}
        <div className="min-w-0">
          <div className="mb-3 flex items-baseline justify-between">
            <h1 className="font-heading text-xl font-extrabold text-[var(--text)] sm:text-2xl">
              {activeCategory ? activeCategory.name : q ? `Rezultate pentru „${q}”` : 'Toate anunțurile'}
              {city !== 'Toată țara' ? ` · ${city}` : ''}
            </h1>
            <span className="text-xs font-medium text-[var(--text-muted)]">
              {!ready
                ? 'Se încarcă...'
                : `${displayResult.total} ${displayResult.total === 1 ? 'anunț' : 'anunțuri'}`}
            </span>
          </div>

          {activeCategory?.slug === 'locuri-de-munca' && currentUser?.accountType !== 'business' && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--primary)]/20 bg-[var(--primary-soft)]/60 px-3.5 py-2.5 text-xs sm:text-sm">
              <span className="text-[var(--text)]">
                Ești firmă și cauți angajați?{' '}
                <strong className="font-semibold">Publică gratuit, verificat prin CUI.</strong>
              </span>
              <Link
                href="/angajatori"
                className="inline-flex items-center gap-1 font-bold text-[var(--primary)] transition hover:underline"
              >
                <span>Publică gratuit</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}

          {activeChips.length > 0 && (
            <div className="mb-4 flex flex-wrap items-center gap-1.5" id="active-filter-chips">
              {activeChips.map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={chip.onRemove}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--primary)]/30 bg-[var(--primary-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--primary)] transition hover:bg-[var(--primary)] hover:text-white"
                >
                  <span>{chip.label}</span>
                  <X className="h-3 w-3" />
                </button>
              ))}
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-full px-2.5 py-1 text-xs font-bold text-[var(--text-muted)] underline hover:text-[var(--text)]"
              >
                Resetează tot
              </button>
            </div>
          )}

          {/* Toggleable Map View */}
          {showMap && (
            <div className="mb-5 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
              <div className="relative h-64 w-full overflow-hidden bg-[var(--surface-muted)]">
                <iframe
                  title={`Hartă aproximativă pentru ${mapCenter.name}`}
                  className="-mt-2 h-[calc(100%+58px)] w-full border-0"
                  loading="lazy"
                  src={`https://www.openstreetmap.org/export/embed.html?bbox=${mapCenter.lng - mapCenter.lngSpan}%2C${mapCenter.lat - mapCenter.latSpan}%2C${mapCenter.lng + mapCenter.lngSpan}%2C${mapCenter.lat + mapCenter.latSpan}&layer=mapnik&marker=${mapCenter.lat}%2C${mapCenter.lng}`}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2 p-3 text-xs">
                <span className="font-semibold text-[var(--text)]">Anunțuri pe Zoona:</span>
                {paginatedItems.slice(0, 6).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => router.push(`/anunt/${item.slug}-${item.id}`)}
                    className="rounded-full bg-[var(--primary-soft)] px-2.5 py-1 font-medium text-[var(--primary)] hover:bg-[var(--primary)] hover:text-white"
                  >
                    {item.city} · {formatListingPriceText(item, currency)}
                  </button>
                ))}
              </div>
            </div>
          )}

          {!ready ? (
            <div
              aria-label="Se încarcă anunțurile"
              className="grid grid-cols-2 gap-3 sm:grid-cols-3"
            >
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="animate-pulse overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
                >
                  <div className="aspect-[4/3] w-full bg-[var(--surface-muted)]" />
                  <div className="space-y-2 p-3">
                    <div className="h-3.5 w-3/4 rounded bg-[var(--surface-muted)]" />
                    <div className="h-4 w-1/2 rounded bg-[var(--surface-muted)]" />
                    <div className="h-3 w-2/3 rounded bg-[var(--surface-muted)]" />
                  </div>
                </div>
              ))}
            </div>
          ) : paginatedItems.length === 0 ? (
            <div className="space-y-6">
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center sm:p-10">
                <p className="font-heading text-lg font-bold text-[var(--text)]">
                  {hasLocationFilter
                    ? `Nu există încă ${isJobsSearch ? 'joburi' : 'anunțuri'} în ${locationFallbackLabel}`
                    : 'Nu am găsit anunțuri potrivite'}
                </p>
                <p className="mt-1 text-sm text-[var(--text-muted)]">
                  {hasLocationFilter
                    ? 'Poți extinde raza de căutare, poți vedea anunțurile din toată țara sau poți salva căutarea pentru notificări.'
                    : 'Încearcă să mărești raza în km, să schimbi cuvântul-cheie sau să resetezi filtrele.'}
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  {hasLocationFilter && city && city !== 'Toată țara' && radiusKm >= 0 && radiusKm < 100 && (
                    <button
                      type="button"
                      onClick={() => setRadiusKm(100)}
                      className="rounded-xl bg-[var(--primary)] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[var(--primary-hover)]"
                    >
                      Extinde la +100 km
                    </button>
                  )}
                  {hasLocationFilter && (
                    <button
                      type="button"
                      onClick={() => {
                        setCounty('');
                        setCity('Toată țara');
                        setRadiusKm(-1);
                        setSelectedCity('Toată țara');
                      }}
                      className="rounded-xl border border-[var(--primary)] bg-[var(--primary-soft)] px-4 py-2.5 text-sm font-bold text-[var(--primary)] transition hover:bg-[var(--primary)] hover:text-white"
                    >
                      Vezi în toată țara
                    </button>
                  )}
                  {hasLocationFilter ? (
                    <button
                      type="button"
                      onClick={handleSaveSearch}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2.5 text-sm font-semibold text-[var(--text)] transition hover:border-[var(--primary)] hover:text-[var(--primary)]"
                    >
                      <Bookmark className="h-4 w-4" />
                      Salvează căutarea
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setQ('');
                        setCity('Toată țara');
                        setRadiusKm(-1);
                        resetFilters();
                      }}
                      className="rounded-xl bg-[var(--primary)] px-5 py-2.5 text-sm font-bold text-white"
                    >
                      Resetează filtrele
                    </button>
                  )}
                </div>
              </div>

              {hasLocationFilter && similarOtherCities.items.length > 0 && (
                <>
                  <hr className="border-[var(--border)]" />
                  <section className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-muted)]/40 p-4 sm:p-5">
                    <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <MapPin className="h-4 w-4 text-[var(--primary)]" />
                          <h2 className="font-heading text-base font-bold text-[var(--text)]">
                            Anunțuri de mai departe
                          </h2>
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                          Cele mai apropiate anunțuri din alte orașe
                        </p>
                      </div>
                      <span className="text-xs text-[var(--text-muted)]">
                        {similarOtherCities.items.length}{' '}
                        {similarOtherCities.items.length === 1 ? 'sugestie' : 'sugestii'}
                      </span>
                    </div>
                  <div
                    className={
                      layout === 'list'
                        ? 'flex flex-col gap-3'
                        : 'grid grid-cols-2 gap-3 sm:grid-cols-3'
                    }
                  >
                    {similarOtherCities.items.map((item) => (
                      <ListingCard
                        key={item.id}
                        listing={item}
                        layout={layout}
                        distance={similarOtherCities.distances[item.id]}
                      />
                    ))}
                  </div>
                  </section>
                </>
              )}
            </div>
          ) : (
            <div
              className={
                layout === 'list'
                  ? 'flex flex-col gap-3'
                  : 'grid grid-cols-2 gap-3 sm:grid-cols-3'
              }
            >
              {feedItems.map((entry) => {
                if (entry.kind === 'listing') {
                  return (
                    <ListingCard
                      key={entry.listing.id}
                      listing={entry.listing}
                      layout={layout}
                      distance={displayResult.distances[entry.listing.id]}
                    />
                  );
                }

                const directAd =
                  sponsoredAds.length > 0
                    ? sponsoredAds[entry.slotIndex % sponsoredAds.length]
                    : undefined;

                if (ADS_CONFIG.provider === 'direct') {
                  if (!directAd) return null;
                  return (
                    <InFeedAdCard
                      key={entry.key}
                      viewMode={layout}
                      provider="direct"
                      ad={directAd}
                    />
                  );
                }

                if (ADS_CONFIG.provider === 'adsense') {
                  return (
                    <InFeedAdCard
                      key={entry.key}
                      viewMode={layout}
                      provider="adsense"
                    />
                  );
                }

                // hybrid: prefer direct ad if available, otherwise fallback to adsense
                if (directAd) {
                  return (
                    <InFeedAdCard
                      key={entry.key}
                      viewMode={layout}
                      provider="direct"
                      ad={directAd}
                    />
                  );
                }

                return (
                  <InFeedAdCard
                    key={entry.key}
                    viewMode={layout}
                    provider="adsense"
                  />
                );
              })}
            </div>
          )}

          {city !== 'Toată țara' && extraNationwide > 0 && result.total > 0 && result.total < 6 && (
            <div className="mt-5 flex flex-col items-start justify-between gap-3 rounded-2xl border border-[var(--primary)]/25 bg-[var(--primary-soft)] px-4 py-3.5 sm:flex-row sm:items-center">
              <p className="text-sm font-medium text-[var(--text)]">
                Încă <strong>{extraNationwide}</strong>{' '}
                {extraNationwide === 1 ? 'anunț' : 'anunțuri'} în toată țara
              </p>
              <button
                type="button"
                onClick={() => {
                  setCity('Toată țara');
                  setRadiusKm(-1);
                }}
                className="shrink-0 rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-bold text-white transition hover:bg-[var(--primary-hover)]"
              >
                Extinde căutarea
              </button>
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="mt-8 flex items-center justify-center gap-2">
              {Array.from({ length: totalPages }).map((_, idx) => {
                const p = idx + 1;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPage(p)}
                    className={`h-9 min-w-[36px] rounded-xl px-3 text-sm font-semibold transition ${
                      page === p
                        ? 'bg-[var(--primary)] text-white shadow-sm'
                        : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:border-[var(--primary)]'
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/45 lg:hidden">
          <div className="flex h-full w-full max-w-sm flex-col bg-[var(--surface)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3.5">
              <h2 className="font-heading text-base font-bold text-[var(--text)]">
                Filtre căutare
              </h2>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-full p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">{filterControls}</div>
            <div className="border-t border-[var(--border)] p-4">
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="w-full rounded-xl bg-[var(--primary)] py-3 text-sm font-bold text-white"
              >
                Vezi {result.total} rezultate
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
