import type { Metadata } from 'next';
import Link from 'next/link';
import { HelpCircle } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Întrebări frecvente (FAQ) — Zoona.ro',
  description:
    'Răspunsuri rapide despre publicarea gratuită a anunțurilor pe Zoona.ro, durata de 30 de zile, promovare, anunțuri anonime, moderare și contact.',
  alternates: {
    canonical: 'https://zoona.ro/faq',
  },
  openGraph: {
    url: 'https://zoona.ro/faq',
    title: 'Întrebări frecvente (FAQ) — Zoona.ro',
    description:
      'Tot ce trebuie să știi despre publicarea gratuită, promovarea opțională, chat-ul privat și siguranța pe Zoona.ro.',
    images: ['https://zoona.ro/logo/zoona-icon.png'],
    type: 'website',
  },
};

const FAQS = [
  {
    question: 'Cât costă să public un anunț pe Zoona.ro?',
    answer:
      'Publicarea standard a anunțurilor pe Zoona.ro este 100% gratuită în toate categoriile și nu implică abonamente sau comisioane la vânzare.',
  },
  {
    question: 'Cât timp rămâne activ un anunț?',
    answer:
      'Fiecare anunț publicat gratuit rămâne activ timp de 30 de zile. După expirare îl poți republica gratuit din Contul meu cu un singur click.',
  },
  {
    question: 'Este obligatoriu să plătesc pentru promovare?',
    answer:
      'Nu. Promovarea este complet opțională. Anunțurile gratuite apar normal în listări și în căutările locale. Dacă dorești vizibilitate suplimentară, poți alege un pachet de reactualizare sau promovare cu plată unică prin Stripe, în RON.',
  },
  {
    question: 'Cum funcționează opțiunea de anunț anonim (profil ascuns)?',
    answer:
      'Dacă bifezi ascunderea profilului la publicare, datele tale publice nu sunt afișate pe pagina anunțului. Identitatea ta devine vizibilă cumpărătorului doar în momentul în care alegi să îi răspunzi în chat.',
  },
  {
    question: 'Cum pot raporta un anunț suspect sau neconform?',
    answer:
      'Pe fiecare pagină de anunț există butonul „Raportează acest anunț”, iar în conversații poți raporta sau bloca orice utilizator. Echipa de moderare verifică sesizările conform procedurii DSA.',
  },
  {
    question: 'Cum pot contacta echipa Zoona.ro?',
    answer:
      'Ne poți scrie oricând la adresa contact@zoona.ro sau prin pagina de Contact pentru întrebări legate de cont, anunțuri sau facturare.',
  },
  {
    question: 'Ce este Zoona.ro și cu ce diferă de alte site-uri de anunțuri din România?',
    answer:
      'Zoona.ro este un marketplace românesc de anunțuri locale unde publicarea standard este 100% gratuită în toate categoriile, fără comisioane la vânzare și fără curier integrat. Focusul este pe tranzacții locale, directe, cu predare personală și verificare față în față.',
  },
  {
    question: 'Există curier integrat sau plată prin platformă pe Zoona.ro?',
    answer:
      'Nu. Zoona.ro nu intermediază plăți și nu are curier integrat; cumpărătorul și vânzătorul stabilesc direct întâlnirea și predarea personală, astfel încât produsul să poată fi verificat înainte de plată.',
  },
  {
    question: 'Cum cumpăr și vând în siguranță pe Zoona.ro?',
    answer:
      'Alege întâlnirea într-un loc public, verifică produsul pe loc și nu trimite bani în avans sau datele cardului pe linkuri primite în afara platformei. Ghidul complet este pe pagina /siguranta.',
  },
  {
    question: 'Pot publica firmele locuri de muncă gratuit pe Zoona.ro?',
    answer:
      'Da. Firmele din România verificate prin CUI la ANAF pot publica gratuit anunțuri de angajare (valabilitate 30 de zile) și pot primi CV-uri PDF direct în panoul de angajator, fără abonament lunar. Detalii pe /angajatori.',
  },
];

export default function FaqPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQS.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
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
          <HelpCircle className="h-3.5 w-3.5" />
          Întrebări frecvente
        </span>

        <h1 className="mt-4 font-heading text-2xl font-extrabold tracking-tight text-[var(--text)] sm:text-4xl">
          Întrebări frecvente despre Zoona.ro
        </h1>

        <p className="mt-2 text-sm text-[var(--text-muted)] sm:text-base">
          Răspunsuri clare despre publicarea gratuită, siguranță, promovare și gestionarea
          anunțurilor tale.
        </p>

        <div className="mt-8 space-y-4">
          {FAQS.map((item) => (
            <section
              key={item.question}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-4 sm:p-5"
            >
              <h2 className="font-heading text-base font-bold text-[var(--text)]">
                {item.question}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
                {item.answer
                  .split(/(\/siguranta|\/angajatori)/)
                  .map((part, index) =>
                    part === '/siguranta' || part === '/angajatori' ? (
                      <Link key={index} href={part} className="font-semibold text-[var(--text)] underline">
                        {part}
                      </Link>
                    ) : (
                      part
                    )
                  )}
              </p>
            </section>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/anunturi"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#1D4ED8]"
          >
            Explorează anunțurile
          </Link>
          <Link
            href="/contact"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-5 py-2.5 text-sm font-bold text-[var(--text)] transition hover:border-[var(--primary)]"
          >
            Contactează-ne
          </Link>
        </div>
      </div>
    </div>
  );
}
