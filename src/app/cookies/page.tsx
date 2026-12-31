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
        <ul>
          <li>
            <strong>Blocare înainte de acord:</strong> Scripturile de analitică (Google Analytics 4) și de marketing (Google Ads, Meta Pixel, TikTok Pixel) nu se încarcă până când alegi explicit să le accepți.
          </li>
        </ul>
        <div className="mt-4 overflow-x-auto rounded-2xl border border-[var(--border)]">
          <table className="w-full min-w-[600px] border-collapse text-left text-xs sm:text-sm">
            <thead className="bg-[var(--surface-muted)] text-[var(--text)]">
              <tr>
                <th className="border-b border-[var(--border)] px-4 py-3 font-bold">Categorie</th>
                <th className="border-b border-[var(--border)] px-4 py-3 font-bold">Exemple / Denumire</th>
                <th className="border-b border-[var(--border)] px-4 py-3 font-bold">Scop și durată</th>
                <th className="border-b border-[var(--border)] px-4 py-3 font-bold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              <tr>
                <td className="px-4 py-3 font-semibold text-[var(--text)]">Strict necesare</td>
                <td className="px-4 py-3 font-mono text-xs">
                  zoona_session, zoona_cookie_consent_v1, Firebase Auth, reCAPTCHA
                </td>
                <td className="px-4 py-3">
                  Cookie-ul de sesiune <code>HttpOnly</code> (14 zile, reînnoit la vizite active)
                  pentru menținerea autentificării, tema Light/Dark, protecția anti-bot și
                  salvarea opțiunilor de consimțământ.
                </td>
                <td className="px-4 py-3 font-semibold text-[#047857] dark:text-[var(--success)]">
                  Întotdeauna active
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-semibold text-[var(--text)]">Strict necesare</td>
                <td className="px-4 py-3 font-mono text-xs">
                  Pagina de revenire după autentificare (<code>sessionStorage</code>)
                </td>
                <td className="px-4 py-3">
                  Zoona — Te readuce pe pagina de publicare a anunțului după ce te autentifici. Până la
                  închiderea tab-ului.
                </td>
                <td className="px-4 py-3 font-semibold text-[#047857] dark:text-[var(--success)]">
                  Întotdeauna active
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-semibold text-[var(--text)]">Funcționale</td>
                <td className="px-4 py-3 font-mono text-xs">
                  zoona_state_v2, zoona_publish_draft_*, zoona_revealed_phones_v1
                </td>
                <td className="px-4 py-3">
                  Memorarea ultimei locații alese, monedei (RON/EUR), schițelor de publicare și
                  a numerelor de telefon deja dezvăluite.
                </td>
                <td className="px-4 py-3">Opționale (cu acord)</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-semibold text-[var(--text)]">Analitice</td>
                <td className="px-4 py-3 font-mono text-xs">
                  Google Analytics 4 (_ga, _ga_*)
                </td>
                <td className="px-4 py-3">
                  Măsurare statistică agregată a traficului și performanței paginilor (scriptul nu se încarcă înainte de acordul tău).
                </td>
                <td className="px-4 py-3">Opționale (dezactivate implicit)</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-semibold text-[var(--text)]">Marketing &amp; Publicitate</td>
                <td className="px-4 py-3 font-mono text-xs">
                  Google Ads (AW-18567914744, <code>_gcl_au</code>), Meta Pixel (_fbp)
                </td>
                <td className="px-4 py-3">
                  Măsurarea conversiilor și reclame relevante. Scripturile Google Ads și Meta Pixel nu se încarcă înainte de acceptul expres al categoriei Marketing.
                </td>
                <td className="px-4 py-3">Opționale (dezactivate implicit)</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-semibold text-[var(--text)]">
                  Marketing &amp; Publicitate
                </td>
                <td className="px-4 py-3 font-mono text-xs">
                  TikTok Pixel „Zoona.ro Web” (TikTok Technology Limited, Irlanda): <code>_ttp</code>, <code>_tt_enable_cookie</code> și alte cookie-uri setate de TikTok Pixel
                </td>
                <td className="px-4 py-3">
                  Măsurarea reclamelor TikTok și a conversiilor (vizualizare pagină, înregistrare cont, publicare anunț); doar pe website, nu în aplicația Android. Până la 13 luni.
                </td>
                <td className="px-4 py-3">Opționale (dezactivate implicit)</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div id="statistici-anonime-campanie" className="mt-6">
          <h3 className="mb-2 font-heading text-lg font-bold text-[var(--text)]">E. Statistici anonime de campanie (fără cookie-uri)</h3>
          <p>
            Când ajungi pe Zoona dintr-un link de campanie (parametri <code>utm_*</code>, <code>gclid</code>, <code>fbclid</code>, <code>ttclid</code>), serverul nostru adaugă +1 la un total zilnic agregat pe sursă, campanie și pagina de aterizare, apoi elimină acești parametri din adresa paginii. Nu se plasează și nu se citesc cookie-uri sau alte informații de pe dispozitivul tău și nu se salvează adresa IP, identificatori de utilizator sau valoarea parametrilor de click. Fiind complet anonim și fără acces la dispozitiv, nu necesită consimțământ.
          </p>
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
