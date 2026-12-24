import { getSitemapEntries } from '@/lib/sitemap-data';

export const revalidate = 3600;

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id: rawId } = await context.params;
  const match = rawId.match(/^(\d+)\.xml$/);
  if (!match) {
    return new Response('Not found', { status: 404 });
  }
  const pageId = Number(match[1]);
  if (!Number.isInteger(pageId) || pageId < 0) {
    return new Response('Not found', { status: 404 });
  }

  const entries = await getSitemapEntries(pageId);
  const urlsXml = entries
    .map((item) => {
      const lastmod = item.lastModified
        ? `\n    <lastmod>${new Date(item.lastModified).toISOString()}</lastmod>`
        : '';
      const changefreq = item.changeFrequency
        ? `\n    <changefreq>${item.changeFrequency}</changefreq>`
        : '';
      const priority =
        typeof item.priority === 'number'
          ? `\n    <priority>${item.priority}</priority>`
          : '';
      return `  <url>\n    <loc>${escapeXml(item.url)}</loc>${lastmod}${changefreq}${priority}\n  </url>`;
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlsXml}\n</urlset>\n`;

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
