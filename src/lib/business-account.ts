import type { UserProfile } from './types';

type BusinessLikeUser =
  | Pick<UserProfile, 'accountType' | 'businessProfile'>
  | null
  | undefined;

/**
 * Cont de firmă / PFA activ: fie accountType === 'business', fie are un profil de firmă
 * completat sau verificat (unele conturi verificate ANAF au rămas cu accountType 'individual').
 */
export function isBusinessUser(user: BusinessLikeUser): boolean {
  if (!user) return false;
  if (user.accountType === 'business') return true;
  const bp = user.businessProfile;
  if (!bp) return false;
  if (bp.verificationStatus === 'verified') return true;
  return Boolean(bp.companyName?.trim() || bp.cui?.trim());
}

/** Firmă verificată (ANAF / moderare). */
export function isVerifiedBusinessUser(user: BusinessLikeUser): boolean {
  const bp = user?.businessProfile as
    | (NonNullable<UserProfile['businessProfile']> & { verified?: boolean })
    | undefined;
  if (!bp) return false;
  return bp.verificationStatus === 'verified' || bp.verified === true;
}

/** Normalizează un website de firmă la un URL http(s) sigur; null dacă nu e valid. */
export function safeWebsiteUrl(raw?: string | null): string | null {
  const value = (raw || '').trim();
  if (!value) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) && !/^https?:\/\//i.test(value)) return null;
  const candidate = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(candidate);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (!url.hostname.includes('.')) return null;
    return url.toString();
  } catch {
    return null;
  }
}
