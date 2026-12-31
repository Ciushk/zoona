import React from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronRight, FileText, Scale } from 'lucide-react';
import { LEGAL_CONFIG, LEGAL_PAGES } from '@/lib/legal';

export interface LegalSectionItem {
  id: string;
  title: string;
}

interface LegalPageLayoutProps {
  title: string;
  currentPath: string;
  subtitle?: string;
  sections?: LegalSectionItem[];
  children: React.ReactNode;
}

export function LegalPageLayout({
  title,
  currentPath,
  subtitle,
  sections = [],
  children,
}: LegalPageLayoutProps) {
  return (
    <div className="mx-auto max-w-6xl px-3 py-6 sm:px-6 sm:py-10">
      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]"
      >
        <Link href="/" className="inline-flex min-h-[44px] items-center py-2 hover:text-[var(--primary)]">
          Acasă
        </Link>
        <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
        <span className="font-medium text-[var(--text)]">{title}</span>
      </nav>

      {/* Header */}
      <header className="mb-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-8">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-[var(--primary-soft)] px-3 py-1 text-xs font-semibold text-[var(--primary)]">
          <Scale className="h-3.5 w-3.5" />
          <span>
            {currentPath === '/cookies'
              ? 'Ultima actualizare: 31 decembrie 2026 · Versiunea 2.2 (v2.2)'
              : currentPath === '/confidentialitate'
              ? 'Ultima actualizare: 31 decembrie 2026 · Versiunea 2.3 (v2.3)'
              : 'Ultima actualizare: ' + LEGAL_CONFIG.lastUpdated + ' · Versiunea ' + LEGAL_CONFIG.version}
          </span>
        </div>
        <h1 className="font-heading text-2xl font-extrabold tracking-tight text-[var(--text)] sm:text-3xl">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--text-muted)] sm:text-base">
            {subtitle}
          </p>
        )}
      </header>

      {/* Mobile collapsible navigation & TOC */}
      <details className="mb-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 lg:hidden">
        <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between py-1 text-sm font-bold text-[var(--text)]">
          <span className="inline-flex items-center gap-2">
            <FileText className="h-4 w-4 text-[var(--primary)]" />
            Cuprins și documente legale
          </span>
          <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
        </summary>
        <div className="mt-3 space-y-4 border-t border-[var(--border)] pt-3">
          {sections.length > 0 && (
            <div>
              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                În această pagină
              </p>
              <ul className="space-y-1 text-sm">
                {sections.map((s) => (
                  <li key={s.id}>
                    <a
                      href={`#${s.id}`}
                      className="flex min-h-[44px] items-center rounded-lg px-2 py-2 text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--primary)]"
                    >
                      {s.title}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div>
            <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
              Documente Zoona
            </p>
            <ul className="space-y-1 text-sm">
              {LEGAL_PAGES.map((p) => {
                const active = p.href === currentPath;
                return (
                  <li key={p.href}>
                    <Link
                      href={p.href}
                      className={`flex min-h-[44px] items-center rounded-lg px-2 py-2 transition ${
                        active
                          ? 'bg-[var(--primary-soft)] font-semibold text-[var(--primary)]'
                          : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]'
                      }`}
                    >
                      {p.shortTitle}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </details>

      {/* Main layout: Sidebar + Content */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[260px_1fr]">
        <aside className="hidden lg:block">
          <div className="sticky top-20 space-y-5">
            {sections.length > 0 && (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                <p className="mb-2.5 text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                  Cuprins
                </p>
                <ul className="space-y-1 text-sm">
                  {sections.map((s) => (
                    <li key={s.id}>
                      <a
                        href={`#${s.id}`}
                        className="flex min-h-[44px] items-center rounded-lg px-2 py-2 text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--primary)]"
                      >
                        {s.title}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <p className="mb-2.5 text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                Documente legale
              </p>
              <ul className="space-y-1 text-sm">
                {LEGAL_PAGES.map((p) => {
                  const active = p.href === currentPath;
                  return (
                    <li key={p.href}>
                      <Link
                        href={p.href}
                        className={`flex min-h-[44px] items-center rounded-lg px-2.5 py-2 transition ${
                          active
                            ? 'bg-[var(--primary-soft)] font-semibold text-[var(--primary)]'
                            : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]'
                        }`}
                      >
                        {p.shortTitle}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </aside>

        <article className="min-w-0 max-w-3xl space-y-8 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 text-sm leading-relaxed text-[var(--text-muted)] shadow-sm sm:p-8 sm:text-[15px] [&_h2]:mb-3 [&_h2]:font-heading [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-[var(--text)] sm:[&_h2]:text-xl [&_h3]:mb-2 [&_h3]:mt-4 [&_h3]:font-heading [&_h3]:text-base [&_h3]:font-bold [&_h3]:text-[var(--text)] [&_li]:leading-relaxed [&_p+p]:mt-3 [&_section]:scroll-mt-24 [&_strong]:font-semibold [&_strong]:text-[var(--text)] [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5">
          {children}
        </article>
      </div>
    </div>
  );
}
