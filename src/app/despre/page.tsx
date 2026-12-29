import type { Metadata } from 'next';
import Link from 'next/link';
import { Building2 } from 'lucide-react';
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

      <div className="py-2 sm:py-4">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)]">
          <Building2 className="h-3.5 w-3.5" />
          Despre Zoona.ro
        </span>

        <h1 className="mt-4 font-heading text-2xl font-extrabold tracking-tight text-[var(--text)] sm:text-4xl">
          Despre Zoona.ro — anunțuri locale 100% gratuite în România
        </h1>

        <p className="mt-4 text-base leading-relaxed text-[var(--text-muted)] sm:text-lg">
          Zoona.ro este o platformă românească de anunțuri locale unde publicarea anunțurilor standard este 100% gratuită în toate categoriile, fără abonamente și fără comisioane la vânzare. Platforma este operată de PIXEL WEBAPP S.R.L. (Mangalia, România) și este gândită pentru tranzacții simple și directe, cu predare personală aproape de casă.
        </p>

        <section className="mt-8 border-t border-[var(--border)] pt-8">
          <h2 className="font-heading text-xl font-extrabold text-[var(--text)]">De ce Zoona.ro</h2>
          <div className="mt-5 grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-2">
            <div>
              <h3 className="font-heading text-base font-bold text-[var(--text)]">Gratuit pe bune</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)] sm:text-base">
                Publicarea anunțurilor standard este gratuită, fără limite artificiale sau taxe ascunse,
                în Auto &amp; Moto, Imobiliare, Electronice, Servicii, Locuri de muncă și în restul
                categoriilor. Anunțurile sunt publicate gratuit timp de 30 de zile.
              </p>
            </div>
            <div>
              <h3 className="font-heading text-base font-bold text-[var(--text)]">Local și direct</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)] sm:text-base">
                Caută anunțuri pe oraș și rază de distanță, cu prețuri în lei sau euro. Contactul este
                direct între vânzător și cumpărător, fără curier integrat și fără intermediere de plăți.
              </p>
            </div>
            <div>
              <h3 className="font-heading text-base font-bold text-[var(--text)]">Curat și rapid</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)] sm:text-base">
                O platformă simplă și rapidă, fără reclame intruzive.
              </p>
            </div>
            <div>
              <h3 className="font-heading text-base font-bold text-[var(--text)]">
                Joburi fără abonament pentru firme
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)] sm:text-base">
                Firmele verificate prin CUI la ANAF pot publica gratuit locuri de muncă și pot primi
                CV-uri PDF în cont.{' '}
                <Link href="/angajatori" className="font-semibold text-[var(--text)] underline">
                  Pentru angajatori
                </Link>
              </p>
            </div>
          </div>
        </section>

        <section className="mt-8 border-t border-[var(--border)] pt-8">
          <h2 className="font-heading text-xl font-extrabold text-[var(--text)]">
            Siguranță și transparență
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-[var(--text-muted)] sm:text-base">
            Recomandăm întâlnirile în locuri publice și verificarea produselor înainte de plată.
            Conținutul neconform poate fi raportat direct din pagină, iar moderarea se face conform{' '}
            <Link href="/reguli" className="font-semibold text-[var(--text)] underline">
              regulilor platformei
            </Link>{' '}
            și cadrului DSA. Mesageria internă protejează confidențialitatea utilizatorilor.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-[var(--text-muted)] sm:text-base">
            <Link href="/siguranta" className="font-semibold text-[var(--text)] underline">
              Citește recomandările de siguranță și anti-fraudă
            </Link>
          </p>
        </section>

        <section className="mt-8 border-t border-[var(--border)] pt-8">
          <h2 className="font-heading text-xl font-extrabold text-[var(--text)]">
            Cine operează Zoona.ro
          </h2>
          <dl className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs font-semibold text-[var(--text-muted)]">Societate</dt>
              <dd className="mt-1 font-semibold text-[var(--text)]">PIXEL WEBAPP S.R.L.</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-[var(--text-muted)]">CUI</dt>
              <dd className="mt-1 font-semibold text-[var(--text)]">54870881</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-[var(--text-muted)]">Nr. ORC</dt>
              <dd className="mt-1 font-semibold text-[var(--text)]">J2026038031009</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-[var(--text-muted)]">Sediu</dt>
              <dd className="mt-1 font-semibold text-[var(--text)]">
                Mun. Mangalia, jud. Constanța, România
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-[var(--text-muted)]">Contact</dt>
              <dd className="mt-1 font-semibold text-[var(--text)]">
                <a href="mailto:contact@zoona.ro" className="underline">
                  contact@zoona.ro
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
