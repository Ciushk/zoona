import { useEffect, useSyncExternalStore } from 'react';
import { slugifyRo } from '@/lib/diacritics';
import { findNearestCity, resolveCityCoords, type RomanianCity } from '@/lib/locations';

export interface ResolvedLocality {
  name: string;
  slug: string;
  county: string;
  lat: number;
  lng: number;
  distKm?: number;
}

const cache = new Map<string, ResolvedLocality | null>();
const inflight = new Map<string, Promise<ResolvedLocality | null>>();
const listeners = new Set<() => void>();
let version = 0;
let lastGps: ResolvedLocality | null = null;

function keyOf(city?: string | null, county?: string | null, search = false): string {
  return slugifyRo(county || '') + '::' + slugifyRo(city || '') + (search && !county ? '::search' : '');
}

function emit() {
  version += 1;
  listeners.forEach((l) => l());
}

function isLocality(v: unknown): v is ResolvedLocality {
  if (!v || typeof v !== 'object') return false;
  const x = v as ResolvedLocality;
  return (
    typeof x.name === 'string' && !!x.name &&
    typeof x.county === 'string' &&
    typeof x.lat === 'number' && Number.isFinite(x.lat) &&
    typeof x.lng === 'number' && Number.isFinite(x.lng)
  );
}

function remember(key: string, loc: ResolvedLocality | null) {
  if (cache.size > 200) {
    const first = cache.keys().next().value;
    if (first !== undefined) cache.delete(first);
  }
  cache.set(key, loc);
  emit();
}

export function rememberLocality(loc: ResolvedLocality): void {
  if (typeof window === 'undefined' || !isLocality(loc)) return;
  remember(keyOf(loc.name, loc.county), loc);
  remember(keyOf(loc.name, '', true), loc);
}

export function getLastGpsLocality(): ResolvedLocality | null {
  return lastGps;
}

export function getCachedLocality(city?: string | null, county?: string | null, search = false): ResolvedLocality | undefined {
  if (!city || typeof window === 'undefined') return undefined;
  return cache.get(keyOf(city, county, search)) || undefined;
}

async function fetchJson(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function lookupLocality(
  city?: string | null,
  county?: string | null,
  search = false
): Promise<ResolvedLocality | null> {
  if (!city || city === 'Toată țara' || city === '__custom__') return null;
  const key = keyOf(city, county, search);
  if (cache.has(key)) return cache.get(key) || null;
  const pending = inflight.get(key);
  if (pending) return pending;

  const params = new URLSearchParams({ city });
  if (county) params.set('county', county);
  if (search) params.set('search', '1');
  const promise = fetchJson('/api/localities?' + params.toString())
    .then((data) => {
      const d = data as { ok?: boolean; location?: unknown };
      if (!d || !d.ok) return null;
      const loc = isLocality(d.location) ? d.location : null;
      remember(key, loc);
      if (loc) remember(keyOf(loc.name, loc.county), loc);
      return loc;
    })
    .catch(() => null)
    .finally(() => {
      inflight.delete(key);
    });
  inflight.set(key, promise);
  return promise;
}

export async function detectNearestLocality(lat: number, lng: number): Promise<RomanianCity> {
  try {
    const params = new URLSearchParams({ lat: String(lat), lng: String(lng) });
    const data = (await fetchJson('/api/localities?' + params.toString())) as {
      ok?: boolean;
      location?: unknown;
    };
    if (!data?.ok || !isLocality(data.location)) throw new Error('Invalid locality response');
    const loc = data.location;
    lastGps = loc;
    rememberLocality(loc);
    return { name: loc.name, slug: loc.slug, county: loc.county, lat: loc.lat, lng: loc.lng };
  } catch {
    const fallback = findNearestCity(lat, lng);
    lastGps = fallback;
    return fallback;
  }
}

export async function resolveListingCoords(
  county: string,
  city: string
): Promise<{ lat: number; lng: number }> {
  const loc = await lookupLocality(city, county);
  if (loc) return { lat: loc.lat, lng: loc.lng };
  return resolveCityCoords(county, city);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
const getSnapshot = () => version;
const getServerSnapshot = () => 0;

export function useLocality(city?: string | null, county?: string | null): ResolvedLocality | undefined {
  useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  useEffect(() => {
    if (city && city !== 'Toată țara') void lookupLocality(city, county, true);
  }, [city, county]);
  return getCachedLocality(city, county, true);
}
