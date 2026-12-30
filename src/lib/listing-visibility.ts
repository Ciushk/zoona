import type { Listing } from './types';

type VisibilityFields = {
  status?: string;
  expires_at?: string;
  created_at?: string;
  softDeleted?: boolean;
  hidden?: boolean;
  adminHidden?: boolean;
  isHidden?: boolean;
  suspended?: boolean;
  moderationStatus?: string;
  moderation_status?: string;
};

const PUBLIC_DETAIL_STATUSES = new Set(['active', 'sold', 'expired', 'paused']);
const BLOCKED_MODERATION = new Set([
  'pending_review',
  'rejected',
  'suspended',
  'hidden',
  'deleted',
]);

/**
 * Shared public visibility check.
 * Default: only listings that can appear in public feeds.
 * allowInactive: also keeps ordinary sold, expired and paused listings, whose
 * detail pages remain reachable, but never hidden or moderated listings.
 */
export function isListingPubliclyVisible(
  listing: (Listing | Record<string, unknown> | VisibilityFields) | null | undefined,
  options?: { allowInactive?: boolean }
): boolean {
  if (!listing) return false;
  const l = listing as unknown as VisibilityFields;
  if (
    l.softDeleted === true ||
    l.hidden === true ||
    l.adminHidden === true ||
    l.isHidden === true ||
    l.suspended === true
  ) {
    return false;
  }
  if (
    (l.moderationStatus && BLOCKED_MODERATION.has(l.moderationStatus)) ||
    (l.moderation_status && BLOCKED_MODERATION.has(l.moderation_status))
  ) {
    return false;
  }
  const status = String(l.status || '');
  if (options?.allowInactive) return PUBLIC_DETAIL_STATUSES.has(status);
  if (status !== 'active') return false;
  if (l.expires_at) {
    const expires = new Date(l.expires_at).getTime();
    if (Number.isFinite(expires) && expires <= Date.now()) return false;
  } else if (l.created_at) {
    const created = new Date(l.created_at).getTime();
    if (Number.isFinite(created) && created + 30 * 24 * 60 * 60 * 1000 <= Date.now()) {
      return false;
    }
  }
  return true;
}
