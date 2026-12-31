'use client';

import Link from 'next/link';
import { useLayoutEffect, useRef, type MouseEvent } from 'react';
import { Briefcase, Tag } from 'lucide-react';
import { useMarketplace } from './MarketplaceProvider';
import { findCityByNameOrSlug } from '@/lib/locations';

type Product = 'listings' | 'jobs';

// Doar în memorie, pentru animația dintre pagini. Alegerea nu se salvează.
let pendingTransition: { from: Product; at: number } | null = null;

export function normalizeSwitchCity(city?: string | null): string {
  const value = (city || '').trim();
  return !value || value === 'Toată țara' ? 'Toată țara' : value;
}

export function buildProductHref(
  product: Product,
  city: string,
  radius: string | number,
  query?: string
): string {
  const params = new URLSearchParams();
  const location = normalizeSwitchCity(city);
  params.set('loc', location);
  params.set('raza', location === 'Toată țara' ? '-1' : String(radius));
  if (product === 'jobs' && query?.trim()) params.set('q', query.trim());
  return (product === 'jobs' ? '/joburi' : '/') + '?' + params.toString();
}

export function ProductSwitch({
  active,
  city,
  radius,
  query,
}: {
  active: Product;
  city: string;
  radius: string | number;
  query?: string;
}) {
  const { selectedCity, setSelectedCity } = useMarketplace();
  const thumbRef = useRef<HTMLSpanElement | null>(null);
  const location = normalizeSwitchCity(city);

  useLayoutEffect(() => {
    const transition = pendingTransition;
    pendingTransition = null;
    if (
      !transition ||
      transition.from === active ||
      Date.now() - transition.at > 5000 ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) return;

    const el = thumbRef.current;
    if (!el || typeof el.animate !== 'function') return;
    const animation = el.animate(
      [
        { transform: transition.from === 'jobs' ? 'translateX(100%)' : 'translateX(0)' },
        { transform: active === 'jobs' ? 'translateX(100%)' : 'translateX(0)' },
      ],
      { duration: 200, easing: 'cubic-bezier(.2,.8,.2,1)' }
    );
    return () => animation.cancel();
  }, [active]);

  const onClick = (product: Product) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (product === active) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

    if (selectedCity !== location) {
      const matched = location === 'Toată țara' ? undefined : findCityByNameOrSlug(location);
      const resolved = matched
        ? {
            name: matched.name,
            slug: matched.slug,
            county: matched.county,
            lat: matched.lat,
            lng: matched.lng,
          }
        : undefined;
      setSelectedCity(location, resolved, { silent: true });
    }
    pendingTransition = { from: active, at: Date.now() };
  };

  return (
    <nav
      aria-label="Alege între Anunțuri și Joburi"
      className="product-switch rounded-full border border-transparent dark:border-transparent"
      data-active={active}
    >
      <span className="product-switch-track" aria-hidden="true">
        <span ref={thumbRef} className="product-switch-thumb" />
      </span>
      <Link
        href={buildProductHref('listings', location, radius)}
        aria-current={active === 'listings' ? 'page' : undefined}
        onClick={onClick('listings')}
        className="product-switch-link"
      >
        <Tag aria-hidden="true" />
        <span>Anunțuri</span>
      </Link>
      <Link
        href={buildProductHref('jobs', location, radius, active === 'listings' ? query : undefined)}
        aria-current={active === 'jobs' ? 'page' : undefined}
        onClick={onClick('jobs')}
        className="product-switch-link"
      >
        <Briefcase aria-hidden="true" />
        <span>Joburi</span>
      </Link>
    </nav>
  );
}
