'use client';

import dynamic from 'next/dynamic';

const SearchMap = dynamic(() => import('@/components/SearchMap'), { ssr: false });

import { PriceDisplay } from '@/components/PriceDisplay';
import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ProductSwitch } from './ProductSwitch';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Bookmark,
  ChevronDown,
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
  getDisplayFieldLabel,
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
} from '@/lib/locations';
import { filterAndSortListings } from '@/lib/search';
import { getCachedLocality, getLastGpsLocality, useLocality } from '@/lib/localities-client';
import type { Listing, ListingCondition, SearchFilters, SellerType, SortOption } from '@/lib/types';
import {
  interleaveAds,
} from '@/lib/ads';
import AdSlot from './AdSlot';
import { ListingCard } from './ListingCard';
import { ListingMotionItem, useListingReflow } from './ListingMotion';
import {
  SearchInputWithSuggestions,
  saveRecentSearchQuery,
} from './SearchInputWithSuggestions';
import { UnifiedLocationSearch } from './UnifiedLocationSearch';
import { useMarketplace } from './MarketplaceProvider';
import { isAndroidWebViewOrNative } from '@/lib/capacitor';
import { detectSearchCategoryIntent } from '@/lib/search-intent';

export interface CatalogActiveCityLink {
  catSlug: string;
  citySlug: string;
  cityName: string;
  count: number;
}

interface SearchCatalogClientProps {
  initialCategorySlug?: string;
  initialCitySlug?: string;
  initialListings?: Listing[];
  activeCityLinks?: CatalogActiveCityLink[];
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

function SearchParamsSync({
  onSync,
}: {
  onSync: (nextPathname: string, qs: string) => void;
}) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const qs = searchParams.toString();
  useEffect(() => {
    onSync(pathname, qs);
  }, [pathname, qs, onSync]);
  return null;
}

const EMPTY_SEARCH_PARAMS = new URLSearchParams();

