import Link from 'next/link';
import { Compass, Home, Search } from 'lucide-react';
import { CATEGORIES } from '@/lib/categories';

export default function NotFound() {
  const popularCategories = CATEGORIES.slice(0, 6);

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:py-16">
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center shadow-sm sm:p-10">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)]">
          <Compass className="h-7 w-7" />
        </span>

        <h1 className="mt-4 font-heading text-2xl font-extrabold tracking-tight text-[var(--text)] sm:text-3xl">
          Pagina nu a fost găsită
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[var(--text-muted)]">
          Linkul accesat nu mai există sau a fost mutat. Poți căuta rapid un anunț sau explora
          categoriile de mai jos.
        </p>

        <form action="/anunturi" method="GET" className="mx-auto mt-6 flex max-w-md items-center gap-2">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              name="q"
              aria-label="Caută anunțuri pe Zoona"
              placeholder="Ce cauți? (ex. iPhone, apartament, bicicletă)"
              className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] pl-10 pr-3.5 text-base text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
            />
          </div>
          <button
            type="submit"
            className="inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-xl bg-[#2563EB] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[#1D4ED8]"
          >
            Caută
          </button>
        </form>

        <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link
            href="/anunturi"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-6 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#1D4ED8] sm:w-auto"
          >
            <Search className="h-4 w-4" />
            <span>Vezi toate anunțurile</span>
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-6 py-2.5 text-sm font-semibold text-[var(--text)] transition hover:border-[var(--primary)] hover:text-[var(--primary)] sm:w-auto"
          >
            <Home className="h-4 w-4" />
            <span>Înapoi acasă</span>
          </Link>
        </div>

        <div className="mt-8 border-t border-[var(--border)] pt-6">
          <p className="mb-3 text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
            Categorii populare
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {popularCategories.map((cat) => (
              <Link
                key={cat.id}
                href={`/anunturi/${cat.slug}`}
                className="inline-flex min-h-[44px] items-center rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2 text-xs font-semibold text-[var(--text)] transition hover:border-[var(--primary)] hover:text-[var(--primary)]"
              >
                {cat.name}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
