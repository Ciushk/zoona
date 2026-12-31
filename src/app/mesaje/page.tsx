'use client';

import { PriceDisplay } from '@/components/PriceDisplay';
import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Ban,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronRight,
  Flag,
  Loader2,
  MessageCircle,
  MoreVertical,
  Package,
  Paperclip,
  Phone,
  Search,
  Send,
  Shield,
  ShieldAlert,
  Star,
  X,
} from 'lucide-react';
import { CHAT_REPORT_REASONS, CHAT_SAFETY_WARNING_TEXT } from '@/lib/anti-spam';
import { formatListingPriceText, formatRelativeTimeRo, getBucharestCalendarDay, getBucharestYear, getInitials, normalizeRo } from '@/lib/diacritics';
import { db, isFirebaseConfigured } from '@/lib/firebase';
import { getEffectiveListingStatus } from '@/lib/listing-lifecycle';
import { isTransactionWindowOpen } from '@/lib/ratings';
import { DEMO_CURRENT_USER_ID } from '@/lib/seed-data';
import type { Conversation, Listing, Message, Transaction } from '@/lib/types';
import { useMarketplace } from '@/components/MarketplaceProvider';
import { MarkSoldModal } from '@/components/MarkSoldModal';
import { setGooglePlayPopupChatOpen } from '@/components/GooglePlayInstallPopup';
import { RatingModal } from '@/components/RatingModal';
import { JobMessagesTab } from '@/components/jobs/JobMessagesTab';

const NON_RETRYABLE_CHAT_CODES = new Set([
  'chat_suspended',
  'spam_blocked',
  'copy_paste_bot',
  'rate_limit_conversations',
  'rate_limit_messages',
  'blocked_by_recipient',
  'blocked_by_sender',
  'email_unverified',
  'shortened_url',
  'phishing_link',
  'scam_phrase',
]);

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
  const diffDays = getBucharestCalendarDay(now) - getBucharestCalendarDay(date);
  if (diffDays === 0) return 'Azi';
  if (diffDays === 1) return 'Ieri';
  return date.toLocaleDateString('ro-RO', {
    timeZone: 'Europe/Bucharest',
    day: 'numeric',
    month: 'short',
    ...(getBucharestYear(date) !== getBucharestYear(now) ? { year: 'numeric' } : {}),
  });
}

function formatMessageTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('ro-RO', { timeZone: 'Europe/Bucharest', hour: '2-digit', minute: '2-digit' });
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
    reviews,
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
    showToast,
  } = useMarketplace();

  const [selectedListingId, setSelectedListingId] = useState<string | null>(null);
  const [activeConvId, setActiveConvId] = useState<string>(initialConvId);
  const [draft, setDraft] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [inboxFilter, setInboxFilter] = useState<'all' | 'buy' | 'sell' | 'unread'>('all');
  const [safetyTipDismissed, setSafetyTipDismissed] = useState(false);
  const [archivedConvIds, setArchivedConvIds] = useState<string[]>([]);

  const [liveMessagesByConv, setLiveMessagesByConv] = useState<Record<string, Message[]>>({});
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const composerInputRef = useRef<HTMLInputElement | null>(null);
  const isDesktop = useSyncExternalStore(subscribeLg, getLgSnapshot, getLgServerSnapshot);
  const [vvStyle, setVvStyle] = useState<{ height: number; top: number } | null>(null);

  const [markSoldListingId, setMarkSoldListingId] = useState<string | null>(null);
  const [markSoldBuyerId, setMarkSoldBuyerId] = useState<string | null>(null);
  const [ratingTarget, setRatingTarget] = useState<{
    transaction: Transaction;
    partnerName?: string;
  } | null>(null);

  const [safetyMenuOpen, setSafetyMenuOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState<string>(CHAT_REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);
  const [blockingBusy, setBlockingBusy] = useState(false);

  const [sendingMsg, setSendingMsg] = useState(false);
  const [optimisticMsg, setOptimisticMsg] = useState<{ convId: string; text: string; createdAt: string } | null>(null);
  const [failedMsgText, setFailedMsgText] = useState<string | null>(null);
  // Keep failure details independently: sendError is cleared when typing or changing conversations.
  const [failedMsgDetails, setFailedMsgDetails] = useState<{ code?: string; retryable: boolean } | null>(null);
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

  const [messagesLimitByConv, setMessagesLimitByConv] = useState<Record<string, number>>({});
  const activeMessagesLimit = activeConvId ? messagesLimitByConv[activeConvId] || 50 : 50;

  // Live Firestore onSnapshot for messages in the open conversation (Level 3)
  useEffect(() => {
    if (!activeConvId || !isFirebaseConfigured || !db || !currentUser) return;

    const msgsQuery = query(
      collection(db, 'conversations', activeConvId, 'messages'),
      orderBy('created_at', 'desc'),
      limit(activeMessagesLimit)
    );

    const unsubscribe = onSnapshot(
      msgsQuery,
      (snap) => {
        const list: Message[] = snap.docs
          .slice()
          .reverse()
          .map((d) => ({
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
  }, [activeConvId, currentUser, activeMessagesLimit]);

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
  }, [activeConv, activeMessages.length, vvStyle?.height, failedMsgText, sendError]);

  const getOtherParty = useCallback(
    (conv: Conversation) => {
      const otherId = conv.seller_id === myId ? conv.buyer_id : conv.seller_id;
      const user = getUserById(otherId);
      const isSellerOther = conv.seller_id !== myId;
      const isHiddenSeller = isSellerOther && conv.sellerProfileRevealed === false;
      const convListing = conv.listing_id ? getListingById(conv.listing_id) : undefined;
      const userDisplayName =
        user?.accountType === 'business' && user.businessProfile?.companyName
          ? user.businessProfile.companyName
          : user?.name;
      const sellerSummaryName =
        isSellerOther && !isHiddenSeller ? convListing?.sellerSummary?.name : undefined;
      const convMsgs =
        liveMessagesByConv[conv.id] || messages.filter((m) => m.conversation_id === conv.id);
      const saleMsgMeta = convMsgs.find((m) => m.type === 'sale_completed' && m.meta)?.meta;
      const metaName = isSellerOther ? saleMsgMeta?.sellerName : saleMsgMeta?.buyerName;

      const storedName =
        conv.participant_names?.[otherId] || (isSellerOther ? conv.sellerName : conv.buyerName);
      const name = isHiddenSeller
        ? 'Vânzător privat'
        : [userDisplayName, storedName, sellerSummaryName, metaName]
            .map((candidate) => (typeof candidate === 'string' ? candidate.trim() : ''))
            .find((candidate) => candidate && candidate !== 'Utilizator Zoona') ||
          'Utilizator Zoona';
      const avatarUrl = isHiddenSeller
        ? null
        : user?.avatar_url ||
          (isSellerOther ? convListing?.sellerSummary?.avatar || null : null);
      return { otherId, name, avatarUrl, isHiddenSeller };
    },
    [myId, getUserById, getListingById, liveMessagesByConv, messages]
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

  useEffect(() => {
    setGooglePlayPopupChatOpen(Boolean(activeConv));
    window.dispatchEvent(
      new CustomEvent('zoona:mesaje-chat-open', { detail: { open: Boolean(activeConv) } })
    );
    return () => {
      setGooglePlayPopupChatOpen(false);
      window.dispatchEvent(
        new CustomEvent('zoona:mesaje-chat-open', { detail: { open: false } })
      );
    };
  }, [activeConv]);

  const sendMessageText = async (rawText: string) => {
    if (!activeConv || !rawText.trim() || sendingMsg) return;
    const text = rawText.trim();
    setSendError(null);
    setFailedMsgText(null);
    setProfanityWarning(null);
    setSendingMsg(true);
    setOptimisticMsg({
      convId: activeConv.id,
      text,
      createdAt: new Date().toISOString(),
    });
    setDraft('');
    try {
      const res = await sendReplyInConversation(activeConv.id, text);
      if (res.ok) {
        if (res.profanityWarning) {
          setProfanityWarning(res.profanityWarning);
        }
      } else if (res.error) {
        const retryable =
          !(res.code && NON_RETRYABLE_CHAT_CODES.has(res.code)) &&
          (res.retryable ?? (!res.code || res.code === 'network_error'));
        setFailedMsgText(text);
        setFailedMsgDetails({ code: res.code, retryable });
        setSendError({ message: res.error, code: res.code });
      }
    } catch {
      const message = 'Eroare de rețea la trimiterea mesajului.';
      setFailedMsgText(text);
      setFailedMsgDetails({ code: 'network_error', retryable: true });
      setSendError({ message, code: 'network_error' });
    } finally {
      setOptimisticMsg(null);
      setSendingMsg(false);
    }
  };

  const canRetryFailedMsg = failedMsgDetails?.retryable === true;

  const retryFailedMessage = () => {
    if (!failedMsgText || !canRetryFailedMsg || sendingMsg) return;
    void sendMessageText(failedMsgText);
  };

  const dismissFailedMessage = () => {
    setFailedMsgText(null);
    setFailedMsgDetails(null);
    setSendError(null);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendMessageText(draft);
  };

  const handleArchiveActiveConv = () => {
    if (!activeConv) return;
    const convId = activeConv.id;
    setArchivedConvIds((prev) => (prev.includes(convId) ? prev : [...prev, convId]));
    setSafetyMenuOpen(false);
    setActiveConvId('');
    showToast('Conversația a fost arhivată.');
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
      <div className="mx-auto max-w-[1240px] px-4 py-5 pb-[104px] lg:px-6">
        <div className="grid gap-4 lg:h-[calc(100dvh-11.5rem)] lg:min-h-[500px] lg:grid-cols-[368px_minmax(0,1fr)]">
          <div className="space-y-3 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm">
            <div className="h-7 w-40 animate-pulse rounded-lg bg-[var(--surface-muted)]" />
            <div className="h-11 w-full animate-pulse rounded-xl bg-[var(--surface-muted)]" />
            <div className="space-y-2.5 pt-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 rounded-xl p-2">
                  <div className="h-14 w-14 shrink-0 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-3/4 animate-pulse rounded bg-[var(--surface-muted)]" />
                    <div className="h-3.5 w-1/2 animate-pulse rounded bg-[var(--surface-muted)]" />
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="hidden rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm lg:flex lg:flex-col lg:justify-between">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 animate-pulse rounded-full bg-[var(--surface-muted)]" />
              <div className="h-4 w-44 animate-pulse rounded bg-[var(--surface-muted)]" />
            </div>
            <div className="h-12 w-full animate-pulse rounded-2xl bg-[var(--surface-muted)]" />
          </div>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-[480px] px-4 py-12 pb-[calc(96px+env(safe-area-inset-bottom,0px))] sm:py-16 lg:pb-[104px]">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--surface-muted)] text-[#2563EB] dark:text-[#60A5FA]">
            <MessageCircle className="h-5 w-5" />
          </div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-[var(--text)]">
            Mesaje
          </h1>
          <p className="mt-1.5 text-sm text-[var(--text-muted)]">
            Conectează-te pentru a vorbi direct cu vânzătorii și cumpărătorii.
          </p>
        </div>

        <ul className="mt-7 divide-y divide-[var(--border)] border-y border-[var(--border)] text-sm text-[var(--text)]">
          <li className="flex items-center gap-3 py-3.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
            <span>Răspunzi instant la întrebări și negociezi în siguranță</span>
          </li>
          <li className="flex items-center gap-3 py-3.5">
            <Package className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
            <span>Discuțiile sunt grupate clar pe fiecare anunț</span>
          </li>
          <li className="flex items-center gap-3 py-3.5">
            <Shield className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
            <span>Protecție anti-spam, blocare și raportare rapidă</span>
          </li>
        </ul>

        <div className="mt-7 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={() => openAuthModal()}
            className="flex min-h-[48px] flex-1 items-center justify-center rounded-full bg-[#2563EB] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#1D4ED8]"
          >
            Intră în cont
          </button>
          <Link
            href="/anunturi"
            className="flex min-h-[48px] flex-1 items-center justify-center rounded-full border border-[var(--border)] px-6 py-3 text-sm font-semibold text-[var(--text)] transition hover:border-[#2563EB]"
          >
            Explorează anunțuri
          </Link>
        </div>
      </div>
    );
  }

  const visibleListingGroups = listingGroups
    .map((group) => {
      const visibleConvs = group.conversations.filter((c) => !archivedConvIds.includes(c.id));
      if (visibleConvs.length === 0) return null;
      const totalUnreadForGroup = visibleConvs.reduce((sum, c) => sum + getConvUnread(c), 0);
      return {
        ...group,
        conversations: visibleConvs,
        totalUnread: totalUnreadForGroup,
      };
    })
    .filter((g): g is ListingThreadGroup => Boolean(g));

  const totalUnreadCount = visibleListingGroups.reduce((sum, g) => sum + g.totalUnread, 0);

  const filteredListingGroups = visibleListingGroups.filter((group) => {
    const hasBuy = group.conversations.some((c) => c.buyer_id === myId);
    const hasSell = group.conversations.some((c) => c.seller_id === myId);
    if (inboxFilter === 'buy' && !hasBuy) return false;
    if (inboxFilter === 'sell' && !hasSell) return false;
    if (inboxFilter === 'unread' && group.totalUnread === 0) return false;

    const q = normalizeRo(searchQuery.trim());
    if (!q) return true;
    const titleMatch = normalizeRo(group.listing?.title || '').includes(q);
    if (titleMatch) return true;
    return group.conversations.some((c) => {
      const party = getOtherParty(c);
      const preview = getLastMessagePreview(c);
      return normalizeRo(party.name).includes(q) || normalizeRo(preview).includes(q);
    });
  });

  // Render Level 1: Grouped by listing
  const renderLevel1 = () => (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 space-y-3 border-b border-[var(--border)] bg-[var(--bg)] px-4 pt-4 pb-2 lg:bg-transparent">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h1 className="font-heading text-2xl font-bold tracking-tight text-[var(--text)]">
              Mesaje
            </h1>
            {totalUnreadCount > 0 && (
              <span className="inline-flex min-h-[24px] items-center rounded-full bg-[#2563EB] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-white">
                {totalUnreadCount}
              </span>
            )}
          </div>
          {visibleListingGroups.length > 0 && (
            <span className="text-xs font-medium text-[var(--text-muted)]">
              {visibleListingGroups.length} {visibleListingGroups.length === 1 ? 'anunț' : 'anunțuri'}
            </span>
          )}
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-subtle)]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Caută conversații..."
            aria-label="Caută conversații"
            className="min-h-[44px] w-full rounded-full border border-[var(--border)] bg-[var(--surface)] pl-10 pr-4 text-base text-[var(--text)] placeholder:text-[var(--text-subtle)]"
          />
        </div>

        {/* Filter tabs */}
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {[
            { id: 'all' as const, label: 'Toate' },
            { id: 'buy' as const, label: 'Cumpăr' },
            { id: 'sell' as const, label: 'Vând' },
            { id: 'unread' as const, label: `Necitite (${totalUnreadCount})` },
          ].map((tab) => {
            const active = inboxFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setInboxFilter(tab.id)}
                className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                  active
                    ? 'border-[#2563EB] bg-[#2563EB] text-white shadow-sm'
                    : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)] hover:border-[#2563EB]/40 hover:text-[var(--text)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {filteredListingGroups.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-muted)] text-[var(--text-subtle)]">
            <MessageCircle className="h-6 w-6" />
          </div>
          <p className="font-heading text-sm font-bold text-[var(--text)]">
            {visibleListingGroups.length === 0 ? 'Nu ai încă mesaje' : 'Nicio conversație găsită'}
          </p>
          <p className="mt-1 max-w-xs text-xs text-[var(--text-muted)]">
            {visibleListingGroups.length === 0
              ? 'Când scrii unui vânzător sau primești o întrebare la un anunț, conversațiile apar aici.'
              : 'Încearcă alt termen de căutare sau schimbă filtrul activ.'}
          </p>
          {visibleListingGroups.length === 0 ? (
            <Link
              href="/anunturi"
              className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#2563EB] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#1D4ED8]"
            >
              Explorează anunțurile
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setInboxFilter('all');
              }}
              className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-5 py-2.5 text-xs font-bold text-[var(--text)]"
            >
              Resetează filtrele
            </button>
          )}
        </div>
      ) : (
        <div className="min-h-0 flex-1 divide-y divide-[var(--border)] overflow-y-auto overscroll-contain pb-[calc(96px+env(safe-area-inset-bottom,0px))] lg:pb-0">
          {filteredListingGroups.map((group) => {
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
            const isSellingGroup = group.conversations.some((c) => c.seller_id === myId);
            const roleTag =
              effectiveStatus === 'sold'
                ? 'Vândut'
                : isSellingGroup
                ? 'Vând'
                : 'Cumpăr';

            return (
              <button
                key={group.listingId}
                type="button"
                onClick={() => handleClickGroup(group)}
                className={`flex min-h-[84px] w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-[var(--surface-muted)]/70 ${
                  isGroupSelected
                    ? 'border-l-[3.5px] border-l-[#2563EB] bg-[var(--primary-soft)]'
                    : 'border-l-[3.5px] border-l-transparent'
                }`}
              >
                {/* Left: 56x56 listing thumbnail + overlapping 24x24 avatar badge(s) */}
                <div className="relative h-14 w-14 shrink-0">
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={group.listing?.title || 'Anunț'}
                      className="h-14 w-14 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] object-cover"
                      loading="lazy"
                      decoding="async"
                    />
                  ) : (
                    <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-subtle)]">
                      <Package className="h-6 w-6" />
                    </div>
                  )}

                  <div className="absolute -bottom-1 -right-1 flex items-center">
                    {isMulti && secondParty ? (
                      <div className="flex -space-x-2">
                        {[firstParty, secondParty].map((party, idx) =>
                          party ? (
                            <span
                              key={idx}
                              className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-full border-2 border-[var(--surface)] bg-[var(--primary-soft)] text-[9px] font-bold text-[#2563EB] shadow-sm dark:text-[#60A5FA]"
                            >
                              {party.avatarUrl ? (
                                <img
                                  src={party.avatarUrl}
                                  alt={party.name}
                                  className="h-full w-full object-cover"
                                  loading="lazy"
                                  decoding="async"
                                />
                              ) : (
                                getInitials(party.name)
                              )}
                            </span>
                          ) : null
                        )}
                      </div>
                    ) : firstParty ? (
                      <span className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-full border-2 border-[var(--surface)] bg-[var(--primary-soft)] text-[9px] font-bold text-[#2563EB] shadow-sm dark:text-[#60A5FA]">
                        {firstParty.avatarUrl ? (
                          <img
                            src={firstParty.avatarUrl}
                            alt={firstParty.name}
                            className="h-full w-full object-cover"
                            loading="lazy"
                            decoding="async"
                          />
                        ) : (
                          getInitials(firstParty.name)
                        )}
                      </span>
                    ) : null}
                  </div>
                </div>

                {/* Center: Name + tag + time / Price · Title / Preview */}
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate font-heading text-sm font-bold text-[var(--text)]">
                        {isMulti
                          ? `${group.conversations.length} persoane`
                          : firstParty?.name || 'Utilizator Zoona'}
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          roleTag === 'Vândut'
                            ? 'bg-[var(--surface-muted)] text-[var(--text-subtle)]'
                            : roleTag === 'Vând'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-[var(--primary-soft)] text-[#2563EB] dark:text-[#60A5FA]'
                        }`}
                      >
                        {roleTag}
                      </span>
                    </div>
                    <span className="shrink-0 text-[11px] font-medium text-[var(--text-subtle)]">
                      {formatRelativeTimeRo(group.latestAt)}
                    </span>
                  </div>

                  <p className="truncate text-xs text-[var(--text)]">
                    {group.listing && (
                      <>
                        <PriceDisplay priceType={group.listing.priceType === 'on_request' ? 'on_request' : null} size="compact"><span className="font-extrabold">{formatListingPriceText(group.listing)}</span></PriceDisplay>
                        <span className="mx-1 text-[var(--text-subtle)]">·</span>
                      </>
                    )}
                    <span className="text-[var(--text-muted)]">
                      {group.listing?.title || 'Anunț indisponibil'}
                    </span>
                  </p>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <p
                      className={`truncate text-xs ${
                        group.totalUnread > 0
                          ? 'font-bold text-[var(--text)]'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {isMulti
                        ? `${group.conversations.length} conversații pe acest anunț`
                        : singleConv
                        ? getLastMessagePreview(singleConv)
                        : ''}
                    </p>
                    {group.totalUnread > 0 ? (
                      <span
                        aria-label={`${group.totalUnread} mesaje necitite`}
                        className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#2563EB]"
                      />
                    ) : (
                      <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-subtle)]" />
                    )}
                  </div>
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
          className="flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-[var(--text)] transition hover:bg-[var(--surface-muted)]"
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

      <div className="min-h-0 flex-1 divide-y divide-[var(--border)] overflow-y-auto overscroll-contain pb-[calc(96px+env(safe-area-inset-bottom,0px))] lg:pb-0">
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
              className={`flex min-h-[72px] w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-[var(--surface-muted)]/70 ${
                isSelected
                  ? 'border-l-[3.5px] border-l-[#2563EB] bg-[var(--primary-soft)]'
                  : 'border-l-[3.5px] border-l-transparent'
              }`}
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--primary-soft)] font-heading text-sm font-bold text-[#2563EB] dark:text-[#60A5FA]">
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
                <p className={`mt-0.5 truncate text-xs ${unread > 0 ? 'font-bold text-[var(--text)]' : 'text-[var(--text-muted)]'}`}>
                  {preview}
                </p>
              </div>

              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <span className="text-[11px] font-medium text-[var(--text-subtle)]">
                  {formatRelativeTimeRo(conv.last_message_at)}
                </span>
                {unread > 0 && (
                  <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" />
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
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[#2563EB] dark:text-[#60A5FA]">
            <MessageCircle className="h-7 w-7" />
          </div>
          <p className="font-heading text-base font-extrabold text-[var(--text)]">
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
    const otherUser = activeOtherUserId ? getUserById(activeOtherUserId) : undefined;
    const callablePhone =
      activeConv.seller_id !== myId && activeListing && !activeListing.hidePhone
        ? activeListing.contact_phone || otherUser?.phone || ''
        : otherUser?.phone || '';
    const isSellerRole = activeConv.seller_id === myId;
    const partnerRoleLabel = isSellerRole ? 'Cumpărător' : 'Vânzător';

    const quickReplies = activeListing?.priceType === 'on_request'
      ? [
          'Care e prețul?',
          'Mai este disponibil?',
          'Ne putem întâlni azi?',
          'Acceptați schimb?',
        ]
      : [
          'Mai este disponibil?',
          'Ne putem întâlni azi?',
          'Acceptați schimb?',
          'Care e ultimul preț?',
        ];

    const displayedMessages: Message[] = [
      ...activeMessages,
      ...(optimisticMsg && optimisticMsg.convId === activeConv.id
        ? [
            {
              id: '__optimistic__',
              conversation_id: activeConv.id,
              sender_id: myId,
              text: optimisticMsg.text,
              created_at: optimisticMsg.createdAt,
            } as Message,
          ]
        : []),
    ];

    return (
      <div
        className="fixed inset-x-0 z-50 flex flex-col overflow-hidden bg-[var(--bg)] lg:static lg:inset-auto lg:z-auto lg:h-full lg:min-h-0"
        style={
          !isDesktop && activeConv
            ? vvStyle
              ? { top: `${vvStyle.top}px`, height: `${vvStyle.height}px` }
              : { top: 0, height: '100dvh' }
            : undefined
        }
      >
        {/* 1. Partner Header (40px avatar, name, meta, Sună 44px + ⋮ 44x44px) */}
        <div className="z-20 flex min-h-[60px] shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 sm:px-4">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <button
              type="button"
              onClick={handleBackFromThread}
              aria-label="Înapoi"
              className="flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-[var(--text)] transition hover:bg-[var(--surface-muted)] lg:hidden"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>

            {activeOther?.avatarUrl ? (
              <img
                src={activeOther.avatarUrl}
                alt={activeOtherLabel}
                className="h-10 w-10 shrink-0 rounded-full border border-[var(--border)] object-cover"
              />
            ) : (
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--primary-soft)] font-heading text-xs font-extrabold text-[#2563EB] dark:text-[#60A5FA]">
                {getInitials(activeOtherLabel)}
              </span>
            )}

            <div className="min-w-0 flex-1">
              {!activeOther?.isHiddenSeller &&
              activeOtherUserId &&
              activeOtherUserId !== 'private-seller' ? (
                <Link
                  href={`/profil/${activeOtherUserId}`}
                  className="block truncate font-heading text-sm font-extrabold text-[var(--text)] hover:text-[#2563EB] hover:underline dark:hover:text-[#60A5FA]"
                >
                  {activeOtherLabel}
                </Link>
              ) : (
                <p className="truncate font-heading text-sm font-extrabold text-[var(--text)]">
                  {activeOtherLabel}
                </p>
              )}
              <p className="truncate text-[11px] font-medium text-[var(--text-muted)]">
                {partnerRoleLabel}
                {activeListing?.city ? ` · ${activeListing.city}` : ''}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {callablePhone && !activeOther?.isHiddenSeller && (
              <a
                href={`tel:${callablePhone.replace(/\s+/g, '')}`}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-xs font-bold text-[var(--text)] transition hover:border-[#2563EB]"
              >
                <Phone className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" />
                <span>Sună</span>
              </a>
            )}

            {activeOtherUserId && (
              <div className="relative shrink-0">
                <button
                  type="button"
                  id="chat-safety-menu-btn"
                  aria-label="Opțiuni conversație"
                  aria-expanded={safetyMenuOpen}
                  onClick={() => setSafetyMenuOpen((v) => !v)}
                  className="flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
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
                            className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#2563EB] transition hover:bg-[var(--primary-soft)] dark:text-[#60A5FA]"
                          >
                            <Shield className="h-4 w-4 shrink-0" />
                            <span>Revelează profilul meu</span>
                          </button>
                        )}
                      <button
                        type="button"
                        onClick={handleArchiveActiveConv}
                        className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[var(--text)] transition hover:bg-[var(--surface-muted)]"
                      >
                        <Archive className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                        <span>Arhivează conversația</span>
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
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 2. Pinned FINN-style Listing Bar (48x48 thumb, title, price + status, Vezi anunț →) */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface-muted)]/40 px-3.5 py-2.5 sm:px-4">
          {activeListing ? (
            <div className="flex min-w-0 flex-1 items-center gap-3">
              {listingThumb ? (
                <img
                  src={listingThumb}
                  alt={activeListing.title}
                  className="h-12 w-12 shrink-0 rounded-xl border border-[var(--border)] object-cover"
                />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text-subtle)]">
                  <Package className="h-5 w-5" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-[var(--text)] sm:text-sm">
                  {activeListing.title}
                </p>
                <div className="mt-0.5 flex flex-wrap items-center gap-2">
                  <PriceDisplay priceType={activeListing.priceType === 'on_request' ? 'on_request' : null} size="compact">
                    <span className="text-xs font-extrabold text-[var(--text)]">
                      {formatListingPriceText(activeListing)}
                    </span>
                  </PriceDisplay>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      activeListingStatus === 'active'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-[var(--surface)] text-[var(--text-subtle)]'
                    }`}
                  >
                    {activeListingStatus === 'active'
                      ? 'Activ'
                      : activeListingStatus === 'sold'
                      ? 'Vândut'
                      : 'Inactiv'}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text-subtle)]">
                <Package className="h-5 w-5" />
              </div>
              <p className="truncate text-xs font-bold text-[var(--text-muted)]">
                Anunț indisponibil
              </p>
            </div>
          )}

          <div className="flex shrink-0 items-center gap-2">
            {activeListing &&
              currentUser.id === activeListing.user_id &&
              activeListing.status === 'active' && (
                <button
                  type="button"
                  onClick={() => {
                    setMarkSoldListingId(activeListing.id);
                    setMarkSoldBuyerId(activeConv.buyer_id);
                  }}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-[#2563EB] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#1D4ED8]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Marchează vândut</span>
                  <span className="sm:hidden">Vândut</span>
                </button>
              )}
            {activeListing && (
              <Link
                href={`/anunt/${activeListing.slug}-${activeListing.id}`}
                className="inline-flex min-h-[44px] shrink-0 items-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-bold text-[#2563EB] transition hover:border-[#2563EB] dark:text-[#60A5FA]"
              >
                Vezi anunț →
              </Link>
            )}
          </div>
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
            const alreadyReviewed = reviews.some(
              (r) => r.transaction_id === tx.id && r.reviewer_id === currentUser.id
            );
            if (alreadyReviewed) return null;
            return (
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--primary-soft)] px-4 py-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                  <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                  Tranzacție finalizată — acum vă puteți evalua reciproc (21 zile).
                </span>
                <Link
                  href="/cont/evaluari"
                  className="font-bold text-[#2563EB] underline dark:text-[#60A5FA]"
                >
                  Evaluează acum →
                </Link>
              </div>
            );
          })()}

        {/* Sold / Inactive listing notice */}
        {activeListingStatus && activeListingStatus !== 'active' && (
          <div className="flex shrink-0 items-center gap-2 border-b border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2 text-xs font-medium text-[var(--text-muted)]">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[var(--warning)]" />
            <span>
              Acest anunț este marcat ca{' '}
              <strong>{activeListingStatus === 'sold' ? 'Vândut' : 'Inactiv'}</strong>.
            </span>
          </div>
        )}

        {/* Hidden seller profile banner */}
        {activeConv.sellerProfileRevealed === false && activeConv.seller_id === myId && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--primary-soft)]/60 px-4 py-2 text-xs">
            <span className="font-medium text-[var(--text)]">
              Profilul tău este ascuns în această conversație. Când trimiți primul mesaj, numele tău va deveni vizibil pentru acest cumpărător.
            </span>
            <button
              type="button"
              onClick={() => revealConversationProfile(activeConv.id)}
              className="min-h-[36px] shrink-0 rounded-lg bg-[#2563EB] px-3 py-1 text-[11px] font-bold text-white transition hover:bg-[#1D4ED8]"
            >
              Arată profilul meu
            </button>
          </div>
        )}

        {/* 3. Dismissible discrete safety tip */}
        {!safetyTipDismissed && (
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--warning-bg)]/80 px-4 py-1.5 text-[11px] text-[#92400E] dark:text-amber-200">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[var(--warning)]" />
              <span>Predare personală în locuri publice. Nu trimite datele cardului sau avans în chat.</span>
            </div>
            <button
              type="button"
              onClick={() => setSafetyTipDismissed(true)}
              aria-label="Închide sfatul de siguranță"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* 4. Messages list (sole scrollable region inside Level 3) */}
        <div
          ref={messagesContainerRef}
          className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain p-3.5 pb-[calc(112px+env(safe-area-inset-bottom,0px))] sm:p-4 lg:pb-4"
        >
          {activeMessages.length >= activeMessagesLimit && activeConv && (
            <div className="flex justify-center pb-1">
              <button
                type="button"
                onClick={() =>
                  setMessagesLimitByConv((prev) => ({
                    ...prev,
                    [activeConv.id]: (prev[activeConv.id] || 50) + 50,
                  }))
                }
                className="rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-muted)] transition hover:border-[#2563EB] hover:text-[#2563EB]"
              >
                Încarcă mesaje mai vechi
              </button>
            </div>
          )}
          {displayedMessages.map((msg, idx) => {
            const prev = displayedMessages[idx - 1];
            const currentDay = formatDayLabel(msg.created_at);
            const prevDay = prev ? formatDayLabel(prev.created_at) : '';
            const showDayDivider = currentDay && currentDay !== prevDay;

            const isMine = msg.sender_id === myId;
            const isSystem = msg.sender_id === 'system';
            const isPending = msg.id === '__optimistic__';

            return (
              <React.Fragment key={msg.id}>
                {showDayDivider && (
                  <div className="my-2 flex justify-center">
                    <span className="rounded-full bg-[var(--surface-muted)] px-3 py-0.5 text-[11px] font-semibold text-[var(--text-subtle)]">
                      {currentDay}
                    </span>
                  </div>
                )}

                {isSystem || msg.is_system ? (
                  msg.type === 'sale_completed' && msg.meta ? (
                    (() => {
                      const meta = msg.meta;
                      const isBuyerView = currentUser.id === meta.buyerId;
                      const existingBuyerReview = reviews.find(
                        (r) =>
                          r.transaction_id === meta.transactionId &&
                          r.reviewer_id === currentUser.id
                      );
                      const fallbackTx: Transaction =
                        transactions.find((t) => t.id === meta.transactionId) || {
                          id: meta.transactionId,
                          listing_id: meta.listingId,
                          listing_title: meta.listingTitle,
                          seller_id: meta.sellerId,
                          buyer_id: meta.buyerId,
                          marked_sold_at: msg.created_at,
                          review_window_ends_at: new Date(
                            new Date(msg.created_at).getTime() + 21 * 86400 * 1000
                          ).toISOString(),
                          status: 'completed',
                        };

                      return (
                        <div className="my-2 flex justify-center">
                          <div className="w-full max-w-[440px] rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xs">
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--success-bg)] px-2.5 py-1 text-[11px] font-bold text-[#047857] dark:text-[var(--success)]">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Vânzare finalizată
                            </span>

                            <div className="mt-3 flex items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-2.5">
                              {meta.listingThumb ? (
                                <img
                                  src={meta.listingThumb}
                                  alt={meta.listingTitle}
                                  className="h-10 w-10 shrink-0 rounded-lg border border-[var(--border)] object-cover"
                                  loading="lazy"
                                  decoding="async"
                                />
                              ) : (
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)]">
                                  <Package className="h-4 w-4" />
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-bold text-[var(--text)]">
                                  {meta.listingTitle} · {meta.listingPrice === 'Preț la cerere' ? <PriceDisplay priceType="on_request" size="compact" /> : meta.listingPrice}
                                </p>
                                <p className="truncate text-[11px] text-[var(--text-muted)]">
                                  Predare personală · {meta.listingCity}
                                </p>
                              </div>
                            </div>

                            {isBuyerView ? (
                              existingBuyerReview ? (
                                <div className="mt-3 rounded-xl bg-[var(--success-bg)] p-3 text-[#047857] dark:text-[var(--success)]">
                                  <div className="flex items-center gap-1.5 text-xs font-bold">
                                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                                    <span>Evaluarea ta a fost trimisă — mulțumim!</span>
                                  </div>
                                  <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                                    <span>
                                      Ai evaluat vânzătorul ·{' '}
                                      {formatMessageTime(existingBuyerReview.created_at)}
                                    </span>
                                    <span className="inline-flex items-center gap-0.5">
                                      {Array.from({
                                        length:
                                          existingBuyerReview.stars ||
                                          Math.max(
                                            1,
                                            Math.min(5, Math.round(existingBuyerReview.overall_score / 2))
                                          ),
                                      }).map((_, i) => (
                                        <Star
                                          key={i}
                                          className="h-3.5 w-3.5 fill-[#B45309] text-[#B45309] dark:fill-[#FBBF24] dark:text-[#FBBF24]"
                                        />
                                      ))}
                                    </span>
                                  </div>
                                </div>
                              ) : (
                                <div className="mt-3">
                                  <p className="text-sm font-bold text-[var(--text)]">
                                    {meta.sellerName} a marcat produsul ca vândut către tine.
                                  </p>
                                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                                    Ai 60 de secunde să lași o evaluare? Ajută alți utilizatori Zoona
                                    să cumpere cu încredere.
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRatingTarget({
                                        transaction: fallbackTx,
                                        partnerName: meta.sellerName,
                                      })
                                    }
                                    className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#1D4ED8]"
                                  >
                                    <span>Lasă o evaluare</span>
                                    <Star className="h-4 w-4 fill-current" />
                                  </button>
                                  <div className="mt-1.5 flex items-center justify-between gap-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        showToast('Poți lăsa evaluarea oricând din acest card.')
                                      }
                                      className="inline-flex min-h-[44px] items-center py-2 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
                                    >
                                      Mai târziu
                                    </button>
                                    <span className="text-[11px] text-[var(--text-muted)]">
                                      Mesaj automat Zoona · {formatMessageTime(msg.created_at)}
                                    </span>
                                  </div>
                                </div>
                              )
                            ) : (
                              <div className="mt-3">
                                <p className="text-xs font-semibold text-[var(--text)]">
                                  Ai marcat produsul ca vândut către{' '}
                                  {meta.buyerName || 'cumpărător'} · Invitația de evaluare a fost
                                  trimisă.
                                </p>
                                <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                                  Mesaj automat Zoona · {formatMessageTime(msg.created_at)}
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })()
                  ) : msg.text.startsWith('Atenție:') ? (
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
                      className={`max-w-[78%] rounded-[18px] px-3.5 py-2.5 text-sm shadow-xs ${
                        isMine
                          ? 'rounded-br-[6px] bg-[#2563EB] text-white'
                          : 'rounded-bl-[6px] bg-[#F1F5F9] text-[#0F172A] dark:bg-[#1E293B] dark:text-[#F8FAFC]'
                      } ${isPending ? 'opacity-75' : ''}`}
                    >
                      <p className="whitespace-pre-wrap break-words leading-relaxed">{msg.text}</p>
                      <div
                        className={`mt-1 flex items-center justify-end gap-1 text-[10px] tabular-nums ${
                          isMine ? 'text-white/80' : 'text-[var(--text-subtle)]'
                        }`}
                      >
                        <span>{formatMessageTime(msg.created_at)}</span>
                        {isMine &&
                          (isPending ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <CheckCheck className="h-3.5 w-3.5" />
                          ))}
                      </div>
                    </div>
                  </div>
                )}
              </React.Fragment>
            );
          })}

          {failedMsgText && (
            <div className="flex justify-end">
              <div role="alert" className="max-w-[78%] break-words rounded-2xl border border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3.5 py-2.5 text-xs text-[var(--danger)]">
                <p className="font-semibold">Mesajul nu s-a putut trimite: „{failedMsgText}”</p>
                {sendError && <p className="mt-1 leading-snug">{sendError.message}</p>}
                {canRetryFailedMsg ? (
                  <button
                    type="button"
                    onClick={retryFailedMessage}
                    className="mt-1.5 inline-flex min-h-[36px] items-center rounded-lg bg-[var(--danger)] px-3 py-1 text-xs font-bold text-white"
                  >
                    Reîncearcă
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={dismissFailedMessage}
                    aria-label="Șterge mesajul netrimis"
                    className="mt-1.5 inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-current px-3 py-1 text-xs font-bold"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    Șterge
                  </button>
                )}
              </div>
            </div>
          )}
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
        {sendError && !failedMsgText && (
          <div role="alert" className="relative z-40 mx-3 mb-2 flex shrink-0 items-start justify-between gap-2 rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3 py-2 text-xs text-[var(--danger)]">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{sendError.message}</span>
            </div>
            {failedMsgText && canRetryFailedMsg && (
              <button
                type="button"
                onClick={retryFailedMessage}
                className="shrink-0 font-bold underline"
              >
                Reîncearcă
              </button>
            )}
          </div>
        )}

        {/* 5. Quick reply chips + Composer (Floating GLASS on mobile < 1024px, docked on desktop) */}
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
              className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-bold text-[#2563EB] hover:border-[#2563EB] dark:text-[#60A5FA]"
            >
              Deblochează
            </button>
          </div>
        ) : (
          <div className="shrink-0">
            {/* Quick Reply Chips */}
            <div className="no-scrollbar hidden items-center gap-1.5 overflow-x-auto border-t border-[var(--border)] bg-[var(--surface)] px-3.5 pt-2.5 lg:flex">
              {quickReplies.map((qr) => (
                <button
                  key={qr}
                  type="button"
                  onClick={() => {
                    setDraft(qr);
                    composerInputRef.current?.focus();
                  }}
                  className="min-h-[36px] shrink-0 whitespace-nowrap rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1 text-xs font-semibold text-[var(--text)] transition hover:border-[#2563EB]/50 hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
                >
                  {qr}
                </button>
              ))}
            </div>

            {/* Mobile Floating GLASS Composer (< 1024px) & Desktop Composer (>= 1024px) */}
            <div className="zoona-glass-dock fixed inset-x-3 bottom-[calc(10px+env(safe-area-inset-bottom,0px))] z-30 rounded-[24px] p-1.5 backdrop-blur-[18px] lg:static lg:inset-auto lg:rounded-none lg:border-0 lg:bg-[var(--surface)] lg:p-3 lg:shadow-none lg:backdrop-blur-none">
              {/* Quick replies on mobile above input if draft empty */}
              {!draft && (
                <div className="no-scrollbar mb-1.5 flex items-center gap-1.5 overflow-x-auto px-1 lg:hidden">
                  {quickReplies.map((qr) => (
                    <button
                      key={qr}
                      type="button"
                      onClick={() => {
                        setDraft(qr);
                        composerInputRef.current?.focus();
                      }}
                      className="min-h-[36px] shrink-0 whitespace-nowrap rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-semibold text-[var(--text)]"
                    >
                      {qr}
                    </button>
                  ))}
                </div>
              )}

              <form onSubmit={(e) => void handleSend(e)} className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Atașează fișier"
                  onClick={() => showToast('Atașarea de poze în chat va fi disponibilă în curând.')}
                  className="flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
                >
                  <Paperclip className="h-5 w-5" />
                </button>
                <input
                  ref={composerInputRef}
                  type="text"
                  value={draft}
                  disabled={sendingMsg}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    if (sendError) setSendError(null);
                  }}
                  placeholder="Scrie un mesaj..."
                  className="min-h-[44px] min-w-0 flex-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-base text-[var(--text)] placeholder:text-[var(--text-subtle)] lg:bg-[var(--surface-muted)]"
                />
                <button
                  type="submit"
                  disabled={sendingMsg || !draft.trim()}
                  aria-label="Trimite mesaj"
                  className="flex h-11 min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#2563EB] px-3.5 text-sm font-bold text-white transition hover:bg-[#1D4ED8] disabled:opacity-60 lg:px-4"
                >
                  {sendingMsg ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  <span className="hidden lg:inline">Trimite</span>
                </button>
              </form>
              <p className="hidden px-2 pt-1.5 text-[10px] text-[var(--text-subtle)] lg:block">
                {CHAT_SAFETY_WARNING_TEXT}
              </p>
            </div>
          </div>
        )}
      </div>
    );
  };

  const showLevel2InSidebar = Boolean(selectedGroup && selectedGroup.conversations.length >= 2);

  return (
    <div className="mx-auto max-w-[1240px] px-0 py-0 lg:px-6 lg:py-4 lg:pb-[104px]">
      <div className="grid min-h-[calc(100dvh-4rem)] bg-[var(--bg)] lg:h-[calc(100dvh-11.5rem)] lg:min-h-[500px] lg:grid-cols-[368px_minmax(0,1fr)] lg:overflow-hidden lg:rounded-[18px] lg:border lg:border-[var(--border)] lg:bg-[var(--bg)]">
        {/* Left column on desktop; active screen on mobile when not in Level 3 */}
        <div
          className={`flex min-h-0 flex-col overflow-hidden bg-[var(--bg)] lg:border-r lg:border-[var(--border)] ${
            activeConv ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {showLevel2InSidebar && selectedGroup
            ? renderLevel2(selectedGroup)
            : renderLevel1()}
        </div>

        {/* Right column on desktop; active screen on mobile when in Level 3 */}
        <div
          className={`flex min-h-0 flex-col overflow-hidden bg-[var(--bg)] ${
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

      <RatingModal
        transaction={ratingTarget?.transaction ?? null}
        partnerNameOverride={ratingTarget?.partnerName}
        onClose={() => setRatingTarget(null)}
      />
    </div>
  );
}

function MessagesHub() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { unreadMessagesCount } = useMarketplace();
  const activeTab = searchParams.get('tab') === 'joburi' ? 'joburi' : 'anunturi';
  const [jobsUnread, setJobsUnread] = useState(0);

  const switchTab = (next: 'anunturi' | 'joburi') => {
    if (next === 'joburi') {
      router.replace('/mesaje?tab=joburi');
    } else {
      router.replace('/mesaje');
    }
  };

  return (
    <div>
      <div className="mx-auto max-w-[1360px] px-4 pt-3 sm:px-6">
        <div className="inline-flex rounded-full border border-[var(--border)] bg-[var(--surface)] p-1 shadow-2xs" role="tablist" aria-label="Tip mesaje">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'anunturi'}
            onClick={() => switchTab('anunturi')}
            className={
              'inline-flex min-h-[40px] items-center gap-2 rounded-full px-4 text-sm font-bold transition ' +
              (activeTab === 'anunturi'
                ? 'bg-[#2563EB] text-white'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]')
            }
          >
            <span>Anunțuri</span>
            {unreadMessagesCount > 0 && (
              <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[11px] font-bold">
                {unreadMessagesCount}
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'joburi'}
            onClick={() => switchTab('joburi')}
            className={
              'inline-flex min-h-[40px] items-center gap-2 rounded-full px-4 text-sm font-bold transition ' +
              (activeTab === 'joburi'
                ? 'bg-[#6D28D9] text-white'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]')
            }
          >
            <span>Joburi</span>
            {jobsUnread > 0 && (
              <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[11px] font-bold">
                {jobsUnread}
              </span>
            )}
          </button>
        </div>
      </div>

      {activeTab === 'joburi' ? (
        <JobMessagesTab onUnreadChange={setJobsUnread} />
      ) : (
        <MessagesContent />
      )}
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
      <MessagesHub />
    </Suspense>
  );
}
