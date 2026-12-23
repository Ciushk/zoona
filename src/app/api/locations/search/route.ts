import { NextResponse } from 'next/server';
import rawLocations from '@/data/localitati-index.json';
import { normalizeRo } from '@/lib/diacritics';

export interface SearchLocationItem {
  name: string;
  slug: string;
  county: string;
  lat: number;
  lng: number;
  population: number;
}

interface IndexedLocation extends SearchLocationItem {
  normName: string;
  normCounty: string;
}

type RawLocationTuple = [string, string, string, number, number, number];

declare global {
  var __zoonaLocationsCache: IndexedLocation[] | undefined;
}

function loadAllLocations(): IndexedLocation[] {
  if (globalThis.__zoonaLocationsCache) {
    return globalThis.__zoonaLocationsCache;
  }

  const tuples = rawLocations as RawLocationTuple[];
  const indexed: IndexedLocation[] = tuples.map(([name, slug, county, lat, lng, population]) => ({
    name,
    slug,
    county,
    lat: Number(lat) || 0,
    lng: Number(lng) || 0,
    population: Number(population) || 0,
    normName: normalizeRo(name).toLowerCase(),
    normCounty: normalizeRo(county).toLowerCase(),
  }));

  globalThis.__zoonaLocationsCache = indexed;
  return indexed;
}

function toPublicItem(loc: IndexedLocation): SearchLocationItem {
  return {
    name: loc.name,
    slug: loc.slug,
    county: loc.county,
    lat: loc.lat,
    lng: loc.lng,
    population: loc.population,
  };
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const rawQ = (searchParams.get('q') || '').trim();
  const rawLimit = Number(searchParams.get('limit') || (rawQ ? 20 : 15));
  const limit = Number.isFinite(rawLimit) ? Math.min(50, Math.max(1, Math.round(rawLimit))) : 20;

  const all = loadAllLocations();
  if (!rawQ) {
    return NextResponse.json({
      ok: true,
      items: all.slice(0, limit).map(toPublicItem),
    });
  }

  const normQ = normalizeRo(rawQ).toLowerCase();
  const tier1Exact: IndexedLocation[] = [];
  const tier2StartsWith: IndexedLocation[] = [];
  const tier3Includes: IndexedLocation[] = [];
  const tier4County: IndexedLocation[] = [];

  for (const loc of all) {
    if (loc.normName === normQ) {
      tier1Exact.push(loc);
    } else if (loc.normName.startsWith(normQ)) {
      tier2StartsWith.push(loc);
    } else if (loc.normName.includes(normQ)) {
      tier3Includes.push(loc);
    } else if (loc.normCounty.includes(normQ)) {
      tier4County.push(loc);
    }
  }

  // `rawLocations` is pre-sorted by population desc, name asc, so each tier preserves that order
  const merged = [...tier1Exact, ...tier2StartsWith, ...tier3Includes, ...tier4County]
    .slice(0, limit)
    .map(toPublicItem);

  return NextResponse.json({
    ok: true,
    items: merged,
  });
}
