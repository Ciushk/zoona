import { getDownloadURL, getStorage, ref, uploadBytes } from 'firebase/storage';
import { auth, firebaseApp, isFirebaseConfigured } from './firebase';
import { compressListingImage } from './imageCompression';

export interface UploadedImageResult {
  fullUrl: string;
  thumbUrl: string;
  fullSizeBytes: number;
  thumbSizeBytes: number;
  provider: 'r2' | 'firebase' | 'local';
}

const CACHE_CONTROL_IMMUTABLE = 'public, max-age=31536000, immutable';

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Nu am putut citi imaginea comprimată.'));
      }
    };
    reader.onerror = () => reject(new Error('Eroare la citirea imaginii comprimate.'));
    reader.readAsDataURL(blob);
  });
}

async function uploadToFirebaseStorage(
  uid: string,
  fullBlob: Blob,
  thumbBlob: Blob,
  contentType: 'image/webp' | 'image/jpeg',
  kind: 'listing' | 'avatar'
): Promise<{ fullUrl: string; thumbUrl: string }> {
  if (!firebaseApp) {
    throw new Error('Firebase nu este inițializat.');
  }

  const storage = getStorage(firebaseApp);
  const now = new Date();
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const ext = contentType === 'image/jpeg' ? 'jpg' : 'webp';
  const folder = kind === 'avatar' ? 'avatars' : 'listings';
  const uuid =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

  const fullPath = `${folder}/${uid}/${yyyy}/${mm}/${uuid}.${ext}`;
  const thumbPath = `${folder}/${uid}/${yyyy}/${mm}/${uuid}_thumb.${ext}`;

  const metadata = {
    contentType,
    cacheControl: CACHE_CONTROL_IMMUTABLE,
  };

  const fullRef = ref(storage, fullPath);
  const thumbRef = ref(storage, thumbPath);

  await Promise.all([
    uploadBytes(fullRef, fullBlob, metadata),
    uploadBytes(thumbRef, thumbBlob, metadata),
  ]);

  const [fullUrl, thumbUrl] = await Promise.all([
    getDownloadURL(fullRef),
    getDownloadURL(thumbRef),
  ]);

  return { fullUrl, thumbUrl };
}

export interface CompressedImageBlobs {
  fullBlob: Blob;
  thumbBlob: Blob;
  contentType: 'image/webp' | 'image/jpeg';
  fullSizeBytes: number;
  thumbSizeBytes: number;
}

export async function uploadCompressedBlobs(
  compressed: CompressedImageBlobs,
  options?: { kind?: 'listing' | 'avatar' }
): Promise<UploadedImageResult> {
  const kind = options?.kind ?? 'listing';

  const currentUser = auth?.currentUser;
  const idToken = currentUser ? await currentUser.getIdToken().catch(() => null) : null;

  if (idToken && currentUser) {
    try {
      const presignRes = await fetch('/api/upload/presign', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          contentType: compressed.contentType,
          kind,
          hasThumb: true,
          fileSize: compressed.fullBlob.size,
          thumbSize: compressed.thumbBlob?.size,
        }),
      });

      if (presignRes.ok) {
        const data = (await presignRes.json()) as {
          provider: 'r2' | 'firebase';
          fullUploadUrl?: string;
          fullPublicUrl?: string;
          thumbUploadUrl?: string;
          thumbPublicUrl?: string;
        };

        if (data.provider === 'r2' && data.fullUploadUrl && data.fullPublicUrl) {
          const uploadHeaders = {
            'Content-Type': compressed.contentType,
            'Cache-Control': CACHE_CONTROL_IMMUTABLE,
          };

          const uploads: Promise<Response>[] = [
            fetch(data.fullUploadUrl, {
              method: 'PUT',
              headers: uploadHeaders,
              body: compressed.fullBlob,
            }),
          ];

          if (data.thumbUploadUrl) {
            uploads.push(
              fetch(data.thumbUploadUrl, {
                method: 'PUT',
                headers: uploadHeaders,
                body: compressed.thumbBlob,
              })
            );
          }

          const results = await Promise.all(uploads);
          if (results.some((r) => !r.ok)) {
            throw new Error('Încărcarea în Cloudflare R2 a eșuat.');
          }

          return {
            fullUrl: data.fullPublicUrl,
            thumbUrl: data.thumbPublicUrl || data.fullPublicUrl,
            fullSizeBytes: compressed.fullSizeBytes,
            thumbSizeBytes: compressed.thumbSizeBytes,
            provider: 'r2',
          };
        }

        if (
          data.provider === 'firebase' &&
          isFirebaseConfigured &&
          process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
        ) {
          const { fullUrl, thumbUrl } = await uploadToFirebaseStorage(
            currentUser.uid,
            compressed.fullBlob,
            compressed.thumbBlob,
            compressed.contentType,
            kind
          );

          return {
            fullUrl,
            thumbUrl,
            fullSizeBytes: compressed.fullSizeBytes,
            thumbSizeBytes: compressed.thumbSizeBytes,
            provider: 'firebase',
          };
        }
      }
    } catch (err) {
      // If user is authenticated and R2/Firebase failed unexpectedly, still allow local compressed fallback
      // only when no storage bucket is available; otherwise rethrow so user sees the error.
      if (process.env.NEXT_PUBLIC_R2_PUBLIC_URL) {
        throw err;
      }
    }
  }

  // Fallback for local preview / unauthenticated draft before login
  const [fullUrl, thumbUrl] = await Promise.all([
    blobToDataUrl(compressed.fullBlob),
    blobToDataUrl(compressed.thumbBlob),
  ]);

  return {
    fullUrl,
    thumbUrl,
    fullSizeBytes: compressed.fullSizeBytes,
    thumbSizeBytes: compressed.thumbSizeBytes,
    provider: 'local',
  };
}

export async function deleteUploadedImages(urls: Array<string | null | undefined>): Promise<void> {
  const remoteUrls = Array.from(
    new Set(
      urls.filter(
        (u): u is string =>
          typeof u === 'string' && u.startsWith('https://')
      )
    )
  );
  if (remoteUrls.length === 0) return;

  const currentUser = auth?.currentUser;
  const idToken = currentUser ? await currentUser.getIdToken().catch(() => null) : null;
  if (!idToken) return;

  try {
    await fetch('/api/upload/delete', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ urls: remoteUrls }),
    });
  } catch {
    // Best-effort cleanup; never block UI deletion
  }
}

export async function uploadCompressedImage(
  file: File,
  options?: { kind?: 'listing' | 'avatar' }
): Promise<UploadedImageResult> {
  const compressed = await compressListingImage(file);
  return uploadCompressedBlobs(compressed, options);
}
