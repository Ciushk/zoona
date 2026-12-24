import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { getAdminAuth } from '@/lib/firebase-admin';
import { createR2Client, getR2Config, getR2OwnerPrefix, isR2Configured } from '@/lib/r2';

const PRESIGN_EXPIRES_SECONDS = 300; // 5 minute
const CACHE_CONTROL_IMMUTABLE = 'public, max-age=31536000, immutable';

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

interface PresignPayload {
  contentType?: unknown;
  kind?: unknown;
  hasThumb?: unknown;
  fileSize?: unknown;
  thumbSize?: unknown;
}

export async function POST(req: Request) {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!idToken) {
    return NextResponse.json(
      { error: 'Autentificarea este necesară pentru a încărca imagini.' },
      { status: 401 }
    );
  }

  const adminAuth = getAdminAuth();
  if (!adminAuth) {
    return NextResponse.json(
      { error: 'Serviciul de autentificare server nu este disponibil.' },
      { status: 500 }
    );
  }

  let uid: string;
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    uid = decoded.uid;
  } catch {
    return NextResponse.json(
      { error: 'Sesiunea de autentificare este invalidă sau a expirat.' },
      { status: 401 }
    );
  }

  let body: PresignPayload;
  try {
    body = (await req.json()) as PresignPayload;
  } catch {
    return NextResponse.json({ error: 'Payload JSON invalid.' }, { status: 400 });
  }

  const contentType = body.contentType;
  const kind = body.kind;
  const hasThumb = Boolean(body.hasThumb);
  const fileSize = typeof body.fileSize === 'number' ? body.fileSize : NaN;
  const thumbSize = typeof body.thumbSize === 'number' ? body.thumbSize : NaN;

  if (contentType !== 'image/webp' && contentType !== 'image/jpeg') {
    return NextResponse.json(
      { error: 'Tip de fișier invalid. Sunt acceptate doar image/webp și image/jpeg.' },
      { status: 400 }
    );
  }

  if (kind !== 'listing' && kind !== 'avatar') {
    return NextResponse.json(
      { error: 'Parametrul kind trebuie să fie listing sau avatar.' },
      { status: 400 }
    );
  }

  if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > MAX_IMAGE_BYTES) {
    return NextResponse.json(
      { error: 'Dimensiunea fișierului este invalidă sau depășește limita de 10 MB.' },
      { status: 400 }
    );
  }

  if (hasThumb && (!Number.isFinite(thumbSize) || thumbSize <= 0 || thumbSize > MAX_IMAGE_BYTES)) {
    return NextResponse.json(
      { error: 'Dimensiunea miniaturii este invalidă sau depășește limita de 10 MB.' },
      { status: 400 }
    );
  }

  if (!isR2Configured()) {
    return NextResponse.json({ provider: 'firebase' });
  }

  const cfg = getR2Config();
  if (!cfg) {
    return NextResponse.json({ provider: 'firebase' });
  }

  const now = new Date();
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const ext = contentType === 'image/jpeg' ? 'jpg' : 'webp';
  const folder = kind === 'avatar' ? 'avatars' : 'listings';
  const ownerSegment = kind === 'listing' ? getR2OwnerPrefix(uid) : uid;
  const id = randomUUID();

  const fullKey = `${folder}/${ownerSegment}/${yyyy}/${mm}/${id}.${ext}`;
  const thumbKey = hasThumb ? `${folder}/${ownerSegment}/${yyyy}/${mm}/${id}_thumb.${ext}` : null;

  try {
    const r2 = createR2Client();

    const fullCommand = new PutObjectCommand({
      Bucket: cfg.bucketName,
      Key: fullKey,
      ContentType: contentType,
      ContentLength: Math.round(fileSize),
      CacheControl: CACHE_CONTROL_IMMUTABLE,
    });
    const fullUploadUrl = await getSignedUrl(r2, fullCommand, {
      expiresIn: PRESIGN_EXPIRES_SECONDS,
    });
    const fullPublicUrl = `${cfg.publicUrl}/${fullKey}`;

    if (thumbKey) {
      const thumbCommand = new PutObjectCommand({
        Bucket: cfg.bucketName,
        Key: thumbKey,
        ContentType: contentType,
        ContentLength: Math.round(thumbSize),
        CacheControl: CACHE_CONTROL_IMMUTABLE,
      });
      const thumbUploadUrl = await getSignedUrl(r2, thumbCommand, {
        expiresIn: PRESIGN_EXPIRES_SECONDS,
      });
      const thumbPublicUrl = `${cfg.publicUrl}/${thumbKey}`;

      return NextResponse.json({
        provider: 'r2',
        fullUploadUrl,
        fullPublicUrl,
        thumbUploadUrl,
        thumbPublicUrl,
        keys: [fullKey, thumbKey],
      });
    }

    return NextResponse.json({
      provider: 'r2',
      fullUploadUrl,
      fullPublicUrl,
      keys: [fullKey],
    });
  } catch (err) {
    console.error('R2 presign error:', err);
    return NextResponse.json(
      { error: 'Nu am putut genera link-ul de încărcare.' },
      { status: 500 }
    );
  }
}
