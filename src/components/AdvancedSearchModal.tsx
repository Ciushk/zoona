'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { MapPin, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import {
  CATEGORIES,
  getCategoryBySlug,
  getFilterFieldsForSelection,
} from '@/lib/categories';
import {
  findCityByNameOrSlug,
  getCitiesByCounty,
  RADIUS_OPTIONS,
  ROMANIAN_COUNTIES,
} from '@/lib/locations';
import { filterAndSortListings } from '@/lib/search';
import type { Currency, ListingCondition, SearchFilters } from '@/lib/types';
import { useMarketplace } from './MarketplaceProvider';

interface AdvancedSearchModalProps {
  open: boolean;
  onClose: () => void;
  initialQuery?: string;
  initialCategorySlug?: string;
  inline?: boolean;
  externalQuery?: string;
}

const CONDITION_OPTIONS: { value: ListingCondition; label: string }[] = [
  { value: 'nou', label: 'Nou' },
  { value: 'ca_nou', label: 'Ca nou' },
  { value: 'folosit', label: 'Folosit' },
  { value: 'defect', label: 'Pentru piese' },
];

export function AdvancedSearchModal({
  open,
  onClose,
  initialQuery = '',
  initialCategorySlug = '',
  inline = false,
  externalQuery,
}: AdvancedSearchModalProps) {
  const router = useRouter();
  const { listings, selectedCity, currency: appCurrency } = useMarketplace();

  const [q, setQ] = useState(externalQuery ?? initialQuery);
  const [searchInDescription, setSearchInDescription] = useState(true);
  const [categorySlug, setCategorySlug] = useState(initialCategorySlug);
  const [subcategorySlug, setSubcategorySlug] = useState('');
  const [county, setCounty] = useState('');
  const [city, setCity] = useState('');
  const [radiusKm, setRadiusKm] = useState<number>(25);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [currency, setCurrency] = useState<Currency>(appCurrency);
  const [includeFreeOrNegotiable, setIncludeFreeOrNegotiable] = useState(false);
  const [withPhotosOnly, setWithPhotosOnly] = useState(false);
  const [withPriceOnly, setWithPriceOnly] = useState(false);
  const [conditions, setConditions] = useState<ListingCondition[]>([]);

  const [multiAttrs, setMultiAttrs] = useState<Record<string, string[]>>({});
  const [rangeAttrs, setRangeAttrs] = useState<Record<string, { min?: string; max?: string }>>({});
  const [textAttrs, setTextAttrs] = useState<Record<string, string>>({});
  const [boolAttrs, setBoolAttrs] = useState<Record<string, boolean>>({});
  const [optionSearch, setOptionSearch] = useState<Record<string, string>>({});

  useEffect(() => {
    if (externalQuery !== undefined) {
      setQ(externalQuery);
    }
  }, [externalQuery]);

  useEffect(() => {
    if (!open) return;
    if (externalQuery === undefined && initialQuery) setQ(initialQuery);
    if (initialCategorySlug) setCategorySlug(initialCategorySlug);
    setCurrency(appCurrency);
    if (selectedCity && selectedCity !== 'Toată țara' && !county && !city) {
      const matched = findCityByNameOrSlug(selectedCity);
      if (matched) {
        setCounty(matched.county);
        setCity(matched.name);
        setRadiusKm(25);
      }
    }
  }, [open, initialQuery, externalQuery, initialCategorySlug, appCurrency, selectedCity, county, city]);

  useEffect(() => {
    if (!open || inline) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, inline, onClose]);

  const activeCategory = useMemo(() => getCategoryBySlug(categorySlug), [categorySlug]);
  const countyCities = useMemo(() => (county ? getCitiesByCounty(county) : []), [county]);
  const dynamicFields = useMemo(
    () => getFilterFieldsForSelection(categorySlug, subcategorySlug),
    [categorySlug, subcategorySlug]
  );

  const builtFilters: SearchFilters = useMemo(() => {
    const parsedRanges: Record<string, { min?: number; max?: number }> = {};
    for (const [k, r] of Object.entries(rangeAttrs)) {
      const min = r.min ? Number(r.min) : undefined;
      const max = r.max ? Number(r.max) : undefined;
      if ((min !== undefined && !Number.isNaN(min)) || (max !== undefined && !Number.isNaN(max))) {
        parsedRanges[k] = { min, max };
      }
    }
    const mergedSingle: Record<string, string> = { ...textAttrs };
    for (const [k, v] of Object.entries(boolAttrs)) {
      if (v) mergedSingle[k] = 'true';
    }

    return {
      q: q.trim() || undefined,
      searchInDescription,
      category: categorySlug || undefined,
      subcategory: subcategorySlug || undefined,
      county: county || undefined,
      city: city || undefined,
      radiusKm: city ? radiusKm : -1,
      minPrice: minPrice ? Number(minPrice) : undefined,
      maxPrice: maxPrice ? Number(maxPrice) : undefined,
      currency,
      includeFreeOrNegotiable,
      withPriceOnly,
      withPhotosOnly,
      conditions: conditions.length > 0 ? conditions : undefined,
      dynamicMultiAttributes: multiAttrs,
      dynamicRangeAttributes: parsedRanges,
      dynamicAttributes: mergedSingle,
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
    withPhotosOnly,
    conditions,
    multiAttrs,
    rangeAttrs,
    textAttrs,
    boolAttrs,
  ]);

  const liveResult = useMemo(
    () => filterAndSortListings(listings, builtFilters),
    [listings, builtFilters]
  );

  if (!open) return null;

  const toggleCondition = (val: ListingCondition) => {
    setConditions((prev) =>
      prev.includes(val) ? prev.filter((c) => c !== val) : [...prev, val]
    );
  };

  const toggleMultiOption = (key: string, opt: string) => {
    setMultiAttrs((prev) => {
      const current = prev[key] || [];
      const next = current.includes(opt)
        ? current.filter((v) => v !== opt)
        : [...current, opt];
      return { ...prev, [key]: next };
    });
  };

  const handleReset = () => {
    setQ('');
    setSearchInDescription(true);
    setCategorySlug('');
    setSubcategorySlug('');
    setCounty('');
    setCity('');
    setRadiusKm(25);
    setMinPrice('');
    setMaxPrice('');
    setCurrency(appCurrency);
    setIncludeFreeOrNegotiable(false);
    setWithPhotosOnly(false);
    setWithPriceOnly(false);
    setConditions([]);
    setMultiAttrs({});
    setRangeAttrs({});
    setTextAttrs({});
    setBoolAttrs({});
    setOptionSearch({});
  };

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (!searchInDescription) params.set('desc', '0');
    if (categorySlug) params.set('categorie', categorySlug);
    if (categorySlug && subcategorySlug) params.set('subcategorie', subcategorySlug);
    if (county) params.set('judet', county);
    if (city && city !== 'Toată țara') {
      params.set('oras', city);
      if (radiusKm >= 0) params.set('raza', String(radiusKm));
    }
    if (minPrice) params.set('min', minPrice);
    if (maxPrice) params.set('max', maxPrice);
    if (currency !== appCurrency) params.set('moneda', currency);
    if (includeFreeOrNegotiable) params.set('neg_gratuit', '1');
    if (withPriceOnly) params.set('cu_pret', '1');
    if (withPhotosOnly) params.set('poze', '1');
    if (conditions.length > 0) params.set('stari', conditions.join(','));

    for (const [key, vals] of Object.entries(multiAttrs)) {
      if (vals && vals.length > 0) {
        params.set(`attr_${key}`, vals.join(','));
      }
    }
    for (const [key, range] of Object.entries(rangeAttrs)) {
      if (range.min) params.set(`attr_${key}_min`, range.min);
      if (range.max) params.set(`attr_${key}_max`, range.max);
    }
    for (const [key, val] of Object.entries(textAttrs)) {
      if (val.trim()) params.set(`attr_${key}`, val.trim());
    }
    for (const [key, val] of Object.entries(boolAttrs)) {
      if (val) params.set(`attr_${key}`, 'true');
    }

    const qs = params.toString();
    onClose();
    router.push(`/anunturi${qs ? `?${qs}` : ''}`);
  };

  const formContent = (
    <form
      onSubmit={handleApply}
      className={
        inline
          ? 'mt-4 flex flex-col border-t border-[var(--border)] pt-4'
          : 'flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl sm:max-w-2xl sm:rounded-3xl'
      }
    >
      {/* Header */}
      <div
        className={
          inline
            ? 'mb-4 flex items-center justify-between gap-2'
            : 'flex items-center justify-between border-b border-[var(--border)] px-4 py-3.5 sm:px-6'
        }
      >
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]">
            <SlidersHorizontal className="h-4 w-4" />
          </span>
          <div>
            <h2 id="adv-search-title" className="font-heading text-base font-extrabold text-[var(--text)]">
              Căutare avansată
            </h2>
            <p className="text-[11px] text-[var(--text-muted)]">
              Filtrează rapid după categorie, mărimi, zonă și detalii specifice
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Închide căutarea avansată"
          className={
            inline
              ? 'flex items-center gap-1 rounded-xl border border-[var(--border)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)]'
              : 'flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)]'
          }
        >
          <X className="h-4 w-4" />
          {inline && <span>Restrânge</span>}
        </button>
      </div>

      {/* Body */}
      <div className={inline ? 'space-y-5' : 'flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-6'}>
        {/* Keyword */}
        {inline ? (
          <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-muted)]">
            <input
              type="checkbox"
              checked={searchInDescription}
              onChange={(e) => setSearchInDescription(e.target.checked)}
              className="h-4 w-4 accent-[var(--primary)]"
            />
            <span>Caută și în descrierea anunțului</span>
          </label>
        ) : (
          <div className="space-y-2">
            <label htmlFor="adv-q" className="block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]">
              Cuvânt cheie
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-subtle)]" />
              <input
                id="adv-q"
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="ex. rochie zara, volkswagen golf, apartament 2 camere..."
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 pl-10 pr-3.5 text-sm text-[var(--text)] placeholder:text-[var(--text-subtle)] focus:border-[var(--primary)] focus:bg-[var(--surface)] focus:outline-none"
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-muted)]">
              <input
                type="checkbox"
                checked={searchInDescription}
                onChange={(e) => setSearchInDescription(e.target.checked)}
                className="h-4 w-4 accent-[var(--primary)]"
              />
              <span>Caută și în descrierea anunțului</span>
            </label>
          </div>
        )}

          {/* Category & Subcategory */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="adv-category" className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]">
                Categorie
              </label>
              <select
                id="adv-category"
                value={categorySlug}
                onChange={(e) => {
                  setCategorySlug(e.target.value);
                  setSubcategorySlug('');
                  setMultiAttrs({});
                  setRangeAttrs({});
                  setTextAttrs({});
                  setBoolAttrs({});
                  setOptionSearch({});
                }}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--text)]"
              >
                <option value="">Toate categoriile</option>
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="adv-subcategory" className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]">
                Subcategorie
              </label>
              <select
                id="adv-subcategory"
                value={subcategorySlug}
                disabled={!activeCategory}
                onChange={(e) => {
                  setSubcategorySlug(e.target.value);
                  setMultiAttrs({});
                  setRangeAttrs({});
                  setTextAttrs({});
                  setBoolAttrs({});
                  setOptionSearch({});
                }}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--text)] disabled:opacity-50"
              >
                <option value="">Toate subcategoriile</option>
                {activeCategory?.subcategories.map((sub) => (
                  <option key={sub.slug} value={sub.slug}>
                    {sub.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Location: County -> City -> Radius */}
          <div className="space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]">
              <MapPin className="h-3.5 w-3.5 text-[var(--primary)]" />
              <span>Zonă & Rază</span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <select
                id="adv-county"
                value={county}
                onChange={(e) => {
                  const nextCounty = e.target.value;
                  setCounty(nextCounty);
                  if (!nextCounty) {
                    setCity('');
                  } else {
                    const list = getCitiesByCounty(nextCounty);
                    setCity(list[0]?.name || nextCounty);
                  }
                }}
                aria-label="Județ"
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--text)]"
              >
                <option value="">Toată țara</option>
                {ROMANIAN_COUNTIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                id="adv-city"
                value={city}
                disabled={!county}
                onChange={(e) => setCity(e.target.value)}
                aria-label="Oraș / Sector"
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--text)] disabled:opacity-50"
              >
                <option value="">{county ? `Tot județul ${county}` : 'Alege întâi județul'}</option>
                {countyCities.map((c) => (
                  <option key={c.slug} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>

              <select
                id="adv-radius"
                value={String(radiusKm)}
                disabled={!city}
                onChange={(e) => setRadiusKm(Number(e.target.value))}
                aria-label="Rază kilometri"
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--text)] disabled:opacity-50"
              >
                {RADIUS_OPTIONS.map((r) => (
                  <option key={r.value} value={String(r.value)}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Price */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]">
                Preț
              </span>
              <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-0.5 text-xs font-bold">
                {(['RON', 'EUR'] as Currency[]).map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => setCurrency(cur)}
                    className={`rounded-md px-2.5 py-1 transition ${
                      currency === cur
                        ? 'bg-[var(--primary)] text-white'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {cur === 'RON' ? 'lei' : '€'}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                id="adv-min-price"
                type="number"
                min={0}
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder={`De la (${currency === 'RON' ? 'lei' : '€'})`}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text)]"
              />
              <input
                id="adv-max-price"
                type="number"
                min={0}
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder={`Până la (${currency === 'RON' ? 'lei' : '€'})`}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text)]"
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-muted)]">
              <input
                type="checkbox"
                checked={includeFreeOrNegotiable}
                onChange={(e) => setIncludeFreeOrNegotiable(e.target.checked)}
                className="h-4 w-4 accent-[var(--primary)]"
              />
              <span>Include anunțuri cu preț negociabil / gratuit</span>
            </label>
          </div>

          {/* Quick Filters & Condition */}
          <div className="space-y-3">
            <span className="block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]">
              Filtre rapide & Stare
            </span>
            <div className="flex flex-wrap gap-3">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text)]">
                <input
                  type="checkbox"
                  checked={withPhotosOnly}
                  onChange={(e) => setWithPhotosOnly(e.target.checked)}
                  className="h-4 w-4 accent-[var(--primary)]"
                />
                <span>Doar anunțuri cu poze</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text)]">
                <input
                  type="checkbox"
                  checked={withPriceOnly}
                  onChange={(e) => setWithPriceOnly(e.target.checked)}
                  className="h-4 w-4 accent-[var(--primary)]"
                />
                <span>Doar cu preț afișat</span>
              </label>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CONDITION_OPTIONS.map((opt) => {
                const active = conditions.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => toggleCondition(opt.value)}
                    className={`min-h-[36px] rounded-full border px-3 text-xs font-semibold transition ${
                      active
                        ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:border-[var(--primary)]/40'
                    }`}
                  >
                    {active ? `✓ ${opt.label}` : opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dynamic category/subcategory details */}
          {dynamicFields.length > 0 && (
            <div className="space-y-4 rounded-2xl border border-[var(--primary)]/20 bg-[var(--primary-soft)]/30 p-3.5 sm:p-4">
              <div>
                <h3 className="font-heading text-sm font-bold text-[var(--text)]">
                  Detalii specifice{' '}
                  {subcategorySlug
                    ? activeCategory?.subcategories.find((s) => s.slug === subcategorySlug)?.name
                    : activeCategory?.name}
                </h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Selectează una sau mai multe valori sau completează intervalele dorite.
                </p>
              </div>

              <div className="space-y-3.5">
                {dynamicFields.map((field) => {
                  const isRange =
                    field.filterType === 'range' ||
                    field.type === 'range' ||
                    field.type === 'number';
                  if (isRange) {
                    const currentRange = rangeAttrs[field.key] || {};
                    return (
                      <div key={field.key} className="space-y-1.5">
                        <label className="block text-xs font-bold text-[var(--text)]">
                          {field.label} {field.unit ? `(${field.unit})` : ''}
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="number"
                            value={currentRange.min || ''}
                            onChange={(e) =>
                              setRangeAttrs((prev) => ({
                                ...prev,
                                [field.key]: { ...prev[field.key], min: e.target.value },
                              }))
                            }
                            placeholder={`Min${field.unit ? ` (${field.unit})` : ''}`}
                            className="min-h-[40px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--text)]"
                          />
                          <input
                            type="number"
                            value={currentRange.max || ''}
                            onChange={(e) =>
                              setRangeAttrs((prev) => ({
                                ...prev,
                                [field.key]: { ...prev[field.key], max: e.target.value },
                              }))
                            }
                            placeholder={`Max${field.unit ? ` (${field.unit})` : ''}`}
                            className="min-h-[40px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--text)]"
                          />
                        </div>
                      </div>
                    );
                  }

                  if (field.type === 'boolean' || field.filterType === 'boolean') {
                    return (
                      <label
                        key={field.key}
                        className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--text)]"
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(boolAttrs[field.key])}
                          onChange={(e) =>
                            setBoolAttrs((prev) => ({ ...prev, [field.key]: e.target.checked }))
                          }
                          className="h-4 w-4 accent-[var(--primary)]"
                        />
                        <span>{field.label}</span>
                      </label>
                    );
                  }

                  if (field.options && field.options.length > 0) {
                    const selected = multiAttrs[field.key] || [];
                    const filterTxt = (optionSearch[field.key] || '').toLowerCase();
                    const visibleOpts = filterTxt
                      ? field.options.filter((o) => o.toLowerCase().includes(filterTxt))
                      : field.options;

                    return (
                      <div key={field.key} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-xs font-bold text-[var(--text)]">
                            {field.label}
                            {selected.length > 0 ? ` (${selected.length})` : ''}
                          </label>
                          {selected.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setMultiAttrs((prev) => ({ ...prev, [field.key]: [] }))
                              }
                              className="text-[11px] font-semibold text-[var(--primary)] hover:underline"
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
                            className="min-h-[34px] w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs text-[var(--text)]"
                          />
                        )}
                        <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto py-0.5">
                          {visibleOpts.map((opt) => {
                            const active = selected.includes(opt);
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => toggleMultiOption(field.key, opt)}
                                className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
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

                  return (
                    <div key={field.key} className="space-y-1.5">
                      <label className="block text-xs font-bold text-[var(--text)]">
                        {field.label}
                      </label>
                      <input
                        type="text"
                        value={textAttrs[field.key] || ''}
                        onChange={(e) =>
                          setTextAttrs((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        placeholder={field.placeholder || `Filtrează după ${field.label.toLowerCase()}`}
                        className="min-h-[40px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--text)]"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

      {/* Footer */}
      <div
        className={
          inline
            ? 'mt-5 flex items-center gap-2.5 border-t border-[var(--border)] pt-4'
            : 'flex items-center gap-2.5 border-t border-[var(--border)] bg-[var(--surface)] px-4 py-3 sm:px-6'
        }
      >
        <button
          type="button"
          id="adv-reset-btn"
          onClick={handleReset}
          className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] px-3.5 text-xs font-bold text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Resetează filtrele</span>
        </button>
        <button
          type="submit"
          id="adv-submit-btn"
          className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--primary-hover)]"
        >
          <Search className="h-4 w-4" />
          <span>Vezi {liveResult.total} anunțuri</span>
        </button>
      </div>
    </form>
  );

  if (inline) {
    return formContent;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="adv-search-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {formContent}
    </div>
  );
}
