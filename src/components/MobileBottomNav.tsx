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
        <div className="mx-auto grid h-16 max-w-md grid-cols-5 items-center px-1">
          <Link
            href="/"
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${
              isHome ? 'text-[var(--primary)]' : 'text-[var(--text-muted)]'
            }`}
          >
            <Home className="h-5 w-5" />
            <span>Acasă</span>
          </Link>

          <Link
            href="/favorite"
            className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${
              isFav ? 'text-[var(--primary)]' : 'text-[var(--text-muted)]'
            }`}
          >
            <Heart className="h-5 w-5" />
            {favorites.length > 0 && (
              <span className="absolute right-4 top-0.5 h-2 w-2 rounded-full bg-[var(--primary)]" />
            )}
            <span>Favorite</span>
          </Link>

          <Link
            href="/publica"
            onPointerDown={triggerTapBurst}
            onClick={triggerTapBurst}
            className="group flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold text-[var(--accent)]"
          >
            <span
              className={`relative -mt-4 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--accent)] text-white shadow-md ring-4 ring-[var(--surface)] transition-transform duration-200 active:scale-90 ${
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
            <span className="-mt-0.5">Vinde</span>
          </Link>

          <Link
            href="/mesaje"
            className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${
              isMsg ? 'text-[var(--primary)]' : 'text-[var(--text-muted)]'
            }`}
          >
            <MessageCircle className="h-5 w-5" />
            {unreadCount > 0 && (
              <span className="absolute right-4 top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[9px] font-bold text-white">
                {unreadCount}
              </span>
            )}
            <span>Mesaje</span>
          </Link>

          <Link
            href="/cont"
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${
              isAcc ? 'text-[var(--primary)]' : 'text-[var(--text-muted)]'
            }`}
          >
            <User className="h-5 w-5" />
            <span>Cont</span>
          </Link>
        </div>
      </nav>
    </>
  );
}
