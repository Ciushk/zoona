'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, Briefcase, LayoutDashboard } from 'lucide-react';
import { useMarketplace } from './MarketplaceProvider';

interface EmployerPrimaryCtaProps {
  label: string;
  className?: string;
  secondaryClassName?: string;
}

export function EmployerPrimaryCta({
  label,
  className,
  secondaryClassName,
}: EmployerPrimaryCtaProps) {
  const { ready, currentUser } = useMarketplace();
  const isBusinessUser = ready && currentUser?.accountType === 'business';

  if (isBusinessUser) {
    return (
      <>
        <Link href="/cont?tab=angajator" className={className}>
          <LayoutDashboard className="h-4 w-4 shrink-0" />
          <span>Gestionează joburile tale</span>
        </Link>
        <Link
          href="/publica?categorie=locuri-de-munca"
          className={
            secondaryClassName ||
            'inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--primary)] bg-[var(--surface)] px-5 py-3 text-sm font-bold text-[var(--primary)] transition hover:bg-[var(--primary-soft)] sm:w-auto'
          }
        >
          <Briefcase className="h-4 w-4 shrink-0" />
          <span>Publică un job gratuit</span>
        </Link>
      </>
    );
  }

  return (
    <Link href="/publica?categorie=locuri-de-munca" className={className}>
      <span>{label}</span>
      <ArrowRight className="h-4 w-4 shrink-0" />
    </Link>
  );
}
