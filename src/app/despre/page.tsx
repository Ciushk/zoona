import type { Metadata } from 'next';
import Link from 'next/link';
import { Building2, CheckCircle2, Mail, MapPin, ShieldCheck } from 'lucide-react';
import { LEGAL_CONFIG } from '@/lib/legal';

export const metadata: Metadata = {
  title: 'Despre Zoona.ro — Platformă de anunțuri locale din România',
  description:
    'Află cine operează Zoona.ro (PIXEL WEBAPP S.R.L., Mangalia), cum funcționează anunțurile locale gratuite, moderarea activă și predarea personală.',
  alternates: {
    canonical: 'https://zoona.ro/despre',
  },
  openGraph: {
    url: 'https://zoona.ro/despre',
    title: 'Despre Zoona.ro — Platformă de anunțuri locale din România',
    description:
      'Platformă de anunțuri locale gratuite în România, operată de PIXEL WEBAPP S.R.L., cu moderare activă și predare personală.',
    images: ['https://zoona.ro/logo/zoona-icon.png'],
    type: 'website',
  },
};

export default function DesprePage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'AboutPage',
    name: 'Despre Zoona.ro',
    url: 'https://zoona.ro/despre',
    mainEntity: {
      '@type': 'Organization',
      name: 'Zoona',
      legalName: LEGAL_CONFIG.companyName,
      taxID: LEGAL_CONFIG.cui,
      url: 'https://zoona.ro',
      logo: 'https://zoona.ro/logo/zoona-icon.png',
      email: LEGAL_CONFIG.contactEmail,
      address: {
        '@type': 'PostalAddress',
        addressLocality: 'Mangalia',
        addressRegion: 'Constanța',
        addressCountry: 'RO',
      },
    },
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c'),
        }}
      />

      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm sm:p-10">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--primary-soft)] px-3 py-1 text-xs font-bold text-[var(--primary)]">
          <Building2 className="h-3.5 w-3.5" />
          Despre Zoona.ro
        </span>

        <h1 className="mt-4 font-heading text-2xl font-extrabold tracking-tight text-[var(--text)] sm:text-4xl">
          Totul în zoona ta — anunțuri locale rapide și gratuite
        </h1>

        <p className="mt-3 text-sm leading-relaxed text-[var(--text-muted)] sm:text-base">
          Zoona.ro este o platformă românească de anunțuri locale construită pentru tranzacții
          simple, transparente și aproape de casă — de la electronice, auto și imobiliare până la
          servicii locale și locuri de muncă.
        </p>

        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-4">
            <div className="flex items-center gap-2 font-heading text-sm font-bold text-[var(--text)]">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              100% gratuit în toate categoriile
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
              Publicarea anunțurilor este gratuită timp de 30 de zile, fără comisioane la vânzare
              și fără abonamente lunare.
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-4">
            <div className="flex items-center gap-2 font-heading text-sm font-bold text-[var(--text)]">
              <ShieldCheck className="h-4 w-4 text-[var(--primary)]" />
              Moderare activă & predare personală
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
              Fiecare anunț poate fi raportat rapid conform DSA, iar mesageria internă protejează
              confidențialitatea utilizatorilor.
            </p>
          </div>
        </div>

        <section className="mt-8 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-5">
          <h2 className="font-heading text-base font-extrabold text-[var(--text)]">
            Operatorul platformei
          </h2>
          <dl className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs font-semibold text-[var(--text-muted)]">Societate</dt>
              <dd className="font-bold text-[var(--text)]">{LEGAL_CONFIG.companyName}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-[var(--text-muted)]">CUI</dt>
              <dd className="font-bold text-[var(--text)]">{LEGAL_CONFIG.cui}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-[var(--text-muted)]">Sediu</dt>
              <dd className="flex items-center gap-1.5 font-semibold text-[var(--text)]">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--primary)]" />
                <span>Mangalia, jud. Constanța, România</span>
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-[var(--text-muted)]">Contact</dt>
              <dd className="flex items-center gap-1.5 font-semibold text-[var(--text)]">
                <Mail className="h-3.5 w-3.5 shrink-0 text-[var(--primary)]" />
                <a href={`mailto:${LEGAL_CONFIG.contactEmail}`} className="underline">
                  {LEGAL_CONFIG.contactEmail}
                </a>
              </dd>
            </div>
          </dl>
        </section>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/anunturi"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#1D4ED8]"
          >
            Vezi anunțurile
          </Link>
          <Link
            href="/faq"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-5 py-2.5 text-sm font-bold text-[var(--text)] transition hover:border-[var(--primary)]"
          >
            Întrebări frecvente
          </Link>
        </div>
      </div>
    </div>
  );
}
