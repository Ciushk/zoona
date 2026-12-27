import rawLocations from '@/data/localitati-index.json';
import { slugifyRo } from '@/lib/diacritics';
import { COUNTIES_AND_CITIES, ROMANIAN_CITIES } from '@/lib/locations';

export interface Locality {
  name: string;
  slug: string;
  county: string;
  lat: number;
  lng: number;
}

type Row = [string, string, string, number, number, number];
let all: Locality[] | undefined;
const byName = new Map<string, Locality[]>();

function load(): Locality[] {
  if (all) return all;
  all = (rawLocations as Row[]).map(([name, slug, county, lat, lng]) => ({
    name, slug, county, lat: Number(lat), lng: Number(lng),
  }));
  for (const loc of all) {
    const keys = new Set([slugifyRo(loc.name), loc.slug]);
    keys.forEach((key) => {
      const list = byName.get(key);
      if (list) list.push(loc);
      else byName.set(key, [loc]);
    });
  }
  return all;
}

export function countyKey(county?: unknown): string {
  if (typeof county !== 'string') return '';
  return slugifyRo(county.replace(/^\s*(jud\.?|jude[tțţ]ul)\s+/i, ''));
}

export function geoDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const r = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * r) / 2) ** 2 +
    Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lng2 - lng1) * r) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

export function findLocality(city?: unknown, county?: unknown, allowAmbiguous = false): Locality | undefined {
  if (typeof city !== 'string' || !city.trim()) return undefined;
  load();
  let key = slugifyRo(city);
  const c = countyKey(county);
  if (key === 'bucuresti' && (!c || c === 'bucuresti')) key = 'toate-sectoarele-bucuresti';
  const matches = byName.get(key) || [];
  if (c) return matches.find((loc) => countyKey(loc.county) === c);
  if (matches.length === 1) return matches[0];
  if (allowAmbiguous && matches.length > 1) {
    const legacy = ROMANIAN_CITIES.find((x) => x.slug === key || slugifyRo(x.name) === key);
    if (legacy) {
      const same = matches.find((x) => countyKey(x.county) === countyKey(legacy.county));
      if (same) return same;
    }
    return matches[0];
  }
  return undefined;
}

export function findNearestLocality(lat: number, lng: number): Locality & { distKm: number } {
  let best = load()[0];
  let bestDist = Infinity;
  for (const loc of load()) {
    const d = geoDistance(lat, lng, loc.lat, loc.lng);
    if (d < bestDist) {
      best = loc;
      bestDist = d;
    }
  }
  return { ...best, distKm: Math.round(bestDist * 100) / 100 };
}

export function correctedListingCoords(data: {
  city?: unknown;
  county?: unknown;
  lat?: unknown;
  lng?: unknown;
}): { lat: number; lng: number } | null {
  const loc = findLocality(data.city, data.county);
  if (!loc) return null;
  const { lat, lng } = data;
  const valid =
    typeof lat === 'number' && typeof lng === 'number' &&
    Number.isFinite(lat) && Number.isFinite(lng) &&
    Math.abs(lat) <= 90 && Math.abs(lng) <= 180 &&
    !(lat === 0 && lng === 0);
  if (!valid) return { lat: loc.lat, lng: loc.lng };
  const d = geoDistance(lat as number, lng as number, loc.lat, loc.lng);
  if (d > 5) return { lat: loc.lat, lng: loc.lng };

  // A nearby county fallback can still be a different locality.
  const county = COUNTIES_AND_CITIES.find((e) => countyKey(e.county) === countyKey(loc.county));
  const fallback = county?.cities[0];
  if (
    fallback &&
    slugifyRo(fallback.name) !== slugifyRo(loc.name) &&
    geoDistance(lat as number, lng as number, fallback.lat, fallback.lng) < 0.05 &&
    d > 0.05
  ) {
    return { lat: loc.lat, lng: loc.lng };
  }
  return null;
}
