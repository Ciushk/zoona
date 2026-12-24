import type { Metadata } from 'next';
import Link from 'next/link';
import { AlertTriangle, Ban, CheckCircle2, ShieldAlert } from 'lucide-react';
import { LegalPageLayout } from '@/components/LegalPageLayout';

export const metadata: Metadata = {
  title: 'Reguli de publicare și anunțuri interzise',
  description:
    'Regulile de calitate și lista produselor sau serviciilor strict interzise pe Zoona (zoona.ro), plus măsurile de moderare conform DSA.',
  alternates: { canonical: '/reguli' },
};

const SECTIONS = [
  { id: 'interzise', title: '1. Produse și servicii interzise' },
  { id: 'calitate', title: '2. Reguli de calitate a anunțurilor' },
  { id: 'masuri', title: '3. Măsuri la încălcarea regulilor' },
];

const PROHIBITED_ITEMS = [
  {
    title: 'Arme, muniții și materiale pirotehnice',
    detail: 'Arme de foc, arme albe interzise de lege, muniție, artificii și substanțe explozive.',
  },
  {
    title: 'Droguri, medicamente cu prescripție și tutun/alcool fără drept',
    detail:
      'Substanțe interzise, etnobotanice, medicamente eliberate doar cu rețetă, țigări sau alcool comercializate ilegal.',
  },
  {
    title: 'Produse contrafăcute sau bunuri furate',
    detail:
      'Replici de marcă, bunuri fără proveniență licită sau obiecte care încalcă drepturi de proprietate intelectuală.',
  },
  {
    title: 'Documente oficiale și date personale',
    detail:
      'Acte de identitate, permise, diplome, baze de date cu date personale, carduri bancare sau conturi de servicii.',
  },
  {
    title: 'Specii protejate și vânzare ilegală de animale',
    detail:
      'Animale sălbatice sau din specii protejate de lege, precum și comercializarea animalelor fără respectarea normelor veterinare.',
  },
  {
    title: 'Scheme piramidale, MLM și împrumuturi ilegale',
    detail:
      'Oferte financiare frauduloase, „îmbogățire rapidă”, cămătărie sau solicitări de bani în avans.',
  },
  {
    title: 'Conținut pentru adulți și instigare la ură',
    detail:
      'Materiale pornografice, servicii de escortă, discurs instigator la ură, violență sau discriminare.',
  },
];

export default function ReguliPage() {
  return (
    <LegalPageLayout
      title="Reguli de publicare și anunțuri interzise"
      currentPath="/reguli"
      subtitle="Păstrăm Zoona un spațiu curat, sigur și util pentru toată lumea. Publicarea este 100% gratuită dacă respecți câteva reguli simple."
      sections={SECTIONS}
    >
      <section id="interzise">
        <h2>1. Produse și servicii strict interzise</h2>
        <p>
          Este interzisă publicarea pe Zoona a următoarelor categorii de produse, servicii sau
          conținuturi:
        </p>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {PROHIBITED_ITEMS.map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-[var(--danger)]/25 bg-[var(--danger-bg)]/40 p-4"
            >
              <div className="flex items-start gap-2.5">
                <Ban className="mt-0.5 h-4 w-4 shrink-0 text-[var(--danger)]" />
                <div>
                  <h3 className="!mt-0 !mb-1 text-sm font-bold text-[var(--text)]">
                    {item.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-[var(--text-muted)]">{item.detail}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="calitate">
        <h2>2. Reguli de calitate a anunțurilor</h2>
        <div className="mt-3 space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-4">
          {[
            'Un singur produs sau serviciu principal per anunț (nu lista zeci de articole fără legătură în același anunț).',
            'Fotografii reale ale produsului vândut — fără poze copiate cu watermark de pe alte site-uri.',
            'Preț real în RON sau EUR (evită prețuri simbolice de tip „1 leu” pentru bunuri scumpe).',
            'Alegerea categoriei, subcategoriei și a locației corecte (județ + oraș/sector).',
            'Fără anunțuri duplicate pentru același produs și fără spam cu cuvinte-cheie irelevante.',
            'Fără link-uri externe suspecte sau solicitări de date bancare în descriere.',
          ].map((rule) => (
            <div key={rule} className="flex items-start gap-2.5 text-sm">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" />
              <span className="text-[var(--text)]">{rule}</span>
            </div>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <h3 className="!mt-0 !mb-1.5 text-sm font-bold text-[var(--text)]">
              Locuri de muncă (OUG nr. 137/2000)
            </h3>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              Anunțurile de angajare pot fi publicate doar de firme verificate prin CUI. Este strict
              interzisă discriminarea (vârstă, gen, etnie, religie, orientare) conform OUG
              137/2000, precum și solicitarea de taxe de înscriere, comisioane de angajare sau
              apeluri cu suprataxă de la candidați.
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <h3 className="!mt-0 !mb-1.5 text-sm font-bold text-[var(--text)]">
              Animale (OUG nr. 155/2001 &amp; CITES)
            </h3>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              Pentru câini sunt obligatorii microciparea înregistrată în RECS și carnetul de
              sănătate cu vaccinările la zi (OUG 155/2001). Sunt strict interzise comercializarea
              speciilor sălbatice sau protejate, a animalelor bolnave ori obținute ilegal, precum și
              încurajarea luptelor de animale.
            </p>
          </div>
        </div>
      </section>

      <section id="masuri">
        <h2>3. Ce se întâmplă la încălcarea regulilor</h2>
        <div className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent)]" />
            <div className="space-y-2 text-sm">
              <p>
                Anunțurile care încalcă aceste reguli pot fi dezactivate sau eliminate, iar în
                cazul abuzurilor repetate ori al tentativelor de fraudă contul este suspendat
                definitiv.
              </p>
              <p>
                Conform Regulamentului (UE) 2022/2065 (DSA), vei primi motivarea clară a măsurii
                luate și o poți contesta prin{' '}
                <Link
                  href="/contact"
                  className="font-semibold text-[var(--primary)] hover:underline"
                >
                  pagina de contact
                </Link>
                .
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-[var(--primary)]/25 bg-[var(--primary-soft)] p-4">
          <div className="flex items-center gap-2.5 text-sm font-medium text-[var(--text)]">
            <ShieldAlert className="h-5 w-5 shrink-0 text-[var(--primary)]" />
            <span>Ai văzut un anunț care încalcă regulile?</span>
          </div>
          <Link
            href="/raporteaza"
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#1D4ED8]"
          >
            Raportează
          </Link>
        </div>
      </section>
    </LegalPageLayout>
  );
}
