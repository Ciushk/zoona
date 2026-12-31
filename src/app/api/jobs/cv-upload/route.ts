import { NextResponse } from 'next/server';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getAdminAuth } from '@/lib/firebase-admin';
import { createR2Client, getR2Config, getR2OwnerPrefix } from '@/lib/r2';

const MAX_PDF_BYTES = 5 * 1024 * 1024; // 5 MB

export async function POST(req: Request) {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return NextResponse.json({ error: 'Autentificare necesară.' }, { status: 401 });
  }

  const adminAuth = getAdminAuth();
  if (!adminAuth) {
    return NextResponse.json({ error: 'Auth indisponibil.' }, { status: 500 });
  }

  let uid: string;
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    uid = decoded.uid;
  } catch {
    return NextResponse.json({ error: 'Sesiune invalidă.' }, { status: 401 });
  }

  const r2Cfg = getR2Config();
  if (!r2Cfg) {
    return NextResponse.json({ error: 'Stocarea fișierelor nu este configurată.' }, { status: 500 });
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: 'Date formular invalide.' }, { status: 400 });
  }

  const file = formData.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Lipsește fișierul PDF.' }, { status: 400 });
  }

  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    return NextResponse.json({ error: 'Sunt acceptate doar fișiere PDF.' }, { status: 400 });
  }

  if (file.size <= 0 || file.size > MAX_PDF_BYTES) {
    return NextResponse.json({ error: 'Fișierul PDF trebuie să aibă cel mult 5 MB.' }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  // Verificăm semnătura %PDF
  if (buffer.slice(0, 4).toString('ascii') !== '%PDF') {
    return NextResponse.json({ error: 'Fișierul selectat nu este un PDF valid.' }, { status: 400 });
  }

  const safeName = file.name
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .slice(0, 80);
  const ownerPrefix = getR2OwnerPrefix(uid);
  const key = `cvs/${ownerPrefix}/${Date.now()}-${safeName}`;

  try {
    const client = createR2Client();
    await client.send(
      new PutObjectCommand({
        Bucket: r2Cfg.bucketName,
        Key: key,
        Body: buffer,
        ContentType: 'application/pdf',
        ContentDisposition: `inline; filename="${safeName}"`,
      })
    );
    return NextResponse.json({ key, name: file.name.slice(0, 120) });
  } catch (err) {
    console.error('[POST /api/jobs/cv-upload] R2 error:', err);
    return NextResponse.json({ error: 'Nu am putut încărca CV-ul PDF.' }, { status: 500 });
  }
}
