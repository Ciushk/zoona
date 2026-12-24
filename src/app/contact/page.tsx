import type { Metadata } from 'next';
import Link from 'next/link';
import { Building2, ExternalLink, Flag, Globe, Mail, Phone, ShieldCheck } from 'lucide-react';
import { LegalPageLayout } from '@/components/LegalPageLayout';
import { LEGAL_CONFIG } from '@/lib/legal';

export const metadata: Metadata = {
  title: 'Contact și date firmă',
  description: `Datele oficiale de identificare ${LEGAL_CONFIG.companyName} (CUI ${LEGAL_CONFIG.cui}, ${LEGAL_CONFIG.regCom}), telefon, email de contact, punct unic DSA și link-uri ANPC / SAL.`,
  alternates: { canonical: '/contact' },
};

const SECTIONS = [
  { id: 'date-firma', title: '1. Date de identificare operator' },
  { id: 'canale-contact', title: '2. Canale de contact' },
  { id: 'anpc-sal', title: '3. Protecția consumatorilor (ANPC & SAL)' },
];

export default function ContactPage() {
  return (
    <LegalPageLayout
      title="Contact și date firmă"
      currentPath="/contact"
      subtitle={`Informațiile oficiale de contact și identificare ale operatorului platformei ${LEGAL_CONFIG.brandName} (${LEGAL_CONFIG.domain}), conform Legii nr. 365/2002.`}
      sections={SECTIONS}
    >
      <section id="date-firma">
        <h2>1. Date de identificare operator (Legea nr. 365/2002)</h2>
        <div className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-5">
          <div className="flex items-start gap-3">
            <Building2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--primary)]" />
            <dl className="grid w-full grid-cols-1 gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Denumire firmă
                </dt>
                <dd className="mt-0.5 font-bold text-[var(--text)]">{LEGAL_CONFIG.companyName}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Cod Unic de Înregistrare (CUI)
                </dt>
                <dd className="mt-0.5 font-bold text-[var(--text)]">
                  {LEGAL_CONFIG.cui} ({LEGAL_CONFIG.vatStatus})
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Nr. Registrul Comerțului (ORC)
                </dt>
                <dd className="mt-0.5 font-bold text-[var(--text)]">{LEGAL_CONFIG.regCom}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Administrator
                </dt>
                <dd className="mt-0.5 font-bold text-[var(--text)]">
                  {LEGAL_CONFIG.administrator}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Sediu social
                </dt>
                <dd className="mt-0.5 font-bold text-[var(--text)]">{LEGAL_CONFIG.address}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Telefon
                </dt>
                <dd className="mt-0.5 font-bold text-[var(--text)]">
                  <a
                    href={LEGAL_CONFIG.phoneHref}
                    className="inline-flex min-h-[44px] items-center gap-1.5 py-2 text-[var(--primary)] hover:underline"
                  >
                    <Phone className="h-3.5 w-3.5" />
                    {LEGAL_CONFIG.phone}
                  </a>
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Website operator
                </dt>
                <dd className="mt-0.5 font-bold text-[var(--text)]">
                  <a
                    href={LEGAL_CONFIG.companyWebsite}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-1.5 py-2 text-[var(--primary)] hover:underline"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    {LEGAL_CONFIG.companyWebsite}
                  </a>
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      <section id="canale-contact">
        <h2>2. Canale de contact</h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <a
            href={`mailto:${LEGAL_CONFIG.contactEmail}`}
            className="flex items-start gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-4 transition hover:border-[var(--primary)]"
          >
            <Mail className="mt-0.5 h-5 w-5 shrink-0 text-[var(--primary)]" />
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                Suport & GDPR
              </p>
              <p className="mt-0.5 text-sm font-bold text-[var(--primary)]">
                {LEGAL_CONFIG.contactEmail}
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Întrebări generale, cont, facturare promovări și solicitări GDPR.
              </p>
            </div>
          </a>

          <Link
            href="/raporteaza"
            className="flex items-start gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-4 transition hover:border-[var(--primary)]"
          >
            <Flag className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent)]" />
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                Punct unic DSA & Abuzuri
              </p>
              <p className="mt-0.5 text-sm font-bold text-[var(--text)]">
                {LEGAL_CONFIG.dsaEmail}
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Raportare conținut ilegal sau contestații decizii de moderare →
              </p>
            </div>
          </Link>
        </div>

        <div className="mt-3">
          <Link
            href="/siguranta"
            className="inline-flex min-h-[44px] items-center gap-2 py-2 text-xs font-semibold text-[var(--primary)] hover:underline"
          >
            <ShieldCheck className="h-4 w-4" />
            Consultă și Ghidul de siguranță și anti-fraudă
          </Link>
        </div>
      </section>

      <section id="anpc-sal">
        <h2>3. Protecția consumatorilor (ANPC & SAL)</h2>
        <p>
          Pentru consumatorii persoane fizice din România, informațiile oficiale privind protecția
          consumatorilor și mecanismul de Soluționare Alternativă a Litigiilor (SAL) sunt
          disponibile la:
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <a
            href={LEGAL_CONFIG.anpcSalPortalUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="ANPC — Soluționarea Alternativă a Litigiilor (SAL)"
            className="inline-block overflow-hidden rounded-md border border-[var(--border)] transition hover:opacity-90"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/legal/anpc-sal.svg"
              alt="ANPC — Soluționarea Alternativă a Litigiilor (SAL)"
              width={250}
              height={50}
              className="block h-[50px] w-[250px]"
            />
          </a>
          <a
            href={LEGAL_CONFIG.anpcUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2.5 text-xs font-bold text-[var(--text)] transition hover:border-[var(--primary)] hover:text-[var(--primary)]"
          >
            ANPC — Autoritatea Națională pentru Protecția Consumatorilor
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <a
            href={LEGAL_CONFIG.anpcSalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2.5 text-xs font-bold text-[var(--text)] transition hover:border-[var(--primary)] hover:text-[var(--primary)]"
          >
            Ce este SAL? (anpc.ro)
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </section>
    </LegalPageLayout>
  );
}
