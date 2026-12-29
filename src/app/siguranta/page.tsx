import type { Metadata } from 'next';
import Link from 'next/link';
import { AlertOctagon, Flag, MapPin, MessageCircle, ShieldCheck, Star } from 'lucide-react';
import { LegalPageLayout } from '@/components/LegalPageLayout';

export const metadata: Metadata = {
  title: 'Ghid de siguranță și anti-fraudă',
  description:
    'Sfaturi esențiale de siguranță pe Zoona (zoona.ro): protecție împotriva phishing-ului cu livrare prin curier, întâlnire în locuri publice și verificare profil.',
  alternates: { canonical: '/siguranta' },
};

const SECTIONS = [
  { id: 'curier-phishing', title: '1. Atenție la fraudele „Livrare prin curier”' },
  { id: 'predare', title: '2. Predare personală în siguranță' },
  { id: 'profil', title: '3. Cum verifici un profil de încredere' },
];

export default function SigurantaPage() {
  return (
    <LegalPageLayout
      title="Ghid de siguranță și anti-fraudă"
      currentPath="/siguranta"
      subtitle="Câteva reguli simple care te ajută să recunoști și să eviți cele mai frecvente tentative de fraudă online atunci când cumperi sau vinzi pe Zoona."
      sections={SECTIONS}
    >
      <section id="curier-phishing">
        <h2>1. Atenție la phishing-ul „Livrare prin curier”</h2>
        <div className="mt-3 rounded-2xl border border-[var(--danger)]/35 bg-[var(--danger-bg)]/60 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <AlertOctagon className="mt-0.5 h-6 w-6 shrink-0 text-[var(--danger)]" />
            <div className="space-y-2 text-sm">
              <p className="font-bold text-[var(--text)]">
                Zoona NU are livrare prin curier integrat și NU procesează plăți între cumpărător și
                vânzător!
              </p>
              <p>
                Nu trimitem <strong>niciodată</strong> link-uri pe WhatsApp, SMS, email sau chat
                unde să ți se ceară să introduci numărul cardului, data expirării sau codul CVV
                pentru a „încasa bani” ori a „confirma o comandă prin curier”.
              </p>
              <p>
                Dacă cineva îți cere să ieși din chat-ul Zoona pe WhatsApp și îți trimite un link de
                curier fals (clonă de site de curierat sau Zoona), este o tentativă de fraudă —
                blochează persoana și raportează imediat anunțul.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section id="predare">
        <h2>2. Predare personală și verificare înainte de plată</h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-4">
            <div className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />
              <div>
                <h3 className="!mt-0 !mb-1 text-sm font-bold">Întâlnire în locuri publice</h3>
                <p className="text-xs leading-relaxed">
                  Alege zone circulate și bine luminate (centre comerciale, benzinării, piețe) pe
                  timp de zi.
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-4">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" />
              <div>
                <h3 className="!mt-0 !mb-1 text-sm font-bold">Verifică produsul pe loc</h3>
                <p className="text-xs leading-relaxed">
                  Testează telefoanele, laptopurile sau electrocasnicele înainte de a achita. Nu
                  trimite avans în conturi necunoscute.
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-4 sm:col-span-2">
            <div className="flex items-start gap-2.5">
              <MessageCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
              <div>
                <h3 className="!mt-0 !mb-1 text-sm font-bold">Păstrează conversația pe Zoona</h3>
                <p className="text-xs leading-relaxed">
                  Comunică prin chat-ul intern Zoona ca să putem debloca evaluările reciproce după
                  vânzare și să avem istoric în caz de raportare.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="profil">
        <h2>3. Cum recunoști un profil de încredere</h2>
        <div className="mt-3 flex items-start gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-4">
          <Star className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent)]" />
          <p className="text-sm">
            Verifică scorul mediu pe scară de <strong>10</strong> (ex. 9,7 / 10), numărul de
            evaluări primite ca vânzător sau cumpărător, vechimea contului și descrierile clare cu
            fotografii reale.
          </p>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--primary)]/25 bg-[var(--primary-soft)] p-4">
          <span className="text-sm font-semibold text-[var(--text)]">
            Ai întâlnit un anunț sau un utilizator suspect?
          </span>
          <Link
            href="/raporteaza"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#1D4ED8]"
          >
            <Flag className="h-3.5 w-3.5" />
            Raportează acum
          </Link>
        </div>
      </section>
    </LegalPageLayout>
  );
}
