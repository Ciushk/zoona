'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Heart, Home, MessageCircle, Plus, User } from 'lucide-react';
import { useMarketplace } from './MarketplaceProvider';

const SCROLL_GUARD_MS = 100;
const MOVE_THRESHOLD_PX = 8;

export function MobileBottomNav() {
  const pathname = usePathname();
  const { favorites, unreadMessagesCount, currentUser } = useMarketplace();
  const [tapBurstKey, setTapBurstKey] = useState(0);
  const [isBursting, setIsBursting] = useState(false);

  const lastScrollAtRef = useRef(0);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const movedDuringTapRef = useRef(false);

  const unreadCount = currentUser ? unreadMessagesCount : 0;

  const isHome = pathname === '/';
  const isFav = pathname.startsWith('/favorite');
  const isPublish = pathname.startsWith('/publica');
  const isMsg = pathname.startsWith('/mesaje');
  const isAcc = pathname.startsWith('/cont');

  useEffect(() => {
    const onScroll = () => {
      lastScrollAtRef.current = Date.now();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!isBursting) return;
    const t = setTimeout(() => setIsBursting(false), 500);
    return () => clearTimeout(t);
  }, [isBursting, tapBurstKey]);

  const triggerTapBurst = () => {
    setTapBurstKey((k) => k + 1);
    setIsBursting(true);
  };

  const handleTapStart = (x: number, y: number) => {
    pointerStartRef.current = { x, y };
    movedDuringTapRef.current = false;
  };

  const handleTapMove = (x: number, y: number) => {
    const start = pointerStartRef.current;
    if (!start) return;
    const dx = Math.abs(x - start.x);
    const dy = Math.abs(y - start.y);
    if (dx > MOVE_THRESHOLD_PX || dy > MOVE_THRESHOLD_PX) {
      movedDuringTapRef.current = true;
    }
  };

  const shouldCancelNav = () => {
    const recentlyScrolled = Date.now() - lastScrollAtRef.current < SCROLL_GUARD_MS;
    const moved = movedDuringTapRef.current;
    pointerStartRef.current = null;
    movedDuringTapRef.current = false;
    return recentlyScrolled || moved;
  };

  const navLinkGestureProps = {
    onPointerDown: (e: React.PointerEvent) => handleTapStart(e.clientX, e.clientY),
    onPointerMove: (e: React.PointerEvent) => handleTapMove(e.clientX, e.clientY),
    onTouchStart: (e: React.TouchEvent) => {
      const t = e.touches[0];
      if (t) handleTapStart(t.clientX, t.clientY);
    },
    onTouchMove: (e: React.TouchEvent) => {
      const t = e.touches[0];
      if (t) handleTapMove(t.clientX, t.clientY);
    },
    onClick: (e: React.MouseEvent) => {
      if (shouldCancelNav()) {
        e.preventDefault();
      }
    },
  };

  return (
    <>
      {/* Mobile full-width bottom navigation */}
      <nav
        aria-label="Navigare mobilă"
        className="bottom-nav-safe fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md md:hidden"
      >
        <div className="mx-auto grid min-h-16 max-w-md grid-cols-5 items-center gap-0.5 px-1 py-1">
          <Link
            href="/"
            prefetch={true}
            aria-label="Acasă"
            {...navLinkGestureProps}
            className={`flex min-w-0 flex-col items-center justify-center gap-0.5 text-[10px] font-medium leading-tight transition-transform duration-75 active:scale-95 ${
              isHome ? 'text-[var(--primary)]' : 'text-[var(--text-muted)]'
            }`}
          >
            <Home className="h-5 w-5 shrink-0" />
            <span className="max-w-full truncate px-0.5 max-[340px]:sr-only [[data-zoom='large']_&]:sr-only">
              Acasă
            </span>
          </Link>

          <Link
            href="/favorite"
            prefetch={true}
            aria-label="Favorite"
            {...navLinkGestureProps}
            className={`relative flex min-w-0 flex-col items-center justify-center gap-0.5 text-[10px] font-medium leading-tight transition-transform duration-75 active:scale-95 ${
              isFav ? 'text-[var(--primary)]' : 'text-[var(--text-muted)]'
            }`}
          >
            <Heart className="h-5 w-5 shrink-0" />
            {favorites.length > 0 && (
              <span className="absolute right-3 top-0.5 h-2 w-2 rounded-full bg-[var(--primary)]" />
            )}
            <span className="max-w-full truncate px-0.5 max-[340px]:sr-only [[data-zoom='large']_&]:sr-only">
              Favorite
            </span>
          </Link>

          <Link
            href="/publica"
            prefetch={true}
            aria-label="Vinde"
            onPointerDown={(e) => {
              handleTapStart(e.clientX, e.clientY);
              if (Date.now() - lastScrollAtRef.current >= SCROLL_GUARD_MS) {
                triggerTapBurst();
              }
            }}
            onPointerMove={(e) => handleTapMove(e.clientX, e.clientY)}
            onTouchStart={(e) => {
              const t = e.touches[0];
              if (t) handleTapStart(t.clientX, t.clientY);
            }}
            onTouchMove={(e) => {
              const t = e.touches[0];
              if (t) handleTapMove(t.clientX, t.clientY);
            }}
            onClick={(e) => {
              if (shouldCancelNav()) {
                e.preventDefault();
                return;
              }
              triggerTapBurst();
            }}
            className="group flex min-w-0 flex-col items-center justify-center gap-0.5 text-[10px] font-bold leading-tight text-[var(--accent)] transition-transform duration-75 active:scale-95"
          >
            <span
              className={`relative -mt-4 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white shadow-md ring-4 ring-[var(--surface)] transition-transform duration-200 active:scale-90 ${
                !isPublish ? 'zoona-vinde-float' : ''
              }`}
            >
              {isBursting && (
                <span
                  key={tapBurstKey}
                  aria-hidden="true"
                  className="zoona-vinde-ripple pointer-events-none absolute inset-0 rounded-full border-2 border-[var(--accent)]"
                />
              )}
              <Plus
                className={`h-6 w-6 stroke-[2.5] transition-transform duration-300 ${
                  isBursting ? 'rotate-90 scale-110' : 'group-active:rotate-90'
                }`}
              />
            </span>
            <span className="-mt-0.5 max-w-full truncate px-0.5 max-[340px]:sr-only [[data-zoom='large']_&]:sr-only">
              Vinde
            </span>
          </Link>

          <Link
            href="/mesaje"
            prefetch={true}
            aria-label="Mesaje"
            {...navLinkGestureProps}
            className={`relative flex min-w-0 flex-col items-center justify-center gap-0.5 text-[10px] font-medium leading-tight transition-transform duration-75 active:scale-95 ${
              isMsg ? 'text-[var(--primary)]' : 'text-[var(--text-muted)]'
            }`}
          >
            <MessageCircle className="h-5 w-5 shrink-0" />
            {unreadCount > 0 && (
              <span className="absolute right-3 top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[9px] font-bold text-white">
                {unreadCount}
              </span>
            )}
            <span className="max-w-full truncate px-0.5 max-[340px]:sr-only [[data-zoom='large']_&]:sr-only">
              Mesaje
            </span>
          </Link>

          <Link
            href="/cont"
            prefetch={true}
            aria-label="Cont"
            {...navLinkGestureProps}
            className={`flex min-w-0 flex-col items-center justify-center gap-0.5 text-[10px] font-medium leading-tight transition-transform duration-75 active:scale-95 ${
              isAcc ? 'text-[var(--primary)]' : 'text-[var(--text-muted)]'
            }`}
          >
            <User className="h-5 w-5 shrink-0" />
            <span className="max-w-full truncate px-0.5 max-[340px]:sr-only [[data-zoom='large']_&]:sr-only">
              Cont
            </span>
          </Link>
        </div>
      </nav>

      {/* Desktop / iPad centered floating bottom dock */}
      <nav
        aria-label="Navigare rapidă desktop"
        className="fixed bottom-4 left-1/2 z-40 hidden -translate-x-1/2 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)]/90 px-3 py-1.5 shadow-xl backdrop-blur-lg md:flex"
      >
        <Link
          href="/"
          prefetch={true}
          aria-label="Acasă"
          className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-transform duration-75 active:scale-95 ${
            isHome
              ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]'
          }`}
        >
          <Home className="h-4 w-4 shrink-0" />
          <span>Acasă</span>
        </Link>

        <Link
          href="/favorite"
          prefetch={true}
          aria-label="Favorite"
          className={`relative flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-transform duration-75 active:scale-95 ${
            isFav
              ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]'
          }`}
        >
          <Heart className="h-4 w-4 shrink-0" />
          <span>Favorite</span>
          {favorites.length > 0 && (
            <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--primary)] px-1 text-[10px] font-bold text-white">
              {favorites.length}
            </span>
          )}
        </Link>

        <Link
          href="/publica"
          prefetch={true}
          aria-label="Vinde"
          onClick={() => triggerTapBurst()}
          className={`group mx-1 flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-bold text-white shadow-md transition-transform duration-75 hover:bg-[var(--accent-hover)] active:scale-95 ${
            isPublish ? 'ring-2 ring-[var(--accent)]/40' : ''
          }`}
        >
          <Plus
            className={`h-4 w-4 stroke-[2.5] transition-transform duration-300 ${
              isBursting ? 'rotate-90 scale-110' : 'group-hover:rotate-90'
            }`}
          />
          <span>Vinde</span>
        </Link>

        <Link
          href="/mesaje"
          prefetch={true}
          aria-label="Mesaje"
          className={`relative flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-transform duration-75 active:scale-95 ${
            isMsg
              ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]'
          }`}
        >
          <MessageCircle className="h-4 w-4 shrink-0" />
          <span>Mesaje</span>
          {unreadCount > 0 && (
            <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[10px] font-bold text-white">
              {unreadCount}
            </span>
          )}
        </Link>

        <Link
          href="/cont"
          prefetch={true}
          aria-label="Cont"
          className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-transform duration-75 active:scale-95 ${
            isAcc
              ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]'
          }`}
        >
          <User className="h-4 w-4 shrink-0" />
          <span>Cont</span>
        </Link>
      </nav>
    </>
  );
}
