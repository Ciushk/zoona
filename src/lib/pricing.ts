import { getCategoryById, getCategoryBySlug } from './categories';
import type { CategoryPriceTier, PromotionTier } from './types';

export type ActivePromotionTier = 'bump' | 'start_3d' | 'standard_7d' | 'pro_30d';

export interface PromotionPackageConfig {
  id: ActivePromotionTier;
  name: string;
  shortName: string;
  pricesRon: Record<CategoryPriceTier, number>;
  durationDays: number;
  autoBumps: number;
  bumpIntervalDays: number;
  homepageDays: number;
  badgeLabel?: 'Promovat' | 'Top';
  popular?: boolean;
  tagline: string;
  features: string[];
}

export interface PromotionPackage {
  id: ActivePromotionTier;
  name: string;
  shortName: string;
  priceRon: number;
  priceTier: CategoryPriceTier;
  durationDays: number;
  autoBumps: number;
  bumpIntervalDays: number;
  homepageDays: number;
  badgeLabel?: 'Promovat' | 'Top';
  highlighted?: boolean;
  tagline: string;
  features: string[];
}

/**
 * Încadrarea celor 12 categorii pe 3 niveluri de preț pentru promovare.
 * Publicarea anunțurilor rămâne 100% GRATUITĂ în toate categoriile.
 */
const CATEGORY_PRICE_TIERS: Record<string, CategoryPriceTier> = {
  // Standard
  'moda-frumusete': 'standard',
  'mama-copil': 'standard',
  'sport-timp-liber': 'standard',
  'carti-muzica-arta': 'standard',
  animale: 'standard',
  'casa-gradina': 'standard',
  'agro-industrie': 'standard',
  // Medium
  'electronice-telefoane': 'medium',
  'piese-accesorii': 'medium',
  servicii: 'medium',
  'cazare-turism': 'medium',
  // Premium
  'auto-moto': 'premium',
  imobiliare: 'premium',
  'locuri-de-munca': 'premium',
};

/**
 * Grilă centralizată de prețuri (RON, prețuri finale — PIXEL WEBAPP S.R.L. neplătitoare de TVA).
 */
export const PROMOTION_PACKAGES_CONFIG: PromotionPackageConfig[] = [
  {
    id: 'bump',
    name: 'Reactualizare',
    shortName: 'Reactualizare',
    pricesRon: { standard: 4, medium: 7, premium: 12 },
    durationDays: 0,
    autoBumps: 1,
    bumpIntervalDays: 0,
    homepageDays: 0,
    tagline: '1 ridicare imediată în capul listei',
    features: [
      'Urcă anunțul imediat în susul listei (actualizează data)',
      'Fără badge „Promovat” — poziționare organică în top',
      'Plată unică, fără abonament',
    ],
  },
  {
    id: 'start_3d',
    name: 'Start',
    shortName: 'Start 3 zile',
    pricesRon: { standard: 9, medium: 15, premium: 25 },
    durationDays: 3,
    autoBumps: 0,
    bumpIntervalDays: 0,
    homepageDays: 0,
    badgeLabel: 'Promovat',
    tagline: '3 zile promovat în topul listei + badge „Promovat”',
    features: [
      'Afișare prioritară în topul categoriei timp de 3 zile',
      'Badge discret „Promovat” pe cardul anunțului',
      'Ideal pentru vânzare rapidă în weekend',
    ],
  },
  {
    id: 'standard_7d',
    name: 'Standard',
    shortName: 'Standard 7 zile',
    pricesRon: { standard: 19, medium: 29, premium: 49 },
    durationDays: 7,
    autoBumps: 3,
    bumpIntervalDays: 2,
    homepageDays: 0,
    badgeLabel: 'Promovat',
    popular: true,
    tagline: '7 zile promovat + 3 reactualizări automate (ziua 2, 4, 6)',
    features: [
      'Promovare activă 7 zile în topul categoriei',
      '3 reactualizări automate în ziua 2, 4 și 6',
      'Badge discret „Promovat” în rezultate',
    ],
  },
  {
    id: 'pro_30d',
    name: 'Pro',
    shortName: 'Pro 30 zile',
    pricesRon: { standard: 45, medium: 69, premium: 119 },
    durationDays: 30,
    autoBumps: 9,
    bumpIntervalDays: 3,
    homepageDays: 7,
    badgeLabel: 'Top',
    tagline: '30 zile promovat + 9 reactualizări + 7 zile pe Prima Pagină',
    features: [
      '30 zile promovat în topul categoriei + badge „Top”',
      '9 reactualizări automate la fiecare 3 zile',
      '7 zile în secțiunea „Anunțuri promovate” pe Prima Pagină (mobil & desktop)',
    ],
  },
];

