'use client';
import { beginLogin, clearReturnTo, readReturnTo } from '@/lib/return-to';
import { isListingPubliclyVisible } from '@/lib/listing-visibility';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
export type AuthMode = 'options' | 'email-login' | 'email-register' | 'reset';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  FacebookAuthProvider,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  signInWithCredential,
  signInWithCustomToken,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updatePassword,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  getCurrentPositionWithFallback,
  isNativeAndroidApp,
  isAndroidWebViewOrNative,
  registerNativePushNotifications,
  NativeFacebookLoginCancelledError,
  signInWithNativeFacebook,
  setNativeFacebookAuthActive,
  signInWithNativeGoogle,
  signInWithNativeYahoo,
  NativeAuthCancelledError,
  sendNativeAuthDiag,
  serializeNativeAuthError,
} from '@/lib/capacitor';
import {
  auth,
  db,
  facebookProvider,
  googleProvider,
  yahooProvider,
  isFirebaseConfigured,
  mapFirebaseAuthError,
  mapFirestoreError,
} from '@/lib/firebase';
import {
  IN_APP_GOOGLE_ERROR_MESSAGE,
  isDisallowedUserAgentError,
  isInAppBrowser,
  isMobileAuthBrowser,
  clearFacebookRedirectPending,
  FACEBOOK_REDIRECT_PREPAINT_SCRIPT,
  hasPendingFacebookRedirect,
  markFacebookRedirectPending,
} from '@/lib/auth-browser';
import { deleteUploadedImages } from '@/lib/imageUpload';
import { analyzeChatMessage } from '@/lib/anti-spam';
import { sanitizeProfanity } from '@/lib/content-safety';
import { trackContactSeller, trackSignUp } from '@/lib/analytics';
import {
  createFirestoreListing,
  createFirestoreReview,
  deleteFirestoreListing,
  fetchFirestoreListingById,
  fetchReviewsForUser,
  fetchUserConversations,
  fetchUserListings,
  fetchUserPreferences,
  fetchUserProfile,
  fetchUsersByIds,
  fetchUserPromotionOrders,
  fetchUserTransactions,
  revealFirestoreConversationProfile,
  saveUserPreferences,
  sendSaleCompletedSystemMessage,
  updateFirestoreListing,
  updateFirestoreReview,
  upsertFirestoreTransaction,
  upsertUserProfile,
} from '@/lib/firestore-service';
import { formatListingPriceText } from '@/lib/diacritics';
import {
  DEMO_CURRENT_USER_ID,
  SEED_CONVERSATIONS,
  SEED_LISTINGS,
  SEED_MESSAGES,
  SEED_REVIEWS,
  SEED_TRANSACTIONS,
  SEED_USERS,
} from '@/lib/seed-data';
import { getPromotionPackage } from '@/lib/pricing';
import { computeExpiresAt } from '@/lib/listing-lifecycle';
import { isBusinessUser } from '@/lib/business-account';
import {
  computeOverallScore,
  isTransactionWindowOpen,
  REVIEW_WINDOW_DAYS,
} from '@/lib/ratings';
import { detectNearestLocality, lookupLocality, rememberLocality, type ResolvedLocality } from '@/lib/localities-client';
import { distanceKm } from '@/lib/locations';
import type {
  AppNotification,
  Conversation,
  Currency,
  Listing,
  Message,
  PromotionOrder,
  PromotionTier,
  Report,
  Review,
  ReviewScores,
  SavedSearch,
  Transaction,
  UserProfile,
} from '@/lib/types';

interface MarketplaceState {
  ready: boolean;
  currency: Currency;
  setCurrency: (c: Currency) => void;
  selectedCity: string;
  setSelectedCity: (city: string, location?: ResolvedLocality, options?: { silent?: boolean }) => void;
  selectedLocation: ResolvedLocality | null;
  gpsCity: string | null;
  gpsCoords: { lat: number; lng: number } | null;
  gpsLoading: boolean;
  requestGpsLocation: (silent?: boolean) => Promise<string | null>;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  largeText: boolean;
  toggleLargeText: () => void;

  // Auth
  currentUser: UserProfile | null;
  loginDemo: (method?: string, customName?: string, customPhone?: string) => UserProfile;
  loginWithGoogle: () => Promise<UserProfile>;
  loginWithFacebook: () => Promise<UserProfile>;
  loginWithYahoo: () => Promise<UserProfile>;
  loginWithEmail: (email: string, password: string) => Promise<UserProfile>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<UserProfile>;
  sendPasswordReset: (email: string) => Promise<string>;
  sendVerificationEmail: () => Promise<{
    ok: boolean;
    alreadyVerified?: boolean;
    message: string;
    retryAfterSeconds?: number;
  }>;
  refreshEmailVerificationStatus: () => Promise<boolean>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  deleteAccount: () => Promise<void>;
  logout: () => void;
  authModalOpen: boolean;
  authModalMode: AuthMode;
  authModalTitle: string | null;
  authModalSubtitle: string | null;
  openAuthModal: (
    onSuccess?: (user: UserProfile) => void,
    initialMode?: AuthMode,
    options?: { title?: string; subtitle?: string }
  ) => void;
  closeAuthModal: () => void;
  appReady: boolean;
  authResolved: boolean;
  profileLoaded: boolean;
  listingsLoaded: boolean;
  hydrateInitialListings: (items: Listing[]) => void;
  liveNewListingIds: Set<string>;
  liveExitingIds: Set<string>;

  // Data
  listings: Listing[];
  users: UserProfile[];
  transactions: Transaction[];
  reviews: Review[];
  notifications: AppNotification[];
  favorites: string[];
  savedSearches: SavedSearch[];
  conversations: Conversation[];
  messages: Message[];
  promotionOrders: PromotionOrder[];

