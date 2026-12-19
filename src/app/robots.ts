import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://zoona.ro';
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/cont', '/mesaje'],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
