'use client';

import React, { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, Flag, Mail } from 'lucide-react';
import { LEGAL_CONFIG } from '@/lib/legal';

const REPORT_REASONS = [
  'Produs interzis / ilegal',
  'Tentativă de fraudă / phishing',
  'Produs contrafăcut / drepturi de autor',
  'Conținut ofensator / date personale expuse',
  'Incitare la ură / discriminare / violență',
  'Abuz asupra minorilor',
  'Animale interzise / trafic ilegal de animale',
  'Oferte de muncă discriminatorii sau ilegale',
  'Anunț duplicat / spam',
  'Alt motiv',
];

export function DsaReportForm() {
  const searchParams = useSearchParams();
  const initialTarget = searchParams.get('url') || searchParams.get('anunt') || '';

  const [target, setTarget] = useState(initialTarget);
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [reporterName, setReporterName] = useState('');
  const [email, setEmail] = useState('');
  const [goodFaith, setGoodFaith] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [fallbackMailto, setFallbackMailto] = useState<string | null>(null);

  const isChildAbuse = reason.toLowerCase().includes('abuz asupra minorilor');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedTarget = target.trim();
    const trimmedDetails = details.trim();
    const trimmedName = reporterName.trim();
    const trimmedEmail = email.trim();

    if (!trimmedTarget) {
      setError('Te rugăm să introduci linkul sau ID-ul anunțului raportat.');
      return;
    }
    if (!reason) {
      setError('Te rugăm să selectezi motivul raportării.');
      return;
    }
    if (trimmedDetails.length < 20) {
      setError('Te rugăm să oferi o explicație detaliată (minim 20 de caractere).');
      return;
    }
    if (!isChildAbuse && trimmedName.length < 2) {
      setError(
        'Te rugăm să introduci numele sau denumirea (obligatoriu conform art. 16 alin. 2 lit. c DSA).'
      );
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Te rugăm să introduci o adresă de email validă.');
      return;
    }
    if (!goodFaith) {
      setError('Confirmă declarația de bună-credință conform art. 16 alin. 2 lit. d DSA.');
      return;
    }

    const fallbackRefId = `DSA-${Date.now().toString(36).toUpperCase()}`;
    const mailtoHref = `mailto:${LEGAL_CONFIG.dsaEmail}?subject=${encodeURIComponent(
      `[Raportare DSA ${fallbackRefId}] ${reason}`
    )}&body=${encodeURIComponent(
      `Referință: ${fallbackRefId}\nAnunț/Link: ${trimmedTarget}\nMotiv: ${reason}\nNume / Denumire: ${trimmedName || 'Anonim'}\nEmail contact: ${trimmedEmail}\n\nDetalii:\n${trimmedDetails}`
    )}`;

    setSubmitting(true);
    try {
      const res = await fetch('/api/reports/dsa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target: trimmedTarget,
          reason,
          details: trimmedDetails,
          reporterName: trimmedName,
          reporterEmail: trimmedEmail,
          goodFaithConfirmed: true,
          source: 'dsa_form',
        }),
      });
      const data = (await res.json()) as { ok?: boolean; id?: string; error?: string };
      if (!res.ok || !data.ok || !data.id) {
        setError(data.error || 'Nu am putut înregistra raportarea.');
        return;
      }
      setFallbackMailto(null);
      setSubmittedRef(data.id);
    } catch {
      setFallbackMailto(mailtoHref);
      setSubmittedRef(fallbackRefId);
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedRef) {
    return (
      <div className="mt-4 rounded-2xl border border-[var(--success)]/30 bg-[var(--success-bg)]/60 p-5">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[var(--success)]" />
          <div className="space-y-2 text-sm">
            <h3 className="!mt-0 text-base font-bold text-[var(--text)]">
              Sesizarea ta a fost înregistrată
            </h3>
            <p className="text-[var(--text)]">
              Număr de referință: <strong className="font-mono">{submittedRef}</strong>
            </p>
            <p className="text-[var(--text-muted)]">
              Echipa Zoona analizează notificările primite în cel mai scurt timp și va transmite
              confirmarea/decizia la adresa <strong>{email}</strong>.
            </p>
            {fallbackMailto && (
              <div className="pt-1">
                <p className="mb-2 text-xs text-[var(--text-muted)]">
                  Poți trimite o copie a sesizării direct și către punctul unic de contact DSA:
                </p>
                <a
                  href={fallbackMailto}
                  className="inline-flex items-center gap-2 rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-bold text-white transition hover:bg-[var(--primary-hover)]"
                >
                  <Mail className="h-3.5 w-3.5" />
                  Trimite și pe email ({LEGAL_CONFIG.dsaEmail})
                </a>
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                setSubmittedRef(null);
                setTarget('');
                setReason('');
                setDetails('');
                setGoodFaith(false);
              }}
              className="mt-2 block text-xs font-semibold text-[var(--primary)] hover:underline"
            >
              Trimite o altă sesizare
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-4">
      {error && (
        <div className="rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--danger)]">
          {error}
        </div>
      )}

      <div>
        <label
          htmlFor="dsa-target"
          className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]"
        >
          Link sau ID anunț raportat *
        </label>
        <input
          id="dsa-target"
          type="text"
          required
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          placeholder="ex. https://zoona.ro/anunt/... sau lst-..."
          className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 text-base text-[var(--text)]"
        />
      </div>

      <div>
        <label
          htmlFor="dsa-reason"
          className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]"
        >
          Motiv raportare *
        </label>
        <select
          id="dsa-reason"
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-base text-[var(--text)]"
        >
          <option value="">Alege motivul...</option>
          {REPORT_REASONS.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor="dsa-details"
          className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]"
        >
          Explicație detaliată * (minim 20 caractere)
        </label>
        <textarea
          id="dsa-details"
          required
          minLength={20}
          rows={4}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          placeholder="Descrie concret de ce consideri că anunțul sau conținutul este ilegal ori încalcă regulile Zoona..."
          className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3.5 text-base text-[var(--text)]"
        />
        <p className="mt-1 text-right text-xs text-[var(--text-muted)]">
          {details.trim().length} / 20+ caractere
        </p>
      </div>

      <div>
        <label
          htmlFor="dsa-name"
          className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]"
        >
          Nume / Denumire {isChildAbuse ? '(opțional pentru această categorie)' : '*'}
        </label>
        <input
          id="dsa-name"
          type="text"
          required={!isChildAbuse}
          value={reporterName}
          onChange={(e) => setReporterName(e.target.value)}
          placeholder="Numele tău complet sau denumirea organizației"
          className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 text-base text-[var(--text)]"
        />
      </div>

      <div>
        <label
          htmlFor="dsa-email"
          className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]"
        >
          Email de contact pentru confirmare *
        </label>
        <input
          id="dsa-email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="nume@exemplu.ro"
          className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 text-base text-[var(--text)]"
        />
      </div>

      <label className="flex min-h-[44px] cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3 text-xs leading-relaxed text-[var(--text)]">
        <input
          type="checkbox"
          checked={goodFaith}
          onChange={(e) => setGoodFaith(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#2563EB]"
        />
        <span>
          Declar cu bună-credință că informațiile și afirmațiile din prezenta notificare sunt
          exacte și complete (conform art. 16 alin. 2 lit. d din Regulamentul UE 2022/2065 — DSA).
        </span>
      </label>

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:bg-[var(--surface-muted)] disabled:text-[var(--text-muted)] sm:w-auto"
      >
        <Flag className="h-4 w-4" />
        <span>{submitting ? 'Se trimite sesizarea...' : 'Trimite raportarea DSA'}</span>
      </button>
    </form>
  );
}
