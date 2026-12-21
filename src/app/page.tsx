import type { Metadata } from 'next';
import { HomeClient } from '@/components/HomeClient';

export const metadata: Metadata = {
  alternates: {
    canonical: 'https://zoona.ro',
  },
};

export default function HomePage() {
  return <HomeClient />;
}
