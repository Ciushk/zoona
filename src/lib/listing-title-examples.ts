import { normalizeSubcategorySlug, resolveListingCategory } from './categories';

export const GENERIC_LISTING_TITLE_EXAMPLE = 'Numele produsului, marcă, caracteristică principală, stare';

export const LISTING_TITLE_EXAMPLES: Record<
  string,
  { example: string; subcategories: Record<string, string> }
> = {
  'auto-moto': {
    example: 'VW Golf 7 1.6 TDI, 2016, 180.000 km',
    subcategories: {
      autoturisme: 'VW Golf 7 1.6 TDI, 2016, 180.000 km',
      motociclete: 'Yamaha MT-07, 689 cmc, 2020, 14.000 km',
      autoutilitare: 'Ford Transit 2.0 TDCi, 2018, 165.000 km, stare bună',
      'remorci-rulote': 'Remorcă monoax Martz 750 kg, 2021, stare foarte bună',
      'barci-ambarcatiuni': 'Barcă Faro 380 cu motor Suzuki 25 CP, stare bună',
      'inchirieri-auto': 'Închiriere Dacia Duster 4x4, 2023, fără șofer',
    },
  },
  'piese-accesorii': {
    example: 'Far dreapta VW Golf 7 Hella, original, stare bună',
    subcategories: {
      'piese-auto': 'Far dreapta VW Golf 7 Hella, original, stare bună',
      'jante-anvelope': '4 anvelope iarnă Michelin 205/55 R16, stare foarte bună',
      'accesorii-auto': 'Suport biciclete Thule pentru portbagaj, 3 biciclete, ca nou',
      'piese-moto-atv': 'Evacuare Akrapovič Yamaha MT-07, originală, stare bună',
      'uleiuri-chimicale': 'Ulei motor Castrol Edge 5W-30, 5 l, sigilat',
      'piese-utilaje-comerciale': 'Turbosuflantă MAN TGX D2676, recondiționată',
    },
  },
  imobiliare: {
    example: 'Apartament 2 camere, 54 mp, zona Centru',
    subcategories: {
      'apartamente-vanzare': 'Apartament 2 camere, 54 mp, zona Centru',
      'apartamente-chirie': 'Apartament 2 camere de închiriat, 58 mp, mobilat',
      'case-vanzare': 'Casă 4 camere, 140 mp, curte 500 mp, renovată',
      'case-chirie': 'Casă 3 camere de închiriat, 110 mp, mobilată, cu curte',
      'camere-inchiriat': 'Cameră de închiriat, 16 mp, mobilată, aproape de centru',
      terenuri: 'Teren intravilan 600 mp, deschidere 20 m, cu utilități',
      'spatii-comerciale': 'Spațiu comercial stradal 85 mp, vitrină mare, zona Centru',
      'depozite-hale': 'Hală industrială 450 mp, acces TIR, stare bună',
      'garaje-parcari': 'Garaj zidit 22 mp, ușă automată, zona Centru',
    },
  },
  'electronice-telefoane': {
    example: 'Samsung Galaxy S23, 256 GB, ca nou',
    subcategories: {
      telefoane: 'Samsung Galaxy S23, 256 GB, ca nou',
      laptopuri: 'Laptop Lenovo ThinkPad T14, 16 GB RAM, SSD 512 GB, stare bună',
      'componente-pc': 'Placă video MSI RTX 3060, 12 GB, stare foarte bună',
      'tablete-ereadere': 'Tabletă Samsung Galaxy Tab S8, 128 GB, Wi-Fi, ca nouă',
      'smartwatch-wearables': 'Ceas Garmin Forerunner 255, GPS, stare foarte bună',
      'console-gaming': 'Consolă PlayStation 5, 825 GB, 2 controllere, stare bună',
      'tv-audio-foto': 'Televizor LG OLED C2, 55 inch, 4K, stare foarte bună',
      electrocasnice: 'Mașină de spălat Bosch Serie 6, 8 kg, stare foarte bună',
      'accesorii-telefoane': 'Încărcător Anker USB-C 65 W, nou, sigilat',
      'drone-casa-inteligenta': 'Dronă DJI Mini 3, 4K, 3 baterii, stare foarte bună',
    },
  },
  'casa-gradina': {
    example: 'Canapea extensibilă gri, 3 locuri',
    subcategories: {
      mobilier: 'Canapea extensibilă gri, 3 locuri',
      'textile-decoratiuni': 'Covor din lână 200 x 300 cm, bej, stare foarte bună',
      'bucatarie-vesela': 'Set oale Tefal inox, 10 piese, stare foarte bună',
      gradina: 'Set mobilier grădină ratan, masă și 4 scaune, ca nou',
      scule: 'Mașină de găurit Bosch Professional 18V, 2 acumulatori, bună',
      'materiale-constructii': 'Gresie porțelanată gri 60 x 60 cm, 25 mp, nouă',
      'incalzire-aer-conditionat': 'Aer condiționat Daikin 12000 BTU, inverter, stare bună',
    },
  },
  'moda-frumusete': {
    example: 'Jachetă Zara din denim, mărimea M, ca nouă',
    subcategories: {
      'haine-femei': 'Jachetă Zara din denim, mărimea M, ca nouă',
      'haine-barbati': 'Geacă de iarnă Tommy Hilfiger, mărimea L, stare foarte bună',
      'incaltaminte-femei': 'Ghete piele ecologică Aldo, mărimea 38, stare foarte bună',
      'incaltaminte-barbati': 'Adidași Nike Air Max 90, mărimea 43, ca noi',
      'genti-rucsacuri': 'Troler Samsonite cabină 55 cm, stare foarte bună',
      'ceasuri-bijuterii-accesorii': 'Ceas Casio G-Shock negru, original, stare bună',
      'cosmetice-parfumuri': 'Parfum Dior Sauvage, 100 ml, nou, sigilat',
    },
  },
  'mama-copil': {
    example: 'Cărucior Cybex Priam 2 în 1, gri, stare foarte bună',
    subcategories: {
      carucioare: 'Cărucior Cybex Priam 2 în 1, gri, stare foarte bună',
      hainute: 'Combinezon iarnă H&M, 2-3 ani, stare foarte bună',
      jucarii: 'Set LEGO City stație de pompieri, complet, stare bună',
      'camera-copilului': 'Pătuț IKEA Gulliver din lemn, 60 x 120 cm, stare bună',
      'articole-scolare': 'Ghiozdan ergonomic Herlitz pentru clasa I, ca nou',
      'hranire-ingrijire-siguranta': 'Monitor video bebeluși Philips Avent, ecran 5 inch, bun',
      'haine-gravide': 'Rochie de sarcină Mamalicious, mărimea M, ca nouă',
    },
  },
  'sport-timp-liber': {
    example: 'Bicicletă MTB Trek Marlin 7, cadru M, stare foarte bună',
    subcategories: {
      biciclete: 'Bicicletă MTB Trek Marlin 7, cadru M, stare foarte bună',
      'trotinete-role-skateboard': 'Trotinetă electrică Xiaomi 4 Pro, autonomie 55 km, bună',
      fitness: 'Bandă de alergare Technogym Run, pliabilă, stare bună',
      'camping-drumetie': 'Cort Quechua 3 persoane, impermeabil, stare foarte bună',
      'sporturi-iarna': 'Schiuri Rossignol Experience 80, 170 cm, cu legături, bune',
      'sporturi-echipa': 'Rachetă tenis Wilson Blade 98, mărimea 2, stare bună',
      'pescuit-vanatoare': 'Lansetă Shimano Catana 2,70 m cu mulinetă, stare bună',
    },
  },
  'carti-muzica-arta': {
    example: 'Roman „Enigma Otiliei”, ediție Humanitas, stare bună',
    subcategories: {
      'carti-reviste-manuale': 'Roman „Enigma Otiliei”, ediție Humanitas, stare bună',
      'muzica-filme-boardgames': 'Joc de societate Catan, ediția română, complet, ca nou',
      'instrumente-muzicale': 'Chitară acustică Yamaha F310, cu husă, stare foarte bună',
      'arta-antichitati': 'Tablou pictat în ulei, peisaj marin 60 x 80 cm, cu ramă',
      'hobby-handmade': 'Set acuarele Winsor & Newton, 24 culori, nou',
      'bilete-vouchere': '2 bilete concert acces general, transfer oficial',
    },
  },
  servicii: {
    example: 'Electrician autorizat ANRE, instalații și reparații',
    subcategories: {
      reparatii: 'Electrician autorizat ANRE, instalații și reparații',
      'reparatii-electronice': 'Reparații telefoane și laptopuri, diagnosticare gratuită',
      'auto-transport': 'Service auto pentru diagnoză și reparații, toate mărcile',
      'mutari-mobila-comanda': 'Servicii mutări apartamente, cu demontare mobilă',
      curatenie: 'Curățenie generală apartamente și birouri, cu materiale',
      'beauty-ingrijire': 'Manichiură semipermanentă și pedichiură la salon',
      'evenimente-foto-video': 'Fotograf și cameraman pentru nunți și botezuri',
      meditatii: 'Meditații matematică pentru clasele V-VIII, online',
      'it-web-design': 'Creare site web de prezentare, design personalizat',
      'ingrijire-animale-alte-servicii': 'Îngrijire vârstnici la domiciliu, program de zi',
    },
  },
  animale: {
    example: 'Pui Labrador, 2 luni, vaccinați',
    subcategories: {
      caini: 'Pui Labrador, 2 luni, vaccinați',
      pisici: 'Pisoaică British Shorthair, 3 luni, vaccinată',
      adoptii: 'Cățel de 1 an pentru adopție, vaccinat și sterilizat',
      'pasari-pesti-alte': 'Pereche papagali peruși, 6 luni, cu colivie',
      'accesorii-animale': 'Cușcă transport Trixie pentru câini medii, stare bună',
      'servicii-animale': 'Salon îngrijire câini și pisici, tuns și toaletaj',
    },
  },
  'agro-industrie': {
    example: 'Tractor John Deere 6120M, 2018, 3.200 ore, stare bună',
    subcategories: {
      utilaje: 'Motocultor Ruris 731K, 8,5 CP, stare foarte bună',
      'tractoare-combine': 'Tractor John Deere 6120M, 2018, 3.200 ore, stare bună',
      'piese-accesorii-utilaje': 'Plug reversibil Kverneland 3 trupițe, stare bună',
      'animale-ferma': 'Găini ouătoare tinere, 6 luni, vaccinate',
      'cereale-seminte-plante': 'Grâu de consum, 2026, 2 tone, curat',
      'produse-locale': 'Miere polifloră naturală de la stupină, borcan 1 kg',
      'echipamente-horeca': 'Vitrină frigorifică profesională 1,5 m, stare bună',
    },
  },
  'cazare-turism': {
    example: 'Apartament regim hotelier 2 camere, 4 persoane, cu parcare',
    subcategories: {
      'cazare-regim-hotelier': 'Apartament regim hotelier 2 camere, 4 persoane, cu parcare',
      'cazare-muncitori': 'Cazare muncitori, 6 locuri, bucătărie și baie comună',
      'cabane-vile-vacanta': 'Cabană 8 persoane, jacuzzi și grătar, zona Brașov',
      'sejururi-pachete': 'Sejur Mamaia 3 nopți, 2 persoane, demipensiune',
    },
  },
};

export function getListingTitleExample(
  categorySlugOrId?: string | null,
  subcategorySlug?: string | null
): string {
  if (!categorySlugOrId) return GENERIC_LISTING_TITLE_EXAMPLE;
  const resolved = resolveListingCategory(categorySlugOrId, subcategorySlug);
  const entry = LISTING_TITLE_EXAMPLES[resolved.categorySlug];
  if (!entry) return GENERIC_LISTING_TITLE_EXAMPLE;
  const sub = normalizeSubcategorySlug(resolved.subcategorySlug);
  return (sub && entry.subcategories[sub]) || entry.example;
}
