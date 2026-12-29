import { normalizeRo, slugifyRo } from './diacritics';

export interface RomanianCity {
  name: string;
  slug: string;
  county: string;
  lat: number;
  lng: number;
  popular?: boolean;
}

export interface CountyEntry {
  county: string;
  slug: string;
  cities: RomanianCity[];
}

function city(
  name: string,
  county: string,
  lat: number,
  lng: number,
  popular = false
): RomanianCity {
  return {
    name,
    slug: slugifyRo(name),
    county,
    lat,
    lng,
    popular,
  };
}

export const COUNTIES_AND_CITIES: CountyEntry[] = [
  {
    county: 'București',
    slug: 'bucuresti',
    cities: [
      city('Sector 1', 'București', 44.4765, 26.0772, true),
      city('Sector 2', 'București', 44.4525, 26.1342, true),
      city('Sector 3', 'București', 44.4222, 26.1536, true),
      city('Sector 4', 'București', 44.3915, 26.1128, true),
      city('Sector 5', 'București', 44.4071, 26.0668, true),
      city('Sector 6', 'București', 44.4352, 26.0289, true),
      city('Toate sectoarele (București)', 'București', 44.4268, 26.1025, true),
    ],
  },
  {
    county: 'Alba',
    slug: 'alba',
    cities: [
      city('Alba Iulia', 'Alba', 46.0733, 23.5805, true),
      city('Sebeș', 'Alba', 45.9592, 23.5703),
      city('Aiud', 'Alba', 46.3106, 23.7203),
      city('Blaj', 'Alba', 46.1753, 23.9144),
      city('Cugir', 'Alba', 45.8436, 23.3636),
    ],
  },
  {
    county: 'Arad',
    slug: 'arad',
    cities: [
      city('Arad', 'Arad', 46.1866, 21.3123, true),
      city('Vladimirescu', 'Arad', 46.1667, 21.4000),
      city('Pecica', 'Arad', 46.1694, 21.0692),
      city('Ineu', 'Arad', 46.4258, 21.8369),
      city('Lipova', 'Arad', 46.0919, 21.6939),
    ],
  },
  {
    county: 'Argeș',
    slug: 'arges',
    cities: [
      city('Pitești', 'Argeș', 44.8565, 24.8692, true),
      city('Mioveni', 'Argeș', 44.9569, 24.9403),
      city('Câmpulung', 'Argeș', 45.2681, 25.0464),
      city('Curtea de Argeș', 'Argeș', 45.1408, 24.6792),
      city('Ștefănești', 'Argeș', 44.8667, 24.9333),
    ],
  },
  {
    county: 'Bacău',
    slug: 'bacau',
    cities: [
      city('Bacău', 'Bacău', 46.5670, 26.9146, true),
      city('Onești', 'Bacău', 46.2500, 26.7667),
      city('Moinești', 'Bacău', 46.4694, 26.4875),
      city('Comănești', 'Bacău', 46.4167, 26.4333),
      city('Buhuși', 'Bacău', 46.7167, 26.7000),
    ],
  },
  {
    county: 'Bihor',
    slug: 'bihor',
    cities: [
      city('Oradea', 'Bihor', 47.0465, 21.9189, true),
      city('Sânmartin', 'Bihor', 47.0056, 21.9775),
      city('Salonta', 'Bihor', 46.8000, 21.6500),
      city('Marghita', 'Bihor', 47.3472, 22.3333),
      city('Beiuș', 'Bihor', 46.6667, 22.3500),
    ],
  },
  {
    county: 'Bistrița-Năsăud',
    slug: 'bistrita-nasaud',
    cities: [
      city('Bistrița', 'Bistrița-Năsăud', 47.1332, 24.5001, true),
      city('Năsăud', 'Bistrița-Năsăud', 47.2833, 24.4000),
      city('Beclean', 'Bistrița-Năsăud', 47.1800, 24.1800),
      city('Sângeorz-Băi', 'Bistrița-Năsăud', 47.3700, 24.6800),
    ],
  },
  {
    county: 'Botoșani',
    slug: 'botosani',
    cities: [
      city('Botoșani', 'Botoșani', 47.7486, 26.6694, true),
      city('Dorohoi', 'Botoșani', 47.9597, 26.3997),
      city('Darabani', 'Botoșani', 48.1864, 26.5892),
    ],
  },
  {
    county: 'Brașov',
    slug: 'brasov',
    cities: [
      city('Brașov', 'Brașov', 45.6427, 25.5887, true),
      city('Săcele', 'Brașov', 45.6175, 25.6881),
      city('Făgăraș', 'Brașov', 45.8428, 24.9742),
      city('Zărnești', 'Brașov', 45.5625, 25.3208),
      city('Codlea', 'Brașov', 45.6975, 25.4481),
      city('Râșnov', 'Brașov', 45.5931, 25.4603),
      city('Sânpetru', 'Brașov', 45.7069, 25.6356),
    ],
  },
  {
    county: 'Brăila',
    slug: 'braila',
    cities: [
      city('Brăila', 'Brăila', 45.2692, 27.9575, true),
      city('Ianca', 'Brăila', 45.1342, 27.4750),
      city('Însurăței', 'Brăila', 44.9200, 27.6000),
    ],
  },
  {
    county: 'Buzău',
    slug: 'buzau',
    cities: [
      city('Buzău', 'Buzău', 45.1517, 26.8172, true),
      city('Râmnicu Sărat', 'Buzău', 45.3800, 27.0444),
      city('Nehoiu', 'Buzău', 45.4250, 26.2986),
    ],
  },
  {
    county: 'Caraș-Severin',
    slug: 'caras-severin',
    cities: [
      city('Reșița', 'Caraș-Severin', 45.3008, 21.8892, true),
      city('Caransebeș', 'Caraș-Severin', 45.4214, 22.2219),
      city('Oravița', 'Caraș-Severin', 45.0394, 21.6881),
      city('Bocșa', 'Caraș-Severin', 45.3747, 21.7106),
    ],
  },
  {
    county: 'Călărași',
    slug: 'calarasi',
    cities: [
      city('Călărași', 'Călărași', 44.2058, 27.3336, true),
      city('Oltenița', 'Călărași', 44.0861, 26.6367),
      city('Budești', 'Călărași', 44.2333, 26.4500),
    ],
  },
  {
    county: 'Cluj',
    slug: 'cluj',
    cities: [
      city('Cluj-Napoca', 'Cluj', 46.7712, 23.6236, true),
      city('Florești', 'Cluj', 46.7469, 23.4892, true),
      city('Turda', 'Cluj', 46.5667, 23.7833),
      city('Dej', 'Cluj', 47.1419, 23.8753),
      city('Câmpia Turzii', 'Cluj', 46.5444, 23.8794),
      city('Gherla', 'Cluj', 47.0206, 23.9036),
      city('Apahida', 'Cluj', 46.8053, 23.7497),
      city('Baciu', 'Cluj', 46.7928, 23.5247),
    ],
  },
  {
    county: 'Constanța',
    slug: 'constanta',
    cities: [
      city('Constanța', 'Constanța', 44.1598, 28.6348, true),
      city('Năvodari', 'Constanța', 44.3219, 28.6131, true),
      city('Mangalia', 'Constanța', 43.8172, 28.5828),
      city('Medgidia', 'Constanța', 44.2503, 28.2614),
      city('Murfatlar', 'Constanța', 44.1736, 28.4092),
      city('Ovidiu', 'Constanța', 44.2603, 28.5597),
      city('Eforie', 'Constanța', 44.0667, 28.6333),
      city('Cernavodă', 'Constanța', 44.3381, 28.0336),
    ],
  },
  {
    county: 'Covasna',
    slug: 'covasna',
    cities: [
      city('Sfântu Gheorghe', 'Covasna', 45.8667, 25.7833, true),
      city('Târgu Secuiesc', 'Covasna', 46.0000, 26.1333),
      city('Covasna', 'Covasna', 45.8500, 26.1833),
    ],
  },
  {
    county: 'Dâmbovița',
    slug: 'dambovita',
    cities: [
      city('Târgoviște', 'Dâmbovița', 44.9253, 25.4567, true),
      city('Moreni', 'Dâmbovița', 44.9869, 25.6439),
      city('Pucioasa', 'Dâmbovița', 45.0742, 25.4342),
      city('Găești', 'Dâmbovița', 44.7167, 25.3167),
    ],
  },
  {
    county: 'Dolj',
    slug: 'dolj',
    cities: [
      city('Craiova', 'Dolj', 44.3302, 23.7949, true),
      city('Băilești', 'Dolj', 44.0278, 23.3472),
      city('Calafat', 'Dolj', 43.9903, 22.9333),
      city('Filiași', 'Dolj', 44.5500, 23.5167),
    ],
  },
  {
    county: 'Galați',
    slug: 'galati',
    cities: [
      city('Galați', 'Galați', 45.4353, 28.0080, true),
      city('Tecuci', 'Galați', 45.8467, 27.4278),
      city('Târgu Bujor', 'Galați', 45.8700, 27.9000),
    ],
  },
  {
    county: 'Giurgiu',
    slug: 'giurgiu',
    cities: [
      city('Giurgiu', 'Giurgiu', 43.9037, 25.9699, true),
      city('Bolintin-Vale', 'Giurgiu', 44.4472, 25.7572),
      city('Mihăilești', 'Giurgiu', 44.3247, 25.9072),
    ],
  },
  {
    county: 'Gorj',
    slug: 'gorj',
    cities: [
      city('Târgu Jiu', 'Gorj', 45.0378, 23.2747, true),
      city('Motru', 'Gorj', 44.8036, 22.9708),
      city('Rovinari', 'Gorj', 44.9108, 23.1628),
    ],
  },
  {
    county: 'Harghita',
    slug: 'harghita',
    cities: [
      city('Miercurea Ciuc', 'Harghita', 46.3611, 25.8022, true),
      city('Odorheiu Secuiesc', 'Harghita', 46.3000, 25.3000),
      city('Gheorgheni', 'Harghita', 46.7222, 25.5958),
      city('Toplița', 'Harghita', 46.9236, 25.3458),
    ],
  },
  {
    county: 'Hunedoara',
    slug: 'hunedoara',
    cities: [
      city('Deva', 'Hunedoara', 45.8833, 22.9000, true),
      city('Hunedoara', 'Hunedoara', 45.7500, 22.9000),
      city('Petroșani', 'Hunedoara', 45.4122, 23.3733),
      city('Orăștie', 'Hunedoara', 45.8403, 23.1986),
    ],
  },
  {
    county: 'Ialomița',
    slug: 'ialomita',
    cities: [
      city('Slobozia', 'Ialomița', 44.5639, 27.3661, true),
      city('Fetești', 'Ialomița', 44.3833, 27.8333),
      city('Urziceni', 'Ialomița', 44.7181, 26.6453),
    ],
  },
  {
    county: 'Iași',
    slug: 'iasi',
    cities: [
      city('Iași', 'Iași', 47.1585, 27.6014, true),
      city('Miroslava', 'Iași', 47.1456, 27.5239),
      city('Valea Lupului', 'Iași', 47.1753, 27.5036),
      city('Pașcani', 'Iași', 47.2500, 26.7333),
      city('Hârlău', 'Iași', 47.4278, 26.9000),
    ],
  },
  {
    county: 'Ilfov',
    slug: 'ilfov',
    cities: [
      city('Voluntari', 'Ilfov', 44.4926, 26.1912, true),
      city('Popești-Leordeni', 'Ilfov', 44.3814, 26.1669, true),
      city('Chiajna', 'Ilfov', 44.4567, 25.9739, true),
      city('Bragadiru', 'Ilfov', 44.3694, 25.9756, true),
      city('Otopeni', 'Ilfov', 44.5494, 26.0694, true),
      city('Pantelimon', 'Ilfov', 44.4517, 26.2039),
      city('Buftea', 'Ilfov', 44.5656, 25.9436),
      city('Măgurele', 'Ilfov', 44.3489, 26.0289),
      city('Corbeanca', 'Ilfov', 44.5881, 26.0381),
    ],
  },
  {
    county: 'Maramureș',
    slug: 'maramures',
    cities: [
      city('Baia Mare', 'Maramureș', 47.6567, 23.5850, true),
      city('Sighetu Marmației', 'Maramureș', 47.9286, 23.8861),
      city('Borșa', 'Maramureș', 47.6553, 24.6631),
      city('Vișeu de Sus', 'Maramureș', 47.7111, 24.4278),
    ],
  },
  {
    county: 'Mehedinți',
    slug: 'mehedinti',
    cities: [
      city('Drobeta-Turnu Severin', 'Mehedinți', 44.6369, 22.6597, true),
      city('Orșova', 'Mehedinți', 44.7253, 22.3961),
      city('Strehaia', 'Mehedinți', 44.6222, 23.1972),
    ],
  },
  {
    county: 'Mureș',
    slug: 'mures',
    cities: [
      city('Târgu Mureș', 'Mureș', 46.5386, 24.5575, true),
      city('Reghin', 'Mureș', 46.7758, 24.7083),
      city('Sighișoara', 'Mureș', 46.2197, 24.7964),
      city('Târnăveni', 'Mureș', 46.3297, 24.2700),
    ],
  },
  {
    county: 'Neamț',
    slug: 'neamt',
    cities: [
      city('Piatra Neamț', 'Neamț', 46.9275, 26.3708, true),
      city('Roman', 'Neamț', 46.9300, 26.9300),
      city('Târgu Neamț', 'Neamț', 47.2025, 26.3586),
    ],
  },
  {
    county: 'Olt',
    slug: 'olt',
    cities: [
      city('Slatina', 'Olt', 44.4333, 24.3667, true),
      city('Caracal', 'Olt', 44.1125, 24.3472),
      city('Balș', 'Olt', 44.3500, 24.1000),
    ],
  },
  {
    county: 'Prahova',
    slug: 'prahova',
    cities: [
      city('Ploiești', 'Prahova', 44.9367, 26.0129, true),
      city('Câmpina', 'Prahova', 45.1306, 25.7381),
      city('Sinaia', 'Prahova', 45.3500, 25.5500),
      city('Băicoi', 'Prahova', 45.0453, 25.8658),
      city('Breaza', 'Prahova', 45.1872, 25.6622),
    ],
  },
  {
    county: 'Satu Mare',
    slug: 'satu-mare',
    cities: [
      city('Satu Mare', 'Satu Mare', 47.7928, 22.8858, true),
      city('Carei', 'Satu Mare', 47.6833, 22.4667),
      city('Negrești-Oaș', 'Satu Mare', 47.8694, 23.4242),
    ],
  },
  {
    county: 'Sălaj',
    slug: 'salaj',
    cities: [
      city('Zalău', 'Sălaj', 47.1856, 23.0581, true),
      city('Șimleu Silvaniei', 'Sălaj', 47.2306, 22.8000),
      city('Jibou', 'Sălaj', 47.2583, 23.2583),
    ],
  },
  {
    county: 'Sibiu',
    slug: 'sibiu',
    cities: [
      city('Sibiu', 'Sibiu', 45.7983, 24.1256, true),
      city('Șelimbăr', 'Sibiu', 45.7711, 24.1886),
      city('Mediaș', 'Sibiu', 46.1667, 24.3500),
      city('Cisnădie', 'Sibiu', 45.7128, 24.1511),
      city('Avrig', 'Sibiu', 45.7281, 24.3747),
    ],
  },
  {
    county: 'Suceava',
    slug: 'suceava',
    cities: [
      city('Suceava', 'Suceava', 47.6635, 26.2732, true),
      city('Fălticeni', 'Suceava', 47.4625, 26.3000),
      city('Rădăuți', 'Suceava', 47.8425, 25.9192),
      city('Câmpulung Moldovenesc', 'Suceava', 47.5308, 25.5514),
      city('Vatra Dornei', 'Suceava', 47.3458, 25.3589),
    ],
  },
  {
    county: 'Teleorman',
    slug: 'teleorman',
    cities: [
      city('Alexandria', 'Teleorman', 43.9686, 25.3333, true),
      city('Roșiorii de Vede', 'Teleorman', 44.1114, 24.9942),
      city('Turnu Măgurele', 'Teleorman', 43.7500, 24.8667),
    ],
  },
  {
    county: 'Timiș',
    slug: 'timis',
    cities: [
      city('Timișoara', 'Timiș', 45.7489, 21.2087, true),
      city('Dumbrăvița', 'Timiș', 45.7942, 21.2408, true),
      city('Giroc', 'Timiș', 45.6986, 21.2392, true),
      city('Lugoj', 'Timiș', 45.6886, 21.9031),
      city('Sânnicolau Mare', 'Timiș', 46.0719, 20.6294),
      city('Moșnița Nouă', 'Timiș', 45.7161, 21.3264),
    ],
  },
  {
    county: 'Tulcea',
    slug: 'tulcea',
    cities: [
      city('Tulcea', 'Tulcea', 45.1789, 28.8053, true),
      city('Măcin', 'Tulcea', 45.2456, 28.1231),
      city('Babadag', 'Tulcea', 44.8933, 28.7119),
    ],
  },
  {
    county: 'Vaslui',
    slug: 'vaslui',
    cities: [
      city('Vaslui', 'Vaslui', 46.6383, 27.7292, true),
      city('Bârlad', 'Vaslui', 46.2333, 27.6667),
      city('Huși', 'Vaslui', 46.6742, 28.0597),
    ],
  },
  {
    county: 'Vâlcea',
    slug: 'valcea',
    cities: [
      city('Râmnicu Vâlcea', 'Vâlcea', 45.1000, 24.3667, true),
      city('Drăgășani', 'Vâlcea', 44.6611, 24.2606),
      city('Călimănești', 'Vâlcea', 45.2394, 24.3433),
    ],
  },
  {
    county: 'Vrancea',
    slug: 'vrancea',
    cities: [
      city('Focșani', 'Vrancea', 45.6967, 27.1858, true),
      city('Adjud', 'Vrancea', 46.1000, 27.1833),
      city('Odobești', 'Vrancea', 45.7667, 27.0667),
    ],
  },
];

