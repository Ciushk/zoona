'use client';

import Link from 'next/link';
import { Briefcase, Heart, Home, MessageCircle, Phone } from 'lucide-react';
import { formatWhatsAppUrl } from '@/lib/diacritics';

export interface ListingMobileContactBarProps {
  inGallery?: boolean;
  callMenuOpen: boolean;
  setCallMenuOpen: (value: boolean | ((v: boolean) => boolean)) => void;
  phoneAuthPrompt: boolean;
  currentUser: unknown;
  openAuthModal: () => void;
  phoneRevealError: { message: string; code?: string } | null;
  callPhone?: string;
  whatsappPhone?: string;
  isUnavailable: boolean;
  revealedPhone: string | null;
  revealedWhatsapp: string | null;
  phoneRevealed: boolean;
  handleRevealPhone: () => Promise<void> | void;
  listingTitle: string;
  fav: boolean;
  toggleFavorite: () => void;
  isJob: boolean;
  isOwner: boolean;
  existingApplication: unknown;
  handleApplyClick: () => void;
  setMsgError: (v: null) => void;
  setMsgModalOpen: (v: boolean) => void;
}

/**
 * Mobile floating glass contact bar of the listing page (Acasă, Favorite, Mesaj, Sună).
 * Shared by the listing page and the fullscreen photo gallery, so both stay identical.
 */
