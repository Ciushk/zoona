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
  'Gri',
  'Bleumarin',
  'Albastru',
  'Bej',
  'Maro',
  'Verde',
  'Roșu',
  'Roz',
  'Multicolor',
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
    description: 'Mașini rulate, motociclete și autoutilitare din zona ta, cu probă pe loc.',
    subcategories: [
      {
        slug: 'autoturisme',
        name: 'Autoturisme',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'brand', label: 'Marcă', type: 'select', options: POPULAR_AUTO_BRANDS, required: true, filterable: true, showOnCard: true },
          { key: 'model', label: 'Model', type: 'text', placeholder: 'ex. Golf, Duster, Seria 3', required: true },
          { key: 'year', label: 'An fabricație', type: 'number', placeholder: '2018', required: true, filterable: true, showOnCard: true },
          { key: 'km', label: 'Kilometraj', type: 'number', unit: 'km', placeholder: '125000', required: true, filterable: true, showOnCard: true },
          { key: 'fuel', label: 'Combustibil', type: 'chips', options: ['Benzină', 'Diesel', 'Hibrid', 'Plug-in Hybrid', 'Electric', 'GPL'], required: true, filterable: true },
          { key: 'gearbox', label: 'Cutie de viteze', type: 'chips', options: ['Manuală', 'Automată'], required: true, filterable: true },
          { key: 'body_type', label: 'Caroserie', type: 'select', options: ['Sedan', 'Hatchback', 'Break', 'SUV', 'Coupe', 'Cabrio', 'Monovolum', 'Pickup'], required: true, filterable: true },
          { key: 'engine_cc', label: 'Capacitate cilindrică', type: 'number', unit: 'cm³', placeholder: '1598' },
          { key: 'power_hp', label: 'Putere', type: 'number', unit: 'CP', placeholder: '115' },
          { key: 'emission_norm', label: 'Normă poluare', type: 'select', options: ['Euro 6', 'Euro 5', 'Euro 4', 'Euro 3', 'Electric'], filterable: true },
          { key: 'vehicle_state', label: 'Stare', type: 'chips', options: ['Utilizat', 'Nou'], required: true, filterable: true },
          { key: 'steering_wheel', label: 'Volan', type: 'chips', options: ['Stânga', 'Dreapta'] },
          { key: 'registered_ro', label: 'Înmatriculat RO', type: 'chips', options: ['Înmatriculat', 'Neînmatriculat'], filterable: true },
          { key: 'vin', label: 'Serie șasiu VIN (opțional)', type: 'text', placeholder: 'Crește încrederea cumpărătorilor' },
        ],
      },
      {
        slug: 'motociclete',
        name: 'Motociclete, Scutere & ATV',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'moto_type', label: 'Tip', type: 'select', options: ['Motocicletă', 'Scuter', 'ATV / UTV', 'Enduro / Cross'], required: true, filterable: true, showOnCard: true },
          { key: 'brand', label: 'Marcă', type: 'select', options: MOTO_BRANDS, required: true, filterable: true, showOnCard: true },
          { key: 'model', label: 'Model', type: 'text', placeholder: 'ex. MT-07, CBR600RR, CForce 520', required: true },
          { key: 'year', label: 'An fabricație', type: 'number', placeholder: '2020', required: true, filterable: true, showOnCard: true },
          { key: 'km', label: 'Kilometraj', type: 'number', unit: 'km', placeholder: '14000', required: true, filterable: true },
          { key: 'engine_cc', label: 'Capacitate motor', type: 'number', unit: 'cm³', placeholder: '689' },
          { key: 'power_hp', label: 'Putere', type: 'number', unit: 'CP', placeholder: '73' },
          { key: 'fuel', label: 'Combustibil', type: 'chips', options: ['Benzină', 'Electric'], filterable: true },
          { key: 'transmission', label: 'Transmisie', type: 'select', options: ['Manuală', 'Automată', 'CVT'] },
          { key: 'vehicle_state', label: 'Stare', type: 'chips', options: ['Utilizat', 'Nou'], required: true, filterable: true },
          { key: 'registered_ro', label: 'Înmatriculat', type: 'chips', options: ['Da', 'Nu'] },
          { key: 'features', label: 'Dotări', type: 'multiselect', options: ['ABS', 'Control tracțiune', 'Far LED', 'Keyless', 'Pilot automat', 'Topcase/Genți'] },
        ],
      },
      {
        slug: 'autoutilitare',
        name: 'Autoutilitare & Camioane',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'vehicle_type', label: 'Tip vehicul', type: 'select', options: ['Dubă / Van', 'Camionetă 3.5t', 'Camion', 'Rulotă / Autorulotă', 'Remorcă'], required: true, filterable: true, showOnCard: true },
          { key: 'brand', label: 'Marcă', type: 'select', options: UTILITY_BRANDS, required: true, filterable: true, showOnCard: true },
          { key: 'model', label: 'Model', type: 'text', placeholder: 'ex. Sprinter, Transit, Daily' },
          { key: 'year', label: 'An fabricație', type: 'number', placeholder: '2019', required: true, filterable: true, showOnCard: true },
          { key: 'km', label: 'Kilometraj', type: 'number', unit: 'km', placeholder: '210000', required: true, filterable: true },
          { key: 'fuel', label: 'Combustibil', type: 'select', options: ['Diesel', 'Benzină', 'Electric', 'Hibrid', 'GPL'], required: true, filterable: true },
          { key: 'gearbox', label: 'Cutie de viteze', type: 'chips', options: ['Manuală', 'Automată'], filterable: true },
          { key: 'payload_kg', label: 'Sarcină utilă', type: 'number', unit: 'kg', placeholder: '1300' },
          { key: 'max_weight_kg', label: 'Masă maximă autorizată', type: 'number', unit: 'kg', placeholder: '3500' },
          { key: 'emission_norm', label: 'Normă poluare', type: 'select', options: ['Euro 6', 'Euro 5', 'Euro 4', 'Euro 3', 'Electric'] },
          { key: 'vehicle_state', label: 'Stare', type: 'chips', options: ['Utilizat', 'Nou'], required: true },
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
    description: 'Apartamente, garsoniere, case, terenuri și spații comerciale direct de la proprietari sau agenții.',
    subcategories: [
      {
        slug: 'apartamente-vanzare',
        name: 'Apartamente & Garsoniere de vânzare',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'rooms', label: 'Număr camere', type: 'chips', options: ['Garsonieră', '2 camere', '3 camere', '4+ camere'], required: true, filterable: true, showOnCard: true },
          { key: 'surface_sqm', label: 'Suprafață utilă', type: 'number', unit: 'm²', placeholder: '56', required: true, filterable: true, showOnCard: true },
          { key: 'compartment', label: 'Compartimentare', type: 'select', options: ['Decomandat', 'Semidecomandat', 'Nedecomandat', 'Circular', 'Vagon'], required: true, filterable: true },
          { key: 'floor', label: 'Etaj', type: 'select', options: ['Demisol', 'Parter', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '10+', 'Mansardă', 'Ultimul etaj'], required: true, filterable: true },
          { key: 'year_built', label: 'An construcție', type: 'number', placeholder: '2018' },
          { key: 'furnished', label: 'Mobilat / Utilat', type: 'chips', options: ['Nemobilat', 'Parțial mobilat', 'Complet mobilat'], filterable: true },
          { key: 'heating', label: 'Încălzire', type: 'select', options: ['Centrală proprie', 'Termoficare', 'Încălzire în pardoseală', 'Electric'] },
          { key: 'parking', label: 'Loc de parcare', type: 'chips', options: ['Da', 'Nu'], filterable: true },
          { key: 'commission', label: 'Comision cumpărător', type: 'chips', options: ['0% / Proprietar', 'Cu comision'], filterable: true },
        ],
      },
      {
        slug: 'apartamente-chirie',
        name: 'Apartamente & Garsoniere de închiriat',
        priceMode: 'rent',
        conditionRequired: false,
        attributes_schema: [
          { key: 'rooms', label: 'Număr camere', type: 'chips', options: ['Garsonieră', '2 camere', '3 camere', '4+ camere'], required: true, filterable: true, showOnCard: true },
          { key: 'surface_sqm', label: 'Suprafață utilă', type: 'number', unit: 'm²', placeholder: '52', required: true, filterable: true, showOnCard: true },
          { key: 'compartment', label: 'Compartimentare', type: 'select', options: ['Decomandat', 'Semidecomandat', 'Nedecomandat', 'Circular', 'Vagon'], required: true, filterable: true },
          { key: 'floor', label: 'Etaj', type: 'select', options: ['Demisol', 'Parter', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '10+', 'Mansardă', 'Ultimul etaj'], required: true },
          { key: 'furnished', label: 'Mobilat / Utilat', type: 'chips', options: ['Nemobilat', 'Parțial mobilat', 'Complet mobilat'], required: true, filterable: true },
          { key: 'heating', label: 'Încălzire', type: 'select', options: ['Centrală proprie', 'Termoficare', 'Încălzire în pardoseală', 'Electric'] },
          { key: 'parking', label: 'Loc de parcare', type: 'chips', options: ['Da', 'Nu'] },
          { key: 'deposit', label: 'Garanție', type: 'select', options: ['1 lună', '2 luni', 'Fără garanție'] },
          { key: 'pets_allowed', label: 'Animale de companie permise', type: 'chips', options: ['Da', 'Nu', 'Negociabil'], filterable: true },
          { key: 'available_from', label: 'Disponibil de la', type: 'text', placeholder: 'ex. Imediat / 1 martie' },
        ],
      },
      {
        slug: 'case-vanzare',
        name: 'Case & Vile de vânzare',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'rooms', label: 'Număr camere', type: 'select', options: ['2', '3', '4', '5', '6+'], required: true, filterable: true, showOnCard: true },
          { key: 'surface_sqm', label: 'Suprafață utilă', type: 'number', unit: 'm²', placeholder: '140', required: true, filterable: true, showOnCard: true },
          { key: 'land_sqm', label: 'Suprafață teren', type: 'number', unit: 'm²', placeholder: '450', required: true, showOnCard: true },
          { key: 'height_regime', label: 'Regim înălțime', type: 'select', options: ['Parter', 'P+1', 'P+M', 'P+1+M', 'P+2'] },
          { key: 'year_built', label: 'An construcție', type: 'number', placeholder: '2021' },
          { key: 'utilities', label: 'Utilități', type: 'multiselect', options: ['Apă', 'Canalizare', 'Gaz', 'Curent', 'Asfalt'] },
          { key: 'furnished', label: 'Mobilat', type: 'chips', options: ['Nemobilat', 'Parțial', 'Complet'], filterable: true },
        ],
      },
      {
        slug: 'case-chirie',
        name: 'Case & Vile de închiriat',
        priceMode: 'rent',
        conditionRequired: false,
        attributes_schema: [
          { key: 'rooms', label: 'Număr camere', type: 'select', options: ['2', '3', '4', '5', '6+'], required: true, filterable: true, showOnCard: true },
          { key: 'surface_sqm', label: 'Suprafață utilă', type: 'number', unit: 'm²', placeholder: '130', required: true, showOnCard: true },
          { key: 'land_sqm', label: 'Suprafață teren', type: 'number', unit: 'm²', placeholder: '350' },
          { key: 'furnished', label: 'Mobilat / Utilat', type: 'chips', options: ['Nemobilat', 'Parțial', 'Complet'], required: true, filterable: true },
          { key: 'deposit', label: 'Garanție', type: 'select', options: ['1 lună', '2 luni', 'Fără garanție'] },
          { key: 'pets_allowed', label: 'Animale permise', type: 'chips', options: ['Da', 'Nu', 'Negociabil'], filterable: true },
        ],
      },
      {
        slug: 'terenuri',
        name: 'Terenuri',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'land_type', label: 'Tip teren', type: 'chips', options: ['Construcții', 'Agricol', 'Pădure', 'Industrial'], required: true, filterable: true, showOnCard: true },
          { key: 'classification', label: 'Clasificare', type: 'chips', options: ['Intravilan', 'Extravilan'], required: true, filterable: true, showOnCard: true },
          { key: 'surface_sqm', label: 'Suprafață', type: 'number', unit: 'm²', placeholder: '600', required: true, filterable: true, showOnCard: true },
          { key: 'street_front_m', label: 'Front stradal', type: 'number', unit: 'm', placeholder: '18' },
          { key: 'utilities', label: 'Utilități la teren', type: 'multiselect', options: ['Curent', 'Gaz', 'Apă', 'Canalizare', 'Drum asfaltat'] },
        ],
      },
      {
        slug: 'spatii-comerciale',
        name: 'Birouri, Spații comerciale & Garaje',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'offer_type', label: 'Tip ofertă', type: 'chips', options: ['Vânzare', 'Închiriere'], required: true, filterable: true, showOnCard: true },
          { key: 'space_type', label: 'Tip spațiu', type: 'select', options: ['Spațiu comercial', 'Birou', 'Hală / Depozit', 'Garaj / Loc parcare'], required: true, filterable: true, showOnCard: true },
          { key: 'surface_sqm', label: 'Suprafață utilă', type: 'number', unit: 'm²', placeholder: '85', required: true, showOnCard: true },
          { key: 'floor', label: 'Etaj / Acces stradal', type: 'select', options: ['Parter / Stradal', 'Demisol', 'Etaj 1', 'Etaj 2+', 'Clădire independentă'] },
        ],
      },
    ],
  },
  {
    id: 'cat-electronice',
    parent_id: null,
    slug: 'electronice-telefoane',
    name: 'Electronice & Telefoane',
    shortName: 'Electronice',
    icon: 'Smartphone',
    description: 'Telefoane, laptopuri, tablete, console, TV și accesorii testate local.',
    subcategories: [
      {
        slug: 'telefoane',
        name: 'Telefoane mobile',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'brand', label: 'Brand', type: 'select', options: ['Apple', 'Samsung', 'Xiaomi', 'Google', 'OnePlus', 'Huawei', 'Motorola', 'Altul'], required: true, filterable: true, showOnCard: true },
          { key: 'model', label: 'Model', type: 'text', placeholder: 'ex. iPhone 14 Pro, Galaxy S24', required: true },
          { key: 'storage', label: 'Stocare', type: 'chips', options: ['64 GB', '128 GB', '256 GB', '512 GB', '1 TB'], required: true, filterable: true, showOnCard: true },
          { key: 'device_state', label: 'Stare', type: 'chips', options: ['Nou sigilat', 'Ca nou', 'Utilizat', 'Pentru piese'], required: true, filterable: true, showOnCard: true },
          { key: 'battery_health', label: 'Sănătate baterie (opțional)', type: 'number', unit: '%', placeholder: '93' },
          { key: 'unlocked', label: 'Liber de rețea', type: 'chips', options: ['Da', 'Blocat'], filterable: true },
          { key: 'warranty', label: 'Garanție', type: 'chips', options: ['Cu garanție', 'Fără garanție'], filterable: true },
          { key: 'color', label: 'Culoare', type: 'text', placeholder: 'ex. Space Black, Albastru' },
        ],
      },
      {
        slug: 'laptopuri',
        name: 'Laptopuri & PC-uri',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'pc_type', label: 'Tip', type: 'chips', options: ['Laptop', 'PC Desktop', 'All-in-One', 'Mini PC'], required: true, filterable: true, showOnCard: true },
          { key: 'brand', label: 'Brand', type: 'select', options: ['Apple', 'Lenovo', 'Dell', 'HP', 'Asus', 'Acer', 'MSI', 'Custom/Altul'], required: true, filterable: true, showOnCard: true },
          { key: 'cpu', label: 'Procesor', type: 'text', placeholder: 'ex. M3, Intel i7-13700H, Ryzen 7' },
          { key: 'ram', label: 'Memorie RAM', type: 'chips', options: ['8 GB', '16 GB', '32 GB', '64 GB+'], required: true, filterable: true, showOnCard: true },
          { key: 'storage', label: 'Stocare', type: 'select', options: ['256 GB SSD', '512 GB SSD', '1 TB SSD', '2 TB+'], required: true, filterable: true },
          { key: 'gpu', label: 'Placă video (opțional)', type: 'text', placeholder: 'ex. RTX 4060, Integrată' },
          { key: 'screen_size', label: 'Diagonală ecran', type: 'select', options: ['13"', '14"', '15.6"', '16"', '17"+', 'Fără ecran'], filterable: true },
          { key: 'device_state', label: 'Stare', type: 'chips', options: ['Nou', 'Ca nou', 'Utilizat'], required: true, filterable: true },
          { key: 'warranty', label: 'Garanție', type: 'chips', options: ['Da', 'Nu'], filterable: true },
        ],
      },
      {
        slug: 'tablete-ereadere',
        name: 'Tablete & eReadere',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'brand', label: 'Brand', type: 'select', options: ['Apple', 'Samsung', 'Lenovo', 'Xiaomi', 'Amazon Kindle', 'Kobo', 'Huawei', 'Altul'], required: true, filterable: true, showOnCard: true },
          { key: 'model', label: 'Model', type: 'text', placeholder: 'ex. iPad Air M1, Galaxy Tab S9', required: true },
          { key: 'storage', label: 'Stocare', type: 'chips', options: ['32 GB', '64 GB', '128 GB', '256 GB', '512 GB+'], filterable: true, showOnCard: true },
          { key: 'connectivity', label: 'Conectivitate', type: 'chips', options: ['Doar Wi-Fi', 'Wi-Fi + Cellular/5G'], filterable: true },
          { key: 'device_state', label: 'Stare', type: 'chips', options: ['Nou', 'Ca nou', 'Utilizat'], required: true, filterable: true },
          { key: 'warranty', label: 'Garanție', type: 'chips', options: ['Da', 'Nu'] },
        ],
      },
      {
        slug: 'console-gaming',
        name: 'Console & Gaming',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'platform', label: 'Platformă', type: 'select', options: ['PlayStation 5', 'PlayStation 4', 'Xbox Series X/S', 'Nintendo Switch', 'PC Gaming', 'VR'], required: true, filterable: true, showOnCard: true },
          { key: 'item_type', label: 'Tip produs', type: 'chips', options: ['Consolă', 'Joc', 'Controller / Accesoriu'], required: true, filterable: true, showOnCard: true },
          { key: 'device_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true },
          { key: 'warranty', label: 'Garanție', type: 'chips', options: ['Da', 'Nu'] },
        ],
      },
      {
        slug: 'tv-audio-foto',
        name: 'TV, Audio & Foto-Video',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'item_type', label: 'Tip produs', type: 'select', options: ['Televizor', 'Boxă / Sistem audio', 'Căști', 'Cameră foto/video', 'Dronă', 'Videoproiector'], required: true, filterable: true, showOnCard: true },
          { key: 'brand', label: 'Brand', type: 'text', placeholder: 'ex. LG, Sony, JBL, Canon, DJI', required: true, filterable: true, showOnCard: true },
          { key: 'key_spec', label: 'Diagonală / Specificație cheie', type: 'text', placeholder: 'ex. 139 cm 4K OLED, 24 MP' },
          { key: 'device_state', label: 'Stare', type: 'chips', options: ['Nou', 'Ca nou', 'Utilizat'], required: true, filterable: true },
          { key: 'warranty', label: 'Garanție', type: 'chips', options: ['Da', 'Nu'] },
        ],
      },
      {
        slug: 'accesorii-telefoane',
        name: 'Accesorii, Componente & Periferice',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'accessory_type', label: 'Tip accesoriu', type: 'select', options: ['Husă / Folie', 'Încărcător / Cablu', 'Smartwatch', 'Monitor', 'Tastatură / Mouse', 'Componentă PC', 'Rețelistică'], required: true, filterable: true, showOnCard: true },
          { key: 'compatibility', label: 'Compatibilitate', type: 'text', placeholder: 'ex. iPhone 14 Pro, USB-C, Universal' },
          { key: 'device_state', label: 'Stare', type: 'chips', options: ['Nou', 'Ca nou', 'Utilizat'], required: true, filterable: true, showOnCard: true },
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
    description: 'Mobilier, electrocasnice, decorațiuni și unelte pentru casa și grădina ta.',
    subcategories: [
      {
        slug: 'mobilier',
        name: 'Mobilier & Decorațiuni',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'room', label: 'Cameră', type: 'select', options: ['Living', 'Dormitor', 'Bucătărie', 'Baie', 'Birou', 'Hol', 'Grădină/Terasă'], required: true, filterable: true, showOnCard: true },
          { key: 'piece_type', label: 'Tip piesă', type: 'text', placeholder: 'ex. Canapea extensibilă, Dulap' },
          { key: 'material', label: 'Material', type: 'text', placeholder: 'ex. Catifea, Lemn masiv, PAL' },
          { key: 'dimensions', label: 'Dimensiuni L×l×H', type: 'text', placeholder: 'ex. 220×90×85 cm' },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true, showOnCard: true },
          { key: 'disassembly', label: 'Necesită demontare', type: 'chips', options: ['Da', 'Nu'] },
        ],
      },
      {
        slug: 'electrocasnice',
        name: 'Electrocasnice mari & mici',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'appliance_type', label: 'Tip aparat', type: 'select', options: ['Mașină de spălat rufe', 'Uscător', 'Frigider / Combină', 'Aragaz / Cuptor', 'Mașină de spălat vase', 'Espressor', 'Aspirator', 'Aer condiționat', 'Altele'], required: true, filterable: true, showOnCard: true },
          { key: 'brand', label: 'Brand', type: 'select', options: ['Bosch', 'Samsung', 'LG', 'Whirlpool', 'Arctic', 'Beko', 'Electrolux', 'DeLonghi', 'Altul'], required: true, filterable: true, showOnCard: true },
          { key: 'energy_class', label: 'Clasă energetică', type: 'select', options: ['A', 'B', 'C', 'D', 'E', 'F', 'Necunoscută'], filterable: true },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true },
          { key: 'warranty', label: 'Garanție', type: 'chips', options: ['Da', 'Nu'] },
        ],
      },
      {
        slug: 'gradina',
        name: 'Grădină, Bricolaj & Materiale',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'garden_type', label: 'Tip', type: 'select', options: ['Mobilier grădină', 'Unelte & Scule', 'Materiale construcții', 'Instalații electrice/sanitare', 'Plante & Semințe'], required: true, filterable: true, showOnCard: true },
          { key: 'brand', label: 'Brand', type: 'text', placeholder: 'ex. Karcher, Dedeman, IKEA' },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true, showOnCard: true },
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
    description: 'Îmbrăcăminte, încălțăminte, ceasuri, genți și accesorii.',
    subcategories: [
      {
        slug: 'imbracaminte',
        name: 'Îmbrăcăminte',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'gender', label: 'Pentru', type: 'chips', options: ['Damă', 'Bărbați', 'Unisex'], required: true, filterable: true, showOnCard: true },
          { key: 'clothing_type', label: 'Categorie articol', type: 'select', options: ['Geacă / Palton', 'Rochie', 'Tricou / Cămașă', 'Pantaloni / Blugi', 'Hanorac / Pulover', 'Costum', 'Sport'], required: true, filterable: true },
          { key: 'size', label: 'Mărime', type: 'chips', options: ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'], required: true, filterable: true, showOnCard: true },
          { key: 'brand', label: 'Brand', type: 'text', placeholder: 'ex. Zara, Nike, Tommy Hilfiger' },
          { key: 'color', label: 'Culoare', type: 'select', options: CLOTHING_COLORS, filterable: true },
          { key: 'season', label: 'Sezon', type: 'select', options: ['Primăvară/Vară', 'Toamnă/Iarnă', 'Toate sezoanele'] },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou cu etichetă', 'Nou fără etichetă', 'Foarte bună', 'Utilizat'], required: true, filterable: true },
        ],
      },
      {
        slug: 'incaltaminte',
        name: 'Încălțăminte',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'gender', label: 'Pentru', type: 'chips', options: ['Damă', 'Bărbați', 'Unisex'], required: true, filterable: true, showOnCard: true },
          { key: 'shoe_type', label: 'Tip', type: 'select', options: ['Adidași / Sneakers', 'Ghete / Cizme', 'Pantofi', 'Sandale', 'Papuci'], required: true, filterable: true },
          { key: 'size', label: 'Mărime EU', type: 'select', options: ['35', '36', '37', '38', '39', '40', '41', '42', '43', '44', '45', '46', '47', '48'], required: true, filterable: true, showOnCard: true },
          { key: 'brand', label: 'Brand', type: 'text', placeholder: 'ex. Nike, Adidas, Timberland' },
          { key: 'color', label: 'Culoare', type: 'select', options: CLOTHING_COLORS, filterable: true },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou cu etichetă', 'Foarte bună', 'Utilizat'], required: true, filterable: true },
        ],
      },
      {
        slug: 'ceasuri-bijuterii',
        name: 'Ceasuri, Genți & Accesorii',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'acc_type', label: 'Tip', type: 'select', options: ['Ceas', 'Geantă / Rucsac', 'Bijuterii', 'Ochelari de soare', 'Parfum / Cosmetice'], required: true, filterable: true, showOnCard: true },
          { key: 'gender', label: 'Pentru', type: 'chips', options: ['Damă', 'Bărbați', 'Unisex'], filterable: true },
          { key: 'brand', label: 'Brand', type: 'text', placeholder: 'ex. Seiko, Michael Kors, Ray-Ban' },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true, showOnCard: true },
        ],
      },
    ],
  },
  {
    id: 'cat-piese',
    parent_id: null,
    slug: 'piese-accesorii',
    name: 'Piese & Accesorii',
    shortName: 'Piese & Accesorii',
    icon: 'Wrench',
    description: 'Piese auto, dezmembrări, jante, anvelope și accesorii auto-moto.',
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
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true, showOnCard: true },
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
    description: 'Oferte de angajare locale și remote pe domenii clare.',
    subcategories: [
      { slug: 'meseriasi-constructori', name: 'Meseriași, Electricieni & Constructori', priceMode: 'salary', conditionRequired: false, attributes_schema: JOB_COMMON_SCHEMA },
      { slug: 'soferi-curierat', name: 'Șoferi, Curierat & Logistică', priceMode: 'salary', conditionRequired: false, attributes_schema: JOB_COMMON_SCHEMA },
      { slug: 'vanzari-comercial', name: 'Vânzări, Casieri & Retail', priceMode: 'salary', conditionRequired: false, attributes_schema: JOB_COMMON_SCHEMA },
      { slug: 'horeca', name: 'HoReCa & Turism', priceMode: 'salary', conditionRequired: false, attributes_schema: JOB_COMMON_SCHEMA },
      { slug: 'it-birou', name: 'IT, Birou & Administrativ', priceMode: 'salary', conditionRequired: false, attributes_schema: JOB_COMMON_SCHEMA },
      { slug: 'alte-joburi', name: 'Alte locuri de muncă', priceMode: 'salary', conditionRequired: false, attributes_schema: JOB_COMMON_SCHEMA },
    ],
  },
  {
    id: 'cat-mama-copil',
    parent_id: null,
    slug: 'mama-copil',
    name: 'Mamă & Copil',
    shortName: 'Mamă & Copil',
    icon: 'Baby',
    description: 'Cărucioare, scaune auto, hăinuțe și jucării bine îngrijite.',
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
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Foarte bună', 'Utilizat'], required: true, filterable: true, showOnCard: true },
        ],
      },
      {
        slug: 'hainute',
        name: 'Haine & Încălțăminte copii',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'gender', label: 'Pentru', type: 'chips', options: ['Fete', 'Băieți', 'Unisex'], required: true, filterable: true, showOnCard: true },
          { key: 'age_group', label: 'Vârstă / Mărime', type: 'select', options: ['0–6 luni', '6–12 luni', '1–2 ani', '2–4 ani', '4–6 ani', '6–10 ani', '10+ ani'], required: true, filterable: true, showOnCard: true },
          { key: 'item_type', label: 'Tip', type: 'select', options: ['Haine', 'Încălțăminte', 'Pachet haine'], filterable: true },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou cu etichetă', 'Foarte bună', 'Utilizat'], required: true, filterable: true },
        ],
      },
      {
        slug: 'jucarii',
        name: 'Jucării & Articole școlare',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'age_group', label: 'Vârstă recomandată', type: 'select', options: ['0–1 an', '1–3 ani', '3–6 ani', '6–10 ani', '10+ ani'], filterable: true, showOnCard: true },
          { key: 'brand', label: 'Brand', type: 'text', placeholder: 'ex. LEGO, Playmobil' },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true, showOnCard: true },
        ],
      },
    ],
  },
  {
    id: 'cat-sport',
    parent_id: null,
    slug: 'sport-timp-liber',
    name: 'Sport & Timp liber',
    shortName: 'Sport & Timp liber',
    icon: 'Bike',
    description: 'Biciclete, trotinete, fitness, camping, cărți și instrumente muzicale.',
    subcategories: [
      {
        slug: 'biciclete',
        name: 'Biciclete & Trotinete',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'bike_type', label: 'Tip', type: 'select', options: ['MTB', 'Șosea / Gravel', 'Oraș / Trekking', 'Bicicletă electrică', 'Bicicletă copii', 'Trotinetă electrică', 'Trotinetă clasică'], required: true, filterable: true, showOnCard: true },
          { key: 'brand', label: 'Brand', type: 'text', placeholder: 'ex. Rockrider, Cube, Scott, Xiaomi' },
          { key: 'wheel_size', label: 'Dimensiune roți', type: 'select', options: ['16"-20"', '24"', '26"', '27.5"', '28"', '29"'], filterable: true },
          { key: 'frame_size', label: 'Mărime cadru', type: 'chips', options: ['S', 'M', 'L', 'XL', 'Universal'], filterable: true, showOnCard: true },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true },
        ],
      },
      {
        slug: 'fitness',
        name: 'Fitness, Camping & Sporturi',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'sport_domain', label: 'Sport / Domeniu', type: 'select', options: ['Fitness & Haltere', 'Camping & Drumeții', 'Pescuit', 'Ski & Snowboard', 'Fotbal / Tenis', 'Sporturi de apă'], required: true, filterable: true, showOnCard: true },
          { key: 'brand', label: 'Brand', type: 'text', placeholder: 'ex. Decathlon, Salomon, Quechua' },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true, showOnCard: true },
        ],
      },
      {
        slug: 'carti-muzica-arta',
        name: 'Cărți, Muzică & Obiecte de colecție',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'media_type', label: 'Tip', type: 'chips', options: ['Cărți', 'Instrumente muzicale', 'Viniluri / CD', 'Artă & Colecții', 'Bilete evenimente'], required: true, filterable: true, showOnCard: true },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true, showOnCard: true },
        ],
      },
    ],
  },
  {
    id: 'cat-servicii',
    parent_id: null,
    slug: 'servicii',
    name: 'Servicii',
    shortName: 'Servicii',
    icon: 'Sparkles',
    description: 'Meseriași, reparații, transport, meditații și servicii locale.',
    subcategories: [
      {
        slug: 'reparatii',
        name: 'Meseriași, Electricieni & Instalații',
        priceMode: 'service',
        conditionRequired: false,
        attributes_schema: [
          { key: 'specialization', label: 'Specializare', type: 'multiselect', options: ['Instalații electrice', 'Tablouri electrice', 'Fotovoltaice', 'Instalații sanitare', 'Centrale termice', 'Zugrăveli & Finisaje', 'Rigips', 'Acoperișuri', 'Tâmplărie / Termopane', 'Aer condiționat', 'Altele'], required: true, filterable: true, showOnCard: true },
          { key: 'coverage', label: 'Deplasare în județ', type: 'chips', options: ['Doar în oraș', 'Tot județul', 'Național'], filterable: true, showOnCard: true },
          { key: 'invoice', label: 'Emite factură', type: 'chips', options: ['Da', 'Nu'], filterable: true },
          { key: 'availability', label: 'Program', type: 'text', placeholder: 'ex. L–S 08:00–19:00' },
          { key: 'emergency_24_7', label: 'Urgențe 24/7', type: 'boolean' },
        ],
      },
      {
        slug: 'auto-transport',
        name: 'Auto, Tractări & Transport marfă',
        priceMode: 'service',
        conditionRequired: false,
        attributes_schema: [
          { key: 'service_type', label: 'Tip serviciu', type: 'select', options: ['Transport marfă / Mutări', 'Tractări auto', 'Mecanică / Diagnoză', 'Detailing auto', 'Vulcanizare'], required: true, filterable: true, showOnCard: true },
          { key: 'invoice', label: 'Emite factură', type: 'chips', options: ['Da', 'Nu'], filterable: true },
          { key: 'availability', label: 'Program', type: 'text', placeholder: 'ex. Non-stop / L–V 08:00–18:00' },
        ],
      },
      {
        slug: 'meditatii',
        name: 'Meditații, Cursuri & Traduceri',
        priceMode: 'service',
        conditionRequired: false,
        attributes_schema: [
          { key: 'subject', label: 'Domeniu', type: 'select', options: ['Matematică', 'Română', 'Limbi străine', 'Informatică', 'Muzică', 'Evaluare / BAC', 'Traduceri'], required: true, filterable: true, showOnCard: true },
          { key: 'format', label: 'Format', type: 'chips', options: ['Față în față', 'Online', 'Ambele'], required: true, filterable: true, showOnCard: true },
          { key: 'level', label: 'Nivel', type: 'multiselect', options: ['Primar', 'Gimnaziu', 'Liceu', 'Adulți'] },
        ],
      },
      {
        slug: 'curatenie',
        name: 'Curățenie, Evenimente & Alte servicii',
        priceMode: 'service',
        conditionRequired: false,
        attributes_schema: [
          { key: 'service_type', label: 'Tip serviciu', type: 'select', options: ['Curățenie locuințe/birouri', 'Foto / Video evenimente', 'DJ / Formație', 'Contabilitate / Juridic', 'Web / IT', 'Altele'], required: true, filterable: true, showOnCard: true },
          { key: 'invoice', label: 'Emite factură', type: 'chips', options: ['Da', 'Nu'], filterable: true },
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
    description: 'Adopții responsabile, animale de companie și accesorii.',
    subcategories: [
      {
        slug: 'adoptii',
        name: 'Adopții responsabile',
        priceMode: 'adoption',
        conditionRequired: false,
        attributes_schema: [
          { key: 'species', label: 'Specie', type: 'chips', options: ['Câine', 'Pisică', 'Alt animal'], required: true, filterable: true, showOnCard: true },
          { key: 'age', label: 'Vârstă', type: 'select', options: ['Pui < 6 luni', 'Tânăr 6–18 luni', 'Adult', 'Senior'], required: true, filterable: true, showOnCard: true },
          { key: 'gender', label: 'Gen', type: 'chips', options: ['Mascul', 'Femelă'], filterable: true },
          { key: 'vaccinated', label: 'Vaccinat / Deparazitat', type: 'chips', options: ['Da', 'Nu', 'Parțial'] },
          { key: 'sterilized', label: 'Sterilizat', type: 'chips', options: ['Da', 'Nu'] },
        ],
      },
      {
        slug: 'animale-companie',
        name: 'Animale de companie',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'species', label: 'Specie', type: 'chips', options: ['Câine', 'Pisică', 'Pasăre', 'Rozător', 'Pești/Acvaristică'], required: true, filterable: true, showOnCard: true },
          { key: 'breed', label: 'Rasă', type: 'text', placeholder: 'ex. Bichon, British Shorthair', required: true },
          { key: 'age', label: 'Vârstă', type: 'select', options: ['Pui < 6 luni', 'Tânăr 6–18 luni', 'Adult'], filterable: true },
          { key: 'gender', label: 'Gen', type: 'chips', options: ['Mascul', 'Femelă'], required: true },
          { key: 'microchip', label: 'Microcip / Carnet sănătate', type: 'chips', options: ['Da', 'Nu'], required: true, showOnCard: true },
          { key: 'pedigree', label: 'Pedigree', type: 'chips', options: ['Da', 'Nu'] },
        ],
      },
      {
        slug: 'accesorii-animale',
        name: 'Hrană & Accesorii animale',
        priceMode: 'sale_or_free',
        conditionRequired: false,
        attributes_schema: [
          { key: 'for_pet', label: 'Pentru', type: 'chips', options: ['Câini', 'Pisici', 'Păsări', 'Acvaristică', 'Altele'], required: true, filterable: true, showOnCard: true },
          { key: 'item_type', label: 'Tip produs', type: 'select', options: ['Hrană', 'Cușcă / Transport', 'Jucării', 'Lesă / Ham', 'Altele'], filterable: true },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true, showOnCard: true },
        ],
      },
    ],
  },
  {
    id: 'cat-agro',
    parent_id: null,
    slug: 'agro-industrie',
    name: 'Agro & Industrie',
    shortName: 'Agro & Industrie',
    icon: 'Tractor',
    description: 'Utilaje agricole, scule profesionale și produse locale.',
    subcategories: [
      {
        slug: 'utilaje',
        name: 'Utilaje agricole & industriale',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'machine_type', label: 'Tip', type: 'select', options: ['Tractor', 'Combină', 'Remorcă agricolă', 'Motocultor', 'Utilaj construcții', 'Echipament HoReCa'], required: true, filterable: true, showOnCard: true },
          { key: 'brand', label: 'Marcă', type: 'text', placeholder: 'ex. John Deere, Claas, Kubota' },
          { key: 'year', label: 'An fabricație', type: 'number', placeholder: '2016', filterable: true, showOnCard: true },
          { key: 'hours_worked', label: 'Ore de lucru', type: 'number', unit: 'ore', placeholder: '3200' },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true },
        ],
      },
      {
        slug: 'scule',
        name: 'Scule, Unelte & Echipamente profesionale',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'brand', label: 'Brand', type: 'text', placeholder: 'ex. Makita, Bosch Pro, DeWalt, Stihl', showOnCard: true },
          { key: 'power_source', label: 'Alimentare', type: 'chips', options: ['Acumulator', 'Electric 220V', 'Benzină', 'Diesel', 'Pneumatic', 'Manual'], required: true, filterable: true, showOnCard: true },
          { key: 'item_state', label: 'Stare', type: 'chips', options: ['Nou', 'Utilizat'], required: true, filterable: true },
        ],
      },
      {
        slug: 'produse-locale',
        name: 'Produse locale & Zootehnie',
        priceMode: 'sale',
        conditionRequired: false,
        attributes_schema: [
          { key: 'product_type', label: 'Tip', type: 'select', options: ['Legume & Fructe', 'Miere & Apicultură', 'Lactate / Carne', 'Cereale & Furaje', 'Pomi & Plante', 'Animale fermă'], required: true, filterable: true, showOnCard: true },
          { key: 'unit_sale', label: 'Unitate vânzare', type: 'text', placeholder: 'ex. kg, borcan, balot', showOnCard: true },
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

export function getSubcategoryBySlug(
  categorySlugOrId?: string | null,
  subcategorySlug?: string | null
): Subcategory | undefined {
  if (!subcategorySlug) return undefined;
  if (categorySlugOrId) {
    const cat =
      CATEGORIES.find((c) => c.slug === categorySlugOrId || c.id === categorySlugOrId);
    const found = cat?.subcategories.find((s) => s.slug === subcategorySlug);
    if (found) return found;
  }
  for (const cat of CATEGORIES) {
    const found = cat.subcategories.find((s) => s.slug === subcategorySlug);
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
  { pattern: /\b(bormasina|flex|makita|stihl|dewalt|drujba)\b/, categorySlug: 'agro-industrie', subcategorySlug: 'scule' },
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
