export const FACEBOOK_LOGIN_PENDING_REVIEW = true;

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
