'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Briefcase,
  ExternalLink,
  FileText,
  Folder,
  Loader2,
  MessageCircle,
  Send,
  X,
} from 'lucide-react';
import { useMarketplace } from '@/components/MarketplaceProvider';
import { auth } from '@/lib/firebase';
import {
  JOB_APP_STATUS_META,
  formatBucharestRelative,
  formatBucharestTime,
  getCompanyInitials,
  type JobAppStatus,
  type JobApplicationDoc,
  type JobMessage,
  type JobThread,
} from '@/lib/jobs-types';
import {
  fetchCandidateJobThreads,
  fetchEmployerApplications,
  fetchEmployerJobThreads,
  fetchJobThreadMessages,
  fetchMyApplications,
  markJobThreadRead,
  sendJobThreadMessage,
  updateApplicationStatus,
} from '@/lib/jobs-v2-service';

type CandidateFilter = 'toti' | 'necitite' | 'in_discutie' | 'respinse';

const QUICK_REPLIES_EMPLOYER = [
  'Bună ziua! Când putem programa o discuție telefonică?',
  'Mulțumim pentru aplicare, analizăm CV-ul și revenim.',
  'Vă invităm la un interviu la sediul nostru.',
];

const QUICK_REPLIES_CANDIDATE = [
  'Bună ziua, sunt disponibil pentru un interviu.',
  'Pot începe imediat, mulțumesc!',
];

