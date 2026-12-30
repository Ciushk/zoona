const RETURN_KEY = 'zoona_return_to';
const CAMPAIGN_KEY = 'zoona_campaign_landing';

export function isSafeInternalPath(value: string | null | undefined): value is string {
  if (!value) return false;
  const path = value.trim();
  if (!path.startsWith('/') || path.startsWith('//')) return false;
  if (path.includes('\\') || path.includes('://')) return false;
  if (/[\u0000-\u001f\u007f]/.test(path)) return false;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(path)) return false;
  if (path.startsWith('/cont')) return false;
  try {
    return new URL(path, 'https://zoona.ro').origin === 'https://zoona.ro';
  } catch {
    return false;
  }
}

export function rememberReturnTo(value: string): void {
  if (typeof window === 'undefined' || !isSafeInternalPath(value)) return;
  try {
    window.sessionStorage.setItem(RETURN_KEY, value);
  } catch {
    // ignore
  }
}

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

function hasUnpublishedDraft(): boolean {
  try {
    const auto = window.localStorage.getItem('zoona_guest_publish_draft_v1');
    if (auto) {
      const parsed = JSON.parse(auto);
      if (parsed?.draft && typeof parsed.savedAt === 'number' && Date.now() - parsed.savedAt < 86400000) {
        return true;
      }
    }
    const raw = window.localStorage.getItem('zoona_publish_draft_guest');
    if (!raw) return false;
    const d = JSON.parse(raw);
    return Boolean(
      d &&
        ((typeof d.title === 'string' && d.title.trim()) ||
          (typeof d.description === 'string' && d.description.trim()) ||
          (typeof d.price === 'string' && d.price.trim()) ||
          (Array.isArray(d.images) && d.images.length > 0) ||
          (d.attributes && typeof d.attributes === 'object' && Object.keys(d.attributes).length > 0))
    );
  } catch {
    return false;
  }
}

export function readReturnTo(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const campaign = window.sessionStorage.getItem(CAMPAIGN_KEY);
    const landing = isSafeInternalPath(campaign) ? campaign : null;
    const stored = window.sessionStorage.getItem(RETURN_KEY);
    const previous = isSafeInternalPath(stored) ? stored : null;
    const draft = hasUnpublishedDraft();
    if (landing) {
      const landingPath = new URL(landing, window.location.origin).pathname;
      if (landingPath === '/publica' || landingPath.startsWith('/publica/')) return landing;
      if (draft) return landing;
    } else if (draft) {
      if (previous && new URL(previous, window.location.origin).pathname.replace(/\/$/, '') === '/publica') {
        return previous;
      }
      return '/publica';
    }
    return previous;
  } catch {
    return null;
  }
}

export function clearReturnTo(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(RETURN_KEY);
    window.sessionStorage.removeItem(CAMPAIGN_KEY);
  } catch {
    // ignore
  }
}
