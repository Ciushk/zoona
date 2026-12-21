import { NextResponse } from 'next/server';
import { isValidCuiFormat, lookupCuiAtAnaf, normalizeCui } from '@/lib/anaf';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import type { AnafStatus, BusinessProfile } from '@/lib/types';

interface BusinessProfilePayload {
  mode?: 'register' | 'update_details';
  cui?: string;
  companyName?: string;
  regCom?: string;
  address?: string;
  county?: string;
  vatPayer?: boolean;
  phone?: string;
  website?: string;
  description?: string;
  schedule?: string;
  logoUrl?: string;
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
    return NextResponse.json(
      { error: 'Serviciul Firebase Admin nu este disponibil.' },
      { status: 500 }
    );
  }

  let uid: string;
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    uid = decoded.uid;
  } catch {
    return NextResponse.json(
      { error: 'Sesiunea de autentificare este invalidă.' },
      { status: 401 }
    );
  }

  let body: BusinessProfilePayload;
  try {
    body = (await req.json()) as BusinessProfilePayload;
  } catch {
    return NextResponse.json({ error: 'Payload JSON invalid.' }, { status: 400 });
  }

  const userRef = adminDb.collection('users').doc(uid);
  const existingSnap = await userRef.get();
  const existingData = existingSnap.exists ? existingSnap.data() : undefined;

  // Mode: update_details (edit phone, website, description, schedule, logoUrl without resetting verificationStatus)
  if (body.mode === 'update_details' && existingData?.businessProfile) {
    const currentBp = existingData.businessProfile as BusinessProfile;
    const updatedBp: BusinessProfile = {
      ...currentBp,
      phone: typeof body.phone === 'string' ? body.phone.trim() : currentBp.phone,
      website: typeof body.website === 'string' ? body.website.trim() : currentBp.website,
      description:
        typeof body.description === 'string' ? body.description.trim() : currentBp.description,
      schedule: typeof body.schedule === 'string' ? body.schedule.trim() : currentBp.schedule,
      logoUrl: typeof body.logoUrl === 'string' ? body.logoUrl.trim() : currentBp.logoUrl,
    };

    await userRef.set(
      {
        phone: updatedBp.phone || existingData.phone || '',
        businessProfile: updatedBp,
      },
      { merge: true }
    );

    return NextResponse.json({ ok: true, businessProfile: updatedBp });
  }

  // Mode: register / upgrade to business
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  if (!phone || phone.replace(/\D/g, '').length < 9) {
    return NextResponse.json(
      { error: 'Numărul de telefon de contact al firmei este obligatoriu.' },
      { status: 400 }
    );
  }

  const cui = normalizeCui(body.cui || '');
  if (!isValidCuiFormat(cui)) {
    return NextResponse.json(
      { error: 'CUI-ul trebuie să conțină între 2 și 10 cifre.' },
      { status: 400 }
    );
  }

  // Re-verify CUI on the server via ANAF
  const anaf = await lookupCuiAtAnaf(cui);
  if (anaf.found && (anaf.isInactive || anaf.isDeregistered)) {
    return NextResponse.json(
      {
        error:
          'Această firmă apare inactivă sau radiată în registrul ANAF și nu poate crea cont de firmă.',
      },
      { status: 422 }
    );
  }

  const companyName = anaf.found
    ? anaf.companyName
    : (body.companyName || '').trim();
  const address = anaf.found
    ? anaf.address
    : (body.address || '').trim();

  if (!companyName || !address) {
    return NextResponse.json(
      { error: 'Denumirea firmei și adresa sediului sunt obligatorii.' },
      { status: 400 }
    );
  }

  const anafStatus: AnafStatus = anaf.found ? anaf.status : 'active';
  const nowIso = new Date().toISOString();

  const businessProfile: BusinessProfile = {
    cui,
    companyName,
    regCom: anaf.found ? anaf.regCom : (body.regCom || '').trim(),
    address,
    county: (anaf.found ? anaf.county : body.county) || existingData?.county || '',
    vatPayer: anaf.found ? anaf.vatPayer : Boolean(body.vatPayer),
    anafStatus,
    anafCheckedAt: nowIso,
    phone,
    website: (body.website || '').trim(),
    description: (body.description || '').trim(),
    schedule: (body.schedule || '').trim(),
    logoUrl: (body.logoUrl || '').trim(),
    verificationStatus: 'pending',
    rejectionReason: '',
    verifiedAt: null,
  };

  await userRef.set(
    {
      accountType: 'business',
      onboardingCompleted: true,
      phone,
      businessProfile,
    },
    { merge: true }
  );

  return NextResponse.json({
    ok: true,
    accountType: 'business',
    onboardingCompleted: true,
    businessProfile,
  });
}
