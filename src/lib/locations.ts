export interface RomanianCity {
  name: string;
  slug: string;
  county: string;
  lat: number;
  lng: number;
  popular?: boolean;
}

export const ROMANIAN_CITIES: RomanianCity[] = [
  { name: 'București', slug: 'bucuresti', county: 'București', lat: 44.4268, lng: 26.1025, popular: true },
  { name: 'Cluj-Napoca', slug: 'cluj-napoca', county: 'Cluj', lat: 46.7712, lng: 23.6236, popular: true },
  { name: 'Timișoara', slug: 'timisoara', county: 'Timiș', lat: 45.7489, lng: 21.2087, popular: true },
  { name: 'Iași', slug: 'iasi', county: 'Iași', lat: 47.1585, lng: 27.6014, popular: true },
  { name: 'Constanța', slug: 'constanta', county: 'Constanța', lat: 44.1598, lng: 28.6348, popular: true },
  { name: 'Murfatlar', slug: 'murfatlar', county: 'Constanța', lat: 44.1736, lng: 28.4092 },
  { name: 'Năvodari', slug: 'navodari', county: 'Constanța', lat: 44.3219, lng: 28.6131 },
  { name: 'Mangalia', slug: 'mangalia', county: 'Constanța', lat: 43.8172, lng: 28.5828 },
  { name: 'Brașov', slug: 'brasov', county: 'Brașov', lat: 45.6427, lng: 25.5887, popular: true },
  { name: 'Craiova', slug: 'craiova', county: 'Dolj', lat: 44.3302, lng: 23.7949, popular: true },
  { name: 'Galați', slug: 'galati', county: 'Galați', lat: 45.4353, lng: 28.008 },
  { name: 'Ploiești', slug: 'ploiesti', county: 'Prahova', lat: 44.9367, lng: 26.0129, popular: true },
  { name: 'Oradea', slug: 'oradea', county: 'Bihor', lat: 47.0465, lng: 21.9189, popular: true },
  { name: 'Sibiu', slug: 'sibiu', county: 'Sibiu', lat: 45.7983, lng: 24.1256, popular: true },
  { name: 'Arad', slug: 'arad', county: 'Arad', lat: 46.1866, lng: 21.3123 },
  { name: 'Bacău', slug: 'bacau', county: 'Bacău', lat: 46.567, lng: 26.9146 },
  { name: 'Pitești', slug: 'pitesti', county: 'Argeș', lat: 44.8565, lng: 24.8692 },
  { name: 'Târgu Mureș', slug: 'targu-mures', county: 'Mureș', lat: 46.5386, lng: 24.5575 },
  { name: 'Baia Mare', slug: 'baia-mare', county: 'Maramureș', lat: 47.6567, lng: 23.585 },
  { name: 'Suceava', slug: 'suceava', county: 'Suceava', lat: 47.6635, lng: 26.2732 },
  { name: 'Florești', slug: 'floresti', county: 'Cluj', lat: 46.7469, lng: 23.4892 },
  { name: 'Voluntari', slug: 'voluntari', county: 'Ilfov', lat: 44.4926, lng: 26.1912 },
  { name: 'Otopeni', slug: 'otopeni', county: 'Ilfov', lat: 44.5494, lng: 26.0694 },
  { name: 'Dumbrăvița', slug: 'dumbravita', county: 'Timiș', lat: 45.7942, lng: 21.2408 },
];

export const ROMANIAN_COUNTIES: string[] = Array.from(
  new Set(ROMANIAN_CITIES.map((c) => c.county))
).sort((a, b) => a.localeCompare(b, 'ro'));

export const RADIUS_OPTIONS = [
  { value: 0, label: '0 km (doar oraș)' },
  { value: 10, label: '+10 km' },
  { value: 25, label: '+25 km' },
  { value: 50, label: '+50 km' },
  { value: 100, label: '+100 km' },
  { value: -1, label: 'Toată țara' },
];

export function findCityByNameOrSlug(query?: string | null): RomanianCity | undefined {
  if (!query) return undefined;
  const q = query.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return ROMANIAN_CITIES.find(
    (c) =>
      c.slug === q ||
      c.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') === q
  );
}

/**
 * Calcul distanță Haversine între două coordonate geografice (km).
 */
export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function findNearestCity(lat: number, lng: number): RomanianCity {
  let best = ROMANIAN_CITIES[0];
  let bestDist = Infinity;
  for (const city of ROMANIAN_CITIES) {
    const d = distanceKm(lat, lng, city.lat, city.lng);
    if (d < bestDist) {
      bestDist = d;
      best = city;
    }
  }
  return best;
}
