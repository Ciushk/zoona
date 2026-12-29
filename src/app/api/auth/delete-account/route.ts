import { touchListingsMeta } from '@/lib/listings-meta-server';
import { NextResponse } from 'next/server';
import { DeleteObjectCommand } from '@aws-sdk/client-s3';
import { sendAccountDeletedEmail } from '@/lib/email';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { createR2Client, extractR2KeyFromUrl, getR2Config } from '@/lib/r2';
import type { JobProfile, Listing, UserProfile } from '@/lib/types';

async function deleteDocBatch(
  adminDb: NonNullable<ReturnType<typeof getAdminDb>>,
  refs: FirebaseFirestore.DocumentReference[]
): Promise<void> {
  const CHUNK_SIZE = 400;
  for (let i = 0; i < refs.length; i += CHUNK_SIZE) {
    const batch = adminDb.batch();
    for (const ref of refs.slice(i, i + CHUNK_SIZE)) {
      batch.delete(ref);
    }
    await batch.commit();
  }
}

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

  try {
    // 1. Capture user contact details BEFORE deleting account
    const userRecord = await adminAuth.getUser(uid);
    const userRef = adminDb.collection('users').doc(uid);
    const userSnap = await userRef.get();
    const userProfile = userSnap.exists ? (userSnap.data() as UserProfile) : null;

    const targetEmail = (
      userRecord.email ||
      userProfile?.email ||
      userProfile?.notificationEmail ||
      ''
    ).trim();
    const userName = (userProfile?.name || userRecord.displayName || '').trim();

    const r2KeysToDelete = new Set<string>();
    const collectR2Url = (url?: string | null) => {
      if (!url) return;
      const key = extractR2KeyFromUrl(url);
      if (key) r2KeysToDelete.add(key);
    };

    if (userProfile?.businessProfile?.logoUrl) {
      collectR2Url(userProfile.businessProfile.logoUrl);
    }

    // 2. Collect all Firestore references owned by the user (preserving promotion_orders per Romanian fiscal law)
    const refsToDelete: FirebaseFirestore.DocumentReference[] = [];

    const [
      pushSubsSnap,
      throttlesSnap,
      listingsSnap,
      jobProfileSnap,
      jobAppsSnap,
      handoffSnap,
    ] = await Promise.all([
      userRef.collection('pushSubscriptions').get(),
      userRef.collection('notificationThrottles').get(),
      adminDb.collection('listings').where('user_id', '==', uid).get(),
      adminDb.collection('jobProfiles').doc(uid).get(),
      adminDb.collection('jobApplications').where('applicantId', '==', uid).get(),
      adminDb.collection('pwaHandoffTokens').where('uid', '==', uid).get(),
    ]);

    pushSubsSnap.docs.forEach((d) => refsToDelete.push(d.ref));
    throttlesSnap.docs.forEach((d) => refsToDelete.push(d.ref));

    listingsSnap.docs.forEach((d) => {
      refsToDelete.push(d.ref);
      const listing = d.data() as Listing;
      collectR2Url(listing.thumbnailUrl);
      if (Array.isArray(listing.imageThumbs)) {
        listing.imageThumbs.forEach((u) => collectR2Url(u));
      }
      if (Array.isArray(listing.images)) {
        listing.images.forEach((img) => {
          collectR2Url(img.url);
          collectR2Url(img.thumbUrl);
        });
      }
    });

    if (jobProfileSnap.exists) {
      const jp = jobProfileSnap.data() as JobProfile;
      if (jp.cvPdfKey) {
        r2KeysToDelete.add(jp.cvPdfKey);
      }
      refsToDelete.push(jobProfileSnap.ref);
    }

    jobAppsSnap.docs.forEach((d) => refsToDelete.push(d.ref));
    handoffSnap.docs.forEach((d) => refsToDelete.push(d.ref));

    refsToDelete.push(adminDb.collection('user_preferences').doc(uid));
    refsToDelete.push(adminDb.collection('auth_events').doc(uid));
    refsToDelete.push(userRef);

    // 3. Delete Firestore documents
    await deleteDocBatch(adminDb, refsToDelete);
    if (!listingsSnap.empty) {
      await touchListingsMeta(null, 'deleted');
    }

    // 4. Best-effort cleanup of R2 media & CV PDF (strictly scoped to user-owned prefixes)
    const allowedPrefixes = [
      `listings/${uid}/`,
      `avatars/${uid}/`,
      `cv/${uid}/`,
      `logos/${uid}/`,
    ];
    const safeR2Keys = Array.from(r2KeysToDelete).filter(
      (key) =>
        typeof key === 'string' &&
        !key.includes('..') &&
        allowedPrefixes.some((prefix) => key.startsWith(prefix))
    );
    const r2Cfg = getR2Config();
    if (r2Cfg && safeR2Keys.length > 0) {
      try {
        const s3 = createR2Client();
        await Promise.all(
          safeR2Keys.map((key) =>
            s3
              .send(
                new DeleteObjectCommand({
                  Bucket: r2Cfg.bucketName,
                  Key: key,
                })
              )
              .catch(() => {})
          )
        );
      } catch {
        // Non-blocking R2 cleanup
      }
    }

    // 5. Delete Firebase Auth account
    await adminAuth.deleteUser(uid);

    // 6. Send GDPR account deletion confirmation email via Resend
    let emailSent = false;
    if (targetEmail) {
      const emailRes = await sendAccountDeletedEmail({
        to: targetEmail,
        userName,
        deletedAt: new Date(),
      });
      emailSent = emailRes.sent;
    }

    return NextResponse.json({
      ok: true,
      emailSent,
      message: 'Contul și datele tale personale au fost șterse definitiv.',
    });
  } catch (err) {
    console.error('[Auth DeleteAccount] Error:', err);
    return NextResponse.json(
      { error: 'Nu am putut finaliza ștergerea contului. Te rugăm să încerci din nou.' },
      { status: 500 }
    );
  }
}
