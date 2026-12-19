import type { Category } from './types';

export const CATEGORIES: Category[] = [
  {
    id: 'cat-auto',
    parent_id: null,
    slug: 'auto-moto',
    name: 'Auto & Moto',
    shortName: 'Auto & Moto',
    icon: 'Car',
    description: 'Mașini rulate, motociclete și vehicule din zona ta, cu predare și probă personală.',
    subcategories: [
      { slug: 'autoturisme', name: 'Autoturisme' },
      { slug: 'motociclete', name: 'Motociclete & Scutere' },
      { slug: 'autoutilitare', name: 'Autoutilitare' },
    ],
    attributes_schema: [
      { key: 'brand', label: 'Marcă', type: 'select', options: ['Volkswagen', 'Dacia', 'Seat', 'Skoda', 'BMW', 'Audi', 'Renault', 'Toyota', 'Ford'], required: true },
      { key: 'model', label: 'Model', type: 'text', placeholder: 'ex. Golf, Duster, Arona', required: true },
      { key: 'year', label: 'An fabricație', type: 'number', required: true, placeholder: '2018' },
      { key: 'km', label: 'Kilometraj', type: 'number', unit: 'km', required: true, placeholder: '125000' },
      { key: 'fuel', label: 'Combustibil', type: 'select', options: ['Benzină', 'Diesel', 'Hibrid', 'Electric', 'GPL'], required: true },
      { key: 'gearbox', label: 'Cutie de viteze', type: 'select', options: ['Manuală', 'Automată'], required: true },
      { key: 'engine_cc', label: 'Capacitate cilindrică', type: 'number', unit: 'cm³', placeholder: '1598' },
      { key: 'power_hp', label: 'Putere', type: 'number', unit: 'CP', placeholder: '115' },
    ],
  },
  {
    id: 'cat-imobiliare',
    parent_id: null,
    slug: 'imobiliare',
    name: 'Imobiliare',
    shortName: 'Imobiliare',
    icon: 'Home',
    description: 'Apartamente, garsoniere, case și terenuri direct de la proprietari sau agenții locale.',
    subcategories: [
      { slug: 'apartamente-vanzare', name: 'Apartamente vânzare' },
      { slug: 'apartamente-chirie', name: 'Apartamente chirie' },
      { slug: 'case-terenuri', name: 'Case & Terenuri' },
    ],
    attributes_schema: [
      { key: 'transaction', label: 'Tip tranzacție', type: 'select', options: ['Vânzare', 'Închiriere'], required: true },
      { key: 'rooms', label: 'Număr camere', type: 'select', options: ['Garsonieră', '2 camere', '3 camere', '4+ camere'], required: true },
      { key: 'surface_sqm', label: 'Suprafață utilă', type: 'number', unit: 'm²', required: true, placeholder: '56' },
      { key: 'floor', label: 'Etaj', type: 'text', placeholder: 'ex. 3 / 8' },
      { key: 'year_built', label: 'An construcție', type: 'number', placeholder: '2019' },
      { key: 'compartment', label: 'Compartimentare', type: 'select', options: ['Decomandat', 'Semidecomandat', 'Nedecomandat'] },
    ],
  },
  {
    id: 'cat-electronice',
    parent_id: null,
    slug: 'electronice-telefoane',
    name: 'Electronice & Telefoane',
    shortName: 'Electronice',
    icon: 'Smartphone',
    description: 'Telefoane, laptopuri, tablete, console și accesorii testate local.',
    subcategories: [
      { slug: 'telefoane', name: 'Telefoane' },
      { slug: 'laptopuri', name: 'Laptopuri' },
      { slug: 'console-gaming', name: 'Console & Gaming' },
      { slug: 'accesorii-telefoane', name: 'Huse & Accesorii' },
    ],
    attributes_schema: [
      { key: 'brand', label: 'Brand', type: 'select', options: ['Apple', 'Samsung', 'Xiaomi', 'Sony', 'Microsoft', 'Lenovo', 'Dell', 'Asus', 'Huawei'], required: true },
      { key: 'model', label: 'Model', type: 'text', placeholder: 'ex. iPhone 14 Pro, MacBook Air', required: true },
      { key: 'storage', label: 'Stocare', type: 'select', options: ['64 GB', '128 GB', '256 GB', '512 GB', '1 TB'] },
      { key: 'battery_health', label: 'Sănătate baterie', type: 'number', unit: '%', placeholder: '92' },
      { key: 'color', label: 'Culoare', type: 'text', placeholder: 'ex. Negru spațial, Albastru' },
      { key: 'warranty', label: 'Garanție', type: 'select', options: ['Da, valabilă', 'Expirată', 'Fără garanție'] },
      { key: 'unlocked', label: 'Liber de rețea', type: 'select', options: ['Da', 'Nu'] },
    ],
  },
  {
    id: 'cat-casa',
    parent_id: null,
    slug: 'casa-gradina',
    name: 'Casă & Grădină',
    shortName: 'Casă & Grădină',
    icon: 'Sofa',
    description: 'Mobilier, electrocasnice, decorațiuni și unelte pentru casa și grădina ta.',
    subcategories: [
      { slug: 'mobilier', name: 'Mobilier' },
      { slug: 'electrocasnice', name: 'Electrocasnice' },
      { slug: 'gradina', name: 'Grădină & Terasă' },
    ],
    attributes_schema: [
      { key: 'material', label: 'Material / Finisaj', type: 'text', placeholder: 'ex. Catifea, Lemn masiv, Inox' },
      { key: 'dimensions', label: 'Dimensiuni', type: 'text', placeholder: 'ex. 220 x 90 cm' },
      { key: 'brand', label: 'Brand', type: 'text', placeholder: 'ex. IKEA, DeLonghi, Bosch' },
    ],
  },
  {
    id: 'cat-moda',
    parent_id: null,
    slug: 'moda-frumusete',
    name: 'Modă & Frumusețe',
    shortName: 'Modă',
    icon: 'Shirt',
    description: 'Îmbrăcăminte, încălțăminte, genți și ceasuri pentru femei și bărbați.',
    subcategories: [
      { slug: 'imbracaminte', name: 'Îmbrăcăminte' },
      { slug: 'incaltaminte', name: 'Încălțăminte' },
      { slug: 'ceasuri-bijuterii', name: 'Ceasuri & Bijuterii' },
    ],
    attributes_schema: [
      { key: 'brand', label: 'Brand', type: 'text', placeholder: 'ex. Nike, Zara, Massimo Dutti' },
      { key: 'size', label: 'Mărime', type: 'text', placeholder: 'ex. M, L, 42' },
      { key: 'color', label: 'Culoare', type: 'text', placeholder: 'ex. Negru, Bej' },
    ],
  },
  {
    id: 'cat-piese',
    parent_id: null,
    slug: 'piese-accesorii',
    name: 'Piese & Accesorii',
    shortName: 'Piese & Accesorii',
    icon: 'Wrench',
    description: 'Jante, anvelope, piese auto și accesorii dedicate.',
    subcategories: [
      { slug: 'jante-anvelope', name: 'Jante & Anvelope' },
      { slug: 'piese-auto', name: 'Piese auto' },
      { slug: 'accesorii-auto', name: 'Accesorii auto' },
    ],
    attributes_schema: [
      { key: 'compatibility', label: 'Compatibilitate', type: 'text', placeholder: 'ex. VW / Skoda / Audi 5x112' },
      { key: 'size_inch', label: 'Dimensiune', type: 'text', placeholder: 'ex. R17, 225/45 R17' },
      { key: 'brand', label: 'Producător', type: 'text', placeholder: 'ex. Bosch, Michelin, OEM' },
    ],
  },
  {
    id: 'cat-munca',
    parent_id: null,
    slug: 'locuri-de-munca',
    name: 'Locuri de muncă',
    shortName: 'Joburi',
    icon: 'Briefcase',
    description: 'Oferte de angajare locale, full-time, part-time sau remote.',
    subcategories: [
      { slug: 'full-time', name: 'Full-time' },
      { slug: 'part-time', name: 'Part-time' },
      { slug: 'remote', name: 'Remote' },
    ],
    attributes_schema: [
      { key: 'job_type', label: 'Program', type: 'select', options: ['Full-time', 'Part-time', 'Sezonier', 'Freelance'] },
      { key: 'experience', label: 'Experiență', type: 'select', options: ['Fără experiență', '1-2 ani', '3+ ani'] },
      { key: 'work_mode', label: 'Mod lucru', type: 'select', options: ['La sediu', 'Hibrid', 'Remote'] },
    ],
  },
  {
    id: 'cat-mama-copil',
    parent_id: null,
    slug: 'mama-copil',
    name: 'Mamă & Copil',
    shortName: 'Mamă & Copil',
    icon: 'Baby',
    description: 'Cărucioare, pătuțuri, jucării și hăinuțe bine îngrijite.',
    subcategories: [
      { slug: 'carucioare', name: 'Cărucioare & Scaune auto' },
      { slug: 'jucarii', name: 'Jucării' },
      { slug: 'hainute', name: 'Hăinuțe copii' },
    ],
    attributes_schema: [
      { key: 'age_group', label: 'Vârstă recomandată', type: 'select', options: ['0-6 luni', '6-18 luni', '1-3 ani', '3-6 ani', '6+ ani'] },
      { key: 'brand', label: 'Brand', type: 'text', placeholder: 'ex. Cybex, Stokke, LEGO' },
    ],
  },
  {
    id: 'cat-sport',
    parent_id: null,
    slug: 'sport-timp-liber',
    name: 'Sport & Timp liber',
    shortName: 'Sport & Timp liber',
    icon: 'Bike',
    description: 'Biciclete, echipament fitness, camping, drumeții și instrumente muzicale.',
    subcategories: [
      { slug: 'biciclete', name: 'Biciclete & Trotinete' },
      { slug: 'fitness', name: 'Fitness' },
      { slug: 'camping', name: 'Camping & Drumeții' },
    ],
    attributes_schema: [
      { key: 'brand', label: 'Brand', type: 'text', placeholder: 'ex. Scott, Cube, Decathlon' },
      { key: 'frame_size', label: 'Mărime cadru / echipament', type: 'text', placeholder: 'ex. M (29")' },
    ],
  },
  {
    id: 'cat-servicii',
    parent_id: null,
    slug: 'servicii',
    name: 'Servicii',
    shortName: 'Servicii',
    icon: 'Sparkles',
    description: 'Meseriași, reparații, curățenie, meditații și servicii locale de încredere.',
    subcategories: [
      { slug: 'reparatii', name: 'Reparații & Instalații' },
      { slug: 'meditatii', name: 'Meditații & Cursuri' },
      { slug: 'curatenie', name: 'Curățenie' },
    ],
    attributes_schema: [
      { key: 'availability', label: 'Program', type: 'text', placeholder: 'ex. Luni–Sâmbătă, 09:00–19:00' },
      { key: 'invoice', label: 'Emite factură', type: 'select', options: ['Da', 'Nu'] },
    ],
  },
  {
    id: 'cat-animale',
    parent_id: null,
    slug: 'animale',
    name: 'Animale',
    shortName: 'Animale',
    icon: 'PawPrint',
    description: 'Accesorii pentru animale de companie și adopții responsabile.',
    subcategories: [
      { slug: 'adoptii', name: 'Adopții responsabile' },
      { slug: 'accesorii-animale', name: 'Hrană & Accesorii' },
    ],
    attributes_schema: [
      { key: 'species', label: 'Specie', type: 'select', options: ['Câine', 'Pisică', 'Pasăre', 'Acvariu', 'Altul'] },
      { key: 'type', label: 'Tip anunț', type: 'select', options: ['Adopție', 'Accesoriu / Hrană'] },
    ],
  },
  {
    id: 'cat-agro',
    parent_id: null,
    slug: 'agro-industrie',
    name: 'Agro & Industrie',
    shortName: 'Agro & Industrie',
    icon: 'Tractor',
    description: 'Utilaje agricole, echipamente industriale, scule și materiale de construcții.',
    subcategories: [
      { slug: 'utilaje', name: 'Utilaje agricole' },
      { slug: 'scule', name: 'Scule & Unelte' },
    ],
    attributes_schema: [
      { key: 'brand', label: 'Brand', type: 'text', placeholder: 'ex. Makita, Stihl, Bosch Pro' },
      { key: 'power_source', label: 'Alimentare', type: 'select', options: ['Acumulator', 'Electric 220V', 'Benzină', 'Diesel', 'Manual'] },
    ],
  },
];

export function getCategoryBySlug(slug?: string | null): Category | undefined {
  if (!slug) return undefined;
  return CATEGORIES.find((c) => c.slug === slug);
}

export function getCategoryById(id: string): Category | undefined {
  return CATEGORIES.find((c) => c.id === id);
}
