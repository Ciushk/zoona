import { collection, getDocs, query, where } from 'firebase/firestore';
import { normalizeRo } from './diacritics';
import { db } from './firebase';
import type { Listing } from './types';

// ============================================================================
// B2B ADS SYSTEM — CONFIG, TYPES & SERVER/CLIENT PRICING ENGINE
// PIXEL WEBAPP S.R.L. (neplătitor de TVA — toate prețurile sunt finale, fără TVA)
// ============================================================================

export type AdSlotId =
  | 'homepage_spotlight'
  | 'category_top'
  | 'in_feed'
  | 'listing_detail'
  | 'combo';

export type SingleAdSlotId = Exclude<AdSlotId, 'combo'>;

export type AdBillingModel = 'fixed' | 'cpm' | 'cpc';

export type AdTargetingScope = 'local_single' | 'local_multi' | 'national';

export type AdDisplayMode = 'banner' | 'native' | 'video';

export type AdVideoSource = 'upload' | 'youtube';

export type AdCtaType =
  | 'site'
  | 'phone'
  | 'whatsapp'
  | 'facebook'
  | 'social'
  | 'offer';

export type AdCampaignStatus =
  | 'pending_payment'
  | 'pending_review'
  | 'scheduled'
  | 'active'
  | 'paused'
  | 'expired'
  | 'rejected';

export type AdPaymentMethod = 'stripe' | 'proforma' | 'admin_manual';

export interface AdTrafficEstimateRange {
  minImpressionsPerDay: number;
  maxImpressionsPerDay: number;
  minClicksPerDay: number;
  maxClicksPerDay: number;
}

