'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

function resetScrollTop() {
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
}

export function ScrollToTop() {
  const pathname = usePathname();
  const prevPathnameRef = useRef<string | null>(null);
  const lastPopStateAtRef = useRef<number>(0);

  useEffect(() => {
    const onPopState = () => {
      lastPopStateAtRef.current = Date.now();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useLayoutEffect(() => {
    if (prevPathnameRef.current === null) {
      prevPathnameRef.current = pathname;
      return;
    }
    if (prevPathnameRef.current === pathname) return;
    prevPathnameRef.current = pathname;

    // Preserve browser Back/Forward scroll restoration when triggered by popstate
    if (Date.now() - lastPopStateAtRef.current < 250) {
      return;
    }

    resetScrollTop();
    const raf = window.requestAnimationFrame(() => {
      resetScrollTop();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [pathname]);

  return null;
}
