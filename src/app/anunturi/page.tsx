import React from 'react';
import type { Metadata } from 'next';
import { SearchCatalogClient } from '@/components/SearchCatalogClient';
import { getServerInitialListings } from '@/lib/server-listings';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Toate anunțurile locale din România',
  description:
    'Caută anunțuri aproape de tine cu filtrare după oraș, rază în km, stare, preț și specificații detaliate. Fără diacritice necesare.',
  alternates: {
    canonical: 'https://zoona.ro/anunturi',
  },
  openGraph: {
    url: 'https://zoona.ro/anunturi',
    title: 'Toate anunțurile locale din România',
    description:
      'Caută anunțuri aproape de tine cu filtrare după oraș, rază în km, stare, preț și specificații detaliate. Fără diacritice necesare.',
    images: ['https://zoona.ro/logo/zoona-icon.png'],
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: 'Toate anunțurile locale din România',
    description:
      'Caută anunțuri aproape de tine cu filtrare după oraș, rază în km, stare, preț și specificații detaliate.',
    images: ['https://zoona.ro/logo/zoona-icon.png'],
  },
};

export default async function AllListingsPage() {
  const initialListings = await getServerInitialListings();
  return <SearchCatalogClient initialListings={initialListings} />;
}