export function ListingMobileContactBar(props: ListingMobileContactBarProps) {
  const {
    inGallery = false,
    callMenuOpen,
    setCallMenuOpen,
    phoneAuthPrompt,
    currentUser,
    openAuthModal,
    phoneRevealError,
    callPhone,
    whatsappPhone,
    isUnavailable,
    revealedPhone,
    revealedWhatsapp,
    phoneRevealed,
    handleRevealPhone,
    fav,
    toggleFavorite,
    isJob,
    isOwner,
    existingApplication,
    handleApplyClick,
    setMsgError,
    setMsgModalOpen,
  } = props;
  const listing = { title: props.listingTitle };

  return (
    <>
      {/* Glass Blur Backdrop for Mobile Call/WhatsApp Bubbles */}
      {callMenuOpen && (
        <div
          onClick={(e) => {
            if (inGallery) e.stopPropagation();
            setCallMenuOpen(false);
          }}
          aria-hidden="true"
          className={inGallery ? 'absolute inset-0 z-[29] bg-[rgba(0,0,0,0.35)] backdrop-blur-[4px] transition-opacity duration-[180ms] motion-reduce:transition-none lg:hidden' : 'fixed inset-0 z-40 bg-black/15 backdrop-blur-[4px] transition-opacity duration-[180ms] motion-reduce:transition-none dark:bg-black/35 lg:hidden'}
        />
      )}

      <div
        data-zoona-bottom-bar="true"
        data-zoona-gallery-contact={inGallery ? 'true' : undefined}
        onClick={(e) => {
          if (!inGallery || !callMenuOpen) return;
          const target = e.target as HTMLElement;
          if (target === e.currentTarget || target.getAttribute('role') === 'menu') {
            e.stopPropagation();
            setCallMenuOpen(false);
          }
        }}
        className={`${inGallery ? 'absolute z-[30]' : 'fixed z-50'} left-[calc(0.75rem+env(safe-area-inset-left,0px))] right-[calc(0.75rem+env(safe-area-inset-right,0px))] bottom-[calc(12px+env(safe-area-inset-bottom,0px))] lg:hidden`}>
        {phoneAuthPrompt && !currentUser && (
          <div className="mx-auto mb-2 flex max-w-md items-center justify-between gap-2 rounded-2xl border border-[var(--primary)]/30 bg-[var(--surface)]/95 px-3.5 py-2.5 text-xs text-[var(--text)] shadow-lg backdrop-blur-md">
            <span className="font-semibold">Autentifică-te pentru a vedea numărul de telefon</span>
            <button
              type="button"
              onClick={() => openAuthModal()}
              className="min-h-[36px] shrink-0 rounded-lg bg-[#2563EB] px-3 py-1 text-[11px] font-bold text-white"
            >
              Intră în cont
            </button>
          </div>
        )}
        {phoneRevealError && (
          <div className="mx-auto mb-2 flex max-w-md flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--danger)]/30 bg-[var(--surface)]/95 px-3.5 py-2.5 text-xs font-medium text-[var(--danger)] shadow-lg backdrop-blur-md">
            <span>{phoneRevealError.message}</span>
            {phoneRevealError.code === 'email_unverified' && (
              <Link href="/cont" className="font-bold text-[var(--primary)] underline">
                Confirmă emailul →
              </Link>
            )}
          </div>
        )}

        {callMenuOpen && callPhone && whatsappPhone && (
          <div
            role="menu"
            aria-label="Opțiuni contact telefonic"
            className="mx-auto mb-2.5 flex max-w-[460px] flex-col items-end gap-2 transition-all duration-[180ms] motion-reduce:transition-none"
          >
            <a
              role="menuitem"
              href={
                isUnavailable
                  ? undefined
                  : formatWhatsAppUrl(revealedWhatsapp || whatsappPhone, listing.title)
              }
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                setCallMenuOpen(false);
                if (!isUnavailable && !phoneRevealed) {
                  void handleRevealPhone();
                }
              }}
              className="inline-flex min-h-[48px] items-center gap-2.5 rounded-full bg-[#16A34A] px-4 py-2.5 text-sm font-bold text-white shadow-lg transition duration-[180ms] hover:bg-[#15803D] active:scale-95 motion-reduce:transition-none"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-4 w-4 shrink-0 fill-current"
              >
                <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.49 0 .16 5.33.16 11.9c0 2.1.55 4.15 1.59 5.96L0 24l6.33-1.66a11.86 11.86 0 0 0 5.73 1.46h.01c6.57 0 11.9-5.33 11.9-11.9 0-3.18-1.24-6.17-3.45-8.42Zm-8.46 18.3h-.01a9.86 9.86 0 0 1-5.03-1.38l-.36-.21-3.76.99 1-3.66-.24-.38a9.86 9.86 0 0 1-1.51-5.24c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 7 2.9a9.84 9.84 0 0 1 2.89 7c0 5.45-4.44 9.87-9.88 9.87Zm5.42-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.42-.07-.12-.27-.2-.57-.35Z" />
              </svg>
              <span>WhatsApp</span>
            </a>

            <a
              role="menuitem"
              href={
                isUnavailable
                  ? undefined
                  : `tel:${(revealedPhone || callPhone).replace(/\s+/g, '')}`
              }
              onClick={() => {
                setCallMenuOpen(false);
                if (!isUnavailable && !phoneRevealed) {
                  void handleRevealPhone();
                }
              }}
              className="inline-flex min-h-[48px] items-center gap-2.5 rounded-full bg-[#2563EB] px-4 py-2.5 text-sm font-bold text-white shadow-lg transition duration-[180ms] hover:bg-[#1D4ED8] active:scale-95 motion-reduce:transition-none"
            >
              <Phone className="h-4 w-4 shrink-0" />
              <span>Sună acum</span>
            </a>
          </div>
        )}

        <div className="zoona-glass-dock mx-auto flex max-w-[460px] items-center gap-2 rounded-full p-[6px]">
          <Link
            href="/"
            aria-label="Acasă"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)] active:scale-95"
          >
            <Home className="h-5 w-5" />
          </Link>

          <button
            type="button"
            onClick={() => toggleFavorite()}
            aria-label={fav ? "Scoate de la favorite" : "Adaugă la favorite"}
            aria-pressed={fav}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition hover:bg-[var(--surface-muted)] active:scale-95 ${
              fav ? 'text-[#EF4444]' : 'text-[var(--text-muted)] hover:text-[#EF4444]'
            }`}
          >
            <Heart className={`h-5 w-5 ${fav ? 'fill-[#EF4444] text-[#EF4444]' : ''}`} />
          </button>

          <button
            type="button"
            disabled={isUnavailable}
            onClick={() => {
              setCallMenuOpen(false);
              if (isJob && !isOwner && !existingApplication) {
                handleApplyClick();
                return;
              }
              setMsgError(null);
              setMsgModalOpen(true);
            }}
            className={`flex min-h-[44px] min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#2563EB] px-4 text-xs font-bold text-white shadow-sm transition hover:bg-[#1D4ED8] active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 ${
              callPhone || whatsappPhone ? 'flex-[3]' : 'flex-1'
            }`}
          >
            {isJob && !isOwner && !existingApplication ? (
              <>
                <Briefcase className="h-4 w-4 shrink-0" />
                <span>Aplică</span>
              </>
            ) : (
              <>
                <MessageCircle className="h-4 w-4 shrink-0" />
                <span>Mesaj</span>
              </>
            )}
          </button>

          {callPhone && whatsappPhone ? (
            <button
              type="button"
              disabled={isUnavailable}
              aria-expanded={callMenuOpen}
              aria-haspopup="menu"
              onClick={() => setCallMenuOpen((v) => !v)}
              className={`flex min-h-[44px] min-w-0 flex-[2] items-center justify-center gap-1.5 rounded-full border px-3 text-xs font-bold transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 ${
                callMenuOpen
                  ? 'border-[#2563EB] bg-[#2563EB]/12 text-[#2563EB] dark:text-[#60A5FA]'
                  : 'border-[#E5E7EB] bg-[var(--surface)]/85 text-[var(--text)] hover:border-[var(--primary)] dark:border-[#1F2937]'
              }`}
            >
              <Phone className="h-4 w-4 shrink-0 text-[var(--primary)]" />
              <span className="truncate">Sună</span>
            </button>
          ) : callPhone ? (
            <a
              href={
                isUnavailable
                  ? undefined
                  : `tel:${(revealedPhone || callPhone).replace(/\s+/g, '')}`
              }
              onClick={() => {
                if (!isUnavailable && !phoneRevealed) {
                  void handleRevealPhone();
                }
              }}
              aria-disabled={isUnavailable}
              className={`flex min-h-[44px] min-w-0 flex-[2] items-center justify-center gap-1.5 rounded-full border border-[#E5E7EB] bg-[var(--surface)]/85 px-3 text-xs font-bold text-[var(--text)] transition hover:border-[var(--primary)] active:scale-95 dark:border-[#1F2937] ${
                isUnavailable ? 'pointer-events-none opacity-50' : ''
              }`}
            >
              <Phone className="h-4 w-4 shrink-0 text-[var(--primary)]" />
              <span className="truncate">Sună</span>
            </a>
          ) : (
            whatsappPhone && (
              <a
                href={
                  isUnavailable
                    ? undefined
                    : formatWhatsAppUrl(revealedWhatsapp || whatsappPhone, listing.title)
                }
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  if (!isUnavailable && !phoneRevealed) {
                    void handleRevealPhone();
                  }
                }}
                aria-disabled={isUnavailable}
                className={`flex min-h-[44px] min-w-0 flex-[2] items-center justify-center gap-1.5 rounded-full border border-[#E5E7EB] bg-[var(--surface)]/85 px-3 text-xs font-bold text-[var(--primary)] transition active:scale-95 dark:border-[#1F2937] ${
                  isUnavailable ? 'pointer-events-none opacity-50' : ''
                }`}
              >
                <Phone className="h-4 w-4 shrink-0" />
                <span className="truncate">WhatsApp</span>
              </a>
            )
          )}
        </div>
      </div>
    </>
  );
}
