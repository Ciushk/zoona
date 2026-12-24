import type { Metadata } from 'next';
import { HomeClient } from '@/components/HomeClient';
import { getServerInitialListings } from '@/lib/server-listings';

export const revalidate = 60;

export const metadata: Metadata = {
  alternates: {
    canonical: 'https://zoona.ro',
  },
};

export default async function HomePage() {
  const initialListings = await getServerInitialListings();
  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'Zoona',
      url: 'https://zoona.ro',
      potentialAction: {
        '@type': 'SearchAction',
        target: 'https://zoona.ro/anunturi?q={search_term_string}',
        'query-input': 'required name=search_term_string',
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: 'Zoona',
      legalName: 'PIXEL WEBAPP S.R.L.',
      url: 'https://zoona.ro',
      logo: 'https://zoona.ro/og-image.png',
    },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c'),
        }}
      />
      <HomeClient initialListings={initialListings} />
    </>
  );
}