export const ROMANIAN_COUNTIES: string[] = COUNTIES_AND_CITIES.map((e) => e.county);

export const ROMANIAN_CITIES: RomanianCity[] = COUNTIES_AND_CITIES.flatMap((e) => e.cities);

export const RADIUS_OPTIONS = [
  { value: 0, label: '0 km (doar oraș)' },
  { value: 10, label: '+10 km' },
  { value: 25, label: '+25 km' },
  { value: 50, label: '+50 km' },
  { value: 100, label: '+100 km' },
  { value: -1, label: 'Toată țara' },
];

interface CountyLocalityJsonItem {
  name: string;
  slug: string;
  lat: number;
  lng: number;
  population?: number;
}

const countyCitiesCache = new Map<string, RomanianCity[]>();
const countyFetchInFlight = new Map<string, Promise<RomanianCity[]>>();
const dynamicCityCoordIndex = new Map<string, { lat: number; lng: number }>();

export function getCountySlug(countyQuery?: string | null): string | undefined {
  if (!countyQuery) return undefined;
  const q = normalizeRo(countyQuery);
  return COUNTIES_AND_CITIES.find(
    (e) => e.slug === q || normalizeRo(e.county) === q
  )?.slug;
}

export function getCitiesByCounty(countyQuery?: string | null): RomanianCity[] {
  if (!countyQuery) return [];
  const q = normalizeRo(countyQuery);
  const entry = COUNTIES_AND_CITIES.find(
    (e) => e.slug === q || normalizeRo(e.county) === q
  );
  if (!entry) return [];
  return countyCitiesCache.get(entry.slug) || entry.cities;
}

