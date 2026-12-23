'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  Bell,
  ChevronDown,
  LocateFixed,
  MapPin,
  Moon,
  Sun,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  findCityByNameOrSlug,
  ROMANIAN_COUNTIES,
} from '@/lib/locations';
import { AdvancedSearchModal } from './AdvancedSearchModal';
import { ChristmasHeaderGarland } from './ChristmasHeaderGarland';
import { LocationCombobox, useCountyCities } from './LocationCombobox';
import { useMarketplace } from './MarketplaceProvider';

export function Header() {
  const {
    currency,
    setCurrency,
    selectedCity,
    setSelectedCity,
    gpsCity,
    gpsLoading,
    requestGpsLocation,
    theme,
    toggleTheme,
    largeText,
    toggleLargeText,
    notifications,
    markNotificationsRead,
    currentUser,
  } = useMarketplace();
  const [cityOpen, setCityOpen] = useState(false);
  const [headerCounty, setHeaderCounty] = useState<string>(
    () => findCityByNameOrSlug(selectedCity)?.county || ''
  );
  const [notifOpen, setNotifOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [advancedQuery, setAdvancedQuery] = useState('');
  const [advancedCategory, setAdvancedCategory] = useState('');
  const { cities: countyCities, loading: countyCitiesLoading } = useCountyCities(headerCounty);

  useEffect(() => {
    if (!cityOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [cityOpen]);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ q?: string; categorySlug?: string }>).detail;
      setAdvancedQuery(detail?.q || '');
      setAdvancedCategory(detail?.categorySlug || '');
      setAdvancedOpen(true);
    };
    window.addEventListener('zoona:open-advanced-search', handler);
    return () => window.removeEventListener('zoona:open-advanced-search', handler);
  }, []);

  const myNotifications = currentUser
    ? notifications.filter((n) => n.user_id === currentUser.id)
    : [];
  const unreadNotifCount = myNotifications.filter((n) => !n.read).length;

  return (
    <>
    <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md">
      <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-1.5 px-2.5 py-1.5 sm:gap-2 sm:px-6">
        {/* Left: Logo */}
        <div className="flex shrink-0 items-center">
          <Link href="/" className="flex shrink-0 items-center" aria-label="Zoona — Acasă">
            <Image
              src="/logo/zoona-logo-horizontal.png"
              alt="Zoona"
              width={140}
              height={36}
              priority
              className="block h-7 w-auto object-contain sm:h-9 dark:hidden"
            />
            <Image
              src="/logo/zoona-logo-horizontal-dark.png"
              alt="Zoona"
              width={140}
              height={36}
              priority
              className="hidden h-7 w-auto object-contain sm:h-9 dark:block"
            />
          </Link>
        </div>

        {/* Right: City selector, Currency, Zoom, Theme, Notifications */}
        <div className="flex min-w-0 flex-1 items-center justify-end gap-1 sm:gap-2">
          {/* City Selector (right, next to lei/€) */}
          <div className="relative min-w-0">
            <button
              type="button"
              id="header-city-selector"
              onClick={() => {
                if (!cityOpen) {
                  const matched = findCityByNameOrSlug(selectedCity)?.county || '';
                  setHeaderCounty(matched);
                }
                setCityOpen((v) => !v);
              }}
              className="flex min-h-[32px] w-full min-w-0 max-w-[116px] items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-2 py-1 text-xs font-medium text-[var(--text)] transition hover:border-[var(--primary)] sm:max-w-[175px] sm:px-3"
            >
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--primary)]" />
              <span className="min-w-0 truncate">{gpsLoading ? 'Se detectează...' : selectedCity}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-subtle)]" />
            </button>

            {cityOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setCityOpen(false)}
                />
                <div className="fixed inset-x-3 top-[68px] z-50 mx-auto max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80">
                  <button
                    type="button"
                    onClick={async () => {
                      const detected = await requestGpsLocation(false);
                      if (detected) {
                        const matched = findCityByNameOrSlug(detected)?.county || '';
                        setHeaderCounty(matched);
                      }
                      setCityOpen(false);
                    }}
                    className="mb-2 flex w-full items-center gap-2 rounded-xl bg-[var(--primary-soft)] px-2.5 py-2 text-left text-xs font-bold text-[var(--primary)] transition hover:bg-[var(--primary)] hover:text-white"
                  >
                    <LocateFixed className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      {gpsLoading
                        ? 'Se detectează locația...'
                        : gpsCity
                        ? `Folosește locația mea (${gpsCity})`
                        : 'Folosește locația mea'}
                    </span>
                  </button>

                  <div className="space-y-2.5 border-t border-[var(--border)] pt-2.5">
                    <div>
                      <label
                        htmlFor="header-county-select"
                        className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[var(--text-subtle)]"
                      >
                        1. Alege județul
                      </label>
                      <LocationCombobox
                        id="header-county-select"
                        title="Alege județul"
                        value={headerCounty}
                        placeholder="Selectează județul..."
                        searchPlaceholder="Caută județul..."
                        options={ROMANIAN_COUNTIES.map((c) => ({ value: c, label: c }))}
                        onChange={(val) => setHeaderCounty(val)}
                        triggerClassName="min-h-[40px] bg-[var(--surface-muted)]"
                      />
                    </div>

                    {headerCounty && (
                      <div>
                        <label
                          htmlFor="header-city-select"
                          className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[var(--text-subtle)]"
                        >
                          2. Oraș / Sat ({headerCounty})
                        </label>
                        <LocationCombobox
                          id="header-city-select"
                          title={`Alege orașul / satul (${headerCounty})`}
                          value={
                            countyCities.some((c) => c.name === selectedCity)
                              ? selectedCity
                              : ''
                          }
                          placeholder="Alege orașul / satul..."
                          searchPlaceholder="Caută oraș, comună sau sat..."
                          loading={countyCitiesLoading}
                          options={countyCities.map((city) => ({
                            value: city.name,
                            label: city.name,
                          }))}
                          onChange={(val) => {
                            if (!val) return;
                            setSelectedCity(val);
                            setCityOpen(false);
                          }}
                          triggerClassName="min-h-[40px] border-[var(--primary)] bg-[var(--surface)]"
                        />
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setHeaderCounty('');
                        setSelectedCity('Toată țara');
                        setCityOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-medium transition ${
                        selectedCity === 'Toată țara'
                          ? 'bg-[var(--primary-soft)] font-semibold text-[var(--primary)]'
                          : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)]'
                      }`}
                    >
                      <span>Toată țara</span>
                      <span className="text-[11px] text-[var(--text-subtle)]">România</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Quick Currency Switch */}
          <button
            type="button"
            id="header-currency-toggle"
            onClick={() => setCurrency(currency === 'RON' ? 'EUR' : 'RON')}
            title="Schimbă moneda afișată"
            className="flex h-8 shrink-0 items-center rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-2 text-xs font-semibold text-[var(--text)] transition hover:border-[var(--primary)] sm:px-2.5"
          >
            <span className={currency === 'RON' ? 'text-[var(--primary)]' : 'text-[var(--text-subtle)]'}>
              lei
            </span>
            <span className="mx-0.5 text-[var(--text-subtle)] sm:mx-1">/</span>
            <span className={currency === 'EUR' ? 'text-[var(--primary)]' : 'text-[var(--text-subtle)]'}>
              €
            </span>
          </button>

          {/* Accessible Zoom / Large Text Toggle */}
          <button
            type="button"
            id="header-zoom-toggle"
            onClick={toggleLargeText}
            aria-label={largeText ? 'Revino la dimensiunea normală a textului' : 'Mărește textul și elementele site-ului'}
            aria-pressed={largeText}
            title={largeText ? 'Dimensiune normală' : 'Mărește textul (mod ușor de citit)'}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ${
              largeText
                ? 'bg-[var(--primary-soft)] text-[var(--primary)] ring-1 ring-[var(--primary)]/40'
                : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]'
            }`}
          >
            {largeText ? <ZoomOut className="h-4 w-4" /> : <ZoomIn className="h-4 w-4" />}
          </button>

          {/* Optional Dark Mode Toggle */}
          <button
            type="button"
            id="header-theme-toggle"
            onClick={toggleTheme}
            aria-label="Comută modul luminos / întunecat"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {/* Notification Bell for logged-in users */}
          {currentUser && (
            <div className="relative">
              <button
                type="button"
                id="header-notifications-btn"
                onClick={() => {
                  const next = !notifOpen;
                  setNotifOpen(next);
                  if (next && unreadNotifCount > 0) markNotificationsRead();
                }}
                aria-label="Notificări"
                className="relative flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
              >
                <Bell className="h-4 w-4" />
                {unreadNotifCount > 0 && (
                  <span className="absolute right-0.5 top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[9px] font-bold text-white">
                    {unreadNotifCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 top-full z-40 mt-2 w-72 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2 shadow-xl">
                    <div className="flex items-center justify-between px-2.5 py-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-subtle)]">
                        Notificări
                      </p>
                      <Link
                        href="/cont/evaluari"
                        onClick={() => setNotifOpen(false)}
                        className="text-[11px] font-bold text-[var(--primary)] hover:underline"
                      >
                        Evaluări →
                      </Link>
                    </div>
                    {myNotifications.length === 0 ? (
                      <p className="px-2.5 py-4 text-center text-xs text-[var(--text-muted)]">
                        Nu ai notificări noi.
                      </p>
                    ) : (
                      <div className="max-h-64 space-y-1 overflow-y-auto">
                        {myNotifications.slice(0, 6).map((n) => (
                          <Link
                            key={n.id}
                            href={n.href}
                            onClick={() => setNotifOpen(false)}
                            className="block rounded-xl p-2.5 transition hover:bg-[var(--surface-muted)]"
                          >
                            <p className="text-xs font-bold text-[var(--text)]">{n.title}</p>
                            <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--text-muted)]">
                              {n.body}
                            </p>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

        </div>
      </div>
      <ChristmasHeaderGarland />
    </header>
    <AdvancedSearchModal
      open={advancedOpen}
      onClose={() => setAdvancedOpen(false)}
      initialQuery={advancedQuery}
      initialCategorySlug={advancedCategory}
    />
    </>
  );
}
