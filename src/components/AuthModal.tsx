'use client';

import React, { useState } from 'react';
import { Phone, ShieldCheck, X } from 'lucide-react';
import { useMarketplace } from './MarketplaceProvider';

export function AuthModal() {
  const { authModalOpen, closeAuthModal, loginDemo } = useMarketplace();
  const [mode, setMode] = useState<'options' | 'email' | 'sms'>('options');
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');

  if (!authModalOpen) return null;

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loginDemo(mode, name || undefined, mode === 'sms' ? contact : undefined);
    setMode('options');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-t-3xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl sm:rounded-3xl">
        <div className="mb-4 flex items-start justify-between">
          <div>
            <h2 id="auth-modal-title" className="font-heading text-xl font-bold text-[var(--text)]">
              Intră rapid în contul Zoona
            </h2>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Datele anunțului tău rămân salvate. Publicarea este 100% gratuită.
            </p>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            aria-label="Închide"
            className="rounded-full p-1.5 text-[var(--text-subtle)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {mode === 'options' ? (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => loginDemo('google')}
              className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--surface-muted)]"
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#EFF6FF] text-xs font-extrabold text-[#2563EB]">
                G
              </span>
              Continuă cu Google (mod demo)
            </button>

            <button
              type="button"
              onClick={() => loginDemo('apple')}
              className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#0F172A] px-4 py-3 text-sm font-semibold text-white transition hover:opacity-90"
            >
              <span></span>
              Continuă cu Apple (mod demo)
            </button>

            <button
              type="button"
              onClick={() => setMode('email')}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-3 text-sm font-semibold text-[var(--text)] transition hover:border-[var(--primary)]"
            >
              Continuă cu Email
            </button>

            <button
              type="button"
              onClick={() => setMode('sms')}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-3 text-sm font-semibold text-[var(--text)] transition hover:border-[var(--primary)]"
            >
              <Phone className="h-4 w-4 text-[var(--primary)]" />
              Continuă prin SMS
            </button>
          </div>
        ) : (
          <form onSubmit={handleCustomSubmit} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Numele tău
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="ex. Cristian Marinescu"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-sm text-[var(--text)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                {mode === 'sms' ? 'Număr de telefon' : 'Adresă de email'}
              </label>
              <input
                type={mode === 'sms' ? 'tel' : 'email'}
                required
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder={mode === 'sms' ? '07xx xxx xxx' : 'nume@exemplu.ro'}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-sm text-[var(--text)]"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-[var(--primary)] px-4 py-3 text-sm font-bold text-white transition hover:bg-[var(--primary-hover)]"
            >
              Confirmă și continuă
            </button>
            <button
              type="button"
              onClick={() => setMode('options')}
              className="w-full py-2 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
            >
              ← Înapoi la alte opțiuni
            </button>
          </form>
        )}

        <div className="mt-4 flex items-center gap-2 rounded-xl bg-[var(--success-bg)] px-3 py-2 text-xs text-[#047857]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--success)]" />
          <span>Autentificare securizată pregătită pentru Supabase Auth.</span>
        </div>
      </div>
    </div>
  );
}
