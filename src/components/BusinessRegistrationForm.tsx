'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Loader2,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { auth } from '@/lib/firebase';
import type { BusinessProfile } from '@/lib/types';

interface LookupResponse {
  found: boolean;
  cui: string;
  companyName?: string;
  regCom?: string;
  address?: string;
  county?: string;
  vatPayer?: boolean;
  isInactive?: boolean;
  isDeregistered?: boolean;
  status?: 'active' | 'inactive' | 'deregistered';
  fallbackManual?: boolean;
  rejected?: boolean;
  message?: string;
}

interface BusinessRegistrationFormProps {
  initialPhone?: string;
  onSuccess: (payload: { businessProfile: BusinessProfile; phone: string }) => void;
  onCancel?: () => void;
  submitLabel?: string;
}

export function BusinessRegistrationForm({
  initialPhone = '',
  onSuccess,
  onCancel,
  submitLabel = 'Salvează contul de firmă',
}: BusinessRegistrationFormProps) {
  const [cuiInput, setCuiInput] = useState('');
  const [checking, setChecking] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [manualMode, setManualMode] = useState(false);
  const [lookupDone, setLookupDone] = useState(false);

  const [normalizedCui, setNormalizedCui] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [regCom, setRegCom] = useState('');
  const [address, setAddress] = useState('');
  const [county, setCounty] = useState('');
  const [vatPayer, setVatPayer] = useState(false);

  const [phone, setPhone] = useState(initialPhone);
  const [website, setWebsite] = useState('');
  const [description, setDescription] = useState('');
  const [schedule, setSchedule] = useState('');
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleLookup = async () => {
    setLookupError(null);
    setSubmitError(null);
    setLookupDone(false);
    setManualMode(false);

    const cleaned = cuiInput.trim();
    if (!cleaned) {
      setLookupError('Introdu CUI-ul firmei (ex. 12345678 sau RO12345678).');
      return;
    }

    setChecking(true);
    try {
      const res = await fetch('/api/company/lookup-cui', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cui: cleaned }),
      });
      const data = (await res.json()) as LookupResponse;

      if (res.status === 422 || data.rejected || data.isInactive || data.isDeregistered) {
        setLookupError(
          data.message ||
            'Această firmă apare inactivă sau radiată în registrul ANAF și nu poate crea cont de firmă.'
        );
        return;
      }

      if (data.found) {
        setNormalizedCui(data.cui);
        setCompanyName(data.companyName || '');
        setRegCom(data.regCom || '');
        setAddress(data.address || '');
        setCounty(data.county || '');
        setVatPayer(Boolean(data.vatPayer));
        setLookupDone(true);
        setManualMode(false);
        return;
      }

      if (data.fallbackManual) {
        setNormalizedCui(data.cui || cleaned.replace(/^RO/i, '').replace(/\D/g, ''));
        setManualMode(true);
        setLookupDone(true);
        setLookupError(
          data.message ||
            'Serviciul ANAF nu răspunde momentan. Poți completa datele manual — contul va intra în verificare.'
        );
        return;
      }

      setLookupError(data.message || 'Nu am putut verifica CUI-ul la ANAF.');
    } catch {
      setNormalizedCui(cleaned.replace(/^RO/i, '').replace(/\D/g, ''));
      setManualMode(true);
      setLookupDone(true);
      setLookupError(
        'Serviciul ANAF nu răspunde momentan. Poți completa datele manual — contul va intra în verificare.'
      );
    } finally {
      setChecking(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!lookupDone) {
      setSubmitError('Verifică mai întâi CUI-ul la ANAF.');
      return;
    }
    if (!companyName.trim() || !address.trim()) {
      setSubmitError('Denumirea firmei și adresa sediului sunt obligatorii.');
      return;
    }
    if (!phone.trim() || phone.replace(/\D/g, '').length < 9) {
      setSubmitError('Introdu un număr de telefon de contact valid.');
      return;
    }

    const token = await auth?.currentUser?.getIdToken().catch(() => null);
    if (!token) {
      setSubmitError('Trebuie să fii autentificat pentru a salva profilul de firmă.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/account/business-profile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          mode: 'register',
          cui: normalizedCui || cuiInput,
          companyName: companyName.trim(),
          regCom: regCom.trim(),
          address: address.trim(),
          county: county.trim(),
          vatPayer,
          phone: phone.trim(),
          website: website.trim(),
          description: description.trim(),
          schedule: schedule.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        businessProfile?: BusinessProfile;
      };
      if (!res.ok || !data.ok || !data.businessProfile) {
        setSubmitError(data.error || 'Nu am putut salva profilul de firmă.');
        return;
      }

      onSuccess({ businessProfile: data.businessProfile, phone: phone.trim() });
    } catch {
      setSubmitError('Eroare de rețea. Încearcă din nou.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label
          htmlFor="biz-cui-input"
          className="mb-1 block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]"
        >
          Cod Unic de Înregistrare (CUI) *
        </label>
        <div className="flex gap-2">
          <input
            id="biz-cui-input"
            type="text"
            value={cuiInput}
            onChange={(e) => setCuiInput(e.target.value)}
            placeholder="ex. 12345678 sau RO12345678"
            className="min-h-[44px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-sm font-medium text-[var(--text)] focus:border-[var(--primary)] focus:bg-[var(--surface)] focus:outline-none"
          />
          <button
            type="button"
            id="biz-anaf-lookup-btn"
            onClick={handleLookup}
            disabled={checking}
            className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3.5 text-xs font-bold text-white transition hover:bg-[var(--primary-hover)] disabled:opacity-60"
          >
            {checking ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Search className="h-4 w-4" />
            )}
            <span>Verifică la ANAF</span>
          </button>
        </div>
      </div>

      {lookupError && (
        <div
          className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium ${
            manualMode
              ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200'
              : 'border-[var(--danger)]/30 bg-[var(--danger-bg)] text-[var(--danger)]'
          }`}
        >
          {manualMode ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{lookupError}</span>
        </div>
      )}

      {lookupDone && !manualMode && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-900 dark:bg-emerald-950/40">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Date preluate oficial din ANAF (CUI {normalizedCui})</span>
          </div>
          <div className="mt-2 space-y-1 text-xs text-[var(--text)]">
            <p className="font-bold">{companyName}</p>
            {regCom && <p className="text-[var(--text-muted)]">Nr. Reg. Com: {regCom}</p>}
            <p className="text-[var(--text-muted)]">{address}</p>
            <p className="font-semibold text-[var(--text-subtle)]">
              Plătitor TVA: {vatPayer ? 'Da (RO)' : 'Nu (neplătitor TVA)'}
            </p>
          </div>
        </div>
      )}

      {lookupDone && manualMode && (
        <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text)]">
              Denumire firmă *
            </label>
            <input
              type="text"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="ex. SC Exemplu SRL"
              className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text)]">
              Adresa sediului social *
            </label>
            <input
              type="text"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Localitate, stradă, nr., județ"
              className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text)]"
            />
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              value={regCom}
              onChange={(e) => setRegCom(e.target.value)}
              placeholder="Nr. Reg. Com (opțional)"
              className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text)]"
            />
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text)]">
              <input
                type="checkbox"
                checked={vatPayer}
                onChange={(e) => setVatPayer(e.target.checked)}
                className="h-4 w-4 accent-[var(--primary)]"
              />
              <span>Plătitor de TVA</span>
            </label>
          </div>
        </div>
      )}

      {lookupDone && (
        <div className="space-y-3 border-t border-[var(--border)] pt-3">
          <div>
            <label
              htmlFor="biz-phone-input"
              className="mb-1 block text-xs font-semibold text-[var(--text)]"
            >
              Telefon de contact firmă *
            </label>
            <input
              id="biz-phone-input"
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="07xx xxx xxx"
              className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-sm text-[var(--text)] focus:border-[var(--primary)] focus:bg-[var(--surface)] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text)]">
                Website (opțional)
              </label>
              <input
                type="url"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="https://firma-ta.ro"
                className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-sm text-[var(--text)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text)]">
                Program (opțional)
              </label>
              <input
                type="text"
                value={schedule}
                onChange={(e) => setSchedule(e.target.value)}
                placeholder="L–V: 09:00–18:00"
                className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-sm text-[var(--text)]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text)]">
              Descriere scurtă activitate (opțional)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Cu ce se ocupă firma ta, garanție, modalități de predare..."
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--text)]"
            />
          </div>
        </div>
      )}

      {submitError && (
        <div className="flex items-center gap-2 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3 py-2 text-xs font-medium text-[var(--danger)]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      <div className="flex items-center justify-end gap-2 pt-1">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] rounded-xl border border-[var(--border)] px-4 text-xs font-bold text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)]"
          >
            Anulează
          </button>
        )}
        <button
          type="submit"
          disabled={!lookupDone || saving}
          className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-sm font-bold text-white transition hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Building2 className="h-4 w-4" />
          )}
          <span>{saving ? 'Se salvează...' : submitLabel}</span>
        </button>
      </div>
    </form>
  );
}
