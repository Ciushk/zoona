'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Image from 'next/image';
import Link from 'next/link';
import {
  Bell,
  ChevronDown,
  LocateFixed,
  MapPin,
  MessageCircle,
  Moon,
  Package,
  Search,
  Settings,
  Star,
  Sun,
  TrendingDown,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { formatRelativeTimeRo } from '@/lib/diacritics';
import {
  findCityByNameOrSlug,
} from '@/lib/locations';
import type { AppNotification } from '@/lib/types';
import { AdvancedSearchModal } from './AdvancedSearchModal';
import { UnifiedLocationSearch } from './UnifiedLocationSearch';
import { useMarketplace } from './MarketplaceProvider';

function renderNotifIcon(n: AppNotification) {
  if (n.category === 'chat') {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-500/12 text-blue-600 dark:text-blue-400">
        <MessageCircle className="h-4 w-4" />
      </span>
    );
  }
  if (n.category === 'price_alerts' || n.category === 'price_drops') {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
        <TrendingDown className="h-4 w-4" />
      </span>
    );
  }
  if (n.category === 'saved_searches') {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]">
        <Search className="h-4 w-4" />
      </span>
    );
  }
  if (n.category === 'reviews' || n.type === 'review_invite' || n.type === 'review_published') {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
        <Star className="h-4 w-4" />
      </span>
    );
  }
  if (n.category === 'my_listings' || n.category === 'business') {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-500/12 text-violet-600 dark:text-violet-400">
        <Package className="h-4 w-4" />
      </span>
    );
  }
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-muted)] text-[var(--text-muted)]">
      <Bell className="h-4 w-4" />
    </span>
  );
}

