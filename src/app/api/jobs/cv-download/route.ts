import { NextResponse } from 'next/server';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { createR2Client, getR2Config, isR2Configured } from '@/lib/r2';
import type { JobApplication, JobProfile } from '@/lib/types';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  const queryToken = (searchParams.get('token') || '').trim();
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : queryToken;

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

  const self = searchParams.get('self') === '1';
  const applicationId = (searchParams.get('applicationId') || '').trim();

  let cvPdfKey: string | null | undefined = null;
  let cvPdfName = 'cv-zoona.pdf';
  let ownerUid = uid;

  if (self) {
    const profSnap = await adminDb.collection('jobProfiles').doc(uid).get();
    if (!profSnap.exists) {
      return NextResponse.json({ error: 'Profilul CV nu a fost găsit.' }, { status: 404 });
    }
    const prof = profSnap.data() as JobProfile;
    cvPdfKey = prof.cvPdfKey;
    cvPdfName = prof.cvPdfName || cvPdfName;
    ownerUid = uid;
  } else if (applicationId) {
    const appSnap = await adminDb.collection('jobApplications').doc(applicationId).get();
    if (!appSnap.exists) {
      return NextResponse.json({ error: 'Aplicarea nu a fost găsită.' }, { status: 404 });
    }
    const app = appSnap.data() as JobApplication;
    if (app.applicantId !== uid && app.employerId !== uid) {
      return NextResponse.json(
        { error: 'Nu ai permisiunea să descarci acest CV.' },
        { status: 403 }
      );
    }
    cvPdfKey = app.cvPdfKey;
    cvPdfName = app.cvPdfName || cvPdfName;
    ownerUid = app.applicantId;
  } else {
    return NextResponse.json({ error: 'Parametri lipsă (self=1 sau applicationId).' }, { status: 400 });
  }

  if (
    !cvPdfKey ||
    typeof cvPdfKey !== 'string' ||
    cvPdfKey.includes('..') ||
    !cvPdfKey.startsWith(`cv/${ownerUid}/`)
  ) {
    return NextResponse.json(
      { error: 'Cheie CV invalidă sau neautorizată.' },
      { status: 403 }
    );
  }

  if (!isR2Configured()) {
    return NextResponse.json(
      { error: 'Fișierul PDF original nu este disponibil.' },
      { status: 404 }
    );
  }

  const cfg = getR2Config();
  if (!cfg) {
    return NextResponse.json({ error: 'Stocarea R2 nu este configurată.' }, { status: 500 });
  }

  try {
    const r2 = createR2Client();
    const command = new GetObjectCommand({
      Bucket: cfg.bucketName,
      Key: cvPdfKey,
      ResponseContentDisposition: `attachment; filename="${cvPdfName.replace(/"/g, '')}"`,
      ResponseContentType: 'application/pdf',
    });
    const signedUrl = await getSignedUrl(r2, command, { expiresIn: 300 });
    return NextResponse.json({ url: signedUrl, filename: cvPdfName });
  } catch (err) {
    console.error('R2 CV download sign error:', err);
    return NextResponse.json(
      { error: 'Nu am putut genera link-ul securizat de descărcare.' },
      { status: 500 }
    );
  }
}
