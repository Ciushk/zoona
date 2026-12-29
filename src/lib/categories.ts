import { normalizeRo } from './diacritics';
import type { AttributeField, Category, Subcategory } from './types';

const POPULAR_AUTO_BRANDS = [
  'Volkswagen',
  'Dacia',
  'Skoda',
  'BMW',
  'Audi',
  'Mercedes-Benz',
  'Renault',
  'Ford',
  'Toyota',
  'Opel',
  'Hyundai',
  'Kia',
  'Seat',
  'Peugeot',
  'Volvo',
  'Mazda',
  'Nissan',
  'Suzuki',
  'Altă marcă',
];

const MOTO_BRANDS = [
  'Honda',
  'Yamaha',
  'Kawasaki',
  'Suzuki',
  'BMW',
  'KTM',
  'Ducati',
  'Aprilia',
  'CFMOTO',
  'Can-Am',
  'Vespa',
  'Piaggio',
  'Altă marcă',
];

const UTILITY_BRANDS = [
  'Mercedes-Benz',
  'Ford',
  'Volkswagen',
  'Renault',
  'Iveco',
  'Fiat',
  'Peugeot',
  'Citroen',
  'MAN',
  'DAF',
  'Altă marcă',
];

const CLOTHING_COLORS = [
  'Negru',
  'Alb',
  'Bej / Crem',
  'Gri',
  'Albastru / Bleumarin',
  'Roșu / Vișiniu',
  'Roz',
  'Verde',
  'Galben / Muștar',
  'Maro',
  'Mov',
  'Portocaliu',
  'Multicolor',
];

const CLOTHING_MATERIALS = [
  'Bumbac',
  'In',
  'Lână / Cașmir',
  'Mătase / Satin',
  'Piele naturală',
  'Piele ecologică',
  'Denim',
  'Poliester / Sintetic',
  'Vâscoză',
  'Altul',
];

const CLOTHING_SEASONS = [
  'Primăvară / Toamnă',
  'Vară',
  'Iarnă',
  'Toate sezoanele',
];

const FASHION_STATES = [
  'Nou cu etichetă',
  'Nou fără etichetă',
  'Ca nou',
  'Foarte bună',
  'Bună',
];

const WOMEN_CLOTHING_BRANDS = [
  'Zara',
  'H&M',
  'Mango',
  'Bershka',
  'Pull&Bear',
  'Stradivarius',
  'Massimo Dutti',
  'Reserved',
  'Mohito',
  'Nike',
  'Adidas',
  'Puma',
  'Guess',
  'Tommy Hilfiger',
  'Calvin Klein',
  'Ralph Lauren',
  "Levi's",
  'Michael Kors',
  'Pinko',
  'Alt brand',
];

const MEN_CLOTHING_BRANDS = [
  'Zara',
  'H&M',
  'Massimo Dutti',
  'Reserved',
  'Pull&Bear',
  'Bershka',
  'Nike',
  'Adidas',
  'Puma',
  'Tommy Hilfiger',
  'Calvin Klein',
  'Ralph Lauren',
  "Levi's",
  'Hugo Boss',
  'Lacoste',
  'Guess',
  'The North Face',
  'Columbia',
  'Alt brand',
];

const SHOE_BRANDS = [
  'Nike',
  'Adidas',
  'New Balance',
  'Puma',
  'Converse',
  'Vans',
  'Skechers',
  'Dr. Martens',
  'UGG',
  'Timberland',
  'Zara',
  'Guess',
  'Musette',
  'Alt brand',
];

const KIDS_BRANDS = [
  'H&M',
  'Zara Kids',
  'Next',
  "Carter's",
  'Sinsay',
  'Pepco',
  'Nike',
  'Adidas',
  'Geox',
  'Primigi',
  'Alt brand',
];

const KIDS_CLOTHING_SIZES = [
  '50–56 cm (0–2 luni)',
  '62–68 cm (2–6 luni)',
  '74–80 cm (6–12 luni)',
  '86–92 cm (1–2 ani)',
  '98–104 cm (2–4 ani)',
  '110–116 cm (4–6 ani)',
  '122–128 cm (6–8 ani)',
  '134–140 cm (8–10 ani)',
  '146–152 cm (10–12 ani)',
  '158–164 cm (12–14 ani)',
  '170–176 cm (14–16 ani)',
];

const KIDS_SHOE_SIZES = [
  '16–18',
  '19–20',
  '21–22',
  '23–24',
  '25–26',
  '27–28',
  '29–30',
  '31–32',
  '33–34',
  '35–36',
  '37–38',
];

const JOB_COMMON_SCHEMA: AttributeField[] = [
  {
    key: 'job_type',
    label: 'Tip program',
    type: 'chips',
    options: ['Full-time', 'Part-time', 'Proiect / Colaborare', 'Sezonier', 'Internship'],
    required: true,
    filterable: true,
    showOnCard: true,
  },
  {
    key: 'work_mode',
    label: 'Mod de lucru',
    type: 'chips',
    options: ['La sediu / Teren', 'Hibrid', 'Remote'],
    required: true,
    filterable: true,
    showOnCard: true,
  },
  {
    key: 'contract_type',
    label: 'Tip contract',
    type: 'select',
    options: ['Nedeterminat', 'Determinat', 'PFA / SRL', 'Colaborare'],
    filterable: true,
  },
  {
    key: 'experience',
    label: 'Experiență necesară',
    type: 'select',
    options: ['Fără experiență', 'Entry < 2 ani', 'Mid 2–5 ani', 'Senior 5+ ani'],
    required: true,
    filterable: true,
  },
  {
    key: 'education',
    label: 'Nivel studii',
    type: 'select',
    options: ['Necalificat', 'Calificat / Liceu', 'Student', 'Facultate'],
  },
  {
    key: 'cv_required',
    label: 'Aplicare cu CV',
    type: 'chips',
    options: ['Opțional', 'Obligatoriu', 'Fără CV — direct pe chat/telefon'],
  },
  {
    key: 'company_name',
    label: 'Nume firmă / Angajator',
    type: 'text',
    placeholder: 'ex. SC Example Construct SRL',
  },
  {
    key: 'salary_type',
    label: 'Tip salariu',
    type: 'chips',
    options: ['Net', 'Brut'],
    filterable: true,
    showOnCard: true,
  },
  {
    key: 'start_date',
    label: 'Data începerii (opțional)',
    type: 'text',
    placeholder: 'ex. Imediat / 1 februarie',
  },
  {
    key: 'accommodation_transport',
    label: 'Cazare / Transport asigurat',
    type: 'chips',
    options: ['Nu', 'Cazare asigurată', 'Transport asigurat', 'Ambele'],
    filterable: true,
  },
  {
    key: 'benefits',
    label: 'Beneficii oferite',
    type: 'multiselect',
    options: [
      'Tichete de masă',
      'Decont transport',
      'Bonus de performanță',
      'Asigurare medicală privată',
      'Cazare',
      'Mașină de serviciu',
      'Program flexibil',
      'Training plătit',
    ],
    filterable: true,
  },
  {
    key: 'driving_license',
    label: 'Permis de conducere cerut',
    type: 'multiselect',
    options: ['Nu este necesar', 'Cat. B', 'Cat. C', 'Cat. CE', 'Cat. D', 'Cat. A'],
    filterable: true,
  },
  {
    key: 'languages',
    label: 'Limbi străine cerute',
    type: 'multiselect',
    options: ['Engleză', 'Germană', 'Franceză', 'Italiană', 'Spaniolă', 'Maghiară', 'Altă limbă'],
    filterable: true,
  },
  {
    key: 'positions_count',
    label: 'Nr. posturi disponibile',
    type: 'number',
    placeholder: '1',
  },
];

