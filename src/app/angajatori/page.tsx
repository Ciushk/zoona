import type { Metadata } from 'next';
import Link from 'next/link';
import {
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  CreditCard,
  FileText,
  HelpCircle,
  LayoutDashboard,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { EmployerPrimaryCta } from '@/components/EmployerPrimaryCta';

export const metadata: Metadata = {
  title: 'Pentru angajatori — Publică locuri de muncă gratuit',
  description:
    'Angajezi în România? Publică locuri de muncă 100% gratuit pe Zoona, exclusiv pentru firme verificate prin CUI la ANAF. Primești CV-uri PDF și vorbești direct cu candidații în chat.',
  alternates: {
    canonical: 'https://zoona.ro/angajatori',
  },
  openGraph: {
    type: 'website',
    locale: 'ro_RO',
    url: 'https://zoona.ro/angajatori',
    siteName: 'Zoona',
    title: 'Pentru angajatori — Publică locuri de muncă gratuit pe Zoona',
    description:
      'Publică joburi gratuit pentru firme verificate CUI la ANAF. Primești aplicații cu CV PDF și contactezi candidații direct în chat.',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'Zoona pentru angajatori — Publică locuri de muncă gratuit',
      },
    ],
  },
};

const BENEFITS = [
  {
    icon: CheckCircle2,
    iconBg: 'bg-[var(--success-bg)] text-[var(--success)]',
    title: 'Publicare 100% gratuită',
    description:
      'Fiecare anunț de angajare este valabil 30 de zile complet gratuit, fără abonament lunar și fără comisioane.',
  },
  {
    icon: BadgeCheck,
    iconBg: 'bg-[var(--primary-soft)] text-[var(--primary)]',
    title: 'Verificare instant prin CUI la ANAF',
    description:
      'Datele firmei se completează automat din registrul ANAF, iar profilul și joburile primesc badge de firmă verificată.',
  },
  {
    icon: LayoutDashboard,
    iconBg: 'bg-[var(--accent-soft)] text-[var(--accent)]',
    title: 'Panou dedicat Angajator',
    description:
      'Din Contul meu → Joburi & Candidați vezi toți candidații, descarci CV-ul PDF cu un click și răspunzi direct în chat.',
  },
  {
    icon: CreditCard,
    iconBg: 'bg-[var(--surface-muted)] text-[var(--text)]',
    title: 'Promovare opțională accesibilă',
    description:
      'De la 12 RON reactualizare, plăți securizate prin Stripe, prețuri finale în RON — fără TVA.',
  },
];

const STEPS = [
  {
    step: '1',
    title: 'Creezi cont de firmă cu CUI',
    description:
      'Introduci CUI-ul firmei, iar datele oficiale sunt preluate și verificate automat la ANAF.',
  },
  {
    step: '2',
    title: 'Publici jobul gratuit în 2 minute',
    description:
      'Completezi titlul postului, salariul (opțional), orașul și cerințele. Anunțul intră live imediat.',
  },
  {
    step: '3',
    title: 'Primești CV-uri și contactezi direct',
    description:
      'Candidații aplică cu CV PDF sau mesaj, iar tu îi contactezi direct în chat-ul Zoona sau telefonic.',
  },
];

const JOB_PROMO_PACKAGES = [
  {
    name: 'Reactualizare',
    price: '12 RON',
    detail: '1 ridicare imediată în topul categoriei (24h)',
    highlight: false,
  },
  {
    name: 'Start 3 zile',
    price: '25 RON',
    detail: '3 zile promovat în top + badge „Promovat”',
    highlight: false,
  },
  {
    name: 'Standard 7 zile',
    price: '49 RON',
    detail: '7 zile promovat + 3 reactualizări automate (ziua 2, 4, 6)',
    highlight: true,
  },
  {
    name: 'Pro 30 zile',
    price: '119 RON',
    detail: '30 zile promovat + 9 reactualizări + badge „Top” și prima pagină',
    highlight: false,
  },
];

