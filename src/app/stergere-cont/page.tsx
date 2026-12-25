import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Mail, ShieldAlert, Trash2 } from 'lucide-react';
import { LEGAL_CONFIG } from '@/lib/legal';

export const metadata: Metadata = {
  title: 'Ștergere cont și date personale — Zoona',
  description:
    'Această pagină permite utilizatorilor Zoona (zoona.ro) și ai aplicației Android Zoona (ro.zoona.app) să solicite ștergerea definitivă a contului și a datelor personale conform art. 17 GDPR.',
};

export default function DeleteAccountInfoPage() {
  const mailtoHref =
    'mailto:contact@pixel-webapp.ro?subject=Cerere%20stergere%20cont%20Zoona';

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm sm:p-8">
        <div className="inline-flex items-center gap-2 rounded-full bg-red-50 px-3 py-1 text-xs font-bold text-red-700 dark:bg-red-950/50 dark:text-red-300">
          <Trash2 className="h-3.5 w-3.5" />
          Art. 17 GDPR · Dreptul la ștergere
        </div>

        <h1 className="mt-4 font-heading text-2xl font-extrabold text-[var(--text)] sm:text-3xl">
          Ștergere cont și date personale — Zoona
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[var(--text-muted)]">
          Această pagină permite utilizatorilor platformei <strong>Zoona</strong> (
          <code>zoona.ro</code>) și ai aplicației mobile Android <strong>Zoona</strong> (
          <code>ro.zoona.app</code>), operate de <strong>{LEGAL_CONFIG.companyName}</strong> (CUI{' '}
          {LEGAL_CONFIG.cui}, ORC {LEGAL_CONFIG.regCom}), să solicite ștergerea definitivă a
          contului și a datelor cu caracter personal asociate, în conformitate cu art. 17 din
          Regulamentul (UE) 2016/679 (GDPR).
        </p>

        {/* Cum poți solicita ștergerea contului */}
        <section className="mt-6 space-y-4">
          <h2 className="font-heading text-lg font-bold text-[var(--text)]">
            Cum poți solicita ștergerea contului
          </h2>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-4 sm:p-5">
            <h3 className="font-heading text-sm font-bold text-[var(--text)]">
              1. Direct din cont (cel mai rapid)
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
              Autentifică-te în aplicația <strong>Zoona</strong> sau pe <code>zoona.ro</code>,
              intră în <strong>Contul meu → Ștergere cont</strong> și confirmă solicitarea.
            </p>
            <Link
              href="/cont?tab=setari"
              className="mt-3.5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#1D4ED8]"
            >
              Mergi la Contul meu → Ștergere cont
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-4 sm:p-5">
            <h3 className="font-heading text-sm font-bold text-[var(--text)]">
              2. Fără autentificare (dacă ai dezinstalat aplicația sau nu mai ai acces)
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
              Trimite un email la{' '}
              <strong className="text-[var(--text)]">contact@pixel-webapp.ro</strong> de pe adresa
              de email asociată contului tău, cu subiectul „Cerere ștergere cont Zoona”. Pentru
              protecția contului tău, vom confirma identitatea pe adresa de email înregistrată
              înainte de ștergerea definitivă.
            </p>
            <a
              href={mailtoHref}
              className="mt-3.5 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-bold text-[var(--text)] transition hover:border-[#2563EB] hover:text-[#2563EB]"
            >
              <Mail className="h-4 w-4 text-[#2563EB]" />
              Trimite email la contact@pixel-webapp.ro
            </a>
          </div>
        </section>

        {/* Ce date se șterg vs. ce date se păstrează */}
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <section className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-emerald-900 dark:text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Ce date se șterg
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-emerald-900/90 dark:text-emerald-200/90">
              La confirmarea cererii, contul este dezactivat imediat, iar următoarele date sunt
              șterse definitiv sau anonimizate ireversibil în cel mult{' '}
              <strong>30 de zile calendaristice</strong> (conform art. 12 alin. 3 GDPR):
            </p>
            <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-emerald-900/90 dark:text-emerald-200/90">
              <li>
                datele de profil și autentificare (nume afișat, adresă de email, număr de telefon,
                legătura Google Login / Facebook Login);
              </li>
              <li>
                toate anunțurile active, expirate sau dezactivate și fotografiile asociate
                acestora;
              </li>
              <li>
                mesajele din chatul intern și token-urile de dispozitiv pentru notificări push
                (FCM);
              </li>
              <li>
                CV-urile PDF încărcate pe platformă{' '}
                <em>
                  (fără a afecta copiile descărcate anterior de angajatori, care acționează ca
                  operatori independenți)
                </em>
                .
              </li>
            </ul>
          </section>

          <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900/60 dark:bg-amber-950/30">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-amber-900 dark:text-amber-200">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              Ce date se păstrează în temeiul obligațiilor legale și pentru cât timp
            </h2>
            <ul className="mt-2 list-disc space-y-2 pl-4 text-xs leading-relaxed text-amber-900/90 dark:text-amber-200/90">
              <li>
                <strong>Facturi fiscale și evidențe ale plăților</strong> pentru pachetele opționale
                de promovare: păstrate <strong>5–10 ani</strong>, conform Legii contabilității nr.
                82/1991 și Codului de procedură fiscală;
              </li>
              <li>
                <strong>
                  Jurnale ale raportărilor de conținut ilegal (DSA), decizii de moderare și dovezi
                  privind sesizări active de fraudă:
                </strong>{' '}
                păstrate maximum <strong>3 ani</strong> de la soluționare, în temeiul Regulamentului
                (UE) 2022/2065 (DSA) și al termenului general de prescripție (apărarea drepturilor
                în instanță).
              </li>
            </ul>
          </section>
        </div>

        {/* Ștergerea parțială */}
        <section className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-4">
          <h2 className="font-heading text-sm font-bold text-[var(--text)]">
            Ștergerea parțială a datelor fără închiderea contului
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)] sm:text-sm">
            Poți șterge oricând anunțuri individuale, fotografii sau numărul de telefon direct din{' '}
            <strong>Contul meu</strong>, și poți revoca permisiunile de locație sau notificări push
            din setările telefonului, fără a-ți șterge contul.
          </p>
        </section>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4 text-xs text-[var(--text-muted)]">
          <span>
            Operator: {LEGAL_CONFIG.companyName} · CUI {LEGAL_CONFIG.cui}
          </span>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/confidentialitate"
              className="font-semibold text-[var(--primary)] hover:underline"
            >
              Politica de confidențialitate
            </Link>
            <a
              href="mailto:contact@pixel-webapp.ro"
              className="font-semibold text-[var(--primary)] hover:underline"
            >
              contact@pixel-webapp.ro
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
