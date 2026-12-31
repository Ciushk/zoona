import { getCategoryById, getCategoryBySlug, getSubcategoryBySlug } from './categories';
import type { InteractionMode } from './types';
import { getListingTitleExample } from './listing-title-examples';

export interface SafetySectionCopy {
  title: string;
  greenTitle: string;
  greenBody: string;
  courierBody?: string;
  tips: string[];
}

export interface CategoryUxConfig {
  interactionMode: InteractionMode;
  showCourierOption: boolean;
  courierOptionLabel: string;
  showGenericCondition: boolean;
  sellerLabel: string;
  sellerTypeSectionLabel: string;
  audienceLabel: string;
  photosSectionTitle: string;
  titlePlaceholder: string;
  descriptionPlaceholder: string;
  autoDescriptionFallback: (title: string, city: string) => string;
  defaultChatMessage: string;
  priceSectionTitle: string;
  detailsSectionTitle: string;
  getSafetySection: (opts: {
    city: string;
    workMode?: string;
    shipsByCourier?: boolean;
  }) => SafetySectionCopy;
}

const OWN_STATE_KEYS = new Set(['device_state', 'item_state', 'vehicle_state']);

export function resolveInteractionMode(
  categoryIdOrSlug?: string | null,
  subcategorySlug?: string | null
): InteractionMode {
  const cat =
    getCategoryById(categoryIdOrSlug || '') || getCategoryBySlug(categoryIdOrSlug || '');
  const sub = cat && subcategorySlug ? getSubcategoryBySlug(cat.slug, subcategorySlug) : undefined;
  return sub?.interactionMode || cat?.defaultInteractionMode || 'product';
}

