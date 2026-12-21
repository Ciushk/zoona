import { NextResponse } from 'next/server';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { extractText } from 'unpdf';
import { parseCvTextLocally } from '@/lib/cv-parser';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { createR2Client, getR2Config, isR2Configured } from '@/lib/r2';
import type { UserProfile } from '@/lib/types';

const MAX_CV_PDF_BYTES = 5 * 1024 * 1024; // 5 MB

export async function POST(req: Request) {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken) {
    return NextResponse.json({ error: 'Autentificare necesară.' }, { status: 401 });
  }

  const adminAuth = getAdminAuth();
  const adminDb = getAdminDb();
  if (!adminAuth || !adminDb) {
    return NextResponse.json({ error: 'Firebase Admin indisponibil.' }, { status: 500 });
  }

  let uid: string;
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    uid = decoded.uid;
  } catch {
    return NextResponse.json({ error: 'Sesiune invalidă.' }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: 'Cerere multipart/form-data invalidă.' }, { status: 400 });
  }

  const file = formData.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Te rugăm să încarci un fișier PDF.' }, { status: 400 });
  }

  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdf) {
    return NextResponse.json(
      { error: 'Sunt acceptate doar fișiere PDF (.pdf).' },
      { status: 400 }
    );
  }

  if (file.size > MAX_CV_PDF_BYTES) {
    return NextResponse.json(
      { error: 'Fișierul PDF depășește limita maximă de 5 MB.' },
      { status: 400 }
    );
  }

  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);

  // 1. Upload private PDF to Cloudflare R2 if configured
  let cvPdfKey: string | null = null;
  if (isR2Configured()) {
    const cfg = getR2Config();
    if (cfg) {
      cvPdfKey = `cv/${uid}/${Date.now()}.pdf`;
      try {
        const r2 = createR2Client();
        await r2.send(
          new PutObjectCommand({
            Bucket: cfg.bucketName,
            Key: cvPdfKey,
            Body: Buffer.from(arrayBuffer),
            ContentType: 'application/pdf',
          })
        );
      } catch (err) {
        console.warn('R2 private CV upload failed (continuing parse):', err);
        cvPdfKey = null;
      }
    }
  }

  // 2. Extract text locally with unpdf (zero external AI)
  let rawText = '';
  try {
    const parsed = await extractText(bytes, { mergePages: true });
    rawText = typeof parsed.text === 'string' ? parsed.text : '';
  } catch (err) {
    console.warn('unpdf extraction failed:', err);
    rawText = '';
  }

  // 3. Fallback contact info from user's Zoona profile
  const userSnap = await adminDb.collection('users').doc(uid).get().catch(() => null);
  const userProfile = userSnap?.exists ? (userSnap.data() as UserProfile) : null;

  const { extractedProfile, missingOrUncertainFields } = parseCvTextLocally(rawText, {
    name: userProfile?.name,
    email: userProfile?.email,
    phone: userProfile?.phone,
    county: userProfile?.county,
    city: userProfile?.city,
  });

  return NextResponse.json({
    ok: true,
    extractedProfile: {
      ...extractedProfile,
      cvPdfKey,
      cvPdfName: file.name,
    },
    missingOrUncertainFields,
    cvPdfKey,
    cvPdfName: file.name,
  });
}
