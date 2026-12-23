import fs from 'fs';
import path from 'path';
import { NextResponse } from 'next/server';
import { normalizeRo } from '@/lib/diacritics';
import { COUNTIES_AND_CITIES } from '@/lib/locations';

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

interface RawLocalitate {
  name: string;
  slug: string;
  lat: number;
  lng: number;
  population?: number;
}

declare global {
  var __zoonaLocationsCache: IndexedLocation[] | undefined;
}

function loadAllLocations(): IndexedLocation[] {
  if (globalThis.__zoonaLocationsCache) {
    return globalThis.__zoonaLocationsCache;
  }

  const dir = path.join(process.cwd(), 'public', 'data', 'localitati');
  const countyBySlug = new Map(COUNTIES_AND_CITIES.map((c) => [c.slug, c.county]));
  const indexed: IndexedLocation[] = [];

  try {
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
    for (const file of files) {
      const slug = file.replace(/\.json$/, '');
      const county = countyBySlug.get(slug) || slug;
      const normCounty = normalizeRo(county).toLowerCase();
      const raw = fs.readFileSync(path.join(dir, file), 'utf8');
      const entries = JSON.parse(raw) as RawLocalitate[];
      for (const entry of entries) {
        if (!entry?.name) continue;
        indexed.push({
          name: entry.name,
          slug: entry.slug,
          county,
          lat: Number(entry.lat) || 0,
          lng: Number(entry.lng) || 0,
          population: Number(entry.population) || 0,
          normName: normalizeRo(entry.name).toLowerCase(),
          normCounty,
        });
      }
    }
  } catch {
    // Fallback to core cities if static JSON dir is unavailable
    for (const group of COUNTIES_AND_CITIES) {
      const normCounty = normalizeRo(group.county).toLowerCase();
      for (const city of group.cities) {
        indexed.push({
          name: city.name,
          slug: city.slug,
          county: group.county,
          lat: city.lat,
          lng: city.lng,
          population: city.popular ? 100000 : 10000,
          normName: normalizeRo(city.name).toLowerCase(),
          normCounty,
        });
      }
    }
  }

  indexed.sort((a, b) => b.population - a.population || a.name.localeCompare(b.name, 'ro'));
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

  // Since `all` is already sorted by population desc, name asc, each tier preserves that order
  const merged = [...tier1Exact, ...tier2StartsWith, ...tier3Includes, ...tier4County]
    .slice(0, limit)
    .map(toPublicItem);

  return NextResponse.json({
    ok: true,
    items: merged,
  });
}