export function getCategoryUx(
  categoryIdOrSlug?: string | null,
  subcategorySlug?: string | null
): CategoryUxConfig {
  const cat =
    getCategoryById(categoryIdOrSlug || '') || getCategoryBySlug(categoryIdOrSlug || '');
  const sub = cat && subcategorySlug ? getSubcategoryBySlug(cat.slug, subcategorySlug) : undefined;
  const mode = sub?.interactionMode || cat?.defaultInteractionMode || 'product';

  const hasOwnStateAttr = Boolean(
    sub?.attributes_schema?.some((f) => OWN_STATE_KEYS.has(f.key))
  );

  const isNonConditionMode =
    mode === 'property_sale' ||
    mode === 'property_rent' ||
    mode === 'stay' ||
    mode === 'property_mixed' ||
    mode === 'job' ||
    mode === 'service' ||
    mode === 'pet' ||
    mode === 'ticket' ||
    mode === 'local_food';

  const showGenericCondition = !isNonConditionMode && !hasOwnStateAttr;
  const showCourierOption = mode === 'product' || mode === 'local_food';
  const courierOptionLabel =
    mode === 'local_food'
      ? 'Livrare locală / ridicare de la producător'
      : 'Trimit și prin curier (la înțelegere între părți)';

  const isProperty =
    mode === 'property_sale' ||
    mode === 'property_rent' ||
    mode === 'stay' ||
    mode === 'property_mixed';

  const sellerLabel = isProperty
    ? 'Proprietar / Agenție'
    : mode === 'job'
    ? 'Angajator'
    : mode === 'service'
    ? 'Prestator'
    : mode === 'pet'
    ? 'Proprietar / Crescător'
    : 'Vânzător';

  const sellerTypeSectionLabel = isProperty
    ? 'Postezi ca:'
    : mode === 'job'
    ? 'Tip angajator:'
    : mode === 'service'
    ? 'Postezi ca:'
    : 'Tip vânzător pentru acest anunț:';

  const audienceLabel =
    mode === 'job'
      ? 'vizibil pentru candidații din…'
      : isProperty || mode === 'service' || mode === 'pet' || mode === 'ticket'
      ? 'vizibil pentru cei interesați din…'
      : 'vizibil pentru cumpărătorii din…';

  const photosSectionTitle = isProperty
    ? 'Poze proprietate'
    : mode === 'vehicle'
    ? 'Poze vehicul'
    : mode === 'job'
    ? 'Logo firmă / poze mediu de lucru (opțional)'
    : mode === 'service'
    ? 'Portofoliu / lucrări anterioare (opțional)'
    : mode === 'pet' || mode === 'ticket' || mode === 'local_food'
    ? 'Poze'
    : 'Poze produs';

  let titlePlaceholder = 'ex. ' + getListingTitleExample(cat?.slug, sub?.slug);
  let descriptionPlaceholder =
    'Descrie starea reală, accesoriile incluse și orice detaliu util pentru cumpărător.';
  let priceSectionTitle = 'Preț și livrare';
  let detailsSectionTitle = 'Titlu, Categorie & Descriere';

  switch (mode) {
    case 'property_sale':
      titlePlaceholder =
        sub?.slug === 'terenuri'
          ? 'ex. Teren intravilan 600 mp cu utilități, zonă liniștită'
          : sub?.slug === 'case-vanzare'
          ? 'ex. Casă 4 camere P+1, curte 450 mp, complet utilată'
          : 'ex. Apartament 2 camere decomandat, 56 mp, etaj 2, centrală';
      descriptionPlaceholder =
        'Descrie compartimentarea, orientarea, finisajele, actele (cadastru/intabulare) și vecinătățile.';
      priceSectionTitle = 'Preț și condiții';
      break;
    case 'property_rent':
      titlePlaceholder =
        sub?.slug === 'case-chirie'
          ? 'ex. Casă 3 camere de închiriat, mobilată complet, curte proprie'
          : 'ex. Apartament 2 camere de închiriat, mobilat modern, aproape de metrou';
      descriptionPlaceholder =
        'Menționează dotările, cheltuielile/utilitățile, garanția cerută și data de la care este disponibil.';
      priceSectionTitle = 'Chirie și condiții';
      break;
    case 'stay':
      titlePlaceholder = 'ex. Apartament regim hotelier 2 camere, aproape de plajă / centru';
      descriptionPlaceholder =
        'Descrie capacitatea, dotările (Wi-Fi, AC, bucătărie), orele de check-in/check-out și regulile cazării.';
      priceSectionTitle = 'Tarif pe noapte și condiții';
      break;
    case 'property_mixed':
      titlePlaceholder =
        sub?.slug === 'garaje-parcari'
          ? 'ex. Loc de parcare subteran / Garaj închis cu telecomandă'
          : 'ex. Spațiu comercial stradal 85 mp, vitrină mare, vad bun';
      descriptionPlaceholder =
        'Precizează dacă oferta este de vânzare sau de închiriere, accesul, utilitățile și destinația potrivită.';
      priceSectionTitle = 'Preț / Chirie și condiții';
      break;
    case 'vehicle':
      titlePlaceholder =
        cat?.slug === 'agro-industrie'
          ? 'ex. Tractor John Deere 6120M, 2018, 3200 ore, stare foarte bună'
          : sub?.slug === 'motociclete'
          ? 'ex. Yamaha MT-07, 2020, 14.000 km, ABS, istoric complet'
          : 'ex. Volkswagen Golf 7 1.6 TDI, 2018, 125.000 km, Euro 6';
      descriptionPlaceholder =
        'Descrie istoricul de service, reviziile recente, dotările principale și eventualele defecte estetice.';
      priceSectionTitle = 'Preț și detalii';
      break;
    case 'job':
      titlePlaceholder = 'ex. Șofer livrări cat. B / Electrician autorizat / Operator PC';
      descriptionPlaceholder =
        'Descrie responsabilitățile principale, programul, cerințele postului și beneficiile oferite.';
      priceSectionTitle = 'Salariu și condiții';
      break;
    case 'service':
      titlePlaceholder = 'ex. Electrician autorizat ANRE — intervenții rapide și instalații';
      descriptionPlaceholder =
        'Descrie serviciile oferite, experiența, zona de deplasare, programul și modul de calcul al tarifului.';
      priceSectionTitle = 'Tarif orientativ și condiții';
      break;
    case 'pet':
      titlePlaceholder =
        sub?.slug === 'adoptii'
          ? 'ex. Pui de pisică / cățel pentru adopție responsabilă, deparazitat'
          : 'ex. Pui Bichon Maltez cu carnet de sănătate și microcip';
      descriptionPlaceholder =
        'Descrie vârsta, temperamentul, vaccinările/deparazitările și condițiile de îngrijire.';
      priceSectionTitle = sub?.slug === 'adoptii' ? 'Adopție responsabilă' : 'Preț și detalii';
      break;
    case 'ticket':
      titlePlaceholder = 'ex. 2 bilete Concert / Festival, acces general, transfer oficial';
      descriptionPlaceholder =
        'Menționează data și locația evenimentului, categoria biletelor și modalitatea de transfer.';
      priceSectionTitle = 'Preț și transfer';
      break;
    case 'local_food':
      titlePlaceholder = 'ex. Miere polifloră naturală de la stupină proprie, borcan 1 kg';
      descriptionPlaceholder =
        'Descrie proveniența, modul de preparare/recoltare, cantitatea disponibilă și cum se face ridicarea.';
      priceSectionTitle = 'Preț și ridicare';
      break;
    default:
      detailsSectionTitle = showGenericCondition
        ? 'Titlu, Categorie, Stare & Descriere'
        : 'Titlu, Categorie & Descriere';
      break;
  }

  const autoDescriptionFallback = (title: string, city: string): string => {
    const clean = title.trim();
    switch (mode) {
      case 'property_sale':
      case 'property_rent':
      case 'stay':
      case 'property_mixed':
        return `${clean} — disponibil în ${city}. Contactează proprietarul/agenția pentru detalii și vizionare.`;
      case 'vehicle':
        return `${clean} — disponibil pentru vizionare și verificare în ${city}.`;
      case 'job':
        return `${clean} — loc de muncă în ${city}. Contactează angajatorul pentru detalii.`;
      case 'service':
        return `${clean} — servicii oferite în ${city} și împrejurimi.`;
      case 'pet':
        return `${clean} — disponibil în ${city}. Contactează pentru detalii și vizită.`;
      case 'ticket':
        return `${clean} — disponibil în ${city}. Contactează pentru transfer în siguranță.`;
      case 'local_food':
        return `${clean} — produs local disponibil în ${city}.`;
      default:
        return `${clean} — disponibil în ${city}.`;
    }
  };

  const defaultChatMessage = isProperty
    ? 'Bună! Este încă disponibil? Aș dori să stabilim o vizionare.'
    : mode === 'vehicle'
    ? 'Bună! Mai este disponibil vehiculul? Putem stabili o vizionare?'
    : mode === 'job'
    ? 'Bună! Sunt interesat(ă) de acest post și aș vrea mai multe detalii.'
    : mode === 'service'
    ? 'Bună! Aș dori o ofertă de preț și disponibilitatea dumneavoastră.'
    : mode === 'pet'
    ? 'Bună! Mai este disponibil? Aș dori mai multe detalii despre el.'
    : mode === 'ticket'
    ? 'Bună! Mai sunt disponibile biletele? Cum se face transferul?'
    : 'Bună! Mai este disponibil produsul? Putem stabili detalii despre predare?';

  const getSafetySection = ({
    city,
    workMode,
    shipsByCourier,
  }: {
    city: string;
    workMode?: string;
    shipsByCourier?: boolean;
  }): SafetySectionCopy => {
    switch (mode) {
      case 'property_sale':
      case 'property_rent':
      case 'stay':
      case 'property_mixed':
        return {
          title: 'Vizionare și siguranță',
          greenTitle: `Vizionare la proprietate în ${city}`,
          greenBody: 'Verifică spațiul, actele și condițiile direct la fața locului.',
          tips: [
            'Nu plăti avans sau garanție înainte de vizionare și fără contract semnat.',
            'Nu trimite datele cardului, codul CVV sau coduri SMS în chat.',
          ],
        };
      case 'vehicle':
        return {
          title: 'Vizionare, test drive și siguranță',
          greenTitle: `Vizionare și probă în ${city}`,
          greenBody:
            'Verifică mașina la fața locului și, ideal, într-un service autorizat.',
          tips: [
            'Verifică seria VIN, istoricul și actele originale înainte de orice plată sau avans.',
            'Nu trimite datele cardului sau coduri SMS în chat.',
          ],
        };
      case 'job': {
        const modeLabel = workMode || `în ${city}`;
        return {
          title: 'Aplicare și siguranță',
          greenTitle: `Interviu și detalii direct cu angajatorul (${modeLabel})`,
          greenBody: 'Comunică direct cu angajatorul pentru detalii despre program și ofertă.',
          tips: [
            'Un angajator legitim nu cere niciodată bani, taxe de dosar sau date bancare pentru angajare.',
            'Verifică datele firmei și condițiile din contract înainte de începere.',
          ],
        };
      }
      case 'service':
        return {
          title: 'Prestare și siguranță',
          greenTitle: `Serviciu oferit în ${city}`,
          greenBody: 'Stabiliți clar tariful, durata și condițiile înainte de începere.',
          tips: [
            'Evită să plătești integral în avans; cere deviz sau factură acolo unde este cazul.',
            'Nu trimite datele cardului sau coduri SMS în chat.',
          ],
        };
      case 'pet':
        return {
          title: 'Vizită și predare responsabilă',
          greenTitle: `Întâlnire personală în ${city}`,
          greenBody:
            'Cunoaște animalul și verifică carnetul de sănătate la fața locului.',
          tips: [
            'Nu plăti avans sau „taxe de transport” pentru animale din alt oraș; animalele nu se trimit prin curier.',
          ],
        };
      case 'ticket':
        return {
          title: 'Transfer bilet și siguranță',
          greenTitle: `Transfer bilet / predare în ${city}`,
          greenBody:
            'Verifică validitatea biletului în aplicația oficială a organizatorului.',
          tips: [
            'Atenție la biletele PDF duplicate; preferă transferul oficial în cont și nu trimite datele cardului în chat.',
          ],
        };
      case 'local_food':
        return {
          title: 'Ridicare și siguranță',
          greenTitle: `Ridicare sau livrare locală în ${city}`,
          greenBody: 'Stabiliți direct cu producătorul detaliile de ridicare sau livrare.',
          courierBody: shipsByCourier
            ? 'Livrare locală disponibilă (la înțelegere între părți).'
            : undefined,
          tips: [
            'Nu trimite datele cardului sau coduri SMS în chat.',
          ],
        };
      default:
        return {
          title: 'Predare și siguranță',
          greenTitle: `Predare personală în ${city}`,
          greenBody: 'Cea mai sigură metodă: verifici produsul pe loc înainte de plată.',
          courierBody: shipsByCourier
            ? 'Disponibil și prin curier (la înțelegere între părți).'
            : undefined,
          tips: [
            'Nu trimite niciodată datele cardului, codul CVV sau coduri SMS în chat.',
            'Evită să trimiți avans necunoscuților și preferă întâlnirile în locuri publice.',
          ],
        };
    }
  };

  return {
    interactionMode: mode,
    showCourierOption,
    courierOptionLabel,
    showGenericCondition,
    sellerLabel,
    sellerTypeSectionLabel,
    audienceLabel,
    photosSectionTitle,
    titlePlaceholder,
    descriptionPlaceholder,
    autoDescriptionFallback,
    defaultChatMessage,
    priceSectionTitle,
    detailsSectionTitle,
    getSafetySection,
  };
}

