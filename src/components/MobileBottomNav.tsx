'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Heart, Home, MessageCircle, Plus, User } from 'lucide-react';
import { useMarketplace } from './MarketplaceProvider';

export function MobileBottomNav() {
  const pathname = usePathname();
  const { favorites, conversations, currentUser } = useMarketplace();
  const [tapBurstKey, setTapBurstKey] = useState(0);
  const [isBursting, setIsBursting] = useState(false);

  const unreadCount = currentUser
    ? conversations.reduce((sum, c) => sum + (c.unread_count || 0), 0)
    : 0;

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

  const triggerTapBurst = () => {
    setTapBurstKey((k) => k + 1);
    setIsBursting(true);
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
            aria-label="Acasă"
            className={`flex min-w-0 flex-col items-center justify-center gap-0.5 text-[10px] font-medium leading-tight transition ${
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
            aria-label="Favorite"
            className={`relative flex min-w-0 flex-col items-center justify-center gap-0.5 text-[10px] font-medium leading-tight transition ${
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
            aria-label="Vinde"
            onPointerDown={triggerTapBurst}
            onClick={triggerTapBurst}
            className="group flex min-w-0 flex-col items-center justify-center gap-0.5 text-[10px] font-bold leading-tight text-[var(--accent)]"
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
            aria-label="Mesaje"
            className={`relative flex min-w-0 flex-col items-center justify-center gap-0.5 text-[10px] font-medium leading-tight transition ${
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
            aria-label="Cont"
            className={`flex min-w-0 flex-col items-center justify-center gap-0.5 text-[10px] font-medium leading-tight transition ${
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
    </>
  );
}
