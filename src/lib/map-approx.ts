import { findLocality } from '@/lib/localities-server';
import { resolveCityCoords } from '@/lib/locations';

export interface ApproxPoint {
  lat: number;
  lng: number;
}

function hashId(id: string): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Deterministic offset of about 300–1500 m around the locality center. */
export function approximateListingPoint(
  listingId: string,
  city: string,
  county: string
): ApproxPoint {
  const locality = findLocality(city, county, true);
  const base = locality
    ? { lat: locality.lat, lng: locality.lng }
    : resolveCityCoords(county || '', city || '');

  const hash = hashId(listingId || city || 'zoona');
  const angle = ((hash % 3600) / 3600) * Math.PI * 2;
  const distanceM = 300 + ((hash >>> 12) % 1201);
  const dLat = (distanceM * Math.cos(angle)) / 111320;
  const cosLat = Math.cos((base.lat * Math.PI) / 180) || 1;
  const dLng = (distanceM * Math.sin(angle)) / (111320 * cosLat);
  return {
    lat: Math.round((base.lat + dLat) * 1e5) / 1e5,
    lng: Math.round((base.lng + dLng) * 1e5) / 1e5,
  };
}
