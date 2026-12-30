'use client';

import { PriceDisplay } from '@/components/PriceDisplay';
import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Heart,
  MapPin,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { getListingPriceDisplay } from '@/lib/diacritics';
import {
  buildSavedSearchHref,
  getListingThumbnailUrl,
  savedSearchToFilters,
} from '@/lib/saved-search-utils';
import { filterAndSortListings } from '@/lib/search';
import type { Listing, SavedSearch } from '@/lib/types';
import { useMarketplace } from './MarketplaceProvider';

const STORY_SEEN_STORAGE_KEY = 'zoona_story_seen_v1';
const STORY_DURATION_MS = 5000;
const MAX_ITEMS_PER_STORY = 10;

type SeenMap = Record<string, string[]>;

interface StoryGroup {
  search: SavedSearch;
  label: string;
  items: Listing[];
  thumbnailUrl: string | null;
  unseenCount: number;
  firstUnseenIndex: number;
}

const subscribeNoop = () => () => {};

function readSeenMap(): SeenMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORY_SEEN_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as SeenMap;
  } catch {
    return {};
  }
}

function writeSeenMap(map: SeenMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORY_SEEN_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function SavedSearchStories() {
  const {
    listings,
    savedSearches,
    currency,
    isFavorite,
    toggleFavorite,
  } = useMarketplace();

  const hydrated = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  );

  const [seenMap, setSeenMap] = useState<SeenMap>(() => readSeenMap());
  const [activeStoryIndex, setActiveStoryIndex] = useState<number | null>(null);
  const [slideIndex, setSlideIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  // Keep snapshot of unseen IDs at the moment a story is opened so "Nou" badge stays visible on that slide
  const [openedUnseenIds, setOpenedUnseenIds] = useState<Set<string>>(() => new Set());

  const progressRef = useRef(0);
  const pointerDownPosRef = useRef<{ x: number; y: number; time: number } | null>(null);

  const stories = useMemo<StoryGroup[]>(() => {
    if (savedSearches.length === 0) return [];
    const groups: StoryGroup[] = [];

    for (const ss of savedSearches) {
      const filters = savedSearchToFilters(ss);
      const res = filterAndSortListings(listings, {
        ...filters,
        sort: 'noi',
        currency,
      });
      const items = res.items.slice(0, MAX_ITEMS_PER_STORY);
      if (items.length === 0) continue;

      const seenIds = new Set(seenMap[ss.id] || []);
      const unseenCount = hydrated
        ? items.filter((item) => !seenIds.has(item.id)).length
        : 0;
      const firstUnseenIdx = hydrated
        ? items.findIndex((item) => !seenIds.has(item.id))
        : 0;

      const newestWithThumb = items.find((item) => Boolean(getListingThumbnailUrl(item)));
      const thumbnailUrl = newestWithThumb
        ? getListingThumbnailUrl(newestWithThumb)
        : null;

      groups.push({
        search: ss,
        label: ss.label || ss.query || 'Căutare salvată',
        items,
        thumbnailUrl,
        unseenCount,
        firstUnseenIndex: firstUnseenIdx >= 0 ? firstUnseenIdx : 0,
      });
    }

    return groups;
  }, [savedSearches, listings, currency, seenMap, hydrated]);

  const markSlideSeen = useCallback((searchId: string, listingId: string) => {
    setSeenMap((prev) => {
      const existing = prev[searchId] || [];
      if (existing.includes(listingId)) return prev;
      const nextForSearch = [listingId, ...existing].slice(0, 60);
      const next = { ...prev, [searchId]: nextForSearch };
      writeSeenMap(next);
      return next;
    });
  }, []);

  const activeStory =
    activeStoryIndex !== null && stories[activeStoryIndex]
      ? stories[activeStoryIndex]
      : null;
  const activeListing =
    activeStory && activeStory.items[slideIndex]
      ? activeStory.items[slideIndex]
      : null;

  const openStory = useCallback(
    (storyIdx: number) => {
      const group = stories[storyIdx];
      if (!group) return;
      const seenSet = new Set(seenMap[group.search.id] || []);
      const unseenSet = new Set(
        group.items.filter((item) => !seenSet.has(item.id)).map((item) => item.id)
      );
      setOpenedUnseenIds(unseenSet);
      setActiveStoryIndex(storyIdx);
      setSlideIndex(group.firstUnseenIndex);
      progressRef.current = 0;
      setProgress(0);
      setIsPaused(false);
      const initialListing = group.items[group.firstUnseenIndex];
      if (initialListing) {
        markSlideSeen(group.search.id, initialListing.id);
      }
    },
    [stories, seenMap, markSlideSeen]
  );

  const closeStory = useCallback(() => {
    setActiveStoryIndex(null);
    setSlideIndex(0);
    progressRef.current = 0;
    setProgress(0);
    setIsPaused(false);
  }, []);

  const goNext = useCallback(() => {
    if (activeStoryIndex === null) return;
    const currentGroup = stories[activeStoryIndex];
    if (!currentGroup) {
      closeStory();
      return;
    }
    if (slideIndex + 1 < currentGroup.items.length) {
      const nextSlideIdx = slideIndex + 1;
      setSlideIndex(nextSlideIdx);
      progressRef.current = 0;
      setProgress(0);
      const nextListing = currentGroup.items[nextSlideIdx];
      if (nextListing) {
        markSlideSeen(currentGroup.search.id, nextListing.id);
      }
      return;
    }
    if (activeStoryIndex + 1 < stories.length) {
      const nextIdx = activeStoryIndex + 1;
      const nextGroup = stories[nextIdx];
      const seenSet = new Set(seenMap[nextGroup.search.id] || []);
      setOpenedUnseenIds(
        new Set(
          nextGroup.items
            .filter((item) => !seenSet.has(item.id))
            .map((item) => item.id)
        )
      );
      setActiveStoryIndex(nextIdx);
      setSlideIndex(nextGroup.firstUnseenIndex);
      progressRef.current = 0;
      setProgress(0);
      const nextListing = nextGroup.items[nextGroup.firstUnseenIndex];
      if (nextListing) {
        markSlideSeen(nextGroup.search.id, nextListing.id);
      }
      return;
    }
    closeStory();
  }, [activeStoryIndex, slideIndex, stories, seenMap, closeStory, markSlideSeen]);

  const goPrev = useCallback(() => {
    if (activeStoryIndex === null) return;
    const currentGroup = stories[activeStoryIndex];
    if (slideIndex > 0) {
      const prevSlideIdx = slideIndex - 1;
      setSlideIndex(prevSlideIdx);
      progressRef.current = 0;
      setProgress(0);
      const prevListing = currentGroup?.items[prevSlideIdx];
      if (currentGroup && prevListing) {
        markSlideSeen(currentGroup.search.id, prevListing.id);
      }
      return;
    }
    if (activeStoryIndex > 0) {
      const prevIdx = activeStoryIndex - 1;
      const prevGroup = stories[prevIdx];
      const seenSet = new Set(seenMap[prevGroup.search.id] || []);
      setOpenedUnseenIds(
        new Set(
          prevGroup.items
            .filter((item) => !seenSet.has(item.id))
            .map((item) => item.id)
        )
      );
      const targetSlideIdx = Math.max(0, prevGroup.items.length - 1);
      setActiveStoryIndex(prevIdx);
      setSlideIndex(targetSlideIdx);
      progressRef.current = 0;
      setProgress(0);
      const prevListing = prevGroup.items[targetSlideIdx];
      if (prevListing) {
        markSlideSeen(prevGroup.search.id, prevListing.id);
      }
    } else {
      progressRef.current = 0;
      setProgress(0);
    }
  }, [activeStoryIndex, slideIndex, stories, seenMap, markSlideSeen]);

  const goNextRef = useRef(goNext);
  useEffect(() => {
    goNextRef.current = goNext;
  }, [goNext]);

  // Auto-advance timer (5s per slide, pauses on press-and-hold)
  useEffect(() => {
    if (!activeStory || !activeListing || isPaused) return;
    const intervalMs = 50;
    const step = (intervalMs / STORY_DURATION_MS) * 100;

    const timer = window.setInterval(() => {
      const next = progressRef.current + step;
      if (next >= 100) {
        progressRef.current = 0;
        setProgress(0);
        goNextRef.current();
      } else {
        progressRef.current = next;
        setProgress(next);
      }
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [activeStory, activeListing, isPaused]);

  // Keyboard navigation + body scroll lock while viewer is open
  useEffect(() => {
    if (!activeStory || !activeListing) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeStory();
      else if (e.key === 'ArrowRight') goNext();
      else if (e.key === 'ArrowLeft') goPrev();
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [activeStory, activeListing, closeStory, goNext, goPrev]);

  if (stories.length === 0) {
    return null;
  }

  const activePriceDisplay = activeListing
    ? getListingPriceDisplay(activeListing, currency)
    : null;
  const activeThumb = activeListing ? getListingThumbnailUrl(activeListing) : null;
  const activeFav = activeListing ? isFavorite(activeListing.id) : false;

  return (
    <>
      {/* Compact horizontal Story strip under search */}
      <div
        aria-label="Căutări salvate — noutăți"
        className="no-scrollbar mt-4 flex items-start gap-3 overflow-x-auto pb-1 pt-0.5"
      >
        {stories.map((story, idx) => {
          const hasUnseen = story.unseenCount > 0;
          return (
            <button
              key={story.search.id}
              type="button"
              onClick={() => openStory(idx)}
              className="group flex shrink-0 flex-col items-center gap-1.5 focus:outline-none"
            >
              <div className="relative">
                <div
                  className={`rounded-full p-[2.5px] transition group-hover:scale-105 ${
                    hasUnseen
                      ? 'bg-gradient-to-tr from-[var(--primary)] via-sky-400 to-[var(--accent)] shadow-sm'
                      : 'bg-[var(--border)]'
                  }`}
                >
                  <div className="h-14 w-14 overflow-hidden rounded-full border-2 border-[var(--bg)] bg-[var(--surface-muted)] sm:h-16 sm:w-16">
                    {story.thumbnailUrl ? (
                      <img
                        src={story.thumbnailUrl}
                        alt={story.label}
                        className="h-full w-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[var(--primary)]">
                        <Search className="h-5 w-5" />
                      </div>
                    )}
                  </div>
                </div>
                {hasUnseen && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-[var(--bg)] bg-[var(--accent)] px-1 text-[10px] font-extrabold tabular-nums text-white shadow-sm">
                    {story.unseenCount}
                  </span>
                )}
              </div>
              <span className="max-w-[72px] truncate text-center text-[11px] font-semibold text-[var(--text)] sm:max-w-[82px]">
                {story.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Story Viewer Modal */}
      {activeStory && activeListing && activePriceDisplay && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Story: ${activeStory.label}`}
          className="fixed inset-0 z-[125] flex items-center justify-center bg-black/90 sm:p-4"
          onClick={closeStory}
        >
          <div
            className="relative flex h-full w-full select-none flex-col overflow-hidden bg-slate-950 text-white sm:h-[min(86vh,760px)] sm:w-full sm:max-w-[420px] sm:rounded-3xl sm:border sm:border-white/15 sm:shadow-2xl"
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => {
              pointerDownPosRef.current = {
                x: e.clientX,
                y: e.clientY,
                time: Date.now(),
              };
              setIsPaused(true);
            }}
            onPointerUp={(e) => {
              setIsPaused(false);
              const start = pointerDownPosRef.current;
              pointerDownPosRef.current = null;
              if (!start) return;
              const elapsed = Date.now() - start.time;
              const dx = Math.abs(e.clientX - start.x);
              const dy = Math.abs(e.clientY - start.y);
              // Only treat quick taps without drag as left/right navigation
              if (elapsed < 280 && dx < 14 && dy < 14) {
                const rect = e.currentTarget.getBoundingClientRect();
                const relX = e.clientX - rect.left;
                if (relX < rect.width / 3) {
                  goPrev();
                } else {
                  goNext();
                }
              }
            }}
            onPointerCancel={() => {
              pointerDownPosRef.current = null;
              setIsPaused(false);
            }}
            onPointerLeave={() => {
              pointerDownPosRef.current = null;
              setIsPaused(false);
            }}
          >
            {/* Background listing image */}
            <div className="absolute inset-0 bg-slate-900">
              {activeThumb ? (
                <img
                  src={activeThumb}
                  alt={activeListing.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-800 to-slate-950 text-slate-400">
                  <Sparkles className="h-10 w-10 text-sky-400" />
                  <span className="text-sm font-medium">Anunț fără fotografie</span>
                </div>
              )}
              <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/80 via-black/40 to-transparent" />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-black/95 via-black/75 to-transparent" />
            </div>

            {/* Top progress bars & header */}
            <div className="relative z-10 px-3.5 pt-3.5 sm:px-4 sm:pt-4">
              <div className="flex gap-1">
                {activeStory.items.map((item, idx) => {
                  const widthPct =
                    idx < slideIndex ? 100 : idx === slideIndex ? progress : 0;
                  return (
                    <div
                      key={item.id}
                      className="h-1 flex-1 overflow-hidden rounded-full bg-white/30"
                    >
                      <div
                        className="h-full rounded-full bg-white transition-[width] duration-75 ease-linear"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  );
                })}
              </div>

              <div className="mt-3 flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-xs font-bold text-white drop-shadow">
                    {activeStory.label}
                  </span>
                  {openedUnseenIds.has(activeListing.id) && (
                    <span className="shrink-0 rounded-full bg-[var(--accent)] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white shadow-sm">
                      Nou
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onPointerUp={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    closeStory();
                  }}
                  aria-label="Închide story"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition hover:bg-black/70"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Subtle desktop prev/next arrows */}
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                goPrev();
              }}
              aria-label="Anunțul anterior"
              className="absolute left-2 top-1/2 z-10 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-sm transition hover:bg-black/65 sm:flex"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                goNext();
              }}
              aria-label="Anunțul următor"
              className="absolute right-2 top-1/2 z-10 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-sm transition hover:bg-black/65 sm:flex"
            >
              <ChevronRight className="h-5 w-5" />
            </button>

            {/* Bottom info & actions */}
            <div
              className="relative z-10 mt-auto space-y-3 p-4 pb-6 sm:p-5"
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  {activePriceDisplay.kind === 'exchange' ? (
                    <span className="inline-flex items-center gap-1.5 font-heading text-xl font-extrabold text-white">
                      <ArrowLeftRight className="h-4 w-4 text-sky-400" />
                      Schimb
                    </span>
                  ) : (
                    <span className="font-heading text-2xl font-extrabold text-white">
                      {activePriceDisplay.kind === 'on_request' ? (
                        <PriceDisplay priceType="on_request" className="!text-[#F8FAFC] [&>svg]:!text-[#CBD5E1]" />
                      ) : (
                        activePriceDisplay.primary
                      )}
                      {activePriceDisplay.secondary && (
                        <span className="ml-1 text-xs font-semibold text-white/80">
                          {activePriceDisplay.secondary}
                        </span>
                      )}
                    </span>
                  )}
                  {activePriceDisplay.acceptsExchange && activePriceDisplay.kind === 'priced' && (
                    <span className="rounded-full bg-sky-500/25 px-2.5 py-0.5 text-[11px] font-semibold text-sky-200 backdrop-blur-sm">
                      Acceptă schimb
                    </span>
                  )}
                </div>

                <h3 className="line-clamp-2 font-heading text-base font-bold leading-snug text-white">
                  {activeListing.title}
                </h3>

                <div className="flex items-center gap-1.5 text-xs font-medium text-white/80">
                  <MapPin className="h-3.5 w-3.5 text-sky-400" />
                  <span>{activeListing.city}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <Link
                  href={`/anunt/${activeListing.slug}-${activeListing.id}`}
                  onClick={closeStory}
                  className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 py-2.5 text-sm font-bold text-white shadow-lg transition hover:bg-[var(--primary-hover)]"
                >
                  <span>Mergi la anunț</span>
                  <ExternalLink className="h-4 w-4" />
                </Link>

                <button
                  type="button"
                  onClick={() => toggleFavorite(activeListing.id)}
                  aria-label={activeFav ? 'Scoate de la favorite' : 'Adaugă la favorite'}
                  className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-bold backdrop-blur-sm transition ${
                    activeFav
                      ? 'border-red-400/60 bg-red-500/25 text-red-200'
                      : 'border-white/25 bg-white/10 text-white hover:bg-white/20'
                  }`}
                >
                  <Heart
                    className={`h-4 w-4 ${activeFav ? 'fill-red-400 text-red-400' : ''}`}
                  />
                  {activeListing.favorites_count >= 1 && (
                    <span className="tabular-nums">{activeListing.favorites_count}</span>
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between text-xs text-white/75">
                <span className="tabular-nums">
                  {slideIndex + 1} / {activeStory.items.length}
                </span>
                <Link
                  href={buildSavedSearchHref(activeStory.search)}
                  onClick={closeStory}
                  className="font-semibold text-white/90 underline underline-offset-2 hover:text-white"
                >
                  Vezi toate
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
