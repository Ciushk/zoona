'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Briefcase,
  FileText,
  Loader2,
  Plus,
  Send,
  Sparkles,
  Upload,
} from 'lucide-react';
import { auth } from '@/lib/firebase';
import {
  fetchJobProfile,
  fetchMyJobApplications,
  JOB_APPLICATION_STATUS_META,
} from '@/lib/jobs-service';
import type { JobApplication, JobProfile } from '@/lib/types';
import { JobProfileEditor } from './JobProfileEditor';
import { useMarketplace } from './MarketplaceProvider';

interface UserJobsTabProps {
  returnTo?: string | null;
}

export function UserJobsTab({ returnTo }: UserJobsTabProps) {
  const { currentUser, showToast } = useMarketplace();
  const [subTab, setSubTab] = useState<'cv' | 'applications'>('cv');
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<JobProfile | null>(null);
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [setupStep, setSetupStep] = useState<'cta' | 'choose' | 'editor'>('cta');
  const [parsingPdf, setParsingPdf] = useState(false);
  const [missingFields, setMissingFields] = useState<string[]>([]);

  const loadData = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const [prof, apps] = await Promise.all([
        fetchJobProfile(currentUser.id),
        fetchMyJobApplications(currentUser.id),
      ]);
      setProfile(prof);
      setApplications(apps);
      if (prof) {
        setMissingFields(prof.missingOrUncertainFields || []);
        setSetupStep('editor');
      } else {
        setSetupStep('cta');
      }
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  if (!currentUser) return null;

  const createEmptyProfile = (): JobProfile => ({
    uid: currentUser.id,
    fullName: currentUser.name || '',
    email: currentUser.email || '',
    phone: currentUser.phone || '',
    county: currentUser.county || '',
    city: currentUser.city || '',
    desiredTitle: '',
    summary: '',
    experience: [],
    education: [],
    languages: [],
    skills: [],
    drivingLicenses: [],
    certifications: [],
    links: [],
    availability: 'Imediat',
    expectedSalary: '',
    missingOrUncertainFields: [],
    updatedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  });

  const handleUploadPdf = async (file: File) => {
    const token = await auth?.currentUser?.getIdToken().catch(() => null);
    if (!token) {
      showToast('Autentifică-te din nou pentru a încărca CV-ul.');
      return;
    }

    setParsingPdf(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/jobs/parse-cv', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        extractedProfile?: Omit<JobProfile, 'uid' | 'updatedAt'>;
        missingOrUncertainFields?: string[];
      };

      if (!res.ok || !data.ok || !data.extractedProfile) {
        showToast(data.error || 'Nu am putut procesa CV-ul PDF.');
        return;
      }

      const nextProfile: JobProfile = {
        ...createEmptyProfile(),
        ...data.extractedProfile,
        uid: currentUser.id,
        updatedAt: new Date().toISOString(),
      };
      setProfile(nextProfile);
      setMissingFields(data.missingOrUncertainFields || []);
      setSetupStep('editor');
      showToast('Datele din CV au fost extrase! Verifică câmpurile marcate cu portocaliu.');
    } catch {
      showToast('Eroare de rețea la procesarea PDF-ului.');
    } finally {
      setParsingPdf(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-14">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--primary)]" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {returnTo && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--primary)]/30 bg-[var(--primary-soft)] px-4 py-3 text-xs">
          <span className="font-semibold text-[var(--text)]">
            Salvează CV-ul tău mai jos, apoi poți aplica cu 1 click la anunțul ales.
          </span>
          <Link href={returnTo} className="font-bold text-[var(--primary)] hover:underline">
            Înapoi la job →
          </Link>
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setSubTab('cv')}
          className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-bold transition ${
            subTab === 'cv'
              ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)]'
          }`}
        >
          <FileText className="h-3.5 w-3.5" />
          <span>CV-ul meu</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('applications')}
          className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-bold transition ${
            subTab === 'applications'
              ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)]'
          }`}
        >
          <Send className="h-3.5 w-3.5" />
          <span>Aplicările mele ({applications.length})</span>
        </button>
      </div>

      {subTab === 'cv' ? (
        setupStep === 'cta' ? (
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-7 text-center shadow-sm sm:p-10">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)]">
              <Briefcase className="h-7 w-7" />
            </span>
            <h2 className="mt-4 font-heading text-xl font-extrabold text-[var(--text)]">
              Profilul tău de carieră pe Zoona
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-xs text-[var(--text-muted)] sm:text-sm">
              Creează-ți CV-ul o singură dată (sau încarcă un PDF existent) și aplică cu 1 click la
              orice loc de muncă, fără formulare repetitive.
            </p>
            <button
              type="button"
              id="jobs-create-cv-cta"
              onClick={() => setSetupStep('choose')}
              className="mt-5 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-6 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--primary-hover)]"
            >
              <Sparkles className="h-4 w-4" />
              <span>Cauți un job? Click aici pentru a-ți crea CV-ul</span>
            </button>
          </div>
        ) : setupStep === 'choose' ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed border-[var(--primary)]/50 bg-[var(--surface)] p-6 text-center transition hover:border-[var(--primary)] hover:bg-[var(--primary-soft)]/30">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)]">
                {parsingPdf ? (
                  <Loader2 className="h-6 w-6 animate-spin" />
                ) : (
                  <Upload className="h-6 w-6" />
                )}
              </span>
              <span className="mt-3 font-heading text-base font-extrabold text-[var(--text)]">
                {parsingPdf ? 'Se extrag datele din PDF...' : 'Încarcă CV-ul tău PDF'}
              </span>
              <span className="mt-1 text-xs text-[var(--text-muted)]">
                Max 5 MB · Extragem automat datele local pe server (GDPR safe)
              </span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                disabled={parsingPdf}
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void handleUploadPdf(file);
                }}
              />
            </label>

            <button
              type="button"
              id="jobs-start-scratch-btn"
              onClick={() => {
                setProfile(createEmptyProfile());
                setMissingFields([]);
                setSetupStep('editor');
              }}
              className="flex flex-col items-center justify-center rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center transition hover:border-[var(--primary)]"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent)]/15 text-[var(--accent)]">
                <Plus className="h-6 w-6" />
              </span>
              <span className="mt-3 font-heading text-base font-extrabold text-[var(--text)]">
                Creează CV-ul de la zero
              </span>
              <span className="mt-1 text-xs text-[var(--text-muted)]">
                Editor modular inspirat din Europass cu descărcare PDF A4
              </span>
            </button>
          </div>
        ) : (
          profile && (
            <JobProfileEditor
              key={`${profile.uid}-${profile.cvPdfKey || 'scratch'}-${missingFields.length}`}
              profile={profile}
              initialMissingFields={missingFields}
              onSaved={(saved) => setProfile(saved)}
              onDeleted={() => {
                setProfile(null);
                setMissingFields([]);
                setSetupStep('cta');
              }}
              onReplacePdf={handleUploadPdf}
            />
          )
        )
      ) : applications.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <p className="font-heading text-base font-bold text-[var(--text)]">
            Nu ai aplicat încă la niciun loc de muncă
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Explorează ofertele din categoria Locuri de muncă și aplică cu 1 click.
          </p>
          <Link
            href="/anunturi/locuri-de-munca"
            className="mt-4 inline-flex rounded-xl bg-[var(--primary)] px-5 py-2.5 text-xs font-bold text-white"
          >
            Vezi locuri de muncă →
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {applications.map((app) => {
            const meta = JOB_APPLICATION_STATUS_META[app.status];
            return (
              <div
                key={app.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm"
              >
                <div className="min-w-0">
                  <Link
                    href={app.jobSlug ? `/anunt/${app.jobSlug}-${app.jobId}` : '/anunturi/locuri-de-munca'}
                    className="block truncate font-heading text-sm font-bold text-[var(--text)] hover:text-[var(--primary)]"
                  >
                    {app.jobTitle}
                  </Link>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    {app.employerName || 'Angajator Zoona'} · Aplicat pe{' '}
                    {new Date(app.createdAt).toLocaleDateString('ro-RO', { timeZone: 'Europe/Bucharest' })}
                  </p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${meta.badgeCls}`}>
                  {meta.candidateLabel}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
