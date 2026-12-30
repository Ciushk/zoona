const ATTEMPT_KEY = 'zoona_publish_attempt_v1';
const MAX_AGE = 24 * 60 * 60 * 1000;

export type CreatedListingRef = { id: string; slug: string };

export const publishFlights = new Map<string, Promise<CreatedListingRef>>();
export const completedPublishes = new Map<string, CreatedListingRef>();

export function newPublishId(): string {
  const uuid =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  return 'lst-' + uuid;
}

export function restorePublishId(): { id: string; restored: boolean } {
  const fresh = { id: '', restored: false };
  try {
    if (typeof window !== 'undefined') {
      const raw = window.localStorage.getItem(ATTEMPT_KEY);
      if (raw) {
        const data = JSON.parse(raw) as { id?: string; savedAt?: number };
        if (
          typeof data.id === 'string' &&
          /^lst-[a-zA-Z0-9-]+$/.test(data.id) &&
          typeof data.savedAt === 'number' &&
          Date.now() - data.savedAt < MAX_AGE
        ) {
          return { id: data.id, restored: true };
        }
        window.localStorage.removeItem(ATTEMPT_KEY);
      }
    }
  } catch {
    // ignore storage errors
  }
  fresh.id = newPublishId();
  return fresh;
}

export function rememberPublishId(id: string): void {
  try {
    window.localStorage.setItem(ATTEMPT_KEY, JSON.stringify({ id, savedAt: Date.now() }));
  } catch {
    // ignore storage errors
  }
}

export function clearPublishId(id?: string): void {
  try {
    if (id) {
      const raw = window.localStorage.getItem(ATTEMPT_KEY);
      if (raw && (JSON.parse(raw) as { id?: string }).id !== id) return;
    }
    window.localStorage.removeItem(ATTEMPT_KEY);
  } catch {
    // ignore storage errors
  }
}

let heldOwner: object | null = null;
const listeners = new Set<() => void>();

export function setPublishOnboardingHold(owner: object, held: boolean): void {
  if (held) heldOwner = owner;
  else if (heldOwner === owner) heldOwner = null;
  else return;
  listeners.forEach((listener) => listener());
}

export function getPublishOnboardingHold(): boolean {
  return heldOwner !== null;
}

export function subscribePublishOnboardingHold(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