export function getCategorySeoDescription(catSlug: string, catName: string, cityName: string): string {
  const ux = getCategoryUx(catSlug);
  switch (ux.interactionMode) {
    case 'property_sale':
    case 'property_rent':
    case 'stay':
    case 'property_mixed':
      return `Vezi anunțuri de ${catName} în ${cityName} și împrejurimi — direct de la proprietari sau agenții, publicare 100% gratuită pe Zoona.ro.`;
    case 'vehicle':
      return `Descoperă anunțuri ${catName} în ${cityName} și împrejurimi, cu vizionare și probă la fața locului. Publicare gratuită pe Zoona.ro.`;
    case 'job':
      return `Caută oferte de ${catName} în ${cityName} și împrejurimi. Aplică direct la angajator, 100% gratuit pe Zoona.ro.`;
    case 'service':
      return `Găsește ${catName} în ${cityName} și împrejurimi, direct de la prestatori locali verificați. Publicare gratuită pe Zoona.ro.`;
    case 'pet':
      return `Vezi anunțuri din categoria ${catName} în ${cityName} și împrejurimi. Întâlnire personală și adopție/predare responsabilă pe Zoona.ro.`;
    default:
      return `Vezi anunțuri din categoria ${catName} în ${cityName} și împrejurimi. Predare personală și publicare gratuită pe Zoona.ro.`;
  }
}