export const CATEGORIES: Category[] = [
  {
    id: 'cat-auto',
    parent_id: null,
    slug: 'auto-moto',
    name: 'Auto & Moto',
    shortName: 'Auto & Moto',
    icon: 'Car',
    defaultInteractionMode: 'vehicle',
    description: 'Mașini rulate, motociclete, autoutilitare și închirieri auto pe Zoona, cu probă pe loc.',
    subcategories: [
      {
        slug: 'autoturisme',
        name: 'Autoturisme',
        interactionMode: 'vehicle',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'brand', label: 'Marcă', type: 'select', options: POPULAR_AUTO_BRANDS, required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'model', label: 'Model', type: 'text', placeholder: 'ex. Golf, Duster, Seria 3', required: true },
          { key: 'year', label: 'An fabricație', type: 'number', placeholder: '2018', required: true, filterable: true, filterType: 'range', showAtCategoryLevel: true, showOnCard: true },
          { key: 'km', label: 'Kilometraj', type: 'number', unit: 'km', placeholder: '125000', required: true, filterable: true, filterType: 'range', showAtCategoryLevel: true, showOnCard: true },
          { key: 'fuel', label: 'Combustibil', type: 'chips', options: ['Benzină', 'Diesel', 'Hibrid', 'Plug-in Hybrid', 'Electric', 'GPL'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
          { key: 'gearbox', label: 'Cutie de viteze', type: 'chips', options: ['Manuală', 'Automată'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
          { key: 'body_type', label: 'Caroserie', type: 'select', options: ['Sedan', 'Hatchback', 'Break', 'SUV', 'Coupe', 'Cabrio', 'Monovolum', 'Pickup'], required: true, filterable: true, filterType: 'multiselect' },
          { key: 'engine_cc', label: 'Capacitate cilindrică', type: 'number', unit: 'cmc', placeholder: '1598', filterable: true, filterType: 'range' },
          { key: 'power_hp', label: 'Putere', type: 'number', unit: 'CP', placeholder: '115', filterable: true, filterType: 'range' },
          { key: 'emission_norm', label: 'Normă poluare', type: 'select', options: ['Euro 6', 'Euro 5', 'Euro 4', 'Euro 3', 'Electric'], filterable: true, filterType: 'multiselect' },
          { key: 'drivetrain', label: 'Tracțiune', type: 'chips', options: ['Față', 'Spate', '4x4'], filterable: true, filterType: 'multiselect' },
          { key: 'doors', label: 'Nr. uși', type: 'chips', options: ['2/3', '4/5'] },
          { key: 'color', label: 'Culoare', type: 'select', options: CLOTHING_COLORS, filterable: true, filterType: 'multiselect' },
          { key: 'vehicle_state', label: 'Stare', type: 'chips', options: ['Utilizat', 'Nou'], required: true, filterable: true, filterType: 'multiselect' },
          { key: 'steering_wheel', label: 'Volan', type: 'chips', options: ['Stânga', 'Dreapta'] },
          { key: 'registered_ro', label: 'Înmatriculat RO', type: 'chips', options: ['Înmatriculat', 'Neînmatriculat'], filterable: true, filterType: 'multiselect' },
          { key: 'itp_until', label: 'ITP valabil până la', type: 'text', placeholder: 'ex. 10.2027' },
          { key: 'owners_count', label: 'Nr. proprietari', type: 'select', options: ['Primul proprietar', '2 proprietari', '3+ proprietari'] },
          { key: 'service_book', label: 'Carte service', type: 'chips', options: ['Da', 'Nu'] },
          { key: 'no_accidents', label: 'Fără accidente', type: 'chips', options: ['Da', 'Nu'] },
          { key: 'accept_test_drive', label: 'Accept test drive / verificare service', type: 'chips', options: ['Da', 'Nu'] },
          { key: 'vin', label: 'Serie șasiu VIN (opțional)', type: 'text', placeholder: 'Crește încrederea cumpărătorilor' },
        ],
      },
      {
        slug: 'motociclete',
        name: 'Motociclete, Scutere & ATV',
        interactionMode: 'vehicle',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'moto_type', label: 'Tip', type: 'select', options: ['Motocicletă', 'Scuter', 'ATV / UTV', 'Enduro / Cross'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'brand', label: 'Marcă', type: 'select', options: MOTO_BRANDS, required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'model', label: 'Model', type: 'text', placeholder: 'ex. MT-07, CBR600RR, CForce 520', required: true },
          { key: 'year', label: 'An fabricație', type: 'number', placeholder: '2020', required: true, filterable: true, filterType: 'range', showAtCategoryLevel: true, showOnCard: true },
          { key: 'km', label: 'Kilometraj', type: 'number', unit: 'km', placeholder: '14000', required: true, filterable: true, filterType: 'range', showAtCategoryLevel: true },
          { key: 'engine_cc', label: 'Capacitate motor', type: 'number', unit: 'cmc', placeholder: '689', filterable: true, filterType: 'range' },
          { key: 'power_hp', label: 'Putere', type: 'number', unit: 'CP', placeholder: '73', filterable: true, filterType: 'range' },
          { key: 'fuel', label: 'Combustibil', type: 'chips', options: ['Benzină', 'Electric'], filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
          { key: 'transmission', label: 'Transmisie', type: 'select', options: ['Manuală', 'Automată', 'CVT'], filterable: true, filterType: 'multiselect' },
          { key: 'vehicle_state', label: 'Stare', type: 'chips', options: ['Utilizat', 'Nou'], required: true, filterable: true, filterType: 'multiselect' },
          { key: 'registered_ro', label: 'Înmatriculat RO', type: 'chips', options: ['Înmatriculat', 'Neînmatriculat'], filterable: true, filterType: 'multiselect' },
          { key: 'itp_until', label: 'ITP valabil până la', type: 'text', placeholder: 'ex. 08.2027' },
          { key: 'service_book', label: 'Carte service', type: 'chips', options: ['Da', 'Nu'] },
          { key: 'accept_test_drive', label: 'Accept probă / verificare', type: 'chips', options: ['Da', 'Nu'] },
          { key: 'features', label: 'Dotări', type: 'multiselect', options: ['ABS', 'Control tracțiune', 'Far LED', 'Keyless', 'Pilot automat', 'Topcase/Genți'] },
        ],
      },
      {
        slug: 'autoutilitare',
        name: 'Autoutilitare & Camioane',
        interactionMode: 'vehicle',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'vehicle_type', label: 'Tip vehicul', type: 'select', options: ['Dubă / Van', 'Camionetă 3.5t', 'Camion', 'Rulotă / Autorulotă', 'Remorcă'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'brand', label: 'Marcă', type: 'select', options: UTILITY_BRANDS, required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'model', label: 'Model', type: 'text', placeholder: 'ex. Sprinter, Transit, Daily' },
          { key: 'year', label: 'An fabricație', type: 'number', placeholder: '2019', required: true, filterable: true, filterType: 'range', showAtCategoryLevel: true, showOnCard: true },
          { key: 'km', label: 'Kilometraj', type: 'number', unit: 'km', placeholder: '210000', required: true, filterable: true, filterType: 'range', showAtCategoryLevel: true },
          { key: 'fuel', label: 'Combustibil', type: 'select', options: ['Diesel', 'Benzină', 'Electric', 'Hibrid', 'GPL'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
          { key: 'gearbox', label: 'Cutie de viteze', type: 'chips', options: ['Manuală', 'Automată'], filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
          { key: 'payload_kg', label: 'Sarcină utilă', type: 'number', unit: 'kg', placeholder: '1300' },
          { key: 'max_weight_kg', label: 'Masă maximă autorizată', type: 'number', unit: 'kg', placeholder: '3500' },
          { key: 'emission_norm', label: 'Normă poluare', type: 'select', options: ['Euro 6', 'Euro 5', 'Euro 4', 'Euro 3', 'Electric'], filterable: true, filterType: 'multiselect' },
          { key: 'itp_until', label: 'ITP valabil până la', type: 'text', placeholder: 'ex. 09.2027' },
          { key: 'service_book', label: 'Carte service', type: 'chips', options: ['Da', 'Nu'] },
          { key: 'accept_test_drive', label: 'Accept test drive / verificare', type: 'chips', options: ['Da', 'Nu'] },
          { key: 'vehicle_state', label: 'Stare', type: 'chips', options: ['Utilizat', 'Nou'], required: true, filterable: true, filterType: 'multiselect' },
        ],
      },
      {
        slug: 'remorci-rulote',
        name: 'Rulote, Autorulote & Remorci',
        interactionMode: 'vehicle',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'trailer_type', label: 'Tip', type: 'select', options: ['Rulotă', 'Autorulotă', 'Remorcă auto', 'Platformă auto'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'brand', label: 'Marcă', type: 'text', placeholder: 'ex. Hobby, Knaus, Pongratz' },
          { key: 'year', label: 'An fabricație', type: 'number', placeholder: '2017', filterable: true, filterType: 'range', showOnCard: true },
          { key: 'max_weight_kg', label: 'Masă maximă autorizată', type: 'number', unit: 'kg', placeholder: '750', filterable: true, filterType: 'range' },
          { key: 'itp_until', label: 'ITP valabil până la', type: 'text', placeholder: 'ex. 06.2027' },
          { key: 'vehicle_state', label: 'Stare', type: 'chips', options: ['Utilizat', 'Nou'], required: true, filterable: true, filterType: 'multiselect' },
        ],
      },
      {
        slug: 'barci-ambarcatiuni',
        name: 'Bărci & Ambarcațiuni',
        interactionMode: 'vehicle',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'boat_type', label: 'Tip ambarcațiune', type: 'select', options: ['Barcă cu motor', 'Barcă pneumatică / RIB', 'Skijet / Jetski', 'Caiac / Canoe', 'Velier'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'year', label: 'An fabricație', type: 'number', placeholder: '2019', filterable: true, filterType: 'range', showOnCard: true },
          { key: 'power_hp', label: 'Putere motor', type: 'number', unit: 'CP', placeholder: '60', filterable: true, filterType: 'range' },
          { key: 'accept_test_drive', label: 'Accept probă pe apă / verificare', type: 'chips', options: ['Da', 'Nu'] },
          { key: 'vehicle_state', label: 'Stare', type: 'chips', options: ['Utilizat', 'Nou'], required: true, filterable: true, filterType: 'multiselect' },
        ],
      },
      {
        slug: 'inchirieri-auto',
        name: 'Închirieri auto',
        interactionMode: 'service',
        priceMode: 'stay',
        conditionRequired: false,
        attributes_schema: [
          { key: 'vehicle_type', label: 'Tip vehicul', type: 'select', options: ['Autoturism', 'SUV / 4x4', 'Autoutilitară / Dubă', 'Microbuz 8+1'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'fuel', label: 'Combustibil', type: 'select', options: ['Benzină', 'Diesel', 'Hibrid', 'Electric'], filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
          { key: 'gearbox', label: 'Cutie de viteze', type: 'chips', options: ['Manuală', 'Automată'], filterable: true, filterType: 'multiselect' },
          { key: 'deposit_required', label: 'Garanție solicitată', type: 'chips', options: ['Cu garanție', 'Fără garanție'] },
        ],
      },
    ],
  },
  {
    id: 'cat-piese',
    parent_id: null,
    slug: 'piese-accesorii',
    name: 'Piese & Accesorii',
    shortName: 'Piese auto',
    icon: 'Wrench',
    defaultInteractionMode: 'product',
    description: 'Piese auto și moto, jante, anvelope, uleiuri și accesorii pe Zoona.',
    subcategories: [
      {
        slug: 'piese-auto',
        name: 'Piese auto & Dezmembrări',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'part_type', label: 'Tip piesă', type: 'select', options: ['Caroserie', 'Motor & Transmisie', 'Sistem frânare / Suspensie', 'Iluminat', 'Interior', 'Electrică & Senzori', 'Altele'], required: true, filterable: true, showOnCard: true },
          { key: 'brand', label: 'Marcă vehicul compatibil', type: 'select', options: POPULAR_AUTO_BRANDS, required: true, filterable: true, showOnCard: true },
          { key: 'compatibility', label: 'Model & Generație', type: 'text', placeholder: 'ex. VW Golf 7 2013-2019' },
          { key: 'position', label: 'Poziție piesă', type: 'chips', options: ['Față', 'Spate', 'Stânga', 'Dreapta', 'Nu se aplică'] },
          { key: 'oem_type', label: 'Tip producător', type: 'chips', options: ['OEM / Original', 'Aftermarket'], required: true, filterable: true },
          { key: 'part_code', label: 'Cod piesă (opțional)', type: 'text', placeholder: 'ex. 5G0941005' },
          { key: 'installation_available', label: 'Posibilitate montaj', type: 'chips', options: ['Da', 'Nu'] },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Second-hand / Dezmembrări'], required: true, filterable: true },
          { key: 'warranty_months', label: 'Garanție (opțional)', type: 'number', unit: 'luni', placeholder: '12' },
        ],
      },
      {
        slug: 'jante-anvelope',
        name: 'Jante & Anvelope',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'wheel_type', label: 'Tip', type: 'chips', options: ['Anvelope', 'Jante', 'Set complet jante + anvelope'], required: true, filterable: true, showOnCard: true },
          { key: 'season', label: 'Sezon', type: 'chips', options: ['Vară', 'Iarnă', 'All-Season'], filterable: true, showOnCard: true },
          { key: 'size_inch', label: 'Dimensiune', type: 'text', placeholder: 'ex. 225/45 R17', required: true, filterable: true, showOnCard: true },
          { key: 'bolt_pattern', label: 'Prindere prezoane (opțional)', type: 'text', placeholder: 'ex. 5x112' },
          { key: 'dot_year', label: 'DOT / An fabricație', type: 'text', placeholder: 'ex. 2023' },
          { key: 'brand', label: 'Brand', type: 'text', placeholder: 'ex. Michelin, Continental, OEM' },
          { key: 'installation_available', label: 'Posibilitate montaj', type: 'chips', options: ['Da', 'Nu'] },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true },
        ],
      },
      {
        slug: 'accesorii-auto',
        name: 'Accesorii auto & Moto',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'acc_type', label: 'Tip', type: 'select', options: ['Navigație / Audio', 'Portbagaj / Bare', 'Covorașe / Huse', 'Scaune', 'Chimicale / Întreținere', 'Echipament moto'], required: true, filterable: true, showOnCard: true },
          { key: 'compatibility', label: 'Compatibilitate', type: 'text', placeholder: 'ex. Universal, VW Golf 7' },
          { key: 'installation_available', label: 'Posibilitate montaj', type: 'chips', options: ['Da', 'Nu'] },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true, showOnCard: true },
        ],
      },
      {
        slug: 'piese-moto-atv',
        name: 'Piese moto, ATV & Scutere',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'part_type', label: 'Tip piesă', type: 'text', placeholder: 'ex. Tobă, Carene, Baterie, Lanț', required: true },
          { key: 'compatibility', label: 'Compatibilitate', type: 'text', placeholder: 'ex. Yamaha, Honda, CFMOTO' },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Din dezmembrări'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
        ],
      },
      {
        slug: 'uleiuri-chimicale',
        name: 'Uleiuri, Chimicale & Întreținere',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'product_type', label: 'Tip produs', type: 'select', options: ['Ulei motor', 'Ulei cutie / transmisie', 'Antigel & Lichide', 'Cosmetică & Detailing', 'Aditivi'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'brand', label: 'Marcă', type: 'text', placeholder: 'ex. Castrol, Motul, Liqui Moly' },
          { key: 'quantity', label: 'Cantitate', type: 'text', placeholder: 'ex. 5L, 1L' },
        ],
      },
      {
        slug: 'piese-utilaje-comerciale',
        name: 'Piese pentru utilaje & Vehicule comerciale',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'part_name', label: 'Denumire piesă', type: 'text', placeholder: 'ex. Pompă hidraulică, Filtru, Injector', required: true },
          { key: 'compatibility', label: 'Marcă / Model compatibil', type: 'text', placeholder: 'ex. Mercedes Sprinter, Iveco, MAN' },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat / Recondiționat'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
        ],
      },
    ],
  },
  {
    id: 'cat-imobiliare',
    parent_id: null,
    slug: 'imobiliare',
    name: 'Imobiliare',
    shortName: 'Imobiliare',
    icon: 'Home',
    defaultInteractionMode: 'property_sale',
    description: 'Apartamente, case, camere, terenuri, spații comerciale și hale direct de la proprietar sau agenție.',
    subcategories: [
      {
        slug: 'apartamente-vanzare',
        name: 'Apartamente & Garsoniere de vânzare',
        interactionMode: 'property_sale',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'transaction_type', label: 'Tip tranzacție', type: 'chips', options: ['Vânzare'], filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
          { key: 'offerer_type', label: 'Tip ofertant', type: 'chips', options: ['Proprietar – comision 0%', 'Agenție'], filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'rooms', label: 'Număr camere', type: 'chips', options: ['Garsonieră', '2 camere', '3 camere', '4 camere', '5+ camere'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'surface_sqm', label: 'Suprafață utilă', type: 'number', unit: 'mp', placeholder: '56', required: true, filterable: true, filterType: 'range', showAtCategoryLevel: true, showOnCard: true },
          { key: 'compartment', label: 'Compartimentare', type: 'select', options: ['Decomandat', 'Semidecomandat', 'Nedecomandat', 'Circular', 'Vagon'], required: true, filterable: true, filterType: 'multiselect' },
          { key: 'floor', label: 'Etaj', type: 'select', options: ['Demisol', 'Parter', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '10+', 'Mansardă', 'Ultimul etaj'], required: true, filterable: true, filterType: 'multiselect' },
          { key: 'year_built', label: 'An construcție', type: 'number', placeholder: '2018', filterable: true, filterType: 'range' },
          { key: 'furnished', label: 'Mobilat / Utilat', type: 'chips', options: ['Nemobilat', 'Parțial mobilat', 'Complet mobilat'], filterable: true, filterType: 'multiselect' },
          { key: 'heating', label: 'Încălzire', type: 'select', options: ['Centrală proprie', 'Termoficare', 'Încălzire în pardoseală', 'Electric'], filterable: true, filterType: 'multiselect' },
          { key: 'parking', label: 'Loc de parcare', type: 'chips', options: ['Da', 'Nu'], filterable: true, filterType: 'multiselect' },
          { key: 'cadastru', label: 'Cadastru și intabulare', type: 'chips', options: ['Da', 'În curs'], filterable: true, filterType: 'multiselect' },
          { key: 'energy_class', label: 'Certificat energetic', type: 'select', options: ['A', 'B', 'C', 'D', 'E', 'F', 'G'] },
          { key: 'commission', label: 'Comision cumpărător', type: 'chips', options: ['0% / Proprietar', 'Cu comision'], filterable: true, filterType: 'multiselect' },
        ],
      },
      {
        slug: 'apartamente-chirie',
        name: 'Apartamente & Garsoniere de închiriat',
        interactionMode: 'property_rent',
        priceMode: 'rent',
        conditionRequired: false,
        attributes_schema: [
          { key: 'transaction_type', label: 'Tip tranzacție', type: 'chips', options: ['Închiriere'], filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
          { key: 'offerer_type', label: 'Tip ofertant', type: 'chips', options: ['Proprietar – comision 0%', 'Agenție'], filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'rooms', label: 'Număr camere', type: 'chips', options: ['Garsonieră', '2 camere', '3 camere', '4 camere', '5+ camere'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'surface_sqm', label: 'Suprafață utilă', type: 'number', unit: 'mp', placeholder: '52', required: true, filterable: true, filterType: 'range', showAtCategoryLevel: true, showOnCard: true },
          { key: 'compartment', label: 'Compartimentare', type: 'select', options: ['Decomandat', 'Semidecomandat', 'Nedecomandat', 'Circular', 'Vagon'], required: true, filterable: true, filterType: 'multiselect' },
          { key: 'floor', label: 'Etaj', type: 'select', options: ['Demisol', 'Parter', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '10+', 'Mansardă', 'Ultimul etaj'], required: true, filterable: true, filterType: 'multiselect' },
          { key: 'furnished', label: 'Mobilat / Utilat', type: 'chips', options: ['Nemobilat', 'Parțial mobilat', 'Complet mobilat'], required: true, filterable: true, filterType: 'multiselect' },
          { key: 'heating', label: 'Încălzire', type: 'select', options: ['Centrală proprie', 'Termoficare', 'Încălzire în pardoseală', 'Electric'], filterable: true, filterType: 'multiselect' },
          { key: 'utilities_included', label: 'Utilități', type: 'chips', options: ['Incluse', 'Separat'], filterable: true, filterType: 'multiselect' },
          { key: 'parking', label: 'Loc de parcare', type: 'chips', options: ['Da', 'Nu'], filterable: true, filterType: 'multiselect' },
          { key: 'deposit', label: 'Garanție', type: 'select', options: ['1 lună', '2 luni', 'Fără garanție'] },
          { key: 'pets_allowed', label: 'Animale de companie permise', type: 'chips', options: ['Da', 'Nu', 'Negociabil'], filterable: true, filterType: 'multiselect' },
          { key: 'available_from', label: 'Disponibil de la', type: 'text', placeholder: 'ex. Imediat / 1 martie' },
        ],
      },
      {
        slug: 'case-vanzare',
        name: 'Case & Vile de vânzare',
        interactionMode: 'property_sale',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'transaction_type', label: 'Tip tranzacție', type: 'chips', options: ['Vânzare'], filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
          { key: 'offerer_type', label: 'Tip ofertant', type: 'chips', options: ['Proprietar – comision 0%', 'Agenție'], filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'rooms', label: 'Număr camere', type: 'chips', options: ['2 camere', '3 camere', '4 camere', '5+ camere'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'surface_sqm', label: 'Suprafață utilă', type: 'number', unit: 'mp', placeholder: '140', required: true, filterable: true, filterType: 'range', showAtCategoryLevel: true, showOnCard: true },
          { key: 'land_sqm', label: 'Suprafață teren', type: 'number', unit: 'mp', placeholder: '450', required: true, filterable: true, filterType: 'range', showOnCard: true },
          { key: 'height_regime', label: 'Regim înălțime', type: 'select', options: ['Parter', 'P+1', 'P+M', 'P+1+M', 'P+2'], filterable: true, filterType: 'multiselect' },
          { key: 'year_built', label: 'An construcție', type: 'number', placeholder: '2021', filterable: true, filterType: 'range' },
          { key: 'utilities', label: 'Utilități', type: 'multiselect', options: ['Apă', 'Canalizare', 'Gaz', 'Curent', 'Asfalt'] },
          { key: 'furnished', label: 'Mobilat', type: 'chips', options: ['Nemobilat', 'Parțial', 'Complet'], filterable: true, filterType: 'multiselect' },
          { key: 'cadastru', label: 'Cadastru și intabulare', type: 'chips', options: ['Da', 'În curs'], filterable: true, filterType: 'multiselect' },
          { key: 'energy_class', label: 'Certificat energetic', type: 'select', options: ['A', 'B', 'C', 'D', 'E', 'F', 'G'] },
          { key: 'available_from', label: 'Disponibil de la', type: 'text', placeholder: 'ex. Imediat / 15 aprilie' },
        ],
      },
      {
        slug: 'case-chirie',
        name: 'Case & Vile de închiriat',
        interactionMode: 'property_rent',
        priceMode: 'rent',
        conditionRequired: false,
        attributes_schema: [
          { key: 'transaction_type', label: 'Tip tranzacție', type: 'chips', options: ['Închiriere'], filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
          { key: 'offerer_type', label: 'Tip ofertant', type: 'chips', options: ['Proprietar – comision 0%', 'Agenție'], filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'rooms', label: 'Număr camere', type: 'chips', options: ['2 camere', '3 camere', '4 camere', '5+ camere'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'surface_sqm', label: 'Suprafață utilă', type: 'number', unit: 'mp', placeholder: '130', required: true, filterable: true, filterType: 'range', showAtCategoryLevel: true, showOnCard: true },
          { key: 'land_sqm', label: 'Suprafață teren', type: 'number', unit: 'mp', placeholder: '350', filterable: true, filterType: 'range' },
          { key: 'furnished', label: 'Mobilat / Utilat', type: 'chips', options: ['Nemobilat', 'Parțial', 'Complet'], required: true, filterable: true, filterType: 'multiselect' },
          { key: 'utilities_included', label: 'Utilități', type: 'chips', options: ['Incluse', 'Separat'], filterable: true, filterType: 'multiselect' },
          { key: 'deposit', label: 'Garanție', type: 'select', options: ['1 lună', '2 luni', 'Fără garanție'] },
          { key: 'pets_allowed', label: 'Animale permise', type: 'chips', options: ['Da', 'Nu', 'Negociabil'], filterable: true, filterType: 'multiselect' },
          { key: 'available_from', label: 'Disponibil de la', type: 'text', placeholder: 'ex. Imediat / 1 martie' },
        ],
      },
      {
        slug: 'camere-inchiriat',
        name: 'Camere de închiriat & Colegi',
        interactionMode: 'property_rent',
        priceMode: 'rent',
        conditionRequired: false,
        attributes_schema: [
          { key: 'room_type', label: 'Tip cameră', type: 'chips', options: ['Cameră separată', 'Loc în cameră', 'Garsonieră împărțită'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'furnished', label: 'Mobilat', type: 'chips', options: ['Mobilat complet', 'Parțial', 'Nemobilat'], filterable: true, filterType: 'multiselect' },
          { key: 'utilities_included', label: 'Utilități incluse', type: 'chips', options: ['Da', 'Nu / Separat'] },
        ],
      },
      {
        slug: 'terenuri',
        name: 'Terenuri',
        interactionMode: 'property_sale',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'offerer_type', label: 'Tip ofertant', type: 'chips', options: ['Proprietar – comision 0%', 'Agenție'], filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'land_type', label: 'Tip teren', type: 'chips', options: ['Construcții', 'Agricol', 'Pădure', 'Industrial'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'classification', label: 'Clasificare', type: 'chips', options: ['Intravilan', 'Extravilan'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'surface_sqm', label: 'Suprafață', type: 'number', unit: 'mp', placeholder: '600', required: true, filterable: true, filterType: 'range', showAtCategoryLevel: true, showOnCard: true },
          { key: 'street_front_m', label: 'Front stradal', type: 'number', unit: 'm', placeholder: '18', filterable: true, filterType: 'range' },
          { key: 'utilities', label: 'Utilități la teren', type: 'multiselect', options: ['Curent', 'Gaz', 'Apă', 'Canalizare', 'Drum asfaltat'] },
          { key: 'cadastru', label: 'Cadastru și intabulare', type: 'chips', options: ['Da', 'În curs'], filterable: true, filterType: 'multiselect' },
        ],
      },
      {
        slug: 'spatii-comerciale',
        name: 'Birouri & Spații comerciale',
        interactionMode: 'property_mixed',
        priceMode: 'property_mixed',
        conditionRequired: false,
        attributes_schema: [
          { key: 'transaction_type', label: 'Tip ofertă', type: 'chips', options: ['Vânzare', 'Închiriere'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'offerer_type', label: 'Tip ofertant', type: 'chips', options: ['Proprietar – comision 0%', 'Agenție'], filterable: true, filterType: 'multiselect' },
          { key: 'space_type', label: 'Tip spațiu', type: 'select', options: ['Spațiu comercial', 'Birou', 'Hală / Depozit', 'Teren industrial'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'surface_sqm', label: 'Suprafață utilă', type: 'number', unit: 'mp', placeholder: '85', required: true, filterable: true, filterType: 'range', showAtCategoryLevel: true, showOnCard: true },
          { key: 'floor', label: 'Etaj / Acces stradal', type: 'select', options: ['Parter / Stradal', 'Demisol', 'Etaj 1', 'Etaj 2+', 'Clădire independentă'], filterable: true, filterType: 'multiselect' },
        ],
      },
      {
        slug: 'depozite-hale',
        name: 'Depozite & Hale',
        interactionMode: 'property_mixed',
        priceMode: 'property_mixed',
        conditionRequired: false,
        attributes_schema: [
          { key: 'transaction_type', label: 'Tip ofertă', type: 'chips', options: ['Închiriere', 'Vânzare'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'surface_sqm', label: 'Suprafață utilă', type: 'number', unit: 'mp', placeholder: '250', required: true, filterable: true, filterType: 'range', showOnCard: true },
          { key: 'height_m', label: 'Înălțime utilă (m)', type: 'number', unit: 'm', placeholder: '6' },
          { key: 'three_phase', label: 'Curent trifazic', type: 'chips', options: ['Da', 'Nu'] },
        ],
      },
      {
        slug: 'garaje-parcari',
        name: 'Garaje & Locuri de parcare',
        interactionMode: 'property_mixed',
        priceMode: 'property_mixed',
        conditionRequired: false,
        attributes_schema: [
          { key: 'transaction_type', label: 'Tip ofertă', type: 'chips', options: ['Vânzare', 'Închiriere'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'parking_type', label: 'Tip', type: 'chips', options: ['Garaj închis', 'Loc parcare subteran', 'Loc parcare exterior'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'surface_sqm', label: 'Suprafață', type: 'number', unit: 'mp', placeholder: '18', filterable: true, filterType: 'range' },
        ],
      },
    ],
  },
  {
    id: 'cat-electronice',
    parent_id: null,
    slug: 'electronice-telefoane',
    name: 'Electronice & Electrocasnice',
    shortName: 'Electronice',
    icon: 'Smartphone',
    defaultInteractionMode: 'product',
    description: 'Telefoane, laptopuri, componente PC, TV, audio, foto și electrocasnice testate pe loc.',
    subcategories: [
      {
        slug: 'telefoane',
        name: 'Telefoane mobile',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'brand', label: 'Brand', type: 'select', options: ['Apple', 'Samsung', 'Xiaomi', 'Google', 'OnePlus', 'Huawei', 'Motorola', 'Altul'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'model', label: 'Model', type: 'text', placeholder: 'ex. iPhone 14 Pro, Galaxy S24', required: true },
          { key: 'storage', label: 'Stocare', type: 'chips', options: ['64 GB', '128 GB', '256 GB', '512 GB', '1 TB'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'device_state', label: 'Stare', type: 'chips', options: ['Nou', 'Ca nou', 'Utilizat', 'Pentru piese'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'battery_health', label: 'Sănătate baterie (opțional)', type: 'number', unit: '%', placeholder: '93', filterable: true, filterType: 'range' },
          { key: 'unlocked', label: 'Liber de rețea', type: 'chips', options: ['Da', 'Blocat'], filterable: true, filterType: 'multiselect' },
          { key: 'account_unlocked', label: 'Cont iCloud / Google deblocat', type: 'chips', options: ['Da', 'Nu se aplică'] },
          { key: 'invoice_box', label: 'Factură / Cutie originală', type: 'chips', options: ['Ambele', 'Doar cutie', 'Doar factură', 'Fără'] },
          { key: 'warranty', label: 'Garanție', type: 'chips', options: ['Cu garanție', 'Fără garanție'], filterable: true, filterType: 'multiselect' },
          { key: 'color', label: 'Culoare', type: 'select', options: CLOTHING_COLORS, filterable: true, filterType: 'multiselect' },
        ],
      },
      {
        slug: 'laptopuri',
        name: 'Laptopuri & PC-uri',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'pc_type', label: 'Tip', type: 'chips', options: ['Laptop', 'PC Desktop', 'All-in-One', 'Mini PC'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'brand', label: 'Brand', type: 'select', options: ['Apple', 'Lenovo', 'Dell', 'HP', 'ASUS', 'Acer', 'MSI', 'Altul'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'cpu', label: 'Procesor', type: 'text', placeholder: 'ex. M3, Intel i7-13700H, Ryzen 7' },
          { key: 'ram', label: 'Memorie RAM', type: 'chips', options: ['8 GB', '16 GB', '32 GB', '64 GB+'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'storage', label: 'Stocare', type: 'select', options: ['256 GB SSD', '512 GB SSD', '1 TB SSD', '2 TB+'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
          { key: 'gpu', label: 'Placă video (opțional)', type: 'text', placeholder: 'ex. RTX 4060, Integrată' },
          { key: 'screen_size', label: 'Diagonală ecran', type: 'select', options: ['13"', '14"', '15.6"', '16"', '17"+', 'Fără ecran'], filterable: true, filterType: 'multiselect' },
          { key: 'device_state', label: 'Stare', type: 'chips', options: ['Nou', 'Ca nou', 'Utilizat'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
          { key: 'account_unlocked', label: 'Cont iCloud / MDM deblocat', type: 'chips', options: ['Da', 'Nu se aplică'] },
          { key: 'invoice_box', label: 'Factură / Cutie originală', type: 'chips', options: ['Ambele', 'Doar cutie', 'Doar factură', 'Fără'] },
          { key: 'warranty', label: 'Garanție', type: 'chips', options: ['Da', 'Nu'], filterable: true, filterType: 'multiselect' },
        ],
      },
      {
        slug: 'componente-pc',
        name: 'Componente PC',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'component_type', label: 'Tip componentă', type: 'select', options: ['Placă video (GPU)', 'Procesor (CPU)', 'Placă de bază', 'Memorie RAM', 'SSD / HDD', 'Sursă', 'Carcasă / Răcire'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'brand', label: 'Brand', type: 'select', options: ['NVIDIA', 'AMD', 'Intel', 'ASUS', 'MSI', 'Gigabyte', 'Corsair', 'Kingston', 'Samsung', 'Altul'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'device_state', label: 'Stare', type: 'chips', options: ['Nou', 'Ca nou', 'Utilizat'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
          { key: 'warranty', label: 'Garanție', type: 'chips', options: ['Da', 'Nu'], filterable: true, filterType: 'multiselect' },
        ],
      },
      {
        slug: 'tablete-ereadere',
        name: 'Tablete & eReadere',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'brand', label: 'Brand', type: 'select', options: ['Apple', 'Samsung', 'Lenovo', 'Xiaomi', 'Amazon Kindle', 'Kobo', 'Huawei', 'Altul'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'model', label: 'Model', type: 'text', placeholder: 'ex. iPad Air M1, Galaxy Tab S9', required: true },
          { key: 'storage', label: 'Stocare', type: 'chips', options: ['32 GB', '64 GB', '128 GB', '256 GB', '512 GB+'], filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'connectivity', label: 'Conectivitate', type: 'chips', options: ['Doar Wi-Fi', 'Wi-Fi + Cellular/5G'], filterable: true, filterType: 'multiselect' },
          { key: 'device_state', label: 'Stare', type: 'chips', options: ['Nou', 'Ca nou', 'Utilizat'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
          { key: 'account_unlocked', label: 'Cont iCloud / Google deblocat', type: 'chips', options: ['Da', 'Nu se aplică'] },
          { key: 'invoice_box', label: 'Factură / Cutie originală', type: 'chips', options: ['Ambele', 'Doar cutie', 'Doar factură', 'Fără'] },
          { key: 'warranty', label: 'Garanție', type: 'chips', options: ['Da', 'Nu'], filterable: true, filterType: 'multiselect' },
        ],
      },
      {
        slug: 'smartwatch-wearables',
        name: 'Smartwatch & Wearables',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'brand', label: 'Brand', type: 'select', options: ['Apple', 'Samsung', 'Garmin', 'Huawei', 'Xiaomi', 'Amazfit', 'Altul'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'model', label: 'Model', type: 'text', placeholder: 'ex. Apple Watch Series 9, Garmin Fenix 7', required: true },
          { key: 'device_state', label: 'Stare', type: 'chips', options: ['Nou', 'Ca nou', 'Utilizat'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
          { key: 'warranty', label: 'Garanție', type: 'chips', options: ['Da', 'Nu'], filterable: true, filterType: 'multiselect' },
        ],
      },
      {
        slug: 'console-gaming',
        name: 'Console & Gaming',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'platform', label: 'Platformă', type: 'select', options: ['PlayStation 5', 'PlayStation 4', 'Xbox Series X/S', 'Nintendo Switch', 'PC Gaming', 'VR'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'item_type', label: 'Tip produs', type: 'chips', options: ['Consolă', 'Joc', 'Controller / Accesoriu'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'device_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
          { key: 'warranty', label: 'Garanție', type: 'chips', options: ['Da', 'Nu'], filterable: true, filterType: 'multiselect' },
        ],
      },
      {
        slug: 'tv-audio-foto',
        name: 'TV, Audio & Foto-Video',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'item_type', label: 'Tip produs', type: 'select', options: ['Televizor', 'Cameră foto/video', 'Dronă', 'Videoproiector', 'Obiectiv foto'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'brand', label: 'Brand', type: 'select', options: ['LG', 'Samsung', 'Sony', 'Philips', 'Canon', 'Nikon', 'DJI', 'Altul'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'key_spec', label: 'Diagonală / Specificație cheie', type: 'text', placeholder: 'ex. 139 cm 4K OLED, 24 MP' },
          { key: 'device_state', label: 'Stare', type: 'chips', options: ['Nou', 'Ca nou', 'Utilizat'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
          { key: 'warranty', label: 'Garanție', type: 'chips', options: ['Da', 'Nu'], filterable: true, filterType: 'multiselect' },
        ],
      },
      {
        slug: 'electrocasnice',
        name: 'Electrocasnice mari & mici',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'appliance_type', label: 'Tip aparat', type: 'select', options: ['Mașină de spălat rufe', 'Uscător', 'Frigider / Combină', 'Aragaz / Cuptor', 'Mașină de spălat vase', 'Espressor', 'Aspirator', 'Aer condiționat', 'Altele'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'brand', label: 'Brand', type: 'select', options: ['Bosch', 'Samsung', 'LG', 'Whirlpool', 'Arctic', 'Beko', 'Electrolux', 'DeLonghi', 'Altul'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'energy_class', label: 'Clasă energetică', type: 'select', options: ['A', 'B', 'C', 'D', 'E', 'F', 'Necunoscută'], filterable: true, filterType: 'multiselect' },
          { key: 'device_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
          { key: 'warranty', label: 'Garanție', type: 'chips', options: ['Da', 'Nu'] },
          { key: 'pickup_help', label: 'Ridicare de la adresă / ajutor la încărcare', type: 'chips', options: ['Ajut la încărcare', 'Ridicare de către cumpărător'] },
        ],
      },
      {
        slug: 'accesorii-telefoane',
        name: 'Accesorii & Periferice',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'accessory_type', label: 'Tip accesoriu', type: 'select', options: ['Husă / Folie', 'Încărcător / Cablu', 'Monitor', 'Tastatură / Mouse', 'Rețelistică', 'Baterie externă'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'compatibility', label: 'Compatibilitate', type: 'text', placeholder: 'ex. iPhone 14 Pro, USB-C, Universal' },
          { key: 'device_state', label: 'Stare', type: 'chips', options: ['Nou', 'Ca nou', 'Utilizat'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
        ],
      },
      {
        slug: 'drone-casa-inteligenta',
        name: 'Drone & Casă inteligentă',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'device_type', label: 'Tip dispozitiv', type: 'select', options: ['Dronă', 'Cameră supraveghere / Smart', 'Termostat / Prize smart', 'Boxă inteligentă / Hub', 'Aspirator robot'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'brand', label: 'Marcă', type: 'text', placeholder: 'ex. DJI, Xiaomi, Google, Tapo' },
          { key: 'device_state', label: 'Stare', type: 'chips', options: ['Nou', 'Ca nou', 'Utilizat'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
        ],
      },
    ],
  },
  {
    id: 'cat-casa',
    parent_id: null,
    slug: 'casa-gradina',
    name: 'Casă & Grădină',
    shortName: 'Casă & Grădină',
    icon: 'Sofa',
    defaultInteractionMode: 'product',
    description: 'Mobilier, decorațiuni, bucătărie, grădină, bricolaj, scule și materiale de construcții.',
    subcategories: [
      {
        slug: 'mobilier',
        name: 'Mobilier',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'room', label: 'Cameră', type: 'select', options: ['Living', 'Dormitor', 'Bucătărie', 'Baie', 'Birou', 'Hol', 'Grădină/Terasă'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'piece_type', label: 'Tip piesă', type: 'text', placeholder: 'ex. Canapea extensibilă, Dulap' },
          { key: 'material', label: 'Material', type: 'text', placeholder: 'ex. Catifea, Lemn masiv, PAL' },
          { key: 'dimensions', label: 'Dimensiuni L×l×H', type: 'text', placeholder: 'ex. 220×90×85 cm' },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'disassembly', label: 'Necesită demontare', type: 'chips', options: ['Da', 'Nu'] },
          { key: 'pickup_help', label: 'Ridicare de la adresă / ajutor la încărcare', type: 'chips', options: ['Ajut la încărcare', 'Ridicare de către cumpărător'] },
        ],
      },
      {
        slug: 'textile-decoratiuni',
        name: 'Decorațiuni, Iluminat & Textile',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'decor_type', label: 'Tip', type: 'select', options: ['Covoare & Mochete', 'Perdele & Draperii', 'Lenjerii & Pilote', 'Corpuri de iluminat', 'Tablouri & Oglinzi', 'Veselă & Bucătărie'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
        ],
      },
      {
        slug: 'bucatarie-vesela',
        name: 'Bucătărie & Veselă',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'item_type', label: 'Tip produs', type: 'select', options: ['Oale & Tigăi', 'Seturi veselă / Tacâmuri', 'Pahare & Căni', 'Accesorii bucătărie', 'Cuțite / Ustensile'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
        ],
      },
      {
        slug: 'gradina',
        name: 'Grădină & Exterior',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'garden_type', label: 'Tip', type: 'select', options: ['Mobilier grădină', 'Unelte & Scule', 'Mașini de tuns iarba', 'Instalații electrice/sanitare', 'Plante & Semințe'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'brand', label: 'Brand', type: 'text', placeholder: 'ex. Karcher, Bosch, IKEA' },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
        ],
      },
      {
        slug: 'scule',
        name: 'Bricolaj, Scule & Unelte',
        interactionMode: 'product',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'brand', label: 'Brand', type: 'text', placeholder: 'ex. Makita, Bosch Pro, DeWalt, Stihl', showOnCard: true },
          { key: 'power_source', label: 'Alimentare', type: 'chips', options: ['Acumulator', 'Electric 220V', 'Benzină', 'Diesel', 'Pneumatic', 'Manual'], required: true, filterable: true, showOnCard: true },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true },
        ],
      },
      {
        slug: 'materiale-constructii',
        name: 'Materiale de construcții & Instalații',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'material_type', label: 'Tip material', type: 'select', options: ['Gresie & Faianță', 'Parchet & Podele', 'Uși & Ferestre', 'Sanitare', 'Izolații & Rigips', 'Fier / Cherestea'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'quantity_unit', label: 'Unitate / Cantitate disponibilă', type: 'text', placeholder: 'ex. 25 mp, 10 saci, 12 bucăți' },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Recuperat / Utilizat'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
        ],
      },
      {
        slug: 'incalzire-aer-conditionat',
        name: 'Încălzire & Aer condiționat',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'equipment_type', label: 'Tip echipament', type: 'select', options: ['Centrală termică', 'Aer condiționat', 'Calorifer / Convectoare', 'Sobă / Șemineu', 'Boiler'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'power', label: 'Putere (kW / BTU)', type: 'text', placeholder: 'ex. 24 kW sau 12000 BTU' },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
        ],
      },
    ],
  },
  {
    id: 'cat-moda',
    parent_id: null,
    slug: 'moda-frumusete',
    name: 'Modă & Frumusețe',
    shortName: 'Modă',
    icon: 'Shirt',
    defaultInteractionMode: 'product',
    description: 'Haine, încălțăminte, genți, ceasuri, bijuterii, parfumuri și cosmetice.',
    subcategories: [
      {
        slug: 'haine-femei',
        name: 'Haine Femei',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'clothing_type', label: 'Tip articol', type: 'select', options: ['Rochii', 'Bluze & Cămăși', 'Tricouri & Topuri', 'Pulovere & Hanorace', 'Geci & Paltoane', 'Pantaloni & Blugi', 'Fuste', 'Costume & Sacouri', 'Lenjerie & Pijamale', 'Haine sport', 'Haine gravide', 'Altele'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'size', label: 'Mărime', type: 'select', options: ['XXS (32)', 'XS (34)', 'S (36)', 'M (38)', 'L (40)', 'XL (42)', 'XXL (44)', '3XL (46)', '4XL+ (48+)', 'Mărime unică'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'brand', label: 'Brand', type: 'select', options: WOMEN_CLOTHING_BRANDS, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'brand_custom', label: 'Alt brand (specifică)', type: 'text', placeholder: 'Scrie numele brandului', conditionalOn: { key: 'brand', values: ['Alt brand'] } },
          { key: 'color', label: 'Culoare', type: 'select', options: CLOTHING_COLORS, filterable: true, filterType: 'multiselect' },
          { key: 'material', label: 'Material', type: 'select', options: CLOTHING_MATERIALS, filterable: true, filterType: 'multiselect' },
          { key: 'season', label: 'Sezon', type: 'select', options: CLOTHING_SEASONS, filterable: true, filterType: 'multiselect' },
          { key: 'item_state', label: 'Stare', type: 'select', options: FASHION_STATES, required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
        ],
      },
      {
        slug: 'haine-barbati',
        name: 'Haine Bărbați',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'clothing_type', label: 'Tip articol', type: 'select', options: ['Tricouri & Polo', 'Cămăși', 'Hanorace & Pulovere', 'Geci & Paltoane', 'Blugi & Pantaloni', 'Pantaloni scurți', 'Costume & Sacouri', 'Treninguri & Sport', 'Lenjerie', 'Altele'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'size', label: 'Mărime', type: 'select', options: ['XS (44)', 'S (46)', 'M (48)', 'L (50)', 'XL (52)', 'XXL (54)', '3XL (56)', '4XL+ (58+)'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'jeans_size', label: 'Mărime blugi (opțional)', type: 'select', options: ['W28', 'W29', 'W30', 'W31', 'W32', 'W33', 'W34', 'W36', 'W38', 'W40', 'W42'], filterable: true, filterType: 'multiselect' },
          { key: 'brand', label: 'Brand', type: 'select', options: MEN_CLOTHING_BRANDS, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'brand_custom', label: 'Alt brand (specifică)', type: 'text', placeholder: 'Scrie numele brandului', conditionalOn: { key: 'brand', values: ['Alt brand'] } },
          { key: 'color', label: 'Culoare', type: 'select', options: CLOTHING_COLORS, filterable: true, filterType: 'multiselect' },
          { key: 'material', label: 'Material', type: 'select', options: CLOTHING_MATERIALS, filterable: true, filterType: 'multiselect' },
          { key: 'season', label: 'Sezon', type: 'select', options: CLOTHING_SEASONS, filterable: true, filterType: 'multiselect' },
          { key: 'item_state', label: 'Stare', type: 'select', options: FASHION_STATES, required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
        ],
      },
      {
        slug: 'incaltaminte-femei',
        name: 'Încălțăminte Femei',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'shoe_type', label: 'Tip', type: 'select', options: ['Adidași & Sneakers', 'Ghete & Cizme', 'Botine', 'Pantofi cu toc', 'Balerini & Mocasini', 'Sandale & Papuci', 'Încălțăminte sport'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'size', label: 'Mărime EU', type: 'select', options: ['35', '35.5', '36', '36.5', '37', '37.5', '38', '38.5', '39', '39.5', '40', '40.5', '41', '42', '43'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'brand', label: 'Brand', type: 'select', options: SHOE_BRANDS, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'brand_custom', label: 'Alt brand (specifică)', type: 'text', placeholder: 'Scrie numele brandului', conditionalOn: { key: 'brand', values: ['Alt brand'] } },
          { key: 'color', label: 'Culoare', type: 'select', options: CLOTHING_COLORS, filterable: true, filterType: 'multiselect' },
          { key: 'material', label: 'Material', type: 'select', options: ['Piele naturală', 'Piele întoarsă', 'Piele eco', 'Textil', 'Sintetic'], filterable: true, filterType: 'multiselect' },
          { key: 'item_state', label: 'Stare', type: 'select', options: FASHION_STATES, required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
        ],
      },
      {
        slug: 'incaltaminte-barbati',
        name: 'Încălțăminte Bărbați',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'shoe_type', label: 'Tip', type: 'select', options: ['Adidași & Sneakers', 'Ghete & Bocanci', 'Pantofi eleganți', 'Mocasini', 'Sandale & Papuci', 'Încălțăminte sport / alergare'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'size', label: 'Mărime EU', type: 'select', options: ['38', '39', '40', '40.5', '41', '41.5', '42', '42.5', '43', '43.5', '44', '44.5', '45', '45.5', '46', '47', '48'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'brand', label: 'Brand', type: 'select', options: SHOE_BRANDS, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'brand_custom', label: 'Alt brand (specifică)', type: 'text', placeholder: 'Scrie numele brandului', conditionalOn: { key: 'brand', values: ['Alt brand'] } },
          { key: 'color', label: 'Culoare', type: 'select', options: CLOTHING_COLORS, filterable: true, filterType: 'multiselect' },
          { key: 'material', label: 'Material', type: 'select', options: ['Piele naturală', 'Piele întoarsă', 'Piele eco', 'Textil', 'Sintetic'], filterable: true, filterType: 'multiselect' },
          { key: 'item_state', label: 'Stare', type: 'select', options: FASHION_STATES, required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
        ],
      },
      {
        slug: 'genti-rucsacuri',
        name: 'Genți, Rucsacuri & Trolere',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'gender', label: 'Pentru', type: 'chips', options: ['Femei', 'Bărbați', 'Unisex'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'bag_type', label: 'Tip', type: 'select', options: ['Geantă de mână', 'Geantă de umăr / Crossbody', 'Rucsac', 'Baniere / Borsetă', 'Geantă laptop', 'Troler / Valiză', 'Portofel'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'brand', label: 'Brand', type: 'select', options: WOMEN_CLOTHING_BRANDS, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
          { key: 'brand_custom', label: 'Alt brand (specifică)', type: 'text', placeholder: 'Scrie numele brandului', conditionalOn: { key: 'brand', values: ['Alt brand'] } },
          { key: 'color', label: 'Culoare', type: 'select', options: CLOTHING_COLORS, filterable: true, filterType: 'multiselect' },
          { key: 'material', label: 'Material', type: 'select', options: ['Piele naturală', 'Piele ecologică', 'Textil / Canvas', 'Sintetic'], filterable: true, filterType: 'multiselect' },
          { key: 'authenticity_proof', label: 'Bon / Certificat autenticitate', type: 'chips', options: ['Da', 'Nu'] },
          { key: 'item_state', label: 'Stare', type: 'select', options: FASHION_STATES, required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
        ],
      },
      {
        slug: 'ceasuri-bijuterii-accesorii',
        name: 'Ceasuri, Bijuterii & Accesorii',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'gender', label: 'Pentru', type: 'chips', options: ['Femei', 'Bărbați', 'Unisex'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'acc_type', label: 'Tip', type: 'select', options: ['Ceas de mână', 'Inel', 'Colier / Lanț', 'Brățară', 'Cercei', 'Ochelari de soare', 'Curele', 'Pălării / Șepci / Eșarfe'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'material', label: 'Material', type: 'select', options: ['Aur', 'Argint', 'Oțel inoxidabil', 'Piele', 'Placat', 'Altul'], filterable: true, filterType: 'multiselect' },
          { key: 'brand', label: 'Brand', type: 'text', placeholder: 'ex. Seiko, Tissot, Pandora, Ray-Ban', filterable: true },
          { key: 'authenticity_proof', label: 'Bon / Certificat autenticitate', type: 'chips', options: ['Da', 'Nu'] },
          { key: 'item_state', label: 'Stare', type: 'select', options: FASHION_STATES, required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
        ],
      },
      {
        slug: 'cosmetice-parfumuri',
        name: 'Cosmetice, Parfumuri & Îngrijire',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'gender', label: 'Pentru', type: 'chips', options: ['Femei', 'Bărbați', 'Unisex'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'cosmetic_type', label: 'Tip', type: 'select', options: ['Parfum / Apă de parfum', 'Machiaj', 'Îngrijire ten', 'Îngrijire păr', 'Aparate de îngrijire / Styling', 'Seturi cadou'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'brand', label: 'Brand', type: 'text', placeholder: 'ex. Dior, Chanel, Dyson, La Roche-Posay', filterable: true },
          { key: 'seal_state', label: 'Sigilat / Desigilat', type: 'chips', options: ['Sigilat', 'Desigilat / Testat'] },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Sigilat / Nou', 'Testat 1–2 ori', 'Desigilat'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
        ],
      },
    ],
  },
  {
    id: 'cat-mama-copil',
    parent_id: null,
    slug: 'mama-copil',
    name: 'Mamă & Copil',
    shortName: 'Mamă & Copil',
    icon: 'Baby',
    defaultInteractionMode: 'product',
    description: 'Cărucioare, scaune auto, hăinuțe copii, jucării, camera copilului și articole școlare.',
    subcategories: [
      {
        slug: 'carucioare',
        name: 'Cărucioare & Scaune auto',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'baby_type', label: 'Tip', type: 'select', options: ['Cărucior 3 în 1', 'Cărucior sport', 'Scaun auto', 'Scoică', 'Pătuț / Mobilier'], required: true, filterable: true, showOnCard: true },
          { key: 'brand', label: 'Brand', type: 'text', placeholder: 'ex. Cybex, Stokke, Joie' },
          { key: 'isofix', label: 'Sistem Isofix', type: 'chips', options: ['Da', 'Nu', 'Nu se aplică'], filterable: true },
          { key: 'age_group', label: 'Vârstă / Greutate', type: 'select', options: ['0–12 luni', '0–3 ani', '3–12 ani'], filterable: true },
          { key: 'no_accidents', label: 'Fără accidente (scaun auto)', type: 'chips', options: ['Da', 'Nu se aplică'] },
          { key: 'sanitized', label: 'Igienizat', type: 'chips', options: ['Da', 'Nu'] },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Foarte bună', 'Utilizat'], required: true, filterable: true, showOnCard: true },
        ],
      },
      {
        slug: 'hainute',
        name: 'Haine & Încălțăminte copii',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'gender', label: 'Pentru', type: 'chips', options: ['Fete', 'Băieți', 'Unisex'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'item_type', label: 'Tip', type: 'select', options: ['Haine', 'Încălțăminte', 'Pachet haine', 'Combinezon / Geacă'], filterable: true, filterType: 'multiselect' },
          { key: 'size', label: 'Mărime haine (înălțime / vârstă)', type: 'select', options: KIDS_CLOTHING_SIZES, required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'shoe_size', label: 'Mărime încălțăminte (16–38, opțional)', type: 'select', options: KIDS_SHOE_SIZES, filterable: true, filterType: 'multiselect' },
          { key: 'age_group', label: 'Vârstă', type: 'select', options: ['0–6 luni', '6–12 luni', '1–2 ani', '2–4 ani', '4–6 ani', '6–10 ani', '10+ ani'], filterable: true, filterType: 'multiselect' },
          { key: 'season', label: 'Sezon', type: 'select', options: CLOTHING_SEASONS, filterable: true, filterType: 'multiselect' },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou cu etichetă', 'Foarte bună', 'Utilizat'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
        ],
      },
      {
        slug: 'jucarii',
        name: 'Jucării & Jocuri',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'age_group', label: 'Vârstă recomandată', type: 'select', options: ['0–1 an', '1–3 ani', '3–6 ani', '6–10 ani', '10+ ani'], filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'brand', label: 'Brand', type: 'text', placeholder: 'ex. LEGO, Playmobil' },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
        ],
      },
      {
        slug: 'camera-copilului',
        name: 'Camera copilului & Mobilier',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'furniture_type', label: 'Tip produs', type: 'select', options: ['Pătuț bebe', 'Saltea', 'Comodă / Masă înfășat', 'Birou / Scaun copil', 'Țarc / Decorațiuni'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Ca nou', 'Folosit'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
        ],
      },
      {
        slug: 'articole-scolare',
        name: 'Articole școlare & Papetărie',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'school_type', label: 'Tip articol', type: 'select', options: ['Ghiozdan / Rucsac', 'Rechizite & Papetărie', 'Cărți / Culegeri școlare', 'Instrumente geometrie / Desen'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Folosit'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
        ],
      },
      {
        slug: 'hranire-ingrijire-siguranta',
        name: 'Hrănire, Îngrijire & Siguranță',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'care_type', label: 'Tip produs', type: 'select', options: ['Scaun de masă', 'Pompă de sân / Sterilizator', 'Interfon / Monitor bebe', 'Protecții siguranță'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou / Sigilat', 'Ca nou', 'Folosit'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
        ],
      },
      {
        slug: 'haine-gravide',
        name: 'Haine pentru gravide',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'size', label: 'Mărime', type: 'chips', options: ['XS', 'S', 'M', 'L', 'XL', 'XXL'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou cu etichetă', 'Ca nou', 'Folosit'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
        ],
      },
    ],
  },
  {
    id: 'cat-sport',
    parent_id: null,
    slug: 'sport-timp-liber',
    name: 'Sport & Timp liber',
    shortName: 'Sport',
    icon: 'Bike',
    defaultInteractionMode: 'product',
    description: 'Biciclete, trotinete, fitness, camping, sporturi de iarnă, pescuit și vânătoare.',
    subcategories: [
      {
        slug: 'biciclete',
        name: 'Biciclete',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'bike_type', label: 'Tip', type: 'select', options: ['MTB', 'Șosea / Gravel', 'Oraș / Trekking', 'Bicicletă electrică', 'Bicicletă copii', 'Trotinetă electrică', 'Trotinetă clasică'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'brand', label: 'Brand', type: 'text', placeholder: 'ex. Rockrider, Cube, Scott, Xiaomi', filterable: true },
          { key: 'wheel_size', label: 'Dimensiune roți', type: 'select', options: ['16"-20"', '24"', '26"', '27.5"', '28"', '29"'], filterable: true, filterType: 'multiselect' },
          { key: 'frame_size', label: 'Mărime cadru', type: 'chips', options: ['S', 'M', 'L', 'XL', 'Universal'], filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
        ],
      },
      {
        slug: 'trotinete-role-skateboard',
        name: 'Trotinete, Role & Skateboard',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'mobility_type', label: 'Tip produs', type: 'select', options: ['Trotinetă electrică', 'Trotinetă clasică / Freestyle', 'Role', 'Skateboard / Longboard', 'Hoverboard'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'brand', label: 'Marcă', type: 'text', placeholder: 'ex. Xiaomi, Segway, Oxelo' },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Ca nou', 'Folosit'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
        ],
      },
      {
        slug: 'fitness',
        name: 'Fitness & Sală',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'sport_domain', label: 'Sport / Domeniu', type: 'select', options: ['Fitness & Haltere', 'Camping & Drumeții', 'Ski & Snowboard', 'Fotbal / Tenis', 'Sporturi de apă'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'brand', label: 'Brand', type: 'text', placeholder: 'ex. Decathlon, Salomon, Quechua' },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
        ],
      },
      {
        slug: 'camping-drumetie',
        name: 'Camping & Drumeție',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'gear_type', label: 'Tip echipament', type: 'select', options: ['Cort', 'Sac de dormit / Saltea', 'Rucsac munte', 'Încălțăminte / Îmbrăcăminte drumeție', 'Accesorii camping'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Folosit'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
        ],
      },
      {
        slug: 'sporturi-iarna',
        name: 'Sporturi de iarnă',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'winter_type', label: 'Tip echipament', type: 'select', options: ['Schiuri & Clăpari', 'Snowboard & Boots', 'Patine', 'Sanie', 'Costum schi / Cască'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'size', label: 'Mărime / Lungime', type: 'text', placeholder: 'ex. 165 cm, 42' },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Folosit'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
        ],
      },
      {
        slug: 'sporturi-echipa',
        name: 'Sporturi de echipă & Alte sporturi',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'sport_type', label: 'Sport', type: 'select', options: ['Fotbal / Baschet', 'Tenis / Padel / Badminton', 'Înot / Sporturi de apă', 'Arte marțiale / Box', 'Alte sporturi'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Folosit'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
        ],
      },
      {
        slug: 'pescuit-vanatoare',
        name: 'Pescuit & Vânătoare',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'gear_type', label: 'Tip echipament', type: 'select', options: ['Lansete & Mulinete', 'Bărci de nădit / Sonare', 'Corturi & Scaune pescuit', 'Accesorii & Momeli', 'Optică & Echipament outdoor'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'legal_compliance_note', label: 'Regim legal echipament', type: 'chips', options: ['Fără autorizație specială', 'Necesită permis conform legii'] },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
        ],
      },
    ],
  },
  {
    id: 'cat-carti-arta',
    parent_id: null,
    slug: 'carti-muzica-arta',
    name: 'Cărți, Muzică & Artă',
    shortName: 'Cărți & Artă',
    icon: 'BookOpen',
    defaultInteractionMode: 'product',
    description: 'Cărți, manuale, discuri, jocuri de societate, instrumente muzicale, artă, handmade și bilete.',
    subcategories: [
      {
        slug: 'carti-reviste-manuale',
        name: 'Cărți, Reviste & Manuale',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'book_type', label: 'Tip', type: 'select', options: ['Beletristică / Literatură', 'Manuale & Culegeri', 'Cărți pentru copii', 'Dezvoltare personală / Business', 'Reviste & Benzi desenate'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'author', label: 'Autor (opțional)', type: 'text', placeholder: 'ex. Mircea Eliade' },
          { key: 'year', label: 'An apariție (opțional)', type: 'number', placeholder: '2021' },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Ca nou', 'Folosit'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
        ],
      },
      {
        slug: 'muzica-filme-boardgames',
        name: 'Muzică, Filme & Jocuri de societate',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'media_type', label: 'Tip', type: 'select', options: ['Viniluri / CD / Casete', 'Filme DVD / Blu-ray', 'Jocuri de societate (Board games)', 'Puzzle'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou / Sigilat', 'Folosit'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
        ],
      },
      {
        slug: 'instrumente-muzicale',
        name: 'Instrumente muzicale',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'instrument_type', label: 'Tip instrument', type: 'select', options: ['Chitară / Bass', 'Pian / Orgă / Clape', 'Tobe / Percuție', 'Vioară / Suflători', 'Echipament studio / DJ'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'brand', label: 'Marcă', type: 'text', placeholder: 'ex. Fender, Yamaha, Roland' },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Ca nou', 'Folosit'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
        ],
      },
      {
        slug: 'arta-antichitati',
        name: 'Artă, Antichități & Colecții',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'media_type', label: 'Tip', type: 'chips', options: ['Cărți', 'Instrumente muzicale', 'Viniluri / CD', 'Artă & Colecții'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
        ],
      },
      {
        slug: 'hobby-handmade',
        name: 'Hobby & Handmade',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'craft_type', label: 'Tip', type: 'select', options: ['Obiecte handmade', 'Pictură & Materiale artă', 'Croitorie / Tricotat', 'Modelism / RC'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou / Lucrat manual', 'Utilizat'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
        ],
      },
      {
        slug: 'bilete-vouchere',
        name: 'Bilete & Vouchere',
        interactionMode: 'ticket',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'event_type', label: 'Tip bilet / voucher', type: 'select', options: ['Concerte & Festivaluri', 'Meciuri sportive', 'Teatru & Spectacole', 'Vouchere cadou / Turism'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'event_name', label: 'Nume eveniment / voucher', type: 'text', placeholder: 'ex. Untold, Concert Arena Națională' },
          { key: 'event_date', label: 'Data / Valabilitate', type: 'text', placeholder: 'ex. 15 august 2027' },
          { key: 'event_location', label: 'Locație eveniment', type: 'text', placeholder: 'ex. Cluj-Napoca / București' },
          { key: 'tickets_count', label: 'Nr. bilete', type: 'number', placeholder: '2' },
          { key: 'nominal_price', label: 'Preț nominal (opțional)', type: 'text', placeholder: 'ex. 350 RON' },
          { key: 'transfer_mode', label: 'Mod transfer', type: 'chips', options: ['Transfer oficial aplicație', 'Electronic (PDF/QR)', 'Fizic'], filterable: true },
        ],
      },
    ],
  },
  {
    id: 'cat-munca',
    parent_id: null,
    slug: 'locuri-de-munca',
    name: 'Locuri de muncă',
    shortName: 'Joburi',
    icon: 'Briefcase',
    defaultInteractionMode: 'job',
    description: 'Locuri de muncă de la angajatori verificați CUI, cu aplicare rapidă prin CV sau chat.',
    subcategories: [
      { slug: 'meseriasi-constructori', name: 'Meseriași, Electricieni & Constructori', interactionMode: 'job', priceMode: 'salary', conditionRequired: false, attributes_schema: JOB_COMMON_SCHEMA },
      { slug: 'soferi-curierat', name: 'Șoferi, Curierat & Logistică', interactionMode: 'job', priceMode: 'salary', conditionRequired: false, attributes_schema: JOB_COMMON_SCHEMA },
      { slug: 'productie-depozit', name: 'Producție, Depozit & Muncă necalificată', interactionMode: 'job', priceMode: 'salary', conditionRequired: false, attributes_schema: JOB_COMMON_SCHEMA },
      { slug: 'vanzari-comercial', name: 'Vânzări, Casieri & Retail', interactionMode: 'job', priceMode: 'salary', conditionRequired: false, attributes_schema: JOB_COMMON_SCHEMA },
      { slug: 'horeca', name: 'HoReCa & Turism', interactionMode: 'job', priceMode: 'salary', conditionRequired: false, attributes_schema: JOB_COMMON_SCHEMA },
      { slug: 'it-birou', name: 'IT, Birou & Administrativ', interactionMode: 'job', priceMode: 'salary', conditionRequired: false, attributes_schema: JOB_COMMON_SCHEMA.filter((f) => f.key !== 'driving_license') },
      { slug: 'ingrijire-menaj-bona', name: 'Îngrijire, Menaj & Bonă', interactionMode: 'job', priceMode: 'salary', conditionRequired: false, attributes_schema: JOB_COMMON_SCHEMA },
      { slug: 'paza-protectie', name: 'Pază & Protecție', interactionMode: 'job', priceMode: 'salary', conditionRequired: false, attributes_schema: JOB_COMMON_SCHEMA },
      { slug: 'educatie-sanatate', name: 'Educație & Sănătate', interactionMode: 'job', priceMode: 'salary', conditionRequired: false, attributes_schema: JOB_COMMON_SCHEMA },
      { slug: 'alte-joburi', name: 'Alte locuri de muncă', interactionMode: 'job', priceMode: 'salary', conditionRequired: false, attributes_schema: JOB_COMMON_SCHEMA },
    ],
  },
  {
    id: 'cat-servicii',
    parent_id: null,
    slug: 'servicii',
    name: 'Servicii',
    shortName: 'Servicii',
    icon: 'Sparkles',
    defaultInteractionMode: 'service',
    description: 'Meseriași, reparații, transport, mutări, curățenie, beauty, evenimente, meditații și IT.',
    subcategories: [
      {
        slug: 'reparatii',
        name: 'Meseriași, Electricieni & Instalații',
        interactionMode: 'service',
        priceMode: 'service',
        conditionRequired: false,
        attributes_schema: [
          { key: 'specialization', label: 'Specializare', type: 'multiselect', options: ['Instalații electrice', 'Tablouri electrice', 'Fotovoltaice', 'Instalații sanitare', 'Centrale termice', 'Zugrăveli & Finisaje', 'Rigips', 'Acoperișuri', 'Tâmplărie / Termopane', 'Aer condiționat', 'Altele'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'rate_unit', label: 'Unitate tarif', type: 'chips', options: ['Pe oră', 'Pe proiect', 'Pe m²', 'La cerere'], filterable: true },
          { key: 'service_mode', label: 'Mod prestare', type: 'chips', options: ['La domiciliu', 'La sediu', 'Ambele'], filterable: true },
          { key: 'coverage', label: 'Deplasare în județ', type: 'chips', options: ['Doar în oraș', 'Tot județul', 'Național'], filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'travel_radius_km', label: 'Rază deplasare (km)', type: 'number', unit: 'km', placeholder: '50' },
          { key: 'certifications', label: 'Autorizații / Certificări (opțional)', type: 'text', placeholder: 'ex. Autorizat ANRE, ISCIR' },
          { key: 'invoice', label: 'Emite factură', type: 'chips', options: ['Da', 'Nu'], filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
          { key: 'availability', label: 'Program', type: 'text', placeholder: 'ex. L–S 08:00–19:00' },
          { key: 'emergency_24_7', label: 'Urgențe 24/7', type: 'boolean', filterable: true, filterType: 'boolean' },
        ],
      },
      {
        slug: 'reparatii-electronice',
        name: 'Reparații electronice & Electrocasnice',
        interactionMode: 'service',
        priceMode: 'service',
        conditionRequired: false,
        attributes_schema: [
          { key: 'repair_scope', label: 'Tip reparație', type: 'select', options: ['Telefoane & Tablete', 'Laptopuri & PC', 'Televizoare', 'Mașini de spălat / Frigidere', 'Centrale termice / AC'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'home_service', label: 'Deplasare la domiciliu', type: 'chips', options: ['Da', 'La atelier', 'Ambele'], filterable: true, filterType: 'multiselect' },
          { key: 'warranty_offered', label: 'Garanție lucrare', type: 'chips', options: ['Da', 'Nu'] },
        ],
      },
      {
        slug: 'auto-transport',
        name: 'Auto, Tractări & Transport marfă',
        interactionMode: 'service',
        priceMode: 'service',
        conditionRequired: false,
        attributes_schema: [
          { key: 'service_type', label: 'Tip serviciu', type: 'select', options: ['Transport marfă / Mutări', 'Tractări auto', 'Mecanică / Diagnoză', 'Detailing auto', 'Vulcanizare'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'rate_unit', label: 'Unitate tarif', type: 'chips', options: ['Pe km', 'Pe oră', 'Pe proiect', 'La cerere'], filterable: true },
          { key: 'service_mode', label: 'Mod prestare', type: 'chips', options: ['La domiciliu / Teren', 'La sediu / Service', 'Ambele'], filterable: true },
          { key: 'travel_radius_km', label: 'Rază deplasare (km)', type: 'number', unit: 'km', placeholder: '100' },
          { key: 'certifications', label: 'Autorizații / Licențe (opțional)', type: 'text', placeholder: 'ex. Licență transport marfă, RAR' },
          { key: 'invoice', label: 'Emite factură', type: 'chips', options: ['Da', 'Nu'], filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
          { key: 'availability', label: 'Program', type: 'text', placeholder: 'ex. Non-stop / L–V 08:00–18:00' },
        ],
      },
      {
        slug: 'mutari-mobila-comanda',
        name: 'Mutări & Mobilă la comandă',
        interactionMode: 'service',
        priceMode: 'service',
        conditionRequired: false,
        attributes_schema: [
          { key: 'service_kind', label: 'Tip serviciu', type: 'select', options: ['Mutări locuințe / birouri', 'Montaj mobilier', 'Mobilă la comandă', 'Debarasare'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'availability', label: 'Disponibilitate', type: 'chips', options: ['Luni–Vineri', 'Inclusiv weekend', 'Non-stop'] },
        ],
      },
      {
        slug: 'curatenie',
        name: 'Curățenie & Menaj',
        interactionMode: 'service',
        priceMode: 'service',
        conditionRequired: false,
        attributes_schema: [
          { key: 'service_type', label: 'Tip serviciu', type: 'select', options: ['Curățenie locuințe/birouri', 'Curățare canapele / covoare', 'Contabilitate / Juridic', 'Îngrijire persoane / Bone', 'Altele'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'rate_unit', label: 'Unitate tarif', type: 'chips', options: ['Pe oră', 'Pe m²', 'Pe proiect', 'Pe ședință', 'La cerere'], filterable: true },
          { key: 'service_mode', label: 'Mod prestare', type: 'chips', options: ['La domiciliu', 'La sediu', 'Online'], filterable: true },
          { key: 'travel_radius_km', label: 'Rază deplasare (km)', type: 'number', unit: 'km', placeholder: '30' },
          { key: 'certifications', label: 'Autorizații / Certificări (opțional)', type: 'text', placeholder: 'ex. Expert contabil CECCAR' },
          { key: 'invoice', label: 'Emite factură', type: 'chips', options: ['Da', 'Nu'], filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
        ],
      },
      {
        slug: 'beauty-ingrijire',
        name: 'Beauty & Îngrijire',
        interactionMode: 'service',
        priceMode: 'service',
        conditionRequired: false,
        attributes_schema: [
          { key: 'beauty_service', label: 'Tip serviciu', type: 'select', options: ['Coafor / Frizerie', 'Manichiură / Pedichiură', 'Cosmetică & Tratamente', 'Machiaj profesional', 'Masaj / Remodelare'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'rate_unit', label: 'Unitate tarif', type: 'chips', options: ['Pe ședință', 'Pe oră', 'La cerere'], filterable: true },
          { key: 'service_mode', label: 'Mod prestare', type: 'chips', options: ['La sediu / Salon', 'La domiciliu', 'Ambele'], filterable: true },
          { key: 'travel_radius_km', label: 'Rază deplasare (km)', type: 'number', unit: 'km', placeholder: '20' },
          { key: 'certifications', label: 'Certificări / Diplome (opțional)', type: 'text', placeholder: 'ex. Tehnician acreditat' },
          { key: 'invoice', label: 'Emite factură', type: 'chips', options: ['Da', 'Nu'], filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
          { key: 'location_type', label: 'Unde se oferă', type: 'chips', options: ['La salon', 'La domiciliul clientului', 'Ambele'], filterable: true, filterType: 'multiselect' },
        ],
      },
      {
        slug: 'evenimente-foto-video',
        name: 'Evenimente, Foto & Video',
        interactionMode: 'service',
        priceMode: 'service',
        conditionRequired: false,
        attributes_schema: [
          { key: 'event_service', label: 'Tip serviciu', type: 'select', options: ['Fotograf nuntă / botez', 'Videograf / Dronă', 'DJ / Formație live', 'Cabină foto / Candy bar', 'Organizare evenimente'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'rate_unit', label: 'Unitate tarif', type: 'chips', options: ['Pe oră', 'Pe proiect / eveniment', 'La cerere'], filterable: true },
          { key: 'service_mode', label: 'Mod prestare', type: 'chips', options: ['La locația evenimentului', 'La studio / sediu'], filterable: true },
          { key: 'coverage', label: 'Deplasare', type: 'chips', options: ['Doar în oraș', 'Tot județul', 'Național'], filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
          { key: 'travel_radius_km', label: 'Rază deplasare (km)', type: 'number', unit: 'km', placeholder: '150' },
          { key: 'certifications', label: 'Autorizații / Echipament (opțional)', type: 'text', placeholder: 'ex. Pilot dronă AACR' },
          { key: 'invoice', label: 'Emite factură', type: 'chips', options: ['Da', 'Nu'], filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
        ],
      },
      {
        slug: 'meditatii',
        name: 'Meditații, Cursuri & Traduceri',
        interactionMode: 'service',
        priceMode: 'service',
        conditionRequired: false,
        attributes_schema: [
          { key: 'subject', label: 'Domeniu', type: 'select', options: ['Matematică', 'Română', 'Limbi străine', 'Informatică', 'Muzică', 'Evaluare / BAC', 'Traduceri'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'rate_unit', label: 'Unitate tarif', type: 'chips', options: ['Pe ședință', 'Pe oră', 'Pe proiect', 'La cerere'], filterable: true },
          { key: 'service_mode', label: 'Mod prestare', type: 'chips', options: ['Online', 'La domiciliu', 'La sediu'], filterable: true },
          { key: 'travel_radius_km', label: 'Rază deplasare (km)', type: 'number', unit: 'km', placeholder: '15' },
          { key: 'certifications', label: 'Autorizații / Certificări (opțional)', type: 'text', placeholder: 'ex. Traducător autorizat MJ, Profesor titular' },
          { key: 'format', label: 'Format', type: 'chips', options: ['Față în față', 'Online', 'Ambele'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'level', label: 'Nivel', type: 'multiselect', options: ['Primar', 'Gimnaziu', 'Liceu', 'Adulți'], filterable: true, filterType: 'multiselect' },
          { key: 'invoice', label: 'Emite factură', type: 'chips', options: ['Da', 'Nu'], filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
        ],
      },
      {
        slug: 'it-web-design',
        name: 'IT, Web & Design',
        interactionMode: 'service',
        priceMode: 'service',
        conditionRequired: false,
        attributes_schema: [
          { key: 'it_service', label: 'Specializare', type: 'select', options: ['Creare site / Magazin online', 'Aplicații mobile / Software', 'Design grafic & Branding', 'Reparații laptop / PC', 'Marketing online / SEO'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'rate_unit', label: 'Unitate tarif', type: 'chips', options: ['Pe oră', 'Pe proiect', 'La cerere'], filterable: true },
          { key: 'service_mode', label: 'Mod prestare', type: 'chips', options: ['Online / Remote', 'La sediu', 'La domiciliu'], filterable: true },
          { key: 'travel_radius_km', label: 'Rază deplasare (km, dacă e local)', type: 'number', unit: 'km', placeholder: '25' },
          { key: 'certifications', label: 'Certificări / Portofoliu (opțional)', type: 'text', placeholder: 'ex. Google Ads, AWS, 5+ ani exp.' },
          { key: 'format', label: 'Format', type: 'chips', options: ['Remote / Online', 'La sediu / Local', 'Ambele'], filterable: true, filterType: 'multiselect' },
          { key: 'invoice', label: 'Emite factură', type: 'chips', options: ['Da', 'Nu'], filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
        ],
      },
      {
        slug: 'ingrijire-animale-alte-servicii',
        name: 'Îngrijire persoane & Animale, Alte servicii',
        interactionMode: 'service',
        priceMode: 'service',
        conditionRequired: false,
        attributes_schema: [
          { key: 'service_kind', label: 'Domeniu', type: 'select', options: ['Bonă / Îngrijire copii', 'Îngrijire vârstnici', 'Îngrijire animale / Pet sitting', 'Contabilitate / Consultanță', 'Alte servicii'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'experience', label: 'Experiență', type: 'chips', options: ['Sub 1 an', '1-3 ani', '3-5 ani', '5+ ani'] },
        ],
      },
    ],
  },
  {
    id: 'cat-animale',
    parent_id: null,
    slug: 'animale',
    name: 'Animale',
    shortName: 'Animale',
    icon: 'PawPrint',
    defaultInteractionMode: 'pet',
    description: 'Câini, pisici, adopții responsabile, păsări, pești, hrană și servicii pentru animale.',
    subcategories: [
      {
        slug: 'caini',
        name: 'Câini',
        interactionMode: 'pet',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'breed', label: 'Rasă', type: 'text', placeholder: 'ex. Labrador, Bichon, Metis', required: true, showOnCard: true },
          { key: 'age', label: 'Vârstă', type: 'text', placeholder: 'ex. 3 luni, 1 an' },
          { key: 'vaccinated', label: 'Carnet sănătate / Vaccinat', type: 'chips', options: ['Da', 'În curs'], filterable: true, filterType: 'multiselect' },
        ],
      },
      {
        slug: 'pisici',
        name: 'Pisici',
        interactionMode: 'pet',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'breed', label: 'Rasă', type: 'text', placeholder: 'ex. British Shorthair, Europeană', required: true, showOnCard: true },
          { key: 'age', label: 'Vârstă', type: 'text', placeholder: 'ex. 2 luni, 1 an' },
          { key: 'vaccinated', label: 'Carnet sănătate / Vaccinat', type: 'chips', options: ['Da', 'În curs'], filterable: true, filterType: 'multiselect' },
        ],
      },
      {
        slug: 'adoptii',
        name: 'Adopții responsabile',
        interactionMode: 'pet',
        priceMode: 'adoption',
        conditionRequired: false,
        attributes_schema: [
          { key: 'species', label: 'Specie', type: 'chips', options: ['Câine', 'Pisică', 'Alt animal'], required: true, filterable: true, showOnCard: true },
          { key: 'age', label: 'Vârstă', type: 'select', options: ['Pui < 6 luni', 'Tânăr 6–18 luni', 'Adult', 'Senior'], required: true, filterable: true, showOnCard: true },
          { key: 'gender', label: 'Gen', type: 'chips', options: ['Mascul', 'Femelă'], filterable: true },
          { key: 'vaccinated', label: 'Vaccinat / Deparazitat', type: 'chips', options: ['Da', 'Nu', 'Parțial'] },
          { key: 'sterilized', label: 'Sterilizat', type: 'chips', options: ['Da', 'Nu'] },
          { key: 'microchip', label: 'Microcip', type: 'chips', options: ['Da', 'Nu'] },
          { key: 'adoption_contract', label: 'Contract de adopție', type: 'chips', options: ['Da', 'Nu'] },
        ],
      },
      {
        slug: 'pasari-pesti-alte',
        name: 'Păsări, Pești & Alte animale',
        interactionMode: 'pet',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'animal_kind', label: 'Specie', type: 'select', options: ['Păsări exotice / Papagali', 'Pești & Acvaristică', 'Rozătoare / Iepuri', 'Reptile / Altele'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'age', label: 'Vârstă / Detalii', type: 'text', placeholder: 'ex. 6 luni' },
        ],
      },
      {
        slug: 'accesorii-animale',
        name: 'Hrană & Accesorii animale',
        interactionMode: 'product',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'for_pet', label: 'Pentru', type: 'chips', options: ['Câini', 'Pisici', 'Păsări', 'Acvaristică', 'Altele'], required: true, filterable: true, showOnCard: true },
          { key: 'item_type', label: 'Tip produs', type: 'select', options: ['Hrană', 'Cușcă / Transport', 'Jucării', 'Lesă / Ham', 'Altele'], filterable: true },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true, showOnCard: true },
        ],
      },
      {
        slug: 'servicii-animale',
        name: 'Servicii pentru animale',
        interactionMode: 'service',
        priceMode: 'service',
        conditionRequired: false,
        attributes_schema: [
          { key: 'pet_service_type', label: 'Tip serviciu', type: 'select', options: ['Toaletaj / Frizerie canină', 'Dresaj', 'Pensiune / Cazare animale', 'Pet sitting / Plimbare', 'Transport animale'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'availability', label: 'Program', type: 'chips', options: ['Cu programare', 'Inclusiv weekend'] },
        ],
      },
    ],
  },
  {
    id: 'cat-agro',
    parent_id: null,
    slug: 'agro-industrie',
    name: 'Agro & Industrie',
    shortName: 'Agro',
    icon: 'Tractor',
    defaultInteractionMode: 'product',
    description: 'Utilaje agricole, tractoare, piese, animale de fermă, cereale, produse locale și echipamente HoReCa.',
    subcategories: [
      {
        slug: 'utilaje',
        name: 'Utilaje agricole & industriale',
        interactionMode: 'vehicle',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'machine_type', label: 'Tip', type: 'select', options: ['Tractor', 'Combină', 'Remorcă agricolă', 'Motocultor', 'Utilaj construcții', 'Echipament HoReCa'], required: true, filterable: true, showOnCard: true },
          { key: 'brand', label: 'Marcă', type: 'text', placeholder: 'ex. John Deere, Claas, Kubota' },
          { key: 'year', label: 'An fabricație', type: 'number', placeholder: '2016', filterable: true, showOnCard: true },
          { key: 'hours_worked', label: 'Ore de lucru', type: 'number', unit: 'ore', placeholder: '3200' },
          { key: 'accept_work_test', label: 'Accept probă în funcționare', type: 'chips', options: ['Da', 'Nu'] },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true },
        ],
      },
      {
        slug: 'tractoare-combine',
        name: 'Tractoare & Combine',
        interactionMode: 'vehicle',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'machine_type', label: 'Tip utilaj', type: 'select', options: ['Tractor agricol', 'Combină', 'Încărcător frontal', 'Miniexcavator'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'brand', label: 'Marcă', type: 'text', placeholder: 'ex. John Deere, Case, New Holland, UTB', required: true },
          { key: 'year', label: 'An fabricație', type: 'number', placeholder: '2016', filterable: true, filterType: 'range' },
          { key: 'hours', label: 'Ore funcționare', type: 'number', placeholder: '3200' },
        ],
      },
      {
        slug: 'piese-accesorii-utilaje',
        name: 'Piese & Accesorii utilaje',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'part_name', label: 'Denumire piesă', type: 'text', placeholder: 'ex. Anvelopă tractor, Disc, Priză de putere', required: true },
          { key: 'compatibility', label: 'Compatibilitate', type: 'text', placeholder: 'ex. UTB 650, John Deere' },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
        ],
      },
      {
        slug: 'animale-ferma',
        name: 'Animale de fermă & Păsări',
        interactionMode: 'pet',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'farm_animal', label: 'Categorie', type: 'select', options: ['Vaci / Viței', 'Oi / Capre', 'Porci / Purcei', 'Cai / Mânji', 'Găini / Rațe / Curcani', 'Albine / Stupi'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'quantity', label: 'Număr / Cantitate', type: 'text', placeholder: 'ex. 10 bucăți' },
        ],
      },
      {
        slug: 'cereale-seminte-plante',
        name: 'Cereale, Semințe & Plante',
        interactionMode: 'local_food',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'crop_type', label: 'Tip produs', type: 'select', options: ['Porumb / Grâu / Orz', 'Fân / Lucernă / Paie', 'Semințe & Material săditor', 'Pomi fructiferi & Flori'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'quantity', label: 'Cantitate disponibilă', type: 'text', placeholder: 'ex. 5 tone, 100 baloți' },
        ],
      },
      {
        slug: 'produse-locale',
        name: 'Produse locale & Alimente',
        interactionMode: 'local_food',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'product_type', label: 'Tip', type: 'select', options: ['Legume & Fructe', 'Miere & Apicultură', 'Lactate / Carne', 'Cereale & Furaje', 'Pomi & Plante', 'Animale fermă'], required: true, filterable: true, showOnCard: true },
          { key: 'unit_sale', label: 'Preț / unitate vânzare', type: 'chips', options: ['kg', 'litru', 'bucată', 'borcan', 'balot'], showOnCard: true },
          { key: 'available_quantity', label: 'Cantitate disponibilă', type: 'text', placeholder: 'ex. 50 kg, 20 borcane' },
          { key: 'organic_bio', label: 'Produs bio / natural', type: 'chips', options: ['Da, bio/natural', 'Tradițional / Gospodărie'] },
          { key: 'local_delivery', label: 'Ridicare / Livrare locală', type: 'chips', options: ['Ridicare personală', 'Livrare locală', 'Ambele'] },
        ],
      },
      {
        slug: 'echipamente-horeca',
        name: 'Echipamente profesionale & HoReCa',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'horeca_type', label: 'Tip echipament', type: 'select', options: ['Cuptor profesional / Plită', 'Vitrină frigorifică', 'Espressor profesional', 'Mobilier inox', 'Alte utilaje industriale'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Second-hand / Recondiționat'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true },
        ],
      },
    ],
  },
  {
    id: 'cat-cazare',
    parent_id: null,
    slug: 'cazare-turism',
    name: 'Cazare & Turism',
    shortName: 'Cazare',
    icon: 'Compass',
    defaultInteractionMode: 'stay',
    description: 'Cazare în regim hotelier, cazare muncitori, cabane, vile de vacanță și sejururi.',
    subcategories: [
      {
        slug: 'cazare-regim-hotelier',
        name: 'Cazare / Regim hotelier',
        interactionMode: 'stay',
        priceMode: 'stay',
        conditionRequired: false,
        attributes_schema: [
          { key: 'accommodation_type', label: 'Tip cazare', type: 'select', options: ['Apartament / Garsonieră', 'Cameră pensiune', 'Vilă / Cabană', 'Casa de vacanță'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'rooms', label: 'Număr camere', type: 'chips', options: ['Garsonieră', '2 camere', '3 camere', '4 camere', '5+ camere'], required: true, filterable: true, filterType: 'multiselect', showAtCategoryLevel: true, showOnCard: true },
          { key: 'guests', label: 'Capacitate persoane', type: 'number', placeholder: '4', filterable: true, filterType: 'range' },
          { key: 'checkin_checkout', label: 'Check-in / Check-out', type: 'text', placeholder: 'ex. 14:00 / 11:00' },
          { key: 'facilities', label: 'Facilități', type: 'multiselect', options: ['Wi-Fi', 'Parcare', 'Aer condiționat', 'Bucătărie utilată', 'Terasă / Grătar', 'Acceptă animale'], filterable: true, filterType: 'multiselect' },
          { key: 'parking', label: 'Loc de parcare', type: 'chips', options: ['Da', 'Nu'], filterable: true, filterType: 'multiselect' },
        ],
      },
      {
        slug: 'cazare-muncitori',
        name: 'Cazare muncitori',
        interactionMode: 'stay',
        priceMode: 'stay',
        conditionRequired: false,
        attributes_schema: [
          { key: 'capacity', label: 'Capacitate persoane', type: 'number', placeholder: '6', required: true, filterable: true, filterType: 'range', showOnCard: true },
          { key: 'rooms', label: 'Număr camere', type: 'chips', options: ['1 cameră', '2 camere', '3 camere', '4+ camere'], filterable: true, filterType: 'multiselect' },
          { key: 'facilities', label: 'Facilități', type: 'multiselect', options: ['Bucătărie', 'Mașină de spălat', 'Wi-Fi', 'Parcare dube', 'Factură fiscală'], filterable: true, filterType: 'multiselect' },
        ],
      },
      {
        slug: 'cabane-vile-vacanta',
        name: 'Cabane, Vile & Case de vacanță',
        interactionMode: 'stay',
        priceMode: 'stay',
        conditionRequired: false,
        attributes_schema: [
          { key: 'unit_type', label: 'Tip unitate', type: 'select', options: ['Cabană la munte', 'Vilă / Casă de vacanță', 'Pensiune', 'Glamping / Tiny house'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'guests', label: 'Capacitate persoane', type: 'number', placeholder: '8', required: true, filterable: true, filterType: 'range' },
          { key: 'facilities', label: 'Facilități', type: 'multiselect', options: ['Ciubăr / Jacuzzi', 'Saună', 'Grătar / Foișor', 'Wi-Fi', 'Parcare', 'Acceptă animale'], filterable: true, filterType: 'multiselect' },
        ],
      },
      {
        slug: 'sejururi-pachete',
        name: 'Sejururi & Pachete turistice',
        interactionMode: 'stay',
        priceMode: 'stay',
        conditionRequired: false,
        attributes_schema: [
          { key: 'package_type', label: 'Tip pachet', type: 'select', options: ['Sejur litoral', 'Sejur munte', 'City break', 'Bilete / Vouchere vacanță'], required: true, filterable: true, filterType: 'multiselect', showOnCard: true },
          { key: 'duration_nights', label: 'Durată (nopți)', type: 'number', placeholder: '3' },
          { key: 'board_type', label: 'Masă inclusă', type: 'chips', options: ['Fără masă', 'Mic dejun', 'Demipensiune', 'All inclusive'], filterable: true, filterType: 'multiselect' },
        ],
      },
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

export const LEGACY_SUBCATEGORY_ALIASES: Record<string, string> = {
  imbracaminte: 'haine-femei',
  incaltaminte: 'incaltaminte-femei',
  'ceasuri-bijuterii': 'ceasuri-bijuterii-accesorii',
};

export interface LegacyCategoryRemapTarget {
  categorySlug: string;
  subcategorySlug: string;
}

export const LEGACY_SUBCATEGORY_REMAP: Record<string, LegacyCategoryRemapTarget> = {
  'casa-gradina::electrocasnice': {
    categorySlug: 'electronice-telefoane',
    subcategorySlug: 'electrocasnice',
  },
  'imobiliare::cazare-regim-hotelier': {
    categorySlug: 'cazare-turism',
    subcategorySlug: 'cazare-regim-hotelier',
  },
  'imobiliare::cazare': {
    categorySlug: 'cazare-turism',
    subcategorySlug: 'cazare-regim-hotelier',
  },
  'imobiliare::regim-hotelier': {
    categorySlug: 'cazare-turism',
    subcategorySlug: 'cazare-regim-hotelier',
  },
  'auto-moto::trotinete-scutere': {
    categorySlug: 'sport-timp-liber',
    subcategorySlug: 'trotinete-role-skateboard',
  },
  'moda-frumusete::haine-incaltaminte-copii': {
    categorySlug: 'mama-copil',
    subcategorySlug: 'hainute',
  },
  'sport-timp-liber::carti-muzica-arta': {
    categorySlug: 'carti-muzica-arta',
    subcategorySlug: 'arta-antichitati',
  },
  'sport-timp-liber::bilete-vouchere': {
    categorySlug: 'carti-muzica-arta',
    subcategorySlug: 'bilete-vouchere',
  },
  'electronice-telefoane::audio-hifi': {
    categorySlug: 'electronice-telefoane',
    subcategorySlug: 'tv-audio-foto',
  },
  'agro-industrie::scule': {
    categorySlug: 'casa-gradina',
    subcategorySlug: 'scule',
  },
};

export function normalizeSubcategorySlug(subcategorySlug?: string | null): string {
  if (!subcategorySlug) return '';
  return LEGACY_SUBCATEGORY_ALIASES[subcategorySlug] || subcategorySlug;
}

export function resolveListingCategory(
  categoryIdOrSlug?: string | null,
  subcategorySlug?: string | null
): {
  category?: Category;
  categoryId: string;
  categorySlug: string;
  subcategorySlug: string;
  redirected: boolean;
} {
  const normalizedCatInput =
    categoryIdOrSlug === 'servicii-meseriasi' ? 'servicii' : categoryIdOrSlug || '';
  const initialCat = CATEGORIES.find(
    (c) => c.slug === normalizedCatInput || c.id === normalizedCatInput
  );
  const rawCatSlug = initialCat?.slug || normalizedCatInput;
  const rawSub = normalizeSubcategorySlug(subcategorySlug);

  if (rawCatSlug && rawSub) {
    const remap = LEGACY_SUBCATEGORY_REMAP[`${rawCatSlug}::${rawSub}`];
    if (remap) {
      const targetCat = CATEGORIES.find((c) => c.slug === remap.categorySlug);
      return {
        category: targetCat,
        categoryId: targetCat?.id || remap.categorySlug,
        categorySlug: remap.categorySlug,
        subcategorySlug: remap.subcategorySlug,
        redirected: true,
      };
    }
  }

  return {
    category: initialCat,
    categoryId: initialCat?.id || rawCatSlug,
    categorySlug: initialCat?.slug || rawCatSlug,
    subcategorySlug: rawSub,
    redirected: false,
  };
}

export function getSubcategoryBySlug(
  categorySlugOrId?: string | null,
  subcategorySlug?: string | null
): Subcategory | undefined {
  if (!subcategorySlug) return undefined;
  const resolvedSlug = normalizeSubcategorySlug(subcategorySlug);
  if (categorySlugOrId) {
    const cat =
      CATEGORIES.find((c) => c.slug === categorySlugOrId || c.id === categorySlugOrId);
    const found = cat?.subcategories.find(
      (s) => s.slug === subcategorySlug || s.slug === resolvedSlug
    );
    if (found) return found;
  }
  for (const cat of CATEGORIES) {
    const found = cat.subcategories.find(
      (s) => s.slug === subcategorySlug || s.slug === resolvedSlug
    );
    if (found) return found;
  }
  return undefined;
}

export function getSubcategorySchema(
  categorySlugOrId?: string | null,
  subcategorySlug?: string | null
): AttributeField[] {
  const sub = getSubcategoryBySlug(categorySlugOrId, subcategorySlug);
  if (sub) return sub.attributes_schema;
  const cat = categorySlugOrId
    ? CATEGORIES.find((c) => c.slug === categorySlugOrId || c.id === categorySlugOrId)
    : undefined;
  return cat?.subcategories[0]?.attributes_schema || cat?.attributes_schema || [];
}

export function getCategoryLevelFilterFields(
  categorySlugOrId?: string | null
): AttributeField[] {
  if (!categorySlugOrId) return [];
  const cat = CATEGORIES.find(
    (c) => c.slug === categorySlugOrId || c.id === categorySlugOrId
  );
  if (!cat) return [];

  const map = new Map<string, AttributeField>();
  for (const sub of cat.subcategories) {
    for (const field of sub.attributes_schema) {
      if (!field.filterable || !field.showAtCategoryLevel) continue;
      const existing = map.get(field.key);
      if (!existing) {
        map.set(field.key, {
          ...field,
          options: field.options ? [...field.options] : undefined,
        });
      } else if (field.options && field.options.length > 0) {
        const merged = new Set([...(existing.options || []), ...field.options]);
        existing.options = Array.from(merged);
      }
    }
  }

  const isCatchAllOption = (opt: string) =>
    /^(alt[ăa]\s|altul$|altele$|custom\/altul$)/i.test(opt.trim());
  const isPureNumberOption = (opt: string) => /^\d+(?:\.\d+)?$/.test(opt.trim());

  const result = Array.from(map.values()).map((field) => {
    if (!field.options || field.options.length <= 1) return field;
    const catchAlls: string[] = [];
    const regular: string[] = [];
    for (const opt of field.options) {
      if (isCatchAllOption(opt)) catchAlls.push(opt);
      else regular.push(opt);
    }

    const numericOpts = regular.filter(isPureNumberOption);
    const nonNumericOpts = regular.filter((o) => !isPureNumberOption(o));
    const orderedRegular =
      numericOpts.length > 1
        ? [
            ...nonNumericOpts,
            ...numericOpts.sort((a, b) => parseFloat(a) - parseFloat(b)),
          ]
        : regular;

    return {
      ...field,
      options: [...orderedRegular, ...catchAlls],
    };
  });

  return result;
}

export function getFilterFieldsForSelection(
  categorySlugOrId?: string | null,
  subcategorySlug?: string | null
): AttributeField[] {
  if (!categorySlugOrId) return [];
  if (subcategorySlug) {
    const sub = getSubcategoryBySlug(categorySlugOrId, subcategorySlug);
    if (sub) {
      return sub.attributes_schema.filter((f) => f.filterable);
    }
  }
  return getCategoryLevelFilterFields(categorySlugOrId);
}

export interface CategorySuggestion {
  categorySlug: string;
  categoryName: string;
  subcategorySlug: string;
  subcategoryName: string;
}

const KEYWORD_SUGGESTIONS: {
  pattern: RegExp;
  categorySlug: string;
  subcategorySlug: string;
}[] = [
  { pattern: /\b(iphone|samsung|galaxy|xiaomi|redmi|pixel|oneplus|huawei|telefon|smartphone)\b/, categorySlug: 'electronice-telefoane', subcategorySlug: 'telefoane' },
  { pattern: /\b(rochie|fusta|bluza|poseta|geanta dama|palton dama)\b/, categorySlug: 'moda-frumusete', subcategorySlug: 'haine-femei' },
  { pattern: /\b(costum barbati|camasa barbati|sacou barbati|geaca barbati)\b/, categorySlug: 'moda-frumusete', subcategorySlug: 'haine-barbati' },
  { pattern: /\b(adidasi|sneakers|ghete|botine|pantofi|sandale|bocanci)\b/, categorySlug: 'moda-frumusete', subcategorySlug: 'incaltaminte-femei' },
  { pattern: /\b(parfum|machiaj|cosmetice|crema)\b/, categorySlug: 'moda-frumusete', subcategorySlug: 'cosmetice-parfumuri' },
  { pattern: /\b(macbook|laptop|thinkpad|ideapad|notebook|ultrabook|pc gaming|desktop)\b/, categorySlug: 'electronice-telefoane', subcategorySlug: 'laptopuri' },
  { pattern: /\b(ipad|tableta|kindle|ereader)\b/, categorySlug: 'electronice-telefoane', subcategorySlug: 'tablete-ereadere' },
  { pattern: /\b(ps5|ps4|playstation|xbox|nintendo|switch|consola)\b/, categorySlug: 'electronice-telefoane', subcategorySlug: 'console-gaming' },
  { pattern: /\b(husa|folie|incarcator|cablu|airpods|smartwatch|monitor|tastatura)\b/, categorySlug: 'electronice-telefoane', subcategorySlug: 'accesorii-telefoane' },
  { pattern: /\b(televizor|smart tv|oled|boxa|soundbar|drona|aparat foto)\b/, categorySlug: 'electronice-telefoane', subcategorySlug: 'tv-audio-foto' },

  { pattern: /\b(golf|polo|passat|dacia|logan|duster|sandero|bmw|audi|skoda|octavia|mercedes|renault|ford|toyota|opel|hyundai|seat|autoturism|masina)\b/, categorySlug: 'auto-moto', subcategorySlug: 'autoturisme' },
  { pattern: /\b(motocicleta|scuter|atv|enduro|yamaha|kawasaki|vespa)\b/, categorySlug: 'auto-moto', subcategorySlug: 'motociclete' },
  { pattern: /\b(duba|sprinter|transit|camion|camioneta|autoutilitara|rulota|remorca)\b/, categorySlug: 'auto-moto', subcategorySlug: 'autoutilitare' },

  { pattern: /(inchiriez|chirie).*(apartament|garsoniera|camere)|(apartament|garsoniera).*(chirie|inchiriat)/, categorySlug: 'imobiliare', subcategorySlug: 'apartamente-chirie' },
  { pattern: /\b(apartament|garsoniera|2 camere|3 camere|4 camere)\b/, categorySlug: 'imobiliare', subcategorySlug: 'apartamente-vanzare' },
  { pattern: /(inchiriez|chirie).*(casa|vila)|(casa|vila).*(chirie|inchiriat)/, categorySlug: 'imobiliare', subcategorySlug: 'case-chirie' },
  { pattern: /\b(casa|vila)\b/, categorySlug: 'imobiliare', subcategorySlug: 'case-vanzare' },
  { pattern: /\b(teren|intravilan|extravilan|parcela)\b/, categorySlug: 'imobiliare', subcategorySlug: 'terenuri' },
  { pattern: /\b(spatiu comercial|birou|hala|depozit|garaj)\b/, categorySlug: 'imobiliare', subcategorySlug: 'spatii-comerciale' },

  { pattern: /\b(jante|anvelope|cauciucuri)\b/, categorySlug: 'piese-accesorii', subcategorySlug: 'jante-anvelope' },
  { pattern: /\b(dezmembrari|far|bara|motor|turbina|alternator|piesa)\b/, categorySlug: 'piese-accesorii', subcategorySlug: 'piese-auto' },

  { pattern: /\b(electrician|instalator|instalatii|zugrav|rigips|centrala|meserias|acoperis)\b/, categorySlug: 'servicii', subcategorySlug: 'reparatii' },
  { pattern: /\b(tractari|transport marfa|mutari|vulcanizare)\b/, categorySlug: 'servicii', subcategorySlug: 'auto-transport' },
  { pattern: /\b(meditatii|cursuri|traduceri)\b/, categorySlug: 'servicii', subcategorySlug: 'meditatii' },
  { pattern: /\b(curatenie|fotograf|dj|evenimente)\b/, categorySlug: 'servicii', subcategorySlug: 'curatenie' },

  { pattern: /\b(sofer|curier|livrator)\b/, categorySlug: 'locuri-de-munca', subcategorySlug: 'soferi-curierat' },
  { pattern: /\b(angajam|job|casier|vanzator|ospatar|bucatar)\b/, categorySlug: 'locuri-de-munca', subcategorySlug: 'vanzari-comercial' },

  { pattern: /\b(canapea|pat|dulap|masa|scaun|birou|mobila|saltea)\b/, categorySlug: 'casa-gradina', subcategorySlug: 'mobilier' },
  { pattern: /\b(frigider|masina de spalat|espressor|aragaz|cuptor|aspirator|aer conditionat)\b/, categorySlug: 'casa-gradina', subcategorySlug: 'electrocasnice' },

  { pattern: /\b(bicicleta|mtb|trotineta)\b/, categorySlug: 'sport-timp-liber', subcategorySlug: 'biciclete' },
  { pattern: /\b(carucior|scaun auto|patut)\b/, categorySlug: 'mama-copil', subcategorySlug: 'carucioare' },
  { pattern: /\b(adoptie|adopta|pisicuta|catel)\b/, categorySlug: 'animale', subcategorySlug: 'adoptii' },
  { pattern: /\b(tractor|motocultor|combina)\b/, categorySlug: 'agro-industrie', subcategorySlug: 'utilaje' },
  { pattern: /\b(bormasina|flex|makita|stihl|dewalt|drujba)\b/, categorySlug: 'casa-gradina', subcategorySlug: 'scule' },
  { pattern: /\b(chitara|pian|vioara|vinil|carte|manual|roman)\b/, categorySlug: 'carti-muzica-arta', subcategorySlug: 'carti-reviste-manuale' },
  { pattern: /\b(cazare|regim hotelier|cabana|pensiune|sejur)\b/, categorySlug: 'cazare-turism', subcategorySlug: 'cazare-regim-hotelier' },
];

export function suggestCategoryFromTitle(title: string): CategorySuggestion | null {
  const n = normalizeRo(title);
  if (n.length < 3) return null;
  for (const rule of KEYWORD_SUGGESTIONS) {
    if (rule.pattern.test(n)) {
      const cat = getCategoryBySlug(rule.categorySlug);
      const sub = cat?.subcategories.find((s) => s.slug === rule.subcategorySlug);
      if (cat && sub) {
        return {
          categorySlug: cat.slug,
          categoryName: cat.name,
          subcategorySlug: sub.slug,
          subcategoryName: sub.name,
        };
      }
    }
  }
  return null;
}

export function getDisplayFieldLabel(label: string): string {
  return label.replace(/\s*\((opțional|optional)\)\s*$/i, '').trim();
}

