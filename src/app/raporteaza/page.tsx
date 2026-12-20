import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { DsaReportForm } from '@/components/DsaReportForm';
import { LegalPageLayout } from '@/components/LegalPageLayout';
import { LEGAL_CONFIG } from '@/lib/legal';

export const metadata: Metadata = {
  title: 'Raportare conținut ilegal & DSA',
  description:
    'Formular oficial de notificare și acțiune (Notice & Action) conform Regulamentului (UE) 2022/2065 (DSA) și Legii nr. 50/2024 pe Zoona (zoona.ro).',
  alternates: { canonical: '/raporteaza' },
};

const SECTIONS = [
  { id: 'mecanism-dsa', title: '1. Mecanismul Notice & Action (DSA)' },
  { id: 'punct-unic', title: '2. Punct unic de contact & ANCOM' },
  { id: 'formular', title: '3. Formular de raportare' },
];

export default function RaporteazaPage() {
  return (
    <LegalPageLayout
      title="Raportare conținut ilegal & DSA"
      currentPath="/raporteaza"
      subtitle="Sesizează rapid orice anunț ilegal, tentativă de fraudă sau încălcare a regulilor Zoona, în conformitate cu Regulamentul (UE) 2022/2065 (Digital Services Act)."
      sections={SECTIONS}
    >
      <section id="mecanism-dsa">
        <h2>1. Mecanismul „Notice and Action” (DSA art. 16)</h2>
        <p>
          Orice persoană fizică, firmă sau autoritate poate notifica{' '}
          <strong>{LEGAL_CONFIG.companyName}</strong> cu privire la prezența pe{' '}
          <strong>{LEGAL_CONFIG.domain}</strong> a unor informații sau anunțuri considerate
          ilegale ori contrare regulilor platformei.
        </p>
        <ul>
          <li>Confirmăm primirea sesizării fără întârzieri nejustificate pe adresa de email indicată.</li>
          <li>Analizăm notificarea cu diligență, obiectivitate și în mod nediscriminatoriu.</li>
          <li>
            Comunicăm decizia luată (eliminare anunț, restricționare sau menținere) și posibilitățile
            de contestare.
          </li>
        </ul>
      </section>

      <section id="punct-unic">
        <h2>2. Punct unic de contact & Coordonator Național (ANCOM)</h2>
        <p>
          Punctul unic de contact electronic desemnat de <strong>{LEGAL_CONFIG.companyName}</strong>{' '}
          (CUI <strong>{LEGAL_CONFIG.cui}</strong>, Nr. ORC <strong>{LEGAL_CONFIG.regCom}</strong>,{' '}
          {LEGAL_CONFIG.address}, administrator <strong>{LEGAL_CONFIG.administrator}</strong>)
          pentru comunicarea directă cu utilizatorii, Comisia Europeană și autoritățile competente
          (art. 11 și art. 12 DSA) este:{' '}
          <a
            href={`mailto:${LEGAL_CONFIG.dsaEmail}`}
            className="font-semibold text-[var(--primary)] hover:underline"
          >
            {LEGAL_CONFIG.dsaEmail}
          </a>{' '}
          (limbi de comunicare: română și engleză), telefon{' '}
          <a
            href={LEGAL_CONFIG.phoneHref}
            className="font-semibold text-[var(--primary)] hover:underline"
          >
            {LEGAL_CONFIG.phone}
          </a>
          , website{' '}
          <a
            href={LEGAL_CONFIG.companyWebsite}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[var(--primary)] hover:underline"
          >
            {LEGAL_CONFIG.companyWebsite}
          </a>
          .
        </p>
        <p>
          În România, Coordonatorul pentru Servicii Digitale desemnat prin Legea nr. 50/2024 este{' '}
          <strong>
            ANCOM (Autoritatea Națională pentru Administrare și Reglementare în Comunicații)
          </strong>
          .
        </p>
      </section>

      <section id="formular">
        <h2>3. Formular de raportare conținut</h2>
        <p>
          Completează câmpurile de mai jos pentru a înregistra oficial o notificare privind un anunț
          sau un comportament abuziv:
        </p>
        <Suspense
          fallback={
            <div className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-5 text-xs text-[var(--text-muted)]">
              Se încarcă formularul de raportare...
            </div>
          }
        >
          <DsaReportForm />
        </Suspense>
      </section>
    </LegalPageLayout>
  );
}