const FAQS = [
  {
    question: 'Cât costă să public un loc de muncă pe Zoona?',
    answer:
      'Publicarea standard este 100% gratuită și include 30 de zile de valabilitate. Nu există abonamente lunare sau taxe ascunse. Plătești doar dacă alegi opțional un pachet de promovare pentru vizibilitate extra.',
  },
  {
    question: 'Cum se verifică firma prin CUI?',
    answer:
      'La crearea sau actualizarea contului de firmă introduci CUI-ul societății. Zoona verifică automat firma în baza ANAF și preia denumirea, sediul și statusul fiscal, fără să încarci documente manual.',
  },
  {
    question: 'Cum primesc CV-urile candidaților?',
    answer:
      'Toate aplicațiile apar în panoul tău dedicat din Contul meu → Joburi & Candidați (/cont?tab=angajator). Acolo poți descărca CV-ul PDF al fiecărui candidat și poți porni conversația direct în chat.',
  },
  {
    question: 'Pot posta și anunțuri personale de pe același cont?',
    answer:
      'Da. Contul de firmă îți deblochează categoria Locuri de muncă și panoul de Angajator, dar poți publica în continuare și anunțuri în celelalte categorii de pe Zoona.',
  },
  {
    question: 'Este obligatoriu să cumpăr promovare?',
    answer:
      'Nu. Jobul tău apare normal în listări și în căutările locale timp de 30 de zile fără niciun cost. Promovarea este complet opțională și se achită o singură dată prin Stripe, în RON (fără TVA).',
  },
];

