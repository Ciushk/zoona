'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { rememberLocality } from '@/lib/localities-client';
import { Globe, Loader2, LocateFixed, MapPin, X } from 'lucide-react';

export interface UnifiedLocationItem {
  name: string;
  slug: string;
  county: string;
  lat: number;
  lng: number;
  population: number;
}

interface UnifiedLocationSearchProps {
  id?: string;
  value?: string;
  county?: string;
  placeholder?: string;
  ariaLabel?: string;
  tabIndex?: number;
  autoFocus?: boolean;
  onSelect: (item: UnifiedLocationItem) => void;
  onClearToCountry: () => void;
  showGpsButton?: boolean;
  gpsLoading?: boolean;
  gpsCity?: string | null;
  onUseGps?: () => void | Promise<void>;
  className?: string;
  inputClassName?: string;
}

export function UnifiedLocationSearch({
  id,
  value = '',
  county = '',
  placeholder = 'Caută oraș, comună sau sat...',
  ariaLabel = 'Caută oraș, comună sau sat',
  tabIndex,
  autoFocus = false,
  onSelect,
  onClearToCountry,
  showGpsButton = false,
  gpsLoading = false,
  gpsCity = null,
  onUseGps,
  className = '',
  inputClassName = '',
}: UnifiedLocationSearchProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<UnifiedLocationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [dropdownRect, setDropdownRect] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
  } | null>(null);

  const displayValue = open
    ? query
    : value && value !== 'Toată țara'
    ? county && county !== value
      ? `${value} (${county})`
      : value
    : '';

  const effectivePlaceholder =
    value === 'Toată țara' ? 'Toată țara — caută oraș sau sat...' : placeholder;

  const updatePosition = useCallback(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(Math.max(rect.width, 260), vw - 16);
    const left = Math.max(8, Math.min(rect.left, vw - width - 8));
    const spaceBelow = vh - rect.bottom - 12;
    const maxHeight = Math.max(180, Math.min(300, spaceBelow));
    setDropdownRect({
      top: Math.round(rect.bottom + 6),
      left: Math.round(left),
      width: Math.round(width),
      maxHeight: Math.round(maxHeight),
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(updatePosition);
    const onScrollOrResize = () => updatePosition();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        inputRef.current?.blur();
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (wrapperRef.current?.contains(target)) return;
      if (dropdownRef.current?.contains(target)) return;
      setOpen(false);
    };

    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open, updatePosition]);

  // Debounced fetch to /api/locations/search (~120ms)
  useEffect(() => {
    if (!open) return;
    let active = true;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const trimmed = query.trim();
        const limit = trimmed ? 20 : 15;
        const res = await fetch(
          `/api/locations/search?q=${encodeURIComponent(trimmed)}&limit=${limit}`,
          { signal: controller.signal }
        );
        if (!res.ok) return;
        const data = (await res.json()) as { ok?: boolean; items?: UnifiedLocationItem[] };
        if (active && data.ok && Array.isArray(data.items)) {
          setItems(data.items);
        }
      } catch {
        // Ignore abort / transient errors
      } finally {
        if (active) setLoading(false);
      }
    }, query.trim() ? 120 : 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  const hasSelectedCity = Boolean(value && value !== 'Toată țara');

  return (
    <div ref={wrapperRef} className={`relative w-full min-w-0 ${className}`}>
      <div className="relative flex items-center">
        <MapPin className="pointer-events-none absolute left-3 h-4 w-4 shrink-0 text-[var(--primary)]" />
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-controls={`${id || 'unified-location'}-listbox`}
          aria-expanded={open}
          aria-autocomplete="list"
          aria-label={ariaLabel}
          tabIndex={tabIndex}
          autoFocus={autoFocus}
          autoComplete="off"
          value={displayValue}
          placeholder={open && (!value || value === 'Toată țara') ? placeholder : effectivePlaceholder}
          onFocus={() => {
            setQuery('');
            updatePosition();
            setOpen(true);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) {
              updatePosition();
              setOpen(true);
            }
          }}
          className={`min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] pl-9 pr-11 text-sm font-medium text-[var(--text)] outline-none transition focus:border-[var(--primary)] focus:bg-[var(--surface)] ${inputClassName}`}
        />
        {(hasSelectedCity || (open && query)) && (
          <button
            type="button"
            tabIndex={-1}
            aria-label="Resetează la Toată țara"
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setQuery('');
              onClearToCountry();
              inputRef.current?.focus({ preventScroll: true });
              updatePosition();
              setOpen(true);
            }}
            className="absolute right-1 z-10 flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-subtle)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {open &&
        dropdownRect &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={dropdownRef}
            id={`${id || 'unified-location'}-listbox`}
            role="listbox"
            data-location-search-portal="true"
            style={{
              top: `${dropdownRect.top}px`,
              left: `${dropdownRect.left}px`,
              width: `${dropdownRect.width}px`,
              maxHeight: `${dropdownRect.maxHeight}px`,
            }}
            className="fixed z-[110] flex flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl"
          >
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5">
              {showGpsButton && onUseGps && (
                <button
                  type="button"
                  onClick={async () => {
                    await onUseGps();
                    setOpen(false);
                  }}
                  className="mb-1 flex w-full items-center gap-2 rounded-xl bg-[var(--primary-soft)] px-3 py-2 text-left text-xs font-bold text-[var(--primary)] transition hover:bg-[var(--primary)] hover:text-white"
                >
                  <LocateFixed className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    {gpsLoading
                      ? 'Se detectează locația...'
                      : gpsCity
                      ? `Folosește locația mea (${gpsCity})`
                      : 'Folosește locația mea (GPS)'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  onClearToCountry();
                  setOpen(false);
                }}
                className={`mb-1 flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition ${
                  value === 'Toată țara' || !value
                    ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                    : 'text-[var(--text)] hover:bg-[var(--surface-muted)]'
                }`}
              >
                <span className="inline-flex items-center gap-2 text-xs font-bold">
                  <Globe className="h-3.5 w-3.5 shrink-0" />
                  Toată țara
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--text-subtle)]">
                  România
                </span>
              </button>

              <div className="my-1 border-t border-[var(--border)]" />

              {loading && items.length === 0 ? (
                <div className="flex items-center justify-center gap-2 py-5 text-xs text-[var(--text-muted)]">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--primary)]" />
                  <span>Se caută localități...</span>
                </div>
              ) : items.length === 0 ? (
                <p className="px-3 py-4 text-center text-xs text-[var(--text-muted)]">
                  Nu am găsit nicio localitate pentru „{query.trim()}”.
                </p>
              ) : (
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const isSelected =
                      value === item.name && (!county || county === item.county);
                    return (
                      <button
                        key={`${item.county}-${item.slug}-${item.lat}`}
                        type="button"
                        onClick={() => {
                          setQuery('');
                          rememberLocality(item);
                          onSelect(item);
                          setOpen(false);
                        }}
                        className={`flex w-full flex-col rounded-xl px-3 py-2 text-left transition ${
                          isSelected
                            ? 'bg-[var(--primary-soft)]'
                            : 'hover:bg-[var(--surface-muted)]'
                        }`}
                      >
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--text-subtle)]">
                          {item.county === 'București' ? 'București' : `Jud. ${item.county}`}
                        </span>
                        <span
                          className={`text-sm font-semibold leading-snug ${
                            isSelected ? 'text-[var(--primary)]' : 'text-[var(--text)]'
                          }`}
                        >
                          {item.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
