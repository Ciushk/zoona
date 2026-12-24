import { NextResponse } from 'next/server';
import { DeleteObjectsCommand } from '@aws-sdk/client-s3';
import { getAdminAuth } from '@/lib/firebase-admin';
import {
  createR2Client,
  extractR2KeyFromUrl,
  getR2Config,
  getR2OwnerPrefix,
  isR2Configured,
} from '@/lib/r2';

interface DeletePayload {
  urls?: unknown;
}

export async function POST(req: Request) {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!idToken) {
    return NextResponse.json({ error: 'Autentificare necesară.' }, { status: 401 });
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

  if (!isR2Configured()) {
    return NextResponse.json({ ok: true, skipped: true, deleted: 0 });
  }

  const cfg = getR2Config();
  if (!cfg) {
    return NextResponse.json({ ok: true, skipped: true, deleted: 0 });
  }

  let body: DeletePayload;
  try {
    body = (await req.json()) as DeletePayload;
  } catch {
    return NextResponse.json({ error: 'Payload JSON invalid.' }, { status: 400 });
  }

  const rawUrls = Array.isArray(body.urls)
    ? body.urls.filter((u): u is string => typeof u === 'string' && u.length > 0)
    : [];

  const allowedListingPrefix = `listings/${getR2OwnerPrefix(uid)}/`;
  const allowedLegacyListingPrefix = `listings/${uid}/`;
  const allowedAvatarPrefix = `avatars/${uid}/`;

  const ownedKeys = Array.from(
    new Set(
      rawUrls
        .map((url) => extractR2KeyFromUrl(url))
        .filter(
          (key): key is string =>
            Boolean(key) &&
            (key!.startsWith(allowedListingPrefix) ||
              key!.startsWith(allowedLegacyListingPrefix) ||
              key!.startsWith(allowedAvatarPrefix))
        )
    )
  );

  if (ownedKeys.length === 0) {
    return NextResponse.json({ ok: true, deleted: 0 });
  }

  try {
    const r2 = createR2Client();
    await r2.send(
      new DeleteObjectsCommand({
        Bucket: cfg.bucketName,
        Delete: {
          Objects: ownedKeys.map((Key) => ({ Key })),
          Quiet: true,
        },
      })
    );
    return NextResponse.json({ ok: true, deleted: ownedKeys.length });
  } catch (err) {
    console.error('R2 delete error:', err);
    return NextResponse.json(
      { error: 'Nu am putut șterge fișierele din stocare.' },
      { status: 500 }
    );
  }
}
