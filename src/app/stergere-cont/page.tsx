import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Mail, ShieldAlert, Trash2 } from 'lucide-react';
import { LEGAL_CONFIG } from '@/lib/legal';

export const metadata: Metadata = {
  title: 'Ștergere cont și date personale',
  description:
    'Instrucțiuni pentru ștergerea permanentă a contului Zoona.ro și informații despre datele șterse și obligațiile legale.',
};

export default function DeleteAccountInfoPage() {
  const mailtoHref = `mailto:${LEGAL_CONFIG.contactEmail}?subject=${encodeURIComponent(
    'Cerere ștergere cont Zoona.ro'
  )}&body=${encodeURIComponent(
    'Bună ziua,\n\nSolicit ștergerea permanentă a contului meu Zoona.ro asociat adresei de email: [scrie email-ul contului].\n\nMulțumesc.'
  )}`;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm sm:p-8">
        <div className="inline-flex items-center gap-2 rounded-full bg-red-50 px-3 py-1 text-xs font-bold text-red-700 dark:bg-red-950/50 dark:text-red-300">
          <Trash2 className="h-3.5 w-3.5" />
          Confidențialitate & Siguranța Datelor
        </div>

        <h1 className="mt-4 font-heading text-2xl font-extrabold text-[var(--text)] sm:text-3xl">
          Ștergerea contului Zoona.ro
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
          Poți solicita oricând ștergerea permanentă a contului tău Zoona.ro și a datelor personale
          asociate, direct din aplicație/site sau prin email.
        </p>

        {/* Opțiunea 1: Direct din cont */}
        <section className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-4 sm:p-5">
          <h2 className="font-heading text-base font-bold text-[var(--text)]">
            1. Ștergere instantă din cont (dacă ești autentificat)
          </h2>
          <ol className="mt-2.5 list-decimal space-y-1.5 pl-5 text-sm text-[var(--text-muted)]">
            <li>Deschide pagina <strong>Cont</strong> și mergi la tab-ul <strong>Setări</strong>.</li>
            <li>Derulează la secțiunea <strong>Ștergere cont</strong> și confirmă acțiunea.</li>
            <li>Contul, anunțurile active și sesiunile sunt eliminate imediat.</li>
          </ol>
          <Link
            href="/cont?tab=setari"
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#1D4ED8]"
          >
            Mergi la Setări cont
            <ArrowRight className="h-4 w-4" />
          </Link>
        </section>

        {/* Opțiunea 2: Email dacă nu mai are acces */}
        <section className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-4 sm:p-5">
          <h2 className="font-heading text-base font-bold text-[var(--text)]">
            2. Solicitare prin email (dacă nu mai ai acces la cont)
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
            Trimite un email de pe adresa asociată contului tău (sau menționează numărul de
            telefon/email-ul contului pentru verificare) la{' '}
            <strong className="text-[var(--text)]">{LEGAL_CONFIG.contactEmail}</strong>. Cererile
            sunt procesate în maximum 48 de ore lucrătoare.
          </p>
          <a
            href={mailtoHref}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-bold text-[var(--text)] transition hover:border-[#2563EB] hover:text-[#2563EB]"
          >
            <Mail className="h-4 w-4 text-[#2563EB]" />
            Trimite cerere ștergere cont ({LEGAL_CONFIG.contactEmail})
          </a>
        </section>

        {/* Ce se șterge vs ce se păstrează */}
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-emerald-900 dark:text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Ce date se șterg definitiv
            </h3>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-relaxed text-emerald-900/90 dark:text-emerald-200/90">
              <li>Profilul de utilizator (nume, email, telefon, adresă, avatar)</li>
              <li>Anunțurile publicate, fotografiile și favoritele salvate</li>
              <li>CV-ul, aplicările la joburi și token-urile de notificări Push</li>
              <li>Contul de autentificare Firebase Auth</li>
            </ul>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900/60 dark:bg-amber-950/30">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-amber-900 dark:text-amber-200">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              Ce se păstrează conform legii
            </h3>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-relaxed text-amber-900/90 dark:text-amber-200/90">
              <li>
                Documentele fiscale și înregistrările plăților (promovări/reclame), conform
                legislației contabile din România (10 ani)
              </li>
              <li>
                Jurnalele minime de securitate/anti-fraudă sau raportări DSA anonimizate, unde
                există obligație legală
              </li>
            </ul>
          </div>
        </div>

        <p className="mt-6 text-xs text-[var(--text-muted)]">
          Operator date: {LEGAL_CONFIG.companyName} · CUI {LEGAL_CONFIG.cui} ·{' '}
          <Link href="/confidentialitate" className="underline hover:text-[var(--text)]">
            Politica de confidențialitate
          </Link>
        </p>
      </div>
    </div>
  );
}
