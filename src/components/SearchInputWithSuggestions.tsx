'use client';
import { isListingPubliclyVisible } from '@/lib/listing-visibility';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Search, TrendingUp, X } from 'lucide-react';
import { CATEGORIES, getCategoryById } from '@/lib/categories';
import { normalizeRo } from '@/lib/diacritics';
import { getEffectiveListingStatus } from '@/lib/listing-lifecycle';
import { useMarketplace } from './MarketplaceProvider';

const RECENT_SEARCHES_KEY = 'zoona_recent_searches';
const MAX_RECENT_SEARCHES = 6;

export const POPULAR_SEARCH_ITEMS = [
  { label: 'iphone 14', query: 'iphone 14' },
  { label: 'volkswagen', query: 'volkswagen' },
  { label: 'apartament 2 camere', query: 'apartament 2 camere', categorySlug: 'imobiliare' },
  { label: 'bicicleta mtb', query: 'bicicleta mtb', categorySlug: 'sport-timp-liber' },
  { label: 'macbook', query: 'macbook' },
];

export function saveRecentSearchQuery(q: string): void {
  const clean = q.trim();
  if (!clean || typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    const prev = raw ? (JSON.parse(raw) as string[]) : [];
    const filtered = (Array.isArray(prev) ? prev : []).filter(
      (item) => typeof item === 'string' && normalizeRo(item) !== normalizeRo(clean)
    );
    const next = [clean, ...filtered].slice(0, MAX_RECENT_SEARCHES);
    window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

interface SuggestionItem {
  key: string;
  label: string;
  categoryLabel: string;
  query: string;
  categorySlug?: string;
}

interface SearchInputWithSuggestionsProps {
  id?: string;
  value: string;
  onChange: (next: string) => void;
  onSelectQuery: (query: string, categorySlug?: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  showLeadingIcon?: boolean;
  className?: string;
  inputClassName?: string;
}

export function SearchInputWithSuggestions({
  id,
  value,
  onChange,
  onSelectQuery,
  placeholder = 'Ce cauți?',
  ariaLabel = 'Caută anunțuri',
  showLeadingIcon = true,
  className = '',
  inputClassName = '',
}: SearchInputWithSuggestionsProps) {
  const { listings } = useMarketplace();
  const [open, setOpen] = useState(false);
  const [debouncedQuery, setDebouncedQuery] = useState(value);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            setRecentSearches(parsed.filter((s): s is string => typeof s === 'string'));
          }
        }
      } catch {
        // ignore
      }
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(value);
    }, 160);
    return () => clearTimeout(timer);
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [open]);

  const liveSuggestions = useMemo<SuggestionItem[]>(() => {
    const qNorm = normalizeRo(debouncedQuery.trim());
    if (qNorm.length < 2) return [];

    const results: SuggestionItem[] = [];
    const seen = new Set<string>();

    // 1. Match categories / subcategories first
    for (const cat of CATEGORIES) {
      if (normalizeRo(cat.name).includes(qNorm)) {
        const key = `cat:${cat.slug}`;
        if (!seen.has(key)) {
          seen.add(key);
          results.push({
            key,
            label: cat.name,
            categoryLabel: 'Categorie',
            query: '',
            categorySlug: cat.slug,
          });
        }
      }
      for (const sub of cat.subcategories) {
        if (normalizeRo(sub.name).includes(qNorm)) {
          const key = `sub:${sub.slug}`;
          if (!seen.has(key)) {
            seen.add(key);
            results.push({
              key,
              label: sub.name,
              categoryLabel: cat.shortName || cat.name,
              query: sub.name,
              categorySlug: cat.slug,
            });
          }
        }
      }
      if (results.length >= 3) break;
    }

    // 2. Match active listing titles
    for (const item of listings) {
      if (!isListingPubliclyVisible(item)) continue;
      const titleNorm = normalizeRo(item.title);
      if (!titleNorm.includes(qNorm)) continue;
      const cat = getCategoryById(item.category_id);
      const dedupKey = `title:${titleNorm.slice(0, 40)}`;
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);
      results.push({
        key: `lst:${item.id}`,
        label: item.title,
        categoryLabel: cat?.shortName || cat?.name || 'Anunțuri',
        query: item.title,
      });
      if (results.length >= 6) break;
    }

    return results.slice(0, 6);
  }, [debouncedQuery, listings]);

  const handleRemoveRecent = (e: React.MouseEvent, target: string) => {
    e.preventDefault();
    e.stopPropagation();
    const next = recentSearches.filter((s) => s !== target);
    setRecentSearches(next);
    try {
      window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handlePick = (q: string, categorySlug?: string) => {
    if (q.trim()) {
      saveRecentSearchQuery(q);
      onChange(q);
    }
    setOpen(false);
    onSelectQuery(q, categorySlug);
  };

  const hasTyped = debouncedQuery.trim().length >= 2;
  const showDropdown =
    open && (hasTyped ? liveSuggestions.length > 0 : recentSearches.length > 0 || POPULAR_SEARCH_ITEMS.length > 0);

  return (
    <div ref={containerRef} className={`relative min-w-0 flex-1 ${className}`}>
      <div className="relative flex items-center">
        {showLeadingIcon && (
          <Search className="pointer-events-none absolute left-3 h-4 w-4 shrink-0 text-[var(--text-subtle)]" />
        )}
        <input
          ref={inputRef}
          id={id}
          type="text"
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            if (!open) setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false);
            if (e.key === 'Enter' && value.trim()) {
              saveRecentSearchQuery(value);
              setOpen(false);
            }
          }}
          placeholder={placeholder}
          aria-label={ariaLabel}
          autoComplete="off"
          className={`min-h-[44px] w-full min-w-0 rounded-xl bg-transparent text-base text-[var(--text)] placeholder:text-[var(--text-subtle)] focus:outline-none ${
            showLeadingIcon ? 'pl-9' : 'pl-3'
          } ${value.length > 0 ? 'pr-11' : 'pr-2'} ${inputClassName}`}
        />
        {value.length > 0 && (
          <button
            type="button"
            onClick={() => {
              onChange('');
              setOpen(true);
              inputRef.current?.focus();
            }}
            aria-label="Șterge textul căutării"
            className="absolute right-0 flex h-11 w-11 items-center justify-center rounded-xl text-[var(--text-muted)] transition hover:text-[var(--text)]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {showDropdown && (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 max-h-[360px] overflow-y-auto rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-2 shadow-xl dark:border-[#1F2937] dark:bg-[#111827]"
        >
          {hasTyped ? (
            <div className="space-y-0.5">
              {liveSuggestions.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handlePick(item.query, item.categorySlug)}
                  className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm transition hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Search className="h-3.5 w-3.5 shrink-0 text-[var(--text-subtle)]" />
                    <span className="truncate font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                      {item.label}
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-semibold text-[#475569] dark:bg-[#1E293B] dark:text-[#CBD5E1]">
                    {item.categoryLabel}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="space-y-2.5 p-1">
              {recentSearches.length > 0 && (
                <div>
                  <p className="px-2 pb-1 text-[11px] font-bold uppercase tracking-wide text-[#64748B] dark:text-[#94A3B8]">
                    Căutări recente
                  </p>
                  <div className="space-y-0.5">
                    {recentSearches.map((recent) => (
                      <div
                        key={recent}
                        className="flex min-h-[44px] items-center justify-between gap-1 rounded-xl px-2 transition hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]"
                      >
                        <button
                          type="button"
                          onClick={() => handlePick(recent)}
                          className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 text-left text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC]"
                        >
                          <Clock className="h-3.5 w-3.5 shrink-0 text-[#64748B] dark:text-[#94A3B8]" />
                          <span className="truncate">{recent}</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleRemoveRecent(e, recent)}
                          aria-label={`Șterge căutarea ${recent}`}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="px-2 pb-1.5 text-[11px] font-bold uppercase tracking-wide text-[#64748B] dark:text-[#94A3B8]">
                  Căutări populare
                </p>
                <div className="flex flex-wrap gap-1.5 px-1 pb-1">
                  {POPULAR_SEARCH_ITEMS.map((pop) => (
                    <button
                      key={pop.label}
                      type="button"
                      onClick={() => handlePick(pop.query, pop.categorySlug)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition hover:border-[#2563EB] hover:text-[#2563EB] dark:border-[#1F2937] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                    >
                      <TrendingUp className="h-3 w-3 shrink-0 text-[#2563EB] dark:text-[#60A5FA]" />
                      <span>{pop.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