export function getCategoryPriceTier(categorySlugOrId?: string | null): CategoryPriceTier {
  if (!categorySlugOrId) return 'standard';
  if (CATEGORY_PRICE_TIERS[categorySlugOrId]) {
    return CATEGORY_PRICE_TIERS[categorySlugOrId];
  }
  const byId = getCategoryById(categorySlugOrId);
  if (byId && CATEGORY_PRICE_TIERS[byId.slug]) {
    return CATEGORY_PRICE_TIERS[byId.slug];
  }
  const bySlug = getCategoryBySlug(categorySlugOrId);
  if (bySlug && CATEGORY_PRICE_TIERS[bySlug.slug]) {
    return CATEGORY_PRICE_TIERS[bySlug.slug];
  }
  return 'standard';
}

export function normalizePromotionTier(tier?: string | null): ActivePromotionTier | null {
  switch (tier) {
    case 'bump':
    case 'start_3d':
    case 'standard_7d':
    case 'pro_30d':
      return tier;
    case 'promoted_7d':
      return 'standard_7d';
    case 'boost_14d':
      return 'pro_30d';
    default:
      return null;
  }
}

export function getPromotionPackagesForCategory(categorySlugOrId?: string | null): PromotionPackage[] {
  const priceTier = getCategoryPriceTier(categorySlugOrId);
  return PROMOTION_PACKAGES_CONFIG.map((cfg) => ({
    id: cfg.id,
    name: cfg.name,
    shortName: cfg.shortName,
    priceRon: cfg.pricesRon[priceTier],
    priceTier,
    durationDays: cfg.durationDays,
    autoBumps: cfg.autoBumps,
    bumpIntervalDays: cfg.bumpIntervalDays,
    homepageDays: cfg.homepageDays,
    badgeLabel: cfg.badgeLabel,
    highlighted: cfg.popular,
    tagline: cfg.tagline,
    features: cfg.features,
  }));
}

export function getPromotionPriceRon(
  tier: Exclude<PromotionTier, 'none'> | string,
  categorySlugOrId?: string | null
): number {
  const normalized = normalizePromotionTier(tier);
  if (!normalized) return 0;
  const priceTier = getCategoryPriceTier(categorySlugOrId);
  const cfg = PROMOTION_PACKAGES_CONFIG.find((p) => p.id === normalized);
  return cfg ? cfg.pricesRon[priceTier] : 0;
}

export function getPromotionPackage(
  id: string,
  categorySlugOrId?: string | null
): PromotionPackage | undefined {
  const normalized = normalizePromotionTier(id);
  if (!normalized) return undefined;
  return getPromotionPackagesForCategory(categorySlugOrId).find((pkg) => pkg.id === normalized);
}

export const CATEGORY_TIER_LABELS: Record<CategoryPriceTier, string> = {
  standard: 'Categorii Standard',
  medium: 'Categorii Medii',
  premium: 'Categorii Premium (Auto, Imobiliare, Joburi)',
};

export interface ContextualPromoRecommendation {
  tier: ActivePromotionTier;
  recommendedPackageId: ActivePromotionTier;
  badge: string;
  headline: string;
  description: string;
}

