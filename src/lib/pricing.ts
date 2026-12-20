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
  animale: 'standard',
  'casa-gradina': 'standard',
  'agro-industrie': 'standard',
  // Medium
  'electronice-telefoane': 'medium',
  'piese-accesorii': 'medium',
  servicii: 'medium',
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
    durationDays: 1,
    autoBumps: 1,
    bumpIntervalDays: 0,
    homepageDays: 0,
    tagline: '1 ridicare imediată în topul categoriei',
    features: [
      'Urcă anunțul imediat pe prima poziție din categorie',
      'Efect vizibil timp de 24 de ore',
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
