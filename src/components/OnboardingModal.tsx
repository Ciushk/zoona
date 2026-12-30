'use client';

import React, { useState, useSyncExternalStore } from 'react';
import { getPublishOnboardingHold, subscribePublishOnboardingHold } from '@/lib/publish-state';
import { ArrowLeft, Building2, CheckCircle2, User } from 'lucide-react';
import { BusinessRegistrationForm } from './BusinessRegistrationForm';
import { useMarketplace } from './MarketplaceProvider';

export function OnboardingModal() {
  const { currentUser, profileLoaded, updateUserProfile, showToast } = useMarketplace();
  const [selectedMode, setSelectedMode] = useState<'choice' | 'business'>('choice');
  const [savingIndividual, setSavingIndividual] = useState(false);

  const publishing = useSyncExternalStore(subscribePublishOnboardingHold, getPublishOnboardingHold, () => false);

  if (publishing || !currentUser || !profileLoaded || currentUser.onboardingCompleted === true) {
    return null;
  }

  const handleIndividual = async () => {
    setSavingIndividual(true);
    try {
      await updateUserProfile({
        accountType: 'individual',
        onboardingCompleted: true,
      });
      showToast('Cont configurat ca Persoană fizică!');
    } finally {
      setSavingIndividual(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-modal-title"
    >
      <div className="max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl sm:max-w-lg sm:rounded-3xl sm:p-6">
        {selectedMode === 'choice' ? (
          <>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--primary-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--primary)]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Bine ai venit pe Zoona!
            </span>
            <h2
              id="onboarding-modal-title"
              className="mt-2.5 font-heading text-xl font-extrabold text-[var(--text)]"
            >
              Cum folosești contul?
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Alege tipul de cont — durează 10 secunde și poți trece la Firmă oricând din Contul meu.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-3">
              <button
                type="button"
                id="onboarding-individual-btn"
                disabled={savingIndividual}
                onClick={handleIndividual}
                className="flex items-start gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-4 text-left transition hover:border-[var(--primary)] hover:bg-[var(--primary-soft)]/30"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]">
                  <User className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-heading text-sm font-bold text-[var(--text)]">
                      Persoană fizică
                    </span>
                    <span className="rounded-lg bg-[var(--primary)] px-2.5 py-1 text-[11px] font-bold text-white">
                      {savingIndividual ? 'Se salvează...' : 'Continuă rapid'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Vinzi sau cumperi obiecte personale. Poți activa și profilul ascuns pe anunțuri.
                  </p>
                </div>
              </button>

              <button
                type="button"
                id="onboarding-business-btn"
                onClick={() => setSelectedMode('business')}
                className="flex items-start gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-4 text-left transition hover:border-[var(--primary)] hover:bg-[var(--primary-soft)]/30"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)]/15 text-[var(--accent)]">
                  <Building2 className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-heading text-sm font-bold text-[var(--text)]">
                      Firmă / Profesionist
                    </span>
                    <span className="rounded-lg border border-[var(--primary)] px-2.5 py-1 text-[11px] font-bold text-[var(--primary)]">
                      Verificare CUI
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Badge Firmă verificată, pagină publică de firmă, date precompletate automat la anunțuri și facturare.
                  </p>
                </div>
              </button>
            </div>
          </>
        ) : (
          <div>
            <button
              type="button"
              onClick={() => setSelectedMode('choice')}
              className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--primary)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Înapoi la alegere
            </button>
            <h2 className="font-heading text-lg font-extrabold text-[var(--text)]">
              Înregistrare Firmă / Profesionist
            </h2>
            <p className="mb-4 mt-1 text-xs text-[var(--text-muted)]">
              Verificăm instant CUI-ul în registrul public ANAF pentru a-ți precompleta datele.
            </p>
            <BusinessRegistrationForm
              initialPhone={currentUser.phone || ''}
              onSuccess={async ({ businessProfile, phone }) => {
                await updateUserProfile({
                  accountType: 'business',
                  onboardingCompleted: true,
                  phone,
                  businessProfile,
                });
                showToast('Datele firmei au fost trimise spre verificare!');
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