export function Header() {
  const {
    currency,
    setCurrency,
    selectedCity,
    setSelectedCity,
    selectedLocation,
    gpsCity,
    gpsLoading,
    requestGpsLocation,
    theme,
    toggleTheme,
    largeText,
    toggleLargeText,
    notifications,
    markNotificationRead,
    markNotificationsRead,
    currentUser,
  } = useMarketplace();
  const headerRef = useRef<HTMLElement | null>(null);
  const [cityOpen, setCityOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [portalTop, setPortalTop] = useState<number>(70);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [advancedQuery, setAdvancedQuery] = useState('');
  const [advancedCategory, setAdvancedCategory] = useState('');

  const updatePortalTop = useCallback(() => {
    const rect = headerRef.current?.getBoundingClientRect();
    if (rect) {
      setPortalTop(Math.max(Math.round(rect.bottom) + 6, 66));
    }
  }, []);

  useEffect(() => {
    if (!cityOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [cityOpen]);

  useEffect(() => {
    if (!cityOpen && !notifOpen) return;
    const raf = window.requestAnimationFrame(updatePortalTop);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCityOpen(false);
        setNotifOpen(false);
      }
    };
    window.addEventListener('resize', updatePortalTop);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', updatePortalTop);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [cityOpen, notifOpen, updatePortalTop]);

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
      <header
        ref={headerRef}
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
        className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--surface)]/88 backdrop-blur-[14px]"
      >
        <div className="mx-auto flex min-h-[56px] max-w-7xl flex-wrap items-center justify-between gap-x-1.5 gap-y-1 px-2 py-1 sm:flex-nowrap sm:gap-2 sm:px-6 lg:min-h-[64px]">
          {/* Left: Logo */}
          <div className="flex shrink-0 items-center">
            <Link href="/" className="flex shrink-0 items-center" aria-label="Zoona — Acasă">
              <Image
                src="/logo/zoona-logo-horizontal.png"
                alt="Zoona"
                width={140}
                height={36}
                priority
                className="block h-6 w-auto max-w-[96px] object-contain object-left sm:h-9 sm:max-w-none dark:hidden"
              />
              <Image
                src="/logo/zoona-logo-horizontal-dark.png"
                alt="Zoona"
                width={140}
                height={36}
                priority
                className="hidden h-6 w-auto max-w-[96px] object-contain object-left sm:h-9 sm:max-w-none dark:block"
              />
            </Link>
          </div>

          {/* Right: City selector (44px pill), [desktop: lei/€], A+, light/dark, notifications, [desktop: Publică gratuit] */}
          <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-0.5 sm:gap-2">
            {/* City Selector */}
            <div className="relative flex min-w-[84px] max-w-[145px] shrink items-center sm:max-w-[190px]">
              <button
                type="button"
                title={selectedCity}
                id="header-city-selector"
                onClick={() => {
                  updatePortalTop();
                  setNotifOpen(false);
                  setCityOpen((v) => !v);
                }}
                className="flex min-h-[44px] w-full min-w-[84px] max-w-[145px] items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-2 py-1.5 text-xs font-semibold leading-tight sm:gap-1.5 text-[var(--text)] transition hover:border-[var(--primary)] sm:max-w-[190px] sm:px-3.5"
              >
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--primary)]" />
                <span className="min-w-0 flex-1 whitespace-normal break-words text-left sm:truncate">{gpsLoading ? 'Se detectează...' : selectedCity}</span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-subtle)]" />
              </button>
            </div>

            {/* Quick Currency Switch (desktop only — accessible in /cont on mobile) */}
            <button
              type="button"
              id="header-currency-toggle"
              onClick={() => setCurrency(currency === 'RON' ? 'EUR' : 'RON')}
              title="Schimbă moneda afișată"
              className="hidden h-10 shrink-0 items-center rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-xs font-semibold text-[var(--text)] transition hover:border-[var(--primary)] lg:flex"
            >
              <span className={currency === 'RON' ? 'text-[var(--primary)]' : 'text-[var(--text-subtle)]'}>
                lei
              </span>
              <span className="mx-1 text-[var(--text-subtle)]">/</span>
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
              className={`flex h-10 w-8 shrink-0 items-center justify-center rounded-full transition sm:w-10 ${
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
              className="flex h-10 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)] sm:w-10"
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
                    updatePortalTop();
                    setCityOpen(false);
                    setNotifOpen((v) => !v);
                  }}
                  aria-label="Notificări"
                  aria-expanded={notifOpen}
                  className="relative flex h-10 w-8 items-center justify-center rounded-full sm:w-10 text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
                >
                  <Bell className="h-4 w-4" />
                  {unreadNotifCount > 0 && (
                    <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[9px] font-bold text-[var(--accent-fg)]">
                      {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
                    </span>
                  )}
                </button>
              </div>
            )}

            {/* Desktop Publish CTA */}
            <Link
              href="/publica"
              prefetch={true}
              className="hidden min-h-[42px] shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-bold text-[var(--accent-fg)] shadow-xs transition hover:bg-[var(--accent-hover)] lg:inline-flex"
            >
              <span>+ Publică gratuit</span>
            </Link>
          </div>
        </div>
        {/* Romanian flag tricolor bar */}
        <div className="flex h-[4px] w-full overflow-hidden" aria-hidden="true">
          <span className="h-full flex-1 bg-[#002B7F]" />
          <span className="h-full flex-1 bg-[#FCD116]" />
          <span className="h-full flex-1 bg-[#CE1126]" />
        </div>
      </header>

      {/* Portal: City Selector Popup (avoids backdrop-blur-md containing block on mobile) */}
      {cityOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-[85] bg-black/20"
              onClick={() => setCityOpen(false)}
            />
            <div
              style={{ top: `${portalTop}px` }}
              className="fixed inset-x-3 z-[90] mx-auto max-h-[calc(100dvh-88px)] max-w-sm overflow-y-auto overscroll-contain rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-xl sm:inset-x-auto sm:right-6 sm:w-80"
            >
              <button
                type="button"
                onClick={async () => {
                  await requestGpsLocation(false);
                  setCityOpen(false);
                }}
                className="mb-2.5 flex w-full items-center gap-2 rounded-xl bg-[var(--primary-soft)] px-2.5 py-2 text-left text-xs font-bold text-[var(--primary)] transition hover:bg-[var(--primary)] hover:text-white"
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

              <div className="space-y-2 border-t border-[var(--border)] pt-2.5">
                <label
                  htmlFor="header-unified-city-search"
                  className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--text-subtle)]"
                >
                  Alege orașul / satul
                </label>
                <UnifiedLocationSearch
                  id="header-unified-city-search"
                  value={selectedCity}
                  county={selectedLocation?.county || findCityByNameOrSlug(selectedCity)?.county || ''}
                  placeholder="Caută oraș, comună sau sat..."
                  onSelect={(item) => {
                    setSelectedCity(item.name, item);
                    setCityOpen(false);
                  }}
                  onClearToCountry={() => {
                    setSelectedCity('Toată țara');
                    setCityOpen(false);
                  }}
                />

                <button
                  type="button"
                  onClick={() => {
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
          </>,
          document.body
        )}

      {/* Portal: Notifications Center Dropdown */}
      {notifOpen &&
        currentUser &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-[85] bg-black/20"
              onClick={() => setNotifOpen(false)}
            />
            <div
              style={{ top: `${portalTop}px` }}
              className="fixed inset-x-3 z-[90] mx-auto flex max-h-[calc(100dvh-88px)] max-w-sm flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-xl sm:inset-x-auto sm:right-6 sm:w-96"
            >
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] px-3.5 py-2.5">
                <p className="font-heading text-xs font-extrabold uppercase tracking-wide text-[var(--text)]">
                  Notificări
                </p>
                <div className="flex items-center gap-3">
                  {unreadNotifCount > 0 && (
                    <button
                      type="button"
                      onClick={() => markNotificationsRead()}
                      className="text-[11px] font-bold text-[var(--primary)] hover:underline"
                    >
                      Marchează toate citite
                    </button>
                  )}
                  <Link
                    href="/cont?tab=notificari"
                    onClick={() => setNotifOpen(false)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--primary)]"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    <span>Setări</span>
                  </Link>
                </div>
              </div>

              {myNotifications.length === 0 ? (
                <div className="px-4 py-8 text-center">
                  <Bell className="mx-auto mb-2 h-6 w-6 text-[var(--text-subtle)]" />
                  <p className="text-xs font-medium text-[var(--text-muted)]">
                    Nu ai notificări momentan.
                  </p>
                </div>
              ) : (
                <div className="min-h-0 flex-1 divide-y divide-[var(--border)] overflow-y-auto overscroll-contain">
                  {myNotifications.slice(0, 20).map((n) => (
                    <Link
                      key={n.id}
                      href={n.href || '/'}
                      onClick={() => {
                        if (!n.read) markNotificationRead(n.id);
                        setNotifOpen(false);
                      }}
                      className={`flex items-start gap-2.5 px-3.5 py-3 transition hover:bg-[var(--surface-muted)]/70 ${
                        !n.read ? 'bg-[var(--primary-soft)]/35' : ''
                      }`}
                    >
                      {renderNotifIcon(n)}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="line-clamp-1 text-xs font-bold text-[var(--text)]">
                            {n.title}
                          </p>
                          <span className="shrink-0 text-[10px] font-medium text-[var(--text-subtle)]">
                            {formatRelativeTimeRo(n.created_at)}
                          </span>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-[var(--text-muted)]">
                          {n.body}
                        </p>
                      </div>
                      {!n.read && (
                        <span
                          aria-label="Necitită"
                          className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--primary)]"
                        />
                      )}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </>,
          document.body
        )}

      <AdvancedSearchModal
        open={advancedOpen}
        onClose={() => setAdvancedOpen(false)}
        initialQuery={advancedQuery}
        initialCategorySlug={advancedCategory}
      />
    </>
  );
}