export function SearchCatalogClient({
  initialCategorySlug,
  initialCitySlug,
  initialListings,
  activeCityLinks,
}: SearchCatalogClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = EMPTY_SEARCH_PARAMS;
  const {
    ready,
    currentUser,
    listings: contextListings,
    hydrateInitialListings,
    currency,
    theme,
    saveSearch,
    selectedCity,
    setSelectedCity,
    selectedLocation,
    gpsCity,
    gpsCoords,
    gpsLoading,
    requestGpsLocation,
  } = useMarketplace();

  const isCatalogReady = ready || initialListings !== undefined;

  const [serverCursor, setServerCursor] = useState<string | null>(() =>
    initialListings && initialListings.length >= 250
      ? initialListings[initialListings.length - 1].id
      : null
  );
  const [serverHasMore, setServerHasMore] = useState<boolean>(
    Boolean(initialListings && initialListings.length >= 250)
  );
  const [loadingMoreServer, setLoadingMoreServer] = useState(false);

  useEffect(() => {
    if (initialListings && initialListings.length > 0) {
      hydrateInitialListings(initialListings);
    }
  }, [initialListings, hydrateInitialListings]);

  const listings = contextListings.length > 0 ? contextListings : initialListings ?? [];

  const loadMoreFromServer = async () => {
    if (loadingMoreServer || !serverHasMore || !serverCursor) return;
    setLoadingMoreServer(true);
    try {
      const params = new URLSearchParams({
        limit: '24',
        cursor: serverCursor,
      });
      const res = await fetch(`/api/listings?${params.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as {
          ok?: boolean;
          listings?: Listing[];
          nextCursor?: string | null;
          hasMore?: boolean;
        };
        if (data.ok && Array.isArray(data.listings) && data.listings.length > 0) {
          hydrateInitialListings(data.listings);
          setServerCursor(data.nextCursor ?? null);
          setServerHasMore(Boolean(data.hasMore && data.nextCursor));
        } else {
          setServerHasMore(false);
          setServerCursor(null);
        }
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setLoadingMoreServer(false);
    }
  };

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
  const prevSelectedCityRef = useRef(selectedCity);

  useEffect(() => {
    if (!ready) return;
    if (!headerLocationSynced.current) {
      headerLocationSynced.current = true;
      prevSelectedCityRef.current = selectedCity;
      if (selectedCity && selectedCity !== 'Toată țara') {
        let cancelled = false;
        queueMicrotask(() => {
          if (cancelled) return;
          const matched = selectedLocation || findCityByNameOrSlug(selectedCity);
          setCity(matched?.name || selectedCity);
          if (matched?.county) setCounty(matched.county);
          setRadiusKm(25);
        });
        return () => {
          cancelled = true;
        };
      }
      return;
    }

    if (prevSelectedCityRef.current !== selectedCity) {
      prevSelectedCityRef.current = selectedCity;
      let cancelled = false;
      queueMicrotask(() => {
        if (cancelled) return;
        if (!selectedCity || selectedCity === 'Toată țara') {
          setCounty('');
          setCity('Toată țara');
          setRadiusKm(-1);
        } else {
          const matched = selectedLocation || findCityByNameOrSlug(selectedCity);
          setCity(matched?.name || selectedCity);
          setCounty(matched?.county || '');
          setRadiusKm(25);
        }
      });
      return () => {
        cancelled = true;
      };
    }
  }, [ready, selectedCity]);

  const catalogCountyHint =
    county ||
    (selectedLocation && (selectedLocation.name === city || selectedLocation.slug === city)
      ? selectedLocation.county
      : '');
  const resolvedCatalogLocality = useLocality(city, catalogCountyHint);

  const previousSelectedLocationRef = useRef(selectedLocation);
  useEffect(() => {
    const previous = previousSelectedLocationRef.current;
    previousSelectedLocationRef.current = selectedLocation;
    if (
      previous &&
      selectedLocation &&
      previous.name === selectedLocation.name &&
      previous.county !== selectedLocation.county
    ) {
      let cancelled = false;
      queueMicrotask(() => {
        if (cancelled) return;
        setCity(selectedLocation.name);
        setCounty(selectedLocation.county);
      });
      return () => {
        cancelled = true;
      };
    }
  }, [selectedLocation]);

  const catalogCenter = useMemo(() => {
    if (!city || city === 'Toată țara') return undefined;
    const loc = resolvedCatalogLocality;
    if (!loc) return undefined;
    const detected = getLastGpsLocality();
    if (
      gpsCoords &&
      gpsCity &&
      detected &&
      detected.county === loc.county &&
      gpsCity.toLowerCase() === loc.name.toLowerCase() &&
      selectedCity.toLowerCase() === loc.name.toLowerCase() &&
      (!selectedLocation || selectedLocation.county === loc.county)
    ) {
      return { name: loc.name, lat: gpsCoords.lat, lng: gpsCoords.lng };
    }
    return { name: loc.name, lat: loc.lat, lng: loc.lng };
  }, [city, resolvedCatalogLocality, gpsCoords, gpsCity, selectedCity, selectedLocation]);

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
    const currentUrl = lastSyncedUrlRef.current || pathname;

    if (!paramsSyncedRef.current) return;
    if (targetUrl === currentUrl) return;

    const prevTextKey = lastTextInputKeyRef.current;
    const nextTextKey = JSON.stringify({ q: q.trim(), minPrice, maxPrice, dynamicRangeAttrs });
    const prevDiscreteKey = lastDiscreteKeyRef.current;
    const nextDiscreteKey = JSON.stringify({
      searchInDescription,
      categorySlug,
      subcategorySlug,
      allCatsOverride,
      autoCategoryApplied,
      county,
      city,
      radiusKm,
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
    });
    const isTextOnlyChange = nextTextKey !== prevTextKey && nextDiscreteKey === prevDiscreteKey;
    lastTextInputKeyRef.current = nextTextKey;
    lastDiscreteKeyRef.current = nextDiscreteKey;

    if (urlPushTimerRef.current) {
      clearTimeout(urlPushTimerRef.current);
      urlPushTimerRef.current = null;
    }

    if (isTextOnlyChange) {
      urlPushTimerRef.current = setTimeout(() => {
        lastSyncedUrlRef.current = targetUrl;
        router.push(targetUrl, { scroll: false });
      }, 350);
    } else {
      lastSyncedUrlRef.current = targetUrl;
      router.push(targetUrl, { scroll: false });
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
  ]);

  const paramsSyncedRef = useRef(false);
  const lastSyncedUrlRef = useRef('');
  const lastTextInputKeyRef = useRef('');
  const lastDiscreteKeyRef = useRef('');
  const urlPushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (urlPushTimerRef.current) clearTimeout(urlPushTimerRef.current);
    };
  }, []);

  const handleSearchParamsSync = useCallback(
    (nextPathname: string, qs: string) => {
      const fullUrl = qs ? `${nextPathname}?${qs}` : nextPathname;
      const isInitialMount = !paramsSyncedRef.current;
      if (paramsSyncedRef.current && fullUrl === lastSyncedUrlRef.current) return;
      if (urlPushTimerRef.current) {
        clearTimeout(urlPushTimerRef.current);
        urlPushTimerRef.current = null;
      }
      lastSyncedUrlRef.current = fullUrl;
      paramsSyncedRef.current = true;
      if (isInitialMount && !qs) return;

      const sp = new URLSearchParams(qs);
      const spQ = sp.get('q') || '';
      const spAllCats = sp.get('all_cats') === '1';
      const pathMatch = nextPathname.match(/^\/anunturi\/([^/]+)/);
      const pathCat = pathMatch ? decodeURIComponent(pathMatch[1]) : '';
      const spCat = pathCat || initialCategorySlug || sp.get('categorie') || '';
      const intent = !spCat && !spAllCats && spQ ? detectSearchCategoryIntent(spQ) : null;

      setAllCatsOverride(spAllCats);
      setAutoCategoryApplied(sp.get('auto_cat') === '1' || Boolean(intent));
      setQ(spQ);
      setSearchInDescription(sp.get('desc') !== '0');
      setCategorySlug(spCat || intent?.categorySlug || '');
      setSubcategorySlug(sp.get('subcategorie') || sp.get('sub') || '');

      const spCityParam = initialCitySlug || sp.get('oras');
      const spCounty = sp.get('judet') || '';
      const spLegacy = findCityByNameOrSlug(spCityParam);
      const spCityObj =
        getCachedLocality(spCityParam, spCounty, true) ||
        (selectedLocation &&
        spCityParam &&
        (selectedLocation.name === spCityParam || selectedLocation.slug === spCityParam) &&
        (!spCounty || selectedLocation.county === spCounty)
          ? selectedLocation
          : undefined) ||
        (spLegacy && (!spCounty || spLegacy.county === spCounty) ? spLegacy : undefined);
      if (spCityParam || sp.get('judet')) {
        headerLocationSynced.current = true;
        setCounty(sp.get('judet') || spCityObj?.county || '');
        setCity(spCityObj?.name || spCityParam || 'Toată țara');
        setRadiusKm(sp.get('raza') ? Number(sp.get('raza')) : spCityObj ? 25 : -1);
      } else {
        headerLocationSynced.current = true;
        setCounty('');
        setCity('Toată țara');
        setRadiusKm(-1);
      }

      setMinPrice(sp.get('min') || '');
      setMaxPrice(sp.get('max') || '');
      setIncludeFreeOrNegotiable(sp.get('neg_gratuit') === '1');
      setWithPriceOnly(sp.get('cu_pret') === '1');

      const rawOffer = (sp.get('oferta') || sp.get('tip_pret') || '').toLowerCase();
      setOfferType(
        rawOffer === 'schimb' || rawOffer === 'exchange'
          ? 'exchange'
          : rawOffer === 'gratuit' || rawOffer === 'free'
          ? 'free'
          : rawOffer === 'cu_pret' || rawOffer === 'priced'
          ? 'priced'
          : 'all'
      );

      const multiCond = sp.get('stari');
      const singleCond = sp.get('stare');
      setConditions(
        multiCond
          ? (multiCond.split(',').filter(Boolean) as ListingCondition[])
          : singleCond
          ? [singleCond as ListingCondition]
          : []
      );
      setSellerType((sp.get('vanzator') as SellerType | '') || '');
      setProductScope((sp.get('tip') as 'all' | 'main' | 'accessory') || 'all');
      setShipsByCourier(sp.get('curier') === '1');
      setWithPhotosOnly(sp.get('poze') === '1');
      setSort((sp.get('sort') as SortOption) || 'relevanta');

      const nextMulti: Record<string, string[]> = {};
      const nextRange: Record<string, { min?: string; max?: string }> = {};
      sp.forEach((v, k) => {
        if (!v) return;
        if (k.startsWith('attr_') && k.endsWith('_min')) {
          const key = k.slice(5, -4);
          nextRange[key] = { ...nextRange[key], min: v };
        } else if (k.startsWith('attr_') && k.endsWith('_max')) {
          const key = k.slice(5, -4);
          nextRange[key] = { ...nextRange[key], max: v };
        } else if (k.startsWith('attr_')) {
          nextMulti[k.slice(5)] = v.split(',').map((s) => s.trim()).filter(Boolean);
        }
      });
      const legacyBrand = sp.get('brand');
      if (legacyBrand && !nextMulti.brand) nextMulti.brand = [legacyBrand];
      const legacyStorage = sp.get('stocare');
      if (legacyStorage && !nextMulti.storage) nextMulti.storage = [legacyStorage];
      const legacyWarranty = sp.get('garantie');
      if (legacyWarranty && !nextMulti.warranty) nextMulti.warranty = [legacyWarranty];
      const legacyFuel = sp.get('combustibil');
      if (legacyFuel && !nextMulti.fuel) nextMulti.fuel = [legacyFuel];
      const legacyGearbox = sp.get('cutie');
      if (legacyGearbox && !nextMulti.gearbox) nextMulti.gearbox = [legacyGearbox];
      const legacyBat = sp.get('baterie');
      if (legacyBat && !nextRange.battery_health?.min) {
        nextRange.battery_health = { ...nextRange.battery_health, min: legacyBat };
      }
      const legacyYearMin = sp.get('an_min');
      if (legacyYearMin && !nextRange.year?.min) {
        nextRange.year = { ...nextRange.year, min: legacyYearMin };
      }
      const legacyKmMax = sp.get('km_max');
      if (legacyKmMax && !nextRange.km?.max) {
        nextRange.km = { ...nextRange.km, max: legacyKmMax };
      }
      setDynamicMultiAttrs(nextMulti);
      setDynamicRangeAttrs(nextRange);
    },
    [initialCategorySlug, initialCitySlug]
  );

  const activeCategory = getCategoryBySlug(categorySlug);
  const activeSubcategory = getSubcategoryBySlug(categorySlug, subcategorySlug);
  const unifiedFilterFields = useMemo(
    () => getFilterFieldsForSelection(categorySlug, subcategorySlug),
    [categorySlug, subcategorySlug]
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
      locationCenter: catalogCenter,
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
    catalogCenter,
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
      locationCenter: undefined,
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
    const refCityObj =
      (city && city !== 'Toată țara' ? catalogCenter : undefined) ||
      findCityByNameOrSlug(fallbackRefCityName);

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
  }, [ready, hasLocationFilter, result.total, nationwideResult, city, county, gpsCity, selectedCity, catalogCenter]);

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

  const feedItems = useMemo(() => interleaveAds(paginatedItems, 8, true), [paginatedItems]);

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

  const handleCatalogSuggestionSelect = (
    selectedQuery: string,
    forcedCategorySlug?: string
  ) => {
    setQ(selectedQuery);
    if (selectedQuery.trim()) saveRecentSearchQuery(selectedQuery);
    if (forcedCategorySlug) {
      handleCategoryChange(forcedCategorySlug);
    }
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

  const mapQuery = useMemo(() => {
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (!searchInDescription) params.set('desc', '0');
    if (subcategorySlug) params.set('subcategorie', subcategorySlug);
    if (county) params.set('judet', county);
    if (city && city !== 'Toată țara') {
      params.set('oras', city);
      if (radiusKm >= 0) params.set('raza', String(radiusKm));
    }
    if (minPrice) params.set('min', minPrice);
    if (maxPrice) params.set('max', maxPrice);
    if (currency) params.set('moneda', currency);
    if (includeFreeOrNegotiable) params.set('neg_gratuit', '1');
    if (withPriceOnly) params.set('cu_pret', '1');
    if (offerType !== 'all') {
      params.set('oferta', offerType === 'exchange' ? 'schimb' : offerType === 'free' ? 'gratuit' : 'cu_pret');
    }
    if (conditions.length > 0) params.set('stari', conditions.join(','));
    if (sellerType) params.set('vanzator', sellerType);
    if (productScope !== 'all') params.set('tip', productScope);
    if (shipsByCourier) params.set('curier', '1');
    if (withPhotosOnly) params.set('poze', '1');
    if (sort && sort !== 'relevanta') params.set('sort', sort);
    Object.entries(dynamicMultiAttrs).forEach(([k, vals]) => {
      if (vals && vals.length > 0) params.set('attr_' + k, vals.join(','));
    });
    Object.entries(dynamicRangeAttrs).forEach(([k, range]) => {
      if (range?.min) params.set('attr_' + k + '_min', range.min);
      if (range?.max) params.set('attr_' + k + '_max', range.max);
    });
    return params.toString();
  }, [
    q,
    searchInDescription,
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

  const mapCenter = useMemo(() => {
    if (city && city !== 'Toată țara') {
      const found = resolvedCatalogLocality || findCityByNameOrSlug(city);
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
  }, [city, county, resolvedCatalogLocality]);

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
    <div className="space-y-3">
      {/* 1. Categorie */}
      <details
        open
        className="group rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/35 p-3"
      >
        <summary className="flex min-h-[36px] cursor-pointer list-none items-center justify-between text-xs font-bold uppercase tracking-wide text-[var(--text)]">
          <span>Categorie</span>
          <ChevronDown className="h-4 w-4 text-[var(--text-muted)] transition-transform group-open:rotate-180 motion-reduce:transition-none" />
        </summary>
        <div className="mt-2.5 space-y-2.5">
          <select
            value={categorySlug}
            onChange={(e) => handleCategoryChange(e.target.value)}
            aria-label="Categorie"
            className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-base text-[var(--text)]"
          >
            <option value="">Toate categoriile</option>
            {CATEGORIES.map((cat) => (
              <option key={cat.id} value={cat.slug}>
                {cat.name}
              </option>
            ))}
          </select>

          {activeCategory && activeCategory.subcategories.length > 0 && (
            <div className="space-y-2">
              <select
                value={subcategorySlug}
                onChange={(e) => {
                  setSubcategorySlug(e.target.value);
                  setDynamicMultiAttrs({});
                  setDynamicRangeAttrs({});
                  setOptionSearch({});
                }}
                aria-label="Subcategorie"
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-base text-[var(--text)]"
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
                        className={`min-h-[36px] rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                          active
                            ? 'border-[#2563EB] bg-[#2563EB] text-white'
                            : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:border-[#2563EB]/50'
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
        </div>
      </details>

      {/* 2. Tip ofertă (grilă 2x2) */}
      {!isJobsSearch && (
        <details
          open
          className="group rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/35 p-3"
        >
          <summary className="flex min-h-[36px] cursor-pointer list-none items-center justify-between text-xs font-bold uppercase tracking-wide text-[var(--text)]">
            <span>Tip ofertă</span>
            <ChevronDown className="h-4 w-4 text-[var(--text-muted)] transition-transform group-open:rotate-180 motion-reduce:transition-none" />
          </summary>
          <div className="mt-2.5 grid grid-cols-2 gap-1.5">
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
                className={`min-h-[44px] rounded-xl border px-2.5 py-2 text-xs font-bold transition ${
                  offerType === opt.id
                    ? 'border-[#2563EB] bg-[#2563EB] text-white'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:border-[#2563EB]/40 hover:text-[var(--text)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </details>
      )}

      {/* 3. Preț / Salariu Min/Max */}
      <details
        open
        className="group rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/35 p-3"
      >
        <summary className="flex min-h-[36px] cursor-pointer list-none items-center justify-between text-xs font-bold uppercase tracking-wide text-[var(--text)]">
          <span>{isJobsSearch ? 'Salariu' : 'Preț'} ({currency === 'EUR' ? '€' : 'lei'})</span>
          <ChevronDown className="h-4 w-4 text-[var(--text-muted)] transition-transform group-open:rotate-180 motion-reduce:transition-none" />
        </summary>
        <div className="mt-2.5 space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min="0"
              placeholder="Min"
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
              aria-label={isJobsSearch ? 'Salariu minim' : 'Preț minim'}
              className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-base text-[var(--text)]"
            />
            <input
              type="number"
              min="0"
              placeholder="Max"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              aria-label={isJobsSearch ? 'Salariu maxim' : 'Preț maxim'}
              className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-base text-[var(--text)]"
            />
          </div>
          <label className="flex min-h-[36px] cursor-pointer items-center gap-2 text-xs text-[var(--text-muted)]">
            <input
              type="checkbox"
              checked={includeFreeOrNegotiable}
              onChange={(e) => setIncludeFreeOrNegotiable(e.target.checked)}
              className="h-4 w-4 rounded accent-[#2563EB]"
            />
            <span>
              {isJobsSearch ? 'Include salariu confidențial' : 'Include negociabil / gratuit'}
            </span>
          </label>
        </div>
      </details>

      {/* Dynamic Category & Subcategory Filters */}
      {unifiedFilterFields.length > 0 && (
        <details
          open
          className="group rounded-xl border border-[var(--border)] bg-[var(--primary-soft)]/35 p-3"
        >
          <summary className="flex min-h-[36px] cursor-pointer list-none items-center justify-between text-xs font-bold text-[var(--primary)]">
            <span>Filtre {activeSubcategory?.name || activeCategory?.name}</span>
            <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
          </summary>
          <div className="mt-3 space-y-3">
            {unifiedFilterFields.map((field) => {
              const isRange =
                field.filterType === 'range' ||
                field.type === 'range' ||
                field.type === 'number';

              const displayLabel = getDisplayFieldLabel(field.label);

              if (isRange) {
                const currentRange = dynamicRangeAttrs[field.key] || {};
                return (
                  <div key={field.key} className="space-y-1">
                    <label className="block text-xs font-semibold text-[var(--text-muted)]">
                      {displayLabel}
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
                        aria-label={`${displayLabel} minim`}
                        className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-base text-[var(--text)]"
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
                        aria-label={`${displayLabel} maxim`}
                        className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-base text-[var(--text)]"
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
                    className="flex min-h-[36px] cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--text)]"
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
                      className="h-4 w-4 accent-[#2563EB]"
                    />
                    <span>{displayLabel}</span>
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
                      <label className="text-xs font-semibold text-[var(--text-muted)]">
                        {displayLabel}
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
                          className="text-[11px] font-bold text-[var(--primary)] hover:underline"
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
                        placeholder={`Caută ${displayLabel.toLowerCase()}...`}
                        className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-base text-[var(--text)]"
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
                            className={`min-h-[36px] rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                              active
                                ? 'border-[#2563EB] bg-[#2563EB] text-white'
                                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:border-[#2563EB]/50'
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
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                    {displayLabel}
                    {field.unit ? ` (${field.unit})` : ''}
                  </label>
                  <input
                    type="text"
                    value={val}
                    placeholder={field.placeholder || displayLabel}
                    onChange={(e) =>
                      setDynamicMultiAttrs((prev) => {
                        const next = { ...prev };
                        if (e.target.value) next[field.key] = [e.target.value];
                        else delete next[field.key];
                        return next;
                      })
                    }
                    className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-base text-[var(--text)]"
                  />
                </div>
              );
            })}
          </div>
        </details>
      )}

      {/* 4. Stare produs (pastile multi-select) — ascuns dacă categoria are deja propriul filtru Stare */}
      {showConditionFilter &&
        !unifiedFilterFields.some(
          (f) =>
            f.key === 'device_state' ||
            f.key === 'item_state' ||
            f.key === 'vehicle_state' ||
            f.label.trim().toLowerCase() === 'stare'
        ) && (
        <details
          open
          className="group rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/35 p-3"
        >
          <summary className="flex min-h-[36px] cursor-pointer list-none items-center justify-between text-xs font-bold uppercase tracking-wide text-[var(--text)]">
            <span>Stare produs</span>
            <ChevronDown className="h-4 w-4 text-[var(--text-muted)] transition-transform group-open:rotate-180 motion-reduce:transition-none" />
          </summary>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {(Object.keys(CONDITION_LABELS) as ListingCondition[]).map((c) => {
              const active = conditions.includes(c);
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => toggleCondition(c)}
                  className={`min-h-[40px] rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'border-[#2563EB] bg-[#2563EB] text-white'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:border-[#2563EB]/40'
                  }`}
                >
                  {active ? `✓ ${CONDITION_LABELS[c]}` : CONDITION_LABELS[c]}
                </button>
              );
            })}
          </div>
        </details>
      )}

      {/* 5. Vânzător (implicit colapsat) */}
      <details className="group rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/35 p-3">
        <summary className="flex min-h-[36px] cursor-pointer list-none items-center justify-between text-xs font-bold uppercase tracking-wide text-[var(--text)]">
          <span>{activeCategoryUx ? activeCategoryUx.sellerLabel : 'Vânzător'}</span>
          <ChevronDown className="h-4 w-4 text-[var(--text-muted)] transition-transform group-open:rotate-180 motion-reduce:transition-none" />
        </summary>
        <div className="mt-2.5">
          <select
            value={sellerType}
            onChange={(e) => setSellerType(e.target.value as SellerType | '')}
            aria-label={activeCategoryUx ? activeCategoryUx.sellerLabel : 'Vânzător'}
            className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-base text-[var(--text)]"
          >
            <option value="">Toți</option>
            <option value="persoana_fizica">Persoană fizică</option>
            <option value="firma">Firmă</option>
          </select>
        </div>
      </details>

      {/* 6. Opțiuni */}
      <details
        open
        className="group rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/35 p-3"
      >
        <summary className="flex min-h-[36px] cursor-pointer list-none items-center justify-between text-xs font-bold uppercase tracking-wide text-[var(--text)]">
          <span>Opțiuni</span>
          <ChevronDown className="h-4 w-4 text-[var(--text-muted)] transition-transform group-open:rotate-180 motion-reduce:transition-none" />
        </summary>
        <div className="mt-2.5 space-y-2.5">
          {!isJobsSearch && (
            <label className="flex min-h-[36px] cursor-pointer items-center gap-2.5 text-sm text-[var(--text)]">
              <input
                type="checkbox"
                checked={withPhotosOnly}
                onChange={(e) => setWithPhotosOnly(e.target.checked)}
                className="h-4 w-4 rounded accent-[#2563EB]"
              />
              <span>Doar cu poze</span>
            </label>
          )}
          {!isJobsSearch && (
            <label className="flex min-h-[36px] cursor-pointer items-center gap-2.5 text-sm text-[var(--text)]">
              <input
                type="checkbox"
                checked={withPriceOnly}
                onChange={(e) => setWithPriceOnly(e.target.checked)}
                className="h-4 w-4 rounded accent-[#2563EB]"
              />
              <span>Doar cu preț</span>
            </label>
          )}
          {showCourierFilter && (
            <label className="flex min-h-[36px] cursor-pointer items-center gap-2.5 text-sm text-[var(--text)]">
              <input
                type="checkbox"
                checked={shipsByCourier}
                onChange={(e) => setShipsByCourier(e.target.checked)}
                className="h-4 w-4 rounded accent-[#2563EB]"
              />
              <span>{activeCategoryUx?.courierOptionLabel || 'Curier'}</span>
            </label>
          )}
        </div>
      </details>
    </div>
  );

  const handleRadiusChange = (nextRadius: number) => {
    if (nextRadius < 0) {
      setCounty('');
      setCity('Toată țara');
      setRadiusKm(-1);
      setSelectedCity('Toată țara');
      return;
    }
    setRadiusKm(nextRadius);
  };

  const handleSearchSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!categorySlug && !allCatsOverride) {
      const intent = detectSearchCategoryIntent(q);
      if (intent) {
        setCategorySlug(intent.categorySlug);
        setSubcategorySlug('');
        setAutoCategoryApplied(true);
      }
    }
  };

  const quickRadiusPills: Array<{ label: string; value: number }> = [
    ...(city && city !== 'Toată țara'
      ? [
          { label: `Doar ${city}`, value: 0 },
          { label: '+10 km', value: 10 },
          { label: '+25 km', value: 25 },
          { label: '+50 km', value: 50 },
        ]
      : []),
    { label: 'Toată țara', value: -1 },
  ];

  const headingTitle = activeCategory
    ? activeCategory.name
    : q
    ? `Rezultate pentru „${q}”`
    : 'Anunțuri locale în România';

  const nextEmptyRadius = radiusKm < 25 ? 25 : radiusKm < 50 ? 50 : 100;

  const catalogMotionRef = useListingReflow([
    paginatedItems.map((item) => item.id).join('|'),
    similarOtherCities.items.map((item) => item.id).join('|'),
    layout,
  ]);

  const showProductSwitch = /^\/anunturi(?:\/[^/]+)?\/?$/.test(pathname || '');

  return (
    <div ref={catalogMotionRef} className="mx-auto max-w-[1240px] px-3 pt-3 pb-[calc(96px+env(safe-area-inset-bottom,0px))] sm:px-6 sm:pt-5">
      <Suspense fallback={null}>
        <SearchParamsSync onSync={handleSearchParamsSync} />
      </Suspense>
      {/* Breadcrumbs */}
      <nav
        aria-label="Breadcrumb"
        className="no-scrollbar mb-3 flex items-center gap-1 overflow-x-auto whitespace-nowrap text-xs text-[var(--text-muted)]"
      >
        <Link href="/" className="hover:text-[var(--primary)]">
          Acasă
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-subtle)]" />
        <Link href="/anunturi" className="hover:text-[var(--primary)]">
          Anunțuri
        </Link>
        {activeCategory && (
          <>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-subtle)]" />
            <span className="font-medium text-[var(--text)]">{activeCategory.name}</span>
          </>
        )}
        {city && city !== 'Toată țara' && (
          <>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-subtle)]" />
            <span className="font-medium text-[var(--text)]">{city}</span>
          </>
        )}
      </nav>

      {/* DESKTOP (>= 1024px): Unified Search Bar + Quick Radius Pills & Detachable Active Chips */}
      <div className="hidden lg:block">
        <div className={showProductSwitch ? 'product-switch-container product-switch-catalog-desktop' : undefined}>
        <div className={showProductSwitch ? 'product-switch-row' : undefined}>
        <div className={showProductSwitch ? 'product-switch-search' : undefined}>
        <form
          onSubmit={handleSearchSubmit}
          className="rounded-full border border-[#E5E7EB] bg-white/90 py-1.5 pl-4 pr-2 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_10px_28px_rgba(15,23,42,0.08)] backdrop-blur-md transition focus-within:border-[var(--primary)]/50 dark:border-[#1F2937] dark:bg-[#111827]/85 dark:shadow-[0_12px_32px_rgba(0,0,0,0.40)]"
        >
          <div className="grid grid-cols-[1.45fr_1fr_140px_auto] items-center">
            <SearchInputWithSuggestions
              value={q}
              onChange={setQ}
              onSelectQuery={handleCatalogSuggestionSelect}
              placeholder="Ce cauți? (ex. iPhone 14, mașină, apartament...)"
              ariaLabel="Caută anunțuri"
              className="pr-2"
              inputClassName="min-h-[44px] pl-9 pr-10 text-base"
            />

            <div className="flex min-w-0 items-center border-l border-[var(--border)] px-2">
              <UnifiedLocationSearch
                id="catalog-location-search"
                value={city}
                county={county}
                placeholder="Localitate..."
                ariaLabel="Caută oraș, comună sau sat"
                showGpsButton
                gpsLoading={gpsLoading}
                gpsCity={gpsCity}
                onUseGps={async () => {
                  const detected = await requestGpsLocation(false);
                  if (detected) {
                    const matched = getLastGpsLocality() || findCityByNameOrSlug(detected);
                    setCity(matched?.name || detected);
                    setCounty(matched?.county || '');
                    setRadiusKm(25);
                  }
                }}
                onSelect={(item) => {
                  setCity(item.name);
                  setCounty(item.county);
                  if (radiusKm < 0) setRadiusKm(25);
                }}
                onClearToCountry={() => {
                  setCounty('');
                  setCity('Toată țara');
                  setRadiusKm(-1);
                  setSelectedCity('Toată țara');
                }}
                inputClassName="min-h-[44px] border-0 bg-transparent text-base shadow-none focus:ring-0"
              />
            </div>

            <div className="flex items-center border-l border-[var(--border)] px-2">
              <select
                value={String(radiusKm)}
                onChange={(e) => handleRadiusChange(Number(e.target.value))}
                disabled={city === 'Toată țara'}
                aria-label="Rază"
                className="min-h-[44px] w-full cursor-pointer rounded-xl bg-transparent px-1.5 py-2 text-base font-medium text-[var(--text)] focus:outline-none disabled:opacity-50"
              >
                {RADIUS_OPTIONS.map((r) => (
                  <option key={r.value} value={String(r.value)}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              className="flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#0F172A] px-5 py-2 text-sm font-semibold text-white transition hover:opacity-90 dark:bg-[#F8FAFC] dark:text-[#0B1120]"
            >
              <Search className="h-4 w-4 shrink-0" />
              <span>Caută</span>
            </button>
          </div>
        </form>
        </div>
        {showProductSwitch && (
            <ProductSwitch
              active="listings"
              city={city && city !== 'Toată țara' ? city : county && county !== 'Toată țara' ? county : 'Toată țara'}
              radius={radiusKm}
              query={q}
            />
        )}
        </div>
        </div>

        {/* Single row below bar: Quick radius pills (left) + Detachable active filter chips (right) */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {quickRadiusPills.map((pill) => {
              const active =
                city === 'Toată țara'
                  ? pill.value === -1
                  : radiusKm === pill.value;
              return (
                <button
                  key={pill.label}
                  type="button"
                  onClick={() => {
                    if (pill.value === -1) {
                      setCounty('');
                      setCity('Toată țara');
                      setRadiusKm(-1);
                      setSelectedCity('Toată țara');
                    } else {
                      setRadiusKm(pill.value);
                    }
                  }}
                  className={`min-h-[38px] rounded-full border px-3.5 py-1 text-xs font-medium transition-colors duration-150 ${
                    active
                      ? 'border-[#0F172A] bg-[#0F172A] font-semibold text-white dark:border-[#F8FAFC] dark:bg-[#F8FAFC] dark:text-[#0B1120]'
                      : 'border-[#E3E6EC] bg-transparent text-[#1F2937] hover:border-[#0F172A]/40 dark:border-[#243044] dark:text-[#E2E8F0] dark:hover:border-[#F8FAFC]/40'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          {activeChips.length > 0 && (
            <div
              className="flex flex-wrap items-center justify-end gap-1.5"
              id="active-filter-chips"
            >
              {activeChips.map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={chip.onRemove}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-[var(--primary)]/30 bg-[var(--primary-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--primary)] transition hover:bg-[#2563EB] hover:text-white"
                >
                  <span>{chip.label}</span>
                  <X className="h-3 w-3 shrink-0" />
                </button>
              ))}
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-[32px] rounded-full px-2.5 py-1 text-xs font-bold text-[var(--text-muted)] underline hover:text-[var(--text)]"
              >
                Șterge filtrele
              </button>
            </div>
          )}
        </div>
      </div>

      {/* MOBILE (< 1024px): Compact Above-the-Fold Header (~120px) */}
      <div className="space-y-2 lg:hidden">
        {showProductSwitch && (
            <ProductSwitch
              active="listings"
              city={city && city !== 'Toată țara' ? city : county && county !== 'Toată țara' ? county : 'Toată țara'}
              radius={radiusKm}
              query={q}
            />
        )}
        {/* Row 1: Modern Glass Floating Search Pill */}
        <form
          onSubmit={handleSearchSubmit}
          className="flex h-[60px] items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white/90 py-1 pl-3.5 pr-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_10px_28px_rgba(15,23,42,0.08)] backdrop-blur-md transition focus-within:border-[var(--primary)]/50 dark:border-[#1F2937] dark:bg-[#111827]/85 dark:shadow-[0_12px_32px_rgba(0,0,0,0.40)]"
        >
          <SearchInputWithSuggestions
            value={q}
            onChange={setQ}
            onSelectQuery={handleCatalogSuggestionSelect}
            placeholder="Ce cauți azi?"
            ariaLabel="Caută anunțuri"
            showLeadingIcon={true}
            className="min-w-0 flex-1"
            inputClassName="min-h-[44px] pl-8 pr-11 text-base"
          />
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Alege localitatea și raza"
            className="flex h-[44px] shrink-0 items-center gap-1 rounded-full bg-[#F1F3F7] px-2.5 text-[13px] font-semibold whitespace-nowrap text-[var(--text)] transition hover:bg-[#E5E9F0] dark:bg-[#1B2436] dark:hover:bg-[#243046]"
          >
            <span className="max-w-[130px] truncate">
              {city !== 'Toată țara'
                ? `${city}${radiusKm >= 0 ? ` · +${radiusKm} km` : ''}`
                : 'Toată țara'}
            </span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
          </button>
          <button
            type="button"
            id="mobile-filters-pill-btn"
            onClick={() => setDrawerOpen(true)}
            aria-label="Filtre"
            className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--text)] transition hover:bg-[var(--surface-muted)]"
          >
            <SlidersHorizontal className="h-[18px] w-[18px]" />
            {activeFilterCount > 0 && (
              <span className="absolute right-1.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#2563EB] px-1 text-[10px] font-bold text-white">
                {activeFilterCount}
              </span>
            )}
          </button>
        </form>

        {/* Row 2: Horizontal scrollable touch pills (>= 44px) */}
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
          <button
            type="button"
            id="mobile-filters-btn"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-[#0F172A] px-4 text-xs font-semibold text-white dark:bg-[#F8FAFC] dark:text-[#0B1120]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
            <span>Filtre{activeFilterCount > 0 ? ` · ${activeFilterCount}` : ''}</span>
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--text)]"
          >
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--primary)]" />
            <span>
              {city !== 'Toată țara'
                ? `${city}${radiusKm >= 0 ? ` +${radiusKm} km` : ''}`
                : 'Toată țara'}
            </span>
          </button>

          {!isJobsSearch && (
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className={`inline-flex min-h-[44px] shrink-0 items-center rounded-full border px-3.5 text-xs font-semibold ${
                minPrice || maxPrice
                  ? 'border-[#2563EB] bg-[#2563EB] text-white'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
              }`}
            >
              {minPrice || maxPrice ? `${minPrice || '0'}–${maxPrice || '∞'}` : 'Preț'}
            </button>
          )}

          {showConditionFilter && (
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className={`inline-flex min-h-[44px] shrink-0 items-center rounded-full border px-3.5 text-xs font-semibold ${
                conditions.length > 0
                  ? 'border-[#2563EB] bg-[#2563EB] text-white'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
              }`}
            >
              {conditions.length > 0 ? `Stare (${conditions.length})` : 'Stare'}
            </button>
          )}

          <button
            type="button"
            onClick={handleSaveSearch}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--primary)]"
          >
            <Bookmark className="h-3.5 w-3.5 shrink-0" />
            <span>Salvează</span>
          </button>

          <button
            type="button"
            onClick={() => setShowMap((v) => !v)}
            aria-pressed={showMap}
            className={"inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold " + (
              showMap
                ? 'border-[#2563EB] bg-[#2563EB] text-white'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
            )}
          >
            <MapIcon className="h-3.5 w-3.5 shrink-0" />
            <span>Hartă</span>
          </button>
        </div>

        {/* Row 3: Title + Count (left) + Sort dropdown (right) */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="min-w-0">
            <p className="whitespace-normal break-words font-heading text-lg font-extrabold text-[var(--text)]">
              {headingTitle}
            </p>
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {!isCatalogReady
                ? 'Se încarcă...'
                : `${displayResult.total} ${displayResult.total === 1 ? 'rezultat' : 'rezultate'}`}
            </p>
          </div>

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortOption)}
            aria-label="Sortare"
            className="min-h-[44px] max-w-[170px] shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-base font-semibold text-[var(--text)]"
          >
            <option value="relevanta">Relevanță</option>
            <option value="noi">Cele mai noi</option>
            <option value="pret_asc">Preț crescător</option>
            <option value="pret_desc">Preț descrescător</option>
            <option value="aproape" disabled={city === 'Toată țara' && !county}>
              Cele mai aproape
            </option>
          </select>
        </div>

        {activeChips.length > 0 && (
          <div
            className="flex flex-wrap items-center gap-1.5 pt-0.5"
            aria-label="Filtre active"
          >
            {activeChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={chip.onRemove}
                className="inline-flex min-h-[34px] max-w-full items-center gap-1.5 rounded-full border border-[var(--primary)]/30 bg-[var(--primary-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--primary)] transition hover:bg-[#2563EB] hover:text-white"
              >
                <span className="truncate">{chip.label}</span>
                <X className="h-3.5 w-3.5 shrink-0" />
              </button>
            ))}
            {activeChips.length >= 2 && (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-[34px] shrink-0 rounded-full px-2.5 py-1 text-xs font-bold text-[var(--text-muted)] underline hover:text-[var(--text)]"
              >
                Resetează
              </button>
            )}
          </div>
        )}
      </div>

      {autoCategoryApplied && categorySlug && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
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
            className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 font-semibold text-[var(--primary)] transition hover:border-[#2563EB]"
          >
            Caută în toate categoriile
          </button>
        </div>
      )}

      {/* Main Catalog Layout: Sticky 276px Sidebar + Results */}
      <div className="mt-4 grid grid-cols-1 gap-6 lg:mt-5 lg:grid-cols-[276px_minmax(0,1fr)]">
        {/* Desktop Sticky Sidebar (276px) */}
        <aside className="hidden lg:block">
          <div className="sticky top-[78px] max-h-[calc(100vh-108px)] overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xs">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-heading text-sm font-extrabold text-[var(--text)]">Filtre</h2>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs font-bold text-[var(--primary)] hover:underline"
                >
                  Resetează
                </button>
              )}
            </div>
            {filterControls}
          </div>
        </aside>

        {/* Results Column */}
        <div className="min-w-0">
          {/* Desktop Single-Row Results Toolbar */}
          <div className="mb-3 hidden flex-wrap items-center justify-between gap-3 lg:flex">
            <div className="flex min-w-0 flex-[1_1_280px] flex-wrap items-center gap-2.5">
              <h1 className="min-w-0 whitespace-normal break-words font-heading text-[24px] font-extrabold leading-tight text-[var(--text)]">
                {headingTitle}
                {city !== 'Toată țara' ? ` · ${city}` : ''}
              </h1>
              <span className="shrink-0 rounded-full bg-[var(--surface-muted)] px-3 py-1 text-xs font-bold text-[var(--text-muted)]">
                {!isCatalogReady
                  ? 'Se încarcă...'
                  : `${displayResult.total} ${displayResult.total === 1 ? 'anunț' : 'anunțuri'}`}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={handleSaveSearch}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--primary-soft)] px-3.5 text-xs font-bold text-[var(--primary)] transition hover:bg-[#2563EB] hover:text-white"
              >
                <Bookmark className="h-4 w-4 shrink-0" />
                <span>Salvează căutarea</span>
              </button>

              <button
                type="button"
                onClick={() => setShowMap((v) => !v)}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition ${
                  showMap
                    ? 'border-[#2563EB] bg-[#2563EB] text-white'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[#2563EB]'
                }`}
              >
                <MapIcon className="h-4 w-4 shrink-0" />
                <span>Hartă</span>
              </button>

              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as SortOption)}
                aria-label="Sortare"
                className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-base font-semibold text-[var(--text)]"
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

              <div className="flex h-[44px] items-center rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-0.5">
                <button
                  type="button"
                  onClick={() => setLayout('grid')}
                  aria-label="Vizualizare grilă"
                  className={`flex h-10 w-10 items-center justify-center rounded-lg transition ${
                    layout === 'grid'
                      ? 'bg-[var(--surface)] text-[var(--primary)] shadow-sm'
                      : 'text-[var(--text-subtle)] hover:text-[var(--text)]'
                  }`}
                >
                  <Grid className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setLayout('list')}
                  aria-label="Vizualizare listă"
                  className={`flex h-10 w-10 items-center justify-center rounded-lg transition ${
                    layout === 'list'
                      ? 'bg-[var(--surface)] text-[var(--primary)] shadow-sm'
                      : 'text-[var(--text-subtle)] hover:text-[var(--text)]'
                  }`}
                >
                  <List className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Product vs Accessory tabs below toolbar */}
          {(!activeCategoryUx || activeCategoryUx.interactionMode === 'product') && (
            <div
              className="no-scrollbar mb-4 flex flex-wrap items-center gap-1.5 overflow-x-auto pb-0.5"
              role="tablist"
              aria-label="Separare produse și accesorii"
            >
              <button
                type="button"
                onClick={() => setProductScope('all')}
                className={`min-h-[36px] shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  productScope === 'all'
                    ? 'bg-[#0F172A] text-white dark:bg-[#F8FAFC] dark:text-[#0B1120]'
                    : 'border border-[#E3E6EC] bg-transparent text-[#1F2937] hover:border-[#0F172A]/40 dark:border-[#243044] dark:text-[#E2E8F0]'
                }`}
              >
                Toate ({result.mainCount + result.accessoryCount})
              </button>
              <button
                type="button"
                onClick={() => setProductScope('main')}
                className={`min-h-[36px] shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  productScope === 'main'
                    ? 'bg-[#0F172A] text-white dark:bg-[#F8FAFC] dark:text-[#0B1120]'
                    : 'border border-[#E3E6EC] bg-transparent text-[#1F2937] hover:border-[#0F172A]/40 dark:border-[#243044] dark:text-[#E2E8F0]'
                }`}
              >
                Produse principale ({result.mainCount})
              </button>
              <button
                type="button"
                onClick={() => setProductScope('accessory')}
                className={`min-h-[36px] shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  productScope === 'accessory'
                    ? 'bg-[#0F172A] text-white dark:bg-[#F8FAFC] dark:text-[#0B1120]'
                    : 'border border-[#E3E6EC] bg-transparent text-[#1F2937] hover:border-[#0F172A]/40 dark:border-[#243044] dark:text-[#E2E8F0]'
                }`}
              >
                Accesorii / Piese ({result.accessoryCount})
              </button>
            </div>
          )}

          {activeCategory?.slug === 'locuri-de-munca' && currentUser?.accountType !== 'business' && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--primary)]/20 bg-[var(--primary-soft)]/60 px-3.5 py-2.5 text-xs sm:text-sm">
              <span className="text-[var(--text)]">
                Ești firmă și cauți angajați?{' '}
                <strong className="font-semibold">Publică gratuit, verificat prin CUI.</strong>
              </span>
              <Link
                href="/angajatori"
                className="inline-flex min-h-[36px] items-center gap-1 font-bold text-[var(--primary)] transition hover:underline"
              >
                <span>Publică gratuit</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}

          {/* Toggleable Map View */}
          {showMap && !isAndroidWebViewOrNative() && (
            <div className="mb-5 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
              <SearchMap
                query={mapQuery}
                categorySlug={categorySlug || ''}
                dark={theme === 'dark'}
              />
            </div>
          )}

          <AdSlot
            slot="category_top"
            category={categorySlug}
            county={county || (city !== 'Toată țara' ? city : '')}
            className="mb-4"
          />

          {!isCatalogReady ? (
            <div
              aria-label="Se încarcă anunțurile"
              className="grid grid-cols-2 gap-x-[14px] gap-y-5 lg:grid-cols-3 xl:grid-cols-4 lg:gap-x-[18px] lg:gap-y-7"
            >
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="animate-pulse">
                  <div className="aspect-[4/3] w-full rounded-2xl bg-[var(--surface-muted)]" />
                  <div className="space-y-2 px-0.5 pt-2.5">
                    <div className="h-3.5 w-3/4 rounded bg-[var(--surface-muted)]" />
                    <div className="h-4 w-1/2 rounded bg-[var(--surface-muted)]" />
                    <div className="h-3 w-2/3 rounded bg-[var(--surface-muted)]" />
                  </div>
                </div>
              ))}
            </div>
          ) : paginatedItems.length === 0 ? (
            <div className="space-y-6">
              <div className="rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--surface)] p-6 text-center sm:p-10">
                <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[var(--primary-soft)] text-[var(--primary)]">
                  <MapPin className="h-5 w-5" />
                </span>
                <p className="mt-3 font-heading text-lg font-bold text-[var(--text)]">
                  {hasLocationFilter
                    ? `Nu există încă ${isJobsSearch ? 'joburi' : 'anunțuri'} în ${locationFallbackLabel}`
                    : 'Nu am găsit anunțuri potrivite'}
                </p>
                <p className="mt-1 text-sm text-[var(--text-muted)]">
                  {hasLocationFilter
                    ? 'Extinde raza, caută în toată țara sau salvează o alertă pentru notificări.'
                    : 'Încearcă să mărești raza în km, să schimbi cuvântul-cheie sau să resetezi filtrele.'}
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  {hasLocationFilter && city && city !== 'Toată țara' && radiusKm >= 0 && radiusKm < 100 && (
                    <button
                      type="button"
                      onClick={() => setRadiusKm(nextEmptyRadius)}
                      className="min-h-[44px] rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#1D4ED8]"
                    >
                      Caută pe +{nextEmptyRadius} km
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
                      className="min-h-[44px] rounded-xl border border-[var(--primary)] bg-[var(--primary-soft)] px-4 py-2.5 text-sm font-bold text-[var(--primary)] transition hover:bg-[#2563EB] hover:text-white"
                    >
                      Toată țara
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSaveSearch}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2.5 text-sm font-semibold text-[var(--text)] transition hover:border-[#2563EB] hover:text-[var(--primary)]"
                  >
                    <Bookmark className="h-4 w-4" />
                    <span>Salvează alertă</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQ('');
                      setCity('Toată țara');
                      setRadiusKm(-1);
                      setSelectedCity('Toată țara');
                      resetFilters();
                    }}
                    className="min-h-[44px] rounded-xl border border-[var(--border)] px-4 py-2.5 text-sm font-semibold text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)]"
                  >
                    Resetează filtrele
                  </button>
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
                          : 'grid grid-cols-2 gap-x-[14px] gap-y-5 lg:grid-cols-3 xl:grid-cols-4 lg:gap-x-[18px] lg:gap-y-7'
                      }
                    >
                      {similarOtherCities.items.map((item) => (
                        <ListingMotionItem key={item.id} id={item.id}>
                          <ListingCard
                            listing={item}
                            layout={layout}
                            distance={similarOtherCities.distances[item.id]}
                          />
                        </ListingMotionItem>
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
                  : 'grid grid-cols-2 gap-x-[14px] gap-y-5 lg:grid-cols-3 xl:grid-cols-4 lg:gap-x-[18px] lg:gap-y-7'
              }
            >
              {feedItems.map((entry) => {
                if (entry.kind === 'listing') {
                  return (
                    <ListingMotionItem key={entry.listing.id} id={entry.listing.id}>
                      <ListingCard
                        listing={entry.listing}
                        layout={layout}
                        distance={displayResult.distances[entry.listing.id]}
                      />
                    </ListingMotionItem>
                  );
                }

                return (
                  <AdSlot
                    key={entry.key}
                    slot="in_feed"
                    category={categorySlug}
                    county={county || (city !== 'Toată țara' ? city : '')}
                    slotIndex={entry.slotIndex}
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
                onClick={() => handleRadiusChange(-1)}
                className="min-h-[44px] shrink-0 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#1D4ED8]"
              >
                Extinde căutarea
              </button>
            </div>
          )}

          {/* Pagination (44x44px buttons, active #2563EB + #FFFFFF) */}
          {totalPages > 1 && (
            <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
              {Array.from({ length: totalPages }).map((_, idx) => {
                const p = idx + 1;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      setPage(p);
                      if (typeof window !== 'undefined') {
                        const scrollTopNow = () => {
                          window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
                          document.documentElement.scrollTop = 0;
                          document.body.scrollTop = 0;
                        };
                        scrollTopNow();
                        requestAnimationFrame(scrollTopNow);
                      }
                    }}
                    className={`h-11 min-w-[44px] rounded-xl px-3 text-sm font-bold transition ${
                      page === p
                        ? 'bg-[#2563EB] text-white shadow-sm'
                        : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:border-[#2563EB]'
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          )}

          {serverHasMore && serverCursor && (
            <div className="mt-6 flex justify-center">
              <button
                type="button"
                onClick={loadMoreFromServer}
                disabled={loadingMoreServer}
                className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-5 py-2.5 text-sm font-bold text-[var(--text)] transition hover:border-[#2563EB] hover:text-[#2563EB] disabled:opacity-60"
              >
                {loadingMoreServer ? 'Se încarcă...' : 'Încarcă mai multe anunțuri'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Bottom-Sheet Filter Drawer (< 1024px) */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end bg-black/50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Filtre căutare"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full flex-col rounded-t-3xl border-t border-[var(--border)] bg-[var(--surface)] shadow-2xl"
          >
            {/* Sticky Header */}
            <div className="flex shrink-0 items-center justify-between border-b border-[var(--border)] px-4 py-3">
              <h2 className="font-heading text-base font-extrabold text-[var(--text)]">
                Filtre{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
              </h2>
              <div className="flex items-center gap-2">
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="min-h-[44px] px-2 text-xs font-bold text-[var(--primary)] hover:underline"
                  >
                    Resetează
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Închide filtrele"
                  className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-muted)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Scrollable Body (includes location & radius on mobile) */}
            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {!isJobsSearch && (
                <details
                  open
                  className="group rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/35 p-3"
                >
                  <summary className="flex min-h-[36px] cursor-pointer list-none items-center justify-between text-xs font-bold uppercase tracking-wide text-[var(--text)]">
                    <span>Localitate & Rază</span>
                    <ChevronDown className="h-4 w-4 text-[var(--text-muted)] transition-transform group-open:rotate-180 motion-reduce:transition-none" />
                  </summary>
                  <div className="mt-2.5 space-y-2">
                    <UnifiedLocationSearch
                      id="mobile-drawer-location-search"
                      value={city}
                      county={county}
                      placeholder="Caută oraș, comună sau sat..."
                      ariaLabel="Caută oraș, comună sau sat"
                      showGpsButton
                      gpsLoading={gpsLoading}
                      gpsCity={gpsCity}
                      onUseGps={async () => {
                        const detected = await requestGpsLocation(false);
                        if (detected) {
                          const matched = getLastGpsLocality() || findCityByNameOrSlug(detected);
                          setCity(matched?.name || detected);
                          setCounty(matched?.county || '');
                          setRadiusKm(25);
                        }
                      }}
                      onSelect={(item) => {
                        setCity(item.name);
                        setCounty(item.county);
                        if (radiusKm < 0) setRadiusKm(25);
                      }}
                      onClearToCountry={() => {
                        setCounty('');
                        setCity('Toată țara');
                        setRadiusKm(-1);
                        setSelectedCity('Toată țara');
                      }}
                      inputClassName="min-h-[44px] text-base"
                    />
                    {city && city !== 'Toată țara' && (
                      <select
                        value={String(radiusKm)}
                        onChange={(e) => handleRadiusChange(Number(e.target.value))}
                        aria-label="Rază km"
                        className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-base font-medium text-[var(--text)]"
                      >
                        {RADIUS_OPTIONS.map((r) => (
                          <option key={r.value} value={String(r.value)}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </details>
              )}
              {filterControls}
            </div>

            {/* Sticky Footer */}
            <div className="shrink-0 border-t border-[var(--border)] bg-[var(--surface)] p-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))]">
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="min-h-[48px] w-full rounded-xl bg-[#2563EB] py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1D4ED8]"
              >
                Vezi {displayResult.total} rezultate
              </button>
            </div>
          </div>
        </div>
      )}

      {activeCityLinks && activeCityLinks.length > 0 && (
        <section
          aria-label="Anunțuri active după oraș"
          className="mt-8 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
        >
          <h2 className="font-heading text-sm font-extrabold text-[var(--text)]">
            Anunțuri active după oraș
          </h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {activeCityLinks.map((item) => (
              <Link
                key={`${item.catSlug}-${item.citySlug}`}
                href={`/anunturi/${item.catSlug}/${item.citySlug}`}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs font-medium text-[var(--text)] transition hover:border-[var(--primary)] hover:text-[var(--primary)]"
              >
                <span>
                  {activeCategory ? `${activeCategory.name} în ${item.cityName}` : item.cityName}
                </span>
                <span className="text-[11px] font-bold text-[var(--text-muted)]">
                  ({item.count})
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