export interface AdsGlobalConfig {
  adSlotsVisible: boolean;
  publicPageLinked: boolean;
  adminPreviewOnly: boolean;
  trafficEstimates: Record<AdSlotId, AdTrafficEstimateRange>;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_TRAFFIC_ESTIMATES: Record<AdSlotId, AdTrafficEstimateRange> = {
  homepage_spotlight: {
    minImpressionsPerDay: 900,
    maxImpressionsPerDay: 2400,
    minClicksPerDay: 18,
    maxClicksPerDay: 55,
  },
  category_top: {
    minImpressionsPerDay: 450,
    maxImpressionsPerDay: 1300,
    minClicksPerDay: 10,
    maxClicksPerDay: 35,
  },
  in_feed: {
    minImpressionsPerDay: 650,
    maxImpressionsPerDay: 1800,
    minClicksPerDay: 12,
    maxClicksPerDay: 42,
  },
  listing_detail: {
    minImpressionsPerDay: 500,
    maxImpressionsPerDay: 1400,
    minClicksPerDay: 8,
    maxClicksPerDay: 28,
  },
  combo: {
    minImpressionsPerDay: 1600,
    maxImpressionsPerDay: 4200,
    minClicksPerDay: 32,
    maxClicksPerDay: 95,
  },
};

export const DEFAULT_ADS_CONFIG: AdsGlobalConfig = {
  adSlotsVisible: false,
  publicPageLinked: false,
  adminPreviewOnly: true,
  trafficEstimates: DEFAULT_TRAFFIC_ESTIMATES,
};

export interface AdSlotMetadata {
  id: AdSlotId;
  name: string;
  shortName: string;
  description: string;
  placementLabel: string;
  desktopRatio: string;
  mobileRatio: string;
  desktopDimensions: string;
  mobileDimensions: string;
  localPriceRon30d: number;
  nationalPriceEur: number;
  nationalBaseDays: number;
  cpmEur: number | null;
  cpcEur: number | null;
  supportsCpmCpc: boolean;
  badge?: string;
}

export const AD_SLOTS_META: Record<AdSlotId, AdSlotMetadata> = {
  homepage_spotlight: {
    id: 'homepage_spotlight',
    name: 'Homepage Spotlight',
    shortName: 'Homepage Spotlight',
    description:
      'Plasat direct sub bara de căutare pe prima pagină Zoona.ro — vizibilitate maximă de la primul ecran.',
    placementLabel: 'Sub bara de căutare pe prima pagină',
    desktopRatio: '10 / 1',
    mobileRatio: '18 / 5',
    desktopDimensions: '1960×196 px (10:1)',
    mobileDimensions: '720×200 px (18:5)',
    localPriceRon30d: 499,
    nationalPriceEur: 149,
    nationalBaseDays: 7,
    cpmEur: 3.0,
    cpcEur: 0.25,
    supportsCpmCpc: true,
    badge: 'Impact Maxim',
  },
  category_top: {
    id: 'category_top',
    name: 'Banner Top Categorie (/anunturi)',
    shortName: 'Top Categorie',
    description:
      'Afișat deasupra rezultatelor în categoria și județul ales. Ideal pentru dealeri auto, agenții și magazine locale.',
    placementLabel: 'Deasupra rezultatelor în /anunturi',
    desktopRatio: '9 / 1',
    mobileRatio: '4 / 1',
    desktopDimensions: '1940×220 px (9:1)',
    mobileDimensions: '720×180 px (4:1)',
    localPriceRon30d: 299,
    nationalPriceEur: 99,
    nationalBaseDays: 14,
    cpmEur: 2.0,
    cpcEur: 0.15,
    supportsCpmCpc: true,
  },
  in_feed: {
    id: 'in_feed',
    name: 'Card Sponsorizat în Feed',
    shortName: 'În Feed',
    description:
      'Integrat natural printre anunțuri (maxim 1 la 8–10 anunțuri reale, niciodată în primele 4). Aspect nativ cu rată mare de click.',
    placementLabel: 'Intercalat natural în listele de anunțuri',
    desktopRatio: '7 / 9',
    mobileRatio: '3 / 5',
    desktopDimensions: '572×732 px (7:9)',
    mobileDimensions: '348×580 px (3:5)',
    localPriceRon30d: 349,
    nationalPriceEur: 149,
    nationalBaseDays: 14,
    cpmEur: 2.2,
    cpcEur: 0.18,
    supportsCpmCpc: true,
    badge: 'Cel mai ales',
  },
  listing_detail: {
    id: 'listing_detail',
    name: 'Banner Pagină Anunț',
    shortName: 'Pagină Anunț',
    description:
      'Afișat între informațiile anunțului și cardul vânzătorului pe desktop și sub descriere pe mobil — captează cumpărătorii activi în momentul deciziei.',
    placementLabel: 'Între informații anunț și vânzător (Desktop) / Sub descriere (Mobil)',
    desktopRatio: '18 / 5',
    mobileRatio: '18 / 5',
    desktopDimensions: '720×200 px (18:5)',
    mobileDimensions: '720×200 px (18:5)',
    localPriceRon30d: 249,
    nationalPriceEur: 119,
    nationalBaseDays: 14,
    cpmEur: 1.5,
    cpcEur: 0.1,
    supportsCpmCpc: true,
  },
  combo: {
    id: 'combo',
    name: 'Pachet Combo (Top + In-Feed + Pagină Anunț)',
    shortName: 'Pachet Combo',
    description:
      'Prezență completă în 3 zone cheie simultan: Top Categorie, Card în Feed și Pagina de Anunț, cu reducere integrată.',
    placementLabel: 'Top Categorie + În Feed + Pagină Anunț',
    desktopRatio: '8 / 1',
    mobileRatio: '5 / 2',
    desktopDimensions: '2240×280 px (Top/Anunț) · 572×732 px (Feed)',
    mobileDimensions: '720×288 px (Top/Anunț) · 348×580 px (Feed)',
    localPriceRon30d: 599,
    nationalPriceEur: 249,
    nationalBaseDays: 14,
    cpmEur: null,
    cpcEur: null,
    supportsCpmCpc: false,
    badge: 'Cel mai bun raport',
  },
};

export interface AdBannerDimensionRow {
  slot: SingleAdSlotId;
  label: string;
  desktop: string;
  mobile: string;
  maxWeight: string;
}

export const AD_BANNER_DIMENSIONS_GUIDE: AdBannerDimensionRow[] = [
  {
    slot: 'homepage_spotlight',
    label: 'Homepage Spotlight',
    desktop: '1960×196 px (10:1)',
    mobile: '720×200 px (18:5)',
    maxWeight: 'Max 300 KB · WebP/PNG/JPG',
  },
  {
    slot: 'category_top',
    label: 'Top Categorie',
    desktop: '1940×220 px (9:1)',
    mobile: '720×180 px (4:1)',
    maxWeight: 'Max 300 KB · WebP/PNG/JPG',
  },
  {
    slot: 'in_feed',
    label: 'Card în Feed',
    desktop: '572×732 px (7:9)',
    mobile: '348×580 px (3:5)',
    maxWeight: 'Max 300 KB · WebP/PNG/JPG',
  },
  {
    slot: 'listing_detail',
    label: 'Pagină Anunț',
    desktop: '2240×280 px (8:1)',
    mobile: '720×288 px (5:2)',
    maxWeight: 'Max 300 KB · WebP/PNG/JPG',
  },
];

export interface AdCtaOption {
  id: AdCtaType;
  label: string;
  defaultButtonText: string;
  placeholder: string;
  helper: string;
}

export const AD_CTA_OPTIONS: AdCtaOption[] = [
  {
    id: 'site',
    label: 'Vizitează site-ul',
    defaultButtonText: 'Vezi site-ul',
    placeholder: 'https://exemplu.ro/oferta',
    helper: 'URL complet către site-ul sau magazinul tău.',
  },
  {
    id: 'phone',
    label: 'Sună acum',
    defaultButtonText: 'Sună acum',
    placeholder: '0722 123 456',
    helper: 'Număr de telefon românesc (deschide apel direct).',
  },
  {
    id: 'whatsapp',
    label: 'Scrie pe WhatsApp',
    defaultButtonText: 'Scrie pe WhatsApp',
    placeholder: '0722 123 456',
    helper: 'Număr de WhatsApp (deschide conversație directă).',
  },
  {
    id: 'facebook',
    label: 'Vezi pagina Facebook',
    defaultButtonText: 'Pagina Facebook',
    placeholder: 'https://facebook.com/pagina-ta',
    helper: 'Link către pagina oficială de Facebook.',
  },
  {
    id: 'social',
    label: 'Instagram / TikTok',
    defaultButtonText: 'Vezi profilul',
    placeholder: 'https://instagram.com/contul-tau',
    helper: 'Link către profilul Instagram sau TikTok.',
  },
  {
    id: 'offer',
    label: 'Solicită ofertă',
    defaultButtonText: 'Solicită ofertă',
    placeholder: 'https://exemplu.ro/cere-oferta',
    helper: 'Link către formularul de ofertă, site sau număr WhatsApp.',
  },
];

export const AD_MODERATION_REASONS = [
  'Imagine neclară, pixelată sau cu text excesiv',
  'Link de destinație nefuncțional sau neconform',
  'Conținut înșelător sau promisiuni nerealiste',
  'Produs/serviciu interzis pe Zoona.ro',
  'Date de identificare firmă incomplete sau invalide',
] as const;

export const EUR_TO_RON_RATE = 5.0;
export const MIN_BUDGET_EUR = 30;

export type AdNativeBgStyle = 'light' | 'accent' | 'dark';

export const AD_NATIVE_BG_STYLES: {
  id: AdNativeBgStyle;
  label: string;
  description: string;
}[] = [
  { id: 'light', label: 'Luminos', description: 'Card curat alb/deschis cu accent subtil' },
  { id: 'accent', label: 'Accent subtil', description: 'Fundal tintat discret din culoarea CTA' },
  { id: 'dark', label: 'Întunecat', description: 'Suprafață premium dark cu contrast AAA' },
];

export const AD_CTA_COLOR_PRESETS: { hex: string; label: string }[] = [
  { hex: '#1668F3', label: 'Albastru Zoona' },
  { hex: '#FA6A38', label: 'Portocaliu Zoona' },
  { hex: '#16A34A', label: 'Verde' },
  { hex: '#0F172A', label: 'Negru / Slate' },
  { hex: '#DC2626', label: 'Roșu' },
  { hex: '#7C3AED', label: 'Mov' },
];

export function sanitizeHexColor(raw?: string | null, fallback = '#1668F3'): string {
  const val = (raw || '').trim().toUpperCase();
  if (/^#[0-9A-F]{6}$/.test(val)) return val;
  if (/^#[0-9A-F]{3}$/.test(val)) {
    return `#${val[1]}${val[1]}${val[2]}${val[2]}${val[3]}${val[3]}`;
  }
  return fallback;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = sanitizeHexColor(hex);
  const r = parseInt(clean.slice(1, 3), 16);
  const g = parseInt(clean.slice(3, 5), 16);
  const b = parseInt(clean.slice(5, 7), 16);
  return [r, g, b];
}

export function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = parseHexRgb(hex);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

/**
 * Computes WCAG 2.1 relative luminance and returns #FFFFFF or #0F172A
 * to guarantee >= 4.5:1 AA contrast for text & icons on any CTA button color.
 */
export function getReadableCtaTextColor(hex: string): '#FFFFFF' | '#0F172A' {
  const [r8, g8, b8] = parseHexRgb(hex);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const lum = 0.2126 * toLinear(r8) + 0.7152 * toLinear(g8) + 0.0722 * toLinear(b8);
  const contrastWhite = 1.05 / (lum + 0.05);
  const contrastDark = (lum + 0.05) / (0.0137 + 0.05);
  return contrastWhite >= contrastDark ? '#FFFFFF' : '#0F172A';
}

export interface AdPromoCode {
  code: string;
  type: 'percent' | 'fixed' | 'bonus_days';
  value: number;
  active: boolean;
  maxUses?: number | null;
  usedCount?: number;
  expiresAt?: string | null;
  description?: string;
  createdAt?: string;
}

export interface AdCampaignBilling {
  companyName: string;
  cui: string;
  regCom?: string;
  address?: string;
  city?: string;
  county?: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
}

export interface AdCampaignStats {
  impressions: number;
  clicks: number;
  spentEur?: number;
}

export interface AdCampaign {
  id: string;
  userId: string;
  userEmail?: string;
  slot: AdSlotId;
  billingModel: AdBillingModel;
  targetingScope: AdTargetingScope;
  counties: string[]; // ['all'] or county names
  categories: string[]; // ['all'] or category slugs
  durationDays: number;
  bonusDays?: number;
  budgetEur?: number;
  displayMode: AdDisplayMode;
  // Creative fields
  title: string;
  subtitle?: string;
  brandName: string;
  badgeText?: string;
  desktopImageUrl?: string;
  mobileImageUrl?: string;
  logoUrl?: string;
  videoSource?: AdVideoSource;
  videoUrl?: string;
  youtubeUrl?: string;
  youtubeVideoId?: string;
  videoPosterUrl?: string;
  bgStyle?: AdNativeBgStyle;
  ctaColor?: string;
  ctaType: AdCtaType;
  ctaValue: string;
  ctaButtonText?: string;
  // Pricing & Payment
  currency: 'RON' | 'EUR';
  subtotal: number;
  autoDiscountAmount: number;
  promoCode?: string | null;
  promoDiscountAmount: number;
  finalTotal: number;
  finalTotalRon: number;
  finalTotalEur: number;
  paymentMethod: AdPaymentMethod;
  stripeSessionId?: string;
  proformaNumber?: string;
  // Status & Lifecycle
  status: AdCampaignStatus;
  rejectionReason?: string;
  billing: AdCampaignBilling;
  stats: AdCampaignStats;
  startsAt?: string | null;
  endsAt?: string | null;
  paidAt?: string | null;
  reviewedAt?: string | null;
  reviewedBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdDailyStat {
  id: string; // `${campaignId}_${YYYY-MM-DD}`
  campaignId: string;
  date: string; // YYYY-MM-DD
  impressions: number;
  clicks: number;
}

export interface AdQuoteInput {
  slot: AdSlotId;
  billingModel: AdBillingModel;
  targetingScope: AdTargetingScope;
  countiesCount?: number;
  durationDays: number;
  budgetEur?: number;
  promo?: AdPromoCode | null;
  trafficEstimates?: Record<AdSlotId, AdTrafficEstimateRange>;
}

export interface AdQuoteResult {
  slot: AdSlotId;
  billingModel: AdBillingModel;
  targetingScope: AdTargetingScope;
  currency: 'RON' | 'EUR';
  subtotal: number;
  autoDiscountPercent: number;
  autoDiscountAmount: number;
  autoDiscountLabel: string | null;
  promoCode: string | null;
  promoDiscountAmount: number;
  bonusDays: number;
  finalTotal: number;
  finalTotalRon: number;
  finalTotalEur: number;
  durationDays: number;
  effectiveDurationDays: number;
  unitRateEur: number | null;
  estimatedImpressionsMin: number;
  estimatedImpressionsMax: number;
  estimatedClicksMin: number;
  estimatedClicksMax: number;
  isExactVolumeEstimate: boolean;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

export function calculateAdQuote(input: AdQuoteInput): AdQuoteResult {
  const meta = AD_SLOTS_META[input.slot] || AD_SLOTS_META.in_feed;
  const billingModel: AdBillingModel =
    meta.supportsCpmCpc || input.billingModel === 'fixed' ? input.billingModel : 'fixed';
  const durationDays = Math.max(7, Math.min(90, Math.round(input.durationDays || 14)));
  const estimatesMap = input.trafficEstimates || DEFAULT_TRAFFIC_ESTIMATES;
  const slotEst = estimatesMap[input.slot] || DEFAULT_TRAFFIC_ESTIMATES.in_feed;

  let currency: 'RON' | 'EUR' = 'RON';
  let subtotal = 0;
  let autoDiscountPercent = 0;
  let autoDiscountLabel: string | null = null;
  let unitRateEur: number | null = null;
  let estimatedImpressionsMin = 0;
  let estimatedImpressionsMax = 0;
  let estimatedClicksMin = 0;
  let estimatedClicksMax = 0;
  let isExactVolumeEstimate = false;

  if (billingModel === 'cpm' || billingModel === 'cpc') {
    currency = 'EUR';
    const budget = Math.max(MIN_BUDGET_EUR, Number(input.budgetEur || MIN_BUDGET_EUR));
    subtotal = round2(budget);
    unitRateEur = billingModel === 'cpm' ? meta.cpmEur ?? 2.0 : meta.cpcEur ?? 0.15;
    isExactVolumeEstimate = true;

    if (billingModel === 'cpm') {
      const exactImpr = Math.floor((budget / unitRateEur) * 1000);
      estimatedImpressionsMin = exactImpr;
      estimatedImpressionsMax = exactImpr;
      estimatedClicksMin = Math.floor(exactImpr * 0.012);
      estimatedClicksMax = Math.floor(exactImpr * 0.028);
    } else {
      const exactClicks = Math.floor(budget / unitRateEur);
      estimatedClicksMin = exactClicks;
      estimatedClicksMax = exactClicks;
      estimatedImpressionsMin = exactClicks * 35;
      estimatedImpressionsMax = exactClicks * 80;
    }
  } else if (input.targetingScope === 'national') {
    currency = 'EUR';
    const basePrice = meta.nationalPriceEur;
    const baseDays = meta.nationalBaseDays;
    subtotal = round2((basePrice / baseDays) * durationDays);

    if (durationDays >= 60) {
      autoDiscountPercent = 15;
      autoDiscountLabel = 'Reducere 60 zile (-15%)';
    } else if (durationDays >= 30) {
      autoDiscountPercent = 10;
      autoDiscountLabel = 'Reducere 30 zile (-10%)';
    }

    estimatedImpressionsMin = Math.round(slotEst.minImpressionsPerDay * durationDays);
    estimatedImpressionsMax = Math.round(slotEst.maxImpressionsPerDay * durationDays);
    estimatedClicksMin = Math.round(slotEst.minClicksPerDay * durationDays);
    estimatedClicksMax = Math.round(slotEst.maxClicksPerDay * durationDays);
  } else {
    // local_single or local_multi (RON)
    currency = 'RON';
    const countiesCount =
      input.targetingScope === 'local_multi'
        ? Math.max(2, Math.min(5, Math.round(input.countiesCount || 3)))
        : 1;
    const perCountyBase = (meta.localPriceRon30d / 30) * durationDays;
    subtotal = round2(perCountyBase * countiesCount);

    const hasMultiCountyDiscount = input.targetingScope === 'local_multi' && countiesCount >= 3;
    const has60dDiscount = durationDays >= 60;

    if (hasMultiCountyDiscount && has60dDiscount) {
      // Combined 15% + 15% -> 25% capped or sequential: let's apply 20% or 15% max clearly
      autoDiscountPercent = 25;
      autoDiscountLabel = 'Reducere 3–5 județe + 60 zile (-25%)';
    } else if (has60dDiscount) {
      autoDiscountPercent = 15;
      autoDiscountLabel = 'Reducere 60 zile (-15%)';
    } else if (hasMultiCountyDiscount) {
      autoDiscountPercent = 15;
      autoDiscountLabel = `Reducere ${countiesCount} județe (-15%)`;
    }

    const scaleFactor = Math.min(0.85, 0.25 + (countiesCount - 1) * 0.12);
    estimatedImpressionsMin = Math.round(slotEst.minImpressionsPerDay * scaleFactor * durationDays);
    estimatedImpressionsMax = Math.round(slotEst.maxImpressionsPerDay * scaleFactor * durationDays);
    estimatedClicksMin = Math.round(slotEst.minClicksPerDay * scaleFactor * durationDays);
    estimatedClicksMax = Math.round(slotEst.maxClicksPerDay * scaleFactor * durationDays);
  }

  const autoDiscountAmount = round2((subtotal * autoDiscountPercent) / 100);
  const afterAuto = Math.max(0, round2(subtotal - autoDiscountAmount));

  let promoDiscountAmount = 0;
  let bonusDays = 0;
  let promoCode: string | null = null;

  if (input.promo && input.promo.active) {
    promoCode = input.promo.code.toUpperCase();
    if (input.promo.type === 'percent') {
      const pct = Math.max(0, Math.min(100, input.promo.value));
      promoDiscountAmount = round2((afterAuto * pct) / 100);
    } else if (input.promo.type === 'fixed') {
      promoDiscountAmount = round2(Math.min(afterAuto, Math.max(0, input.promo.value)));
    } else if (input.promo.type === 'bonus_days') {
      bonusDays = Math.max(0, Math.round(input.promo.value));
    }
  }

  const minFloor = currency === 'EUR' ? 5 : 25;
  const finalTotal = round2(Math.max(minFloor, afterAuto - promoDiscountAmount));
  const finalTotalRon = currency === 'RON' ? finalTotal : round2(finalTotal * EUR_TO_RON_RATE);
  const finalTotalEur = currency === 'EUR' ? finalTotal : round2(finalTotal / EUR_TO_RON_RATE);

  return {
    slot: input.slot,
    billingModel,
    targetingScope: input.targetingScope,
    currency,
    subtotal,
    autoDiscountPercent,
    autoDiscountAmount,
    autoDiscountLabel,
    promoCode,
    promoDiscountAmount,
    bonusDays,
    finalTotal,
    finalTotalRon,
    finalTotalEur,
    durationDays,
    effectiveDurationDays: durationDays + bonusDays,
    unitRateEur,
    estimatedImpressionsMin,
    estimatedImpressionsMax,
    estimatedClicksMin,
    estimatedClicksMax,
    isExactVolumeEstimate,
  };
}

export function buildAdCtaHref(ctaType: AdCtaType, rawValue: string): string {
  const val = (rawValue || '').trim();
  if (!val) return '#';
  if (ctaType === 'phone') {
    const digits = val.replace(/[^\d+]/g, '');
    return `tel:${digits}`;
  }
  if (ctaType === 'whatsapp') {
    let digits = val.replace(/\D/g, '');
    if (digits.startsWith('0') && digits.length === 10) {
      digits = `4${digits}`;
    }
    return `https://wa.me/${digits}`;
  }
  if (/^https?:\/\//i.test(val)) {
    return val;
  }
  return `https://${val}`;
}

export function getCampaignStatusLabel(status: AdCampaignStatus): string {
  switch (status) {
    case 'active':
      return 'Activă';
    case 'pending_review':
      return 'În moderare';
    case 'pending_payment':
      return 'Așteaptă plata';
    case 'scheduled':
      return 'Programată';
    case 'paused':
      return 'Pauzată';
    case 'expired':
      return 'Expirată';
    case 'rejected':
      return 'Respinsă';
    default:
      return status;
  }
}

// ============================================================================
// LEGACY / COMPATIBILITY EXPORTS (used by existing HomeClient / SearchCatalogClient)
// ============================================================================

export const ADS_CONFIG = {
  /** Global master switch — kept false by default; runtime controlled via /api/ads/config */
  enabled: false,
  inFeedFrequency: 8,
  storageConsentKey: 'zoona_cookie_consent',
  adsenseClient: '',
  adsenseSlotGrid: '',
  adsenseSlotList: '',
} as const;

export const AD_PRICING_CATALOG = [
  {
    id: 'homepage_spotlight',
    name: 'Banner Prima Pagină (Spotlight)',
    priceLabel: '499 RON / 30 zile (local) · 149 € / 7 zile (național)',
    description: 'Plasare premium imediat sub bara de căutare pe prima pagină.',
    placement: 'Acasă',
  },
  {
    id: 'category_top',
    name: 'Banner Top Categorie',
    priceLabel: '299 RON / 30 zile (local) · 99 € / 14 zile (național)',
    description: 'Vizibilitate imediată deasupra rezultatelor în categoria aleasă.',
    placement: 'Pagină categorie / căutare',
  },
  {
    id: 'in_feed',
    name: 'Card Sponsorizat în Feed',
    priceLabel: '349 RON / 30 zile (local) · 149 € / 14 zile (național)',
    description: 'Card nativ intercalat curat printre anunțurile din feed.',
    placement: 'Acasă & /anunturi',
  },
  {
    id: 'listing_detail',
    name: 'Banner Pagină Anunț',
    priceLabel: '249 RON / 30 zile (local) · 119 € / 14 zile (național)',
    description: 'Sub descrierea anunțului, înainte de anunțurile similare.',
    placement: 'Detaliu anunț',
  },
  {
    id: 'combo',
    name: 'Pachet Combo (3 zone)',
    priceLabel: '599 RON / 30 zile (local) · 249 € / 14 zile (național)',
    description: 'Top Categorie + Card în Feed + Pagină Anunț la pachet.',
    placement: 'Toate zonele principale',
  },
] as const;

export interface SponsoredAd {
  id: string;
  title: string;
  subtitle?: string;
  priceLabel?: string;
  description: string;
  imageUrl?: string;
  ctaLabel: string;
  targetUrl: string;
  advertiserName: string;
  categories?: string[];
  counties?: string[];
  active: boolean;
  startsAt?: string | number | null;
  endsAt?: string | number | null;
  priority?: number;
  impressions?: number;
  clicks?: number;
}

export function hasMarketingConsent(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(ADS_CONFIG.storageConsentKey);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { marketing?: boolean };
    return Boolean(parsed?.marketing);
  } catch {
    return false;
  }
}

export type FeedItem =
  | { kind: 'listing'; listing: Listing }
  | { kind: 'ad'; slotIndex: number; key: string };

function toEpochMs(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
}

export function interleaveAds(
  listings: Listing[],
  frequency: number = ADS_CONFIG.inFeedFrequency,
  enabledOverride?: boolean
): FeedItem[] {
  const isEnabled = typeof enabledOverride === 'boolean' ? enabledOverride : ADS_CONFIG.enabled;
  if (!isEnabled) {
    return listings.map((listing) => ({ kind: 'listing', listing }));
  }

  const safeFrequency = Math.max(8, Math.floor(frequency || 8));
  const result: FeedItem[] = [];
  let slotIndex = 0;

  listings.forEach((listing, idx) => {
    result.push({ kind: 'listing', listing });
    const countSoFar = idx + 1;
    // Never insert on positions 1-4; max 1 ad per 8-10 real listings
    if (countSoFar >= 4 && countSoFar % safeFrequency === 0 && idx < listings.length - 1) {
      result.push({
        kind: 'ad',
        slotIndex,
        key: `infeed-ad-${slotIndex}`,
      });
      slotIndex += 1;
    }
  });

  return result;
}

export async function fetchActiveSponsoredAds(options?: {
  categorySlug?: string;
  county?: string;
}): Promise<SponsoredAd[]> {
  if (!ADS_CONFIG.enabled || !db) return [];

  try {
    const q = query(collection(db, 'sponsored_ads'), where('active', '==', true));
    const snap = await getDocs(q);
    const now = Date.now();
    const targetCat = options?.categorySlug || '';
    const targetCounty = options?.county ? normalizeRo(options.county) : '';

    return snap.docs
      .map((d) => ({ ...(d.data() as Omit<SponsoredAd, 'id'>), id: d.id }))
      .filter((ad) => {
        const startMs = toEpochMs(ad.startsAt);
        const endMs = toEpochMs(ad.endsAt);
        if (startMs !== null && now < startMs) return false;
        if (endMs !== null && now > endMs) return false;

        if (targetCat && Array.isArray(ad.categories) && ad.categories.length > 0) {
          const catMatch =
            ad.categories.includes('all') || ad.categories.includes(targetCat);
          if (!catMatch) return false;
        }

        if (targetCounty && Array.isArray(ad.counties) && ad.counties.length > 0) {
          const countyMatch = ad.counties.some(
            (c) => c === 'all' || normalizeRo(c) === targetCounty
          );
          if (!countyMatch) return false;
        }

        return true;
      });
  } catch {
    return [];
  }
}

export const MAX_AD_VIDEO_BYTES = 8 * 1024 * 1024; // 8 MB
export const ALLOWED_AD_VIDEO_MIMES = ['video/mp4', 'video/webm'] as const;
export const YOUTUBE_VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

export function normalizeAdDisplayMode(raw: unknown): AdDisplayMode {
  if (raw === 'banner' || raw === 'video') return raw;
  return 'native';
}

export function extractYoutubeVideoId(rawUrl?: string | null): string | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return null;
  if (YOUTUBE_VIDEO_ID_REGEX.test(trimmed)) return trimmed;
  try {
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const url = new URL(withProtocol);
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    let candidate = '';
    if (host === 'youtu.be') {
      candidate = url.pathname.replace(/^\/+/, '').split('/')[0] || '';
    } else if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      if (url.pathname === '/watch') {
        candidate = url.searchParams.get('v') || '';
      } else if (url.pathname.startsWith('/shorts/')) {
        candidate = url.pathname.slice('/shorts/'.length).split('/')[0] || '';
      } else if (url.pathname.startsWith('/embed/')) {
        candidate = url.pathname.slice('/embed/'.length).split('/')[0] || '';
      }
    }
    return YOUTUBE_VIDEO_ID_REGEX.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

export function getYoutubeThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

export function getYoutubeEmbedUrl(videoId: string): string {
  return `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`;
}