export function getContextualPromoRecommendation(
  categorySlugOrId?: string | null,
  priceType?: string | null,
  priceRon?: number | null
): ContextualPromoRecommendation {
  const byId = categorySlugOrId ? getCategoryById(categorySlugOrId) : undefined;
  const bySlug = categorySlugOrId ? getCategoryBySlug(categorySlugOrId) : undefined;
  const slug = byId?.slug || bySlug?.slug || categorySlugOrId || '';
  const price = typeof priceRon === 'number' && Number.isFinite(priceRon) ? priceRon : 0;

  if (priceType === 'free') {
    return {
      tier: 'bump',
      recommendedPackageId: 'bump',
      badge: 'Opțional pentru donații',
      headline: 'Publicarea gratuită este suficientă pentru majoritatea donațiilor',
      description:
        'Anunțul tău va fi vizibil 30 de zile fără niciun cost. Poți opta pentru o reactualizare doar dacă vrei să apară imediat în top.',
    };
  }

  if (priceType === 'exchange') {
    return {
      tier: 'start_3d',
      recommendedPackageId: 'start_3d',
      badge: 'Recomandat pentru schimburi',
      headline: 'Găsește mai repede persoana potrivită pentru schimb',
      description:
        'Publicarea este gratuită 30 de zile. Dacă vrei vizibilitate rapidă, pachetul Start (3 zile) urcă anunțul în topul categoriei.',
    };
  }

  switch (slug) {
    case 'auto-moto':
      return {
        tier: 'standard_7d',
        recommendedPackageId: 'standard_7d',
        badge: 'Recomandat pentru Auto & Moto',
        headline: 'Vinde mașina mai repede în topul categoriei',
        description:
          'Pachetul Standard (7 zile) menține anunțul în topul listei și include 3 reactualizări automate la ziua 2, 4 și 6.',
      };
    case 'imobiliare':
      return {
        tier: 'standard_7d',
        recommendedPackageId: 'standard_7d',
        badge: 'Recomandat pentru Imobiliare',
        headline: 'Vizibilitate prioritară în topul categoriei timp de 7 zile',
        description:
          'Pachetul Standard oferă 7 zile în topul listei și 3 reactualizări automate pentru a atrage rapid cumpărători sau chiriași.',
      };
    case 'locuri-de-munca':
      return {
        tier: 'standard_7d',
        recommendedPackageId: 'standard_7d',
        badge: 'Recomandat pentru Locuri de muncă',
        headline: 'Atrage candidați rapid din zona ta',
        description:
          '7 zile în topul categoriei plus 3 reactualizări automate ca anunțul tău de angajare să fie printre primele văzute.',
      };
    case 'electronice-telefoane':
    case 'piese-accesorii':
    case 'servicii': {
      if (price > 500) {
        return {
          tier: 'standard_7d',
          recommendedPackageId: 'standard_7d',
          badge: `Recomandat pentru ${bySlug?.name || byId?.name || 'această categorie'}`,
          headline: 'Ideal pentru produse și servicii cu cerere mare',
          description:
            '7 zile de promovare în top și 3 reactualizări automate pentru a atrage cumpărători serioși mai rapid.',
        };
      }
      return {
        tier: 'start_3d',
        recommendedPackageId: 'start_3d',
        badge: `Recomandat pentru ${bySlug?.name || byId?.name || 'această categorie'}`,
        headline: 'Impuls rapid de 3 zile în topul listei',
        description:
          'Pachetul Start îți aduce vizibilitate imediată timp de 3 zile cu un buget minim.',
      };
    }
    default: {
      if (price > 0 && price < 150) {
        return {
          tier: 'bump',
          recommendedPackageId: 'bump',
          badge: 'Recomandat pentru preț mic',
          headline: 'O ridicare rapidă în top la un preț minim',
          description:
            'Reactualizarea urcă anunțul imediat pe prima poziție din listă, ideală pentru obiecte sub 150 lei.',
        };
      }
      return {
        tier: 'start_3d',
        recommendedPackageId: 'start_3d',
        badge: `Recomandat pentru ${bySlug?.name || byId?.name || 'Zoona'}`,
        headline: '3 zile în topul listei pentru vânzare rapidă',
        description:
          'Pachetul Start îți oferă badge „Promovat” și poziționare prioritară timp de 3 zile.',
      };
    }
  }
}

// ============================================================================
// GOOGLE PLAY BILLING — 12 CONSUMABLE SKUs (+20% peste prețul web)
// ============================================================================

export type GooglePlaySku =
  | 'promo_bump_standard'
  | 'promo_bump_medium'
  | 'promo_bump_premium'
  | 'promo_start_3d_standard'
  | 'promo_start_3d_medium'
  | 'promo_start_3d_premium'
  | 'promo_standard_7d_standard'
  | 'promo_standard_7d_medium'
  | 'promo_standard_7d_premium'
  | 'promo_pro_30d_standard'
  | 'promo_pro_30d_medium'
  | 'promo_pro_30d_premium';

export const GOOGLE_PLAY_SKU_PRICES_RON: Record<GooglePlaySku, number> = {
  promo_bump_standard: 5,
  promo_bump_medium: 9,
  promo_bump_premium: 15,
  promo_start_3d_standard: 11,
  promo_start_3d_medium: 18,
  promo_start_3d_premium: 30,
  promo_standard_7d_standard: 23,
  promo_standard_7d_medium: 35,
  promo_standard_7d_premium: 59,
  promo_pro_30d_standard: 54,
  promo_pro_30d_medium: 83,
  promo_pro_30d_premium: 143,
};

export function getGooglePlayPriceRon(webPriceRon: number): number {
  return Math.ceil(webPriceRon * 1.2);
}

export function getGooglePlaySku(
  tier: ActivePromotionTier,
  priceTier: CategoryPriceTier
): GooglePlaySku {
  return `promo_${tier}_${priceTier}` as GooglePlaySku;
}

export function parseGooglePlaySku(
  sku: string
): { tier: ActivePromotionTier; priceTier: CategoryPriceTier } | null {
  const clean = (sku || '').trim() as GooglePlaySku;
  if (!(clean in GOOGLE_PLAY_SKU_PRICES_RON)) return null;

  const tiers: ActivePromotionTier[] = ['bump', 'start_3d', 'standard_7d', 'pro_30d'];
  const priceTiers: CategoryPriceTier[] = ['standard', 'medium', 'premium'];

  for (const t of tiers) {
    for (const pt of priceTiers) {
      if (`promo_${t}_${pt}` === clean) {
        return { tier: t, priceTier: pt };
      }
    }
  }
  return null;
}


