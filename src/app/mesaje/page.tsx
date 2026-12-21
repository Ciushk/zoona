'use client';

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, MessageCircle, Send, ShieldAlert, Star } from 'lucide-react';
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
    revealConversationProfile,
  } = useMarketplace();

  const [markSoldListingId, setMarkSoldListingId] = useState<string | null>(null);
  const [markSoldBuyerId, setMarkSoldBuyerId] = useState<string | null>(null);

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

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !draft.trim()) return;
    sendReplyInConversation(activeConv.id, draft);
    setDraft('');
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
  const activeOtherUser = activeConv
    ? getUserById(activeConv.seller_id === myId ? activeConv.buyer_id : activeConv.seller_id)
    : undefined;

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
              const other = getUserById(conv.seller_id === myId ? conv.buyer_id : conv.seller_id);
              const isMaskedSeller = conv.sellerProfileRevealed === false && conv.buyer_id === myId;
              const displayOtherName = isMaskedSeller
                ? 'Vânzător privat'
                : other?.name || 'Utilizator Zoona';
              const lastMsg = messages.filter((m) => m.conversation_id === conv.id).slice(-1)[0];
              const isSelected = conv.id === activeConv?.id;

              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => setActiveId(conv.id)}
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
          {activeListing && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <img
                  src={activeListing.images[0]?.url || '/images/iphone_14_pro.jpg'}
                  alt={activeListing.title}
                  className="h-11 w-14 shrink-0 rounded-lg object-cover"
                />
                <div className="min-w-0">
                  <Link
                    href={`/anunt/${activeListing.slug}-${activeListing.id}`}
                    className="block truncate text-sm font-bold text-[var(--text)] hover:text-[var(--primary)]"
                  >
                    {activeListing.title}
                  </Link>
                  <p className="text-xs text-[var(--text-muted)]">
                    {activeConv?.sellerProfileRevealed === false && activeConv.buyer_id === myId
                      ? 'Vânzător privat'
                      : activeOtherUser?.name}{' '}
                    · {formatPrice(activeListing.price, activeListing.currency)}
                  </p>
                </div>
              </div>

              {activeConv &&
                currentUser.id === activeListing.user_id &&
                activeListing.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMarkSoldListingId(activeListing.id);
                      setMarkSoldBuyerId(activeConv.buyer_id);
                    }}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3 py-2 text-xs font-bold text-white transition hover:bg-[var(--primary-hover)]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Marchează vândut
                  </button>
                )}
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
          <div className="flex items-center gap-2 bg-[var(--warning-bg)] px-4 py-2 text-[11px] text-[#92400E]">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[var(--warning)]" />
            <span>Nu trimite datele cardului sau avans în chat. Preferă predarea personală.</span>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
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
                <div
                  key={msg.id}
                  className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm ${
                      mine
                        ? 'rounded-br-md bg-[var(--primary)] text-white'
                        : 'rounded-bl-md bg-[var(--surface-muted)] text-[var(--text)]'
                    }`}
                  >
                    <p>{msg.text}</p>
                    <p
                      className={`mt-1 text-[10px] ${
                        mine ? 'text-white/75' : 'text-[var(--text-subtle)]'
                      }`}
                    >
                      {formatRelativeTimeRo(msg.created_at)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Input */}
          <form onSubmit={handleSend} className="flex gap-2 border-t border-[var(--border)] p-3">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Scrie un mesaj..."
              className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2.5 text-sm text-[var(--text)]"
            />
            <button
              type="submit"
              aria-label="Trimite mesaj"
              className="flex items-center justify-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[var(--primary-hover)]"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Trimite</span>
            </button>
          </form>
        </div>
      </div>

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
