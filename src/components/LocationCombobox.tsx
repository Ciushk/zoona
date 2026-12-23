'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Loader2, MapPin, Search, X } from 'lucide-react';
import { normalizeRo } from '@/lib/diacritics';
import {
  getCitiesByCounty,
  getCountySlug,
  loadCitiesForCounty,
  type RomanianCity,
} from '@/lib/locations';

export interface LocationComboboxOption {
  value: string;
  label: string;
  hint?: string;
}

interface LocationComboboxProps {
  id?: string;
  title: string;
  value: string;
  options: LocationComboboxOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  loading?: boolean;
  emptyText?: string;
  triggerClassName?: string;
  ariaLabel?: string;
  tabIndex?: number;
  icon?: React.ReactNode;
}

export function useCountyCities(county?: string | null): {
  cities: RomanianCity[];
  loading: boolean;
} {
  const [loadedByCounty, setLoadedByCounty] = useState<Record<string, RomanianCity[]>>({});
  const fallbackCities = useMemo(() => getCitiesByCounty(county), [county]);
  const countySlug = getCountySlug(county);

  useEffect(() => {
    if (!county || !countySlug || loadedByCounty[countySlug]) return;
    let cancelled = false;
    loadCitiesForCounty(county).then((list) => {
      if (cancelled) return;
      setLoadedByCounty((prev) => ({ ...prev, [countySlug]: list }));
    });
    return () => {
      cancelled = true;
    };
  }, [county, countySlug, loadedByCounty]);

  const cities = (countySlug && loadedByCounty[countySlug]) || fallbackCities;
  const loading = Boolean(countySlug && !loadedByCounty[countySlug]);
  return { cities, loading };
}

export function LocationCombobox({
  id,
  title,
  value,
  options,
  onChange,
  placeholder = 'Alege...',
  searchPlaceholder = 'Caută fără diacritice...',
  disabled = false,
  loading = false,
  emptyText = 'Nicio localitate găsită.',
  triggerClassName = '',
  ariaLabel,
  tabIndex,
  icon,
}: LocationComboboxProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const q = normalizeRo(search.trim());
    if (!q) return options.slice(0, 250);
    const matches: LocationComboboxOption[] = [];
    for (const opt of options) {
      if (normalizeRo(opt.label).includes(q)) {
        matches.push(opt);
        if (matches.length >= 250) break;
      }
    }
    return matches;
  }, [options, search]);

  // Lock background scroll and focus search input when modal/sheet opens
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 40);

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const handleOpen = () => {
    if (disabled) return;
    setSearch('');
    setOpen(true);
  };

  return (
    <>
      <button
        type="button"
        id={id}
        tabIndex={tabIndex}
        disabled={disabled}
        aria-label={ariaLabel || title}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={handleOpen}
        className={`flex min-h-[44px] w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-left text-sm text-[var(--text)] transition hover:border-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-50 ${triggerClassName}`}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {icon ?? <MapPin className="h-4 w-4 shrink-0 text-[var(--primary)]" />}
          <span className="min-w-0 flex-1 truncate font-medium">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        {loading ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--primary)]" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-subtle)]" />
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="fixed inset-0 z-[120] flex items-end justify-center bg-black/55 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="flex max-h-[85vh] w-full flex-col overflow-hidden rounded-t-3xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl sm:max-h-[75vh] sm:max-w-md sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header with clear title */}
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3">
              <div className="flex min-w-0 items-center gap-2">
                <MapPin className="h-4 w-4 shrink-0 text-[var(--primary)]" />
                <h3 className="truncate font-heading text-sm font-bold text-[var(--text)] sm:text-base">
                  {title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Închide"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Sticky search box */}
            <div className="border-b border-[var(--border)] bg-[var(--surface)] px-4 py-2.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-subtle)]" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] pl-9 pr-8 text-sm text-[var(--text)] placeholder:text-[var(--text-subtle)] focus:border-[var(--primary)] focus:bg-[var(--surface)] focus:outline-none"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Șterge căutarea"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--text-subtle)] hover:text-[var(--text)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              {options.length > 250 && !search.trim() && (
                <p className="mt-1.5 text-[11px] text-[var(--text-subtle)]">
                  Tastează numele orașului, comunei sau satului pentru căutare rapidă ({options.length} localități).
                </p>
              )}
            </div>

            {/* Scrollable list with overscroll-contain */}
            <div className="flex-1 overflow-y-auto overscroll-contain p-2">
              {loading ? (
                <div className="flex items-center justify-center gap-2 py-8 text-xs font-medium text-[var(--text-muted)]">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--primary)]" />
                  <span>Se încarcă localitățile...</span>
                </div>
              ) : filteredOptions.length === 0 ? (
                <p className="py-8 text-center text-xs text-[var(--text-muted)]">
                  {emptyText}
                </p>
              ) : (
                <ul className="space-y-0.5">
                  {filteredOptions.map((opt) => {
                    const selected = opt.value === value;
                    return (
                      <li key={opt.value}>
                        <button
                          type="button"
                          onClick={() => {
                            onChange(opt.value);
                            setOpen(false);
                          }}
                          className={`flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm transition ${
                            selected
                              ? 'bg-[var(--primary-soft)] font-bold text-[var(--primary)]'
                              : 'text-[var(--text)] hover:bg-[var(--surface-muted)]'
                          }`}
                        >
                          <span className="min-w-0 flex-1 truncate">{opt.label}</span>
                          <span className="flex shrink-0 items-center gap-1.5">
                            {opt.hint && (
                              <span className="text-[11px] text-[var(--text-subtle)]">
                                {opt.hint}
                              </span>
                            )}
                            {selected && <Check className="h-4 w-4 text-[var(--primary)]" />}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