export function JobMessagesTab({
  onUnreadChange,
}: {
  onUnreadChange?: (count: number) => void;
}) {
  const searchParams = useSearchParams();
  const initialThreadId = searchParams.get('thread') || '';
  const { currentUser, openAuthModal } = useMarketplace();

  const [roleView, setRoleView] = useState<'employer' | 'candidate'>('candidate');
  const [employerThreads, setEmployerThreads] = useState<JobThread[]>([]);
  const [candidateThreads, setCandidateThreads] = useState<JobThread[]>([]);
  const [appsById, setAppsById] = useState<Record<string, JobApplicationDoc>>({});
  const [loading, setLoading] = useState(true);

  const [selectedJobId, setSelectedJobId] = useState<string>('');
  const [selectedThreadId, setSelectedThreadId] = useState<string>(initialThreadId);
  const [candidateFilter, setCandidateFilter] = useState<CandidateFilter>('toti');

  const [messages, setMessages] = useState<JobMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [cvModalApp, setCvModalApp] = useState<JobApplicationDoc | null>(null);
  const [openingPdf, setOpeningPdf] = useState(false);

  // Load threads & applications
  useEffect(() => {
    if (!currentUser?.id) {
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    Promise.all([
      fetchEmployerJobThreads(currentUser.id).catch(() => []),
      fetchCandidateJobThreads(currentUser.id).catch(() => []),
      fetchEmployerApplications(currentUser.id).catch(() => []),
      fetchMyApplications(currentUser.id).catch(() => []),
    ])
      .then(([empT, candT, empApps, candApps]) => {
        if (!alive) return;
        setEmployerThreads(empT);
        setCandidateThreads(candT);

        const map: Record<string, JobApplicationDoc> = {};
        for (const a of [...empApps, ...candApps]) map[a.id] = a;
        setAppsById(map);

        const totalUnread =
          empT.reduce((s, t) => s + (t.unreadEmployer || 0), 0) +
          candT.reduce((s, t) => s + (t.unreadCandidate || 0), 0);
        onUnreadChange?.(totalUnread);

        // Pick sensible default role
        if (initialThreadId) {
          const inEmp = empT.find((t) => t.id === initialThreadId);
          if (inEmp) {
            setRoleView('employer');
            setSelectedJobId(inEmp.jobId);
            setSelectedThreadId(inEmp.id);
            return;
          }
          const inCand = candT.find((t) => t.id === initialThreadId);
          if (inCand) {
            setRoleView('candidate');
            setSelectedThreadId(inCand.id);
            return;
          }
        }

        if (empT.length > 0 && (currentUser.accountType === 'business' || candT.length === 0)) {
          setRoleView('employer');
        } else {
          setRoleView('candidate');
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [currentUser?.id, currentUser?.accountType, initialThreadId, onUnreadChange]);

  const activeThreads = roleView === 'employer' ? employerThreads : candidateThreads;
  const activeThread = useMemo(
    () => activeThreads.find((t) => t.id === selectedThreadId) || null,
    [activeThreads, selectedThreadId]
  );

  // Single source of truth for application & status (Design correction #1)
  const activeApp = activeThread?.applicationId ? appsById[activeThread.applicationId] || null : null;
  const liveStatus: JobAppStatus | undefined =
    activeApp?.status || activeThread?.applicationStatus;

  // Hide mobile bottom nav while conversation is open on mobile
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('zoona:mesaje-chat-open', { detail: { open: Boolean(activeThread) } })
    );
    return () => {
      window.dispatchEvent(new CustomEvent('zoona:mesaje-chat-open', { detail: { open: false } }));
    };
  }, [activeThread]);

  // Group employer threads by jobId
  const employerJobGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        jobId: string;
        jobTitle: string;
        jobCity: string;
        jobStatus?: JobThread['jobStatus'];
        threads: JobThread[];
        unread: number;
        latestAt: string;
        lastMessageText: string;
      }
    >();

    for (const th of employerThreads) {
      const existing = map.get(th.jobId);
      if (!existing) {
        map.set(th.jobId, {
          jobId: th.jobId,
          jobTitle: th.jobTitle,
          jobCity: th.jobCity,
          jobStatus: th.jobStatus,
          threads: [th],
          unread: th.unreadEmployer || 0,
          latestAt: th.lastMessageAt,
          lastMessageText: th.lastMessageText,
        });
      } else {
        existing.threads.push(th);
        existing.unread += th.unreadEmployer || 0;
        if (th.lastMessageAt > existing.latestAt) {
          existing.latestAt = th.lastMessageAt;
          existing.lastMessageText = th.lastMessageText;
        }
      }
    }

    return Array.from(map.values()).sort((a, b) =>
      b.latestAt.localeCompare(a.latestAt)
    );
  }, [employerThreads]);

  const candidatesForSelectedJob = useMemo(() => {
    const group = employerJobGroups.find((g) => g.jobId === selectedJobId);
    if (!group) return [];
    return group.threads.filter((th) => {
      const st = (th.applicationId ? appsById[th.applicationId]?.status : null) || th.applicationStatus;
      if (candidateFilter === 'necitite') return (th.unreadEmployer || 0) > 0;
      if (candidateFilter === 'in_discutie') return st === 'in_discutie';
      if (candidateFilter === 'respinse') return st === 'respinsa';
      return true;
    });
  }, [employerJobGroups, selectedJobId, candidateFilter, appsById]);

  const handleStatusUpdate = useCallback(
    async (appId: string, threadId: string, nextStatus: JobAppStatus) => {
      setAppsById((prev) =>
        prev[appId] ? { ...prev, [appId]: { ...prev[appId], status: nextStatus } } : prev
      );
      setEmployerThreads((prev) =>
        prev.map((t) => (t.id === threadId ? { ...t, applicationStatus: nextStatus } : t))
      );
      setCandidateThreads((prev) =>
        prev.map((t) => (t.id === threadId ? { ...t, applicationStatus: nextStatus } : t))
      );
      await updateApplicationStatus(appId, threadId, nextStatus).catch(() => {});
    },
    []
  );

  // Load messages when activeThread changes; employer opening a 'trimisa' application auto-marks it 'vazuta'
  useEffect(() => {
    if (!activeThread || !currentUser?.id) {
      setMessages([]);
      return;
    }
    let alive = true;
    setLoadingMessages(true);
    fetchJobThreadMessages(activeThread.id)
      .then((msgs) => {
        if (alive) setMessages(msgs);
      })
      .finally(() => {
        if (alive) setLoadingMessages(false);
      });

    const isEmp = roleView === 'employer';
    if ((isEmp && activeThread.unreadEmployer > 0) || (!isEmp && activeThread.unreadCandidate > 0)) {
      markJobThreadRead(activeThread.id, isEmp);
      if (isEmp) {
        setEmployerThreads((prev) =>
          prev.map((t) => (t.id === activeThread.id ? { ...t, unreadEmployer: 0 } : t))
        );
      } else {
        setCandidateThreads((prev) =>
          prev.map((t) => (t.id === activeThread.id ? { ...t, unreadCandidate: 0 } : t))
        );
      }
    }

    // Auto-transition trimisa -> vazuta when employer opens the application
    if (isEmp && activeThread.applicationId) {
      const curSt = appsById[activeThread.applicationId]?.status || activeThread.applicationStatus;
      if (curSt === 'trimisa') {
        handleStatusUpdate(activeThread.applicationId, activeThread.id, 'vazuta');
      }
    }

    return () => {
      alive = false;
    };
  }, [activeThread?.id, roleView, currentUser?.id, appsById, handleStatusUpdate, activeThread]);

  const handleSend = async (textOverride?: string) => {
    if (!activeThread || !currentUser?.id || sending) return;
    const text = (textOverride ?? draft).trim();
    if (!text) return;
    setSending(true);
    try {
      const msg = await sendJobThreadMessage({
        thread: activeThread,
        senderUid: currentUser.id,
        isEmployer: roleView === 'employer',
        text,
      });
      setMessages((prev) => [...prev, msg]);
      setDraft('');
    } finally {
      setSending(false);
    }
  };

  const openPdfSecure = async (app: JobApplicationDoc) => {
    if (!app.pdfKey || openingPdf) return;
    setOpeningPdf(true);
    try {
      const token = await auth?.currentUser?.getIdToken().catch(() => null);
      if (!token) return;
      const res = await fetch(
        '/api/jobs/cv-pdf?key=' +
          encodeURIComponent(app.pdfKey) +
          '&applicationId=' +
          encodeURIComponent(app.id),
        { headers: { Authorization: 'Bearer ' + token } }
      );
      if (res.ok) {
        const data = await res.json();
        if (data.url) window.open(data.url, '_blank', 'noopener,noreferrer');
      }
    } finally {
      setOpeningPdf(false);
    }
  };

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12 text-center">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <Briefcase className="mx-auto h-10 w-10 text-[#6D28D9]" />
          <h2 className="mt-3 font-heading text-xl font-extrabold text-[var(--text)]">
            Mesaje Zoona Joburi
          </h2>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Conectează-te pentru a vedea aplicările și discuțiile cu angajatorii sau candidații.
          </p>
          <button
            type="button"
            onClick={() => openAuthModal()}
            className="mt-5 min-h-[48px] w-full rounded-xl bg-[#2563EB] text-sm font-bold text-white"
          >
            Conectează-te
          </button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-[1320px] px-4 py-6">
        <div className="h-96 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
      </div>
    );
  }

  const showRoleSwitch = employerThreads.length > 0 && candidateThreads.length > 0;

  const renderApplicationCard = (app: JobApplicationDoc, msgText?: string) => {
    const status = liveStatus || app.status;
    const statusMeta = JOB_APP_STATUS_META[status];
    const isEmployer = roleView === 'employer';

    return (
      <div
        role="region"
        aria-label={'Aplicare pentru ' + app.jobTitle}
        className="mx-auto my-2 w-full max-w-xl rounded-2xl border-2 border-[#6D28D9]/35 bg-[#F5F3FF] p-4 shadow-xs dark:border-[#C4B5FD]/35 dark:bg-[#2E1065]/55"
      >
        {/* Header: Purple badge + SINGLE SOURCE OF TRUTH Status Pill */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#6D28D9] dark:text-[#C4B5FD]">
            <Briefcase className="h-4 w-4" />
            {isEmployer ? 'APLICARE PRIN ZOONA' : 'APLICAREA TA'}
          </span>
          <span className={'rounded-full px-2.5 py-0.5 text-xs font-bold ' + statusMeta.badgeCls}>
            {statusMeta.label}
          </span>
        </div>

        <h3 className="mt-2 font-heading text-base font-extrabold text-[var(--text)]">
          {app.jobTitle}
        </h3>

        {/* Candidate summary */}
        <div className="mt-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-sm">
          <p className="font-bold text-[var(--text)]">{app.cvSnapshot.personal.fullName}</p>
          <p className="text-xs text-[var(--text-muted)]">
            {app.cvSnapshot.personal.title || 'Candidat'}
            {app.cvSnapshot.personal.city ? ' · ' + app.cvSnapshot.personal.city : ''} · Disponibil:{' '}
            {app.cvSnapshot.personal.availability}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {app.cvSnapshot.drivingLicenses.slice(0, 3).map((dl) => (
              <span
                key={dl}
                className="rounded-md bg-[var(--surface-muted)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text)]"
              >
                Permis {dl}
              </span>
            ))}
            {app.cvSnapshot.skills.slice(0, 3).map((sk) => (
              <span
                key={sk}
                className="rounded-md bg-[var(--surface-muted)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text)]"
              >
                {sk}
              </span>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setCvModalApp(app)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 text-xs font-bold text-white hover:bg-[#1D4ED8]"
            >
              <FileText className="h-3.5 w-3.5" /> Deschide CV Zoona
            </button>
            {app.pdfKey && (
              <button
                type="button"
                disabled={openingPdf}
                onClick={() => openPdfSecure(app)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-muted)]"
              >
                <ExternalLink className="h-3.5 w-3.5" /> {app.pdfName || 'CV PDF'}
              </button>
            )}
          </div>
        </div>

        {(msgText || app.message) && (
          <p className="mt-2.5 whitespace-pre-line text-sm text-[var(--text)]">
            {msgText || app.message}
          </p>
        )}

        {/* Employer actions OR Candidate progress bar */}
        {isEmployer ? (
          <div className="mt-3 flex flex-wrap gap-2 border-t border-[#6D28D9]/20 pt-3 dark:border-[#C4B5FD]/20">
            <button
              type="button"
              onClick={() => handleStatusUpdate(app.id, app.threadId, 'in_discutie')}
              className={
                'min-h-[40px] rounded-xl px-3.5 text-xs font-bold transition ' +
                (status === 'in_discutie'
                  ? 'bg-amber-600 text-white'
                  : 'bg-[var(--surface)] text-[var(--text)] ring-1 ring-[var(--border)] hover:bg-amber-50 dark:hover:bg-amber-950/40')
              }
            >
              În discuție
            </button>
            <button
              type="button"
              onClick={() => handleStatusUpdate(app.id, app.threadId, 'respinsa')}
              className={
                'min-h-[40px] rounded-xl px-3.5 text-xs font-bold transition ' +
                (status === 'respinsa'
                  ? 'bg-rose-600 text-white'
                  : 'bg-[var(--surface)] text-rose-700 ring-1 ring-rose-300 hover:bg-rose-50 dark:text-rose-300 dark:ring-rose-800')
              }
            >
              Respinge
            </button>
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-4 gap-1.5 border-t border-[#6D28D9]/20 pt-3 text-[11px] font-semibold dark:border-[#C4B5FD]/20">
            {['Trimisă', 'Văzută', 'În discuție', 'Răspuns final'].map((lbl, idx) => (
              <div key={lbl} className="space-y-1">
                <div
                  className={
                    'h-1.5 rounded-full ' +
                    (idx <= statusMeta.stepIndex
                      ? status === 'respinsa' && idx === 3
                        ? 'bg-rose-500'
                        : 'bg-[#6D28D9] dark:bg-[#C4B5FD]'
                      : 'bg-white/60 dark:bg-white/10')
                  }
                />
                <span className={idx <= statusMeta.stepIndex ? 'text-[var(--text)]' : 'text-[var(--text-subtle)]'}>
                  {lbl}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="mx-auto w-full max-w-[1360px] px-3 pb-24 pt-2 sm:px-6 lg:pb-8">
      {showRoleSwitch && (
        <div className="mb-3 flex gap-2">
          <button
            type="button"
            onClick={() => {
              setRoleView('employer');
              setSelectedThreadId('');
            }}
            className={
              'min-h-[40px] rounded-full px-4 text-xs font-bold transition ' +
              (roleView === 'employer'
                ? 'bg-[#0F172A] text-white dark:bg-[#F8FAFC] dark:text-[#0B1120]'
                : 'bg-[var(--surface-muted)] text-[var(--text-muted)]')
            }
          >
            Angajator ({employerThreads.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setRoleView('candidate');
              setSelectedThreadId('');
            }}
            className={
              'min-h-[40px] rounded-full px-4 text-xs font-bold transition ' +
              (roleView === 'candidate'
                ? 'bg-[#0F172A] text-white dark:bg-[#F8FAFC] dark:text-[#0B1120]'
                : 'bg-[var(--surface-muted)] text-[var(--text-muted)]')
            }
          >
            Candidat ({candidateThreads.length})
          </button>
        </div>
      )}

      {activeThreads.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-10 text-center">
          <MessageCircle className="mx-auto h-10 w-10 text-[var(--text-subtle)]" />
          <h2 className="mt-3 font-heading text-lg font-bold text-[var(--text)]">
            Aici apar aplicările, grupate pe job
          </h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {roleView === 'employer'
              ? 'Când candidații aplică la joburile firmei tale, discuțiile apar ordonat pe fiecare post.'
              : 'Aplică la un job prin Zoona și vei vedea conversația și statusul aplicării aici.'}
          </p>
          <Link
            href="/joburi"
            className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#2563EB] px-5 text-sm font-bold text-white"
          >
            Vezi joburile
          </Link>
        </div>
      ) : roleView === 'employer' ? (
        /* EMPLOYER 3-COLUMN DESKTOP / 3-SCREEN MOBILE */
        <div className="grid grid-cols-1 gap-4 lg:h-[calc(100dvh-13rem)] lg:min-h-[540px] lg:grid-cols-[310px_340px_minmax(0,1fr)]">
          {/* Column 1: Jobs Folders */}
          <section
            aria-label="Joburile tale"
            className={
              'flex flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] ' +
              (selectedJobId ? 'hidden lg:flex' : 'flex')
            }
          >
            <div className="border-b border-[var(--border)] px-4 py-3">
              <h2 className="font-heading text-sm font-extrabold text-[var(--text)]">
                Joburi cu aplicări ({employerJobGroups.length})
              </h2>
            </div>
            <div className="flex-1 divide-y divide-[var(--border)] overflow-y-auto">
              {employerJobGroups.map((g) => {
                const active = g.jobId === selectedJobId;
                return (
                  <button
                    key={g.jobId}
                    type="button"
                    onClick={() => {
                      setSelectedJobId(g.jobId);
                      setSelectedThreadId('');
                    }}
                    className={
                      'flex w-full items-start gap-3 p-3.5 text-left transition hover:bg-[var(--surface-muted)]/60 ' +
                      (active ? 'bg-[var(--primary-soft)]/70' : '')
                    }
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F5F3FF] text-[#6D28D9] dark:bg-[#2E1065] dark:text-[#C4B5FD]">
                      <Folder className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-bold text-[var(--text)]">{g.jobTitle}</p>
                        <span className="shrink-0 text-[11px] text-[var(--text-subtle)]">
                          {formatBucharestRelative(g.latestAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                        {g.threads.length} {g.threads.length === 1 ? 'candidat' : 'candidați'} ·{' '}
                        {g.lastMessageText}
                      </p>
                      <div className="mt-1.5 flex items-center gap-1.5">
                        {g.unread > 0 && (
                          <span className="rounded-full bg-[#2563EB] px-2 py-0.5 text-[10px] font-bold text-white">
                            {g.unread} necitite
                          </span>
                        )}
                        {(g.jobStatus === 'expired' || g.jobStatus === 'closed') && (
                          <span className="rounded-full bg-[var(--surface-muted)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
                            Expirat
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Column 2: Candidates for selected job */}
          <section
            aria-label="Candidații jobului"
            className={
              'flex flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] ' +
              (!selectedJobId || activeThread ? 'hidden lg:flex' : 'flex')
            }
          >
            <div className="border-b border-[var(--border)] p-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedJobId('')}
                  aria-label="Înapoi la joburi"
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text)] hover:bg-[var(--surface-muted)] lg:hidden"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <h2 className="truncate font-heading text-sm font-extrabold text-[var(--text)]">
                  {employerJobGroups.find((g) => g.jobId === selectedJobId)?.jobTitle || 'Alege un job'}
                </h2>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1">
                {(
                  [
                    { id: 'toti', l: 'Toți' },
                    { id: 'necitite', l: 'Necitite' },
                    { id: 'in_discutie', l: 'În discuție' },
                    { id: 'respinse', l: 'Respinse' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setCandidateFilter(f.id)}
                    className={
                      'min-h-[32px] rounded-full px-2.5 text-xs font-semibold transition ' +
                      (candidateFilter === f.id
                        ? 'bg-[#2563EB] text-white'
                        : 'bg-[var(--surface-muted)] text-[var(--text-muted)]')
                    }
                  >
                    {f.l}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 divide-y divide-[var(--border)] overflow-y-auto">
              {!selectedJobId ? (
                <p className="p-6 text-center text-sm text-[var(--text-muted)]">
                  Selectează un job din stânga ca să vezi candidații.
                </p>
              ) : candidatesForSelectedJob.length === 0 ? (
                <p className="p-6 text-center text-sm text-[var(--text-muted)]">
                  Niciun candidat în acest filtru.
                </p>
              ) : (
                candidatesForSelectedJob.map((th) => {
                  const st =
                    (th.applicationId ? appsById[th.applicationId]?.status : null) ||
                    th.applicationStatus;
                  const meta = st ? JOB_APP_STATUS_META[st] : null;
                  const isSel = th.id === selectedThreadId;
                  return (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => setSelectedThreadId(th.id)}
                      className={
                        'flex w-full items-start gap-3 p-3.5 text-left transition hover:bg-[var(--surface-muted)]/60 ' +
                        (isSel ? 'bg-[var(--primary-soft)]/70' : '')
                      }
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EFF6FF] text-xs font-extrabold text-[#1D4ED8] dark:bg-[#1E3A8A]/40 dark:text-[#93C5FD]">
                        {getCompanyInitials(th.candidateName)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-sm font-bold text-[var(--text)]">
                            {th.candidateName}
                          </p>
                          {th.unreadEmployer > 0 && (
                            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#2563EB]" />
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                          {th.lastMessageText}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {th.hasApplication && (
                            <span className="rounded-md bg-[#F5F3FF] px-1.5 py-0.5 text-[10px] font-bold text-[#6D28D9] dark:bg-[#2E1065] dark:text-[#C4B5FD]">
                              Aplicare
                            </span>
                          )}
                          {meta && (
                            <span className={'rounded-full px-2 py-0.5 text-[10px] font-bold ' + meta.badgeCls}>
                              {meta.label}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </section>

          {/* Column 3: Conversation */}
          <section
            aria-label="Conversație job"
            className={
              'flex flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] ' +
              (!activeThread ? 'hidden lg:flex' : 'flex')
            }
          >
            {!activeThread ? (
              <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                <MessageCircle className="h-10 w-10 text-[var(--text-subtle)]" />
                <p className="mt-2 text-sm text-[var(--text-muted)]">
                  Selectează un candidat pentru a vedea aplicarea și conversația.
                </p>
              </div>
            ) : (
              <>
                {/* Conversation Header (SINGLE SOURCE OF TRUTH status!) */}
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-3 py-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedThreadId('')}
                      aria-label="Înapoi la candidați"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[var(--text)] hover:bg-[var(--surface-muted)] lg:hidden"
                    >
                      <ArrowLeft className="h-5 w-5" />
                    </button>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-extrabold text-[var(--text)]">
                          {activeThread.candidateName}
                        </p>
                        {liveStatus && (
                          <span
                            className={
                              'rounded-full px-2 py-0.5 text-[11px] font-bold ' +
                              JOB_APP_STATUS_META[liveStatus].badgeCls
                            }
                          >
                            {JOB_APP_STATUS_META[liveStatus].label}
                          </span>
                        )}
                      </div>
                      <Link
                        href={'/joburi/' + activeThread.jobId}
                        className="block truncate text-xs font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
                      >
                        {activeThread.jobTitle} · Vezi job →
                      </Link>
                    </div>
                  </div>
                </div>

                {/* Messages Stream */}
                <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
                  {loadingMessages ? (
                    <div className="flex justify-center py-8">
                      <Loader2 className="h-6 w-6 animate-spin text-[#2563EB]" />
                    </div>
                  ) : (
                    messages.map((m) => {
                      if (m.type === 'application' && activeApp) {
                        return <div key={m.id}>{renderApplicationCard(activeApp, m.text)}</div>;
                      }
                      const mine = m.senderUid === currentUser.id;
                      return (
                        <div key={m.id} className={'flex ' + (mine ? 'justify-end' : 'justify-start')}>
                          <div
                            className={
                              'max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm ' +
                              (mine
                                ? 'bg-[#2563EB] text-white'
                                : 'bg-[var(--surface-muted)] text-[var(--text)]')
                            }
                          >
                            <p className="whitespace-pre-line">{m.text}</p>
                            <span
                              className={
                                'mt-1 block text-right text-[10px] ' +
                                (mine ? 'text-white/75' : 'text-[var(--text-subtle)]')
                              }
                            >
                              {formatBucharestTime(m.createdAt)}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Quick replies + Composer */}
                <div className="border-t border-[var(--border)] bg-[var(--surface)]/95 p-3">
                  <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1">
                    {QUICK_REPLIES_EMPLOYER.map((qr) => (
                      <button
                        key={qr}
                        type="button"
                        onClick={() => setDraft(qr)}
                        className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface-muted)]/60 px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-muted)]"
                      >
                        {qr}
                      </button>
                    ))}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSend();
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder="Scrie un mesaj candidatului..."
                      className="min-h-[44px] flex-1 rounded-full border border-[var(--border)] bg-[var(--surface-muted)]/50 px-4 text-base text-[var(--text)] focus:border-[#2563EB] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!draft.trim() || sending}
                      aria-label="Trimite mesajul"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#2563EB] text-white disabled:opacity-50"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  </form>
                </div>
              </>
            )}
          </section>
        </div>
      ) : (
        /* CANDIDATE 2-COLUMN DESKTOP / 2-SCREEN MOBILE */
        <div className="grid grid-cols-1 gap-4 lg:h-[calc(100dvh-13rem)] lg:min-h-[540px] lg:grid-cols-[360px_minmax(0,1fr)]">
          {/* Candidate Thread List */}
          <section
            aria-label="Aplicările și mesajele tale"
            className={
              'flex flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] ' +
              (activeThread ? 'hidden lg:flex' : 'flex')
            }
          >
            <div className="border-b border-[var(--border)] px-4 py-3">
              <h2 className="font-heading text-sm font-extrabold text-[var(--text)]">
                Conversații Joburi ({candidateThreads.length})
              </h2>
            </div>
            <div className="flex-1 divide-y divide-[var(--border)] overflow-y-auto">
              {candidateThreads.map((th) => {
                const st =
                  (th.applicationId ? appsById[th.applicationId]?.status : null) ||
                  th.applicationStatus;
                const meta = st ? JOB_APP_STATUS_META[st] : null;
                return (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => setSelectedThreadId(th.id)}
                    className={
                      'flex w-full items-start gap-3 p-3.5 text-left transition hover:bg-[var(--surface-muted)]/60 ' +
                      (th.id === selectedThreadId ? 'bg-[var(--primary-soft)]/70' : '')
                    }
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F5F3FF] text-xs font-extrabold text-[#6D28D9] dark:bg-[#2E1065] dark:text-[#C4B5FD]">
                      {getCompanyInitials(th.companyName)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-bold text-[var(--text)]">
                          {th.companyName}
                        </p>
                        <span className="shrink-0 text-[11px] text-[var(--text-subtle)]">
                          {formatBucharestRelative(th.lastMessageAt)}
                        </span>
                      </div>
                      <p className="truncate text-xs font-semibold text-[var(--text)]">
                        {th.jobTitle}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {th.hasApplication && (
                          <span className="rounded-md bg-[#F5F3FF] px-1.5 py-0.5 text-[10px] font-bold text-[#6D28D9] dark:bg-[#2E1065] dark:text-[#C4B5FD]">
                            Aplicare
                          </span>
                        )}
                        {meta && (
                          <span className={'rounded-full px-2 py-0.5 text-[10px] font-bold ' + meta.badgeCls}>
                            {meta.label}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Candidate Conversation */}
          <section
            aria-label="Conversație angajator"
            className={
              'flex flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] ' +
              (!activeThread ? 'hidden lg:flex' : 'flex')
            }
          >
            {!activeThread ? (
              <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                <Briefcase className="h-10 w-10 text-[var(--text-subtle)]" />
                <p className="mt-2 text-sm text-[var(--text-muted)]">
                  Selectează o aplicare pentru a vedea statusul și mesajele.
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2 border-b border-[var(--border)] px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => setSelectedThreadId('')}
                    aria-label="Înapoi"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[var(--text)] hover:bg-[var(--surface-muted)] lg:hidden"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-extrabold text-[var(--text)]">
                        {activeThread.companyName}
                      </p>
                      {liveStatus && (
                        <span
                          className={
                            'rounded-full px-2 py-0.5 text-[11px] font-bold ' +
                            JOB_APP_STATUS_META[liveStatus].badgeCls
                          }
                        >
                          {JOB_APP_STATUS_META[liveStatus].label}
                        </span>
                      )}
                    </div>
                    <Link
                      href={'/joburi/' + activeThread.jobId}
                      className="block truncate text-xs font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
                    >
                      {activeThread.jobTitle} · Vezi job →
                    </Link>
                  </div>
                </div>

                <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
                  {loadingMessages ? (
                    <div className="flex justify-center py-8">
                      <Loader2 className="h-6 w-6 animate-spin text-[#2563EB]" />
                    </div>
                  ) : (
                    messages.map((m) => {
                      if (m.type === 'application' && activeApp) {
                        return <div key={m.id}>{renderApplicationCard(activeApp, m.text)}</div>;
                      }
                      const mine = m.senderUid === currentUser.id;
                      return (
                        <div key={m.id} className={'flex ' + (mine ? 'justify-end' : 'justify-start')}>
                          <div
                            className={
                              'max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm ' +
                              (mine
                                ? 'bg-[#2563EB] text-white'
                                : 'bg-[var(--surface-muted)] text-[var(--text)]')
                            }
                          >
                            <p className="whitespace-pre-line">{m.text}</p>
                            <span
                              className={
                                'mt-1 block text-right text-[10px] ' +
                                (mine ? 'text-white/75' : 'text-[var(--text-subtle)]')
                              }
                            >
                              {formatBucharestTime(m.createdAt)}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="border-t border-[var(--border)] bg-[var(--surface)]/95 p-3">
                  <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1">
                    {QUICK_REPLIES_CANDIDATE.map((qr) => (
                      <button
                        key={qr}
                        type="button"
                        onClick={() => setDraft(qr)}
                        className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface-muted)]/60 px-3 py-1.5 text-xs font-medium text-[var(--text)]"
                      >
                        {qr}
                      </button>
                    ))}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSend();
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder="Scrie un mesaj firmei..."
                      className="min-h-[44px] flex-1 rounded-full border border-[var(--border)] bg-[var(--surface-muted)]/50 px-4 text-base text-[var(--text)] focus:border-[#2563EB] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!draft.trim() || sending}
                      aria-label="Trimite mesajul"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#2563EB] text-white disabled:opacity-50"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  </form>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* CV Snapshot Modal */}
      {cvModalApp && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="CV-ul trimis în aplicare"
          onClick={() => setCvModalApp(null)}
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2 border-b border-[var(--border)] pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#6D28D9] dark:text-[#C4B5FD]">
                  CV trimis la aplicare · {cvModalApp.jobTitle}
                </p>
                <h2 className="mt-1 font-heading text-2xl font-extrabold text-[var(--text)]">
                  {cvModalApp.cvSnapshot.personal.fullName}
                </h2>
                <p className="text-sm text-[var(--text-muted)]">
                  {cvModalApp.cvSnapshot.personal.title}
                  {cvModalApp.cvSnapshot.personal.city ? ' · ' + cvModalApp.cvSnapshot.personal.city : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCvModalApp(null)}
                aria-label="Închide CV"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--text)] hover:bg-[var(--surface-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-sm">
              <div className="flex flex-wrap gap-3 text-[var(--text-muted)]">
                {cvModalApp.cvSnapshot.personal.phone && (
                  <span>Tel: {cvModalApp.cvSnapshot.personal.phone}</span>
                )}
                {cvModalApp.cvSnapshot.personal.email && (
                  <span>Email: {cvModalApp.cvSnapshot.personal.email}</span>
                )}
                <span>Disponibil: {cvModalApp.cvSnapshot.personal.availability}</span>
              </div>

              {cvModalApp.cvSnapshot.experience.length > 0 && (
                <div>
                  <h3 className="font-bold text-[var(--text)]">Experiență</h3>
                  <ul className="mt-1.5 space-y-2">
                    {cvModalApp.cvSnapshot.experience.map((e) => (
                      <li key={e.id} className="rounded-xl bg-[var(--surface-muted)]/60 p-3">
                        <p className="font-semibold text-[var(--text)]">
                          {e.role} · {e.company}
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          {e.startDate}
                          {e.city ? ' · ' + e.city : ''}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {cvModalApp.cvSnapshot.education.length > 0 && (
                <div>
                  <h3 className="font-bold text-[var(--text)]">Studii</h3>
                  <ul className="mt-1.5 space-y-1">
                    {cvModalApp.cvSnapshot.education.map((edu) => (
                      <li key={edu.id}>
                        <span className="font-semibold text-[var(--text)]">{edu.degree}</span> —{' '}
                        {edu.institution} ({edu.period})
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {cvModalApp.cvSnapshot.skills.length > 0 && (
                <div>
                  <h3 className="font-bold text-[var(--text)]">Competențe</h3>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {cvModalApp.cvSnapshot.skills.map((sk) => (
                      <span
                        key={sk}
                        className="rounded-full bg-[var(--surface-muted)] px-2.5 py-1 text-xs font-semibold text-[var(--text)]"
                      >
                        {sk}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
