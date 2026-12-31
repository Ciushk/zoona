import { NextResponse } from 'next/server';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { createR2Client, getR2Config, getR2OwnerPrefix } from '@/lib/r2';
import { JOBS_RETENTION_CONFIG } from '@/lib/jobs-retention-config';

export async function GET(req: Request) {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return NextResponse.json({ error: 'Autentificare necesară.' }, { status: 401 });
  }

  const adminAuth = getAdminAuth();
  const db = getAdminDb();
  if (!adminAuth || !db) {
    return NextResponse.json({ error: 'Serviciu indisponibil.' }, { status: 500 });
  }

  let uid: string;
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    uid = decoded.uid;
  } catch {
    return NextResponse.json({ error: 'Sesiune invalidă.' }, { status: 401 });
  }

  const url = new URL(req.url);
  const key = (url.searchParams.get('key') || '').trim();
  const applicationId = (url.searchParams.get('applicationId') || '').trim();
  const threadId = (url.searchParams.get('threadId') || '').trim();

  if (!key || !key.startsWith('cvs/')) {
    return NextResponse.json({ error: 'Cheie fișier invalidă.' }, { status: 400 });
  }

  const ownerPrefix = getR2OwnerPrefix(uid);
  let authorized = key.startsWith(`cvs/${ownerPrefix}/`);

  // Acces din aplicare (candidat sau firma care a primit aplicarea)
  if (!authorized && applicationId) {
    const appSnap = await db.collection('job_applications').doc(applicationId).get();
    if (appSnap.exists) {
      const appData = appSnap.data() as {
        candidateUid?: string;
        companyId?: string;
        pdfKey?: string;
      };
      if (
        appData.pdfKey === key &&
        (appData.candidateUid === uid || appData.companyId === uid)
      ) {
        authorized = true;
      }
    }
  }

  // Acces din conversație după ce candidatul a răspuns firmei (D2)
  if (!authorized && threadId) {
    const threadSnap = await db.collection('job_threads').doc(threadId).get();
    if (threadSnap.exists) {
      const tData = threadSnap.data() as {
        companyId?: string;
        candidateUid?: string;
        candidateReplied?: boolean;
      };
      if (
        tData.companyId === uid &&
        (!JOBS_RETENTION_CONFIG.HIDE_CONTACT_ON_PUBLIC_CV_UNTIL_REPLY || tData.candidateReplied) &&
        tData.candidateUid
      ) {
        const cvSnap = await db.collection('job_cvs').doc(tData.candidateUid).get();
        if (cvSnap.exists && cvSnap.data()?.pdfKey === key) {
          authorized = true;
        }
      }
    }
  }

  if (!authorized) {
    return NextResponse.json({ error: 'Acces refuzat.' }, { status: 403 });
  }

  const r2Cfg = getR2Config();
  if (!r2Cfg) {
    return NextResponse.json({ error: 'R2 neconfigurat.' }, { status: 500 });
  }

  try {
    const client = createR2Client();
    const signedUrl = await getSignedUrl(
      client,
      new GetObjectCommand({ Bucket: r2Cfg.bucketName, Key: key }),
      { expiresIn: 300 }
    );
    return NextResponse.json({ url: signedUrl });
  } catch (err) {
    console.error('[GET /api/jobs/cv-pdf] error:', err);
    return NextResponse.json({ error: 'Nu am putut genera linkul PDF.' }, { status: 500 });
  }
}
