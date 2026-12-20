'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Heart, Home, MessageCircle, Plus, User } from 'lucide-react';
import { useMarketplace } from './MarketplaceProvider';

export function MobileBottomNav() {
  const pathname = usePathname();
  const { favorites, conversations, currentUser } = useMarketplace();
  const unreadCount = currentUser
    ? conversations.reduce((sum, c) => sum + (c.unread_count || 0), 0)
    : 0;

  const isHome = pathname === '/';
  const isFav = pathname.startsWith('/favorite');
  const isMsg = pathname.startsWith('/mesaje');
  const isAcc = pathname.startsWith('/cont');

  return (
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
          className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold text-[var(--accent)]"
        >
          <span className="-mt-4 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--accent)] text-white shadow-md ring-4 ring-[var(--surface)] transition active:scale-95">
            <Plus className="h-6 w-6 stroke-[2.5]" />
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
  );
}
