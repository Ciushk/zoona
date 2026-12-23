'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  CheckCircle2,
  ChevronRight,
  Flag,
  Loader2,
  MessageCircle,
  MoreVertical,
  Package,
  Send,
  Shield,
  ShieldAlert,
  Star,
  X,
} from 'lucide-react';
import { CHAT_REPORT_REASONS, CHAT_SAFETY_WARNING_TEXT } from '@/lib/anti-spam';
import { formatListingPriceText, formatRelativeTimeRo, getInitials } from '@/lib/diacritics';
import { db, isFirebaseConfigured } from '@/lib/firebase';
import { getEffectiveListingStatus } from '@/lib/listing-lifecycle';
import { isTransactionWindowOpen } from '@/lib/ratings';
import { DEMO_CURRENT_USER_ID } from '@/lib/seed-data';
import type { Conversation, Listing, Message } from '@/lib/types';
import { useMarketplace } from '@/components/MarketplaceProvider';
import { MarkSoldModal } from '@/components/MarkSoldModal';

interface ListingThreadGroup {
  listingId: string;
  listing: Listing | undefined;
  conversations: Conversation[];
  latestAt: string;
  totalUnread: number;
}

function formatDayLabel(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfMsg = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfMsg) / 86400000);
  if (diffDays === 0) return 'Astăzi';
  if (diffDays === 1) return 'Ieri';
  return date.toLocaleDateString('ro-RO', {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  });
}

function formatMessageTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' });
}

function getListingThumb(listing: Listing | undefined): string | null {
  if (!listing) return null;
  return (
    listing.thumbnailUrl ||
    listing.imageThumbs?.[0] ||
    listing.images?.[0]?.thumbUrl ||
    listing.images?.[0]?.url ||
    null
  );
}

function subscribeLg(cb: () => void) {
  const mq = window.matchMedia('(min-width: 1024px)');
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}

function getLgSnapshot() {
  return window.matchMedia('(min-width: 1024px)').matches;
}

function getLgServerSnapshot() {
  return false;
}

function MessagesContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialConvId = searchParams.get('conv') || searchParams.get('c') || '';

  const {
    conversations,
    messages,
    transactions,
    getListingById,
    getUserById,
    currentUser,
    authResolved,
    openAuthModal,
    sendReplyInConversation,
    blockChatUser,
    reportChatUser,
    revealConversationProfile,
    markConversationRead,
  } = useMarketplace();

  const [selectedListingId, setSelectedListingId] = useState<string | null>(null);
  const [activeConvId, setActiveConvId] = useState<string>(initialConvId);
  const [draft, setDraft] = useState('');

  const [liveMessagesByConv, setLiveMessagesByConv] = useState<Record<string, Message[]>>({});
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const isDesktop = useSyncExternalStore(subscribeLg, getLgSnapshot, getLgServerSnapshot);
  const [vvStyle, setVvStyle] = useState<{ height: number; top: number } | null>(null);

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
  const [profanityWarning, setProfanityWarning] = useState<string | null>(null);

  const myId = currentUser?.id || DEMO_CURRENT_USER_ID;

  // Sync if URL ?conv= / ?c= changes externally (e.g. clicking push/bell notification)
  useEffect(() => {
    if (!initialConvId) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setActiveConvId(initialConvId);
      const target = conversations.find((c) => c.id === initialConvId);
      if (target?.listing_id) {
        const count = conversations.filter((c) => c.listing_id === target.listing_id).length;
        if (count >= 2) {
          setSelectedListingId(target.listing_id);
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [initialConvId, conversations]);

  const sortedConvs = useMemo(
    () =>
      [...conversations].sort(
        (a, b) => new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime()
      ),
    [conversations]
  );

  const getConvUnread = useCallback(
    (c: Conversation): number => {
      if (!currentUser) return 0;
      const val =
        currentUser.id === c.buyer_id
          ? (c.unread_by_buyer ?? 0)
          : currentUser.id === c.seller_id
          ? (c.unread_by_seller ?? 0)
          : 0;
      return Number.isFinite(val) && val > 0 ? val : 0;
    },
    [currentUser]
  );

  // Group conversations by listing_id (FINN.no Level 1)
  const listingGroups = useMemo<ListingThreadGroup[]>(() => {
    const map = new Map<string, ListingThreadGroup>();
    for (const conv of sortedConvs) {
      const key = conv.listing_id || conv.id;
      const unread = getConvUnread(conv);
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          listingId: key,
          listing: getListingById(conv.listing_id),
          conversations: [conv],
          latestAt: conv.last_message_at,
          totalUnread: unread,
        });
      } else {
        existing.conversations.push(conv);
        existing.totalUnread += unread;
        if (new Date(conv.last_message_at).getTime() > new Date(existing.latestAt).getTime()) {
          existing.latestAt = conv.last_message_at;
        }
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.latestAt).getTime() - new Date(a.latestAt).getTime()
    );
  }, [sortedConvs, getConvUnread, getListingById]);

  const selectedGroup = useMemo(
    () => (selectedListingId ? listingGroups.find((g) => g.listingId === selectedListingId) : undefined),
    [listingGroups, selectedListingId]
  );

  const activeConv = useMemo(
    () => (activeConvId ? sortedConvs.find((c) => c.id === activeConvId) : undefined),
    [sortedConvs, activeConvId]
  );

  // Live Firestore onSnapshot for messages in the open conversation (Level 3)
  useEffect(() => {
    if (!activeConvId || !isFirebaseConfigured || !db || !currentUser) return;

    const msgsQuery = query(
      collection(db, 'conversations', activeConvId, 'messages'),
      orderBy('created_at', 'asc')
    );

    const unsubscribe = onSnapshot(
      msgsQuery,
      (snap) => {
        const list: Message[] = snap.docs.map((d) => ({
          ...(d.data() as Message),
          id: d.id,
          conversation_id: activeConvId,
        }));
        setLiveMessagesByConv((prev) => ({ ...prev, [activeConvId]: list }));
      },
      () => {
        // Fallback to cached messages if snapshot fails
      }
    );

    return () => unsubscribe();
  }, [activeConvId, currentUser]);

  // Mark open conversation as read automatically when opened or when new unread arrives while open
  useEffect(() => {
    if (!activeConv || !currentUser) return;
    if (getConvUnread(activeConv) > 0 || activeConv.unread_count > 0) {
      void markConversationRead(activeConv.id);
    }
  }, [activeConv, currentUser, getConvUnread, markConversationRead]);

  const activeMessages = useMemo(() => {
    if (!activeConv) return [];
    const live = liveMessagesByConv[activeConv.id];
    if (live) return live;
    return messages.filter((m) => m.conversation_id === activeConv.id);
  }, [activeConv, liveMessagesByConv, messages]);

  // Lock html/body scroll strictly when Level 3 conversation is open on mobile or in desktop split view
  useEffect(() => {
    const shouldLockBody = Boolean(currentUser) && (Boolean(activeConv) || isDesktop);
    if (!shouldLockBody) return;

    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyOverscroll = body.style.overscrollBehavior;

    html.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    body.style.overflow = 'hidden';
    body.style.overscrollBehavior = 'none';

    return () => {
      html.style.overflow = prevHtmlOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.overflow = prevBodyOverflow;
      body.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, [currentUser, activeConv, isDesktop]);

  // Track mobile virtual keyboard via visualViewport when Level 3 is open on < lg
  useEffect(() => {
    if (!activeConv || isDesktop) return;
    const vv = window.visualViewport;
    const update = () => {
      if (!vv) {
        setVvStyle(null);
        return;
      }
      setVvStyle({
        height: Math.round(vv.height),
        top: Math.round(vv.offsetTop),
      });
    };
    const raf = window.requestAnimationFrame(update);
    vv?.addEventListener('resize', update);
    vv?.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    return () => {
      window.cancelAnimationFrame(raf);
      vv?.removeEventListener('resize', update);
      vv?.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [activeConv, isDesktop]);

  // Auto-scroll internal messages container to bottom without scrolling window
  useEffect(() => {
    if (!activeConv) return;
    const raf = window.requestAnimationFrame(() => {
      const el = messagesContainerRef.current;
      if (el) {
        el.scrollTop = el.scrollHeight;
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [activeConv, activeMessages.length, vvStyle?.height]);

  const getOtherParty = useCallback(
    (conv: Conversation) => {
      const otherId = conv.seller_id === myId ? conv.buyer_id : conv.seller_id;
      const user = getUserById(otherId);
      const isHiddenSeller = conv.seller_id !== myId && conv.sellerProfileRevealed === false;
      const name = isHiddenSeller ? 'Vânzător privat' : user?.name || 'Utilizator Zoona';
      const avatarUrl = isHiddenSeller ? null : user?.avatar_url || null;
      return { otherId, name, avatarUrl, isHiddenSeller };
    },
    [myId, getUserById]
  );

  const getLastMessagePreview = useCallback(
    (conv: Conversation): string => {
      const liveList = liveMessagesByConv[conv.id];
      const cachedList = liveList || messages.filter((m) => m.conversation_id === conv.id);
      const lastMsg = cachedList[cachedList.length - 1];
      const text = lastMsg?.text || conv.last_message_text || 'Conversație începută';
      const senderId = lastMsg?.sender_id || conv.last_message_sender_id;
      if (senderId === myId && !text.startsWith('Tu: ')) {
        return `Tu: ${text}`;
      }
      return text;
    },
    [liveMessagesByConv, messages, myId]
  );

  const openConversation = useCallback(
    (conv: Conversation) => {
      setActiveConvId(conv.id);
      setSendError(null);
      setSafetyMenuOpen(false);
      void markConversationRead(conv.id);
    },
    [markConversationRead]
  );

  const handleClickGroup = (group: ListingThreadGroup) => {
    if (group.conversations.length >= 2) {
      setSelectedListingId(group.listingId);
      setActiveConvId('');
      setSafetyMenuOpen(false);
    } else if (group.conversations[0]) {
      setSelectedListingId(null);
      openConversation(group.conversations[0]);
    }
  };

  const handleBackFromThread = () => {
    const conv = activeConv;
    if (initialConvId) {
      router.replace('/mesaje', { scroll: false });
    }
    setActiveConvId('');
    setSendError(null);
    setSafetyMenuOpen(false);

    if (conv) {
      const grp = listingGroups.find((g) => g.listingId === (conv.listing_id || conv.id));
      if (grp && grp.conversations.length >= 2) {
        setSelectedListingId(grp.listingId);
        return;
      }
    }
    setSelectedListingId(null);
  };

  const activeListing = activeConv ? getListingById(activeConv.listing_id) : undefined;
  const activeOther = activeConv ? getOtherParty(activeConv) : null;
  const activeOtherUserId = activeOther?.otherId || '';
  const activeOtherLabel = activeOther?.name || 'Utilizator Zoona';

  const isOtherBlocked = Boolean(
    activeOtherUserId && currentUser?.blockedUsers?.includes(activeOtherUserId)
  );
  const isMyChatRestricted = Boolean(currentUser?.banned || currentUser?.chatSuspended);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !draft.trim() || sendingMsg) return;
    setSendError(null);
    setProfanityWarning(null);
    setSendingMsg(true);
    try {
      const res = await sendReplyInConversation(activeConv.id, draft);
      if (res.ok) {
        setDraft('');
        if (res.profanityWarning) {
          setProfanityWarning(res.profanityWarning);
        }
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
    setBlockingBusy(true);
    try {
      await blockChatUser(activeOtherUserId, isOtherBlocked);
      setSafetyMenuOpen(false);
    } finally {
      setBlockingBusy(false);
    }
  };

  if (!authResolved) {
    return (
      <div className="mx-auto max-w-5xl px-3 py-5 sm:px-6 sm:py-8">
        <div className="mb-4 h-7 w-40 animate-pulse rounded-lg bg-[var(--surface-muted)]" />
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"
            >
              <div className="h-14 w-14 shrink-0 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-48 animate-pulse rounded bg-[var(--surface-muted)]" />
                <div className="h-3.5 w-32 animate-pulse rounded bg-[var(--surface-muted)]" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)]">
          <MessageCircle className="h-7 w-7" />
        </div>
        <h1 className="font-heading text-2xl font-extrabold text-[var(--text)]">
          Mesajele tale pe Zoona
        </h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          Conectează-te pentru a vedea conversațiile cu vânzătorii și cumpărătorii.
        </p>
        <button
          type="button"
          onClick={() => openAuthModal()}
          className="mt-5 min-h-[44px] rounded-xl bg-[var(--primary)] px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-[var(--primary-hover)]"
        >
          Intră în cont
        </button>
      </div>
    );
  }

  // Render Level 1: Grouped by listing
  const renderLevel1 = () => (
    <div className="flex h-full min-h-0 flex-col">
      <div className="sticky top-0 z-10 flex min-h-[56px] shrink-0 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3 lg:static">
        <h1 className="font-heading text-lg font-extrabold text-[var(--text)] sm:text-xl">
          Mesaje
        </h1>
        {listingGroups.length > 0 && (
          <span className="text-xs font-semibold text-[var(--text-subtle)]">
            {listingGroups.length} {listingGroups.length === 1 ? 'anunț' : 'anunțuri'}
          </span>
        )}
      </div>

      {listingGroups.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-muted)] text-[var(--text-subtle)]">
            <MessageCircle className="h-6 w-6" />
          </div>
          <p className="font-heading text-sm font-bold text-[var(--text)]">
            Nu ai încă mesaje
          </p>
          <p className="mt-1 max-w-xs text-xs text-[var(--text-muted)]">
            Când scrii unui vânzător sau primești o întrebare la un anunț, conversațiile apar aici.
          </p>
          <Link
            href="/anunturi"
            className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--primary)] px-5 py-2.5 text-xs font-bold text-white hover:bg-[var(--primary-hover)]"
          >
            Explorează anunțurile
          </Link>
        </div>
      ) : (
        <div className="min-h-0 flex-1 divide-y divide-[var(--border)] overflow-y-auto overscroll-contain">
          {listingGroups.map((group) => {
            const thumb = getListingThumb(group.listing);
            const isMulti = group.conversations.length >= 2;
            const singleConv = group.conversations[0];
            const firstParty = singleConv ? getOtherParty(singleConv) : null;
            const secondParty = group.conversations[1]
              ? getOtherParty(group.conversations[1])
              : null;
            const effectiveStatus = group.listing
              ? getEffectiveListingStatus(group.listing)
              : null;
            const isGroupSelected =
              (!isMulti && activeConvId === singleConv?.id) ||
              (isMulti && selectedListingId === group.listingId);

            return (
              <button
                key={group.listingId}
                type="button"
                onClick={() => handleClickGroup(group)}
                className={`flex min-h-[76px] w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-[var(--surface-muted)]/70 ${
                  isGroupSelected ? 'bg-[var(--primary-soft)]/50' : ''
                }`}
              >
                {/* Left: 56x56 listing thumbnail + overlapping avatar(s) */}
                <div className="relative h-14 w-14 shrink-0">
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={group.listing?.title || 'Anunț'}
                      className="h-14 w-14 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] object-cover"
                    />
                  ) : (
                    <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-subtle)]">
                      <Package className="h-6 w-6" />
                    </div>
                  )}

                  {/* Bottom-right avatar or 2 stacked avatars */}
                  <div className="absolute -bottom-1 -right-1 flex items-center">
                    {isMulti && secondParty ? (
                      <div className="flex -space-x-2">
                        {[firstParty, secondParty].map((party, idx) =>
                          party ? (
                            <span
                              key={idx}
                              className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-full border-2 border-[var(--surface)] bg-[var(--primary-soft)] text-[9px] font-bold text-[var(--primary)] shadow-sm"
                            >
                              {party.avatarUrl ? (
                                <img
                                  src={party.avatarUrl}
                                  alt={party.name}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                getInitials(party.name)
                              )}
                            </span>
                          ) : null
                        )}
                      </div>
                    ) : firstParty ? (
                      <span className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-full border-2 border-[var(--surface)] bg-[var(--primary-soft)] text-[9px] font-bold text-[var(--primary)] shadow-sm">
                        {firstParty.avatarUrl ? (
                          <img
                            src={firstParty.avatarUrl}
                            alt={firstParty.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          getInitials(firstParty.name)
                        )}
                      </span>
                    ) : null}
                  </div>
                </div>

                {/* Center: Listing title + subtitle (2+ convs count OR preview) */}
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 font-heading text-sm font-bold leading-snug text-[var(--text)]">
                    {group.listing?.title || 'Anunț indisponibil'}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                    {isMulti
                      ? `${group.conversations.length} conversații`
                      : singleConv
                      ? getLastMessagePreview(singleConv)
                      : ''}
                  </p>
                  {effectiveStatus && effectiveStatus !== 'active' && (
                    <span className="mt-1 inline-block rounded-full bg-[var(--surface-muted)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-subtle)]">
                      {effectiveStatus === 'sold'
                        ? 'Vândut'
                        : effectiveStatus === 'expired'
                        ? 'Expirat'
                        : 'Inactiv'}
                    </span>
                  )}
                </div>

                {/* Right: Relative time + unread badge */}
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <span className="text-[11px] font-medium text-[var(--text-subtle)]">
                    {formatRelativeTimeRo(group.latestAt)}
                  </span>
                  {group.totalUnread > 0 ? (
                    <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-500 px-1.5 text-[10px] font-extrabold tabular-nums text-white shadow-sm">
                      {group.totalUnread}
                    </span>
                  ) : (
                    <ChevronRight className="h-4 w-4 text-[var(--text-subtle)]" />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  // Render Level 2: People who wrote on the selected listing
  const renderLevel2 = (group: ListingThreadGroup) => (
    <div className="flex h-full min-h-0 flex-col">
      <div className="sticky top-0 z-10 flex min-h-[56px] shrink-0 items-center gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 lg:static">
        <button
          type="button"
          onClick={() => {
            setSelectedListingId(null);
            setActiveConvId('');
          }}
          aria-label="Înapoi la lista de anunțuri"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--text)] transition hover:bg-[var(--surface-muted)]"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-heading text-sm font-extrabold text-[var(--text)] sm:text-base">
            {group.listing?.title || 'Anunț indisponibil'}
          </h2>
          <p className="text-[11px] font-medium text-[var(--text-muted)]">
            {group.conversations.length} conversații
          </p>
        </div>
      </div>

      <div className="min-h-0 flex-1 divide-y divide-[var(--border)] overflow-y-auto overscroll-contain">
        {group.conversations.map((conv) => {
          const party = getOtherParty(conv);
          const unread = getConvUnread(conv);
          const preview = getLastMessagePreview(conv);
          const isSelected = activeConvId === conv.id;

          return (
            <button
              key={conv.id}
              type="button"
              onClick={() => openConversation(conv)}
              className={`flex min-h-[68px] w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-[var(--surface-muted)]/70 ${
                isSelected ? 'bg-[var(--primary-soft)]/50' : ''
              }`}
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--primary-soft)] font-heading text-sm font-bold text-[var(--primary)]">
                {party.avatarUrl ? (
                  <img
                    src={party.avatarUrl}
                    alt={party.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  getInitials(party.name)
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate font-heading text-sm font-bold text-[var(--text)]">
                  {party.name}
                </p>
                <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                  {preview}
                </p>
              </div>

              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <span className="text-[11px] font-medium text-[var(--text-subtle)]">
                  {formatRelativeTimeRo(conv.last_message_at)}
                </span>
                {unread > 0 && (
                  <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-500 px-1.5 text-[10px] font-extrabold tabular-nums text-white shadow-sm">
                    {unread}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );

  // Render Level 3: 1-on-1 conversation
  const renderLevel3 = () => {
    if (!activeConv) {
      return (
        <div className="hidden h-full flex-col items-center justify-center px-6 text-center lg:flex">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-muted)] text-[var(--text-subtle)]">
            <MessageCircle className="h-6 w-6" />
          </div>
          <p className="font-heading text-sm font-bold text-[var(--text)]">
            Selectează o conversație
          </p>
          <p className="mt-1 max-w-xs text-xs text-[var(--text-muted)]">
            Alege un anunț din stânga pentru a citi mesajele și a răspunde.
          </p>
        </div>
      );
    }

    const listingThumb = getListingThumb(activeListing);
    const activeListingStatus = activeListing ? getEffectiveListingStatus(activeListing) : null;

    return (
      <div
        className="fixed inset-x-0 z-50 flex flex-col overflow-hidden bg-[var(--surface)] lg:static lg:inset-auto lg:z-auto lg:h-full lg:min-h-0"
        style={
          !isDesktop && activeConv
            ? vvStyle
              ? { top: `${vvStyle.top}px`, height: `${vvStyle.height}px` }
              : { top: 0, height: '100dvh' }
            : undefined
        }
      >
        {/* Fixed Top Header: Back + Interlocutor name + ... menu */}
        <div className="z-20 flex min-h-[56px] shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 sm:px-4">
          <button
            type="button"
            onClick={handleBackFromThread}
            aria-label="Înapoi"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--text)] transition hover:bg-[var(--surface-muted)]"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <div className="flex min-w-0 flex-1 items-center justify-center gap-2">
            {activeOther?.avatarUrl ? (
              <img
                src={activeOther.avatarUrl}
                alt={activeOtherLabel}
                className="h-7 w-7 shrink-0 rounded-full object-cover"
              />
            ) : (
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--primary-soft)] text-[11px] font-bold text-[var(--primary)]">
                {getInitials(activeOtherLabel)}
              </span>
            )}
            <span className="truncate font-heading text-sm font-extrabold text-[var(--text)]">
              {activeOtherLabel}
            </span>
          </div>

          {activeOtherUserId ? (
            <div className="relative shrink-0">
              <button
                type="button"
                id="chat-safety-menu-btn"
                aria-label="Opțiuni conversație"
                aria-expanded={safetyMenuOpen}
                onClick={() => setSafetyMenuOpen((v) => !v)}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
              >
                <MoreVertical className="h-5 w-5" />
              </button>

              {safetyMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setSafetyMenuOpen(false)}
                  />
                  <div
                    id="chat-safety-dropdown"
                    className="absolute right-0 top-full z-30 mt-1.5 w-60 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-xl"
                  >
                    {activeConv.sellerProfileRevealed === false &&
                      activeConv.seller_id === myId && (
                        <button
                          type="button"
                          onClick={() => {
                            revealConversationProfile(activeConv.id);
                            setSafetyMenuOpen(false);
                          }}
                          className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[var(--primary)] transition hover:bg-[var(--primary-soft)]"
                        >
                          <Shield className="h-4 w-4 shrink-0" />
                          <span>Revelează profilul meu</span>
                        </button>
                      )}
                    <button
                      type="button"
                      id="chat-report-scam-btn"
                      onClick={() => {
                        setSafetyMenuOpen(false);
                        setReportModalOpen(true);
                      }}
                      className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[var(--danger)] transition hover:bg-[var(--danger-bg)]"
                    >
                      <Flag className="h-4 w-4 shrink-0" />
                      <span>Raportează țeapă / spam</span>
                    </button>
                    <button
                      type="button"
                      id="chat-block-user-btn"
                      disabled={blockingBusy}
                      onClick={() => void handleToggleBlock()}
                      className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[var(--text)] transition hover:bg-[var(--surface-muted)] disabled:opacity-60"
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
          ) : (
            <div className="w-11 shrink-0" />
          )}
        </div>

        {/* Compact listing card bar right below header */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface-muted)]/40 px-3.5 py-2.5 sm:px-4">
          {activeListing ? (
            <Link
              href={`/anunt/${activeListing.slug}-${activeListing.id}`}
              className="flex min-w-0 flex-1 items-center gap-2.5 group"
            >
              {listingThumb ? (
                <img
                  src={listingThumb}
                  alt={activeListing.title}
                  className="h-11 w-11 shrink-0 rounded-lg border border-[var(--border)] object-cover"
                />
              ) : (
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-subtle)]">
                  <Package className="h-5 w-5" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-[var(--text)] group-hover:text-[var(--primary)] sm:text-sm">
                  {activeListing.title}
                </p>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[var(--primary)]">
                    {formatListingPriceText(activeListing)}
                  </span>
                  {activeListingStatus === 'sold' && (
                    <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-subtle)]">
                      Vândut
                    </span>
                  )}
                </div>
              </div>
            </Link>
          ) : (
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-subtle)]">
                <Package className="h-5 w-5" />
              </div>
              <p className="truncate text-xs font-bold text-[var(--text-muted)]">
                Anunț indisponibil
              </p>
            </div>
          )}

          {activeListing &&
            currentUser.id === activeListing.user_id &&
            activeListing.status === 'active' && (
              <button
                type="button"
                onClick={() => {
                  setMarkSoldListingId(activeListing.id);
                  setMarkSoldBuyerId(activeConv.buyer_id);
                }}
                className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[var(--primary-hover)]"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Marchează vândut</span>
              </button>
            )}
        </div>

        {/* Review invitation banner if transaction exists */}
        {activeListing &&
          (() => {
            const tx = transactions.find(
              (t) =>
                t.listing_id === activeListing.id &&
                t.buyer_id === activeConv.buyer_id &&
                isTransactionWindowOpen(t)
            );
            if (!tx) return null;
            return (
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--primary-soft)] px-4 py-2 text-xs">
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

        {/* Hidden seller profile banner */}
        {activeConv.sellerProfileRevealed === false && activeConv.seller_id === myId && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--primary-soft)]/60 px-4 py-2 text-xs">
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
        <div className="flex shrink-0 items-center gap-2 bg-[var(--warning-bg)] px-4 py-2 text-[11px] text-[#92400E] dark:text-amber-200">
          <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[var(--warning)]" />
          <span>Nu trimite datele cardului sau avans în chat. Preferă predarea personală.</span>
        </div>

        {/* Messages list (sole scrollable region inside Level 3) */}
        <div
          ref={messagesContainerRef}
          className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain p-3.5 sm:p-4"
        >
          {activeMessages.map((msg, idx) => {
            const prev = activeMessages[idx - 1];
            const currentDay = formatDayLabel(msg.created_at);
            const prevDay = prev ? formatDayLabel(prev.created_at) : '';
            const showDayDivider = currentDay && currentDay !== prevDay;

            const isMine = msg.sender_id === myId;
            const isSystem = msg.sender_id === 'system';

            return (
              <React.Fragment key={msg.id}>
                {showDayDivider && (
                  <div className="my-2 flex justify-center">
                    <span className="rounded-full bg-[var(--surface-muted)] px-3 py-0.5 text-[10px] font-semibold text-[var(--text-subtle)]">
                      {currentDay}
                    </span>
                  </div>
                )}

                {isSystem ? (
                  msg.text.startsWith('Atenție:') ? (
                    <div className="mx-auto flex max-w-md items-start gap-2 rounded-2xl border border-[var(--warning)]/40 bg-[var(--warning-bg)] px-3.5 py-2.5 text-xs font-medium text-[#92400E] shadow-xs dark:text-amber-200">
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]" />
                      <span className="leading-relaxed">{msg.text}</span>
                    </div>
                  ) : (
                    <div className="flex justify-center">
                      <span className="rounded-full bg-[var(--surface-muted)] px-3 py-1 text-center text-[11px] font-medium text-[var(--text-muted)]">
                        {msg.text}
                      </span>
                    </div>
                  )
                ) : (
                  <div className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm shadow-xs sm:max-w-[72%] ${
                        isMine
                          ? 'rounded-br-md bg-[var(--primary)] text-white'
                          : 'rounded-bl-md bg-[var(--surface-muted)] text-[var(--text)]'
                      }`}
                    >
                      <p className="whitespace-pre-wrap break-words leading-relaxed">{msg.text}</p>
                      <p
                        className={`mt-1 text-right text-[10px] tabular-nums ${
                          isMine ? 'text-white/75' : 'text-[var(--text-subtle)]'
                        }`}
                      >
                        {formatMessageTime(msg.created_at)}
                      </p>
                    </div>
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* Profanity warning banner */}
        {profanityWarning && (
          <div className="mx-3 mb-2 flex shrink-0 items-start justify-between gap-2 rounded-xl border border-[var(--warning)]/40 bg-[var(--warning-bg)] px-3 py-2 text-xs text-[#92400E] dark:text-amber-200">
            <div className="flex items-start gap-2">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]" />
              <span>{profanityWarning}</span>
            </div>
            <button
              type="button"
              onClick={() => setProfanityWarning(null)}
              aria-label="Închide avertismentul"
              className="shrink-0 rounded p-0.5 hover:bg-black/5"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Anti-scam / block / error warning */}
        {sendError && (
          <div className="mx-3 mb-2 flex shrink-0 items-start gap-2 rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3 py-2 text-xs text-[var(--danger)]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{sendError.message}</span>
          </div>
        )}

        {/* Chat input / restrictions */}
        {isMyChatRestricted ? (
          <div className="shrink-0 border-t border-[var(--border)] bg-[var(--danger-bg)]/60 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-center text-xs font-semibold text-[var(--danger)] lg:pb-3">
            Contul tău are accesul la mesagerie restricționat momentan.
          </div>
        ) : isOtherBlocked ? (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] bg-[var(--surface-muted)]/60 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-xs text-[var(--text-muted)] lg:pb-3">
            <span>Ai blocat acest utilizator.</span>
            <button
              type="button"
              disabled={blockingBusy}
              onClick={() => void handleToggleBlock()}
              className="min-h-[38px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold text-[var(--primary)] hover:border-[var(--primary)]"
            >
              Deblochează
            </button>
          </div>
        ) : (
          <div className="shrink-0 border-t border-[var(--border)] bg-[var(--surface)] pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:pb-3">
            <p className="px-3.5 pt-2 text-[10px] text-[var(--text-subtle)]">
              {CHAT_SAFETY_WARNING_TEXT}
            </p>
            <form onSubmit={(e) => void handleSend(e)} className="flex gap-2 px-3 pt-1.5">
              <input
                type="text"
                value={draft}
                disabled={sendingMsg}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (sendError) setSendError(null);
                }}
                placeholder="Scrie un mesaj..."
                className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-sm text-[var(--text)]"
              />
              <button
                type="submit"
                disabled={sendingMsg || !draft.trim()}
                aria-label="Trimite mesaj"
                className="flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[var(--primary-hover)] disabled:opacity-60"
              >
                {sendingMsg ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span className="hidden sm:inline">Trimite</span>
              </button>
            </form>
          </div>
        )}
      </div>
    );
  };

  const showLevel2InSidebar = Boolean(selectedGroup && selectedGroup.conversations.length >= 2);

  return (
    <div className="mx-auto max-w-6xl px-0 py-0 lg:px-6 lg:py-0">
      <div className="grid min-h-[calc(100dvh-8.5rem)] border-y border-[var(--border)] bg-[var(--surface)] lg:h-[calc(100dvh-4.5rem)] lg:min-h-[460px] lg:grid-cols-[360px_1fr] lg:overflow-hidden lg:rounded-3xl lg:border">
        {/* Left column on desktop; active screen on mobile when not in Level 3 */}
        <div
          className={`flex min-h-0 flex-col border-[var(--border)] lg:border-r ${
            activeConv ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {showLevel2InSidebar && selectedGroup
            ? renderLevel2(selectedGroup)
            : renderLevel1()}
        </div>

        {/* Right column on desktop; active screen on mobile when in Level 3 */}
        <div
          className={`flex min-h-0 flex-col ${
            activeConv ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {renderLevel3()}
        </div>
      </div>

      {/* Report Scam / Spam Modal */}
      {reportModalOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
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
                    className={`flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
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
                className="min-h-[44px] rounded-xl border border-[var(--border)] px-4 py-2 text-xs font-bold text-[var(--text-muted)]"
              >
                Anulează
              </button>
              <button
                type="submit"
                id="chat-report-submit-btn"
                disabled={submittingReport}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--danger)] px-4 py-2 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-60"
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
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-12 text-sm text-[var(--text-muted)]">
          Se încarcă mesajele...
        </div>
      }
    >
      <MessagesContent />
    </Suspense>
  );
}
