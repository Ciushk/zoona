'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { isAndroidWebViewOrNative } from '@/lib/capacitor';
import { useMarketplace } from '@/components/MarketplaceProvider';
import {
  beginLogin,
  clearReturnTo,
  readReturnTo,
} from '@/lib/return-to';

export function ReturnToTracker() {
  const pathname = usePathname();
  const { currentUser, authResolved } = useMarketplace();
  const wasLoggedOutRef = useRef(false);
  const previousPathRef = useRef<string | null>(null);
  const accountNavigationRef = useRef(false);

  useEffect(() => {
    if (isAndroidWebViewOrNative()) return;
    if (!pathname) return;
    const previous = previousPathRef.current;
    previousPathRef.current = pathname;

    const account = pathname === '/cont' || pathname.startsWith('/cont/');
    const publish = pathname === '/publica' || pathname === '/publica/' || pathname.startsWith('/publica/');
    const previousAccount = previous === '/cont' || Boolean(previous?.startsWith('/cont/'));

    if (!account && !publish) {
      clearReturnTo();
    } else if (account && previous && !previousAccount) {
      const stored = readReturnTo();
      if (!stored) return;
      const storedPath = new URL(stored, window.location.origin).pathname;
      if (!accountNavigationRef.current && storedPath !== previous) clearReturnTo();
    }
    accountNavigationRef.current = false;
  }, [pathname]);

  useEffect(() => {
    if (isAndroidWebViewOrNative()) return;
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element | null;
      const anchor = target?.closest?.('a');
      if (!anchor) return;
      let url: URL;
      try {
        url = new URL(anchor.href, window.location.origin);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      if (url.pathname !== '/cont' && !url.pathname.startsWith('/cont/')) return;

      const current = window.location.pathname;
      if (current === '/cont' || current.startsWith('/cont/')) return;
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || anchor.target === '_blank') return;

      accountNavigationRef.current = true;
      if (!currentUser && (current === '/publica' || current === '/publica/' || current.startsWith('/publica/'))) {
        beginLogin(true);
      } else {
        clearReturnTo();
      }
    };
    const onPopState = () => {
      const current = window.location.pathname;
      if (current !== '/cont' && !current.startsWith('/cont/') &&
          current !== '/publica' && current !== '/publica/' && !current.startsWith('/publica/')) {
        clearReturnTo();
      }
    };
    document.addEventListener('click', onClick, true);
    window.addEventListener('popstate', onPopState);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('popstate', onPopState);
    };
  }, [currentUser]);

  useEffect(() => {
    if (isAndroidWebViewOrNative()) return;
    if (!authResolved) return;
    if (!currentUser) {
      wasLoggedOutRef.current = true;
      return;
    }
    if (!wasLoggedOutRef.current) {
      // Existing session or OAuth return; OAuth restores its own saved destination.
      clearReturnTo();
      return;
    }
    wasLoggedOutRef.current = false;

    const dest = readReturnTo();
    clearReturnTo();
    if (!dest || !pathname) return;
    if (pathname === '/cont' || pathname.startsWith('/cont/')) {
      window.location.assign(dest);
    }
    // On /publica the modal leaves the user where they are.
  }, [authResolved, currentUser, pathname]);

  return null;
}
