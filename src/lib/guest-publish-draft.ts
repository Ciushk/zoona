export const GUEST_AUTO_PUBLISH_KEY = 'zoona_guest_publish_draft_v1';
export const LOCAL_PHOTO_PREFIX = 'local://';

const DB_NAME = 'zoona_guest_publish_db_v1';
const STORE_NAME = 'photos';
const DRAFT_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24h
const AUTO_PUBLISH_MAX_AGE_MS = 15 * 60 * 1000; // 15 min

export interface GuestPhotoRecord {
  id: string;
  fullBlob: Blob;
  thumbBlob: Blob;
  contentType: 'image/webp' | 'image/jpeg';
  fullSizeBytes: number;
  thumbSizeBytes: number;
  createdAt: number;
}

export interface GuestAutoPublishPayload<TDraft = Record<string, unknown>> {
  draft: TDraft;
  selectedPromo: string;
  pendingAutoPublish: boolean;
  savedAt: number;
}

export function isLocalPhotoRef(url: string | undefined | null): boolean {
  return typeof url === 'string' && url.startsWith(LOCAL_PHOTO_PREFIX);
}

export function getLocalPhotoId(url: string): string {
  return url.slice(LOCAL_PHOTO_PREFIX.length);
}

export function toLocalPhotoRef(id: string): string {
  return `${LOCAL_PHOTO_PREFIX}${id}`;
}

function openGuestPhotoDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof window.indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveGuestPhoto(record: GuestPhotoRecord): Promise<boolean> {
  const db = await openGuestPhotoDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function getGuestPhoto(id: string): Promise<GuestPhotoRecord | null> {
  const db = await openGuestPhotoDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as GuestPhotoRecord | undefined) || null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function deleteGuestPhoto(id: string): Promise<void> {
  const db = await openGuestPhotoDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function clearGuestPhotos(): Promise<void> {
  const db = await openGuestPhotoDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export function saveGuestAutoPublishDraft<TDraft>(payload: {
  draft: TDraft;
  selectedPromo: string;
  pendingAutoPublish: boolean;
}): void {
  if (typeof window === 'undefined') return;
  try {
    const data: GuestAutoPublishPayload<TDraft> = {
      draft: payload.draft,
      selectedPromo: payload.selectedPromo,
      pendingAutoPublish: payload.pendingAutoPublish,
      savedAt: Date.now(),
    };
    window.localStorage.setItem(GUEST_AUTO_PUBLISH_KEY, JSON.stringify(data));
  } catch {
    // ignore quota/private mode errors
  }
}

export function loadGuestAutoPublishDraft<TDraft>(): GuestAutoPublishPayload<TDraft> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(GUEST_AUTO_PUBLISH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GuestAutoPublishPayload<TDraft>>;
    if (!parsed || typeof parsed !== 'object' || !parsed.draft || typeof parsed.savedAt !== 'number') {
      window.localStorage.removeItem(GUEST_AUTO_PUBLISH_KEY);
      return null;
    }
    const age = Date.now() - parsed.savedAt;
    if (age > DRAFT_MAX_AGE_MS) {
      window.localStorage.removeItem(GUEST_AUTO_PUBLISH_KEY);
      return null;
    }
    return {
      draft: parsed.draft,
      selectedPromo: typeof parsed.selectedPromo === 'string' ? parsed.selectedPromo : 'none',
      pendingAutoPublish: Boolean(parsed.pendingAutoPublish) && age <= AUTO_PUBLISH_MAX_AGE_MS,
      savedAt: parsed.savedAt,
    };
  } catch {
    return null;
  }
}

export function clearGuestAutoPublishDraft(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(GUEST_AUTO_PUBLISH_KEY);
  } catch {
    // ignore
  }
}
