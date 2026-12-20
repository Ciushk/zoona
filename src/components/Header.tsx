'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  Bell,
  ChevronDown,
  Heart,
  LocateFixed,
  MapPin,
  MessageCircle,
  Moon,
  Plus,
  SlidersHorizontal,
  Sun,
  User,
} from 'lucide-react';
import {
  findCityByNameOrSlug,
  getCitiesByCounty,
  ROMANIAN_COUNTIES,
} from '@/lib/locations';
import { AdvancedSearchModal } from './AdvancedSearchModal';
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
    favorites,
    conversations,
    notifications,
    markNotificationsRead,
    currentUser,
    openAuthModal,
  } = useMarketplace();
  const [cityOpen, setCityOpen] = useState(false);
  const [headerCounty, setHeaderCounty] = useState<string>(
    () => findCityByNameOrSlug(selectedCity)?.county || ''
  );
  const [notifOpen, setNotifOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [advancedQuery, setAdvancedQuery] = useState('');
  const [advancedCategory, setAdvancedCategory] = useState('');
  const countyCities = headerCounty ? getCitiesByCounty(headerCounty) : [];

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

  const unreadCount = currentUser
    ? conversations.reduce((sum, c) => sum + (c.unread_count || 0), 0)
    : 0;
  const myNotifications = currentUser
    ? notifications.filter((n) => n.user_id === currentUser.id)
    : [];
  const unreadNotifCount = myNotifications.filter((n) => !n.read).length;

  return (
    <>
    <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:px-6">
        {/* Left: Logo */}
        <div className="flex min-w-0 items-center">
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

        {/* Right: City selector, Currency, Theme, Desktop Nav & CTA */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* City Selector (right, next to lei/€) */}
          <div className="relative">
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
              className="flex h-8 max-w-[130px] items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 text-xs font-medium text-[var(--text)] transition hover:border-[var(--primary)] sm:max-w-[175px] sm:px-3"
            >
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--primary)]" />
              <span className="truncate">{gpsLoading ? 'Se detectează...' : selectedCity}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-subtle)]" />
            </button>

            {cityOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setCityOpen(false)}
                />
                <div className="absolute right-0 top-full z-40 mt-2 w-72 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-xl">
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
                      <select
                        id="header-county-select"
                        value={headerCounty}
                        onChange={(e) => setHeaderCounty(e.target.value)}
                        className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 text-sm font-medium text-[var(--text)]"
                      >
                        <option value="">Selectează județul...</option>
                        {ROMANIAN_COUNTIES.map((county) => (
                          <option key={county} value={county}>
                            {county}
                          </option>
                        ))}
                      </select>
                    </div>

                    {headerCounty && (
                      <div>
                        <label
                          htmlFor="header-city-select"
                          className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[var(--text-subtle)]"
                        >
                          2. Oraș / Sector ({headerCounty})
                        </label>
                        <select
                          id="header-city-select"
                          value={
                            countyCities.some((c) => c.name === selectedCity)
                              ? selectedCity
                              : ''
                          }
                          onChange={(e) => {
                            if (!e.target.value) return;
                            setSelectedCity(e.target.value);
                            setCityOpen(false);
                          }}
                          className="h-10 w-full rounded-xl border border-[var(--primary)] bg-[var(--surface)] px-2.5 text-sm font-medium text-[var(--text)]"
                        >
                          <option value="">Alege orașul...</option>
                          {countyCities.map((city) => (
                            <option key={city.slug} value={city.name}>
                              {city.name}
                            </option>
                          ))}
                        </select>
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

          {/* Advanced Search Trigger */}
          <button
            type="button"
            id="header-advanced-search-btn"
            onClick={() => {
              setAdvancedQuery('');
              setAdvancedCategory('');
              setAdvancedOpen(true);
            }}
            title="Căutare avansată"
            aria-label="Căutare avansată"
            className="flex h-8 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 text-xs font-semibold text-[var(--text)] transition hover:border-[var(--primary)] hover:text-[var(--primary)]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--primary)]" />
            <span className="hidden lg:inline">Căutare avansată</span>
          </button>

          {/* Quick Currency Switch */}
          <button
            type="button"
            id="header-currency-toggle"
            onClick={() => setCurrency(currency === 'RON' ? 'EUR' : 'RON')}
            title="Schimbă moneda afișată"
            className="flex h-8 items-center rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 text-xs font-semibold text-[var(--text)] transition hover:border-[var(--primary)]"
          >
            <span className={currency === 'RON' ? 'text-[var(--primary)]' : 'text-[var(--text-subtle)]'}>
              lei
            </span>
            <span className="mx-1 text-[var(--text-subtle)]">/</span>
            <span className={currency === 'EUR' ? 'text-[var(--primary)]' : 'text-[var(--text-subtle)]'}>
              €
            </span>
          </button>

          {/* Optional Dark Mode Toggle */}
          <button
            type="button"
            id="header-theme-toggle"
            onClick={toggleTheme}
            aria-label="Comută modul luminos / întunecat"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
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

          {/* Desktop links */}
          <nav className="hidden items-center gap-1 md:flex">
            <Link
              href="/favorite"
              className="relative flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
            >
              <Heart className="h-4 w-4" />
              <span>Favorite</span>
              {favorites.length > 0 && (
                <span className="rounded-full bg-[var(--primary-soft)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--primary)]">
                  {favorites.length}
                </span>
              )}
            </Link>

            <Link
              href="/mesaje"
              className="relative flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Mesaje</span>
              {unreadCount > 0 && (
                <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </Link>

            {currentUser ? (
              <Link
                href="/cont"
                className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-[var(--text)] transition hover:bg-[var(--surface-muted)]"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--primary-soft)] text-[11px] font-bold text-[var(--primary)]">
                  {currentUser.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="max-w-[90px] truncate">{currentUser.name.split(' ')[0]}</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal()}
                className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
              >
                <User className="h-4 w-4" />
                <span>Cont</span>
              </button>
            )}

            <Link
              href="/publica"
              id="header-publish-cta"
              className="ml-2 flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--accent-hover)]"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Publică gratuit</span>
            </Link>
          </nav>
        </div>
      </div>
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
