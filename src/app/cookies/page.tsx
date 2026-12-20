import type { Metadata } from 'next';
import { LegalPageLayout } from '@/components/LegalPageLayout';
import { OpenCookieSettingsButton } from '@/components/OpenCookieSettingsButton';

export const metadata: Metadata = {
  title: 'Politica de cookies',
  description:
    'Informații despre modulele cookie și stocarea locală utilizate pe Zoona (zoona.ro), conform Legii nr. 506/2004 și GDPR, plus gestionarea preferințelor.',
  alternates: { canonical: '/cookies' },
};

const SECTIONS = [
  { id: 'ce-sunt', title: '1. Ce sunt cookie-urile și stocarea locală?' },
  { id: 'categorii', title: '2. Categorii utilizate pe Zoona' },
  { id: 'gestionare', title: '3. Cum poți modifica preferințele' },
];

export default function CookiesPage() {
  return (
    <LegalPageLayout
      title="Politica de cookies"
      currentPath="/cookies"
      subtitle="Explicăm clar, conform Legii nr. 506/2004 și GDPR, ce fișiere cookie și date în stocarea locală a browserului folosim și cum le poți controla."
      sections={SECTIONS}
    >
      <section id="ce-sunt">
        <h2>1. Ce sunt cookie-urile și stocarea locală?</h2>
        <p>
          Cookie-urile și mecanismele de stocare locală (<code>localStorage</code> /{' '}
          <code>sessionStorage</code>) sunt mici fișiere sau perechi cheie-valoare salvate de
          browserul tău pentru ca aplicația să funcționeze corect (autentificare, temă Light/Dark,
          preferințe de consimțământ) și, dacă ești de acord, pentru a reține locația preferată sau a
          măsura traficul agregat.
        </p>
      </section>

      <section id="categorii">
        <h2>2. Categorii de cookies și stocare locală pe Zoona</h2>
        <div className="mt-4 overflow-x-auto rounded-2xl border border-[var(--border)]">
          <table className="w-full min-w-[540px] border-collapse text-left text-xs sm:text-sm">
            <thead className="bg-[var(--surface-muted)] text-[var(--text)]">
              <tr>
                <th className="border-b border-[var(--border)] px-4 py-3 font-bold">Categorie</th>
                <th className="border-b border-[var(--border)] px-4 py-3 font-bold">Scop și exemple</th>
                <th className="border-b border-[var(--border)] px-4 py-3 font-bold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              <tr>
                <td className="px-4 py-3 font-semibold text-[var(--text)]">Strict necesare</td>
                <td className="px-4 py-3">
                  Sesiune autentificare Firebase Auth, preferința de temă Light/Dark, alegerea
                  consimțământului cookies (<code>zoona_cookie_consent_v1</code>) și protecția
                  anti-bot reCAPTCHA.
                </td>
                <td className="px-4 py-3 font-semibold text-[var(--success)]">
                  Întotdeauna active
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-semibold text-[var(--text)]">Funcționale</td>
                <td className="px-4 py-3">
                  Memorarea ultimei locații alese (județ/oraș), monedei (RON/EUR) și a schițelor
                  din formulare pentru confortul tău.
                </td>
                <td className="px-4 py-3">Opționale (cu acord)</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-semibold text-[var(--text)]">Analitice</td>
                <td className="px-4 py-3">
                  Măsurare statistică agregată a traficului și performanței paginilor (dezactivate
                  implicit până la acordul tău expres).
                </td>
                <td className="px-4 py-3">Opționale (dezactivate implicit)</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section id="gestionare">
        <h2>3. Cum poți modifica preferințele de cookies</h2>
        <p>
          Poți accepta, personaliza sau refuza categoriile opționale în orice moment, fără a afecta
          funcționarea de bază a platformei:
        </p>
        <div className="mt-4">
          <OpenCookieSettingsButton />
        </div>
        <p className="mt-4">
          De asemenea, poți șterge sau bloca cookie-urile din setările browserului tău (Chrome,
          Safari, Firefox, Edge). Reține că blocarea stocării strict necesare poate împiedica
          autentificarea în cont.
        </p>
      </section>
    </LegalPageLayout>
  );
}
