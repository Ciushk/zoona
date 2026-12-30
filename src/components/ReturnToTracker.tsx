'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { useMarketplace } from '@/components/MarketplaceProvider';
import {
  clearReturnTo,
  isSafeInternalPath,
  readReturnTo,
  rememberCampaignLanding,
  rememberReturnTo,
} from '@/lib/return-to';

export function ReturnToTracker() {
  const pathname = usePathname();
  const { currentUser, authResolved } = useMarketplace();
  const wasLoggedOutRef = useRef(false);

  useEffect(() => {
    if (!pathname || pathname.startsWith('/cont')) return;
    const current = window.location.pathname + window.location.search;
    rememberCampaignLanding(current);
    rememberReturnTo(current);
  }, [pathname]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest?.('a');
      if (!anchor) return;
      const href = anchor.getAttribute('href') || '';
      if (!href.startsWith('/cont')) return;
      if (window.location.pathname.startsWith('/cont')) return;
      const current = window.location.pathname + window.location.search;
      rememberCampaignLanding(current);
      rememberReturnTo(current);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  useEffect(() => {
    if (!pathname?.startsWith('/cont')) return;
    const params = new URLSearchParams(window.location.search);
    const next = params.get('next') || params.get('returnTo');
    if (isSafeInternalPath(next)) rememberReturnTo(next);
  }, [pathname]);

  useEffect(() => {
    if (!authResolved) return;
    if (!currentUser) {
      wasLoggedOutRef.current = true;
      return;
    }
    if (!wasLoggedOutRef.current) return;
    if (!pathname?.startsWith('/cont')) return;
    const dest = readReturnTo();
    if (!dest) return;
    clearReturnTo();
    wasLoggedOutRef.current = false;
    window.location.assign(dest);
  }, [authResolved, currentUser, pathname]);

  return null;
}