export default function AngajatoriPage() {
  const faqJsonLd = {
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
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(faqJsonLd).replace(/</g, '\\u003c'),
        }}
      />
      {/* Hero */}
      <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-8 lg:p-10">
        <div className="inline-flex items-center gap-2 rounded-full bg-[var(--primary-soft)] px-3 py-1 text-xs font-semibold text-[var(--primary)]">
          <Briefcase className="h-3.5 w-3.5" />
          <span>Exclusiv pentru firme verificate CUI · România</span>
        </div>

        <h1 className="mt-4 font-heading text-2xl font-extrabold leading-tight tracking-tight text-[var(--text)] sm:text-4xl">
          Angajezi? Publică locuri de muncă gratuit pe Zoona
        </h1>

        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--text-muted)] sm:text-base">
          Anunțuri de angajare dedicate firmelor verificate prin CUI la ANAF. Primești CV-uri PDF
          direct în panoul de angajator și vorbești cu candidații în chat, fără abonamente lunare.
        </p>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <EmployerPrimaryCta
            label="Publică un job gratuit"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1D4ED8] sm:w-auto"
          />
          <Link
            href="/anunturi/locuri-de-munca"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-5 py-3 text-sm font-semibold text-[var(--text)] transition hover:border-[var(--primary)] hover:text-[var(--primary)] sm:w-auto"
          >
            <Users className="h-4 w-4 text-[var(--primary)]" />
            <span>Vezi joburile active</span>
          </Link>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[var(--border)] pt-4 text-xs text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-[var(--success)]" />
            Valabilitate 30 zile gratuit
          </span>
          <span className="inline-flex items-center gap-1.5">
            <FileText className="h-4 w-4 text-[var(--primary)]" />
            Aplicații cu CV PDF
          </span>
          <span className="inline-flex items-center gap-1.5">
            <BadgeCheck className="h-4 w-4 text-[var(--accent)]" />
            Verificare automată ANAF
          </span>
        </div>
      </section>

      {/* De ce Zoona pentru firme */}
      <section className="mt-8 sm:mt-10" aria-labelledby="de-ce-zoona">
        <div className="mb-4">
          <h2
            id="de-ce-zoona"
            className="font-heading text-xl font-extrabold text-[var(--text)] sm:text-2xl"
          >
            De ce Zoona pentru firme
          </h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Simplu, rapid și fără costuri fixe pentru recrutarea locală.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {BENEFITS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${item.iconBg}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-heading text-base font-bold text-[var(--text)]">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-[var(--text-muted)]">
                      {item.description}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Cum funcționează în 3 pași */}
      <section className="mt-8 sm:mt-10" aria-labelledby="cum-functioneaza">
        <div className="mb-4">
          <h2
            id="cum-functioneaza"
            className="font-heading text-xl font-extrabold text-[var(--text)] sm:text-2xl"
          >
            Cum funcționează în 3 pași
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          {STEPS.map((item) => (
            <div
              key={item.step}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
            >
              <div className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#2563EB] font-heading text-xs font-extrabold text-white">
                {item.step}
              </div>
              <h3 className="mt-3 font-heading text-base font-bold text-[var(--text)]">
                {item.title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Transparență prețuri promovare opțională */}
      <section
        className="mt-8 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:mt-10 sm:p-7"
        aria-labelledby="preturi-promovare"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[var(--accent)]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Promovare opțională</span>
            </div>
            <h2
              id="preturi-promovare"
              className="mt-1 font-heading text-xl font-extrabold text-[var(--text)] sm:text-2xl"
            >
              Prețuri transparente pentru categoria Locuri de muncă
            </h2>
          </div>
          <span className="inline-flex w-fit items-center rounded-full bg-[var(--success-bg)] px-3 py-1 text-xs font-bold text-[#047857] dark:text-[var(--success)]">
            Publicare standard: 0 RON
          </span>
        </div>

        <p className="mt-2 text-sm text-[var(--text-muted)]">
          Publicarea standard a joburilor este 100% gratuită (30 zile). Dacă ai nevoie de candidați
          mai repede, poți activa oricând o promovare unică:
        </p>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {JOB_PROMO_PACKAGES.map((pkg) => (
            <div
              key={pkg.name}
              className={`flex flex-col justify-between rounded-2xl border p-4 ${
                pkg.highlight
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                  : 'border-[var(--border)] bg-[var(--surface-muted)]/60'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-heading text-sm font-bold text-[var(--text)]">
                    {pkg.name}
                  </span>
                  {pkg.highlight && (
                    <span className="rounded-full bg-[#FB923C] px-2 py-0.5 text-[10px] font-bold text-[#0B1120]">
                      Popular
                    </span>
                  )}
                </div>
                <p className="mt-2 font-heading text-2xl font-extrabold text-[var(--text)]">
                  {pkg.price}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
                  {pkg.detail}
                </p>
              </div>
            </div>
          ))}
        </div>

        <p className="mt-4 text-xs text-[var(--text-muted)]">
          Plăți securizate prin Stripe · Prețuri finale în RON (fără TVA) · Fără abonament recurent.
        </p>
      </section>

      {/* FAQ */}
      <section className="mt-8 sm:mt-10" aria-labelledby="faq-angajatori">
        <div className="mb-4 flex items-center gap-2">
          <HelpCircle className="h-5 w-5 text-[var(--primary)]" />
          <h2
            id="faq-angajatori"
            className="font-heading text-xl font-extrabold text-[var(--text)] sm:text-2xl"
          >
            Întrebări frecvente
          </h2>
        </div>

        <div className="space-y-3">
          {FAQS.map((faq) => (
            <div
              key={faq.question}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
            >
              <h3 className="font-heading text-sm font-bold text-[var(--text)] sm:text-base">
                {faq.question}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">{faq.answer}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA Final */}
      <section className="mt-8 rounded-3xl border border-[var(--primary)]/25 bg-[var(--primary-soft)] p-5 text-center sm:mt-10 sm:p-8">
        <h2 className="font-heading text-xl font-extrabold text-[var(--text)] sm:text-2xl">
          Gata să primești primele CV-uri?
        </h2>
        <p className="mx-auto mt-2 max-w-xl text-sm text-[var(--text-muted)]">
          Verifici firma prin CUI în câteva secunde și publici primul tău anunț de angajare gratuit.
        </p>
        <div className="mt-5 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <EmployerPrimaryCta
            label="Creează cont de firmă și publică gratuit"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-6 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#1D4ED8] sm:w-auto"
          />
        </div>
      </section>
    </div>
  );
}
