import type { Currency, PriceType, SubcategoryPriceMode } from './types';

export const EUR_TO_RON_RATE = 4.97;

/**
 * Elimină diacriticele românești (inclusiv variantele vechi ş/ţ) pentru căutare tolerantă.
 * Exemplu: „mașină Constanța” -> „masina constanta”
 */
export function normalizeRo(input: string): string {
  return (input || '')
    .toLowerCase()
    .replace(/[ăâ]/g, 'a')
    .replace(/[î]/g, 'i')
    .replace(/[șş]/g, 's')
    .replace(/[țţ]/g, 't')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function slugifyRo(input: string): string {
  return normalizeRo(input)
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function convertPrice(amount: number, from: Currency, to: Currency): number {
  if (from === to) return Math.round(amount);
  if (from === 'EUR' && to === 'RON') return Math.round(amount * EUR_TO_RON_RATE);
  return Math.round(amount / EUR_TO_RON_RATE);
}

export function formatPrice(amount: number, currency: Currency): string {
  const formatted = new Intl.NumberFormat('ro-RO', {
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
  return currency === 'EUR' ? `${formatted} €` : `${formatted} lei`;
}

function formatSecondaryPrice(amount: number, from: Currency, to: Currency): string {
  const raw =
    from === to
      ? amount
      : from === 'EUR' && to === 'RON'
        ? amount * EUR_TO_RON_RATE
        : amount / EUR_TO_RON_RATE;
  if (to === 'EUR' && raw > 0 && raw < 1) {
    const formatted = new Intl.NumberFormat('ro-RO', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(raw);
    return `${formatted} €`;
  }
  return formatPrice(convertPrice(amount, from, to), to);
}

export function formatDualPrice(amount: number, currency: Currency, preferred: Currency) {
  const primary = formatSecondaryPrice(amount, currency, preferred);
  const secondaryCurrency: Currency = preferred === 'RON' ? 'EUR' : 'RON';
  const secondary = `~${formatSecondaryPrice(amount, currency, secondaryCurrency)}`;
  return { primary, secondary };
}

export interface ListingPriceDisplayInput {
  price: number;
  currency: Currency;
  priceType?: PriceType;
  exchange_for?: string;
  category_id?: string;
  salaryFrom?: number;
  salaryTo?: number;
  attributes?: Record<string, string | number | boolean | string[]>;
}

export interface ListingPriceDisplay {
  kind: 'exchange' | 'free' | 'on_request' | 'salary' | 'priced';
  primary: string;
  secondary?: string;
  suffix?: string;
  subtext?: string;
  acceptsExchange?: boolean;
  isZeroOrUnpriced: boolean;
}

export function getListingPriceDisplay(
  listing: ListingPriceDisplayInput,
  preferredCurrency?: Currency,
  options?: { priceMode?: SubcategoryPriceMode }
): ListingPriceDisplay {
  const targetCurrency = preferredCurrency || listing.currency;
  const isJob = listing.category_id === 'cat-munca' || options?.priceMode === 'salary';

  if (listing.priceType === 'exchange') {
    const exchangeFor =
      typeof listing.exchange_for === 'string' && listing.exchange_for.trim()
        ? listing.exchange_for.trim()
        : undefined;
    if (listing.price > 0) {
      const suffix =
        options?.priceMode === 'rent'
          ? '/lună'
          : options?.priceMode === 'stay'
          ? '/noapte'
          : undefined;
      const { primary, secondary } = formatDualPrice(
        listing.price,
        listing.currency,
        targetCurrency
      );
      return {
        kind: 'priced',
        primary: suffix ? `${primary}${suffix}` : primary,
        secondary: preferredCurrency ? secondary : undefined,
        suffix,
        subtext: exchangeFor,
        acceptsExchange: true,
        isZeroOrUnpriced: false,
      };
    }
    return {
      kind: 'exchange',
      primary: 'Schimb',
      subtext: exchangeFor,
      acceptsExchange: true,
      isZeroOrUnpriced: true,
    };
  }

  if (listing.priceType === 'free') {
    return {
      kind: 'free',
      primary: 'Gratuit',
      isZeroOrUnpriced: true,
    };
  }

  if (listing.priceType === 'on_request') {
    return {
      kind: 'on_request',
      primary: 'Preț la cerere',
      isZeroOrUnpriced: true,
    };
  }

  if (isJob) {
    const salaryType =
      typeof listing.attributes?.salary_type === 'string'
        ? listing.attributes.salary_type
        : undefined;
    if (listing.salaryFrom || listing.salaryTo) {
      const range = `${listing.salaryFrom ?? ''}${
        listing.salaryFrom && listing.salaryTo ? ' – ' : ''
      }${listing.salaryTo ?? ''} ${listing.currency}`;
      return {
        kind: 'salary',
        primary: salaryType ? `${range} (${salaryType})` : range,
        subtext: salaryType,
        isZeroOrUnpriced: false,
      };
    }
    if (listing.price > 0) {
      const { primary, secondary } = formatDualPrice(
        listing.price,
        listing.currency,
        targetCurrency
      );
      return {
        kind: 'salary',
        primary,
        secondary: preferredCurrency ? secondary : undefined,
        subtext: salaryType,
        isZeroOrUnpriced: false,
      };
    }
    return {
      kind: 'salary',
      primary: 'Salariu negociabil / confidențial',
      isZeroOrUnpriced: true,
    };
  }

  if (!listing.price || listing.price <= 0) {
    return {
      kind: 'free',
      primary: 'Gratuit',
      isZeroOrUnpriced: true,
    };
  }

  const suffix =
    options?.priceMode === 'rent'
      ? '/lună'
      : options?.priceMode === 'stay'
      ? '/noapte'
      : undefined;
  const { primary, secondary } = formatDualPrice(
    listing.price,
    listing.currency,
    targetCurrency
  );
  return {
    kind: 'priced',
    primary: suffix ? `${primary}${suffix}` : primary,
    secondary: preferredCurrency ? secondary : undefined,
    suffix,
    isZeroOrUnpriced: false,
  };
}

export function formatListingPriceText(
  listing: ListingPriceDisplayInput,
  preferredCurrency?: Currency,
  options?: { priceMode?: SubcategoryPriceMode }
): string {
  return getListingPriceDisplay(listing, preferredCurrency, options).primary;
}

const bucharestDayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Bucharest',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Numărul zilei calendaristice în ora României (comparabil între fusuri și la schimbarea orei). */
export function getBucharestCalendarDay(date: Date): number {
  const parts = bucharestDayFormatter.formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  return Date.UTC(value('year'), value('month') - 1, value('day')) / 86400000;
}

export function getBucharestYear(date: Date): number {
  const parts = bucharestDayFormatter.formatToParts(date);
  return Number(parts.find((part) => part.type === 'year')?.value);
}

/**
 * Timp relativ prietenos în limba română („acum 12 min”, „azi, 14:30”, „ieri”).
 */
export function formatRelativeTimeRo(isoDate: string): string {
  const date = new Date(isoDate);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMin / 60);

  if (diffMin < 2) return 'acum câteva secunde';
  if (diffMin < 60) return `acum ${diffMin} min`;

  if (Number.isNaN(date.getTime())) return 'Invalid Date';

  const day = getBucharestCalendarDay(date);
  const today = getBucharestCalendarDay(now);
  const isSameDay = day === today;

  const timeStr = date.toLocaleTimeString('ro-RO', {
    timeZone: 'Europe/Bucharest',
    hour: '2-digit',
    minute: '2-digit',
  });

  if (isSameDay) return `azi, ${timeStr}`;

  const isYesterday = day === today - 1;
  if (isYesterday) return `ieri, ${timeStr}`;

  if (diffHours < 24 * 7) {
    const days = Math.max(2, Math.floor(diffHours / 24));
    return `acum ${days} zile`;
  }

  return date.toLocaleDateString('ro-RO', {
    timeZone: 'Europe/Bucharest',
    day: 'numeric',
    month: 'short',
  });
}

export function formatMemberSinceRo(isoDate: string): string {
  const date = new Date(isoDate);
  return date.toLocaleDateString('ro-RO', {
    timeZone: 'Europe/Bucharest',
    month: 'long',
    year: 'numeric',
  });
}

export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export function maskPhone(phone: string): string {
  const clean = phone.replace(/\s+/g, '');
  if (clean.length < 7) return phone;
  return `${clean.slice(0, 4)} ••• ${clean.slice(-3)}`;
}

export function conditionLabel(cond: string): string {
  switch (cond) {
    case 'nou':
      return 'Nou';
    case 'ca_nou':
      return 'Ca nou';
    case 'folosit':
      return 'Folosit';
    case 'defect':
      return 'Cu defecte / piese';
    default:
      return cond;
  }
}

export function sellerTypeLabel(type: string): string {
  return type === 'firma' ? 'Firmă' : 'Persoană fizică';
}

export function formatWhatsAppUrl(phone: string, listingTitle?: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  const intl = digits.startsWith('07')
    ? `4${digits}`
    : digits.startsWith('40')
    ? digits
    : `40${digits.replace(/^0+/, '')}`;
  const text = listingTitle
    ? `Salut! Te contactez pentru anunțul „${listingTitle}” de pe Zoona.`
    : 'Salut! Te contactez pentru anunțul tău de pe Zoona.';
  return `https://wa.me/${intl}?text=${encodeURIComponent(text)}`;
}

export function formatResponseTimeRo(
  seller?: {
    id?: string;
    avg_response_minutes?: number | null;
    response_sample_count?: number;
  } | null
): string | null {
  if (!seller) return null;
  const mins = seller.avg_response_minutes;
  if (typeof mins !== 'number' || !Number.isFinite(mins) || mins <= 0) return null;

  const isSeedDemoUser = Boolean(seller.id?.startsWith('user-'));
  const hasSamples = (seller.response_sample_count ?? 0) > 0;
  if (!isSeedDemoUser && !hasSamples) return null;

  if (mins < 60) {
    return `Răspunde în ~${Math.max(1, Math.round(mins))} min`;
  }
  if (mins < 24 * 60) {
    const hours = Math.max(1, Math.round(mins / 60));
    return hours === 1 ? 'Răspunde în ~1 oră' : `Răspunde în ~${hours} ore`;
  }
  const days = Math.max(1, Math.round(mins / (24 * 60)));
  return days === 1 ? 'Răspunde în ~1 zi' : `Răspunde în ~${days} zile`;
}
