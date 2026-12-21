'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Building2,
  Camera,
  CheckCircle2,
  ExternalLink,
  Loader2,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { auth } from '@/lib/firebase';
import { uploadCompressedImage } from '@/lib/imageUpload';
import type { BusinessProfile } from '@/lib/types';
import { BusinessRegistrationForm } from './BusinessRegistrationForm';
import { useMarketplace } from './MarketplaceProvider';

export function BusinessAccountTab() {
  const { currentUser, updateUserProfile, showToast } = useMarketplace();
  const bp = currentUser?.businessProfile;

  const [phone, setPhone] = useState(bp?.phone || currentUser?.phone || '');
  const [website, setWebsite] = useState(bp?.website || '');
  const [schedule, setSchedule] = useState(bp?.schedule || '');
  const [description, setDescription] = useState(bp?.description || '');
  const [logoUrl, setLogoUrl] = useState(bp?.logoUrl || '');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reRegistering, setReRegistering] = useState(false);

  if (!currentUser || !bp) return null;

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingLogo(true);
    try {
      const uploaded = await uploadCompressedImage(file, { kind: 'avatar' });
      setLogoUrl(uploaded.fullUrl);
      showToast('Logo optimizat! Apasă „Salvează datele firmei” pentru a confirma.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Nu am putut încărca logo-ul.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = await auth?.currentUser?.getIdToken().catch(() => null);
    if (!token) {
      showToast('Sesiunea a expirat. Autentifică-te din nou.');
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
          mode: 'update_details',
          phone: phone.trim(),
          website: website.trim(),
          schedule: schedule.trim(),
          description: description.trim(),
          logoUrl: logoUrl.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        businessProfile?: BusinessProfile;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.businessProfile) {
        showToast(data.error || 'Nu am putut salva datele firmei.');
        return;
      }

      await updateUserProfile({
        phone: phone.trim() || currentUser.phone,
        businessProfile: data.businessProfile,
      });
      showToast('Datele firmei au fost salvate!');
    } catch {
      showToast('Eroare de rețea la salvarea datelor.');
    } finally {
      setSaving(false);
    }
  };

  if (reRegistering) {
    return (
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-heading text-base font-bold text-[var(--text)]">
            Actualizare / retrimitere CUI firmă
          </h3>
          <button
            type="button"
            onClick={() => setReRegistering(false)}
            className="text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--primary)]"
          >
            Anulează
          </button>
        </div>
        <BusinessRegistrationForm
          initialPhone={phone}
          onSuccess={async ({ businessProfile, phone: nextPhone }) => {
            await updateUserProfile({
              accountType: 'business',
              onboardingCompleted: true,
              phone: nextPhone,
              businessProfile,
            });
            setReRegistering(false);
            showToast('Datele firmei au fost retrimise spre verificare.');
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Status banner */}
      <div
        className={`rounded-2xl border p-4 ${
          bp.verificationStatus === 'verified'
            ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/40'
            : bp.verificationStatus === 'rejected'
            ? 'border-rose-200 bg-rose-50/70 dark:border-rose-900 dark:bg-rose-950/40'
            : 'border-amber-200 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/40'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {bp.verificationStatus === 'verified' ? (
              <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            ) : bp.verificationStatus === 'rejected' ? (
              <ShieldAlert className="h-5 w-5 text-rose-600 dark:text-rose-400" />
            ) : (
              <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            )}
            <div>
              <p className="text-sm font-bold text-[var(--text)]">
                {bp.verificationStatus === 'verified'
                  ? 'Firmă verificată ✓'
                  : bp.verificationStatus === 'rejected'
                  ? 'Verificare respinsă'
                  : 'În curs de verificare'}
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                {bp.verificationStatus === 'verified'
                  ? 'Anunțurile tale se publică instant și afișează badge-ul Firmă verificată.'
                  : bp.verificationStatus === 'rejected'
                  ? bp.rejectionReason || 'Datele nu au putut fi validate.'
                  : 'Echipa Zoona verifică datele firmei (de obicei sub câteva ore).'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {bp.verificationStatus === 'rejected' && (
              <button
                type="button"
                onClick={() => setReRegistering(true)}
                className="rounded-xl bg-[var(--primary)] px-3 py-1.5 text-xs font-bold text-white"
              >
                Corectează datele
              </button>
            )}
            <Link
              href={`/vanzator/${currentUser.id}`}
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold text-[var(--primary)] hover:border-[var(--primary)]"
            >
              <span>Pagina publică</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {/* Official ANAF details + editable fields */}
      <form
        onSubmit={handleSaveDetails}
        className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"
      >
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-subtle)]">
            Date oficiale firmă (ANAF)
          </p>
          <p className="mt-1 text-sm font-extrabold text-[var(--text)]">{bp.companyName}</p>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            CUI: <strong>{bp.vatPayer ? `RO${bp.cui}` : bp.cui}</strong>
            {bp.regCom ? ` · Nr. Reg. Com: ${bp.regCom}` : ''}
          </p>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">{bp.address}</p>
          <p className="mt-0.5 text-[11px] text-[var(--text-subtle)]">
            Statut TVA: {bp.vatPayer ? 'Plătitor de TVA' : 'Neplătitor de TVA'}
          </p>
        </div>

        {/* Logo upload */}
        <div className="flex items-center gap-4">
          {logoUrl ? (
            <img
              src={logoUrl}
              alt={bp.companyName}
              className="h-16 w-16 rounded-2xl border border-[var(--border)] object-cover"
            />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)]">
              <Building2 className="h-7 w-7" />
            </div>
          )}
          <div>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2 text-xs font-bold text-[var(--text)] hover:border-[var(--primary)]">
              {uploadingLogo ? (
                <Loader2 className="h-4 w-4 animate-spin text-[var(--primary)]" />
              ) : (
                <Camera className="h-4 w-4 text-[var(--primary)]" />
              )}
              <span>{uploadingLogo ? 'Se încarcă...' : 'Încarcă logo firmă'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleLogoUpload}
                className="hidden"
              />
            </label>
            <p className="mt-1 text-[11px] text-[var(--text-subtle)]">
              Se comprimă automat în format WebP.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text)]">
              Telefon contact firmă *
            </label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-sm text-[var(--text)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text)]">
              Website
            </label>
            <input
              type="url"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="https://firma-ta.ro"
              className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-sm text-[var(--text)]"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--text)]">
            Program de lucru
          </label>
          <input
            type="text"
            value={schedule}
            onChange={(e) => setSchedule(e.target.value)}
            placeholder="Luni – Vineri: 09:00 – 18:00"
            className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-sm text-[var(--text)]"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--text)]">
            Descriere firmă
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Prezintă activitatea firmei tale, condițiile de garanție sau ridicare..."
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--text)]"
          />
        </div>

        <button
          type="submit"
          disabled={saving || uploadingLogo}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-5 text-sm font-bold text-white transition hover:bg-[var(--primary-hover)] disabled:opacity-60"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <CheckCircle2 className="h-4 w-4" />
          )}
          <span>{saving ? 'Se salvează...' : 'Salvează datele firmei'}</span>
        </button>
      </form>
    </div>
  );
}
