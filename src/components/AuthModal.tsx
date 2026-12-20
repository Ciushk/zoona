'use client';

import React, { useState } from 'react';
import { Mail, ShieldCheck, X } from 'lucide-react';
import { useMarketplace } from './MarketplaceProvider';

export function AuthModal() {
  const {
    authModalOpen,
    closeAuthModal,
    loginWithGoogle,
    loginWithFacebook,
    loginWithEmail,
    registerWithEmail,
    sendPasswordReset,
  } = useMarketplace();

  const [mode, setMode] = useState<'options' | 'email-login' | 'email-register' | 'reset'>('options');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  if (!authModalOpen) return null;

  const resetFormState = () => {
    setError(null);
    setInfo(null);
  };

  const handleOAuth = async (provider: 'google' | 'facebook') => {
    resetFormState();
    setLoading(true);
    try {
      if (provider === 'google') {
        await loginWithGoogle();
      } else {
        await loginWithFacebook();
      }
      setMode('options');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Autentificarea a eșuat.');
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFormState();
    setLoading(true);
    try {
      if (mode === 'email-login') {
        await loginWithEmail(email.trim(), password);
        setMode('options');
      } else if (mode === 'email-register') {
        await registerWithEmail(name.trim(), email.trim(), password);
        setMode('options');
      } else if (mode === 'reset') {
        await sendPasswordReset(email.trim());
        setInfo('Ți-am trimis un email cu linkul de resetare a parolei.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'A apărut o eroare.');
    } finally {
      setLoading(false);
    }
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
              {mode === 'email-register'
                ? 'Creează cont pe Zoona'
                : mode === 'reset'
                ? 'Resetează parola'
                : 'Intră rapid în contul Zoona'}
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

        {error && (
          <div className="mb-3 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--danger)]">
            {error}
          </div>
        )}
        {info && (
          <div className="mb-3 rounded-xl border border-[var(--success)]/30 bg-[var(--success-bg)] px-3.5 py-2.5 text-xs font-medium text-[#047857]">
            {info}
          </div>
        )}

        {mode === 'options' ? (
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={loading}
              onClick={() => handleOAuth('google')}
              className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--surface-muted)] disabled:opacity-60"
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#EFF6FF] text-xs font-extrabold text-[#2563EB]">
                G
              </span>
              Continuă cu Google
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => handleOAuth('facebook')}
              className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#1877F2] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#166FE5] disabled:opacity-60"
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-xs font-extrabold text-[#1877F2]">
                f
              </span>
              Continuă cu Facebook
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => {
                resetFormState();
                setMode('email-login');
              }}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-3 text-sm font-semibold text-[var(--text)] transition hover:border-[var(--primary)]"
            >
              <Mail className="h-4 w-4 text-[var(--primary)]" />
              Continuă cu Email și parolă
            </button>
          </div>
        ) : (
          <form onSubmit={handleEmailSubmit} className="space-y-3">
            {mode === 'email-register' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                  Numele tău
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="ex. Cristian Marinescu"
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-sm text-[var(--text)]"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Adresă de email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nume@exemplu.ro"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-sm text-[var(--text)]"
              />
            </div>

            {mode !== 'reset' && (
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="block text-xs font-semibold text-[var(--text-muted)]">
                    Parolă
                  </label>
                  {mode === 'email-login' && (
                    <button
                      type="button"
                      onClick={() => {
                        resetFormState();
                        setMode('reset');
                      }}
                      className="text-xs font-medium text-[var(--primary)] hover:underline"
                    >
                      Ai uitat parola?
                    </button>
                  )}
                </div>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minim 6 caractere"
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-sm text-[var(--text)]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[var(--primary)] px-4 py-3 text-sm font-bold text-white transition hover:bg-[var(--primary-hover)] disabled:opacity-60"
            >
              {loading
                ? 'Se procesează...'
                : mode === 'email-register'
                ? 'Creează cont'
                : mode === 'reset'
                ? 'Trimite link de resetare'
                : 'Intră în cont'}
            </button>

            <div className="flex items-center justify-between pt-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  resetFormState();
                  setMode('options');
                }}
                className="font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
              >
                ← Alte opțiuni
              </button>

              {mode === 'email-login' ? (
                <button
                  type="button"
                  onClick={() => {
                    resetFormState();
                    setMode('email-register');
                  }}
                  className="font-semibold text-[var(--primary)] hover:underline"
                >
                  Nu ai cont? Creează unul
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    resetFormState();
                    setMode('email-login');
                  }}
                  className="font-semibold text-[var(--primary)] hover:underline"
                >
                  Ai deja cont? Intră în cont
                </button>
              )}
            </div>
          </form>
        )}

        <div className="mt-4 flex items-center gap-2 rounded-xl bg-[var(--success-bg)] px-3 py-2 text-xs text-[#047857]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--success)]" />
          <span>Autentificare rapidă și sigură în contul tău Zoona.</span>
        </div>
      </div>
    </div>
  );
}
