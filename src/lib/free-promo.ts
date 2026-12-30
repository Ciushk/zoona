/**
 * Every account gets one free 7-day activation during the 365 days after
 * the account was created, and only until the campaign ends.
 * A missing flag or creation date does not block it before the campaign ends.
 */
export const FREE_PROMO_WINDOW_MS = 365 * 24 * 60 * 60 * 1000;

// 31 January 2027, 23:59:59 Europe/Bucharest (UTC+2).
export const FREE_PROMO_CAMPAIGN_END = Date.parse('2027-01-31T21:59:59Z');
export const FREE_PROMO_CAMPAIGN_ENDED_MESSAGE =
  'Oferta de promovare gratuită s-a încheiat pe 31 ianuarie 2027.';

export type FreePromoStatus = 'eligible' | 'used' | 'expired' | 'signed_out';

export interface FreePromoEvaluation {
  status: FreePromoStatus;
  eligible: boolean;
  expiresAt: number | null;
}

export function parseAccountDate(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  let ms: number | null = null;
  if (value instanceof Date) {
    ms = value.getTime();
  } else if (typeof value === 'number') {
    ms = value;
  } else if (typeof value === 'string') {
    const text = value.trim();
    if (!text) return null;
    ms = /^\d+$/.test(text) ? Number(text) : Date.parse(text);
  } else if (typeof value === 'object') {
    const obj = value as {
      toMillis?: () => number;
      toDate?: () => Date;
      seconds?: number;
      nanoseconds?: number;
      _seconds?: number;
      _nanoseconds?: number;
    };
    try {
      if (typeof obj.toMillis === 'function') {
        ms = obj.toMillis();
      } else if (typeof obj.toDate === 'function') {
        ms = obj.toDate().getTime();
      } else {
        const seconds = typeof obj.seconds === 'number' ? obj.seconds : obj._seconds;
        const nanos =
          typeof obj.nanoseconds === 'number'
            ? obj.nanoseconds
            : typeof obj._nanoseconds === 'number'
              ? obj._nanoseconds
              : 0;
        if (typeof seconds === 'number') ms = seconds * 1000 + Math.floor(nanos / 1e6);
      }
    } catch {
      return null;
    }
  }
  if (ms === null || !Number.isFinite(ms) || !Number.isFinite(new Date(ms).getTime())) {
    return null;
  }
  return ms;
}

export function getAccountCreatedAt(
  user: object | null | undefined,
  fallbackCreationTime?: unknown
): number | null {
  const u = (user || {}) as Record<string, unknown>;
  // Zoona profiles currently store the creation date in created_at.
  return (
    parseAccountDate(u.createdAt) ??
    parseAccountDate(u.created_at) ??
    parseAccountDate(fallbackCreationTime)
  );
}

export function evaluateFreePromo(
  user: object | null | undefined,
  options?: {
    hasServerClaim?: boolean;
    fallbackCreationTime?: unknown;
    now?: number;
  }
): FreePromoEvaluation {
  if (!user) return { status: 'signed_out', eligible: false, expiresAt: null };
  const created = getAccountCreatedAt(user, options?.fallbackCreationTime);
  const expiresAt =
    created === null
      ? FREE_PROMO_CAMPAIGN_END
      : Math.min(created + FREE_PROMO_WINDOW_MS, FREE_PROMO_CAMPAIGN_END);
  if (
    options?.hasServerClaim ||
    (user as { firstListingPromoUsed?: unknown }).firstListingPromoUsed === true
  ) {
    return { status: 'used', eligible: false, expiresAt };
  }
  const now = options?.now ?? Date.now();
  if (!(now < expiresAt)) {
    return { status: 'expired', eligible: false, expiresAt };
  }
  return { status: 'eligible', eligible: true, expiresAt };
}

export function isEligibleForFreePromo(
  user: object | null | undefined,
  options?: {
    hasServerClaim?: boolean;
    fallbackCreationTime?: unknown;
    now?: number;
  }
): boolean {
  return evaluateFreePromo(user, options).eligible;
}

export function formatFreePromoExpiry(expiresAt: number): string {
  const parts = new Intl.DateTimeFormat('ro-RO', {
    timeZone: 'Europe/Bucharest',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(new Date(expiresAt));
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '';
  return get('day') + '.' + get('month') + '.' + get('year');
}
