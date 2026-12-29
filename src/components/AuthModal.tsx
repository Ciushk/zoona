'use client';

import { isNativeAndroidApp, isNativeFacebookLoginCancelled } from '@/lib/capacitor';
import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Check, Mail, ShieldCheck, X } from 'lucide-react';
import { useMarketplace, type AuthMode } from './MarketplaceProvider';

declare global {
  interface Window {
    grecaptcha?: {
      render: (
        container: HTMLElement,
        params: {
          sitekey: string;
          callback: (token: string) => void;
          'expired-callback': () => void;
        }
      ) => number;
      reset: (widgetId?: number) => void;
    };
  }
}

const RECAPTCHA_SITE_KEY = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || '';

export function AuthModal({ initialMode }: { initialMode?: AuthMode }) {
  const { authModalOpen, authModalMode } = useMarketplace();
  if (!authModalOpen) return null;
  return (
    <AuthPanel
      key={initialMode ?? authModalMode ?? 'options'}
      initialMode={initialMode}
      variant="modal"
    />
  );
}

export function AuthPanel({
  initialMode,
  variant = 'modal',
  subtitle = 'Datele anunțului tău rămân salvate. Publicarea este 100% gratuită.',
}: {
  initialMode?: AuthMode;
  variant?: 'modal' | 'inline';
  subtitle?: string;
}) {
  const {
    currentUser,
    authModalOpen,
    authModalMode,
    authModalTitle,
    authModalSubtitle,
    closeAuthModal,
    loginWithGoogle,
    loginWithFacebook,
    loginWithYahoo,
    loginWithEmail,
    registerWithEmail,
    sendPasswordReset,
  } = useMarketplace();

  const isModal = variant === 'modal';

  useEffect(() => {
    if (isModal && authModalOpen && currentUser) {
      closeAuthModal();
    }
  }, [isModal, authModalOpen, currentUser, closeAuthModal]);

  const [mode, setMode] = useState<AuthMode>(
    initialMode ?? (isModal ? authModalMode : 'options') ?? 'options'
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const facebookRedirectingRef = useRef(false);
  const nativeFacebookPendingRef = useRef(false);
  const facebookResetTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const resetFacebookRedirect = () => {
      if (!facebookRedirectingRef.current) return;
      facebookRedirectingRef.current = false;
      if (facebookResetTimeoutRef.current) clearTimeout(facebookResetTimeoutRef.current);
      facebookResetTimeoutRef.current = null;
      setLoading(false);
      setInfo(null);
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) resetFacebookRedirect();
    };
    window.addEventListener('pageshow', onPageShow);
    return () => {
      window.removeEventListener('pageshow', onPageShow);
      if (facebookResetTimeoutRef.current) clearTimeout(facebookResetTimeoutRef.current);
    };
  }, []);

  // reCAPTCHA state
  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);
  const recaptchaWidgetId = useRef<number | null>(null);
  const [recaptchaToken, setRecaptchaToken] = useState<string | null>(null);

  // Fallback interactive anti-bot check when NEXT_PUBLIC_RECAPTCHA_SITE_KEY is not set
  const [humanChecked, setHumanChecked] = useState(false);
  const [challengeNums] = useState<[number, number]>(() => [
    Math.floor(Math.random() * 6) + 2,
    Math.floor(Math.random() * 6) + 2,
  ]);
  const [challengeAnswer, setChallengeAnswer] = useState('');

  useEffect(() => {
    if ((isModal && !authModalOpen) || mode !== 'email-register') return;
    if (!RECAPTCHA_SITE_KEY) return;

    const renderWidget = () => {
      if (!window.grecaptcha || !recaptchaContainerRef.current) return;
      if (recaptchaContainerRef.current.childElementCount > 0) return;
      recaptchaWidgetId.current = window.grecaptcha.render(recaptchaContainerRef.current, {
        sitekey: RECAPTCHA_SITE_KEY,
        callback: (token: string) => setRecaptchaToken(token),
        'expired-callback': () => setRecaptchaToken(null),
      });
    };

    if (window.grecaptcha) {
      renderWidget();
      return;
    }

    const existingScript = document.querySelector('script[src*="google.com/recaptcha/api.js"]');
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.google.com/recaptcha/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      script.onload = renderWidget;
      document.head.appendChild(script);
    } else {
      existingScript.addEventListener('load', renderWidget, { once: true });
    }
  }, [authModalOpen, mode]);

  const resetFormState = () => {
    setError(null);
    setInfo(null);
    setConfirmPassword('');
    setAcceptTerms(false);
    setRecaptchaToken(null);
    setHumanChecked(false);
    setChallengeAnswer('');
  };

  const handleOAuth = async (provider: 'google' | 'facebook' | 'yahoo') => {
    if (facebookRedirectingRef.current || nativeFacebookPendingRef.current) return;
    const nativeFacebook = provider === 'facebook' && isNativeAndroidApp();
    if (nativeFacebook) nativeFacebookPendingRef.current = true;
    resetFormState();
    setLoading(true);
    let keepFacebookLoading = false;
    try {
      if (provider === 'google') {
        await loginWithGoogle();
      } else if (provider === 'facebook') {
        await loginWithFacebook();
      } else {
        await loginWithYahoo();
      }
      if (provider === 'facebook' && isModal) {
        closeAuthModal();
      }
      setMode('options');
    } catch (err) {
      if (isNativeFacebookLoginCancelled(err)) {
        setError(null);
        setInfo(null);
        return;
      }
      const msg = err instanceof Error ? err.message : 'Autentificarea a eșuat.';
      if (msg.startsWith('Se redirecționează')) {
        setInfo(msg);
        if (provider === 'facebook') {
          keepFacebookLoading = true;
          facebookRedirectingRef.current = true;
          facebookResetTimeoutRef.current = setTimeout(() => {
            facebookRedirectingRef.current = false;
            facebookResetTimeoutRef.current = null;
            setLoading(false);
            setInfo(null);
          }, 15000);
        }
      } else {
        setError(msg);
      }
    } finally {
      if (nativeFacebook) nativeFacebookPendingRef.current = false;
      if (!keepFacebookLoading) setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (mode === 'email-register') {
      if (password !== confirmPassword) {
        setError('Parolele introduse nu coincid.');
        return;
      }

      if (!acceptTerms) {
        setError('Te rugăm să accepți Termenii și condițiile și Politica de confidențialitate.');
        return;
      }

      if (RECAPTCHA_SITE_KEY) {
        if (!recaptchaToken) {
          setError('Te rugăm să bifezi verificarea reCAPTCHA.');
          return;
        }
        try {
          const verifyRes = await fetch('/api/verify-recaptcha', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: recaptchaToken }),
          });
          const verifyData = (await verifyRes.json()) as { success?: boolean; error?: string };
          if (!verifyData.success) {
            setError(verifyData.error || 'Verificarea reCAPTCHA a eșuat.');
            if (window.grecaptcha && recaptchaWidgetId.current !== null) {
              window.grecaptcha.reset(recaptchaWidgetId.current);
            }
            setRecaptchaToken(null);
            return;
          }
        } catch {
          setError('Nu am putut verifica reCAPTCHA. Încearcă din nou.');
          return;
        }
      } else {
        const expected = challengeNums[0] + challengeNums[1];
        if (!humanChecked || Number(challengeAnswer.trim()) !== expected) {
          setError('Confirmă verificarea reCAPTCHA („Nu sunt robot”) și răspunsul corect.');
          return;
        }
      }
    }

    setLoading(true);
    try {
      if (mode === 'email-login') {
        await loginWithEmail(email.trim(), password);
        setMode('options');
      } else if (mode === 'email-register') {
        await registerWithEmail(name.trim(), email.trim(), password);
        setMode('options');
      } else if (mode === 'reset') {
        const msg = await sendPasswordReset(email.trim());
        setInfo(
          msg ||
            'Dacă există un cont Zoona asociat acestei adrese de email, vei primi în câteva momente un mesaj cu linkul de resetare a parolei.'
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'A apărut o eroare.');
    } finally {
      setLoading(false);
    }
  };

  const cardContent = (
    <div
      className={
        isModal
          ? 'max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl sm:rounded-3xl'
          : 'w-full rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-8'
      }
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="mb-2.5">
            <Image
              src="/logo/zoona-logo-horizontal.png"
              alt="Zoona"
              width={132}
              height={34}
              priority
              className="block h-7 w-auto object-contain sm:h-8 dark:hidden"
            />
            <Image
              src="/logo/zoona-logo-horizontal-dark.png"
              alt="Zoona"
              width={132}
              height={34}
              priority
              className="hidden h-7 w-auto object-contain sm:h-8 dark:block"
            />
          </div>
          {isModal ? (
            <h2 id="auth-modal-title" className="font-heading text-xl font-bold text-[var(--text)]">
              {mode === 'email-register'
                ? 'Creează cont pe Zoona'
                : mode === 'reset'
                ? 'Resetează parola'
                : authModalTitle || 'Intră rapid în contul Zoona'}
            </h2>
          ) : (
            <h1 className="font-heading text-xl font-extrabold text-[var(--text)] sm:text-2xl">
              {mode === 'email-register'
                ? 'Creează cont pe Zoona'
                : mode === 'reset'
                ? 'Resetează parola'
                : 'Intră rapid în contul Zoona'}
            </h1>
          )}
          <p className="mt-1 text-sm text-[var(--text-muted)]">{isModal && authModalSubtitle ? authModalSubtitle : subtitle}</p>
        </div>
        {isModal && (
          <button
            type="button"
            onClick={closeAuthModal}
            aria-label="Închide"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

        {error && (
          <div className="mb-3 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--danger)]">
            {error}
          </div>
        )}
        {info && (
          <div className="mb-3 rounded-xl border border-[var(--success)]/30 bg-[var(--success-bg)] px-3.5 py-2.5 text-xs font-medium text-[#047857] dark:text-[var(--success)]">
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
              onClick={() => handleOAuth('yahoo')}
              className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#6001D2] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#5000B0] disabled:opacity-60"
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#6001D2]">
                <svg
                  viewBox="0 0 24 24"
                  className="h-3.5 w-3.5 fill-current"
                  aria-hidden="true"
                >
                  <path d="M13.53 14.33V20h-3.06v-5.67L4.2 4h3.58l4.22 7.22L16.22 4h3.58l-6.27 10.33z" />
                </svg>
              </span>
              Continuă cu Yahoo
            </button>

            <p className="px-1 text-center text-[13px] leading-relaxed text-[var(--text-muted)]">
              Prin continuare, confirmi că ai cel puțin 18 ani și că ai citit{' '}
              <Link
                href="/termeni"
                onClick={closeAuthModal}
                className="font-semibold text-[var(--primary)] hover:underline"
              >
                Termenii și condițiile
              </Link>{' '}
              și{' '}
              <Link
                href="/confidentialitate"
                onClick={closeAuthModal}
                className="font-semibold text-[var(--primary)] hover:underline"
              >
                Politica de confidențialitate
              </Link>
              .
            </p>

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

            <button
              type="button"
              disabled={loading}
              onClick={() => {
                resetFormState();
                setMode('email-register');
              }}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--primary)] bg-[var(--primary-soft)]/50 px-4 py-3 text-sm font-bold text-[var(--primary)] transition hover:bg-[var(--primary-soft)]"
            >
              Creează cont cu email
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
                  className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-base text-[var(--text)]"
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
                className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-base text-[var(--text)]"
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
                      className="inline-flex min-h-[44px] items-center py-2 text-xs font-medium text-[var(--primary)] hover:underline"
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
                  className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-base text-[var(--text)]"
                />
              </div>
            )}

            {mode === 'email-register' && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                    Reintrodu parola
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirmă parola"
                    className={`min-h-[48px] w-full rounded-xl border bg-[var(--surface-muted)] px-3.5 py-2.5 text-base text-[var(--text)] ${
                      confirmPassword && confirmPassword !== password
                        ? 'border-[var(--danger)]'
                        : 'border-[var(--border)]'
                    }`}
                  />
                </div>

                {/* reCAPTCHA verification */}
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/70 p-3">
                  {RECAPTCHA_SITE_KEY ? (
                    <div ref={recaptchaContainerRef} className="flex justify-center" />
                  ) : (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 py-1 text-xs font-semibold text-[var(--text)]">
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={humanChecked}
                            onClick={() => setHumanChecked((v) => !v)}
                            className={`flex h-5 w-5 items-center justify-center rounded border transition ${
                              humanChecked
                                ? 'border-[#2563EB] bg-[#2563EB] text-white'
                                : 'border-[var(--text-muted)] bg-[var(--surface)]'
                            }`}
                          >
                            {humanChecked && <Check className="h-3.5 w-3.5" />}
                          </button>
                          <span>Nu sunt robot</span>
                        </label>
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                          reCAPTCHA
                        </span>
                      </div>

                      {humanChecked && (
                        <div className="flex items-center gap-2 pt-1">
                          <span className="text-xs text-[var(--text-muted)]">
                            Verificare rapidă: cât face{' '}
                            <strong>
                              {challengeNums[0]} + {challengeNums[1]}
                            </strong>
                            ?
                          </span>
                          <input
                            type="number"
                            required
                            value={challengeAnswer}
                            onChange={(e) => setChallengeAnswer(e.target.value)}
                            placeholder="?"
                            className="min-h-[44px] w-20 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-center text-base font-bold text-[var(--text)]"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}

            {mode === 'email-register' && (
              <label className="flex min-h-[44px] cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3 text-xs leading-relaxed text-[var(--text)]">
                <input
                  type="checkbox"
                  id="auth-accept-terms"
                  checked={acceptTerms}
                  onChange={(e) => setAcceptTerms(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#2563EB]"
                />
                <span>
                  Am citit și sunt de acord cu{' '}
                  <Link
                    href="/termeni"
                    onClick={closeAuthModal}
                    className="font-semibold text-[var(--primary)] hover:underline"
                  >
                    Termenii și condițiile
                  </Link>{' '}
                  și{' '}
                  <Link
                    href="/confidentialitate"
                    onClick={closeAuthModal}
                    className="font-semibold text-[var(--primary)] hover:underline"
                  >
                    Politica de confidențialitate
                  </Link>
                  .
                </span>
              </label>
            )}

            <button
              type="submit"
              disabled={loading || (mode === 'email-register' && !acceptTerms)}
              className="min-h-[48px] w-full rounded-xl bg-[#2563EB] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:bg-[var(--surface-muted)] disabled:text-[var(--text-muted)] disabled:hover:bg-[var(--surface-muted)]"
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
                className="inline-flex min-h-[44px] items-center py-2 font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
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
                  className="inline-flex min-h-[44px] items-center py-2 font-semibold text-[var(--primary)] hover:underline"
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
                  className="inline-flex min-h-[44px] items-center py-2 font-semibold text-[var(--primary)] hover:underline"
                >
                  Ai deja cont? Intră în cont
                </button>
              )}
            </div>
          </form>
        )}

        <div className="mt-4 flex items-center gap-2 rounded-xl bg-[var(--success-bg)] px-3 py-2 text-xs text-[#047857] dark:text-[var(--success)]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#047857] dark:text-[var(--success)]" />
          <span>Autentificare rapidă și sigură în contul tău Zoona.</span>
        </div>
    </div>
  );

  if (!isModal) {
    return cardContent;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      {cardContent}
    </div>
  );
}
