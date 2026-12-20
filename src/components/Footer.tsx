import Image from 'next/image';
import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { CATEGORIES } from '@/lib/categories';

export function Footer() {
  return (
    <footer className="mt-12 border-t border-[var(--border)] bg-[var(--surface)] pb-24 pt-10 md:pb-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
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
              100% gratuită, cu focus pe predare personală „pe zonă”.
            </p>
            <div className="inline-flex items-center gap-2 rounded-full bg-[var(--success-bg)] px-3 py-1 text-xs font-medium text-[#047857]">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--success)]" />
              <span>Fără comisioane ascunse</span>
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
                <Link href="/cont" className="transition hover:text-[var(--primary)]">
                  Contul meu
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="mb-3 font-heading text-sm font-bold text-[var(--text)]">
              Siguranță & predare
            </h3>
            <p className="text-sm leading-relaxed text-[var(--text-muted)]">
              Pe Zoona nu există curier integrat sau plată escrow. Recomandăm predarea personală
              în locuri publice și verificarea produsului pe loc. Dacă vânzătorul oferă trimitere
              prin curier, aceasta se face strict la înțelegere între părți.
            </p>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-center justify-between gap-2 border-t border-[var(--border)] pt-6 text-xs text-[var(--text-subtle)] sm:flex-row">
          <p>© {new Date().getFullYear()} Zoona (zoona.ro). Toate drepturile rezervate.</p>
          <p>Creat pentru piața locală din România · Publicare 100% gratuită</p>
        </div>
      </div>
    </footer>
  );
}
