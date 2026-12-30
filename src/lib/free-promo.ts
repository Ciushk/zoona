/**
 * Every account gets one free 7-day activation, regardless of when the account
 * was created or how many listings it has. A missing flag means unused.
 */
export function hasUsedFreePromo(
  user: object | null | undefined,
  hasServerClaim = false
): boolean {
  if (hasServerClaim) return true;
  return (user as { firstListingPromoUsed?: unknown } | null | undefined)?.firstListingPromoUsed === true;
}

export function isEligibleForFreePromo(
  user: object | null | undefined,
  hasServerClaim = false
): boolean {
  return Boolean(user) && !hasUsedFreePromo(user, hasServerClaim);
}
