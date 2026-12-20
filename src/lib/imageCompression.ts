export const MAX_IMAGE_INPUT_BYTES = 15 * 1024 * 1024; // 15 MB
export const FULL_MAX_DIMENSION = 1200;
export const THUMB_MAX_DIMENSION = 480;

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp|heic|heif)$/i;

export interface CompressedImageResult {
  fullBlob: Blob;
  thumbBlob: Blob;
  contentType: 'image/webp' | 'image/jpeg';
  width: number;
  height: number;
  fullSizeBytes: number;
  thumbSizeBytes: number;
}

function isValidImageFile(file: File): boolean {
  if (file.type && ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) {
    return true;
  }
  if (!file.type && ALLOWED_EXTENSIONS.test(file.name)) {
    return true;
  }
  if (file.type.startsWith('image/') && ALLOWED_EXTENSIONS.test(file.name)) {
    return true;
  }
  return false;
}

let cachedWebpSupport: boolean | null = null;

function supportsWebpEncoding(): boolean {
  if (cachedWebpSupport !== null) return cachedWebpSupport;
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const dataUrl = canvas.toDataURL('image/webp');
    cachedWebpSupport = dataUrl.startsWith('data:image/webp');
  } catch {
    cachedWebpSupport = false;
  }
  return cachedWebpSupport;
}

type DecodedSource = {
  source: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  cleanup: () => void;
};

async function decodeImageWithExif(file: File): Promise<DecodedSource> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: 'from-image',
      });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement below (e.g., if browser rejects options or HEIC)
    }
  }

  return new Promise<DecodedSource>((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      const isHeic =
        file.type === 'image/heic' ||
        file.type === 'image/heif' ||
        /\.(heic|heif)$/i.test(file.name);
      reject(
        new Error(
          isHeic
            ? 'Formatul HEIC nu este suportat de acest browser. Încearcă o poză JPG, PNG sau WebP.'
            : `Fișierul „${file.name}” nu este o imagine validă.`
        )
      );
    };
    img.src = objectUrl;
  });
}

function computeTargetDimensions(
  srcWidth: number,
  srcHeight: number,
  maxDimension: number
): { width: number; height: number } {
  if (srcWidth <= 0 || srcHeight <= 0) {
    return { width: maxDimension, height: maxDimension };
  }
  const longest = Math.max(srcWidth, srcHeight);
  if (longest <= maxDimension) {
    return { width: srcWidth, height: srcHeight };
  }
  const scale = maxDimension / longest;
  return {
    width: Math.max(1, Math.round(srcWidth * scale)),
    height: Math.max(1, Math.round(srcHeight * scale)),
  };
}

function renderToBlob(
  source: ImageBitmap | HTMLImageElement,
  targetWidth: number,
  targetHeight: number,
  mimeType: 'image/webp' | 'image/jpeg',
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      reject(new Error('Browserul nu suportă procesarea imaginilor (Canvas 2D).'));
      return;
    }

    if (mimeType === 'image/jpeg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetWidth, targetHeight);
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, targetWidth, targetHeight);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Nu am putut comprima imaginea. Încearcă alt fișier.'));
          return;
        }
        resolve(blob);
      },
      mimeType,
      quality
    );
  });
}

export async function compressListingImage(file: File): Promise<CompressedImageResult> {
  if (!isValidImageFile(file)) {
    throw new Error(
      `Fișierul „${file.name}” nu este o imagine acceptată. Folosește JPG, PNG sau WebP.`
    );
  }

  if (file.size > MAX_IMAGE_INPUT_BYTES) {
    throw new Error(
      `Imaginea „${file.name}” depășește limita de 15 MB înainte de compresie.`
    );
  }

  const decoded = await decodeImageWithExif(file);
  try {
    const useWebp = supportsWebpEncoding();
    const contentType: 'image/webp' | 'image/jpeg' = useWebp ? 'image/webp' : 'image/jpeg';
    const fullQuality = useWebp ? 0.82 : 0.84;
    const thumbQuality = useWebp ? 0.78 : 0.8;

    const fullDims = computeTargetDimensions(decoded.width, decoded.height, FULL_MAX_DIMENSION);
    const thumbDims = computeTargetDimensions(decoded.width, decoded.height, THUMB_MAX_DIMENSION);

    const [fullBlob, thumbBlob] = await Promise.all([
      renderToBlob(decoded.source, fullDims.width, fullDims.height, contentType, fullQuality),
      renderToBlob(decoded.source, thumbDims.width, thumbDims.height, contentType, thumbQuality),
    ]);

    return {
      fullBlob,
      thumbBlob,
      contentType,
      width: fullDims.width,
      height: fullDims.height,
      fullSizeBytes: fullBlob.size,
      thumbSizeBytes: thumbBlob.size,
    };
  } finally {
    decoded.cleanup();
  }
}
