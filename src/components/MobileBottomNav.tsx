'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Heart, Home, MessageCircle, Plus, User } from 'lucide-react';
import { useMarketplace } from './MarketplaceProvider';

export function MobileBottomNav() {
  const pathname = usePathname();
  const { favorites, unreadMessagesCount, currentUser, authModalOpen } = useMarketplace();
  const [tapBurstKey, setTapBurstKey] = useState(0);
  const [isBursting, setIsBursting] = useState(false);
  const [overlayHidden, setOverlayHidden] = useState(false);
  const [scrollHidden, setScrollHidden] = useState(false);
  const lastScrollYRef = useRef(0);

  const unreadCount = currentUser ? unreadMessagesCount : 0;

  const isHome = pathname === '/';
  const isFav = pathname.startsWith('/favorite');
  const isPublish = pathname.startsWith('/publica');
  const isMsg = pathname.startsWith('/mesaje');
  const isAcc = pathname.startsWith('/cont');

  useEffect(() => {
    if (!isBursting) return;
    const t = setTimeout(() => setIsBursting(false), 500);
    return () => clearTimeout(t);
  }, [isBursting, tapBurstKey]);

  useEffect(() => {
    const onOverlayToggle = (event: Event) => {
      const open = Boolean((event as CustomEvent<{ open?: boolean }>).detail?.open);
      setOverlayHidden(open);
    };
    window.addEventListener('zoona:overlay-toggle', onOverlayToggle);
    return () => window.removeEventListener('zoona:overlay-toggle', onOverlayToggle);
  }, []);

  useEffect(() => {
    lastScrollYRef.current = window.scrollY;
    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const y = window.scrollY;
        const delta = y - lastScrollYRef.current;
        lastScrollYRef.current = y;
        if (window.innerWidth >= 1024) {
          if (y > 120 && delta > 12) {
            setScrollHidden(true);
          } else if (delta < -6 || y <= 80) {
            setScrollHidden(false);
          }
        } else {
          setScrollHidden(false);
        }
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const triggerTapBurst = () => {
    setTapBurstKey((k) => k + 1);
    setIsBursting(true);
  };

  // Hide dock on /mesaje when inside chat to keep input unobstructed, or when modal/filters open
  const isDockHidden = authModalOpen || overlayHidden || scrollHidden;
  const hideMobileDockOnListing = pathname.startsWith('/anunt/');

  const dockVisibilityClass = isDockHidden
    ? 'translate-y-24 opacity-0 pointer-events-none'
    : 'translate-y-0 opacity-100';

  return (
    <>
      {/* Mobile (< 1024px) Floating Glass Dock (hidden on /anunt/ where listing action glass bar is shown) */}
      <nav
        aria-label="Navigare rapidă mobilă"
        className={`${
          hideMobileDockOnListing ? 'hidden ' : ''
        }zoona-glass-dock zoona-dock-mobile-pos fixed left-3 right-3 z-40 mx-auto max-w-[440px] rounded-full p-1.5 transition-all duration-200 ease-out lg:hidden ${dockVisibilityClass}`}
      >
        <div className="grid grid-cols-5 items-center gap-1">
          <Link
            href="/"
            prefetch={true}
            aria-label="Acasă"
            aria-current={isHome ? 'page' : undefined}
            className={`flex min-h-[44px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1 text-[0.6875rem] font-semibold leading-tight transition-transform duration-75 active:scale-95 ${
              isHome
                ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <Home className="h-5 w-5 shrink-0" />
            <span className="max-w-full truncate max-[340px]:sr-only [[data-zoom='large']_&]:sr-only">
              Acasă
            </span>
          </Link>

          <Link
            href="/favorite"
            prefetch={true}
            aria-label="Favorite"
            aria-current={isFav ? 'page' : undefined}
            className={`relative flex min-h-[44px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1 text-[0.6875rem] font-semibold leading-tight transition-transform duration-75 active:scale-95 ${
              isFav
                ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <Heart className="h-5 w-5 shrink-0" />
            {favorites.length > 0 && (
              <span className="absolute right-2.5 top-1 h-2 w-2 rounded-full bg-[var(--primary)]" />
            )}
            <span className="max-w-full truncate max-[340px]:sr-only [[data-zoom='large']_&]:sr-only">
              Favorite
            </span>
          </Link>

          <Link
            href="/publica"
            prefetch={true}
            aria-label="Vinde"
            aria-current={isPublish ? 'page' : undefined}
            onClick={() => triggerTapBurst()}
            className="group relative flex min-h-[44px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-full bg-[var(--accent)] px-1.5 py-1 text-[0.6875rem] font-bold leading-tight text-[var(--accent-fg)] shadow-sm transition-transform duration-75 hover:bg-[var(--accent-hover)] active:scale-95"
          >
            {isBursting && (
              <span
                key={tapBurstKey}
                aria-hidden="true"
                className="zoona-vinde-ripple pointer-events-none absolute inset-0 rounded-full border-2 border-[var(--accent)]"
              />
            )}
            <Plus
              className={`h-5 w-5 shrink-0 stroke-[2.5] transition-transform duration-300 ${
                isBursting ? 'rotate-90 scale-110' : 'group-active:rotate-90'
              }`}
            />
            <span className="max-w-full truncate max-[340px]:sr-only [[data-zoom='large']_&]:sr-only">
              Vinde
            </span>
          </Link>

          <Link
            href="/mesaje"
            prefetch={true}
            aria-label="Mesaje"
            aria-current={isMsg ? 'page' : undefined}
            className={`relative flex min-h-[44px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1 text-[0.6875rem] font-semibold leading-tight transition-transform duration-75 active:scale-95 ${
              isMsg
                ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <MessageCircle className="h-5 w-5 shrink-0" />
            {unreadCount > 0 && (
              <span className="absolute right-2 top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[9px] font-bold text-[var(--accent-fg)]">
                {unreadCount}
              </span>
            )}
            <span className="max-w-full truncate max-[340px]:sr-only [[data-zoom='large']_&]:sr-only">
              Mesaje
            </span>
          </Link>

          <Link
            href="/cont"
            prefetch={true}
            aria-label="Cont"
            aria-current={isAcc ? 'page' : undefined}
            className={`flex min-h-[44px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1 text-[0.6875rem] font-semibold leading-tight transition-transform duration-75 active:scale-95 ${
              isAcc
                ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <User className="h-5 w-5 shrink-0" />
            <span className="max-w-full truncate max-[340px]:sr-only [[data-zoom='large']_&]:sr-only">
              Cont
            </span>
          </Link>
        </div>
      </nav>

      {/* Desktop (>= 1024px) Centered Floating Glass Dock */}
      <nav
        aria-label="Navigare rapidă desktop"
        className={`zoona-glass-dock fixed bottom-4 left-1/2 z-40 hidden min-h-[56px] w-max -translate-x-1/2 items-center gap-1 rounded-full p-1.5 transition-all duration-200 ease-out lg:flex ${dockVisibilityClass}`}
      >
        <Link
          href="/"
          prefetch={true}
          aria-label="Acasă"
          aria-current={isHome ? 'page' : undefined}
          className={`flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2 text-[0.9375rem] font-semibold transition-transform duration-75 active:scale-95 ${
            isHome
              ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]'
          }`}
        >
          <Home className="h-5 w-5 shrink-0" />
          <span>Acasă</span>
        </Link>

        <Link
          href="/favorite"
          prefetch={true}
          aria-label="Favorite"
          aria-current={isFav ? 'page' : undefined}
          className={`relative flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2 text-[0.9375rem] font-semibold transition-transform duration-75 active:scale-95 ${
            isFav
              ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]'
          }`}
        >
          <Heart className="h-5 w-5 shrink-0" />
          <span>Favorite</span>
          {favorites.length > 0 && (
            <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[var(--primary)] px-1.5 text-[11px] font-bold text-white">
              {favorites.length}
            </span>
          )}
        </Link>

        <Link
          href="/publica"
          prefetch={true}
          aria-label="Vinde"
          aria-current={isPublish ? 'page' : undefined}
          onClick={() => triggerTapBurst()}
          className={`group mx-0.5 flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--accent)] px-5 py-2 text-[0.9375rem] font-semibold text-[var(--accent-fg)] shadow-sm transition-transform duration-75 hover:bg-[var(--accent-hover)] active:scale-95 ${
            isPublish ? 'ring-2 ring-[var(--accent)]/40' : ''
          }`}
        >
          <Plus
            className={`h-5 w-5 shrink-0 stroke-[2.5] transition-transform duration-300 ${
              isBursting ? 'rotate-90 scale-110' : 'group-hover:rotate-90'
            }`}
          />
          <span>Vinde</span>
        </Link>

        <Link
          href="/mesaje"
          prefetch={true}
          aria-label="Mesaje"
          aria-current={isMsg ? 'page' : undefined}
          className={`relative flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2 text-[0.9375rem] font-semibold transition-transform duration-75 active:scale-95 ${
            isMsg
              ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]'
          }`}
        >
          <MessageCircle className="h-5 w-5 shrink-0" />
          <span>Mesaje</span>
          {unreadCount > 0 && (
            <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[var(--accent)] px-1.5 text-[11px] font-bold text-[var(--accent-fg)]">
              {unreadCount}
            </span>
          )}
        </Link>

        <Link
          href="/cont"
          prefetch={true}
          aria-label="Cont"
          aria-current={isAcc ? 'page' : undefined}
          className={`flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2 text-[0.9375rem] font-semibold transition-transform duration-75 active:scale-95 ${
            isAcc
              ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]'
          }`}
        >
          <User className="h-5 w-5 shrink-0" />
          <span>Cont</span>
        </Link>
      </nav>
    </>
  );
}
