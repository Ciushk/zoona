#!/usr/bin/env node
/**
 * Script NON-DISTRUCTIV și idempotent de copiere a anunțurilor din categoria „Locuri de muncă”
 * din colecția `listings` în noua colecție `jobs`.
 *
 * - Nu șterge și nu modifică documentele originale din `listings`.
 * - Folosește ID determinist: `legacy_${listingId}` (re-rularea nu creează duplicate).
 * - Mod implicit: --dry-run. Pentru scriere reală, pasează --execute.
 *
 * Utilizare:
 *   node scripts/migrate-legacy-jobs.mjs --dry-run
 *   node scripts/migrate-legacy-jobs.mjs --execute
 */

import { initializeApp, cert, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const args = new Set(process.argv.slice(2));
const isExecute = args.has('--execute') && !args.has('--dry-run');
const isDryRun = !isExecute;

function initDb() {
  const projectId =
    process.env.FIREBASE_PROJECT_ID ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    'zoona-bf1c2';

  let credential;
  if (process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
    credential = cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY));
  } else {
    credential = applicationDefault();
  }

  const app = initializeApp({ credential, projectId });
  const databaseId = process.env.NEXT_PUBLIC_FIREBASE_DATABASE_ID || 'default';
  return getFirestore(app, databaseId);
}

function slugify(title) {
  return String(title || 'job')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function mapStatus(raw) {
  if (raw === 'active') return 'active';
  if (raw === 'expired') return 'expired';
  if (raw === 'sold' || raw === 'paused' || raw === 'deleted' || raw === 'archived') return 'closed';
  return 'closed';
}

function decideApplyMethod(listing) {
  const attrs = listing.attributes || {};
  const cvReq = String(attrs.cv_required || '');
  const website = String(listing.website_url || attrs.website || '').trim();
  // Dacă avea aplicare cu CV (Opțional / Obligatoriu), primește 'zoona'
  if (cvReq === 'Obligatoriu' || cvReq === 'Opțional') {
    return { applyMethod: 'zoona', externalUrl: null, reason: `cv_required=${cvReq}` };
  }
  // Dacă avea explicit link extern dar fără CV pe Zoona, 'both' dacă există website valid, altfel 'zoona'
  if (website && /^https?:\/\//i.test(website)) {
    return { applyMethod: 'both', externalUrl: website, reason: 'has_website_url_without_cv_required' };
  }
  return { applyMethod: 'zoona', externalUrl: null, reason: 'default_zoona_in_platform' };
}

function mapListingToJob(listingId, data) {
  const attrs = data.attributes || {};
  const nowIso = new Date().toISOString();
  const createdAt = data.created_at || nowIso;
  const expiresAt =
    data.expires_at ||
    new Date(new Date(createdAt).getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const status = mapStatus(data.status);
  const { applyMethod, externalUrl, reason } = decideApplyMethod(data);

  const price = Number(data.price || 0);
  const salaryMode =
    data.price_on_request || price <= 0
      ? 'negotiable'
      : 'fixed';

  const jobId = `legacy_${listingId}`;
  const jobDoc = {
    id: jobId,
    slug: data.slug || slugify(data.title),
    companyId: data.user_id || '',
    ownerUid: data.user_id || '',
    companyName: String(attrs.company_name || data.seller_name || 'Angajator Zoona'),
    companyLogo: null,
    companyVerifiedCui: Boolean(data.seller_type === 'firma'),
    title: String(data.title || 'Loc de muncă'),
    domain: String(data.subcategory_id || 'alte-joburi'),
    city: String(data.city || ''),
    county: String(data.county || ''),
    ...(typeof data.lat === 'number' && typeof data.lng === 'number'
      ? { lat: data.lat, lng: data.lng }
      : {}),
    salaryMode,
    salaryMin: salaryMode === 'fixed' ? price : null,
    salaryMax: null,
    currency: data.currency === 'EUR' ? 'EUR' : 'RON',
    salaryType: attrs.salary_type === 'Brut' ? 'Brut' : 'Net',
    schedule: String(attrs.job_type || 'Full-time'),
    workMode: String(attrs.work_mode || 'La sediu / Teren'),
    contractType: String(attrs.contract_type || 'Nedeterminat'),
    experience: String(attrs.experience || 'Entry < 2 ani'),
    education: String(attrs.education || 'Calificat / Liceu'),
    startDate: attrs.start_date ? String(attrs.start_date) : '',
    accommodationTransport: attrs.accommodation_transport ? String(attrs.accommodation_transport) : 'Nu',
    description: {
      aboutRole: String(data.description || ''),
      responsibilities: '',
      requirements: '',
    },
    benefits: Array.isArray(attrs.benefits) ? attrs.benefits : [],
    drivingLicenses: Array.isArray(attrs.driving_license) ? attrs.driving_license : [],
    languages: Array.isArray(attrs.languages) ? attrs.languages : [],
    positionsCount: Math.max(1, Number(attrs.positions_count || 1) || 1),
    applyMethod,
    externalUrl,
    status,
    publishedAt: createdAt,
    expiresAt,
    closedAt: status === 'active' ? null : (data.updated_at || nowIso),
    createdAt,
    updatedAt: nowIso,
    applicationsCount: 0,
    externalClicksCount: 0,
    viewsCount: Number(data.views_count || 0),
    legacyListingId: listingId,
  };

  return { jobId, jobDoc, reason };
}

async function main() {
  const db = initDb();
  const [snap1, snap2] = await Promise.all([
    db.collection('listings').where('category_id', '==', 'locuri-de-munca').get(),
    db.collection('listings').where('category_id', '==', 'cat-munca').get(),
  ]);

  const seen = new Map();
  for (const d of [...snap1.docs, ...snap2.docs]) {
    seen.set(d.id, d.data());
  }

  let activeCount = 0;
  const createdIds = [];
  const skippedIds = [];
  const details = [];

  for (const [listingId, data] of seen.entries()) {
    if (data.status === 'active') activeCount += 1;
    const { jobId, jobDoc, reason } = mapListingToJob(listingId, data);
    const existing = await db.collection('jobs').doc(jobId).get();
    if (existing.exists) {
      skippedIds.push(jobId);
      details.push({ listingId, jobId, status: jobDoc.status, applyMethod: jobDoc.applyMethod, reason, action: 'skip_exists' });
      continue;
    }
    if (!isDryRun) {
      await db.collection('jobs').doc(jobId).set(jobDoc);
    }
    createdIds.push(jobId);
    details.push({
      listingId,
      jobId,
      status: jobDoc.status,
      applyMethod: jobDoc.applyMethod,
      reason,
      action: isDryRun ? 'would_create' : 'created',
    });
  }

  console.log(
    JSON.stringify(
      {
        mode: isDryRun ? 'dry-run' : 'execute',
        totalLegacyListings: seen.size,
        activeLegacyListings: activeCount,
        wouldCreateOrCreated: createdIds.length,
        skippedExisting: skippedIds.length,
        createdIds,
        skippedIds,
        details,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error('Migration failed:', err?.message || err);
  process.exit(1);
});