export async function loadCitiesForCounty(countyQuery?: string | null): Promise<RomanianCity[]> {
  if (!countyQuery) return [];
  const q = normalizeRo(countyQuery);
  const entry = COUNTIES_AND_CITIES.find(
    (e) => e.slug === q || normalizeRo(e.county) === q
  );
  if (!entry) return [];

  const cached = countyCitiesCache.get(entry.slug);
  if (cached) return cached;

  if (typeof window === 'undefined') {
    return entry.cities;
  }

  const inFlight = countyFetchInFlight.get(entry.slug);
  if (inFlight) return inFlight;

  const promise = fetch(`/data/localitati/${entry.slug}.json`)
    .then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const raw = (await res.json()) as CountyLocalityJsonItem[];
      if (!Array.isArray(raw) || raw.length === 0) return entry.cities;
      const mapped: RomanianCity[] = raw.map((item) => {
        const cityObj: RomanianCity = {
          name: item.name,
          slug: item.slug,
          county: entry.county,
          lat: item.lat,
          lng: item.lng,
          popular: (item.population ?? 0) >= 15000,
        };
        dynamicCityCoordIndex.set(`${entry.slug}::${item.slug}`, {
          lat: item.lat,
          lng: item.lng,
        });
        if (!dynamicCityCoordIndex.has(item.slug)) {
          dynamicCityCoordIndex.set(item.slug, { lat: item.lat, lng: item.lng });
        }
        return cityObj;
      });
      countyCitiesCache.set(entry.slug, mapped);
      return mapped;
    })
    .catch(() => entry.cities)
    .finally(() => {
      countyFetchInFlight.delete(entry.slug);
    });

  countyFetchInFlight.set(entry.slug, promise);
  return promise;
}

