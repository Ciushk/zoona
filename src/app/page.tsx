import type { Metadata } from 'next';
import { HomeClient, type ActiveCityLink } from '@/components/HomeClient';
import { getCategoryBySlug } from '@/lib/categories';
import { findCityByNameOrSlug } from '@/lib/locations';
import { computeActiveListingSeoCounts, MIN_INDEXABLE_LISTINGS } from '@/lib/seo-config';
import { getServerInitialListings } from '@/lib/server-listings';

export const revalidate = 60;

export const metadata: Metadata = {
  alternates: {
    canonical: 'https://zoona.ro',
  },
};

export default async function HomePage() {
  const initialListings = await getServerInitialListings();
  const counts = computeActiveListingSeoCounts(initialListings);
  const activeCityLinks: ActiveCityLink[] = Array.from(counts.byCategoryCitySlug.entries())
    .filter(([, count]) => count >= MIN_INDEXABLE_LISTINGS)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([key, count]) => {
      const [catSlug, citySlug] = key.split('::');
      const cat = getCategoryBySlug(catSlug);
      const cityObj = findCityByNameOrSlug(citySlug);
      return {
        catSlug,
        catName: cat?.name || catSlug,
        citySlug,
        cityName: cityObj?.name || citySlug,
        count,
      };
    });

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
      logo: 'https://zoona.ro/logo/zoona-icon.png',
      email: 'contact@zoona.ro',
      contactPoint: {
        '@type': 'ContactPoint',
        contactType: 'customer support',
        email: 'contact@zoona.ro',
        availableLanguage: ['Romanian'],
      },
      address: {
        '@type': 'PostalAddress',
        addressLocality: 'Mangalia',
        addressRegion: 'Constanța',
        addressCountry: 'RO',
      },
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
      <HomeClient initialListings={initialListings} activeCityLinks={activeCityLinks} />
    </>
  );
}
