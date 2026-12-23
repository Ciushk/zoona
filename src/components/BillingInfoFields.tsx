'use client';

import React from 'react';
import { Building2, User } from 'lucide-react';

export interface BillingInfo {
  customerType: 'individual' | 'company';
  fullName: string;
  companyName: string;
  cui: string;
  address: string;
}

export function createInitialBillingInfo(defaults?: {
  fullName?: string;
  companyName?: string;
  cui?: string;
  address?: string;
  isBusiness?: boolean;
}): BillingInfo {
  return {
    customerType: defaults?.isBusiness ? 'company' : 'individual',
    fullName: defaults?.fullName?.trim() || '',
    companyName: defaults?.companyName?.trim() || '',
    cui: defaults?.cui?.trim() || '',
    address: defaults?.address?.trim() || '',
  };
}

export function validateBillingInfo(billing: BillingInfo): string | null {
  const address = billing.address.trim();
  if (billing.customerType === 'company') {
    if (billing.companyName.trim().length < 2) {
      return 'Introdu denumirea firmei pentru facturarea RO e-Factura.';
    }
    const cleanCui = billing.cui.replace(/\s+/g, '').toUpperCase();
    if (!/^(RO)?\d{2,10}$/.test(cleanCui)) {
      return 'Introdu un CUI / CIF valid (ex. RO12345678 sau 12345678).';
    }
    if (address.length < 5) {
      return 'Introdu adresa sediului social pentru facturarea RO e-Factura.';
    }
    return null;
  }

  if (billing.fullName.trim().length < 2) {
    return 'Introdu numele complet pentru emiterea facturii.';
  }
  if (address.length < 5) {
    return 'Introdu adresa de facturare (localitate, județ / stradă).';
  }
  return null;
}

export function getOug34WaiverText(tier: string): string {
  if (tier === 'bump') {
    return 'solicit executarea imediată a reactualizării (Bump) și confirm că, odată cu prestarea completă a serviciului digital, îmi pierd dreptul de retragere de 14 zile conform OUG 34/2014 art. 16 lit. a).';
  }
  return 'solicit activarea imediată a pachetului de promovare și confirm că înțeleg că, în cazul exercitării dreptului de retragere în termen de 14 zile (OUG 34/2014 art. 14 alin. 3 și art. 16 lit. a)), datorez plata proporțională pentru zilele deja prestate până la momentul notificării (iar dacă serviciul este prestat integral, dreptul de retragere se pierde).';
}

interface BillingInfoFieldsProps {
  value: BillingInfo;
  onChange: (next: BillingInfo) => void;
  error?: string | null;
}

export function BillingInfoFields({ value, onChange, error }: BillingInfoFieldsProps) {
  return (
    <div
      className={`space-y-3 rounded-2xl border bg-[var(--surface)] p-3.5 ${
        error ? 'border-red-500 ring-2 ring-red-500/20' : 'border-[var(--border)]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold text-[var(--text)]">Date de facturare (RO e-Factura)</p>
          <p className="text-[11px] text-[var(--text-muted)]">
            Necesare pentru emiterea facturii fiscale de către PIXEL WEBAPP S.R.L.
          </p>
        </div>
        <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-0.5">
          <button
            type="button"
            onClick={() => onChange({ ...value, customerType: 'individual' })}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
              value.customerType === 'individual'
                ? 'bg-[var(--surface)] text-[var(--primary)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <User className="h-3.5 w-3.5" />
            Persoană fizică
          </button>
          <button
            type="button"
            onClick={() => onChange({ ...value, customerType: 'company' })}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
              value.customerType === 'company'
                ? 'bg-[var(--surface)] text-[var(--primary)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            Firmă (PJ)
          </button>
        </div>
      </div>

      {value.customerType === 'individual' ? (
        <div className="grid gap-2.5 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
              Nume și prenume *
            </label>
            <input
              type="text"
              value={value.fullName}
              onChange={(e) => onChange({ ...value, fullName: e.target.value })}
              placeholder="Ex: Popescu Andrei"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-xs text-[var(--text)] outline-none focus:border-[var(--primary)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
              Adresă (localitate, județ, stradă) *
            </label>
            <input
              type="text"
              value={value.address}
              onChange={(e) => onChange({ ...value, address: e.target.value })}
              placeholder="Ex: Str. Exemplu nr. 10, București"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-xs text-[var(--text)] outline-none focus:border-[var(--primary)]"
            />
          </div>
        </div>
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
              Denumire firmă *
            </label>
            <input
              type="text"
              value={value.companyName}
              onChange={(e) => onChange({ ...value, companyName: e.target.value })}
              placeholder="Ex: Exemplu Services S.R.L."
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-xs text-[var(--text)] outline-none focus:border-[var(--primary)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
              CUI / CIF *
            </label>
            <input
              type="text"
              value={value.cui}
              onChange={(e) => onChange({ ...value, cui: e.target.value })}
              placeholder="Ex: 12345678 sau RO12345678"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-xs text-[var(--text)] outline-none focus:border-[var(--primary)]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
              Adresă sediu social *
            </label>
            <input
              type="text"
              value={value.address}
              onChange={(e) => onChange({ ...value, address: e.target.value })}
              placeholder="Ex: Str. Exemplu nr. 10, Cluj-Napoca, jud. Cluj"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-xs text-[var(--text)] outline-none focus:border-[var(--primary)]"
            />
          </div>
        </div>
      )}

      {error && <p className="text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}