export function findCountyByNameOrSlug(query?: string | null): string | undefined {
  if (!query) return undefined;
  const q = normalizeRo(query);
  return COUNTIES_AND_CITIES.find(
    (e) => e.slug === q || normalizeRo(e.county) === q
  )?.county;
}

/** Maps ANAF / legacy county spellings (e.g. CONSTANTA, JUD. CONSTANTA) to the canonical name. */
export function normalizeRomanianCounty(value?: string | null): string {
  if (!value || typeof value !== 'string') return '';
  const q = normalizeRo(value)
    .replace(/[.,;]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(judetul|judet|jud|municipiul|municipiu|mun)\s+/, '')
    .trim();
  return (
    COUNTIES_AND_CITIES.find(
      (e) => e.slug === q || normalizeRo(e.county) === q || e.slug === slugifyRo(q)
    )?.county || ''
  );
}

export function countyFromRomanianAddress(address?: string | null): string {
  if (!address) return '';
  for (const part of address.split(',')) {
    const direct = normalizeRomanianCounty(part);
    if (direct) return direct;
  }
  const normalized = normalizeRo(address);
  if (/\bbucuresti\b/.test(normalized)) return 'București';
  return '';
}

export function findCityByNameOrSlug(query?: string | null): RomanianCity | undefined {
  if (!query) return undefined;
  const q = normalizeRo(query);
  const exact = ROMANIAN_CITIES.find(
    (c) => c.slug === q || normalizeRo(c.name) === q
  );
  if (exact) return exact;

  for (const list of countyCitiesCache.values()) {
    const cachedMatch = list.find((c) => c.slug === q || normalizeRo(c.name) === q);
    if (cachedMatch) return cachedMatch;
  }

  // Fallback: if someone passes "București", match Bucharest center
  if (q === 'bucuresti') {
    return ROMANIAN_CITIES.find((c) => c.name === 'Toate sectoarele (București)');
  }
  return undefined;
}

export function resolveCityCoords(
  countyName: string,
  cityName: string
): { lat: number; lng: number } {
  const citiesInCounty = getCitiesByCounty(countyName);
  const q = normalizeRo(cityName);
  const citySlug = slugifyRo(cityName);
  const countySlug = getCountySlug(countyName);

  if (countySlug && citySlug) {
    const exactDynamic = dynamicCityCoordIndex.get(`${countySlug}::${citySlug}`);
    if (exactDynamic) return exactDynamic;
  }

  const matched =
    citiesInCounty.find((c) => normalizeRo(c.name) === q || c.slug === q) ||
    findCityByNameOrSlug(cityName) ||
    (citySlug ? dynamicCityCoordIndex.get(citySlug) : undefined) ||
    citiesInCounty[0] ||
    ROMANIAN_CITIES[0];
  return { lat: matched.lat, lng: matched.lng };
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
  for (const c of ROMANIAN_CITIES) {
    const d = distanceKm(lat, lng, c.lat, c.lng);
    if (d < bestDist) {
      bestDist = d;
      best = c;
    }
  }
  return best;
}
