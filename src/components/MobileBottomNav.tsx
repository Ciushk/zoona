'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Briefcase,
  Building2,
  ExternalLink,
  FileText,
  Heart,
  Home,
  Loader2,
  MessageCircle,
  Plus,
  Send,
  User,
  Users,
} from 'lucide-react';
import { useMarketplace } from './MarketplaceProvider';
import {
  emitJobDockAction,
  onJobDockState,
  type JobDockState,
} from '@/lib/jobs-dock-bridge';

const DEFAULT_DOCK_STATE: JobDockState = { mode: 'default' };

export function MobileBottomNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { favorites, unreadMessagesCount, currentUser, authModalOpen } = useMarketplace();
  const [tapBurstKey, setTapBurstKey] = useState(0);
  const [isBursting, setIsBursting] = useState(false);
  const [overlayHidden, setOverlayHidden] = useState(false);
  const [mesajeChatOpen, setMesajeChatOpen] = useState(false);
  const [jobDock, setJobDock] = useState<JobDockState>(DEFAULT_DOCK_STATE);

  const unreadCount = currentUser ? unreadMessagesCount : 0;

  const isHome = pathname === '/';
  const isFav = pathname.startsWith('/favorite');
  const isPublish = pathname.startsWith('/publica');
  const isJobPublish = pathname.startsWith('/joburi/publica');
  const isMsg = pathname.startsWith('/mesaje');
  const isAcc = pathname.startsWith('/cont');

  const isJobsArea =
    pathname.startsWith('/joburi') ||
    pathname.startsWith('/cont/job') ||
    (pathname.startsWith('/cont/cv') && jobDock.mode === 'cv_return');

  const isEmployerUser =
    currentUser?.accountType === 'business' &&
    currentUser?.businessProfile?.verificationStatus === 'verified';

  useEffect(() => {
    if (!isBursting) return;
    const t = setTimeout(() => setIsBursting(false), 500);
    return () => clearTimeout(t);
  }, [isBursting, tapBurstKey]);

  useEffect(() => {
    setJobDock(DEFAULT_DOCK_STATE);
  }, [pathname]);

  useEffect(() => {
    const onOverlayToggle = (event: Event) => {
      const open = Boolean((event as CustomEvent<{ open?: boolean }>).detail?.open);
      setOverlayHidden(open);
    };
    const onMesajeChatOpen = (event: Event) => {
      const open = Boolean((event as CustomEvent<{ open?: boolean }>).detail?.open);
      setMesajeChatOpen(open);
    };
    const unsubJobDock = onJobDockState((state) => setJobDock(state));
    window.addEventListener('zoona:overlay-toggle', onOverlayToggle);
    window.addEventListener('zoona:mesaje-chat-open', onMesajeChatOpen);
    return () => {
      unsubJobDock();
      window.removeEventListener('zoona:overlay-toggle', onOverlayToggle);
      window.removeEventListener('zoona:mesaje-chat-open', onMesajeChatOpen);
    };
  }, []);

  const triggerTapBurst = () => {
    setTapBurstKey((k) => k + 1);
    setIsBursting(true);
  };

  const isDockHidden = authModalOpen || overlayHidden;
  const hideMobileDockOnListing =
    pathname.startsWith('/anunt/') ||
    pathname.startsWith('/publica') ||
    isJobPublish ||
    (isMsg && mesajeChatOpen);

  const dockVisibilityClass = isDockHidden
    ? 'translate-y-24 opacity-0 pointer-events-none'
    : 'translate-y-0 opacity-100';

  const isContextualActionMode =
    isJobsArea &&
    (jobDock.mode === 'job_detail' ||
      jobDock.mode === 'apply_sheet' ||
      jobDock.mode === 'no_cv_sheet' ||
      jobDock.mode === 'cv_return');

  const renderJobContextualInner = (isDesktop: boolean) => {
    if (jobDock.mode === 'apply_sheet' || jobDock.mode === 'no_cv_sheet') {
      return (
        <div key={jobDock.mode} className="flex w-full items-center gap-2 zoona-dock-swap">
          <button
            type="button"
            onClick={() => emitJobDockAction('back')}
            aria-label="Înapoi"
            className="flex h-11 min-h-[44px] w-11 min-w-[44px] shrink-0 items-center justify-center rounded-full text-[var(--text)] transition hover:bg-[var(--surface-muted)] active:scale-95"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            disabled={jobDock.primaryDisabled || jobDock.primaryLoading}
            onClick={() => emitJobDockAction('primary')}
            className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-[#2563EB] px-5 text-[15px] font-bold text-white shadow-sm transition hover:bg-[#1D4ED8] active:scale-[0.98] disabled:opacity-60"
          >
            {jobDock.primaryLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            <span>
              {jobDock.primaryLabel ||
                (jobDock.mode === 'no_cv_sheet' ? 'Creează CV-ul meu' : 'Trimite aplicarea')}
            </span>
          </button>
        </div>
      );
    }

    if (jobDock.mode === 'cv_return') {
      return (
        <div key="cv_return" className="flex w-full items-center gap-2 zoona-dock-swap">
          <button
            type="button"
            onClick={() =>
              jobDock.backHref ? router.push(jobDock.backHref) : emitJobDockAction('back')
            }
            className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--surface-muted)] active:scale-95"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Job</span>
          </button>
          <button
            type="button"
            disabled={jobDock.primaryLoading}
            onClick={() => emitJobDockAction('primary')}
            className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-[#2563EB] px-5 text-[15px] font-bold text-white shadow-sm transition hover:bg-[#1D4ED8] active:scale-[0.98] disabled:opacity-60"
          >
            {jobDock.primaryLoading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{jobDock.primaryLabel || 'Salvează și revino la job'}</span>
          </button>
        </div>
      );
    }

    const isExpired = jobDock.primaryVariant === 'expired';
    const isApplied = jobDock.primaryVariant === 'applied';
    const primaryCls = isExpired
      ? 'bg-[var(--surface-muted)] text-[var(--text-muted)] cursor-not-allowed'
      : isApplied
      ? 'bg-[#F5F3FF] text-[#6D28D9] ring-1 ring-[#6D28D9]/30 hover:bg-[#EDE9FE] dark:bg-[#2E1065] dark:text-[#C4B5FD]'
      : 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]';

    return (
      <div
        key="job_detail"
        className={'flex items-center gap-2 zoona-dock-swap ' + (isDesktop ? 'min-w-[380px]' : 'w-full')}
      >
        <button
          type="button"
          onClick={() =>
            jobDock.backHref ? router.push(jobDock.backHref) : router.push('/joburi')
          }
          aria-label="Înapoi la joburi"
          className="flex h-11 min-h-[44px] w-11 min-w-[44px] shrink-0 items-center justify-center rounded-full text-[var(--text)] transition hover:bg-[var(--surface-muted)] active:scale-95"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        {jobDock.primaryVariant !== 'employer' && (
          <button
            type="button"
            onClick={() => emitJobDockAction('save')}
            aria-label={jobDock.saved ? 'Elimină de la salvate' : 'Salvează jobul'}
            aria-pressed={Boolean(jobDock.saved)}
            className={
              'flex h-11 min-h-[44px] w-11 min-w-[44px] shrink-0 items-center justify-center rounded-full transition active:scale-95 ' +
              (jobDock.saved
                ? 'bg-[#FEF2F2] text-[#DC2626] dark:bg-[#7F1D1D]/40 dark:text-[#FCA5A5]'
                : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]')
            }
          >
            <Heart className={'h-5 w-5 ' + (jobDock.saved ? 'fill-current' : '')} />
          </button>
        )}

        <button
          type="button"
          disabled={isExpired || jobDock.primaryDisabled || jobDock.primaryLoading}
          onClick={() => emitJobDockAction('primary')}
          className={'flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full px-5 text-[15px] font-bold shadow-sm transition active:scale-[0.98] ' + primaryCls}
        >
          {jobDock.primaryLoading && <Loader2 className="h-4 w-4 animate-spin" />}
          <span className="truncate">{jobDock.primaryLabel || 'Aplică'}</span>
          {jobDock.primaryExternal && !isExpired && <ExternalLink className="h-4 w-4 shrink-0" />}
        </button>

        {isExpired && jobDock.secondaryHref && (
          <Link
            href={jobDock.secondaryHref}
            className="flex min-h-[44px] shrink-0 items-center rounded-full bg-[var(--primary-soft)] px-3.5 text-xs font-bold text-[var(--primary)]"
          >
            {jobDock.secondaryLabel || 'Similare'}
          </Link>
        )}
      </div>
    );
  };

  const renderJobsTabs = (isDesktop: boolean) => {
    const onJobsList = pathname === '/joburi';
    const onSaved = pathname === '/cont/job' && typeof window !== 'undefined' && window.location.search.includes('tab=salvate');
    const onApps = pathname === '/cont/job' && !onSaved;
    const onEmployerPanel = pathname.startsWith('/joburi/angajator');

    const tabs = isEmployerUser
      ? [
          { href: '/joburi', label: 'Joburi', icon: Briefcase, active: onJobsList, center: false, badge: 0 },
          { href: '/joburi/angajator?tab=candidati', label: 'Candidați', icon: Users, active: onEmployerPanel, center: false, badge: 0 },
          { href: '/joburi/publica', label: 'Publică job', icon: Plus, active: isJobPublish, center: true, badge: 0 },
          { href: '/mesaje?tab=joburi', label: 'Mesaje', icon: MessageCircle, active: isMsg, center: false, badge: unreadCount },
          { href: '/joburi/angajator?tab=firma', label: 'Firma', icon: Building2, active: false, center: false, badge: 0 },
        ]
      : [
          { href: '/joburi', label: 'Joburi', icon: Briefcase, active: onJobsList, center: false, badge: 0 },
          { href: '/cont/job?tab=salvate', label: 'Salvate', icon: Heart, active: onSaved, center: false, badge: 0 },
          { href: '/cont/job', label: 'Aplicări', icon: FileText, active: onApps, center: true, badge: 0 },
          { href: '/mesaje?tab=joburi', label: 'Mesaje', icon: MessageCircle, active: isMsg, center: false, badge: unreadCount },
          { href: '/cont/cv', label: 'Cont job', icon: User, active: pathname.startsWith('/cont/cv'), center: false, badge: 0 },
        ];

    if (!isDesktop) {
      return (
        <div className="grid grid-cols-5 items-center gap-1 zoona-dock-swap">
          {tabs.map((t) => {
            const Icon = t.icon;
            if (t.center) {
              return (
                <Link
                  key={t.label}
                  href={t.href}
                  aria-label={t.label}
                  aria-current={t.active ? 'page' : undefined}
                  onClick={() => triggerTapBurst()}
                  className="group relative flex min-h-[44px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-full bg-[#FF643C] px-1.5 py-1 text-[0.6875rem] font-bold leading-tight text-white shadow-sm transition-transform duration-75 hover:bg-[#E8542E] active:scale-95"
                >
                  <Icon className="h-5 w-5 shrink-0 stroke-[2.25]" />
                  <span className="max-w-full truncate max-[340px]:sr-only [[data-zoom='large']_&]:sr-only">
                    {t.label}
                  </span>
                </Link>
              );
            }
            return (
              <Link
                key={t.label}
                href={t.href}
                aria-label={t.label}
                aria-current={t.active ? 'page' : undefined}
                className={
                  'relative flex min-h-[44px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1 text-[0.6875rem] font-semibold leading-tight transition-transform duration-75 active:scale-95 ' +
                  (t.active
                    ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]')
                }
              >
                <Icon className="h-5 w-5 shrink-0" />
                {t.badge > 0 && (
                  <span className="absolute right-2 top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[9px] font-bold text-[var(--accent-fg)]">
                    {t.badge}
                  </span>
                )}
                <span className="max-w-full truncate max-[340px]:sr-only [[data-zoom='large']_&]:sr-only">
                  {t.label}
                </span>
              </Link>
            );
          })}
        </div>
      );
    }

    return (
      <div className="flex items-center gap-1 zoona-dock-swap">
        {tabs.map((t) => {
          const Icon = t.icon;
          if (t.center) {
            return (
              <Link
                key={t.label}
                href={t.href}
                aria-label={t.label}
                aria-current={t.active ? 'page' : undefined}
                className="group mx-0.5 flex min-h-[44px] items-center gap-2 rounded-full bg-[#FF643C] px-5 py-2 text-[0.9375rem] font-semibold text-white shadow-sm transition-transform duration-75 hover:bg-[#E8542E] active:scale-95"
              >
                <Icon className="h-5 w-5 shrink-0 stroke-[2.25]" />
                <span>{t.label}</span>
              </Link>
            );
          }
          return (
            <Link
              key={t.label}
              href={t.href}
              aria-label={t.label}
              aria-current={t.active ? 'page' : undefined}
              className={
                'relative flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2 text-[0.9375rem] font-semibold transition-transform duration-75 active:scale-95 ' +
                (t.active
                  ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                  : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]')
              }
            >
              <Icon className="h-5 w-5 shrink-0" />
              <span>{t.label}</span>
              {t.badge > 0 && (
                <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[var(--accent)] px-1.5 text-[11px] font-bold text-[var(--accent-fg)]">
                  {t.badge}
                </span>
              )}
            </Link>
          );
        })}
      </div>
    );
  };

  return (
    <>
      {/* Mobile (< 1024px) Floating Glass Dock */}
      <nav
        aria-label="Navigare rapidă mobilă"
        className={
          (hideMobileDockOnListing ? 'hidden ' : '') +
          'zoona-glass-dock zoona-dock-mobile-pos fixed left-3 right-3 z-40 mx-auto max-w-[440px] rounded-full p-1.5 transition-all duration-200 ease-out lg:hidden ' +
          dockVisibilityClass
        }
      >
        {isContextualActionMode ? (
          renderJobContextualInner(false)
        ) : isJobsArea ? (
          renderJobsTabs(false)
        ) : (
          <div className="grid grid-cols-5 items-center gap-1">
            <Link
              href="/"
              prefetch={true}
              aria-label="Acasă"
              aria-current={isHome ? 'page' : undefined}
              className={
                'flex min-h-[44px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1 text-[0.6875rem] font-semibold leading-tight transition-transform duration-75 active:scale-95 ' +
                (isHome
                  ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]')
              }
            >
              <Home className="h-5 w-5 shrink-0" />
              <span className="max-w-full truncate max-[340px]:sr-only [[data-zoom='large']_&]:sr-only">
                Acasă
              </span>
            </Link>

            <Link
              href="/favorite"
              prefetch={true}
              aria-label="Favorite"
              aria-current={isFav ? 'page' : undefined}
              className={
                'relative flex min-h-[44px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1 text-[0.6875rem] font-semibold leading-tight transition-transform duration-75 active:scale-95 ' +
                (isFav
                  ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]')
              }
            >
              <Heart className="h-5 w-5 shrink-0" />
              {favorites.length > 0 && (
                <span className="absolute right-2.5 top-1 h-2 w-2 rounded-full bg-[var(--primary)]" />
              )}
              <span className="max-w-full truncate max-[340px]:sr-only [[data-zoom='large']_&]:sr-only">
                Favorite
              </span>
            </Link>

            <Link
              href="/publica"
              prefetch={true}
              aria-label="Vinde"
              aria-current={isPublish ? 'page' : undefined}
              onClick={() => triggerTapBurst()}
              className="group relative flex min-h-[44px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-full bg-[#FF643C] px-1.5 py-1 text-[0.6875rem] font-bold leading-tight text-white shadow-sm transition-transform duration-75 hover:bg-[#E8542E] active:scale-95"
            >
              {isBursting && (
                <span
                  key={tapBurstKey}
                  aria-hidden="true"
                  className="zoona-vinde-ripple pointer-events-none absolute inset-0 rounded-full border-2 border-[#FF643C]"
                />
              )}
              <Plus
                className={
                  'h-5 w-5 shrink-0 stroke-[2.5] transition-transform duration-300 ' +
                  (isBursting ? 'rotate-90 scale-110' : 'group-active:rotate-90')
                }
              />
              <span className="max-w-full truncate max-[340px]:sr-only [[data-zoom='large']_&]:sr-only">
                Vinde
              </span>
            </Link>

            <Link
              href="/mesaje"
              prefetch={true}
              aria-label="Mesaje"
              aria-current={isMsg ? 'page' : undefined}
              className={
                'relative flex min-h-[44px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1 text-[0.6875rem] font-semibold leading-tight transition-transform duration-75 active:scale-95 ' +
                (isMsg
                  ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]')
              }
            >
              <MessageCircle className="h-5 w-5 shrink-0" />
              {unreadCount > 0 && (
                <span className="absolute right-2 top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[9px] font-bold text-[var(--accent-fg)]">
                  {unreadCount}
                </span>
              )}
              <span className="max-w-full truncate max-[340px]:sr-only [[data-zoom='large']_&]:sr-only">
                Mesaje
              </span>
            </Link>

            <Link
              href="/cont"
              prefetch={true}
              aria-label="Cont"
              aria-current={isAcc ? 'page' : undefined}
              className={
                'flex min-h-[44px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1 text-[0.6875rem] font-semibold leading-tight transition-transform duration-75 active:scale-95 ' +
                (isAcc
                  ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]')
              }
            >
              <User className="h-5 w-5 shrink-0" />
              <span className="max-w-full truncate max-[340px]:sr-only [[data-zoom='large']_&]:sr-only">
                Cont
              </span>
            </Link>
          </div>
        )}
      </nav>

      {/* Desktop (>= 1024px) Centered Floating Glass Dock */}
      <nav
        aria-label="Navigare rapidă desktop"
        className={
          (isPublish || isJobPublish ? 'hidden ' : 'hidden lg:flex ') +
          'zoona-glass-dock fixed bottom-4 left-1/2 z-40 min-h-[56px] w-max -translate-x-1/2 items-center gap-1 rounded-full p-1.5 transition-all duration-200 ease-out ' +
          dockVisibilityClass
        }
      >
        {isContextualActionMode ? (
          renderJobContextualInner(true)
        ) : isJobsArea ? (
          renderJobsTabs(true)
        ) : (
          <>
            <Link
              href="/"
              prefetch={true}
              aria-label="Acasă"
              aria-current={isHome ? 'page' : undefined}
              className={
                'flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2 text-[0.9375rem] font-semibold transition-transform duration-75 active:scale-95 ' +
                (isHome
                  ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                  : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]')
              }
            >
              <Home className="h-5 w-5 shrink-0" />
              <span>Acasă</span>
            </Link>

            <Link
              href="/favorite"
              prefetch={true}
              aria-label="Favorite"
              aria-current={isFav ? 'page' : undefined}
              className={
                'relative flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2 text-[0.9375rem] font-semibold transition-transform duration-75 active:scale-95 ' +
                (isFav
                  ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                  : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]')
              }
            >
              <Heart className="h-5 w-5 shrink-0" />
              <span>Favorite</span>
              {favorites.length > 0 && (
                <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[var(--primary)] px-1.5 text-[11px] font-bold text-white">
                  {favorites.length}
                </span>
              )}
            </Link>

            <Link
              href="/publica"
              prefetch={true}
              aria-label="Vinde"
              aria-current={isPublish ? 'page' : undefined}
              onClick={() => triggerTapBurst()}
              className={
                'group mx-0.5 flex min-h-[44px] items-center gap-2 rounded-full bg-[#FF643C] px-5 py-2 text-[0.9375rem] font-semibold text-white shadow-sm transition-transform duration-75 hover:bg-[#E8542E] active:scale-95 ' +
                (isPublish ? 'ring-2 ring-[#FF643C]/40' : '')
              }
            >
              <Plus
                className={
                  'h-5 w-5 shrink-0 stroke-[2.5] transition-transform duration-300 ' +
                  (isBursting ? 'rotate-90 scale-110' : 'group-hover:rotate-90')
                }
              />
              <span>Vinde</span>
            </Link>

            <Link
              href="/mesaje"
              prefetch={true}
              aria-label="Mesaje"
              aria-current={isMsg ? 'page' : undefined}
              className={
                'relative flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2 text-[0.9375rem] font-semibold transition-transform duration-75 active:scale-95 ' +
                (isMsg
                  ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                  : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]')
              }
            >
              <MessageCircle className="h-5 w-5 shrink-0" />
              <span>Mesaje</span>
              {unreadCount > 0 && (
                <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[var(--accent)] px-1.5 text-[11px] font-bold text-[var(--accent-fg)]">
                  {unreadCount}
                </span>
              )}
            </Link>

            <Link
              href="/cont"
              prefetch={true}
              aria-label="Cont"
              aria-current={isAcc ? 'page' : undefined}
              className={
                'flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2 text-[0.9375rem] font-semibold transition-transform duration-75 active:scale-95 ' +
                (isAcc
                  ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                  : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]')
              }
            >
              <User className="h-5 w-5 shrink-0" />
              <span>Cont</span>
            </Link>
          </>
        )}
      </nav>
    </>
  );
}
