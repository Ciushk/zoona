import { NextResponse } from 'next/server';
import { isValidCuiFormat, lookupCuiAtAnaf, normalizeCui } from '@/lib/anaf';
import { normalizeRomanianCounty } from '@/lib/locations';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import type { AnafStatus, BusinessProfile } from '@/lib/types';

interface BusinessProfilePayload {
  mode?: 'register' | 'update_details';
  cui?: string;
  companyName?: string;
  regCom?: string;
  address?: string;
  county?: string;
  city?: string;
  vatPayer?: boolean;
  phone?: string;
  email?: string;
  contactPerson?: string;
  website?: string;
  description?: string;
  schedule?: string;
  logoUrl?: string;
  reverifyAnaf?: boolean;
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
  let authEmail = '';
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    uid = decoded.uid;
    authEmail = (decoded.email || '').trim();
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

  // Mode: update_details (edit saved business defaults; changing CUI or companyName resets verification and requires ANAF check)
  if (body.mode === 'update_details' && existingData?.businessProfile) {
    const currentBp = existingData.businessProfile as BusinessProfile;
    let nextCui = currentBp.cui;
    let nextAnafStatus = currentBp.anafStatus;
    let nextAnafCheckedAt = currentBp.anafCheckedAt;
    let nextVatPayer = currentBp.vatPayer;
    let nextVerificationStatus = currentBp.verificationStatus;
    let nextVerifiedAt = currentBp.verifiedAt;
    let nextRejectionReason = currentBp.rejectionReason;
    let nextCompanyName =
      typeof body.companyName === 'string' && body.companyName.trim()
        ? body.companyName.trim()
        : currentBp.companyName;
    let nextRegCom =
      typeof body.regCom === 'string' ? body.regCom.trim() : currentBp.regCom;
    let nextAddress =
      typeof body.address === 'string' ? body.address.trim() : currentBp.address;
    let nextCounty =
      typeof body.county === 'string' ? body.county.trim() : currentBp.county;

    const submittedNormalizedCui =
      typeof body.cui === 'string' && body.cui.trim() ? normalizeCui(body.cui) : currentBp.cui;
    const cuiChanged = submittedNormalizedCui !== currentBp.cui;
    const companyNameChanged =
      typeof body.companyName === 'string' &&
      body.companyName.trim() !== '' &&
      body.companyName.trim() !== currentBp.companyName;

    if (cuiChanged || companyNameChanged || body.reverifyAnaf) {
      nextVerificationStatus = 'pending';
      nextVerifiedAt = null;
      nextRejectionReason = '';

      if (submittedNormalizedCui) {
        if (!isValidCuiFormat(submittedNormalizedCui)) {
          return NextResponse.json(
            { error: 'CUI-ul trebuie să conțină între 2 și 10 cifre.' },
            { status: 400 }
          );
        }
        const anaf = await lookupCuiAtAnaf(submittedNormalizedCui);
        if (anaf.found && (anaf.isInactive || anaf.isDeregistered)) {
          return NextResponse.json(
            {
              error:
                'Această firmă apare inactivă sau radiată în registrul ANAF și nu poate fi folosită.',
            },
            { status: 422 }
          );
        }
        if (anaf.found) {
          nextCui = submittedNormalizedCui;
          nextCompanyName = anaf.companyName || nextCompanyName;
          nextRegCom = anaf.regCom || nextRegCom;
          nextAddress = anaf.address || nextAddress;
          nextCounty = anaf.county || nextCounty;
          nextVatPayer = anaf.vatPayer;
          nextAnafStatus = anaf.status;
          nextAnafCheckedAt = new Date().toISOString();
        } else {
          nextCui = submittedNormalizedCui;
        }
      }
    }

    nextCounty = normalizeRomanianCounty(nextCounty) || nextCounty;
    const updatedBp: BusinessProfile = {
      ...currentBp,
      cui: nextCui,
      companyName: nextCompanyName,
      regCom: nextRegCom,
      address: nextAddress,
      county: nextCounty,
      city: typeof body.city === 'string' ? body.city.trim() : currentBp.city,
      vatPayer: nextVatPayer,
      anafStatus: nextAnafStatus,
      anafCheckedAt: nextAnafCheckedAt,
      verificationStatus: nextVerificationStatus,
      verifiedAt: nextVerifiedAt,
      rejectionReason: nextRejectionReason,
      phone: typeof body.phone === 'string' ? body.phone.trim() : currentBp.phone,
      email: typeof body.email === 'string' ? body.email.trim() : currentBp.email,
      contactPerson:
        typeof body.contactPerson === 'string'
          ? body.contactPerson.trim()
          : currentBp.contactPerson,
      website: typeof body.website === 'string' ? body.website.trim() : currentBp.website,
      description:
        typeof body.description === 'string' ? body.description.trim() : currentBp.description,
      schedule: typeof body.schedule === 'string' ? body.schedule.trim() : currentBp.schedule,
      logoUrl: typeof body.logoUrl === 'string' ? body.logoUrl.trim() : currentBp.logoUrl,
    };

    await userRef.set(
      {
        businessProfile: updatedBp,
      },
      { merge: true }
    );

    if (
      updatedBp.verificationStatus === 'pending' &&
      currentBp.verificationStatus !== 'pending'
    ) {
      const { emitAdminBotWebhook } = await import('@/lib/admin-bot-webhook');
      emitAdminBotWebhook({
        event: 'business.verification_requested',
        id: uid,
        uid,
        userId: uid,
        email: authEmail || String(existingData?.email || updatedBp.email || ''),
        companyName: updatedBp.companyName,
        cui: updatedBp.cui,
        phone: updatedBp.phone || '',
        verificationStatus: 'pending',
        previousVerificationStatus: currentBp.verificationStatus || null,
        source: 'update_details',
        timestamp: new Date().toISOString(),
      });
    }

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
    county:
      normalizeRomanianCounty((anaf.found ? anaf.county : body.county) || existingData?.county || '') ||
      (anaf.found ? anaf.county : body.county) ||
      existingData?.county ||
      '',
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

  {
    const previousBp = existingData?.businessProfile as BusinessProfile | undefined;
    const { emitAdminBotWebhook } = await import('@/lib/admin-bot-webhook');
    emitAdminBotWebhook({
      event: 'business.verification_requested',
      id: uid,
      uid,
      userId: uid,
      email: authEmail || String(existingData?.email || body.email || ''),
      companyName: businessProfile.companyName,
      cui: businessProfile.cui,
      phone: businessProfile.phone || '',
      verificationStatus: 'pending',
      previousVerificationStatus: previousBp?.verificationStatus || null,
      source: 'register',
      timestamp: nowIso,
    });
  }

  return NextResponse.json({
    ok: true,
    accountType: 'business',
    onboardingCompleted: true,
    businessProfile,
  });
}
