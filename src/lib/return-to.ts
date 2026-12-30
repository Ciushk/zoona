const RETURN_KEY = 'zoona_return_to';

export function isSafeInternalPath(value: string | null | undefined): value is string {
  if (!value) return false;
  const path = value.trim();
  if (!path.startsWith('/') || path.startsWith('//')) return false;
  if (path.includes('\\') || path.includes('://')) return false;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(path)) return false;
  if (path.startsWith('/cont')) return false;
  return true;
}

export function rememberReturnTo(value: string): void {
  if (typeof window === 'undefined' || !isSafeInternalPath(value)) return;
  try {
    window.sessionStorage.setItem(RETURN_KEY, value);
  } catch {
    // ignore
  }
}

export function readReturnTo(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const stored = window.sessionStorage.getItem(RETURN_KEY);
    return isSafeInternalPath(stored) ? stored : null;
  } catch {
    return null;
  }
}

export function clearReturnTo(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(RETURN_KEY);
  } catch {
    // ignore
  }
}
