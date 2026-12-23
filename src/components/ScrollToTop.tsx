'use client';

import { Suspense, useEffect, useLayoutEffect, useRef } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

function resetScrollTop() {
  window.scrollTo(0, 0);
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
  if (document.scrollingElement) {
    document.scrollingElement.scrollTop = 0;
  }
}

function ScrollToTopInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const prevKeyRef = useRef<string | null>(null);
  const lastPopStateAtRef = useRef<number>(0);

  // Track pathname + major navigation query params (category, subcategory, page, tab)
  // so live typing in search inputs (?q=...) never jumps the viewport.
  const navKey = [
    pathname || '',
    searchParams.get('categorie') || '',
    searchParams.get('subcategorie') || '',
    searchParams.get('pagina') || '',
    searchParams.get('page') || '',
    searchParams.get('tab') || '',
  ].join('|');

  useEffect(() => {
    const onPopState = () => {
      lastPopStateAtRef.current = Date.now();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useLayoutEffect(() => {
    if (prevKeyRef.current === null) {
      prevKeyRef.current = navKey;
      return;
    }
    if (prevKeyRef.current === navKey) return;
    prevKeyRef.current = navKey;

    // Preserve browser Back/Forward scroll restoration when triggered by popstate
    if (Date.now() - lastPopStateAtRef.current < 250) {
      return;
    }

    resetScrollTop();
    const raf = window.requestAnimationFrame(() => {
      resetScrollTop();
    });
    const timer = window.setTimeout(() => {
      resetScrollTop();
    }, 60);

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [navKey]);

  return null;
}

export function ScrollToTop() {
  return (
    <Suspense fallback={null}>
      <ScrollToTopInner />
    </Suspense>
  );
}
