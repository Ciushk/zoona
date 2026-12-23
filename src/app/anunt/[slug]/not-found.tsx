import Link from 'next/link';
import { SearchX } from 'lucide-react';

export default function ListingNotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--surface-muted)] text-[var(--text-subtle)]">
        <SearchX className="h-7 w-7" />
      </div>
      <h1 className="mt-4 font-heading text-2xl font-extrabold text-[var(--text)]">
        Anunțul nu mai este disponibil
      </h1>
      <p className="mt-2 text-sm text-[var(--text-muted)]">
        Acest anunț a fost șters, a expirat sau linkul accesat nu este valid.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link
          href="/anunturi"
          className="rounded-xl bg-[var(--primary)] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[var(--primary-hover)]"
        >
          Vezi toate anunțurile
        </Link>
        <Link
          href="/"
          className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-5 py-2.5 text-sm font-semibold text-[var(--text)] transition hover:border-[var(--primary)]"
        >
          Înapoi acasă
        </Link>
      </div>
    </div>
  );
}
