import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { distanceKm } from '@/lib/locations';
import type { JobListing } from '@/lib/jobs-types';

export const dynamic = 'force-dynamic';

function normalizeRo(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export async function GET(req: Request) {
  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ jobs: [], total: 0, hasMore: false });
  }

  const url = new URL(req.url);
  const q = normalizeRo(url.searchParams.get('q') || '');
  const domain = url.searchParams.get('domain') || '';
  const city = normalizeRo(url.searchParams.get('city') || url.searchParams.get('loc') || '');
  const workMode = url.searchParams.get('workMode') || '';
  const schedule = url.searchParams.get('schedule') || '';
  const contractType = url.searchParams.get('contractType') || '';
  const experience = url.searchParams.get('experience') || '';
  const applyMethod = url.searchParams.get('applyMethod') || '';
  const salaryMin = Number(url.searchParams.get('salaryMin') || '0') || 0;
  const sort = url.searchParams.get('sort') || 'recent';
  const lat = Number(url.searchParams.get('lat') || '');
  const lng = Number(url.searchParams.get('lng') || '');
  const radiusKm = Number(url.searchParams.get('raza') || url.searchParams.get('radiusKm') || '0') || 0;
  const limitParam = Math.min(50, Math.max(1, Number(url.searchParams.get('limit') || '24')));
  const offsetParam = Math.max(0, Number(url.searchParams.get('offset') || '0'));

  try {
    let ref: FirebaseFirestore.Query = db
      .collection('jobs')
      .where('status', '==', 'active');

    if (domain) {
      ref = ref.where('domain', '==', domain);
    }

    const snap = await ref.orderBy('publishedAt', 'desc').limit(250).get();
    let jobs: (JobListing & { distanceKm?: number | null })[] = snap.docs.map((d) => ({
      ...(d.data() as JobListing),
      id: d.id,
    }));

    const hasCenter = Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0);
    if (hasCenter) {
      jobs = jobs.map((j) => ({
        ...j,
        distanceKm:
          typeof j.lat === 'number' && typeof j.lng === 'number'
            ? Math.round(distanceKm(lat, lng, j.lat, j.lng))
            : null,
      }));
    }

    // Filter
    jobs = jobs.filter((j) => {
      if (q) {
        const hay = normalizeRo(
          `${j.title} ${j.companyName} ${j.city} ${j.county} ${j.description?.aboutRole || ''} ${j.description?.requirements || ''}`
        );
        if (!hay.includes(q)) return false;
      }
      if (city && !hasCenter) {
        const cHay = normalizeRo(`${j.city} ${j.county}`);
        if (!cHay.includes(city)) return false;
      }
      if (hasCenter && radiusKm > 0) {
        if (typeof j.distanceKm === 'number' && j.distanceKm > radiusKm) return false;
      }
      if (workMode && j.workMode !== workMode) return false;
      if (schedule && j.schedule !== schedule) return false;
      if (contractType && j.contractType !== contractType) return false;
      if (experience && j.experience !== experience) return false;
      if (applyMethod === 'zoona' && j.applyMethod === 'external') return false;
      if (applyMethod === 'external' && j.applyMethod === 'zoona') return false;
      if (salaryMin > 0) {
        const top = j.salaryMax || j.salaryMin || 0;
        const ronVal = j.currency === 'EUR' ? top * 5 : top;
        if (ronVal < salaryMin) return false;
      }
      return true;
    });

    // Sort (niciodată sortare după preț de produs)
    if (sort === 'salary_desc') {
      jobs.sort((a, b) => {
        const av = (a.salaryMax || a.salaryMin || 0) * (a.currency === 'EUR' ? 5 : 1);
        const bv = (b.salaryMax || b.salaryMin || 0) * (b.currency === 'EUR' ? 5 : 1);
        return bv - av;
      });
    } else if (sort === 'distance' && hasCenter) {
      jobs.sort((a, b) => (a.distanceKm ?? 99999) - (b.distanceKm ?? 99999));
    } else {
      jobs.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
    }

    const total = jobs.length;
    const page = jobs.slice(offsetParam, offsetParam + limitParam);

    // Nearby fallback când lista filtrată pe oraș/rază e goală
    let nearbyJobs: JobListing[] = [];
    if (total === 0 && (city || radiusKm > 0)) {
      nearbyJobs = snap.docs
        .slice(0, 4)
        .map((d) => ({ ...(d.data() as JobListing), id: d.id }));
    }

    return NextResponse.json({
      jobs: page,
      total,
      hasMore: offsetParam + limitParam < total,
      nearbyJobs,
    });
  } catch (err) {
    console.error('[GET /api/jobs] error:', err);
    return NextResponse.json({ jobs: [], total: 0, hasMore: false }, { status: 500 });
  }
}
