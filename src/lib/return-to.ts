const RETURN_KEY = 'zoona_publish_login_return';
const LEGACY_RETURN_KEY = 'zoona_return_to';
const CAMPAIGN_KEY = 'zoona_campaign_landing';

function isPublishPath(pathname: string): boolean {
  return pathname === '/publica' || pathname === '/publica/' || pathname.startsWith('/publica/');
}

function isAccountPath(pathname: string): boolean {
  return pathname === '/cont' || pathname.startsWith('/cont/');
}

export function isSafeInternalPath(value: string | null | undefined): value is string {
  if (!value) return false;
  const path = value.trim();
  if (path !== value || !path.startsWith('/') || path.startsWith('//')) return false;
  if (path.includes('\\') || path.includes('://')) return false;
  if (Array.from(path).some((ch) => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127)) return false;
  try {
    return new URL(path, 'https://zoona.ro').origin === 'https://zoona.ro';
  } catch {
    return false;
  }
}

export function clearReturnTo(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(RETURN_KEY);
    window.sessionStorage.removeItem(LEGACY_RETURN_KEY);
  } catch {
    // ignore
  }
}

// Attribution only. This value must never determine a post-login redirect.
export function rememberCampaignLanding(value: string): void {
  if (typeof window === 'undefined' || !isSafeInternalPath(value)) return;
  try {
    const existing = window.sessionStorage.getItem(CAMPAIGN_KEY);
    if (isSafeInternalPath(existing)) return;
    const params = new URL(value, window.location.origin).searchParams;
    let campaign = false;
    params.forEach((v, k) => {
      if (v && (k.startsWith('utm_') || k === 'ttclid' || k === 'gclid' || k === 'fbclid')) {
        campaign = true;
      }
    });
    if (campaign) window.sessionStorage.setItem(CAMPAIGN_KEY, value);
  } catch {
    // ignore
  }
}

export function beginLogin(navigatingToAccount = false): void {
  if (typeof window === 'undefined') return;
  const pathname = window.location.pathname;
  if (isPublishPath(pathname)) {
    clearReturnTo();
    const current = window.location.pathname + window.location.search + window.location.hash;
    if (!isSafeInternalPath(current)) return;
    try {
      window.sessionStorage.setItem(RETURN_KEY, current);
    } catch {
      // ignore
    }
    return;
  }
  // Continuing on the account page preserves a login that started on /publica.
  if (isAccountPath(pathname) && !navigatingToAccount) return;
  clearReturnTo();
}

export function readReturnTo(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const stored = window.sessionStorage.getItem(RETURN_KEY);
    if (!isSafeInternalPath(stored)) return null;
    return isPublishPath(new URL(stored, window.location.origin).pathname) ? stored : null;
  } catch {
    return null;
  }
}
