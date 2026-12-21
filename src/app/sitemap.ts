import type { MetadataRoute } from 'next';
import { CATEGORIES } from '@/lib/categories';
import { SEED_LISTINGS } from '@/lib/seed-data';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://zoona.ro';

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, changeFrequency: 'daily', priority: 1 },
    { url: `${baseUrl}/anunturi`, changeFrequency: 'hourly', priority: 0.9 },
    { url: `${baseUrl}/publica`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${baseUrl}/angajatori`, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${baseUrl}/termeni`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${baseUrl}/confidentialitate`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${baseUrl}/cookies`, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${baseUrl}/reguli`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${baseUrl}/raporteaza`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${baseUrl}/siguranta`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${baseUrl}/contact`, changeFrequency: 'monthly', priority: 0.5 },
  ];

  const categoryRoutes: MetadataRoute.Sitemap = CATEGORIES.map((cat) => ({
    url: `${baseUrl}/anunturi/${cat.slug}`,
    changeFrequency: 'daily',
    priority: 0.8,
  }));

  const listingRoutes: MetadataRoute.Sitemap = SEED_LISTINGS.map((l) => ({
    url: `${baseUrl}/anunt/${l.slug}-${l.id}`,
    lastModified: new Date(l.updated_at),
    changeFrequency: 'weekly',
    priority: 0.7,
  }));

  return [...staticRoutes, ...categoryRoutes, ...listingRoutes];
}
