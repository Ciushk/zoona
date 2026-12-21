import type { Metadata } from 'next';
import { PublishWizardClient } from '@/components/PublishWizardClient';

export const metadata: Metadata = {
  title: 'Publică anunț gratuit',
  description:
    'Publicarea anunțurilor pe Zoona.ro este 100% gratuită în toate categoriile. Postezi rapid în 3 pași simpli.',
  alternates: {
    canonical: 'https://zoona.ro/publica',
  },
};

export default function PublishPage() {
  return <PublishWizardClient />;
}
