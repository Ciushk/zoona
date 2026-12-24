import crypto from 'node:crypto';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { NextResponse } from 'next/server';
import { verifyUserRequest } from '@/lib/ads-server';
import { createR2Client, getR2Config, getR2OwnerPrefix } from '@/lib/r2';

const MAX_AD_IMAGE_BYTES = 300 * 1024; // 300 KB
const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export async function POST(req: Request) {
  const user = await verifyUserRequest(req);
  if (!user) {
    return NextResponse.json({ error: 'Autentificare necesară.' }, { status: 401 });
  }

  const r2Cfg = getR2Config();
  if (!r2Cfg) {
    return NextResponse.json(
      { error: 'Stocarea R2 nu este configurată momentan.' },
      { status: 503 }
    );
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: 'FormData invalid.' }, { status: 400 });
  }

  const file = formData.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Lipsește fișierul imagine.' }, { status: 400 });
  }

  const ext = ALLOWED_MIME_TO_EXT[file.type.toLowerCase()];
  if (!ext) {
    return NextResponse.json(
      { error: 'Format acceptat: JPG, PNG sau WebP.' },
      { status: 400 }
    );
  }

  if (file.size > MAX_AD_IMAGE_BYTES) {
    return NextResponse.json(
      { error: 'Imaginea depășește limita de 300 KB.' },
      { status: 400 }
    );
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const ownerPrefix = getR2OwnerPrefix(user.uid);
    const id = crypto.randomBytes(6).toString('hex');
    const variant = formData.get('variant') === 'logo' ? 'logo-' : '';
    const key = `ads/${ownerPrefix}/${variant}${Date.now()}-${id}.${ext}`;

    const client = createR2Client();
    await client.send(
      new PutObjectCommand({
        Bucket: r2Cfg.bucketName,
        Key: key,
        Body: buffer,
        ContentType: file.type,
        CacheControl: 'public, max-age=31536000, immutable',
      })
    );

    return NextResponse.json({
      ok: true,
      key,
      url: `${r2Cfg.publicUrl}/${key}`,
    });
  } catch (err) {
    console.error('[ads/upload] R2 upload failed:', err);
    return NextResponse.json(
      { error: 'Nu am putut încărca imaginea.' },
      { status: 500 }
    );
  }
}
