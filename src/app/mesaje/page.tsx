'use client';

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Flag,
  Loader2,
  MessageCircle,
  MoreVertical,
  Send,
  Shield,
  ShieldAlert,
  Star,
  X,
} from 'lucide-react';
import { CHAT_REPORT_REASONS, CHAT_SAFETY_WARNING_TEXT } from '@/lib/anti-spam';
import { formatPrice, formatRelativeTimeRo, getInitials } from '@/lib/diacritics';
import { isTransactionWindowOpen } from '@/lib/ratings';
import { DEMO_CURRENT_USER_ID } from '@/lib/seed-data';
import { useMarketplace } from '@/components/MarketplaceProvider';
import { MarkSoldModal } from '@/components/MarkSoldModal';

function MessagesContent() {
  const searchParams = useSearchParams();
  const initialConvId = searchParams.get('c');

  const {
    conversations,
    messages,
    transactions,
    getListingById,
    getUserById,
    currentUser,
    openAuthModal,
    sendReplyInConversation,
    blockChatUser,
    reportChatUser,
    revealConversationProfile,
  } = useMarketplace();

  const [markSoldListingId, setMarkSoldListingId] = useState<string | null>(null);
  const [markSoldBuyerId, setMarkSoldBuyerId] = useState<string | null>(null);

  const [safetyMenuOpen, setSafetyMenuOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState<string>(CHAT_REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);
  const [blockingBusy, setBlockingBusy] = useState(false);

  const [sendingMsg, setSendingMsg] = useState(false);
  const [sendError, setSendError] = useState<{ message: string; code?: string } | null>(null);

  const sortedConvs = useMemo(
    () =>
      [...conversations].sort(
        (a, b) => new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime()
      ),
    [conversations]
  );

  const [activeId, setActiveId] = useState<string>(initialConvId || sortedConvs[0]?.id || '');
  const [draft, setDraft] = useState('');

  const activeConv = sortedConvs.find((c) => c.id === activeId) || sortedConvs[0];
  const activeMessages = useMemo(
    () => messages.filter((m) => m.conversation_id === activeConv?.id),
    [messages, activeConv]
  );
  const myId = currentUser?.id || DEMO_CURRENT_USER_ID;

  const activeOtherUserId = activeConv
    ? activeConv.seller_id === myId
      ? activeConv.buyer_id
      : activeConv.seller_id
    : '';
  const isOtherBlocked = Boolean(
    activeOtherUserId && currentUser?.blockedUsers?.includes(activeOtherUserId)
  );
  const isMyChatRestricted = Boolean(currentUser?.banned || currentUser?.chatSuspended);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !draft.trim() || sendingMsg) return;
    setSendError(null);
    setSendingMsg(true);
    try {
      const res = await sendReplyInConversation(activeConv.id, draft);
      if (res.ok) {
        setDraft('');
      } else if (res.error) {
        setSendError({ message: res.error, code: res.code });
      }
    } finally {
      setSendingMsg(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !activeOtherUserId || submittingReport) return;
    setSubmittingReport(true);
    try {
      const res = await reportChatUser({
        reportedUserId: activeOtherUserId,
        conversationId: activeConv.id,
        listingId: activeConv.listing_id,
        reason: reportReason,
        details: reportDetails.trim() || undefined,
      });
      if (res.ok) {
        setReportModalOpen(false);
        setReportDetails('');
        setReportReason(CHAT_REPORT_REASONS[0]);
      }
    } finally {
      setSubmittingReport(false);
    }
  };

  const handleToggleBlock = async () => {
    if (!activeOtherUserId || blockingBusy) return;
    setSafetyMenuOpen(false);
    setBlockingBusy(true);
    try {
      await blockChatUser(activeOtherUserId, isOtherBlocked);
    } finally {
      setBlockingBusy(false);
    }
  };

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-lg px-4 py-14 text-center">
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-8 shadow-sm">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)]">
            <MessageCircle className="h-7 w-7" />
          </span>
          <h1 className="mt-4 font-heading text-2xl font-extrabold text-[var(--text)]">
            Intră în cont pentru a vedea mesajele
          </h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Conversațiile tale cu vânzătorii și cumpărătorii sunt disponibile după autentificare.
          </p>
          <button
            type="button"
            onClick={() => openAuthModal()}
            className="mt-6 w-full rounded-xl bg-[var(--primary)] py-3.5 text-sm font-bold text-white transition hover:bg-[var(--primary-hover)]"
          >
            Intră în cont
          </button>
        </div>
      </div>
    );
  }

  if (sortedConvs.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <MessageCircle className="mx-auto h-10 w-10 text-[var(--text-subtle)]" />
        <h1 className="mt-3 font-heading text-xl font-bold">Încă nu ai mesaje</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Când scrii unui vânzător dintr-un anunț, conversația va apărea aici în timp real.
        </p>
        <Link
          href="/anunturi"
          className="mt-5 inline-block rounded-xl bg-[var(--primary)] px-5 py-2.5 text-sm font-bold text-white"
        >
          Explorează anunțuri
        </Link>
      </div>
    );
  }

  const activeListing = activeConv ? getListingById(activeConv.listing_id) : undefined;
  const activeOtherUser = activeOtherUserId ? getUserById(activeOtherUserId) : undefined;
  const activeOtherLabel =
    activeConv?.sellerProfileRevealed === false && activeConv.buyer_id === myId
      ? 'Vânzător privat'
      : activeOtherUser?.name || 'Utilizator Zoona';

  return (
    <div className="mx-auto max-w-6xl px-3 py-4 sm:px-6 sm:py-6">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="font-heading text-2xl font-extrabold text-[var(--text)]">Mesaje</h1>
      </div>

      <div className="grid min-h-[540px] grid-cols-1 overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-sm md:grid-cols-[320px_1fr]">
        {/* Conversations list */}
        <aside className="border-b border-[var(--border)] md:border-b-0 md:border-r">
          <div className="divide-y divide-[var(--border)]">
            {sortedConvs.map((conv) => {
              const listing = getListingById(conv.listing_id);
              const otherId = conv.seller_id === myId ? conv.buyer_id : conv.seller_id;
              const other = getUserById(otherId);
              const isMaskedSeller = conv.sellerProfileRevealed === false && conv.buyer_id === myId;
              const displayOtherName = isMaskedSeller
                ? 'Vânzător privat'
                : other?.name || 'Utilizator Zoona';
              const lastMsg = messages.filter((m) => m.conversation_id === conv.id).slice(-1)[0];
              const isSelected = conv.id === activeConv?.id;
              const blockedConv = Boolean(currentUser.blockedUsers?.includes(otherId));

              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => {
                    setActiveId(conv.id);
                    setSafetyMenuOpen(false);
                    setSendError(null);
                  }}
                  className={`flex w-full items-start gap-3 p-3.5 text-left transition ${
                    isSelected ? 'bg-[var(--primary-soft)]' : 'hover:bg-[var(--surface-muted)]'
                  }`}
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-muted)] font-heading text-sm font-bold text-[var(--primary)]">
                    {isMaskedSeller ? 'V' : other ? getInitials(other.name) : 'Z'}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-bold text-[var(--text)]">
                        {displayOtherName}
                        {blockedConv && (
                          <span className="ml-1.5 rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                            Blocat
                          </span>
                        )}
                      </p>
                      <span className="shrink-0 text-[10px] text-[var(--text-subtle)]">
                        {formatRelativeTimeRo(conv.last_message_at)}
                      </span>
                    </div>
                    <p className="truncate text-xs font-medium text-[var(--primary)]">
                      {listing?.title || 'Anunț'}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                      {lastMsg?.text || 'Conversație deschisă'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Active thread */}
        <div className="flex flex-col">
          {/* Header */}
          {activeConv && (
            <div className="relative flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-3.5 py-3 sm:px-4">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                {activeListing ? (
                  <img
                    src={activeListing.images[0]?.url || '/images/iphone_14_pro.jpg'}
                    alt={activeListing.title}
                    className="h-11 w-14 shrink-0 rounded-lg object-cover"
                  />
                ) : (
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-soft)] font-heading text-sm font-bold text-[var(--primary)]">
                    {getInitials(activeOtherLabel)}
                  </div>
                )}
                <div className="min-w-0">
                  {activeListing ? (
                    <Link
                      href={`/anunt/${activeListing.slug}-${activeListing.id}`}
                      className="block truncate text-sm font-bold text-[var(--text)] hover:text-[var(--primary)]"
                    >
                      {activeListing.title}
                    </Link>
                  ) : (
                    <p className="truncate text-sm font-bold text-[var(--text)]">
                      {activeOtherLabel}
                    </p>
                  )}
                  <p className="truncate text-xs text-[var(--text-muted)]">
                    {activeOtherLabel}
                    {activeListing
                      ? ` · ${formatPrice(activeListing.price, activeListing.currency)}`
                      : ''}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {activeListing &&
                  currentUser.id === activeListing.user_id &&
                  activeListing.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMarkSoldListingId(activeListing.id);
                        setMarkSoldBuyerId(activeConv.buyer_id);
                      }}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-2.5 py-2 text-xs font-bold text-white transition hover:bg-[var(--primary-hover)] sm:px-3"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Marchează vândut</span>
                      <span className="sm:hidden">Vândut</span>
                    </button>
                  )}

                {/* Safety menu button (Raportează țeapă / Blochează) */}
                {activeOtherUserId && (
                  <div className="relative">
                    <button
                      type="button"
                      id="chat-safety-menu-btn"
                      aria-label="Siguranță: raportează sau blochează utilizatorul"
                      aria-expanded={safetyMenuOpen}
                      onClick={() => setSafetyMenuOpen((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 py-2 text-xs font-bold text-[var(--text-muted)] transition hover:border-[var(--danger)]/50 hover:text-[var(--danger)]"
                    >
                      <Shield className="h-4 w-4" />
                      <MoreVertical className="h-3.5 w-3.5" />
                    </button>

                    {safetyMenuOpen && (
                      <>
                        <div
                          className="fixed inset-0 z-20"
                          onClick={() => setSafetyMenuOpen(false)}
                        />
                        <div
                          id="chat-safety-dropdown"
                          className="absolute right-0 top-full z-30 mt-1.5 w-56 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-xl"
                        >
                          <button
                            type="button"
                            id="chat-report-scam-btn"
                            onClick={() => {
                              setSafetyMenuOpen(false);
                              setReportModalOpen(true);
                            }}
                            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-bold text-[var(--danger)] transition hover:bg-[var(--danger-bg)]"
                          >
                            <Flag className="h-4 w-4 shrink-0" />
                            <span>Raportează țeapă / spam</span>
                          </button>
                          <button
                            type="button"
                            id="chat-block-user-btn"
                            disabled={blockingBusy}
                            onClick={() => void handleToggleBlock()}
                            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-bold text-[var(--text)] transition hover:bg-[var(--surface-muted)] disabled:opacity-60"
                          >
                            <Ban className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                            <span>
                              {isOtherBlocked
                                ? 'Deblochează utilizatorul'
                                : 'Blochează utilizatorul'}
                            </span>
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Review invitation banner if transaction exists */}
          {activeListing &&
            activeConv &&
            (() => {
              const tx = transactions.find(
                (t) =>
                  t.listing_id === activeListing.id &&
                  t.buyer_id === activeConv.buyer_id &&
                  isTransactionWindowOpen(t)
              );
              if (!tx) return null;
              return (
                <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--primary-soft)] px-4 py-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--primary)]">
                    <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                    Tranzacție finalizată — acum vă puteți evalua reciproc (21 zile).
                  </span>
                  <Link
                    href="/cont/evaluari"
                    className="font-bold text-[var(--primary)] underline"
                  >
                    Evaluează acum →
                  </Link>
                </div>
              );
            })()}

          {/* Hidden seller profile banner (for seller before replying) */}
          {activeConv &&
            activeConv.sellerProfileRevealed === false &&
            activeConv.seller_id === myId && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--primary-soft)]/60 px-4 py-2 text-xs">
                <span className="font-medium text-[var(--text)]">
                  Profilul tău este ascuns în această conversație. Când trimiți primul mesaj, numele tău va deveni vizibil pentru acest cumpărător.
                </span>
                <button
                  type="button"
                  onClick={() => revealConversationProfile(activeConv.id)}
                  className="shrink-0 rounded-lg bg-[var(--primary)] px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-[var(--primary-hover)]"
                >
                  Arată profilul meu
                </button>
              </div>
            )}

          {/* Safety tip */}
          <div className="flex items-center gap-2 bg-[var(--warning-bg)] px-4 py-2 text-[11px] text-[#92400E] dark:text-amber-200">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[var(--warning)]" />
            <span>Nu trimite datele cardului sau avans în chat. Preferă predarea personală.</span>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-3 overflow-y-auto p-3.5 sm:p-4">
            {activeMessages.map((msg) => {
              if (msg.sender_id === 'system') {
                return (
                  <div key={msg.id} className="flex justify-center">
                    <span className="rounded-full bg-[var(--surface-muted)] px-3 py-1 text-[11px] font-medium text-[var(--text-muted)]">
                      {msg.text}
                    </span>
                  </div>
                );
              }
              const mine = msg.sender_id === myId;
              return (
                <div key={msg.id} className="space-y-1.5">
                  <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm sm:max-w-[80%] ${
                        mine
                          ? 'rounded-br-md bg-[var(--primary)] text-white'
                          : 'rounded-bl-md bg-[var(--surface-muted)] text-[var(--text)]'
                      }`}
                    >
                      <p className="break-words whitespace-pre-wrap">{msg.text}</p>
                      <p
                        className={`mt-1 text-[10px] ${
                          mine ? 'text-white/75' : 'text-[var(--text-subtle)]'
                        }`}
                      >
                        {formatRelativeTimeRo(msg.created_at)}
                      </p>
                    </div>
                  </div>

                  {/* Banner portocaliu automat anti-țepe pentru mesajele cu safetyWarning */}
                  {msg.safetyWarning && (
                    <div
                      role="alert"
                      data-testid="chat-safety-warning-banner"
                      className={`flex items-start gap-2 rounded-xl border border-orange-300 bg-orange-50 px-3 py-2 text-[11px] leading-snug text-orange-950 dark:border-orange-700/60 dark:bg-orange-950/45 dark:text-orange-100 ${
                        mine ? 'ml-auto max-w-[92%] sm:max-w-[82%]' : 'mr-auto max-w-[92%] sm:max-w-[82%]'
                      }`}
                    >
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-600 dark:text-orange-400" />
                      <span className="font-medium">{CHAT_SAFETY_WARNING_TEXT}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Inline send error banner */}
          {sendError && (
            <div className="mx-3 mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--danger)]/35 bg-[var(--danger-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--danger)]">
              <span>{sendError.message}</span>
              {sendError.code === 'email_unverified' && (
                <Link
                  href="/cont"
                  className="shrink-0 font-bold text-[var(--primary)] underline"
                >
                  Confirmă emailul în Cont →
                </Link>
              )}
            </div>
          )}

          {/* Input or Blocked/Suspended State */}
          {isMyChatRestricted ? (
            <div className="flex items-center gap-2 border-t border-[var(--border)] bg-[var(--danger-bg)]/60 px-4 py-3 text-xs font-semibold text-[var(--danger)]">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>
                Contul tău are trimiterea de mesaje restricționată pentru verificări de securitate.
              </span>
            </div>
          ) : isOtherBlocked ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] bg-[var(--surface-muted)] px-4 py-3 text-xs">
              <span className="font-medium text-[var(--text-muted)]">
                Ai blocat acest utilizator. Nu vă mai puteți trimite mesaje.
              </span>
              <button
                type="button"
                disabled={blockingBusy}
                onClick={() => void handleToggleBlock()}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold text-[var(--primary)] hover:border-[var(--primary)]"
              >
                Deblochează
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSend(e)} className="flex gap-2 border-t border-[var(--border)] p-3">
              <input
                type="text"
                value={draft}
                disabled={sendingMsg}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (sendError) setSendError(null);
                }}
                placeholder="Scrie un mesaj..."
                className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-sm text-[var(--text)]"
              />
              <button
                type="submit"
                disabled={sendingMsg || !draft.trim()}
                aria-label="Trimite mesaj"
                className="flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[var(--primary-hover)] disabled:opacity-60"
              >
                {sendingMsg ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span className="hidden sm:inline">Trimite</span>
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Report Scam / Spam Modal */}
      {reportModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="chat-report-modal-title"
          onClick={() => setReportModalOpen(false)}
        >
          <form
            onSubmit={(e) => void handleSubmitReport(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-t-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--danger-bg)] text-[var(--danger)]">
                  <Flag className="h-4 w-4" />
                </span>
                <div>
                  <h2
                    id="chat-report-modal-title"
                    className="font-heading text-base font-extrabold text-[var(--text)]"
                  >
                    Raportează țeapă / spam
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Raportarea este confidențială și ajută la protejarea utilizatorilor Zoona.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                aria-label="Închide"
                className="rounded-full p-1 text-[var(--text-subtle)] hover:bg-[var(--surface-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-[var(--text)]">Motivul raportării</p>
              <div className="space-y-1.5">
                {CHAT_REPORT_REASONS.map((reason) => (
                  <label
                    key={reason}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                      reportReason === reason
                        ? 'border-[var(--danger)] bg-[var(--danger-bg)]/60 text-[var(--text)]'
                        : 'border-[var(--border)] bg-[var(--surface-muted)]/50 text-[var(--text-muted)]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="chat-report-reason"
                      value={reason}
                      checked={reportReason === reason}
                      onChange={() => setReportReason(reason)}
                      className="h-4 w-4 accent-[var(--danger)]"
                    />
                    <span>{reason}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="chat-report-details"
                className="mb-1 block text-xs font-bold text-[var(--text-subtle)]"
              >
                Comentariu scurt (opțional)
              </label>
              <textarea
                id="chat-report-details"
                rows={3}
                maxLength={500}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Ex: A trimis un link fals de curierat și a cerut datele cardului..."
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-xs text-[var(--text)] sm:text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={submittingReport}
                onClick={() => setReportModalOpen(false)}
                className="rounded-xl border border-[var(--border)] px-4 py-2 text-xs font-bold text-[var(--text-muted)]"
              >
                Anulează
              </button>
              <button
                type="submit"
                id="chat-report-submit-btn"
                disabled={submittingReport}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--danger)] px-4 py-2 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-60"
              >
                {submittingReport && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Trimite raportarea
              </button>
            </div>
          </form>
        </div>
      )}

      <MarkSoldModal
        listingId={markSoldListingId}
        preselectedBuyerId={markSoldBuyerId}
        onClose={() => {
          setMarkSoldListingId(null);
          setMarkSoldBuyerId(null);
        }}
      />
    </div>
  );
}

export default function MessagesPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl px-4 py-12 text-sm text-[var(--text-muted)]">Se încarcă mesajele...</div>}>
      <MessagesContent />
    </Suspense>
  );
}
