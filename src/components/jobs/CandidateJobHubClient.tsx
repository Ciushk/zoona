'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Bell,
  Briefcase,
  FileText,
  Heart,
  MapPin,
  MessageCircle,
  Trash2,
} from 'lucide-react';
import { useMarketplace } from '@/components/MarketplaceProvider';
import {
  JOB_APP_STATUS_META,
  formatBucharestDate,
  formatBucharestRelative,
  type JobAlertItem,
  type JobApplicationDoc,
  type SavedJobItem,
} from '@/lib/jobs-types';
import {
  deleteJobAlert,
  fetchJobAlerts,
  fetchMyApplications,
  fetchSavedJobs,
  toggleJobAlertActive,
  toggleSavedJob,
} from '@/lib/jobs-v2-service';

type HubTab = 'aplicari' | 'salvate' | 'alerte';

export function CandidateJobHubClient() {
  const searchParams = useSearchParams();
  const initialTab = (searchParams.get('tab') as HubTab) || 'aplicari';
  const { currentUser, openAuthModal } = useMarketplace();

  const [tab, setTab] = useState<HubTab>(
    initialTab === 'salvate' || initialTab === 'alerte' ? initialTab : 'aplicari'
  );
  const [applications, setApplications] = useState<JobApplicationDoc[]>([]);
  const [savedJobs, setSavedJobs] = useState<SavedJobItem[]>([]);
  const [alerts, setAlerts] = useState<JobAlertItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t === 'salvate' || t === 'alerte' || t === 'aplicari') setTab(t);
  }, [searchParams]);

  useEffect(() => {
    if (!currentUser?.id) {
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    Promise.all([
      fetchMyApplications(currentUser.id),
      fetchSavedJobs(currentUser.id),
      fetchJobAlerts(currentUser.id),
    ])
      .then(([apps, saved, al]) => {
        if (!alive) return;
        setApplications(apps);
        setSavedJobs(saved);
        setAlerts(al);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [currentUser?.id]);

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12 text-center">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <Briefcase className="mx-auto h-10 w-10 text-[#2563EB]" />
          <h1 className="mt-3 font-heading text-2xl font-extrabold text-[var(--text)]">
            Contul meu de job
          </h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Conectează-te ca să vezi aplicările trimise, joburile salvate și alertele tale.
          </p>
          <button
            type="button"
            onClick={() => openAuthModal()}
            className="mt-5 min-h-[48px] w-full rounded-xl bg-[#2563EB] px-5 text-sm font-bold text-white"
          >
            Conectează-te
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1040px] px-4 pb-16 pt-4 sm:px-6 lg:pt-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-[26px] font-extrabold text-[var(--text)] lg:text-[32px]">
            Contul meu de job
          </h1>
          <p className="mt-0.5 text-sm text-[var(--text-muted)]">
            Aplicări trimise, joburi salvate și alerte de recrutare.
          </p>
        </div>
        <Link
          href="/cont/cv"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--text)] hover:bg-[var(--surface-muted)]"
        >
          <FileText className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" />
          <span>Editează CV-ul</span>
        </Link>
      </div>

      {/* Tabs */}
      <div className="mb-5 flex gap-2 overflow-x-auto pb-1">
        {[
          { id: 'aplicari' as const, label: 'Aplicări (' + applications.length + ')', icon: FileText },
          { id: 'salvate' as const, label: 'Salvate (' + savedJobs.length + ')', icon: Heart },
          { id: 'alerte' as const, label: 'Alerte (' + alerts.length + ')', icon: Bell },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={
                'inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-bold transition ' +
                (active
                  ? 'border-[#2563EB] bg-[#2563EB] text-white'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-muted)]')
              }
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
          ))}
        </div>
      ) : tab === 'aplicari' ? (
        applications.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
            <FileText className="mx-auto h-10 w-10 text-[var(--text-subtle)]" />
            <h2 className="mt-3 font-heading text-lg font-bold text-[var(--text)]">
              Nu ai trimis încă nicio aplicare
            </h2>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Explorează joburile active și aplică dintr-o atingere cu CV-ul tău din profil.
            </p>
            <Link
              href="/joburi"
              className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#2563EB] px-5 text-sm font-bold text-white"
            >
              Caută joburi
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {applications.map((app) => {
              const meta = JOB_APP_STATUS_META[app.status];
              return (
                <div
                  key={app.id}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <Link
                        href={'/joburi/' + app.jobId}
                        className="font-heading text-lg font-bold text-[var(--text)] hover:text-[#2563EB]"
                      >
                        {app.jobTitle}
                      </Link>
                      <p className="text-sm text-[var(--text-muted)]">
                        {app.companyName} · {app.jobCity} · {formatBucharestDate(app.createdAt)}
                      </p>
                    </div>
                    <span className={'rounded-full px-3 py-1 text-xs font-bold ' + meta.badgeCls}>
                      {meta.label}
                    </span>
                  </div>

                  {/* Progress steps */}
                  <div className="mt-3 grid grid-cols-4 gap-1.5 text-[11px] font-semibold">
                    {['Trimisă', 'Văzută', 'În discuție', 'Răspuns final'].map((lbl, idx) => (
                      <div key={lbl} className="space-y-1">
                        <div
                          className={
                            'h-1.5 rounded-full ' +
                            (idx <= meta.stepIndex
                              ? app.status === 'respinsa' && idx === 3
                                ? 'bg-rose-500'
                                : 'bg-[#6D28D9] dark:bg-[#A78BFA]'
                              : 'bg-[var(--surface-muted)]')
                          }
                        />
                        <span
                          className={
                            idx <= meta.stepIndex
                              ? 'text-[var(--text)]'
                              : 'text-[var(--text-subtle)]'
                          }
                        >
                          {lbl}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <Link
                      href={'/mesaje?tab=joburi&thread=' + app.threadId}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 text-xs font-bold text-white"
                    >
                      <MessageCircle className="h-4 w-4" /> Deschide conversația
                    </Link>
                    <Link
                      href={'/joburi/' + app.jobId}
                      className="inline-flex min-h-[40px] items-center rounded-xl border border-[var(--border)] px-3.5 text-xs font-semibold text-[var(--text)]"
                    >
                      Vezi jobul
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : tab === 'salvate' ? (
        savedJobs.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
            <Heart className="mx-auto h-10 w-10 text-[var(--text-subtle)]" />
            <h2 className="mt-3 font-heading text-lg font-bold text-[var(--text)]">
              Nu ai joburi salvate
            </h2>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Apasă pe inimioară la orice job ca să-l găsești rapid aici.
            </p>
            <Link
              href="/joburi"
              className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#2563EB] px-5 text-sm font-bold text-white"
            >
              Vezi joburile
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {savedJobs.map((s) => (
              <div
                key={s.jobId}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"
              >
                <Link href={'/joburi/' + s.jobId} className="min-w-0 flex-1">
                  <h2 className="font-heading text-base font-bold text-[var(--text)] hover:text-[#2563EB]">
                    {s.title}
                  </h2>
                  <p className="mt-0.5 text-sm text-[var(--text-muted)]">
                    {s.companyName} · {s.city} · {s.salaryText}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-subtle)]">
                    Salvat {formatBucharestRelative(s.savedAt)}
                  </p>
                </Link>
                <button
                  type="button"
                  onClick={async () => {
                    await toggleSavedJob(currentUser.id, s, true);
                    setSavedJobs((prev) => prev.filter((x) => x.jobId !== s.jobId));
                  }}
                  aria-label="Elimină de la salvate"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="h-5 w-5" />
                </button>
              </div>
            ))}
          </div>
        )
      ) : alerts.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <Bell className="mx-auto h-10 w-10 text-[var(--text-subtle)]" />
          <h2 className="mt-3 font-heading text-lg font-bold text-[var(--text)]">
            Nu ai alerte de joburi
          </h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Creează o alertă din pagina /joburi și o păstrăm aici pentru tine.
          </p>
          <Link
            href="/joburi"
            className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#2563EB] px-5 text-sm font-bold text-white"
          >
            Mergi la /joburi
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {alerts.map((al) => (
            <div
              key={al.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"
            >
              <div>
                <h2 className="font-heading text-base font-bold text-[var(--text)]">{al.query}</h2>
                <p className="mt-0.5 flex items-center gap-1.5 text-sm text-[var(--text-muted)]">
                  <MapPin className="h-3.5 w-3.5" />
                  {al.city} (+{al.radiusKm} km) · Frecvență: {al.frequency}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  role="switch"
                  aria-checked={al.active}
                  aria-label="Activează sau oprește alerta"
                  onClick={async () => {
                    const next = !al.active;
                    await toggleJobAlertActive(currentUser.id, al.id, next);
                    setAlerts((prev) =>
                      prev.map((x) => (x.id === al.id ? { ...x, active: next } : x))
                    );
                  }}
                  className={
                    'relative inline-flex h-7 w-12 items-center rounded-full transition ' +
                    (al.active ? 'bg-[#2563EB]' : 'bg-slate-300 dark:bg-slate-700')
                  }
                >
                  <span
                    className={
                      'inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition ' +
                      (al.active ? 'translate-x-6' : 'translate-x-1')
                    }
                  />
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteJobAlert(currentUser.id, al.id);
                    setAlerts((prev) => prev.filter((x) => x.id !== al.id));
                  }}
                  aria-label="Șterge alerta"
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
