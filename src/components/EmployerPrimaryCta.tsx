'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useMarketplace } from './MarketplaceProvider';

interface EmployerPrimaryCtaProps {
  label: string;
  className?: string;
}

export function EmployerPrimaryCta({ label, className }: EmployerPrimaryCtaProps) {
  const { ready, currentUser } = useMarketplace();
  const isBusinessUser = ready && currentUser?.accountType === 'business';
  const href = isBusinessUser ? '/cont?tab=angajator' : '/publica?categorie=locuri-de-munca';

  return (
    <Link href={href} className={className}>
      <span>{label}</span>
      <ArrowRight className="h-4 w-4 shrink-0" />
    </Link>
  );
}
