import { isListingPubliclyVisible } from '@/lib/listing-visibility';
import type { MetadataRoute } from 'next';
import { CATEGORIES } from '@/lib/categories';
import { getAdminDb } from '@/lib/firebase-admin';
import { SEED_LISTINGS } from '@/lib/seed-data';
import { MIN_INDEXABLE_LISTINGS } from '@/lib/seo-config';
import { getActiveListingSeoCounts } from '@/lib/server-listings';
import type { Listing } from '@/lib/types';

const SITEMAP_PAGE_SIZE = 1000;

export async function getSitemapIds(): Promise<number[]> {
  const adminDb = getAdminDb();
  if (!adminDb) {
    return [0];
  }
  try {
    const countSnap = await adminDb
      .collection('listings')
      .where('status', '==', 'active')
      .count()
      .get();
    const total = countSnap.data().count || 0;
    const totalPages = Math.max(1, Math.ceil(total / SITEMAP_PAGE_SIZE));
    return Array.from({ length: totalPages }, (_, id) => id);
  } catch {
    return [0];
  }
}

export async function getSitemapEntries(pageId: number): Promise<MetadataRoute.Sitemap> {
  const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://zoona.ro').replace(/\/+$/, '');

  const staticRoutes: MetadataRoute.Sitemap =
    pageId === 0
      ? [
          { url: `${baseUrl}/`, changeFrequency: 'daily', priority: 1 },
          { url: `${baseUrl}/anunturi`, changeFrequency: 'hourly', priority: 0.9 },
          { url: `${baseUrl}/angajatori`, changeFrequency: 'weekly', priority: 0.85 },
          { url: `${baseUrl}/despre`, changeFrequency: 'monthly', priority: 0.6 },
          { url: `${baseUrl}/faq`, changeFrequency: 'monthly', priority: 0.6 },
          { url: `${baseUrl}/termeni`, changeFrequency: 'monthly', priority: 0.5 },
          { url: `${baseUrl}/confidentialitate`, changeFrequency: 'monthly', priority: 0.5 },
          { url: `${baseUrl}/cookies`, changeFrequency: 'monthly', priority: 0.4 },
          { url: `${baseUrl}/reguli`, changeFrequency: 'monthly', priority: 0.5 },
          { url: `${baseUrl}/raporteaza`, changeFrequency: 'monthly', priority: 0.5 },
          { url: `${baseUrl}/siguranta`, changeFrequency: 'monthly', priority: 0.6 },
          { url: `${baseUrl}/contact`, changeFrequency: 'monthly', priority: 0.5 },
        ]
      : [];

  let categoryRoutes: MetadataRoute.Sitemap = [];
  let categoryCityRoutes: MetadataRoute.Sitemap = [];
  if (pageId === 0) {
    const counts = await getActiveListingSeoCounts();
    categoryRoutes = CATEGORIES.filter(
      (cat) => (counts.byCategorySlug.get(cat.slug) || 0) >= MIN_INDEXABLE_LISTINGS
    ).map((cat) => ({
      url: `${baseUrl}/anunturi/${cat.slug}`,
      changeFrequency: 'daily',
      priority: 0.8,
    }));

    categoryCityRoutes = Array.from(counts.byCategoryCitySlug.entries())
      .filter(([, count]) => count >= MIN_INDEXABLE_LISTINGS)
      .map(([key]) => {
        const [catSlug, citySlug] = key.split('::');
        return {
          url: `${baseUrl}/anunturi/${catSlug}/${citySlug}`,
          changeFrequency: 'daily' as const,
          priority: 0.75,
        };
      });
  }

  let activeListings: Listing[] = [];
  const adminDb = getAdminDb();
  if (adminDb) {
    try {
      const snap = await adminDb
        .collection('listings')
        .where('status', '==', 'active')
        .orderBy('created_at', 'desc')
        .offset(pageId * SITEMAP_PAGE_SIZE)
        .limit(SITEMAP_PAGE_SIZE)
        .get();
      activeListings = snap.docs
        .map((d) => ({
          ...(d.data() as Listing),
          id: d.id,
        }))
        .filter((l) => isListingPubliclyVisible(l));
    } catch {
      activeListings = pageId === 0 ? SEED_LISTINGS.filter((l) => isListingPubliclyVisible(l)) : [];
    }
  } else {
    activeListings = pageId === 0 ? SEED_LISTINGS.filter((l) => isListingPubliclyVisible(l)) : [];
  }

  const listingRoutes: MetadataRoute.Sitemap = activeListings.map((l) => ({
    url: `${baseUrl}/anunt/${l.slug}-${l.id}`,
    lastModified: l.updated_at ? new Date(l.updated_at) : undefined,
    changeFrequency: 'weekly',
    priority: 0.7,
  }));

  return [...staticRoutes, ...categoryRoutes, ...categoryCityRoutes, ...listingRoutes];
}
