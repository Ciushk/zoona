'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ExternalLink, ShieldCheck } from 'lucide-react';
import { CATEGORIES } from '@/lib/categories';
import { LEGAL_CONFIG, LEGAL_PAGES } from '@/lib/legal';
import { OpenCookieSettingsButton } from './OpenCookieSettingsButton';

export function Footer() {
  const pathname = usePathname();
  const year = new Date().getFullYear();

  if (pathname?.startsWith('/mesaje')) {
    return null;
  }

  return (
    <footer className="mt-12 border-t border-[var(--border)] bg-[var(--surface)] pb-24 pt-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3">
            <Link href="/" className="inline-flex items-center" aria-label="Zoona — Acasă">
              <Image
                src="/logo/zoona-logo-horizontal.png"
                alt="Zoona"
                width={140}
                height={36}
                priority
                className="block h-7 w-auto object-contain sm:h-9 dark:hidden"
              />
              <Image
                src="/logo/zoona-logo-horizontal-dark.png"
                alt="Zoona"
                width={140}
                height={36}
                priority
                className="hidden h-7 w-auto object-contain sm:h-9 dark:block"
              />
            </Link>
            <p className="text-sm leading-relaxed text-[var(--text-muted)]">
              Marketplace-ul local rapid și curat pentru România. Publicarea anunțurilor este
              100% gratuită, cu focus pe predare personală pe Zoona.
            </p>
            <div className="inline-flex items-center gap-2 rounded-full bg-[var(--success-bg)] px-3 py-1 text-xs font-medium text-[#047857] dark:text-[var(--success)]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#047857] dark:text-[var(--success)]" />
              <span>Fără curier integrat · Fără comisioane</span>
            </div>
          </div>

          <div>
            <h3 className="mb-3 font-heading text-sm font-bold text-[var(--text)]">
              Categorii populare
            </h3>
            <ul className="space-y-2 text-sm text-[var(--text-muted)]">
              {CATEGORIES.slice(0, 6).map((cat) => (
                <li key={cat.id}>
                  <Link
                    href={`/anunturi/${cat.slug}`}
                    className="transition hover:text-[var(--primary)]"
                  >
                    {cat.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="mb-3 font-heading text-sm font-bold text-[var(--text)]">
              Zoona pe scurt
            </h3>
            <ul className="space-y-2 text-sm text-[var(--text-muted)]">
              <li>
                <Link href="/publica" className="transition hover:text-[var(--primary)]">
                  Publică anunț gratuit
                </Link>
              </li>
              <li>
                <Link href="/anunturi" className="transition hover:text-[var(--primary)]">
                  Caută anunțuri aproape de tine
                </Link>
              </li>
              <li>
                <Link href="/favorite" className="transition hover:text-[var(--primary)]">
                  Favorite și căutări salvate
                </Link>
              </li>
              <li>
                <Link href="/angajatori" className="transition hover:text-[var(--primary)]">
                  Pentru angajatori
                </Link>
              </li>
              <li>
                <Link href="/cont" className="transition hover:text-[var(--primary)]">
                  Contul meu
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="mb-3 font-heading text-sm font-bold text-[var(--text)]">
              Legal & Siguranță
            </h3>
            <ul className="space-y-2 text-sm text-[var(--text-muted)]">
              {LEGAL_PAGES.map((page) => (
                <li key={page.href}>
                  <Link href={page.href} className="transition hover:text-[var(--primary)]">
                    {page.shortTitle}
                  </Link>
                </li>
              ))}
              <li>
                <OpenCookieSettingsButton
                  label="Preferințe cookies"
                  className="inline-flex min-h-[44px] items-center gap-1.5 py-2 text-left text-sm font-medium text-[var(--primary)] transition hover:underline"
                />
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-4 border-t border-[var(--border)] pt-6 text-xs text-[var(--text-muted)] lg:flex-row lg:items-center">
          <p className="leading-relaxed">
            © {year} {LEGAL_CONFIG.brandName} ({LEGAL_CONFIG.domain}) — operat de{' '}
            {LEGAL_CONFIG.companyName}, CUI {LEGAL_CONFIG.cui}, Nr. ORC {LEGAL_CONFIG.regCom},{' '}
            {LEGAL_CONFIG.address.replace(', România', '')}. {LEGAL_CONFIG.vatStatus}.
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href={LEGAL_CONFIG.anpcSalPortalUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="ANPC — Soluționarea Alternativă a Litigiilor (SAL)"
              className="inline-block overflow-hidden rounded-md border border-[var(--border)] transition hover:opacity-90"
            >
              <Image
                src="/legal/anpc-sal.svg"
                alt="ANPC — Soluționarea Alternativă a Litigiilor (SAL)"
                width={250}
                height={50}
                className="block h-[50px] w-[250px]"
              />
            </a>
            <a
              href={LEGAL_CONFIG.anpcSalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--text)] transition hover:border-[var(--primary)] hover:text-[var(--primary)]"
            >
              <span>Ce este SAL?</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
