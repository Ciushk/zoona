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
import { CATEGORIES, getCategoryBySlug, getSubcategoryBySlug } from '@/lib/categories';
import { formatPrice } from '@/lib/diacritics';
import {
  findCityByNameOrSlug,
  getCitiesByCounty,
  RADIUS_OPTIONS,
  ROMANIAN_CITIES,
  ROMANIAN_COUNTIES,
} from '@/lib/locations';
import { filterAndSortListings } from '@/lib/search';
import type { ListingCondition, SearchFilters, SellerType, SortOption } from '@/lib/types';
import { ListingCard } from './ListingCard';
import { useMarketplace } from './MarketplaceProvider';

interface SearchCatalogClientProps {
  initialCategorySlug?: string;
  initialCitySlug?: string;
}

const PAGE_SIZE = 12;

export function SearchCatalogClient({
  initialCategorySlug,
  initialCitySlug,
}: SearchCatalogClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const {
    ready,
    listings,
    currency,
    saveSearch,
    selectedCity,
    gpsCity,
    gpsLoading,
    requestGpsLocation,
  } = useMarketplace();

  const hasExplicitLocationInUrl = Boolean(
    initialCitySlug || searchParams.get('oras') || searchParams.get('judet')
  );
  const initialCityObj = findCityByNameOrSlug(initialCitySlug || searchParams.get('oras'));

  const [q, setQ] = useState(searchParams.get('q') || '');
  const [categorySlug, setCategorySlug] = useState(
    initialCategorySlug || searchParams.get('categorie') || ''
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
      const matched = findCityByNameOrSlug(selectedCity);
      setCity(matched?.name || selectedCity);
      if (matched?.county) setCounty(matched.county);
      setRadiusKm(25);
    }
  }, [ready, selectedCity]);
  const [minPrice, setMinPrice] = useState(searchParams.get('min') || '');
  const [maxPrice, setMaxPrice] = useState(searchParams.get('max') || '');
  const [condition, setCondition] = useState<ListingCondition | ''>(
    (searchParams.get('stare') as ListingCondition | '') || ''
  );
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

  // Dynamic subcategory-specific attributes (attr_<key>=val)
  const [dynamicAttrs, setDynamicAttrs] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    searchParams.forEach((v, k) => {
      if (k.startsWith('attr_') && v) {
        initial[k.slice(5)] = v;
      }
    });
    return initial;
  });

  // Legacy quick category filters (used when no specific subcategory is chosen)
  const [brand, setBrand] = useState(searchParams.get('brand') || '');
  const [storage, setStorage] = useState(searchParams.get('stocare') || '');
  const [batteryMin, setBatteryMin] = useState(searchParams.get('baterie') || '');
  const [warranty, setWarranty] = useState(searchParams.get('garantie') || '');
  const [yearMin, setYearMin] = useState(searchParams.get('an_min') || '');
  const [kmMax, setKmMax] = useState(searchParams.get('km_max') || '');
  const [fuel, setFuel] = useState(searchParams.get('combustibil') || '');
  const [gearbox, setGearbox] = useState(searchParams.get('cutie') || '');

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
    if (categorySlug && subcategorySlug) params.set('subcategorie', subcategorySlug);
    if (county) params.set('judet', county);
    if (city && city !== 'Toată țara') {
      params.set('oras', city);
      if (radiusKm > 0) params.set('raza', String(radiusKm));
    }
    if (minPrice) params.set('min', minPrice);
    if (maxPrice) params.set('max', maxPrice);
    if (condition) params.set('stare', condition);
    if (sellerType) params.set('vanzator', sellerType);
    if (productScope !== 'all') params.set('tip', productScope);
    if (shipsByCourier) params.set('curier', '1');
    if (withPhotosOnly) params.set('poze', '1');
    if (sort && sort !== 'relevanta') params.set('sort', sort);
    if (brand) params.set('brand', brand);
    if (storage) params.set('stocare', storage);
    if (batteryMin) params.set('baterie', batteryMin);
    if (warranty) params.set('garantie', warranty);
    if (yearMin) params.set('an_min', yearMin);
    if (kmMax) params.set('km_max', kmMax);
    if (fuel) params.set('combustibil', fuel);
    if (gearbox) params.set('cutie', gearbox);
    Object.entries(dynamicAttrs).forEach(([k, v]) => {
      if (v) params.set(`attr_${k}`, v);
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
    categorySlug,
    subcategorySlug,
    county,
    city,
    radiusKm,
    minPrice,
    maxPrice,
    condition,
    sellerType,
    productScope,
    shipsByCourier,
    withPhotosOnly,
    sort,
    brand,
    storage,
    batteryMin,
    warranty,
    yearMin,
    kmMax,
    fuel,
    gearbox,
    dynamicAttrs,
    pathname,
    router,
    searchParams,
  ]);

  const activeCategory = getCategoryBySlug(categorySlug);
  const activeSubcategory = getSubcategoryBySlug(categorySlug, subcategorySlug);
  const filterableSubAttrs = useMemo(
    () => (activeSubcategory?.attributes_schema || []).filter((f) => f.filterable),
    [activeSubcategory]
  );
  const availableCities = useMemo(
    () => (county ? getCitiesByCounty(county) : ROMANIAN_CITIES),
    [county]
  );

  const isElectronics =
    !activeSubcategory &&
    (categorySlug === 'electronice-telefoane' ||
      q.toLowerCase().includes('iphone') ||
      q.toLowerCase().includes('samsung') ||
      q.toLowerCase().includes('macbook'));
  const isAuto = !activeSubcategory && categorySlug === 'auto-moto';

  const filters: SearchFilters = useMemo(
    () => ({
      q,
      category: categorySlug || undefined,
      subcategory: subcategorySlug || undefined,
      county: county || undefined,
      city: city && city !== 'Toată țara' ? city : undefined,
      radiusKm: city && city !== 'Toată țara' ? radiusKm : -1,
      minPrice: minPrice ? Number(minPrice) : undefined,
      maxPrice: maxPrice ? Number(maxPrice) : undefined,
      currency,
      condition,
      sellerType,
      productScope,
      shipsByCourier,
      withPhotosOnly,
      sort,
      dynamicAttributes: Object.keys(dynamicAttrs).length > 0 ? dynamicAttrs : undefined,
      brand: brand || undefined,
      storage: storage || undefined,
      batteryMin: batteryMin ? Number(batteryMin) : undefined,
      warranty: warranty || undefined,
      yearMin: yearMin ? Number(yearMin) : undefined,
      kmMax: kmMax ? Number(kmMax) : undefined,
      fuel: fuel || undefined,
      gearbox: gearbox || undefined,
    }),
    [
      q,
      categorySlug,
      subcategorySlug,
      county,
      city,
      radiusKm,
      minPrice,
      maxPrice,
      currency,
      condition,
      sellerType,
      productScope,
      shipsByCourier,
      withPhotosOnly,
      sort,
      dynamicAttrs,
      brand,
      storage,
      batteryMin,
      warranty,
      yearMin,
      kmMax,
      fuel,
      gearbox,
    ]
  );

  const result = useMemo(() => filterAndSortListings(listings, filters), [listings, filters]);
  const extraNationwide = useMemo(() => {
    if (!city || city === 'Toată țara') return 0;
    const nationwide = filterAndSortListings(listings, {
      ...filters,
      city: undefined,
      radiusKm: -1,
    });
    return Math.max(0, nationwide.total - result.total);
  }, [listings, filters, city, result.total]);
  const totalPages = Math.max(1, Math.ceil(result.items.length / PAGE_SIZE));
  const paginatedItems = result.items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [filters]);

  const resetFilters = () => {
    setSubcategorySlug('');
    setCounty('');
    setDynamicAttrs({});
    setMinPrice('');
    setMaxPrice('');
    setCondition('');
    setSellerType('');
    setProductScope('all');
    setShipsByCourier(false);
    setWithPhotosOnly(false);
    setBrand('');
    setStorage('');
    setBatteryMin('');
    setWarranty('');
    setYearMin('');
    setKmMax('');
    setFuel('');
    setGearbox('');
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
    if (condition) summaryParts.push(`Stare: ${condition}`);
    if (sellerType) summaryParts.push(sellerType === 'firma' ? 'Firmă' : 'Persoană fizică');
    if (withPhotosOnly) summaryParts.push('Doar cu poze');
    if (shipsByCourier) summaryParts.push('Trimite prin curier');
    Object.entries(dynamicAttrs).forEach(([, v]) => {
      if (v) summaryParts.push(v);
    });

    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (categorySlug && subcategorySlug) params.set('subcategorie', subcategorySlug);
    if (county) params.set('judet', county);
    if (city && city !== 'Toată țara') {
      params.set('oras', city);
      if (radiusKm > 0) params.set('raza', String(radiusKm));
    }
    if (minPrice) params.set('min', minPrice);
    if (maxPrice) params.set('max', maxPrice);
    if (condition) params.set('stare', condition);
    if (sellerType) params.set('vanzator', sellerType);
    if (productScope !== 'all') params.set('tip', productScope);
    if (shipsByCourier) params.set('curier', '1');
    if (withPhotosOnly) params.set('poze', '1');
    if (sort && sort !== 'relevanta') params.set('sort', sort);
    if (brand) params.set('brand', brand);
    if (storage) params.set('stocare', storage);
    if (batteryMin) params.set('baterie', batteryMin);
    if (warranty) params.set('garantie', warranty);
    if (yearMin) params.set('an_min', yearMin);
    if (kmMax) params.set('km_max', kmMax);
    if (fuel) params.set('combustibil', fuel);
    if (gearbox) params.set('cutie', gearbox);
    Object.entries(dynamicAttrs).forEach(([k, v]) => {
      if (v) params.set(`attr_${k}`, v);
    });
    const qs = params.toString();
    const fullUrl = categorySlug
      ? `/anunturi/${categorySlug}${qs ? `?${qs}` : ''}`
      : `/anunturi${qs ? `?${qs}` : ''}`;

    const serializedDynamic = Object.fromEntries(
      Object.entries(dynamicAttrs)
        .filter(([, v]) => Boolean(v))
        .map(([k, v]) => [`attr_${k}`, v])
    );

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
        storage,
        condition,
        sellerType,
        minPrice,
        maxPrice,
        shipsByCourier: shipsByCourier ? '1' : '',
        withPhotosOnly: withPhotosOnly ? '1' : '',
        ...serializedDynamic,
      },
    });
  };

  const handleCategoryChange = (slug: string) => {
    setCategorySlug(slug);
    setSubcategorySlug('');
    setDynamicAttrs({});
    setBrand('');
    setStorage('');
    setBatteryMin('');
    setWarranty('');
    setYearMin('');
    setKmMax('');
    setFuel('');
    setGearbox('');
  };

  const activeFilterCount = [
    subcategorySlug,
    county,
    minPrice,
    maxPrice,
    condition,
    sellerType,
    shipsByCourier ? '1' : '',
    withPhotosOnly ? '1' : '',
    brand,
    storage,
    batteryMin,
    warranty,
    yearMin,
    kmMax,
    fuel,
    gearbox,
    ...Object.values(dynamicAttrs),
  ].filter(Boolean).length;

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

      {/* Subcategory */}
      {activeCategory && activeCategory.subcategories.length > 0 && (
        <div>
          <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]">
            Subcategorie
          </label>
          <select
            value={subcategorySlug}
            onChange={(e) => {
              setSubcategorySlug(e.target.value);
              setDynamicAttrs({});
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
        </div>
      )}

      {/* County */}
      <div>
        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]">
          Județ
        </label>
        <select
          value={county}
          onChange={(e) => {
            const nextCounty = e.target.value;
            setCounty(nextCounty);
            setCity('Toată țara');
            setRadiusKm(-1);
          }}
          className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2.5 text-sm text-[var(--text)]"
        >
          <option value="">Toate județele</option>
          {ROMANIAN_COUNTIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Dynamic subcategory filterable attributes */}
      {filterableSubAttrs.length > 0 && (
        <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--primary-soft)]/40 p-3">
          <p className="text-xs font-bold text-[var(--primary)]">
            Filtre {activeSubcategory?.name}
          </p>
          <div className="space-y-2.5">
            {filterableSubAttrs.map((field) => {
              const val = dynamicAttrs[field.key] || '';
              if (field.options && field.options.length > 0) {
                return (
                  <div key={field.key}>
                    <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                      {field.label}
                    </label>
                    <select
                      value={val}
                      onChange={(e) =>
                        setDynamicAttrs((prev) => {
                          const next = { ...prev };
                          if (e.target.value) next[field.key] = e.target.value;
                          else delete next[field.key];
                          return next;
                        })
                      }
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)]"
                    >
                      <option value="">Oricare</option>
                      {field.options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              }
              return (
                <div key={field.key}>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                    {field.label}{field.unit ? ` (${field.unit})` : ''}
                  </label>
                  <input
                    type={field.type === 'number' ? 'number' : 'text'}
                    value={val}
                    placeholder={field.placeholder || field.label}
                    onChange={(e) =>
                      setDynamicAttrs((prev) => {
                        const next = { ...prev };
                        if (e.target.value) next[field.key] = e.target.value;
                        else delete next[field.key];
                        return next;
                      })
                    }
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)]"
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Price */}
      <div>
        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]">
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
      </div>

      {/* Dynamic Electronics / Phones filters */}
      {isElectronics && (
        <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--primary-soft)]/50 p-3">
          <p className="text-xs font-bold text-[var(--primary)]">Filtre Telefoane & Electronice</p>
          <div className="space-y-2.5">
            <select
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
            >
              <option value="">Toate brandurile</option>
              {['Apple', 'Samsung', 'Xiaomi', 'Microsoft', 'Sony', 'Lenovo'].map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>

            <select
              value={storage}
              onChange={(e) => setStorage(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
            >
              <option value="">Orice stocare</option>
              {['64 GB', '128 GB', '256 GB', '512 GB', '1 TB'].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>

            <select
              value={batteryMin}
              onChange={(e) => setBatteryMin(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
            >
              <option value="">Sănătate baterie (oricare)</option>
              <option value="85">Minim 85%</option>
              <option value="90">Minim 90%</option>
              <option value="95">Minim 95%</option>
            </select>

            <select
              value={warranty}
              onChange={(e) => setWarranty(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
            >
              <option value="">Garanție (oricare)</option>
              <option value="Da, valabilă">Da, valabilă</option>
              <option value="Expirată">Expirată</option>
            </select>
          </div>
        </div>
      )}

      {/* Dynamic Auto filters */}
      {isAuto && (
        <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--primary-soft)]/50 p-3">
          <p className="text-xs font-bold text-[var(--primary)]">Filtre Auto & Moto</p>
          <div className="space-y-2.5">
            <select
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
            >
              <option value="">Toate mărcile</option>
              {['Volkswagen', 'Seat', 'Dacia', 'Skoda', 'BMW', 'Audi'].map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                placeholder="An min"
                value={yearMin}
                onChange={(e) => setYearMin(e.target.value)}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
              />
              <input
                type="number"
                placeholder="Km max"
                value={kmMax}
                onChange={(e) => setKmMax(e.target.value)}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
              />
            </div>
            <select
              value={fuel}
              onChange={(e) => setFuel(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
            >
              <option value="">Combustibil (oricare)</option>
              {['Benzină', 'Diesel', 'Hibrid', 'Electric'].map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </select>
            <select
              value={gearbox}
              onChange={(e) => setGearbox(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
            >
              <option value="">Cutie viteze (oricare)</option>
              <option value="Manuală">Manuală</option>
              <option value="Automată">Automată</option>
            </select>
          </div>
        </div>
      )}

      {/* Condition */}
      <div>
        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]">
          Stare produs
        </label>
        <select
          value={condition}
          onChange={(e) => setCondition(e.target.value as ListingCondition | '')}
          className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2.5 text-sm text-[var(--text)]"
        >
          <option value="">Oricare</option>
          <option value="nou">Nou</option>
          <option value="ca_nou">Ca nou</option>
          <option value="folosit">Folosit</option>
          <option value="defect">Cu defecte / piese</option>
        </select>
      </div>

      {/* Seller Type */}
      <div>
        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]">
          Vânzător
        </label>
        <select
          value={sellerType}
          onChange={(e) => setSellerType(e.target.value as SellerType | '')}
          className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2.5 text-sm text-[var(--text)]"
        >
          <option value="">Toți vânzătorii</option>
          <option value="persoana_fizica">Persoană fizică</option>
          <option value="firma">Firmă</option>
        </select>
      </div>

      {/* Handover & Photos toggles */}
      <div className="space-y-2.5 border-t border-[var(--border)] pt-4">
        <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[var(--text)]">
          <input
            type="checkbox"
            checked={shipsByCourier}
            onChange={(e) => setShipsByCourier(e.target.checked)}
            className="h-4 w-4 rounded accent-[var(--primary)]"
          />
          <span>Trimite și prin curier (la înțelegere)</span>
        </label>
        <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[var(--text)]">
          <input
            type="checkbox"
            checked={withPhotosOnly}
            onChange={(e) => setWithPhotosOnly(e.target.checked)}
            className="h-4 w-4 rounded accent-[var(--primary)]"
          />
          <span>Doar anunțuri cu poze</span>
        </label>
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
              placeholder="Caută (fără diacritice: masina, constanta, iphone 14...)"
              className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] pl-9 pr-3 text-sm text-[var(--text)]"
            />
          </div>

          <div className="relative">
            <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--primary)]" />
            <select
              id="catalog-county-select"
              value={county || (city === 'Toată țara' ? '' : '__gps__')}
              onChange={async (e) => {
                const val = e.target.value;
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
              aria-label="Locație sau județ"
              className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] pl-9 pr-2 text-sm font-medium text-[var(--text)]"
            >
              <option value="">Toată țara</option>
              <option value="__gps__">
                {gpsLoading
                  ? 'Se detectează locația...'
                  : gpsCity
                  ? `Folosește locația mea (${gpsCity})`
                  : 'Folosește locația mea (GPS)'}
              </option>
              {ROMANIAN_COUNTIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {county && (
            <select
              id="catalog-city-select"
              value={city}
              onChange={(e) => {
                setCity(e.target.value);
                if (e.target.value === 'Toată țara') setRadiusKm(-1);
                else if (radiusKm === -1) setRadiusKm(25);
              }}
              aria-label={`Oraș sau sector din ${county}`}
              className="h-11 w-full rounded-xl border border-[var(--primary)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--text)]"
            >
              <option value="Toată țara">
                {county === 'București' ? 'Toate sectoarele (București)' : `Tot județul ${county}`}
              </option>
              {availableCities.map((c) => (
                <option key={c.slug} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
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
          <div className="mt-2 flex items-center gap-2 text-xs">
            <span className="text-[var(--text-muted)]">
              Locație activă: <strong className="text-[var(--text)]">{city !== 'Toată țara' ? city : `Jud. ${county}`}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                setCounty('');
                setCity('Toată țara');
                setRadiusKm(-1);
              }}
              className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-muted)] px-2.5 py-0.5 font-semibold text-[var(--primary)] hover:bg-[var(--primary-soft)]"
            >
              <X className="h-3 w-3" />
              Reset la Toată țara
            </button>
          </div>
        )}

        {/* Integrated toolbar: Product vs Accessory separation + Save Search + Sort + Map + Grid/List */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
          {/* Separation Main Product vs Accessories */}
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
            <span className="text-xs text-[var(--text-subtle)]">{result.total} rezultate</span>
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
              {result.total} {result.total === 1 ? 'anunț' : 'anunțuri'}
            </span>
          </div>

          {/* Toggleable Map View */}
          {showMap && (
            <div className="mb-5 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
              <div className="relative h-64 w-full bg-[var(--surface-muted)]">
                <iframe
                  title={`Hartă aproximativă pentru ${mapCenter.name}`}
                  className="h-full w-full border-0"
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
                    {item.city} · {formatPrice(item.price, item.currency)}
                  </button>
                ))}
              </div>
            </div>
          )}

          {paginatedItems.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-10 text-center">
              <p className="font-heading text-lg font-bold text-[var(--text)]">
                Nu am găsit anunțuri potrivite
              </p>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                Încearcă să mărești raza în km, să schimbi filtrul „Produse principale / Accesorii”
                sau să resetezi filtrele.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQ('');
                  setCity('Toată țara');
                  setRadiusKm(-1);
                  resetFilters();
                }}
                className="mt-4 rounded-xl bg-[var(--primary)] px-5 py-2.5 text-sm font-bold text-white"
              >
                Arată toate anunțurile
              </button>
            </div>
          ) : (
            <div
              className={
                layout === 'list'
                  ? 'flex flex-col gap-3'
                  : 'grid grid-cols-2 gap-3 sm:grid-cols-3'
              }
            >
              {paginatedItems.map((item) => (
                <ListingCard
                  key={item.id}
                  listing={item}
                  layout={layout}
                  distance={result.distances[item.id]}
                />
              ))}
            </div>
          )}

          {city !== 'Toată țara' && extraNationwide > 0 && result.total < 6 && (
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