  // Actions
  getUserById: (id: string) => UserProfile | undefined;
  getListingById: (id: string) => Listing | undefined;
  updateUserProfile: (patch: Partial<UserProfile>) => Promise<void>;
  rememberListingPhone: (phone: string, asBusiness: boolean) => Promise<void>;
  refreshListings: (options?: { fresh?: boolean }) => Promise<void>;
  markFirstListingPromoUsed: () => void;
  toggleFavorite: (listingId: string) => void;
  isFavorite: (listingId: string) => boolean;
  saveSearch: (search: Omit<SavedSearch, 'id' | 'user_id' | 'created_at'>) => void;
  removeSavedSearch: (id: string) => void;
  addListing: (
    listing: Omit<Listing, 'id' | 'views_count' | 'favorites_count' | 'created_at' | 'updated_at' | 'bumped_at'> & {
      id?: string;
    }
  ) => Promise<Listing>;
  updateListing: (id: string, patch: Partial<Listing>) => void;
  patchListingViewsLocal: (listingId: string, viewsCount: number) => void;
  republishListing: (id: string) => void;
  deleteListing: (id: string) => Promise<void>;
  promoteListing: (listingId: string, tier: Exclude<PromotionTier, 'none'>) => void;
  markListingAsSold: (
    listingId: string,
    buyerId: string | null,
    options?: { soldOnZoona?: boolean; skipToast?: boolean; quantitySold?: number }
  ) => Transaction | null;
  assignTransactionBuyer: (transactionId: string, buyerId: string) => void;
  submitReview: (
    transactionId: string,
    scores: ReviewScores,
    comment: string,
    options?: {
      stars?: number;
      tags?: string[];
      skipToast?: boolean;
      fallbackTransaction?: Transaction;
    }
  ) => { ok: boolean; error?: string; publishedNow?: boolean; review?: Review };
  replyToReview: (reviewId: string, replyText: string) => { ok: boolean; error?: string };
  deleteReview: (reviewId: string) => void;
  reportReview: (reviewId: string, reason: string, details?: string) => void;
  markNotificationRead: (id: string) => void;
  markNotificationsRead: () => void;
  sendMessage: (
    listingId: string,
    sellerId: string,
    text: string
  ) => Promise<{
    ok: boolean;
    conversationId?: string;
    error?: string;
    code?: string;
    retryable?: boolean;
    safetyWarning?: boolean;
    profanityWarning?: string;
  }>;
  sendReplyInConversation: (
    conversationId: string,
    text: string
  ) => Promise<{
    ok: boolean;
    conversationId?: string;
    error?: string;
    code?: string;
    retryable?: boolean;
    safetyWarning?: boolean;
    profanityWarning?: string;
  }>;
  blockChatUser: (
    targetUserId: string,
    unblock?: boolean
  ) => Promise<{ ok: boolean; error?: string }>;
  reportChatUser: (params: {
    reportedUserId: string;
    conversationId?: string;
    listingId?: string;
    reason: string;
    details?: string;
  }) => Promise<{ ok: boolean; message?: string; error?: string }>;
  revealConversationProfile: (conversationId: string) => void;
  markConversationRead: (conversationId: string) => Promise<void>;
  unreadMessagesCount: number;
  addReport: (report: Omit<Report, 'id' | 'created_at'>) => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const MarketplaceContext = createContext<MarketplaceState | null>(null);

const STORAGE_KEY = 'zoona_state_v2';
const UI_PREFS_STORAGE_KEY = 'zoona_ui_prefs';

interface PersistedSlice {
  currency?: Currency;
  selectedCity?: string;
  selectedLocation?: ResolvedLocality | null;
  cityManuallySelected?: boolean;
  theme?: 'light' | 'dark';
  largeText?: boolean;
  isLoggedIn?: boolean;
  favorites?: string[];
  savedSearches?: SavedSearch[];
  customListings?: Listing[];
  listingPatches?: Record<string, Partial<Listing>>;
  deletedListingIds?: string[];
  conversations?: Conversation[];
  messages?: Message[];
  transactions?: Transaction[];
  reviews?: Review[];
  notifications?: AppNotification[];
}

function buildProfileFromFirebaseUser(fbUser: FirebaseUser, fallbackCity: string): UserProfile {
  const providerId = fbUser.providerData[0]?.providerId || '';
  const authProvider: UserProfile['auth_provider'] =
    providerId === 'google.com'
      ? 'google'
      : providerId === 'facebook.com'
      ? 'facebook'
      : 'email';
  return {
    id: fbUser.uid,
    name: fbUser.displayName || fbUser.email?.split('@')[0] || 'Utilizator Zoona',
    avatar_url: fbUser.photoURL || null,
    phone: fbUser.phoneNumber || '',
    email: fbUser.email || '',
    phone_verified: Boolean(fbUser.phoneNumber),
    id_verified: Boolean(fbUser.emailVerified || authProvider === 'google'),
    email_verified: Boolean(fbUser.emailVerified || authProvider === 'google'),
    auth_provider: authProvider,
    accountType: 'individual',
    onboardingCompleted: false,
    avg_response_minutes: null,
    response_sample_count: 0,
    rating_avg: 0,
    rating_count: 0,
    city: '',
    county: '',
    created_at: new Date().toISOString(),
  };
}

export function MarketplaceProvider({
  children,
  initialListings,
}: {
  children: React.ReactNode;
  initialListings?: Listing[];
}) {
  const [ready, setReady] = useState(false);
  const [currency, setCurrencyState] = useState<Currency>('RON');
  const [selectedCity, setSelectedCityState] = useState<string>('Toată țara');
  const [selectedLocationState, setSelectedLocationState] = useState<ResolvedLocality | null>(null);
  const selectedLocation =
    selectedLocationState && selectedLocationState.name === selectedCity ? selectedLocationState : null;
  const [cityManuallySelected, setCityManuallySelected] = useState<boolean>(false);
  const [gpsCity, setGpsCity] = useState<string | null>(null);
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [largeText, setLargeText] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthMode>('options');
  const [authModalTitle, setAuthModalTitle] = useState<string | null>(null);
  const [authModalSubtitle, setAuthModalSubtitle] = useState<string | null>(null);
  const [authCallback, setAuthCallback] = useState<((user: UserProfile) => void) | null>(null);

  const [firestoreListings, setFirestoreListings] = useState<Listing[]>(
    () => initialListings ?? []
  );
  const [authResolved, setAuthResolved] = useState<boolean>(() => !isFirebaseConfigured || !auth);
  const [facebookAuthPending, setFacebookAuthPending] = useState<'leaving' | 'returning' | null>(null);
  const facebookLoginInFlightRef = useRef(false);
  const nativeFacebookLoginRef = useRef<Promise<UserProfile> | null>(null);
  const facebookAuthPendingRef = useRef<'leaving' | 'returning' | null>(null);

  const updateFacebookAuthPending = useCallback((state: 'leaving' | 'returning' | null) => {
    facebookAuthPendingRef.current = state;
    if (state === null) facebookLoginInFlightRef.current = false;
    if (typeof document !== 'undefined' && state === null) {
      document.documentElement.removeAttribute('data-zoona-fb-pending');
    }
    setFacebookAuthPending(state);
  }, []);
  const [profileLoaded, setProfileLoaded] = useState<boolean>(false);
  const [listingsLoaded, setListingsLoaded] = useState<boolean>(
    () => !isFirebaseConfigured || (Array.isArray(initialListings) && initialListings.length > 0)
  );
  const [liveNewListingIds, setLiveNewListingIds] = useState<Set<string>>(() => new Set());
  const [liveExitingListings, setLiveExitingListings] = useState<Record<string, Listing>>({});
  const liveExitingIds = useMemo(
    () => new Set(Object.keys(liveExitingListings)),
    [liveExitingListings]
  );
  const liveSyncBaselineRef = useRef<Map<string, Listing> | null>(
    initialListings && initialListings.length > 0
      ? new Map(initialListings.filter((l) => l.status === 'active').map((l) => [l.id, l]))
      : null
  );
  const liveTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  const hydrateInitialListings = useCallback((items: Listing[]) => {
    if (!items || items.length === 0) return;
    setFirestoreListings((prev) => (prev.length === 0 ? items : prev));
    setListingsLoaded(true);
    if (liveSyncBaselineRef.current === null) {
      liveSyncBaselineRef.current = new Map(
        items.filter((l) => l.status === 'active').map((l) => [l.id, l])
      );
    }
  }, []);

  const [customListings, setCustomListings] = useState<Listing[]>([]);
  const liveExitTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const deletedListingIdsRef = useRef<Set<string>>(new Set());

  const startListingExit = useCallback((item: Listing) => {
    if (liveExitTimersRef.current.has(item.id)) return;
    setLiveNewListingIds((prev) => {
      if (!prev.has(item.id)) return prev;
      const next = new Set(prev);
      next.delete(item.id);
      return next;
    });
    setLiveExitingListings((prev) => ({
      ...prev,
      [item.id]: { ...item, status: 'active' },
    }));
    const t = setTimeout(() => {
      liveTimersRef.current.delete(t);
      liveExitTimersRef.current.delete(item.id);
      setLiveExitingListings((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
    }, 450);
    liveTimersRef.current.add(t);
    liveExitTimersRef.current.set(item.id, t);
  }, []);

  const startListingsEnter = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    for (const id of ids) {
      const exitTimer = liveExitTimersRef.current.get(id);
      if (exitTimer) {
        clearTimeout(exitTimer);
        liveTimersRef.current.delete(exitTimer);
        liveExitTimersRef.current.delete(id);
      }
    }
    setLiveExitingListings((prev) => {
      if (!ids.some((id) => id in prev)) return prev;
      const next = { ...prev };
      for (const id of ids) delete next[id];
      return next;
    });
    setLiveNewListingIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.add(id);
      return next;
    });
    const t = setTimeout(() => {
      liveTimersRef.current.delete(t);
      setLiveNewListingIds((prev) => {
        const next = new Set(prev);
        for (const id of ids) next.delete(id);
        return next;
      });
    }, 900);
    liveTimersRef.current.add(t);
  }, []);

  const applyLiveListingsDiff = useCallback((nextItems: Listing[]) => {
    const deleted = deletedListingIdsRef.current;
    const nextActiveMap = new Map<string, Listing>();
    for (const item of nextItems) {
      if (item.status === 'active' && !deleted.has(item.id)) {
        nextActiveMap.set(item.id, item);
      }
    }

    const prevActiveMap = liveSyncBaselineRef.current;
    if (prevActiveMap !== null) {
      const addedIds: string[] = [];
      for (const id of nextActiveMap.keys()) {
        if (!prevActiveMap.has(id) && !deletingListingIdsRef.current.has(id)) {
          addedIds.push(id);
        }
      }

      const removedItems: Listing[] = [];
      for (const [id, prevItem] of prevActiveMap.entries()) {
        if (!nextActiveMap.has(id)) {
          removedItems.push(prevItem);
        }
      }

      startListingsEnter(addedIds);
      for (const item of removedItems) startListingExit(item);

      // Remove local copies that would otherwise reappear after a remote hard deletion.
      const nextIds = new Set(nextItems.map((item) => item.id));
      const hardRemoved = removedItems.filter((item) => !nextIds.has(item.id)).map((item) => item.id);
      if (hardRemoved.length > 0) {
        setCustomListings((prev) => {
          if (!prev.some((item) => hardRemoved.includes(item.id))) return prev;
          return prev.filter((item) => !hardRemoved.includes(item.id));
        });
      }
    }

    liveSyncBaselineRef.current = nextActiveMap;
    setFirestoreListings((prev) => {
      if (prev.length === nextItems.length) {
        let same = true;
        for (let i = 0; i < prev.length; i++) {
          const a = prev[i];
          const b = nextItems[i];
          if (
            a.id !== b.id ||
            a.updated_at !== b.updated_at ||
            a.bumped_at !== b.bumped_at ||
            a.status !== b.status ||
            a.views_count !== b.views_count ||
            a.favorites_count !== b.favorites_count ||
            a.promotion_tier !== b.promotion_tier ||
            a.promoted_until !== b.promoted_until ||
            a.homepage_promoted_until !== b.homepage_promoted_until
          ) {
            same = false;
            break;
          }
        }
        if (same) return prev;
      }
      return nextItems;
    });
    setListingsLoaded(true);
  }, []);
  const sessionRestoredAttemptedRef = useRef<boolean>(false);
  const sessionSyncedUidRef = useRef<string | null>(null);
  const syncFirebaseUserRef = useRef<((fbUser: FirebaseUser) => Promise<UserProfile>) | null>(null);
  const appReady = authResolved && listingsLoaded;
  const [firestoreUsers, setFirestoreUsers] = useState<UserProfile[]>([]);
  const [listingPatches, setListingPatches] = useState<Record<string, Partial<Listing>>>({});
  const [deletedListingIds, setDeletedListingIds] = useState<string[]>([]);
  useEffect(() => {
    for (const id of deletedListingIds) deletedListingIdsRef.current.add(id);
  }, [deletedListingIds]);
  const deletingListingIdsRef = useRef<Set<string>>(new Set());
  const [favorites, setFavorites] = useState<string[]>([]);
  const [savedSearches, setSavedSearches] = useState<SavedSearch[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>(SEED_CONVERSATIONS);
  const [messages, setMessages] = useState<Message[]>(SEED_MESSAGES);
  const [transactions, setTransactions] = useState<Transaction[]>(SEED_TRANSACTIONS);
  const [reviews, setReviews] = useState<Review[]>(SEED_REVIEWS);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [firestoreNotifications, setFirestoreNotifications] = useState<AppNotification[]>([]);
  const [promotionOrders, setPromotionOrders] = useState<PromotionOrder[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const requestGpsLocation = useCallback(
    async (silent = false): Promise<string | null> => {
      if (
        typeof window === 'undefined' ||
        (!isNativeAndroidApp() && !('geolocation' in navigator))
      ) {
        if (!silent) showToast('Dispozitivul nu suportă localizarea GPS.');
        return null;
      }
      setGpsLoading(true);
      try {
        const pos = await getCurrentPositionWithFallback();
        if (!pos.ok) {
          if (!silent) {
            showToast(
              pos.denied
                ? 'Permisiunea GPS a fost refuzată. Poți alege orașul manual.'
                : 'Nu am putut detecta locația. Poți alege orașul manual.'
            );
          }
          return null;
        }
        setGpsCoords({ lat: pos.lat, lng: pos.lng });
        const nearest = await detectNearestLocality(pos.lat, pos.lng);
        setGpsCity(nearest.name);
        setSelectedCityState(nearest.name);
        setSelectedLocationState({
          name: nearest.name,
          slug: nearest.slug,
          county: nearest.county,
          lat: nearest.lat,
          lng: nearest.lng,
        });
        setCityManuallySelected(false);
        if (!silent) showToast('Locația detectată: ' + nearest.name);
        return nearest.name;
      } finally {
        setGpsLoading(false);
      }
    },
    [showToast]
  );

  // Hydrate from localStorage on client mount & request GPS location on entry
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const savedCurr = localStorage.getItem('zoona_currency');
        if (savedCurr === 'EUR' || savedCurr === 'RON') {
          setCurrencyState(savedCurr);
        }
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as PersistedSlice;
          if (!savedCurr && parsed.currency) setCurrencyState(parsed.currency);
          if (parsed.selectedCity) {
            setSelectedCityState(parsed.selectedCity);
            const savedLocation = parsed.selectedLocation;
            if (
              savedLocation &&
              savedLocation.name === parsed.selectedCity &&
              typeof savedLocation.county === 'string' &&
              Number.isFinite(savedLocation.lat) &&
              Number.isFinite(savedLocation.lng)
            ) {
              rememberLocality(savedLocation);
              setSelectedLocationState(savedLocation);
            }
          }
          if (parsed.cityManuallySelected) {
            setCityManuallySelected(true);
          }
          if (parsed.theme) {
            setTheme(parsed.theme);
            document.documentElement.classList.toggle('dark', parsed.theme === 'dark');
            document.documentElement.setAttribute('data-theme', parsed.theme);
          }
          if (typeof parsed.largeText === 'boolean') {
            setLargeText(parsed.largeText);
            if (parsed.largeText) {
              document.documentElement.setAttribute('data-zoom', 'large');
            } else {
              document.documentElement.removeAttribute('data-zoom');
            }
          }
          if (!isFirebaseConfigured && parsed.isLoggedIn) {
            const demo = SEED_USERS.find((u) => u.id === DEMO_CURRENT_USER_ID) || null;
            setCurrentUser(demo);
          }
          if (Array.isArray(parsed.favorites)) setFavorites(parsed.favorites);
          if (Array.isArray(parsed.savedSearches)) setSavedSearches(parsed.savedSearches);
          if (Array.isArray(parsed.customListings)) setCustomListings(parsed.customListings);
          if (parsed.listingPatches) setListingPatches(parsed.listingPatches);
          if (Array.isArray(parsed.deletedListingIds)) setDeletedListingIds(parsed.deletedListingIds);
          if (Array.isArray(parsed.conversations)) {
            const demoConvIds = new Set(['conv-1', 'conv-2', 'conv-3']);
            setConversations(parsed.conversations.filter((c) => !demoConvIds.has(c.id)));
          }
          if (Array.isArray(parsed.messages)) {
            const demoMsgIds = new Set(['msg-1', 'msg-2', 'msg-3', 'msg-4', 'msg-5']);
            setMessages(parsed.messages.filter((m) => !demoMsgIds.has(m.id)));
          }
          if (Array.isArray(parsed.transactions)) setTransactions(parsed.transactions);
          if (Array.isArray(parsed.reviews)) setReviews(parsed.reviews);
          if (Array.isArray(parsed.notifications)) setNotifications(parsed.notifications);
        }
      } catch {
        // Ignore storage errors
      } finally {
        setReady(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Load public listings via CDN-cached /api/listings & subscribe to Firebase Auth state
  useEffect(() => {
    if (!isFirebaseConfigured) return;

    let cancelled = false;
    const timersRef = liveTimersRef;

    if (!initialListings || initialListings.length === 0) {
      fetch('/api/listings')
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { ok?: boolean; items?: Listing[] } | null) => {
          if (!cancelled && data?.ok && Array.isArray(data.items) && data.items.length > 0) {
            setFirestoreListings((prev) => {
              const map = new Map<string, Listing>();
              for (const item of data.items!) map.set(item.id, item);
              for (const existing of prev) {
                if (!map.has(existing.id)) map.set(existing.id, existing);
              }
              return Array.from(map.values());
            });
          }
        })
        .catch(() => {});
    }

    if (!auth) return;
    const returningFromFacebook = hasPendingFacebookRedirect();
    let facebookReturnFinished = false;
    let facebookReturnTimeout: ReturnType<typeof setTimeout> | undefined;
    const finishFacebookReturn = () => {
      if (!returningFromFacebook) return;
      facebookReturnFinished = true;
      if (facebookReturnTimeout) clearTimeout(facebookReturnTimeout);
      if (!cancelled) updateFacebookAuthPending(null);
    };
    if (returningFromFacebook) {
      queueMicrotask(() => {
        if (!cancelled && !facebookReturnFinished) updateFacebookAuthPending('returning');
      });
      facebookReturnTimeout = setTimeout(() => {
        clearFacebookRedirectPending();
        finishFacebookReturn();
      }, 15000);
    }
    getRedirectResult(auth)
      .then(async (cred) => {
        let savedProvider = '';
        let savedNext = '';
        try {
          const rawMeta = window.localStorage.getItem('zoona_auth_redirect_v2');
          if (rawMeta) {
            window.localStorage.removeItem('zoona_auth_redirect_v2');
            const parsed = JSON.parse(rawMeta) as {
              provider?: string;
              next?: string;
              expiresAt?: number;
            };
            if (!parsed.expiresAt || parsed.expiresAt > Date.now()) {
              savedProvider = parsed.provider || '';
              savedNext = parsed.next || '';
            }
          }
          if (!savedNext) {
            savedNext = window.sessionStorage.getItem('zoona_auth_redirect_next') || '';
          }
          window.sessionStorage.removeItem('zoona_auth_redirect');
          window.sessionStorage.removeItem('zoona_auth_redirect_provider');
          window.sessionStorage.removeItem('zoona_auth_redirect_next');
        } catch {
          // Ignore storage errors
        }
        if (returningFromFacebook) clearFacebookRedirectPending();

        let navigating = false;
        try {
          if (cred?.user) {
            if (syncFirebaseUserRef.current) {
              await syncFirebaseUserRef.current(cred.user);
            }
            setAuthModalOpen(false);
            if (
              !isAndroidWebViewOrNative() &&
              savedNext &&
              savedNext.startsWith('/') &&
              !savedNext.startsWith('//') &&
              typeof window !== 'undefined' &&
              `${window.location.pathname}${window.location.search}` !== savedNext
            ) {
              navigating = true;
              window.location.assign(savedNext);
            }
          } else if (savedProvider) {
            // Clear stale redirect metadata if no credential returned
          }
        } finally {
          if (!navigating) finishFacebookReturn();
        }
      })
      .catch((err) => {
        if (returningFromFacebook) clearFacebookRedirectPending();
        finishFacebookReturn();
        if (!err) return;
        let savedProvider = returningFromFacebook ? 'facebook' : '';
        try {
          const rawMeta = window.localStorage.getItem('zoona_auth_redirect_v2');
          if (rawMeta) {
            window.localStorage.removeItem('zoona_auth_redirect_v2');
            const parsed = JSON.parse(rawMeta) as { provider?: string };
            savedProvider = parsed.provider || '';
          }
          savedProvider =
            savedProvider || window.sessionStorage.getItem('zoona_auth_redirect_provider') || '';
          window.sessionStorage.removeItem('zoona_auth_redirect');
          window.sessionStorage.removeItem('zoona_auth_redirect_provider');
          window.sessionStorage.removeItem('zoona_auth_redirect_next');
        } catch {
          // Ignore storage errors
        }
        const errObj =
          typeof err === 'object' && err !== null
            ? (err as { providerId?: unknown; customData?: { providerId?: unknown } })
            : {};
        const rawProviderId = String(
          errObj.customData?.providerId ?? errObj.providerId ?? savedProvider ?? ''
        ).toLowerCase();
        const detectedProvider: 'google' | 'facebook' | 'yahoo' | undefined = rawProviderId.includes('facebook')
          ? 'facebook'
          : rawProviderId.includes('google')
            ? 'google'
            : rawProviderId.includes('yahoo')
              ? 'yahoo'
              : undefined;
        if (
          detectedProvider === 'google' &&
          (isInAppBrowser() || isDisallowedUserAgentError(err))
        ) {
          showToast(IN_APP_GOOGLE_ERROR_MESSAGE);
          return;
        }
        showToast(mapFirebaseAuthError(err, detectedProvider));
      });
    const authSafetyTimeout = setTimeout(() => {
      if (!cancelled) {
        setAuthResolved(true);
      }
    }, 3500);

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        if (!sessionRestoredAttemptedRef.current && auth) {
          sessionRestoredAttemptedRef.current = true;
          try {
            const res = await fetch('/api/auth/session', {
              method: 'GET',
              cache: 'no-store',
            });
            if (res.ok) {
              const data = (await res.json().catch(() => ({}))) as {
                ok?: boolean;
                customToken?: string;
              };
              if (data.ok && data.customToken) {
                await signInWithCustomToken(auth, data.customToken);
                return;
              }
            }
          } catch {
            // Fall through to signed-out state
          }
        }
        setCurrentUser(null);
        setProfileLoaded(false);
        setAuthResolved(true);
        return;
      }

      sessionRestoredAttemptedRef.current = true;
      setProfileLoaded(false);

      // Resolve auth immediately with an optimistic profile built from fbUser
      // so /cont and /mesaje never hang on skeleton while Firestore syncs in background.
      const built = buildProfileFromFirebaseUser(fbUser, selectedCity);
      setCurrentUser((prev) => (prev && prev.id === fbUser.uid ? prev : built));
      setAuthResolved(true);

      // Silently renew persistent 14-day session cookie once per open for this user
      if (sessionSyncedUidRef.current !== fbUser.uid) {
        sessionSyncedUidRef.current = fbUser.uid;
        fbUser
          .getIdToken()
          .then((token) =>
            fetch('/api/auth/session', {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${token}`,
              },
            })
          )
          .catch(() => {});
      }

      // Sync full Firestore user profile in background without blocking authResolved
      void (async () => {
        try {
          let profile = await fetchUserProfile(fbUser.uid);
          if (cancelled) return;
          if (!profile) {
            profile = built;
            void upsertUserProfile(profile).catch(() => {});
          } else if (
            (!profile.avatar_url && built.avatar_url) ||
            !profile.auth_provider ||
            profile.email_verified !== built.email_verified
          ) {
            profile = {
              ...profile,
              avatar_url: profile.avatar_url || built.avatar_url,
              auth_provider: profile.auth_provider || built.auth_provider,
              email_verified: built.email_verified,
              id_verified: profile.id_verified || built.id_verified,
            };
            void upsertUserProfile(profile).catch(() => {});
          }
          setCurrentUser(profile);
          setFirestoreUsers((prev) => {
            const map = new Map(prev.map((u) => [u.id, u]));
            map.set(profile!.id, profile!);
            return Array.from(map.values());
          });
          setProfileLoaded(true);
        } catch (err) {
          console.warn('Firestore user profile sync:', mapFirestoreError(err));
        }
      })();

      // Silently send password-changed confirmation if user just completed a password reset
      if (built.auth_provider === 'email') {
        fbUser
          .getIdToken()
          .then((token) =>
            fetch('/api/auth/password-changed', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ mode: 'check_reset' }),
            })
          )
          .catch(() => {});
      }

      // Load user-scoped collections in background with isolated error handling
      void Promise.all([
        fetchUserPreferences(fbUser.uid)
          .then((prefs) => {
            if (cancelled || !prefs) return;
            setFavorites(prefs.favorites);
            setSavedSearches(prefs.savedSearches);
            const localCurr =
              typeof window !== 'undefined' ? window.localStorage.getItem('zoona_currency') : null;
            if (!localCurr && prefs.currency) {
              setCurrencyState(prefs.currency);
              try {
                window.localStorage.setItem('zoona_currency', prefs.currency);
              } catch {}
            }
          })
          .catch(() => {}),
        fetchUserConversations(fbUser.uid)
          .then((convData) => {
            if (cancelled || convData.conversations.length === 0) return;
            setConversations(convData.conversations);
            setMessages(convData.messages);
          })
          .catch(() => {}),
        fetchUserTransactions(fbUser.uid)
          .then((userTxs) => {
            if (cancelled || userTxs.length === 0) return;
            setTransactions((prev) => {
              const map = new Map(prev.map((t) => [t.id, t]));
              userTxs.forEach((t) => map.set(t.id, t));
              return Array.from(map.values());
            });
          })
          .catch(() => {}),
        fetchUserPromotionOrders(fbUser.uid)
          .then((userOrders) => {
            if (cancelled) return;
            setPromotionOrders(userOrders);
          })
          .catch(() => {}),
        fetchUserListings(fbUser.uid)
          .then((userScopedListings) => {
            if (cancelled || userScopedListings.length === 0) return;
            setFirestoreListings((prev) => {
              const map = new Map(prev.map((l) => [l.id, l]));
              for (const ownItem of userScopedListings) {
                map.set(ownItem.id, ownItem);
              }
              return Array.from(map.values()).sort(
                (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
              );
            });
          })
          .catch(() => {}),
        fetchReviewsForUser(fbUser.uid)
          .then((userReviews) => {
            if (cancelled || userReviews.length === 0) return;
            setReviews((prev) => {
              const map = new Map(prev.map((r) => [r.id, r]));
              userReviews.forEach((r) => map.set(r.id, r));
              return Array.from(map.values());
            });
          })
          .catch(() => {}),
      ]);
    });

    return () => {
      cancelled = true;
      clearTimeout(authSafetyTimeout);
      if (facebookReturnTimeout) clearTimeout(facebookReturnTimeout);
      timersRef.current.forEach((t) => clearTimeout(t));
      timersRef.current.clear();
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Listen for restriction changes only while the current user is restricted.
  const restrictedUserId = currentUser?.id;
  const isCurrentUserRestricted = Boolean(currentUser?.chatSuspended || currentUser?.banned);
  useEffect(() => {
    if (!isFirebaseConfigured || !db || !restrictedUserId || !isCurrentUserRestricted) return;
    const firestore = db;
    const uid = restrictedUserId;
    let active = true;
    const unsubscribe = onSnapshot(
      doc(firestore, 'users', uid),
      { includeMetadataChanges: true },
      (snapshot) => {
        // A cached document may predate the restriction reported by the chat API.
        if (!active || snapshot.metadata.fromCache || !snapshot.exists()) return;
        const data = snapshot.data();
        const banned = Boolean(data.banned);
        const chatSuspended = Boolean(data.chatSuspended);
        setCurrentUser((prev) => {
          if (!prev || prev.id !== uid) return prev;
          if (Boolean(prev.banned) === banned && Boolean(prev.chatSuspended) === chatSuspended) {
            return prev;
          }
          return {
            ...prev,
            banned,
            chatSuspended,
            spamStrikes: typeof data.spamStrikes === 'number' ? data.spamStrikes : 0,
            bannedAt: data.bannedAt ?? null,
            suspendedAt: data.suspendedAt ?? null,
            suspendedUntil: data.suspendedUntil ?? null,
            suspendedDays: data.suspendedDays ?? null,
            suspendedReason: typeof data.suspendedReason === 'string' ? data.suspendedReason : '',
          };
        });
      },
      (error) => {
        if (active) console.warn('Firestore chat restriction sync:', mapFirestoreError(error));
      }
    );
    return () => {
      active = false;
      unsubscribe();
    };
  }, [restrictedUserId, isCurrentUserRestricted]);

  const fetchedConvUsersRef = useRef<Set<string>>(new Set());
  const fetchedConvListingsRef = useRef<Set<string>>(new Set());

  // Realtime conversations subscription for the authenticated user
  useEffect(() => {
    const uid = currentUser?.id;
    if (!isFirebaseConfigured || !db || !uid || !auth?.currentUser) return;
    if (auth.currentUser.uid !== uid) return;

    const demoConvIds = new Set(['conv-1', 'conv-2', 'conv-3']);
    const buyerDocs = new Map<string, Conversation>();
    const sellerDocs = new Map<string, Conversation>();

    const syncMerged = () => {
      const mergedMap = new Map<string, Conversation>();
      buyerDocs.forEach((c, id) => {
        if (!demoConvIds.has(id)) mergedMap.set(id, c);
      });
      sellerDocs.forEach((c, id) => {
        if (!demoConvIds.has(id)) mergedMap.set(id, c);
      });

      const merged = Array.from(mergedMap.values()).sort(
        (a, b) =>
          new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime()
      );
      setConversations(merged);

      // Hydrate any missing interlocutor profile or listing asynchronously (once per ID)
      const missingOtherIds: string[] = [];
      for (const conv of merged) {
        const isHiddenSellerForBuyer =
          conv.sellerProfileRevealed === false && conv.seller_id !== uid;
        const rawParticipants = (conv as Conversation & { participant_ids?: string[] }).participant_ids;
        const participantIds = new Set<string>([
          ...(Array.isArray(rawParticipants) ? rawParticipants : []),
          conv.buyer_id,
          conv.seller_id,
        ]);
        for (const pid of participantIds) {
          if (isHiddenSellerForBuyer && pid === conv.seller_id) continue;
          if (pid && pid !== uid && !fetchedConvUsersRef.current.has(pid)) {
            fetchedConvUsersRef.current.add(pid);
            missingOtherIds.push(pid);
          }
        }
        if (conv.listing_id && !fetchedConvListingsRef.current.has(conv.listing_id)) {
          fetchedConvListingsRef.current.add(conv.listing_id);
          fetchFirestoreListingById(conv.listing_id)
            .then((item) => {
              if (!item) return;
              if (
                item.user_id !== uid &&
                !isListingPubliclyVisible(item, { allowInactive: true })
              ) return;
              let safeItem = item;
              if (item.hideSellerProfile && item.user_id !== uid) {
                safeItem = { ...item, user_id: 'private-seller' };
                delete safeItem.contact_name;
                delete safeItem.contact_email;
                delete safeItem.contact_phone;
                delete safeItem.whatsapp_phone;
                delete safeItem.company_name;
                delete safeItem.company_cui;
                delete safeItem.sellerSummary;
              }
              setFirestoreListings((prev) => {
                if (prev.some((l) => l.id === safeItem.id)) return prev;
                return [...prev, safeItem];
              });
            })
            .catch(() => {});
        }
      }
      if (missingOtherIds.length > 0) {
        fetchUsersByIds(missingOtherIds)
          .then((profs) => {
            if (profs.length === 0) return;
            setFirestoreUsers((prev) => {
              const map = new Map(prev.map((u) => [u.id, u]));
              profs.forEach((p) => map.set(p.id, p));
              return Array.from(map.values());
            });
          })
          .catch(() => {
            missingOtherIds.forEach((id) => fetchedConvUsersRef.current.delete(id));
          });
      }
    };

    const qBuyer = query(
      collection(db, 'conversations'),
      where('buyer_id', '==', uid),
      orderBy('updated_at', 'desc'),
      limit(50)
    );
    const qSeller = query(
      collection(db, 'conversations'),
      where('seller_id', '==', uid),
      orderBy('updated_at', 'desc'),
      limit(50)
    );

    const unsubBuyer = onSnapshot(
      qBuyer,
      (snap) => {
        buyerDocs.clear();
        snap.docs.forEach((d) => {
          const data = { ...(d.data() as Conversation), id: d.id };
          buyerDocs.set(d.id, data);
        });
        syncMerged();
      },
      () => {}
    );

    const unsubSeller = onSnapshot(
      qSeller,
      (snap) => {
        sellerDocs.clear();
        snap.docs.forEach((d) => {
          const data = { ...(d.data() as Conversation), id: d.id };
          sellerDocs.set(d.id, data);
        });
        syncMerged();
      },
      () => {}
    );

    return () => {
      unsubBuyer();
      unsubSeller();
    };
  }, [currentUser?.id]);

  // Initial conversations are loaded separately from the realtime subscription.
  // Hydrate interlocutor profiles from the conversation state regardless of its source.
  const conversationProfileIdsKey = useMemo(() => {
    const uid = currentUser?.id;
    if (!uid) return '';
    const ids = new Set<string>();
    for (const conv of conversations) {
      if (conv.buyer_id !== uid && conv.seller_id !== uid) continue;
      const otherId: string = conv.seller_id === uid ? conv.buyer_id : conv.seller_id;
      if (conv.sellerProfileRevealed === false && conv.seller_id !== uid) continue;
      if (otherId && otherId !== uid && otherId !== 'private-seller') ids.add(otherId);
    }
    return Array.from(ids).sort().join(',');
  }, [conversations, currentUser?.id]);

  useEffect(() => {
    if (!isFirebaseConfigured || !conversationProfileIdsKey) return;
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    const ids = conversationProfileIdsKey.split(',');

    const load = async (attempt: number) => {
      const profiles = await fetchUsersByIds(ids);
      if (cancelled) return;
      if (profiles.length > 0) {
        setFirestoreUsers((prev) => {
          const map = new Map(prev.map((u) => [u.id, u]));
          for (const p of profiles) {
            // Preserve the full profile of the signed-in user.
            if (p.id === auth?.currentUser?.uid && map.has(p.id)) continue;
            map.set(p.id, p);
          }
          return Array.from(map.values());
        });
      }
      if (profiles.length === 0 && attempt === 0) {
        retryTimer = setTimeout(() => void load(1), 1500);
      }
    };
    void load(0);

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [conversationProfileIdsKey]);

  // Realtime in-app notifications subscription for the authenticated user
  useEffect(() => {
    const uid = currentUser?.id;
    if (!isFirebaseConfigured || !db || !uid || !auth?.currentUser) return;
    if (auth.currentUser.uid !== uid) return;

    const notifQuery = query(
      collection(db, 'users', uid, 'notifications'),
      orderBy('created_at', 'desc'),
      limit(30)
    );

    const unsubscribe = onSnapshot(
      notifQuery,
      (snap) => {
        const list: AppNotification[] = snap.docs.map((d) => ({
          ...(d.data() as Omit<AppNotification, 'id'>),
          id: d.id,
        }));
        setFirestoreNotifications(list);
      },
      () => {}
    );

    return () => unsubscribe();
  }, [currentUser?.id]);

  const unreadMessagesCount = useMemo(() => {
    if (!currentUser) return 0;
    return conversations.reduce((sum, c) => {
      const count =
        currentUser.id === c.buyer_id
          ? (c.unread_by_buyer ?? 0)
          : currentUser.id === c.seller_id
          ? (c.unread_by_seller ?? 0)
          : 0;
      return sum + (Number.isFinite(count) && count > 0 ? count : 0);
    }, 0);
  }, [conversations, currentUser]);

  const markConversationRead = useCallback(
    async (conversationId: string) => {
      if (!currentUser || !conversationId) return;
      const conv = conversations.find((c) => c.id === conversationId);
      if (!conv) return;
      const isBuyer = conv.buyer_id === currentUser.id;
      const isSeller = conv.seller_id === currentUser.id;
      if (!isBuyer && !isSeller) return;

      const currentUnread = isBuyer
        ? (conv.unread_by_buyer ?? 0)
        : (conv.unread_by_seller ?? 0);
      if (currentUnread <= 0 && conv.unread_count === 0) return;

      const fieldPatch = isBuyer
        ? { unread_by_buyer: 0, unread_count: 0 }
        : { unread_by_seller: 0, unread_count: 0 };

      setConversations((prev) =>
        prev.map((c) => (c.id === conversationId ? { ...c, ...fieldPatch } : c))
      );

      if (isFirebaseConfigured && db) {
        try {
          await updateDoc(doc(db, 'conversations', conversationId), fieldPatch);
        } catch {
          // Ignore non-critical read-receipt error
        }
      }
    },
    [conversations, currentUser]
  );

  // Persist only lightweight preferences to localStorage (no Firestore collections)
  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(
          UI_PREFS_STORAGE_KEY,
          JSON.stringify({ theme, largeText })
        );
        const payload: PersistedSlice = {
          currency,
          selectedCity,
          selectedLocation,
          cityManuallySelected,
          theme,
          largeText,
          isLoggedIn: Boolean(currentUser),
          favorites: currentUser ? [] : favorites,
          savedSearches: currentUser ? [] : savedSearches,
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      } catch {
        // Ignore quota errors
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [
    ready,
    currency,
    selectedCity,
    selectedLocation,
    cityManuallySelected,
    theme,
    largeText,
    currentUser,
    favorites,
    savedSearches,
  ]);

  const setCurrency = useCallback(
    (c: Currency) => {
      setCurrencyState(c);
      try {
        localStorage.setItem('zoona_currency', c);
      } catch {
        // Ignore storage errors
      }
      if (isFirebaseConfigured && currentUser) {
        saveUserPreferences(currentUser.id, favorites, savedSearches, c).catch(() => {});
      }
      showToast(`Afișare prețuri în ${c === 'RON' ? 'lei (RON)' : 'euro (€)'}`);
    },
    [currentUser, favorites, savedSearches, showToast]
  );

  const setSelectedCity = useCallback(
    (city: string, location?: ResolvedLocality, options?: { silent?: boolean }) => {
      setSelectedCityState(city);
      if (location && location.name === city) {
        rememberLocality(location);
        setSelectedLocationState(location);
      } else {
        setSelectedLocationState((prev) => (prev && prev.name === city ? prev : null));
      }
      setCityManuallySelected(true);
      if (!options?.silent) showToast(`Locație Zoona: ${city}`);
    },
    [showToast]
  );

  useEffect(() => {
    if (!selectedCity || selectedCity === 'Toată țara' || selectedLocation) return;
    let cancelled = false;
    void lookupLocality(selectedCity, '', true).then((loc) => {
      if (!cancelled && loc) {
        setSelectedLocationState((prev) => (prev && prev.name === selectedCity ? prev : loc));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [selectedCity, selectedLocation]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      document.documentElement.classList.toggle('dark', next === 'dark');
      document.documentElement.setAttribute('data-theme', next);
      return next;
    });
  }, []);

  const toggleLargeText = useCallback(() => {
    const next = !largeText;
    setLargeText(next);
    if (next) {
      document.documentElement.setAttribute('data-zoom', 'large');
    } else {
      document.documentElement.removeAttribute('data-zoom');
    }
    showToast(next ? 'Text mărit activat (mod ușor de citit).' : 'Dimensiune normală activată.');
  }, [largeText, showToast]);

  const openAuthModal = useCallback(
    (
      onSuccess?: (user: UserProfile) => void,
      initialMode: AuthMode = 'options',
      options?: { title?: string; subtitle?: string }
    ) => {
      beginLogin();
      setAuthCallback(() => onSuccess || null);
      setAuthModalMode(initialMode);
      setAuthModalTitle(options?.title ?? null);
      setAuthModalSubtitle(options?.subtitle ?? null);
      setAuthModalOpen(true);
    },
    []
  );

  const closeAuthModal = useCallback(() => {
    clearReturnTo();
    setAuthModalOpen(false);
    setAuthModalMode('options');
    setAuthModalTitle(null);
    setAuthModalSubtitle(null);
    setAuthCallback(null);
  }, []);

  const finishAuthSuccess = useCallback(
    (user: UserProfile) => {
      setCurrentUser(user);
      setAuthModalOpen(false);
      showToast(`Bine ai venit, ${user.name}!`);
      if (authCallback) {
        const cb = authCallback;
        setAuthCallback(null);
        setTimeout(() => cb(user), 50);
      }
    },
    [authCallback, showToast]
  );

  const loginDemo = useCallback(
    (_method?: string, customName?: string, customPhone?: string) => {
      const base = SEED_USERS.find((u) => u.id === DEMO_CURRENT_USER_ID)!;
      const user: UserProfile = {
        ...base,
        name: customName?.trim() || base.name,
        phone: customPhone?.trim() || base.phone,
      };
      finishAuthSuccess(user);
      return user;
    },
    [finishAuthSuccess]
  );

  const syncFirebaseUser = useCallback(
    async (fbUser: FirebaseUser, explicitName?: string): Promise<UserProfile> => {
      let profile = await fetchUserProfile(fbUser.uid).catch(() => null);
      if (!profile) {
        profile = buildProfileFromFirebaseUser(fbUser, selectedCity);
        if (explicitName) profile.name = explicitName;
        await upsertUserProfile(profile).catch(() => {});
        trackSignUp(profile.auth_provider || 'email');
      }
      finishAuthSuccess(profile);
      return profile;
    },
    [finishAuthSuccess, selectedCity]
  );

  useEffect(() => {
    syncFirebaseUserRef.current = syncFirebaseUser;
  }, [syncFirebaseUser]);

  const saveOAuthRedirectMeta = (provider: 'google' | 'facebook' | 'yahoo') => {
    if (typeof window === 'undefined') return;
    try {
      if (!(window.location.pathname === '/cont' || window.location.pathname.startsWith('/cont/'))) beginLogin();
      const here = `${window.location.pathname}${window.location.search}` || '/cont';
      const storedReturn = window.location.pathname.startsWith('/cont') ? readReturnTo() : null;
      const currentDest = storedReturn || here;
      window.localStorage.setItem(
        'zoona_auth_redirect_v2',
        JSON.stringify({
          provider,
          next: currentDest,
          expiresAt: Date.now() + 5 * 60 * 1000,
        })
      );
      window.sessionStorage.setItem('zoona_auth_redirect', '1');
      window.sessionStorage.setItem('zoona_auth_redirect_provider', provider);
      window.sessionStorage.setItem('zoona_auth_redirect_next', currentDest);
    } catch {
      // Ignore storage errors
    }
  };

  const loginWithGoogle = useCallback(async (): Promise<UserProfile> => {
    beginLogin();
    if (!isFirebaseConfigured || !auth) {
      return loginDemo('google');
    }
    if (isInAppBrowser()) {
      throw new Error(IN_APP_GOOGLE_ERROR_MESSAGE);
    }
    if (isNativeAndroidApp()) {
      const nativeRes = await signInWithNativeGoogle();
      if (nativeRes.ok && nativeRes.idToken) {
        sendNativeAuthDiag({
          provider: 'google',
          step: 'firebase_signin_start',
          method: 'signInWithCredential',
          opts: { hasIdToken: true, hasAccessToken: Boolean(nativeRes.accessToken) },
        });
        try {
          const credential = GoogleAuthProvider.credential(
            nativeRes.idToken,
            nativeRes.accessToken
          );
          const cred = await signInWithCredential(auth, credential);
          sendNativeAuthDiag({
            provider: 'google',
            step: 'firebase_signin_ok',
            method: 'signInWithCredential',
          });
          return await syncFirebaseUser(cred.user);
        } catch (err) {
          const info = serializeNativeAuthError(err);
          sendNativeAuthDiag({
            provider: 'google',
            step: 'firebase_signin_error',
            method: 'signInWithCredential',
            code: info.code,
            err: info.err,
          });
          throw new Error(mapFirebaseAuthError(err, 'google'));
        }
      }
      if (nativeRes.cancelled) {
        throw new NativeAuthCancelledError('google');
      }
      if (!nativeRes.unavailable) {
        throw new Error(
          nativeRes.error || 'Nu am putut finaliza autentificarea cu Google. Încearcă din nou.'
        );
      }
      saveOAuthRedirectMeta('google');
      await signInWithRedirect(auth, googleProvider);
      throw new Error('Se redirecționează către Google...');
    }
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      return await syncFirebaseUser(cred.user);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (isInAppBrowser() || isDisallowedUserAgentError(err)) {
        throw new Error(IN_APP_GOOGLE_ERROR_MESSAGE);
      }
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        saveOAuthRedirectMeta('google');
        await signInWithRedirect(auth, googleProvider);
        throw new Error('Se redirecționează către Google...');
      }
      throw new Error(mapFirebaseAuthError(err, 'google'));
    }
  }, [loginDemo, syncFirebaseUser]);

  const performFacebookLogin = useCallback(async (): Promise<UserProfile> => {
    if (!isFirebaseConfigured || !auth) {
      return loginDemo('facebook');
    }
    const facebookAuth = auth;
    if (facebookLoginInFlightRef.current) {
      throw new Error('Se redirecționează către Facebook...');
    }
    beginLogin();
    facebookLoginInFlightRef.current = true;

    const redirectToFacebook = async (display: 'touch' | 'page'): Promise<never> => {
      try {
        // Reuse the existing Facebook session without forcing reauthentication.
        facebookProvider.setCustomParameters({ display });
        saveOAuthRedirectMeta('facebook');
        markFacebookRedirectPending();
        updateFacebookAuthPending('leaving');
        await signInWithRedirect(facebookAuth, facebookProvider);
      } catch (err) {
        clearFacebookRedirectPending();
        try {
          window.localStorage.removeItem('zoona_auth_redirect_v2');
          window.sessionStorage.removeItem('zoona_auth_redirect');
          window.sessionStorage.removeItem('zoona_auth_redirect_provider');
          window.sessionStorage.removeItem('zoona_auth_redirect_next');
        } catch {
          // Ignore storage errors.
        }
        updateFacebookAuthPending(null);
        throw new Error(mapFirebaseAuthError(err, 'facebook'));
      }
      throw new Error('Se redirecționează către Facebook...');
    };

    if (isNativeAndroidApp()) {
      const nativeRes = await signInWithNativeFacebook();
      if (nativeRes.cancelled) {
        facebookLoginInFlightRef.current = false;
        throw new NativeFacebookLoginCancelledError();
      }
      if (nativeRes.ok && nativeRes.accessToken) {
        try {
          const credential = FacebookAuthProvider.credential(nativeRes.accessToken);
          let cred;
          try {
            cred = await signInWithCredential(auth, credential);
          } catch (err) {
            const code =
              typeof err === 'object' && err !== null && 'code' in err
                ? String((err as { code: unknown }).code)
                : '';
            if (code !== 'auth/network-request-failed') throw err;
            // Retry only the Firebase credential exchange, never the Facebook dialog.
            await new Promise((resolve) => window.setTimeout(resolve, 600));
            cred = await signInWithCredential(auth, credential);
          }
          return await syncFirebaseUser(cred.user);
        } catch (err) {
          throw new Error(mapFirebaseAuthError(err, 'facebook'));
        } finally {
          facebookLoginInFlightRef.current = false;
        }
      }
      if (!nativeRes.unavailable) {
        facebookLoginInFlightRef.current = false;
        throw new Error(
          nativeRes.error || 'Nu am putut finaliza autentificarea cu Facebook. Încearcă din nou.'
        );
      }
      return redirectToFacebook('touch');
    }

    if (isMobileAuthBrowser()) {
      return redirectToFacebook('touch');
    }

    try {
      facebookProvider.setCustomParameters({ display: 'popup' });
      // Open the popup synchronously from the user's click to avoid popup blockers.
      const cred = await signInWithPopup(auth, facebookProvider);
      return await syncFirebaseUser(cred.user);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        return await redirectToFacebook('page');
      }
      throw new Error(mapFirebaseAuthError(err, 'facebook'));
    } finally {
      if (facebookAuthPendingRef.current === null) {
        facebookLoginInFlightRef.current = false;
      }
    }
  }, [loginDemo, syncFirebaseUser, updateFacebookAuthPending]);

  const loginWithFacebook = useCallback((): Promise<UserProfile> => {
    if (nativeFacebookLoginRef.current) {
      return nativeFacebookLoginRef.current;
    }
    if (!isNativeAndroidApp()) {
      return performFacebookLogin();
    }
    setNativeFacebookAuthActive(true);
    const pending = performFacebookLogin().finally(() => {
      nativeFacebookLoginRef.current = null;
      setNativeFacebookAuthActive(false);
    });
    nativeFacebookLoginRef.current = pending;
    return pending;
  }, [performFacebookLogin]);

  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted || facebookAuthPendingRef.current !== 'leaving') return;
      clearFacebookRedirectPending();
      try {
        window.localStorage.removeItem('zoona_auth_redirect_v2');
        window.sessionStorage.removeItem('zoona_auth_redirect');
        window.sessionStorage.removeItem('zoona_auth_redirect_provider');
        window.sessionStorage.removeItem('zoona_auth_redirect_next');
      } catch {
        // Ignore storage errors.
      }
      updateFacebookAuthPending(null);
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, [updateFacebookAuthPending]);

  useEffect(() => {
    if (facebookAuthPending !== 'leaving') return;
    const timeout = window.setTimeout(() => {
      updateFacebookAuthPending(null);
    }, 15000);
    return () => window.clearTimeout(timeout);
  }, [facebookAuthPending, updateFacebookAuthPending]);

  useEffect(() => {
    if (isFirebaseConfigured && auth) return;
    clearFacebookRedirectPending();
    document.documentElement.removeAttribute('data-zoona-fb-pending');
  }, []);

  const loginWithYahoo = useCallback(async (): Promise<UserProfile> => {
    beginLogin();
    if (!isFirebaseConfigured || !auth) {
      return loginDemo('yahoo');
    }
    if (isNativeAndroidApp()) {
      const yahooFailed =
        'Autentificarea cu Yahoo nu a reușit. Încearcă din nou sau folosește altă metodă.';
      const nativeRes = await signInWithNativeYahoo();
      if (nativeRes.cancelled) {
        throw new NativeAuthCancelledError('yahoo');
      }
      if (nativeRes.unavailable) {
        // Builds older than 1.0.20 don't include the native Yahoo plugin.
        throw new Error(
          'Autentificarea cu Yahoo nu este disponibilă în această versiune a aplicației. Actualizează aplicația sau folosește altă metodă.'
        );
      }
      if (!nativeRes.ok || !nativeRes.idToken) {
        throw new Error(nativeRes.error || yahooFailed);
      }
      try {
        sendNativeAuthDiag({
          provider: 'yahoo',
          step: 'exchange_start',
          method: 'POST /api/auth/native-exchange',
        });
        const exchange = await fetch('/api/auth/native-exchange', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken: nativeRes.idToken }),
        });
        const data = (await exchange.json().catch(() => ({}))) as {
          ok?: boolean;
          customToken?: string;
          error?: string;
          code?: string;
        };
        sendNativeAuthDiag({
          provider: 'yahoo',
          step: 'exchange_result',
          method: 'POST /api/auth/native-exchange',
          httpStatus: exchange.status,
          code: data.code || '',
          msg: data.error || '',
          opts: { ok: Boolean(data.ok), hasCustomToken: Boolean(data.customToken) },
        });
        if (!exchange.ok || !data.customToken) {
          throw new Error(data.error || yahooFailed);
        }
        sendNativeAuthDiag({
          provider: 'yahoo',
          step: 'firebase_signin_start',
          method: 'signInWithCustomToken',
        });
        let cred;
        try {
          cred = await signInWithCustomToken(auth, data.customToken);
          sendNativeAuthDiag({
            provider: 'yahoo',
            step: 'firebase_signin_ok',
            method: 'signInWithCustomToken',
          });
        } catch (signinErr) {
          const info = serializeNativeAuthError(signinErr);
          sendNativeAuthDiag({
            provider: 'yahoo',
            step: 'firebase_signin_error',
            method: 'signInWithCustomToken',
            code: info.code,
            err: info.err,
          });
          throw signinErr;
        }
        return await syncFirebaseUser(cred.user);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        // Keep Romanian server/Firebase messages; hide raw technical errors.
        if (msg && /[ăâîșțĂÂÎȘȚ]/.test(msg)) throw new Error(msg);
        throw new Error(yahooFailed);
      }
    }
    try {
      const cred = await signInWithPopup(auth, yahooProvider);
      return await syncFirebaseUser(cred.user);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        saveOAuthRedirectMeta('yahoo');
        await signInWithRedirect(auth, yahooProvider);
        throw new Error('Se redirecționează către Yahoo...');
      }
      throw new Error(mapFirebaseAuthError(err, 'yahoo'));
    }
  }, [loginDemo, syncFirebaseUser]);

  useEffect(() => {
    if (!currentUser || !isNativeAndroidApp()) return;
    void registerNativePushNotifications(async () => {
      if (!auth?.currentUser) return null;
      return auth.currentUser.getIdToken().catch(() => null);
    });
  }, [currentUser]);

  const loginWithEmail = useCallback(
    async (email: string, password: string): Promise<UserProfile> => {
      beginLogin();
      if (!isFirebaseConfigured || !auth) {
        return loginDemo('email', email.split('@')[0]);
      }
      try {
        const cred = await signInWithEmailAndPassword(auth, email, password);
        return await syncFirebaseUser(cred.user);
      } catch (err) {
        throw new Error(mapFirebaseAuthError(err, 'email'));
      }
    },
    [loginDemo, syncFirebaseUser]
  );

  const registerWithEmail = useCallback(
    async (name: string, email: string, password: string): Promise<UserProfile> => {
      beginLogin();
      if (!isFirebaseConfigured || !auth) {
        return loginDemo('email', name || email.split('@')[0]);
      }
      try {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        if (name.trim()) {
          await updateProfile(cred.user, { displayName: name.trim() }).catch(() => {});
        }
        const profile = await syncFirebaseUser(cred.user, name.trim() || undefined);

        // Trimite automat emailul de confirmare prin Resend (non-blocking)
        cred.user
          .getIdToken()
          .then((token) =>
            fetch('/api/auth/send-verification', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
            })
          )
          .catch(() => {});

        return profile;
      } catch (err) {
        throw new Error(mapFirebaseAuthError(err, 'email'));
      }
    },
    [loginDemo, syncFirebaseUser]
  );

  const sendPasswordReset = useCallback(async (email: string): Promise<string> => {
    const cleaned = email.trim();
    if (!cleaned) {
      throw new Error('Introdu o adresă de email validă.');
    }
    const res = await fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleaned }),
    });
    const data = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
    if (!res.ok) {
      throw new Error(data.error || 'Nu am putut procesa solicitarea. Încearcă din nou.');
    }
    return (
      data.message ||
      'Dacă există un cont Zoona asociat acestei adrese de email, vei primi în câteva momente un mesaj cu linkul de resetare a parolei.'
    );
  }, []);

  const sendVerificationEmail = useCallback(async (): Promise<{
    ok: boolean;
    alreadyVerified?: boolean;
    message: string;
    retryAfterSeconds?: number;
  }> => {
    if (!isFirebaseConfigured || !auth?.currentUser) {
      return {
        ok: false,
        message: 'Te rugăm să te autentifici din nou pentru a trimite emailul de confirmare.',
      };
    }
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch('/api/auth/send-verification', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        alreadyVerified?: boolean;
        message?: string;
        error?: string;
        retryAfterSeconds?: number;
      };
      if (!res.ok) {
        return {
          ok: false,
          message: data.error || 'Nu am putut trimite emailul de confirmare.',
          retryAfterSeconds: data.retryAfterSeconds,
        };
      }
      if (data.alreadyVerified && currentUser) {
        setCurrentUser({ ...currentUser, email_verified: true, id_verified: true });
      }
      return {
        ok: true,
        alreadyVerified: data.alreadyVerified,
        message: data.message || 'Emailul de confirmare a fost trimis.',
      };
    } catch {
      return {
        ok: false,
        message: 'Eroare de rețea. Verifică conexiunea și încearcă din nou.',
      };
    }
  }, [currentUser]);

  const refreshEmailVerificationStatus = useCallback(async (): Promise<boolean> => {
    if (!isFirebaseConfigured || !auth?.currentUser) return Boolean(currentUser?.email_verified);
    try {
      await auth.currentUser.reload();
      const verified = Boolean(auth.currentUser.emailVerified);
      if (currentUser && verified !== Boolean(currentUser.email_verified)) {
        const updated: UserProfile = {
          ...currentUser,
          email_verified: verified,
          id_verified: currentUser.id_verified || verified,
        };
        setCurrentUser(updated);
        await upsertUserProfile(updated).catch(() => {});
      }
      return verified;
    } catch {
      return Boolean(currentUser?.email_verified);
    }
  }, [currentUser]);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<void> => {
      if (!isFirebaseConfigured || !auth?.currentUser) {
        throw new Error('Autentificare necesară pentru modificarea parolei.');
      }
      const fbUser = auth.currentUser;
      const email = fbUser.email;
      if (!email) {
        throw new Error('Contul tău nu folosește autentificare prin email și parolă.');
      }
      try {
        const credential = EmailAuthProvider.credential(email, currentPassword);
        await reauthenticateWithCredential(fbUser, credential);
        await updatePassword(fbUser, newPassword);

        // Trimite email de confirmare modificare parolă prin Resend
        const token = await fbUser.getIdToken(true);
        await fetch('/api/auth/password-changed', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ mode: 'direct' }),
        }).catch(() => {});

        showToast('Parola a fost modificată cu succes. Ți-am trimis un email de confirmare.');
      } catch (err) {
        throw new Error(mapFirebaseAuthError(err, 'email'));
      }
    },
    [showToast]
  );

  const deleteAccount = useCallback(async (): Promise<void> => {
    if (!currentUser) return;
    const deletedUid = currentUser.id;
    if (isFirebaseConfigured && auth?.currentUser) {
      const token = await auth.currentUser.getIdToken(true);
      const res = await fetch('/api/auth/delete-account', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Nu am putut șterge contul. Încearcă din nou.');
      }
      sessionSyncedUidRef.current = null;
      await fetch('/api/auth/session', { method: 'DELETE' }).catch(() => {});
      await signOut(auth).catch(() => {});
    }
    try {
      localStorage.removeItem('zoona_publish_last_phone_' + deletedUid);
    } catch {
      // ignore storage errors
    }
    setCurrentUser(null);
    setFirestoreListings((prev) => prev.filter((l) => l.user_id !== deletedUid));
    setCustomListings((prev) => prev.filter((l) => l.user_id !== deletedUid));
    setConversations([]);
    setMessages([]);
    setFirestoreNotifications([]);
    setFavorites([]);
    setSavedSearches([]);
    setPromotionOrders([]);
    showToast('Contul a fost șters definitiv. Vei primi un email de confirmare.');
  }, [currentUser, showToast]);

  const logout = useCallback(() => {
    clearReturnTo();
    sessionSyncedUidRef.current = null;
    fetch('/api/auth/session', { method: 'DELETE' }).catch(() => {});
    if (isFirebaseConfigured && auth) {
      signOut(auth).catch(() => {});
    }
    setCurrentUser(null);
    setProfileLoaded(false);
    setConversations([]);
    setMessages([]);
    setFirestoreNotifications([]);
    setFavorites([]);
    setSavedSearches([]);
    setPromotionOrders([]);
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key && key.startsWith('zoona_publish_draft_')) {
          localStorage.removeItem(key);
        }
      }
    } catch {
      // ignore storage errors
    }
    showToast('Te-ai deconectat din contul Zoona.');
  }, [showToast]);

  // Combined listings: Firestore > customListings > SEED_LISTINGS (deduplicated by id)
  const listings: Listing[] = useMemo(() => {
    const listingsMap = new Map<string, Listing>();
    for (const item of SEED_LISTINGS) listingsMap.set(item.id, item);
    for (const item of customListings) listingsMap.set(item.id, item);
    for (const item of firestoreListings) listingsMap.set(item.id, item);
    for (const [exitingId, exitingItem] of Object.entries(liveExitingListings)) {
      const existing = listingsMap.get(exitingId);
      if (!existing || existing.status !== 'active') {
        listingsMap.set(exitingId, exitingItem);
      }
    }

    return Array.from(listingsMap.values())
      .filter((l) => liveExitingIds.has(l.id) || !deletedListingIds.includes(l.id))
      .map((l) => {
        if (liveExitingIds.has(l.id)) return l;
        const patch = listingPatches[l.id];
        if (!patch) return l;
        const mergedViews =
          patch.views_count !== undefined
            ? Math.max(Number(l.views_count || 0), Number(patch.views_count || 0))
            : l.views_count;
        return { ...l, ...patch, views_count: mergedViews };
      });
  }, [
    customListings,
    firestoreListings,
    liveExitingListings,
    liveExitingIds,
    deletedListingIds,
    listingPatches,
  ]);

  const users: UserProfile[] = useMemo(() => {
    const usersMap = new Map<string, UserProfile>();
    for (const u of SEED_USERS) usersMap.set(u.id, u);
    for (const u of firestoreUsers) usersMap.set(u.id, u);
    if (currentUser) usersMap.set(currentUser.id, currentUser);
    return Array.from(usersMap.values());
  }, [firestoreUsers, currentUser]);

  const getUserById = useCallback(
    (id: string) => {
      if (currentUser && currentUser.id === id) return currentUser;
      return firestoreUsers.find((u) => u.id === id) || SEED_USERS.find((u) => u.id === id);
    },
    [currentUser, firestoreUsers]
  );

  const getListingById = useCallback(
    (id: string) => listings.find((l) => l.id === id),
    [listings]
  );

  const updateUserProfile = useCallback(
    async (patch: Partial<UserProfile>) => {
      if (!currentUser) return;
      const phoneChanged =
        patch.phone !== undefined &&
        patch.phone.trim() !== (currentUser.phone || '').trim();
      const updated: UserProfile = {
        ...currentUser,
        ...patch,
        phone_verified: phoneChanged
          ? false
          : (patch.phone_verified ?? currentUser.phone_verified ?? false),
      };
      setCurrentUser(updated);
      setFirestoreUsers((prev) => {
        const map = new Map(prev.map((u) => [u.id, u]));
        map.set(updated.id, updated);
        return Array.from(map.values());
      });
      if (isFirebaseConfigured && !patch.businessProfile) {
        try {
          await upsertUserProfile(updated);
          showToast('Profilul a fost actualizat în baza de date.');
        } catch (err) {
          showToast(mapFirestoreError(err));
        }
      } else if (!patch.businessProfile) {
        showToast('Profilul a fost actualizat.');
      }
    },
    [currentUser, showToast]
  );

  const rememberListingPhone = useCallback(
    async (rawPhone: string, asBusiness: boolean): Promise<void> => {
      if (!currentUser) return;
      const uid = currentUser.id;
      const phone = rawPhone.trim();
      if (!phone) return;

      const compute = (profile: UserProfile) => {
        const result: { phone?: string; businessPhone?: string; changedPhone?: boolean } = {};
        const personal = typeof profile.phone === 'string' ? profile.phone.trim() : '';
        result.phone = personal || phone;
        result.changedPhone = !personal;
        if (asBusiness && profile.businessProfile) {
          const business =
            typeof profile.businessProfile.phone === 'string'
              ? profile.businessProfile.phone.trim()
              : '';
          if (!business) result.businessPhone = phone;
        }
        return result;
      };

      let saved: ReturnType<typeof compute>;
      if (isFirebaseConfigured) {
        if (!db) throw new Error('Firestore unavailable');
        if (auth?.currentUser?.uid !== uid) return;
        const firestore = db;
        saved = await runTransaction(firestore, async (tx) => {
          const ref = doc(firestore, 'users', uid);
          const snap = await tx.get(ref);
          if (!snap.exists()) throw new Error('User profile not found');
          const result = compute(snap.data() as UserProfile);
          const updates: Record<string, unknown> = {};
          if (result.changedPhone) {
            updates.phone = result.phone;
            updates.phone_verified = false;
          }
          if (result.businessPhone) {
            updates['businessProfile.phone'] = result.businessPhone;
          }
          if (Object.keys(updates).length > 0) tx.update(ref, updates);
          return result;
        });
      } else {
        saved = compute(currentUser);
      }

      const apply = (profile: UserProfile): UserProfile => {
        if (profile.id !== uid) return profile;
        return {
          ...profile,
          phone: saved.phone || profile.phone,
          phone_verified: saved.changedPhone ? false : profile.phone_verified,
          ...(saved.businessPhone && profile.businessProfile
            ? { businessProfile: { ...profile.businessProfile, phone: saved.businessPhone } }
            : {}),
        };
      };
      setCurrentUser((prev) => (prev ? apply(prev) : prev));
      setFirestoreUsers((prev) => prev.map(apply));
    },
    [currentUser]
  );

  const isFavorite = useCallback((listingId: string) => favorites.includes(listingId), [favorites]);

  const favInFlightRef = useRef<Set<string>>(new Set());

  const toggleFavorite = useCallback(
    (listingId: string) => {
      const isAuthed = Boolean(isFirebaseConfigured && currentUser && auth?.currentUser);
      const wasFav = favorites.includes(listingId);
      const targetFavorited = !wasFav;
      const nextFavs = wasFav
        ? favorites.filter((id) => id !== listingId)
        : [listingId, ...favorites];

      if (!isAuthed) {
        setFavorites(nextFavs);
        showToast(
          wasFav
            ? 'Anunțul a fost scos de la favorite.'
            : 'Anunțul a fost adăugat la favorite.'
        );
        return;
      }

      if (favInFlightRef.current.has(listingId)) {
        return;
      }
      favInFlightRef.current.add(listingId);

      setFavorites(nextFavs);
      showToast(
        wasFav
          ? 'Anunțul a fost scos de la favorite.'
          : 'Anunțul a fost adăugat la favorite.'
      );

      const currentListing = listings.find((l) => l.id === listingId);
      const prevCount =
        typeof currentListing?.favorites_count === 'number' &&
        Number.isFinite(currentListing.favorites_count)
          ? Math.max(0, currentListing.favorites_count)
          : 0;
      const optimisticCount = targetFavorited
        ? prevCount + 1
        : Math.max(0, prevCount - 1);

      setListingPatches((prev) => ({
        ...prev,
        [listingId]: {
          ...prev[listingId],
          favorites_count: optimisticCount,
        },
      }));

      saveUserPreferences(currentUser!.id, nextFavs, savedSearches, currency).catch(() => {});

      auth!.currentUser!
        .getIdToken()
        .then((token) =>
          fetch(`/api/listings/${encodeURIComponent(listingId)}/favorite`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ favorited: targetFavorited }),
          })
        )
        .then(async (res) => {
          if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
          }
          return res.json() as Promise<{ ok?: boolean; favorites_count?: number }>;
        })
        .then((data) => {
          if (data?.ok && typeof data.favorites_count === 'number') {
            setListingPatches((prev) => ({
              ...prev,
              [listingId]: {
                ...prev[listingId],
                favorites_count: data.favorites_count,
              },
            }));
          }
        })
        .catch(() => {
          setFavorites((curr) =>
            wasFav
              ? curr.includes(listingId)
                ? curr
                : [listingId, ...curr]
              : curr.filter((id) => id !== listingId)
          );
          setListingPatches((prev) => ({
            ...prev,
            [listingId]: {
              ...prev[listingId],
              favorites_count: prevCount,
            },
          }));
          saveUserPreferences(currentUser!.id, favorites, savedSearches, currency).catch(() => {});
          showToast('Nu am putut actualiza favoritele. Încearcă din nou.');
        })
        .finally(() => {
          favInFlightRef.current.delete(listingId);
        });
    },
    [currency, currentUser, favorites, listings, savedSearches, showToast]
  );

  const saveSearch = useCallback(
    (search: Omit<SavedSearch, 'id' | 'user_id' | 'created_at'>) => {
      const entry: SavedSearch = {
        ...search,
        id: `ss-${Date.now()}`,
        user_id: currentUser?.id || 'guest',
        created_at: new Date().toISOString(),
      };
      setSavedSearches((prev) => {
        const next = [entry, ...prev];
        if (isFirebaseConfigured && currentUser) {
          saveUserPreferences(currentUser.id, favorites, next, currency).catch(() => {});
        }
        return next;
      });
      showToast('Căutarea a fost salvată în Favorite.');
    },
    [currency, currentUser, favorites, showToast]
  );

  const removeSavedSearch = useCallback(
    (id: string) => {
      setSavedSearches((prev) => {
        const next = prev.filter((s) => s.id !== id);
        if (isFirebaseConfigured && currentUser) {
          saveUserPreferences(currentUser.id, favorites, next, currency).catch(() => {});
        }
        return next;
      });
      showToast('Căutarea salvată a fost ștearsă.');
    },
    [currency, currentUser, favorites, showToast]
  );

  const firestoreListingsRef = useRef<Listing[]>(firestoreListings);
  useEffect(() => {
    firestoreListingsRef.current = firestoreListings;
  }, [firestoreListings]);

  const buildListingsSignature = useCallback((items: Listing[]): string => {
    return items
      .map((l) => `${l.id}:${l.status}:${l.updated_at || ''}:${l.bumped_at || ''}`)
      .join('|');
  }, []);

  const broadcastListingsSync = useCallback(
    (payload: { type: 'deleted'; id: string } | { type: 'changed' }) => {
      if (typeof BroadcastChannel === 'undefined') return;
      try {
        const bc = new BroadcastChannel('zoona_listings_sync');
        bc.postMessage(payload);
        bc.close();
      } catch {
        // ignore BroadcastChannel errors
      }
    },
    []
  );

  const refreshListings = useCallback(
    async (options?: { fresh?: boolean }) => {
      if (!isFirebaseConfigured) return;
      try {
        const url = options?.fresh ? '/api/listings?fresh=1' : '/api/listings';
        const [apiRes, ownItems, orders] = await Promise.all([
          fetch(url, options?.fresh ? { cache: 'no-store' } : undefined)
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null) as Promise<{ ok?: boolean; items?: Listing[] } | null>,
          currentUser ? fetchUserListings(currentUser.id).catch(() => []) : Promise.resolve([]),
          currentUser ? fetchUserPromotionOrders(currentUser.id).catch(() => []) : Promise.resolve([]),
        ]);

        if (apiRes?.ok && Array.isArray(apiRes.items)) {
          const map = new Map<string, Listing>();
          for (const item of apiRes.items) {
            if (!deletingListingIdsRef.current.has(item.id)) {
              map.set(item.id, item);
            }
          }
          for (const ownItem of ownItems) {
            if (!deletingListingIdsRef.current.has(ownItem.id)) {
              map.set(ownItem.id, ownItem);
            }
          }
          const sortedNext = Array.from(map.values()).sort(
            (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          );
          if (buildListingsSignature(firestoreListingsRef.current) !== buildListingsSignature(sortedNext)) {
            applyLiveListingsDiff(sortedNext);
            setFirestoreListings(sortedNext);
          }
        } else if (ownItems.length > 0) {
          setFirestoreListings((prev) => {
            const map = new Map<string, Listing>();
            for (const item of prev) map.set(item.id, item);
            for (const ownItem of ownItems) map.set(ownItem.id, ownItem);
            const sortedNext = Array.from(map.values()).sort(
              (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
            );
            return buildListingsSignature(prev) === buildListingsSignature(sortedNext)
              ? prev
              : sortedNext;
          });
        }

        if (currentUser) {
          setPromotionOrders(orders);
        }
      } catch (err) {
        console.warn('Listings refresh:', mapFirestoreError(err));
      }
    },
    [applyLiveListingsDiff, buildListingsSignature, currentUser]
  );

  const liveCurrentUserRef = useRef(currentUser);
  useEffect(() => {
    liveCurrentUserRef.current = currentUser;
  }, [currentUser]);

  const startListingExitRef = useRef(startListingExit);
  useEffect(() => {
    startListingExitRef.current = startListingExit;
  }, [startListingExit]);

  // One listener on one signal document (settings/listings_meta) replaces periodic polling of the public feed.
  useEffect(() => {
    if (!isFirebaseConfigured || !db || typeof window === 'undefined') return;

    let cancelled = false;
    let initialized = false;
    let version: number | null = null;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let listenerRetryTimer: ReturnType<typeof setTimeout> | null = null;
    let listenerRetries = 0;
    let inFlight = false;
    let queued = false;
    let pendingRetry = false;
    let hiddenAt = document.visibilityState === 'hidden' ? Date.now() : 0;
    let unsubscribe: (() => void) | null = null;

    const schedule = () => {
      if (cancelled) return;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        void runSync();
      }, 250);
    };

    const runSync = async (attempt = 0): Promise<void> => {
      if (cancelled) return;
      if (document.visibilityState !== 'visible') {
        pendingRetry = true;
        return;
      }
      if (inFlight) {
        queued = true;
        return;
      }
      inFlight = true;
      pendingRetry = false;
      try {
        const url = version !== null ? '/api/listings?v=' + version : '/api/listings?fresh=1';
        const res = await fetch(url, version !== null ? undefined : { cache: 'no-store' });
        if (!res.ok) throw new Error('Listings refresh failed');
        const apiRes = (await res.json()) as { ok?: boolean; items?: Listing[] } | null;
        if (!apiRes?.ok || !Array.isArray(apiRes.items)) throw new Error('Invalid listings response');
        if (cancelled) return;

        const prev = firestoreListingsRef.current;
        const user = liveCurrentUserRef.current;
        const nextMap = new Map<string, Listing>();
        for (const item of apiRes.items) {
          if (!deletingListingIdsRef.current.has(item.id) && !deletedListingIdsRef.current.has(item.id)) {
            nextMap.set(item.id, item);
          }
        }
        for (const prevItem of prev) {
          if (
            user &&
            prevItem.user_id === user.id &&
            !['active', 'sold', 'expired', 'paused'].includes(prevItem.status) &&
            !nextMap.has(prevItem.id) &&
            !deletingListingIdsRef.current.has(prevItem.id) &&
            !deletedListingIdsRef.current.has(prevItem.id)
          ) {
            nextMap.set(prevItem.id, prevItem);
          }
        }

        const sortedNext = Array.from(nextMap.values()).sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );

        // Authoritative data replaces local patches once the corresponding save has reached Firestore.
        const publicItems = apiRes.items;
        setListingPatches((prevPatches) => {
          let changed = false;
          const nextPatches = { ...prevPatches };
          for (const item of publicItems) {
            const patch = prevPatches[item.id];
            if (!patch?.updated_at || !item.updated_at) continue;
            const localTime = new Date(patch.updated_at).getTime();
            const remoteTime = new Date(item.updated_at).getTime();
            if (Number.isFinite(localTime) && Number.isFinite(remoteTime) && remoteTime >= localTime) {
              delete nextPatches[item.id];
              changed = true;
            }
          }
          return changed ? nextPatches : prevPatches;
        });

        applyLiveListingsDiff(sortedNext);
      } catch {
        if (!cancelled) {
          if (attempt < 1) {
            if (retryTimer) clearTimeout(retryTimer);
            retryTimer = setTimeout(() => {
              retryTimer = null;
              void runSync(attempt + 1);
            }, 1500);
          } else {
            pendingRetry = true;
          }
        }
      } finally {
        inFlight = false;
        if (queued && !cancelled) {
          queued = false;
          schedule();
        }
      }
    };

    const subscribe = () => {
      if (cancelled || !db) return;
      unsubscribe = onSnapshot(
        doc(db, 'settings', 'listings_meta'),
        (snapshot) => {
          if (cancelled) return;
          listenerRetries = 0;
          const raw = snapshot.exists() ? snapshot.data()?.updatedAt : null;
          const nextVersion = typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
          if (!initialized) {
            initialized = true;
            version = nextVersion;
            return;
          }
          if (nextVersion === version) return;
          version = nextVersion;
          schedule();
        },
        () => {
          unsubscribe = null;
          if (cancelled || listenerRetries >= 3) return;
          const delay = 5000 * 2 ** listenerRetries;
          listenerRetries += 1;
          listenerRetryTimer = setTimeout(subscribe, delay);
        }
      );
    };
    subscribe();

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        return;
      }
      if (document.visibilityState !== 'visible') return;
      const awayFor = hiddenAt ? Date.now() - hiddenAt : 0;
      hiddenAt = 0;
      if (pendingRetry || awayFor > 15_000) {
        schedule();
      }
    };

    const onOnline = () => {
      if (pendingRetry) schedule();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('online', onOnline);

    return () => {
      cancelled = true;
      unsubscribe?.();
      if (debounceTimer) clearTimeout(debounceTimer);
      if (retryTimer) clearTimeout(retryTimer);
      if (listenerRetryTimer) clearTimeout(listenerRetryTimer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('online', onOnline);
    };
  }, [applyLiveListingsDiff]);

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel('zoona_listings_sync');
      bc.onmessage = (event: MessageEvent<{ type?: string; id?: string }>) => {
        const data = event.data;
        if (!data) return;
        if (data.type === 'deleted' && data.id) {
          const deletedId = data.id;
          const target =
            liveSyncBaselineRef.current?.get(deletedId) ||
            firestoreListingsRef.current.find((item) => item.id === deletedId);
          if (target && target.status === 'active') {
            startListingExitRef.current(target);
          }
          liveSyncBaselineRef.current?.delete(deletedId);
          deletedListingIdsRef.current.add(deletedId);
          setDeletedListingIds((prev) => (prev.includes(deletedId) ? prev : [...prev, deletedId]));
        } else if (data.type === 'changed') {
          // Firestore delivers the signal to every tab; keep the local broadcast refresh for demo mode.
          if (!isFirebaseConfigured || !db) {
            void refreshListings({ fresh: true });
          }
        }
      };
    } catch {
      // ignore BroadcastChannel errors
    }
    return () => {
      bc?.close();
    };
  }, [refreshListings]);

  const addListing = useCallback(
    async (
      data: Omit<Listing, 'id' | 'views_count' | 'favorites_count' | 'created_at' | 'updated_at' | 'bumped_at'> & {
        id?: string;
      }
    ): Promise<Listing> => {
      const now = new Date().toISOString();
      const id =
        data.id ||
        `lst-${
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
        }`;
      const sanitizedTitle = sanitizeProfanity(data.title).sanitized;
      const sanitizedDescription = sanitizeProfanity(data.description).sanitized;
      const isBusinessPost = data.sellerType === 'business' && isBusinessUser(currentUser);
      const sellerSummary =
        data.sellerSummary ||
        (currentUser && !data.hideSellerProfile
          ? {
              name:
                isBusinessPost && currentUser.businessProfile?.companyName
                  ? currentUser.businessProfile.companyName
                  : currentUser.name,
              ...(currentUser.avatar_url ? { avatar: currentUser.avatar_url } : {}),
              verified: Boolean(
                currentUser.email_verified ||
                  currentUser.phone_verified ||
                  currentUser.businessProfile?.verificationStatus === 'verified'
              ),
              accountType: isBusinessPost ? ('business' as const) : ('individual' as const),
              ratingAvg: currentUser.rating_avg || 0,
              ratingCount: currentUser.rating_count || 0,
              memberSince: currentUser.created_at,
            }
          : undefined);
      const exactLocation = await lookupLocality(data.city, data.county);
      let listingCoords: { lat: number; lng: number } | null = null;
      if (exactLocation) {
        const hasCoords =
          typeof data.lat === 'number' &&
          typeof data.lng === 'number' &&
          Number.isFinite(data.lat) &&
          Number.isFinite(data.lng) &&
          !(data.lat === 0 && data.lng === 0);
        if (
          !hasCoords ||
          distanceKm(data.lat, data.lng, exactLocation.lat, exactLocation.lng) > 5
        ) {
          listingCoords = { lat: exactLocation.lat, lng: exactLocation.lng };
        }
      }
      const created: Listing = {
        ...data,
        ...(listingCoords || {}),
        ...(sellerSummary ? { sellerSummary } : {}),
        title: sanitizedTitle,
        description: sanitizedDescription,
        id,
        expires_at: data.expires_at || computeExpiresAt(now),
        views_count: 1,
        favorites_count: 0,
        bumped_at: now,
        created_at: now,
        updated_at: now,
      };
      if (isFirebaseConfigured) {
        const savedListing = await createFirestoreListing(created);
        if (savedListing !== created) Object.assign(created, savedListing);
        if (!exactLocation && auth?.currentUser) {
          void auth.currentUser
            .getIdToken()
            .then((token) =>
              fetch('/api/localities', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ listingId: created.id }),
              })
            )
            .catch(() => {});
        }
        broadcastListingsSync({ type: 'changed' });
        fetch('/api/listings?fresh=1', { cache: 'no-store' }).catch(() => {});
      }
      setCustomListings((prev) => {
        const filtered = prev.filter((item) => item.id !== created.id);
        return [created, ...filtered];
      });
      if (created.status === 'active' && created.category_id !== 'cat-munca') {
        liveSyncBaselineRef.current?.set(created.id, created);
        startListingsEnter([created.id]);
      }
      if (
        currentUser &&
        created.user_id === currentUser.id &&
        created.city &&
        created.county &&
        !currentUser.savedAddress?.city &&
        !currentUser.savedAddress?.county &&
        (!currentUser.city ||
          !currentUser.county ||
          (currentUser.city === 'Constanța' && currentUser.county === 'Constanța')) &&
        (currentUser.city !== created.city || currentUser.county !== created.county)
      ) {
        void updateUserProfile({ city: created.city, county: created.county });
      }
      return created;
    },
    [broadcastListingsSync, currentUser, startListingsEnter, updateUserProfile]
  );

  const patchListingViewsLocal = useCallback((listingId: string, viewsCount: number) => {
    setListingPatches((prev) => ({
      ...prev,
      [listingId]: {
        ...prev[listingId],
        views_count: viewsCount,
      },
    }));
  }, []);

  const updateListing = useCallback(
    (id: string, patch: Partial<Listing>) => {
      if (deletedListingIds.includes(id) || deletingListingIdsRef.current.has(id)) {
        return;
      }
      const existing = listings.find((l) => l.id === id);
      if (existing && typeof patch.status === 'string' && patch.status !== existing.status) {
        if (patch.status === 'active' && existing.status !== 'active') {
          const entered = { ...existing, ...patch, status: 'active' as const };
          liveSyncBaselineRef.current?.set(id, entered);
          startListingsEnter([id]);
        } else if (existing.status === 'active' && patch.status !== 'active') {
          startListingExit(existing);
          liveSyncBaselineRef.current?.delete(id);
        }
      }
      const sanitizedPatch: Partial<Listing> = {
        ...patch,
        ...(typeof patch.title === 'string'
          ? { title: sanitizeProfanity(patch.title).sanitized }
          : {}),
        ...(typeof patch.description === 'string'
          ? { description: sanitizeProfanity(patch.description).sanitized }
          : {}),
      };
      const updatedPatch = { ...sanitizedPatch, updated_at: new Date().toISOString() };
      setListingPatches((prev) => ({
        ...prev,
        [id]: {
          ...prev[id],
          ...updatedPatch,
        },
      }));
      if (isFirebaseConfigured) {
        updateFirestoreListing(id, updatedPatch)
          .then(async () => {
            if (
              ('city' in patch || 'county' in patch || 'lat' in patch || 'lng' in patch) &&
              auth?.currentUser
            ) {
              try {
                const token = await auth.currentUser.getIdToken();
                const res = await fetch('/api/localities', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                  body: JSON.stringify({ listingId: id }),
                });
                const result = res.ok ? await res.json() : null;
                if (
                  result?.ok &&
                  result.corrected &&
                  typeof result.lat === 'number' &&
                  typeof result.lng === 'number'
                ) {
                  setListingPatches((prev) => ({
                    ...prev,
                    [id]: { ...prev[id], lat: result.lat, lng: result.lng },
                  }));
                }
              } catch {
                // The listing itself was saved; coordinate verification is non-blocking.
              }
            }
            broadcastListingsSync({ type: 'changed' });
            fetch('/api/listings?fresh=1', { cache: 'no-store' }).catch(() => {});
          })
          .catch((err) => showToast(mapFirestoreError(err)));
        if (
          existing &&
          patch.priceType !== 'on_request' &&
          typeof patch.price === 'number' &&
          patch.price >= 0 &&
          patch.price < existing.price &&
          auth?.currentUser
        ) {
          auth.currentUser
            .getIdToken()
            .then((token) =>
              fetch('/api/notifications/trigger', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                  type: 'price_drop',
                  listingId: id,
                  oldPrice: existing.price,
                  newPrice: patch.price,
                }),
              })
            )
            .catch(() => {});
        }
      }
      showToast('Modificările au fost salvate.');
    },
    [broadcastListingsSync, deletedListingIds, listings, showToast, startListingExit, startListingsEnter]
  );

  const republishListing = useCallback(
    (id: string) => {
      if (deletedListingIds.includes(id) || deletingListingIdsRef.current.has(id)) {
        return;
      }
      const now = new Date().toISOString();
      const patch: Partial<Listing> = {
        status: 'active',
        expires_at: computeExpiresAt(now),
        expiryReminderSentAt: null,
        expiredNotificationSentAt: null,
        bumped_at: now,
        updated_at: now,
      };
      setListingPatches((prev) => ({
        ...prev,
        [id]: {
          ...prev[id],
          ...patch,
        },
      }));
      const republished = listings.find((l) => l.id === id);
      if (republished && republished.status !== 'active') {
        liveSyncBaselineRef.current?.set(id, { ...republished, ...patch, status: 'active' });
        startListingsEnter([id]);
      }
      if (isFirebaseConfigured) {
        updateFirestoreListing(id, patch)
          .then(() => {
            broadcastListingsSync({ type: 'changed' });
            fetch('/api/listings?fresh=1', { cache: 'no-store' }).catch(() => {});
          })
          .catch((err) => showToast(mapFirestoreError(err)));
      }
      showToast('Anunțul a fost republicat gratuit pentru încă 30 de zile!');
    },
    [broadcastListingsSync, deletedListingIds, listings, showToast, startListingsEnter]
  );

  const deleteListing = useCallback(
    async (id: string) => {
      if (deletedListingIds.includes(id) || deletingListingIdsRef.current.has(id)) {
        return;
      }
      deletingListingIdsRef.current.add(id);
      deletedListingIdsRef.current.add(id);

      const target = listings.find((l) => l.id === id);
      if (target) {
        startListingExit(target);
      }
      liveSyncBaselineRef.current?.delete(id);
      const urlsToDelete: string[] = [];
      if (target) {
        if (target.thumbnailUrl) urlsToDelete.push(target.thumbnailUrl);
        if (Array.isArray(target.imageThumbs)) urlsToDelete.push(...target.imageThumbs);
        if (Array.isArray(target.images)) {
          for (const img of target.images) {
            if (img.url) urlsToDelete.push(img.url);
            if (img.thumbUrl) urlsToDelete.push(img.thumbUrl);
          }
        }
      }

      setDeletedListingIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
      try {
        let deleteSucceeded = true;
        if (isFirebaseConfigured) {
          try {
            await deleteFirestoreListing(id);
          } catch (err) {
            const code = (err as { code?: string } | null)?.code || '';
            const msg = err instanceof Error ? err.message.toLowerCase() : '';
            if (
              code === 'not-found' ||
              code === 'firestore/not-found' ||
              msg.includes('not-found')
            ) {
              // Documentul era deja șters
            } else {
              deleteSucceeded = false;
              showToast(mapFirestoreError(err));
            }
          }
        }
        if (deleteSucceeded) {
          broadcastListingsSync({ type: 'deleted', id });
          if (isFirebaseConfigured) {
            fetch('/api/listings?fresh=1', { cache: 'no-store' }).catch(() => {});
          }
          if (urlsToDelete.length > 0) {
            void deleteUploadedImages(urlsToDelete);
          }
          showToast('Anunțul a fost șters.');
        }
      } finally {
        deletingListingIdsRef.current.delete(id);
      }
    },
    [broadcastListingsSync, deletedListingIds, listings, showToast, startListingExit]
  );

  const markFirstListingPromoUsed = useCallback(() => {
    setCurrentUser((prev) => (prev ? { ...prev, firstListingPromoUsed: true } : prev));
  }, []);

  const promoteListing = useCallback(
    (listingId: string, tier: Exclude<PromotionTier, 'none'>) => {
      if (deletedListingIds.includes(listingId) || deletingListingIdsRef.current.has(listingId)) {
        return;
      }
      const pkg = getPromotionPackage(tier);
      if (!pkg) return;
      const now = new Date();
      const until = new Date(now.getTime() + pkg.durationDays * 86400 * 1000).toISOString();
      const patch: Partial<Listing> = {
        promotion_tier: tier,
        promoted_until: tier === 'bump' ? null : until,
        bumped_at: now.toISOString(),
        updated_at: now.toISOString(),
      };
      setListingPatches((prev) => ({
        ...prev,
        [listingId]: {
          ...prev[listingId],
          ...patch,
        },
      }));
      if (isFirebaseConfigured) {
        updateFirestoreListing(listingId, patch).catch(() => {});
      }
      showToast(`Promovare activată: ${pkg.name}!`);
    },
    [deletedListingIds, showToast]
  );

  const sendMessage = useCallback(
    async (
      listingId: string,
      sellerId: string,
      text: string
    ): Promise<{
      ok: boolean;
      conversationId?: string;
      error?: string;
      code?: string;
      retryable?: boolean;
      safetyWarning?: boolean;
      profanityWarning?: string;
    }> => {
      const cleanedText = text.trim();
      if (!cleanedText) {
        return { ok: false, error: 'Mesajul nu poate fi gol.' };
      }

      if (isFirebaseConfigured && currentUser && auth?.currentUser) {
        try {
          const token = await auth.currentUser.getIdToken();
          const res = await fetch('/api/chat/send', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ listingId, sellerId, text: cleanedText }),
          });
          const data = (await res.json().catch(() => ({}))) as {
            ok?: boolean;
            error?: string;
            code?: string;
            suspended?: boolean;
            safetyWarning?: boolean;
            profanityWarning?: string;
            conversation?: Conversation;
            message?: Message;
            systemMessage?: Message | null;
            phoneWarningSystemMessage?: Message | null;
          };

          if (!res.ok || !data.ok || !data.conversation || !data.message) {
            if (data.suspended || data.code === 'chat_suspended' || data.code === 'copy_paste_bot') {
              setCurrentUser((prev) => (prev ? { ...prev, chatSuspended: true } : prev));
            }
            const errMsg = data.error || 'Nu am putut trimite mesajul.';
            showToast(errMsg);
            const retryable =
              !data.code &&
              !data.suspended &&
              (res.status >= 500 || res.status === 408 || res.status === 401 || res.ok);
            return { ok: false, error: errMsg, code: data.code, retryable };
          }

          setConversations((prev) => {
            const exists = prev.some((c) => c.id === data.conversation!.id);
            return exists
              ? prev.map((c) => (c.id === data.conversation!.id ? data.conversation! : c))
              : [data.conversation!, ...prev];
          });
          const appended = [
            data.message,
            ...(data.systemMessage ? [data.systemMessage] : []),
            ...(data.phoneWarningSystemMessage ? [data.phoneWarningSystemMessage] : []),
          ];
          setMessages((prev) => [...prev, ...appended]);
          showToast(data.profanityWarning || 'Mesaj trimis vânzătorului!');
          trackContactSeller({ method: 'chat', listingId });
          return {
            ok: true,
            conversationId: data.conversation.id,
            safetyWarning: data.safetyWarning,
            profanityWarning: data.profanityWarning,
          };
        } catch {
          const errMsg = 'Eroare de rețea la trimiterea mesajului.';
          showToast(errMsg);
          return { ok: false, error: errMsg, code: 'network_error', retryable: true };
        }
      }

      // Demo / offline fallback (rulează aceleași reguli anti-spam local)
      if (currentUser?.banned || currentUser?.chatSuspended) {
        const errMsg =
          'Contul tău are trimiterea de mesaje restricționată pentru verificări de securitate.';
        showToast(errMsg);
        return { ok: false, error: errMsg, code: 'chat_suspended', retryable: false };
      }

      const analysis = analyzeChatMessage(cleanedText);
      if (analysis.blocked) {
        const errMsg =
          'Mesajul nu a fost trimis: Zoona nu permite linkuri scurtate, linkuri false de curierat/plată sau solicitări ale datelor cardului.';
        showToast(errMsg);
        return { ok: false, error: errMsg, code: 'spam_blocked', retryable: false };
      }

      const senderId = currentUser?.id || DEMO_CURRENT_USER_ID;
      const existing = conversations.find(
        (c) => c.listing_id === listingId && c.buyer_id === senderId
      );
      const convId = existing?.id || `conv-${Date.now()}`;
      const now = new Date().toISOString();
      const targetListing = listings.find((l) => l.id === listingId);

      const newMsg: Message = {
        id: `msg-${Date.now()}`,
        conversation_id: convId,
        sender_id: senderId,
        text: cleanedText,
        created_at: now,
        read: true,
        ...(analysis.safetyWarning ? { safetyWarning: true } : {}),
      };

      if (!existing) {
        const newConv: Conversation = {
          id: convId,
          listing_id: listingId,
          buyer_id: senderId,
          seller_id: sellerId,
          sellerProfileRevealed: targetListing?.hideSellerProfile ? false : true,
          last_message_at: now,
          unread_count: 0,
        };
        setConversations((prev) => [newConv, ...prev]);
      } else {
        setConversations((prev) =>
          prev.map((c) => (c.id === convId ? { ...c, last_message_at: now } : c))
        );
      }

      setMessages((prev) => [...prev, newMsg]);
      showToast('Mesaj trimis vânzătorului!');
      return { ok: true, conversationId: convId, safetyWarning: analysis.safetyWarning };
    },
    [conversations, currentUser, listings, showToast]
  );

  const sendReplyInConversation = useCallback(
    async (
      conversationId: string,
      text: string
    ): Promise<{
      ok: boolean;
      conversationId?: string;
      error?: string;
      code?: string;
      retryable?: boolean;
      safetyWarning?: boolean;
      profanityWarning?: string;
    }> => {
      const cleanedText = text.trim();
      if (!cleanedText) {
        return { ok: false, error: 'Mesajul nu poate fi gol.' };
      }

      if (isFirebaseConfigured && currentUser && auth?.currentUser) {
        try {
          const token = await auth.currentUser.getIdToken();
          const res = await fetch('/api/chat/send', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ conversationId, text: cleanedText }),
          });
          const data = (await res.json().catch(() => ({}))) as {
            ok?: boolean;
            error?: string;
            code?: string;
            suspended?: boolean;
            safetyWarning?: boolean;
            profanityWarning?: string;
            conversation?: Conversation;
            message?: Message;
            systemMessage?: Message | null;
            phoneWarningSystemMessage?: Message | null;
          };

          if (!res.ok || !data.ok || !data.conversation || !data.message) {
            if (data.suspended || data.code === 'chat_suspended' || data.code === 'copy_paste_bot') {
              setCurrentUser((prev) => (prev ? { ...prev, chatSuspended: true } : prev));
            }
            const errMsg = data.error || 'Nu am putut trimite mesajul.';
            showToast(errMsg);
            const retryable =
              !data.code &&
              !data.suspended &&
              (res.status >= 500 || res.status === 408 || res.status === 401 || res.ok);
            return { ok: false, error: errMsg, code: data.code, retryable };
          }

          setConversations((prev) =>
            prev.map((c) => (c.id === data.conversation!.id ? data.conversation! : c))
          );
          const appended = [
            data.message,
            ...(data.systemMessage ? [data.systemMessage] : []),
            ...(data.phoneWarningSystemMessage ? [data.phoneWarningSystemMessage] : []),
          ];
          setMessages((prev) => [...prev, ...appended]);
          if (data.profanityWarning) {
            showToast(data.profanityWarning);
          }
          trackContactSeller({ method: 'chat', listingId: data.conversation.listing_id });
          return {
            ok: true,
            conversationId: data.conversation.id,
            safetyWarning: data.safetyWarning,
            profanityWarning: data.profanityWarning,
          };
        } catch {
          const errMsg = 'Eroare de rețea la trimiterea mesajului.';
          showToast(errMsg);
          return { ok: false, error: errMsg, code: 'network_error', retryable: true };
        }
      }

      // Demo / offline fallback
      if (currentUser?.banned || currentUser?.chatSuspended) {
        const errMsg =
          'Contul tău are trimiterea de mesaje restricționată pentru verificări de securitate.';
        showToast(errMsg);
        return { ok: false, error: errMsg, code: 'chat_suspended', retryable: false };
      }

      const analysis = analyzeChatMessage(cleanedText);
      if (analysis.blocked) {
        const errMsg =
          'Mesajul nu a fost trimis: Zoona nu permite linkuri scurtate, linkuri false de curierat/plată sau solicitări ale datelor cardului.';
        showToast(errMsg);
        return { ok: false, error: errMsg, code: 'spam_blocked', retryable: false };
      }

      const senderId = currentUser?.id || DEMO_CURRENT_USER_ID;
      const now = new Date().toISOString();
      const conv = conversations.find((c) => c.id === conversationId);
      const shouldReveal =
        Boolean(conv) &&
        conv!.seller_id === senderId &&
        conv!.sellerProfileRevealed === false;

      const newMsg: Message = {
        id: `msg-${Date.now()}`,
        conversation_id: conversationId,
        sender_id: senderId,
        text: cleanedText,
        created_at: now,
        read: true,
        ...(analysis.safetyWarning ? { safetyWarning: true } : {}),
      };

      const systemMsg: Message | null = shouldReveal
        ? {
            id: `msg-sys-${Date.now() + 1}`,
            conversation_id: conversationId,
            sender_id: 'system',
            text: 'Profilul vânzătorului este acum vizibil în această conversație.',
            created_at: new Date(Date.now() + 1).toISOString(),
            read: true,
          }
        : null;

      setMessages((prev) => (systemMsg ? [...prev, newMsg, systemMsg] : [...prev, newMsg]));
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId
            ? {
                ...c,
                last_message_at: now,
                unread_count: 0,
                ...(shouldReveal ? { sellerProfileRevealed: true } : {}),
              }
            : c
        )
      );
      return { ok: true, conversationId, safetyWarning: analysis.safetyWarning };
    },
    [conversations, currentUser, showToast]
  );

  const blockChatUser = useCallback(
    async (
      targetUserId: string,
      unblock = false
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!currentUser || !targetUserId || targetUserId === currentUser.id) {
        return { ok: false, error: 'Utilizator invalid.' };
      }

      if (isFirebaseConfigured && auth?.currentUser) {
        try {
          const token = await auth.currentUser.getIdToken();
          const res = await fetch('/api/chat/block', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ targetUserId, unblock }),
          });
          const data = (await res.json().catch(() => ({}))) as {
            ok?: boolean;
            blockedUsers?: string[];
            message?: string;
            error?: string;
          };
          if (!res.ok || !data.ok) {
            const errMsg = data.error || 'Nu am putut actualiza lista de utilizatori blocați.';
            showToast(errMsg);
            return { ok: false, error: errMsg };
          }
          setCurrentUser((prev) =>
            prev ? { ...prev, blockedUsers: data.blockedUsers || [] } : prev
          );
          showToast(
            data.message ||
              (unblock ? 'Utilizatorul a fost deblocat.' : 'Utilizatorul a fost blocat.')
          );
          return { ok: true };
        } catch {
          const errMsg = 'Eroare de rețea. Încearcă din nou.';
          showToast(errMsg);
          return { ok: false, error: errMsg };
        }
      }

      setCurrentUser((prev) => {
        if (!prev) return prev;
        const currentBlocked = Array.isArray(prev.blockedUsers) ? prev.blockedUsers : [];
        const nextBlocked = unblock
          ? currentBlocked.filter((id) => id !== targetUserId)
          : Array.from(new Set([...currentBlocked, targetUserId]));
        return { ...prev, blockedUsers: nextBlocked };
      });
      showToast(
        unblock
          ? 'Utilizatorul a fost deblocat.'
          : 'Utilizatorul a fost blocat și nu îți mai poate trimite mesaje.'
      );
      return { ok: true };
    },
    [currentUser, showToast]
  );

  const reportChatUser = useCallback(
    async (params: {
      reportedUserId: string;
      conversationId?: string;
      listingId?: string;
      reason: string;
      details?: string;
    }): Promise<{ ok: boolean; message?: string; error?: string }> => {
      if (!currentUser) {
        return { ok: false, error: 'Autentificare necesară.' };
      }

      if (isFirebaseConfigured && auth?.currentUser) {
        try {
          const token = await auth.currentUser.getIdToken();
          const res = await fetch('/api/chat/report', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(params),
          });
          const data = (await res.json().catch(() => ({}))) as {
            ok?: boolean;
            message?: string;
            error?: string;
          };
          if (!res.ok || !data.ok) {
            const errMsg = data.error || 'Nu am putut trimite raportarea.';
            showToast(errMsg);
            return { ok: false, error: errMsg };
          }
          const okMsg =
            data.message ||
            'Raportarea a fost înregistrată. Îți mulțumim că menții Zoona în siguranță!';
          showToast(okMsg);
          return { ok: true, message: okMsg };
        } catch {
          const errMsg = 'Eroare de rețea la trimiterea raportării.';
          showToast(errMsg);
          return { ok: false, error: errMsg };
        }
      }

      const demoMsg =
        'Raportarea a fost înregistrată. Îți mulțumim că menții Zoona în siguranță!';
      showToast(demoMsg);
      return { ok: true, message: demoMsg };
    },
    [currentUser, showToast]
  );

  const revealConversationProfile = useCallback(
    (conversationId: string) => {
      const conv = conversations.find((c) => c.id === conversationId);
      if (!conv || conv.sellerProfileRevealed !== false) return;
      const now = new Date().toISOString();
      const systemMsg: Message = {
        id: `msg-sys-${Date.now()}`,
        conversation_id: conversationId,
        sender_id: 'system',
        text: 'Profilul vânzătorului este acum vizibil în această conversație.',
        created_at: now,
        read: true,
      };
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId
            ? { ...c, sellerProfileRevealed: true, last_message_at: now }
            : c
        )
      );
      setMessages((prev) => [...prev, systemMsg]);
      if (isFirebaseConfigured && currentUser) {
        revealFirestoreConversationProfile(conversationId, systemMsg).catch(() => {});
      }
      showToast('Profilul tău este acum vizibil în această conversație.');
    },
    [conversations, currentUser, showToast]
  );

  const markListingAsSold = useCallback(
    (
      listingId: string,
      buyerId: string | null,
      options?: { soldOnZoona?: boolean; skipToast?: boolean; quantitySold?: number }
    ): Transaction | null => {
      if (deletedListingIds.includes(listingId) || deletingListingIdsRef.current.has(listingId)) {
        return null;
      }
      const listing = listings.find((l) => l.id === listingId);
      if (!listing) return null;

      const hasStockTracking = typeof listing.stock === 'number' && listing.stock > 0;
      const qtySold = hasStockTracking
        ? Math.max(1, Math.min(listing.stock!, Math.round(options?.quantitySold ?? 1)))
        : 1;
      const nextStock = hasStockTracking ? Math.max(0, listing.stock! - qtySold) : 0;
      const fullySold = !hasStockTracking || nextStock === 0;

      if (fullySold && listing.status === 'active') {
        startListingExit(listing);
        liveSyncBaselineRef.current?.delete(listingId);
      }
      const now = new Date();
      const windowEnd = new Date(
        now.getTime() + REVIEW_WINDOW_DAYS * 86400 * 1000
      ).toISOString();

      const updatedPatch: Partial<Listing> = fullySold
        ? {
            status: 'sold',
            ...(hasStockTracking ? { stock: 0 } : {}),
            ...(options?.soldOnZoona !== undefined ? { sold_on_zoona: options.soldOnZoona } : {}),
            updated_at: now.toISOString(),
          }
        : {
            stock: nextStock,
            updated_at: now.toISOString(),
          };
      setListingPatches((prev) => ({
        ...prev,
        [listingId]: { ...prev[listingId], ...updatedPatch },
      }));
      if (isFirebaseConfigured) {
        updateFirestoreListing(listingId, updatedPatch)
          .then(() => {
            broadcastListingsSync({ type: 'changed' });
            fetch('/api/listings?fresh=1', { cache: 'no-store' }).catch(() => {});
          })
          .catch(() => {});
      }

      const tx: Transaction = {
        id: `tx-${Date.now()}`,
        listing_id: listingId,
        listing_title: listing.title,
        seller_id: listing.user_id,
        buyer_id: buyerId,
        ...(hasStockTracking ? { quantity: qtySold } : {}),
        marked_sold_at: now.toISOString(),
        review_window_ends_at: windowEnd,
        status: 'completed',
      };
      setTransactions((prev) => [tx, ...prev]);
      if (isFirebaseConfigured && currentUser) {
        upsertFirestoreTransaction(tx).catch((err) => showToast(mapFirestoreError(err)));
      }

      if (buyerId) {
        const buyerUser =
          firestoreUsers.find((u) => u.id === buyerId) ||
          SEED_USERS.find((u) => u.id === buyerId);
        const sellerUser =
          (currentUser && currentUser.id === listing.user_id ? currentUser : null) ||
          firestoreUsers.find((u) => u.id === listing.user_id) ||
          SEED_USERS.find((u) => u.id === listing.user_id);

        const sellerName =
          sellerUser?.accountType === 'business' && sellerUser.businessProfile?.companyName
            ? sellerUser.businessProfile.companyName
            : sellerUser?.name || listing.company_name || listing.contact_name || 'Vânzător Zoona';
        const buyerName =
          buyerUser?.accountType === 'business' && buyerUser.businessProfile?.companyName
            ? buyerUser.businessProfile.companyName
            : buyerUser?.name || 'Cumpărător Zoona';

        // Send automatic sale_completed card in chat conversation if one exists
        const conv = conversations.find(
          (c) =>
            c.listing_id === listingId &&
            c.buyer_id === buyerId &&
            c.seller_id === listing.user_id
        );
        if (conv) {
          const listingThumb =
            listing.thumbnailUrl ||
            listing.imageThumbs?.[0] ||
            listing.images?.[0]?.thumbUrl ||
            listing.images?.[0]?.url ||
            undefined;
          const inviteMsg: Message = {
            id: `msg-sold-${Date.now()}`,
            conversation_id: conv.id,
            sender_id: 'system',
            is_system: true,
            type: 'sale_completed',
            text: `${sellerName} a marcat produsul „${listing.title}” ca vândut.`,
            meta: {
              transactionId: tx.id,
              listingId,
              listingTitle: listing.title,
              listingPrice: formatListingPriceText(listing),
              listingCity: listing.city || 'România',
              ...(listingThumb ? { listingThumb } : {}),
              sellerId: listing.user_id,
              sellerName,
              buyerId,
              buyerName,
            },
            created_at: now.toISOString(),
            read: false,
          };
          setMessages((prev) => [...prev, inviteMsg]);
          setConversations((prev) =>
            prev.map((c) =>
              c.id === conv.id
                ? {
                    ...c,
                    last_message_at: now.toISOString(),
                    last_message_text: inviteMsg.text.slice(0, 140),
                    last_message_sender_id: 'system',
                  }
                : c
            )
          );
          if (isFirebaseConfigured && currentUser) {
            sendSaleCompletedSystemMessage(conv.id, inviteMsg).catch(() => {});
          }
        }

        // Create review invite notifications for both seller and buyer
        const sellerNotif: AppNotification = {
          id: `notif-s-${Date.now()}`,
          user_id: listing.user_id,
          type: 'review_invite',
          transaction_id: tx.id,
          listing_id: listingId,
          title: 'Evaluează cumpărătorul',
          body: `Ai marcat „${listing.title}” ca vândut către ${buyerName}. Lasă o evaluare în 21 de zile.`,
          href: '/cont/evaluari',
          read: false,
          created_at: now.toISOString(),
        };
        const buyerNotif: AppNotification = {
          id: `notif-b-${Date.now() + 1}`,
          user_id: buyerId,
          type: 'review_invite',
          transaction_id: tx.id,
          listing_id: listingId,
          title: 'Evaluează vânzătorul',
          body: `${sellerName} a marcat „${listing.title}” ca vândut către tine. Lasă o evaluare în 21 de zile.`,
          href: '/mesaje',
          read: false,
          created_at: now.toISOString(),
        };
        setNotifications((prev) => [sellerNotif, buyerNotif, ...prev]);
      }

      if (!options?.skipToast) {
        showToast(
          fullySold
            ? 'Anunțul a fost marcat ca vândut ✓'
            : `Vândut ${qtySold} buc. Stoc rămas: ${nextStock} buc.`
        );
      }

      return tx;
    },
    [broadcastListingsSync, conversations, currentUser, deletedListingIds, firestoreUsers, listings, showToast]
  );

  const assignTransactionBuyer = useCallback(
    (transactionId: string, buyerId: string) => {
      const tx = transactions.find((t) => t.id === transactionId);
      if (!tx) return;
      const now = new Date();
      const windowEnd = new Date(
        now.getTime() + REVIEW_WINDOW_DAYS * 86400 * 1000
      ).toISOString();

      setTransactions((prev) =>
        prev.map((t) =>
          t.id === transactionId
            ? { ...t, buyer_id: buyerId, review_window_ends_at: windowEnd }
            : t
        )
      );

      const buyerUser = SEED_USERS.find((u) => u.id === buyerId);
      const listingTitle = tx.listing_title || listings.find((l) => l.id === tx.listing_id)?.title || 'Anunț Zoona';

      const conv = conversations.find(
        (c) => c.listing_id === tx.listing_id && c.buyer_id === buyerId && c.seller_id === tx.seller_id
      );
      if (conv) {
        const inviteMsg: Message = {
          id: `msg-invite-${Date.now()}`,
          conversation_id: conv.id,
          sender_id: tx.seller_id,
          text: `Anunțul „${listingTitle}” a fost marcat ca vândut! Acum vă puteți evalua reciproc în termen de 21 de zile din Contul meu → Evaluările mele.`,
          created_at: now.toISOString(),
          read: false,
        };
        setMessages((prev) => [...prev, inviteMsg]);
      }

      const sellerNotif: AppNotification = {
        id: `notif-s-${Date.now()}`,
        user_id: tx.seller_id,
        type: 'review_invite',
        transaction_id: tx.id,
        listing_id: tx.listing_id,
        title: 'Evaluează cumpărătorul',
        body: `Ai selectat cumpărătorul (${buyerUser?.name || 'cumpărător'}) pentru „${listingTitle}”.`,
        href: '/cont/evaluari',
        read: false,
        created_at: now.toISOString(),
      };
      const buyerNotif: AppNotification = {
        id: `notif-b-${Date.now() + 1}`,
        user_id: buyerId,
        type: 'review_invite',
        transaction_id: tx.id,
        listing_id: tx.listing_id,
        title: 'Evaluează vânzătorul',
        body: `Poți evalua tranzacția pentru „${listingTitle}” în termen de 21 de zile.`,
        href: '/cont/evaluari',
        read: false,
        created_at: now.toISOString(),
      };
      setNotifications((prev) => [sellerNotif, buyerNotif, ...prev]);
      showToast('Cumpărătorul a fost asociat! Evaluarea este acum deblocată.');
    },
    [conversations, listings, showToast, transactions]
  );

  const submitReview = useCallback(
    (
      transactionId: string,
      scores: ReviewScores,
      comment: string,
      options?: {
        stars?: number;
        tags?: string[];
        skipToast?: boolean;
        fallbackTransaction?: Transaction;
      }
    ): { ok: boolean; error?: string; publishedNow?: boolean; review?: Review } => {
      if (!currentUser) {
        return { ok: false, error: 'Trebuie să fii autentificat.' };
      }
      const tx = transactions.find((t) => t.id === transactionId) || options?.fallbackTransaction;
      if (!tx || !tx.buyer_id) {
        return { ok: false, error: 'Tranzacția nu este validă.' };
      }
      if (tx.seller_id !== currentUser.id && tx.buyer_id !== currentUser.id) {
        return { ok: false, error: 'Nu ești participant la această tranzacție.' };
      }
      if (!isTransactionWindowOpen(tx)) {
        return { ok: false, error: 'Fereastra de 21 de zile pentru evaluare a expirat.' };
      }

      // Enforce UNIQUE(transaction_id, reviewer_id) — even if previously deleted
      const alreadySubmitted = reviews.some(
        (r) => r.transaction_id === transactionId && r.reviewer_id === currentUser.id
      );
      if (alreadySubmitted) {
        return {
          ok: false,
          error: 'Ai trimis deja o evaluare pentru această tranzacție.',
        };
      }

      const reviewerRole = currentUser.id === tx.buyer_id ? 'buyer' : 'seller';
      const revieweeId = reviewerRole === 'buyer' ? tx.seller_id : tx.buyer_id;
      const overallScore = options?.stars
        ? Math.round(options.stars * 2 * 10) / 10
        : computeOverallScore(scores, reviewerRole);
      const cleanComment = comment.trim().slice(0, 280);

      const counterpart = reviews.find(
        (r) =>
          r.transaction_id === transactionId &&
          r.reviewer_id !== currentUser.id &&
          !r.deleted_by_author_at
      );
      const publishedNow = Boolean(counterpart);

      const listingTitle =
        tx.listing_title ||
        listings.find((l) => l.id === tx.listing_id)?.title ||
        'Anunț Zoona';

      const newReview: Review = {
        id: `rev-${transactionId}-${currentUser.id}`,
        transaction_id: transactionId,
        listing_id: tx.listing_id,
        listing_title: listingTitle,
        reviewer_id: currentUser.id,
        reviewer_name: currentUser.name,
        reviewee_id: revieweeId,
        reviewer_role: reviewerRole,
        scores,
        ...(options?.stars ? { stars: options.stars } : {}),
        ...(options?.tags && options.tags.length > 0 ? { tags: options.tags } : {}),
        overall_score: overallScore,
        comment: cleanComment,
        reply_text: null,
        reply_at: null,
        is_published: publishedNow,
        deleted_by_author_at: null,
        created_at: new Date().toISOString(),
      };

      setReviews((prev) => {
        const updated = publishedNow
          ? prev.map((r) =>
              r.transaction_id === transactionId && !r.deleted_by_author_at
                ? { ...r, is_published: true }
                : r
            )
          : prev;
        return [newReview, ...updated];
      });

      if (isFirebaseConfigured && currentUser) {
        createFirestoreReview(newReview).catch((err) => showToast(mapFirestoreError(err)));
        if (publishedNow && counterpart) {
          updateFirestoreReview(counterpart.id, { is_published: true }).catch((err) =>
            showToast(mapFirestoreError(err))
          );
        }
      }

      if (publishedNow) {
        const pubNotif: AppNotification = {
          id: `notif-pub-${Date.now()}`,
          user_id: revieweeId,
          type: 'review_published',
          transaction_id: tx.id,
          listing_id: tx.listing_id,
          title: 'Evaluări publicate',
          body: `Ambele evaluări pentru „${listingTitle}” au fost publicate pe profil.`,
          href: '/cont/evaluari',
          read: false,
          created_at: new Date().toISOString(),
        };
        setNotifications((prev) => [pubNotif, ...prev]);
        if (!options?.skipToast) {
          showToast('Evaluarea a fost publicată! Ambele părți au evaluat tranzacția.');
        }
      } else if (!options?.skipToast) {
        showToast('Evaluarea a fost trimisă! Devine vizibilă când evaluează și cealaltă parte.');
      }

      return { ok: true, publishedNow, review: newReview };
    },
    [currentUser, listings, reviews, showToast, transactions]
  );

  const replyToReview = useCallback(
    (reviewId: string, replyText: string): { ok: boolean; error?: string } => {
      if (!currentUser) return { ok: false, error: 'Trebuie să fii autentificat.' };
      const target = reviews.find((r) => r.id === reviewId);
      if (!target) return { ok: false, error: 'Evaluarea nu a fost găsită.' };
      if (target.reviewee_id !== currentUser.id) {
        return { ok: false, error: 'Poți răspunde doar la evaluările primite.' };
      }
      if (target.reply_text) {
        return { ok: false, error: 'Ai postat deja un răspuns public la această evaluare.' };
      }
      const trimmed = replyText.trim().slice(0, 400);
      if (!trimmed) return { ok: false, error: 'Scrie un mesaj înainte de trimitere.' };

      setReviews((prev) =>
        prev.map((r) =>
          r.id === reviewId
            ? { ...r, reply_text: trimmed, reply_at: new Date().toISOString() }
            : r
        )
      );
      showToast('Răspunsul tău public a fost adăugat.');
      return { ok: true };
    },
    [currentUser, reviews, showToast]
  );

  const deleteReview = useCallback(
    (reviewId: string) => {
      if (!currentUser) return;
      setReviews((prev) =>
        prev.map((r) =>
          r.id === reviewId && r.reviewer_id === currentUser.id
            ? { ...r, deleted_by_author_at: new Date().toISOString(), is_published: false }
            : r
        )
      );
      showToast('Evaluarea a fost ștearsă definitiv.');
    },
    [currentUser, showToast]
  );

  const reportReview = useCallback(
    (_reviewId: string, _reason: string, _details?: string) => {
      showToast('Raportarea evaluării a fost înregistrată. Echipa Zoona o va verifica.');
    },
    [showToast]
  );

  const markNotificationRead = useCallback(
    (id: string) => {
      if (!currentUser || !id) return;
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n))
      );
      setFirestoreNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n))
      );
      if (
        isFirebaseConfigured &&
        db &&
        auth?.currentUser?.uid === currentUser.id &&
        firestoreNotifications.some((n) => n.id === id)
      ) {
        updateDoc(doc(db, 'users', currentUser.id, 'notifications', id), {
          read: true,
        }).catch(() => {});
      }
    },
    [currentUser, firestoreNotifications]
  );

  const markNotificationsRead = useCallback(() => {
    if (!currentUser) return;
    const unreadFs = firestoreNotifications.filter((n) => !n.read);
    setNotifications((prev) =>
      prev.map((n) => (n.user_id === currentUser.id ? { ...n, read: true } : n))
    );
    setFirestoreNotifications((prev) =>
      prev.map((n) => (n.user_id === currentUser.id ? { ...n, read: true } : n))
    );
    if (
      isFirebaseConfigured &&
      db &&
      auth?.currentUser?.uid === currentUser.id &&
      unreadFs.length > 0
    ) {
      const batch = writeBatch(db);
      for (const n of unreadFs) {
        batch.update(doc(db, 'users', currentUser.id, 'notifications', n.id), {
          read: true,
        });
      }
      batch.commit().catch(() => {});
    }
  }, [currentUser, firestoreNotifications]);

  const mergedNotifications = useMemo(() => {
    const map = new Map<string, AppNotification>();
    for (const n of notifications) map.set(n.id, n);
    for (const n of firestoreNotifications) map.set(n.id, n);
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }, [notifications, firestoreNotifications]);

  const addReport = useCallback(
    (_report: Omit<Report, 'id' | 'created_at'>) => {
      showToast('Raportarea ta a fost înregistrată. Echipa Zoona o va verifica rapid.');
    },
    [showToast]
  );

  const contextValue = useMemo(
    () => ({
      ready,
      currency,
      setCurrency,
      selectedCity,
      setSelectedCity,
      selectedLocation,
      gpsCity,
      gpsCoords,
      gpsLoading,
      requestGpsLocation,
      theme,
      toggleTheme,
      largeText,
      toggleLargeText,
      currentUser,
      loginDemo,
      loginWithGoogle,
      loginWithFacebook,
      loginWithYahoo,
      loginWithEmail,
      registerWithEmail,
      sendPasswordReset,
      sendVerificationEmail,
      refreshEmailVerificationStatus,
      changePassword,
      deleteAccount,
      logout,
      authModalOpen,
      authModalMode,
      authModalTitle,
      authModalSubtitle,
      openAuthModal,
      closeAuthModal,
      hydrateInitialListings,
      liveNewListingIds,
      liveExitingIds,
      listings,
      users,
      transactions,
      reviews,
      notifications: mergedNotifications,
      favorites,
      savedSearches,
      conversations,
      messages,
      promotionOrders,
      getUserById,
      getListingById,
      updateUserProfile,
      rememberListingPhone,
      refreshListings,
      markFirstListingPromoUsed,
      toggleFavorite,
      isFavorite,
      saveSearch,
      removeSavedSearch,
      addListing,
      updateListing,
      patchListingViewsLocal,
      republishListing,
      deleteListing,
      promoteListing,
      markListingAsSold,
      assignTransactionBuyer,
      submitReview,
      replyToReview,
      deleteReview,
      reportReview,
      markNotificationRead,
      markNotificationsRead,
      sendMessage,
      sendReplyInConversation,
      blockChatUser,
      reportChatUser,
      revealConversationProfile,
      markConversationRead,
      unreadMessagesCount,
      addReport,
      toastMessage,
      showToast,
      appReady,
      authResolved,
      profileLoaded,
      listingsLoaded,
    }),
    [
      ready,
      currency,
      setCurrency,
      selectedCity,
      setSelectedCity,
      selectedLocation,
      gpsCity,
      gpsCoords,
      gpsLoading,
      requestGpsLocation,
      theme,
      toggleTheme,
      largeText,
      toggleLargeText,
      currentUser,
      loginDemo,
      loginWithGoogle,
      loginWithFacebook,
      loginWithYahoo,
      loginWithEmail,
      registerWithEmail,
      sendPasswordReset,
      sendVerificationEmail,
      refreshEmailVerificationStatus,
      changePassword,
      deleteAccount,
      logout,
      authModalOpen,
      authModalMode,
      authModalTitle,
      authModalSubtitle,
      openAuthModal,
      closeAuthModal,
      hydrateInitialListings,
      liveNewListingIds,
      liveExitingIds,
      listings,
      users,
      transactions,
      reviews,
      mergedNotifications,
      favorites,
      savedSearches,
      conversations,
      messages,
      promotionOrders,
      getUserById,
      getListingById,
      updateUserProfile,
      rememberListingPhone,
      refreshListings,
      markFirstListingPromoUsed,
      toggleFavorite,
      isFavorite,
      saveSearch,
      removeSavedSearch,
      addListing,
      updateListing,
      patchListingViewsLocal,
      republishListing,
      deleteListing,
      promoteListing,
      markListingAsSold,
      assignTransactionBuyer,
      submitReview,
      replyToReview,
      deleteReview,
      reportReview,
      markNotificationRead,
      markNotificationsRead,
      sendMessage,
      sendReplyInConversation,
      blockChatUser,
      reportChatUser,
      revealConversationProfile,
      markConversationRead,
      unreadMessagesCount,
      addReport,
      toastMessage,
      showToast,
      appReady,
      authResolved,
      profileLoaded,
      listingsLoaded,
    ]
  );

  return (
    <MarketplaceContext.Provider value={contextValue}>
      {children}
      <style>{'#zoona-facebook-auth-loading{display:none}html[data-zoona-fb-pending="1"] #zoona-facebook-auth-loading,#zoona-facebook-auth-loading[data-active="true"]{display:flex}'}</style>
      <div
        id="zoona-facebook-auth-loading"
        data-active={facebookAuthPending ? 'true' : 'false'}
        role="status"
        aria-live="polite"
        className="fixed inset-0 z-[200] flex-col items-center justify-center gap-4 bg-[var(--bg)] px-6 text-center text-[var(--text)]"
      >
        <span
          aria-hidden="true"
          className="h-9 w-9 animate-spin rounded-full border-[3px] border-[#1877F2]/25 border-t-[#1877F2] motion-reduce:animate-none"
        />
        <p className="text-sm font-semibold">
          {facebookAuthPending === 'leaving'
            ? 'Se redirecționează către Facebook...'
            : 'Se finalizează conectarea cu Facebook...'}
        </p>
      </div>
      <script
        type={typeof window === 'undefined' ? 'text/javascript' : 'text/plain'}
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: FACEBOOK_REDIRECT_PREPAINT_SCRIPT }}
      />
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-20 left-1/2 z-[100] w-max -translate-x-1/2 whitespace-normal break-words rounded-2xl max-w-[calc(100vw-2rem)] sm:max-w-md px-4 py-3 text-center leading-snug bg-[#0F172A] text-sm font-medium text-white shadow-lg transition-all"
        >
          {toastMessage}
        </div>
      )}
    </MarketplaceContext.Provider>
  );
}

export function useMarketplace() {
  const ctx = useContext(MarketplaceContext);
  if (!ctx) {
    throw new Error('useMarketplace must be used inside MarketplaceProvider');
  }
  return ctx;
}
