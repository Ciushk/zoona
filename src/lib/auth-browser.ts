export const FACEBOOK_LOGIN_PENDING_REVIEW = false;

export const IN_APP_GOOGLE_ERROR_MESSAGE = FACEBOOK_LOGIN_PENDING_REVIEW
  ? 'Din aplicația Facebook, Google nu permite conectarea directă. Folosește contul cu email sau deschide zoona.ro în Chrome/Safari.'
  : 'Din aplicația Facebook, Google nu permite conectarea directă. Folosește «Continuă cu Facebook», contul cu email sau deschide zoona.ro în Chrome/Safari.';

export function isInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /FBAN|FBAV|FB_IAB|Instagram|TikTok|BytedanceWebview|musical_ly/i.test(ua);
}

export function isMobileAuthBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  if (isInAppBrowser()) return true;
  const ua = navigator.userAgent || '';
  if (
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua)
  ) {
    return true;
  }
  // iPadOS Safari in desktop-mode reports MacIntel with touch points
  if (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) {
    return true;
  }
  return false;
}

export function isDisallowedUserAgentError(error: unknown): boolean {
  const str =
    typeof error === 'object' && error !== null
      ? `${'code' in error ? String((error as { code: unknown }).code) : ''} ${
          'message' in error ? String((error as { message: unknown }).message) : ''
        }`
      : String(error || '');
  return /disallowed_useragent/i.test(str);
}

export const FACEBOOK_REDIRECT_KEY = 'zoona_facebook_redirect_pending';

export function hasPendingFacebookRedirect(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.sessionStorage.getItem(FACEBOOK_REDIRECT_KEY);
    if (raw) {
      if (Number(raw) > Date.now()) return true;
      window.sessionStorage.removeItem(FACEBOOK_REDIRECT_KEY);
    }
    // Support redirects started before this version was deployed.
    if (window.sessionStorage.getItem('zoona_auth_redirect_provider') === 'facebook') {
      const meta = window.localStorage.getItem('zoona_auth_redirect_v2');
      if (meta) {
        const parsed = JSON.parse(meta) as { provider?: string; expiresAt?: number };
        return parsed.provider === 'facebook' && Boolean(parsed.expiresAt && parsed.expiresAt > Date.now());
      }
    }
  } catch {
    // Storage may be unavailable in some in-app browsers.
  }
  return false;
}

export function markFacebookRedirectPending(): void {
  try {
    window.sessionStorage.setItem(FACEBOOK_REDIRECT_KEY, String(Date.now() + 5 * 60 * 1000));
  } catch {
    // Ignore storage errors.
  }
}

export function clearFacebookRedirectPending(): void {
  try {
    window.sessionStorage.removeItem(FACEBOOK_REDIRECT_KEY);
  } catch {
    // Ignore storage errors.
  }
}

// Show the loading screen before hydration when returning from Facebook.
export const FACEBOOK_REDIRECT_PREPAINT_SCRIPT = "(function(){try{var s=sessionStorage,l=localStorage,p=Number(s.getItem('zoona_facebook_redirect_pending'))>Date.now();if(!p&&s.getItem('zoona_auth_redirect_provider')==='facebook'){var m=JSON.parse(l.getItem('zoona_auth_redirect_v2')||'null');p=!!(m&&m.provider==='facebook'&&m.expiresAt>Date.now());}if(p){var d=document.documentElement;d.setAttribute('data-zoona-fb-pending','1');setTimeout(function(){d.removeAttribute('data-zoona-fb-pending');},15000);}}catch(e){}})();";
