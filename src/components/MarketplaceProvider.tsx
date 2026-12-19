'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  DEMO_CURRENT_USER_ID,
  SEED_CONVERSATIONS,
  SEED_LISTINGS,
  SEED_MESSAGES,
  SEED_REVIEWS,
  SEED_USERS,
} from '@/lib/seed-data';
import { getPromotionPackage } from '@/lib/pricing';
import type {
  Conversation,
  Currency,
  Listing,
  Message,
  PromotionTier,
  Report,
  Review,
  SavedSearch,
  UserProfile,
} from '@/lib/types';

interface MarketplaceState {
  ready: boolean;
  currency: Currency;
  setCurrency: (c: Currency) => void;
  selectedCity: string;
  setSelectedCity: (city: string) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;

  // Auth
  currentUser: UserProfile | null;
  loginDemo: (method?: string, customName?: string, customPhone?: string) => UserProfile;
  logout: () => void;
  authModalOpen: boolean;
  openAuthModal: (onSuccess?: () => void) => void;
  closeAuthModal: () => void;

  // Data
  listings: Listing[];
  users: UserProfile[];
  reviews: Review[];
  favorites: string[];
  savedSearches: SavedSearch[];
  conversations: Conversation[];
  messages: Message[];

  // Actions
  getUserById: (id: string) => UserProfile | undefined;
  getListingById: (id: string) => Listing | undefined;
  toggleFavorite: (listingId: string) => void;
  isFavorite: (listingId: string) => boolean;
  saveSearch: (search: Omit<SavedSearch, 'id' | 'user_id' | 'created_at'>) => void;
  removeSavedSearch: (id: string) => void;
  addListing: (listing: Omit<Listing, 'id' | 'views_count' | 'favorites_count' | 'created_at' | 'updated_at' | 'bumped_at'>) => Listing;
  updateListing: (id: string, patch: Partial<Listing>) => void;
  deleteListing: (id: string) => void;
  promoteListing: (listingId: string, tier: Exclude<PromotionTier, 'none'>) => void;
  sendMessage: (listingId: string, sellerId: string, text: string) => string;
  sendReplyInConversation: (conversationId: string, text: string) => void;
  addReport: (report: Omit<Report, 'id' | 'created_at'>) => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const MarketplaceContext = createContext<MarketplaceState | null>(null);

const STORAGE_KEY = 'zoona_state_v1';

interface PersistedSlice {
  currency?: Currency;
  selectedCity?: string;
  theme?: 'light' | 'dark';
  isLoggedIn?: boolean;
  favorites?: string[];
  savedSearches?: SavedSearch[];
  customListings?: Listing[];
  listingPatches?: Record<string, Partial<Listing>>;
  deletedListingIds?: string[];
  conversations?: Conversation[];
  messages?: Message[];
}

export function MarketplaceProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [currency, setCurrencyState] = useState<Currency>('RON');
  const [selectedCity, setSelectedCityState] = useState<string>('Constanța');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authCallback, setAuthCallback] = useState<(() => void) | null>(null);

  const [customListings, setCustomListings] = useState<Listing[]>([]);
  const [listingPatches, setListingPatches] = useState<Record<string, Partial<Listing>>>({});
  const [deletedListingIds, setDeletedListingIds] = useState<string[]>([]);
  const [favorites, setFavorites] = useState<string[]>(['lst-101']);
  const [savedSearches, setSavedSearches] = useState<SavedSearch[]>([
    {
      id: 'ss-1',
      user_id: DEMO_CURRENT_USER_ID,
      label: 'iPhone 14 în Constanța (+25 km)',
      query: 'iphone 14',
      category_slug: 'electronice-telefoane',
      city: 'Constanța',
      radius_km: 25,
      filters: { productScope: 'main' },
      created_at: new Date().toISOString(),
    },
  ]);
  const [conversations, setConversations] = useState<Conversation[]>(SEED_CONVERSATIONS);
  const [messages, setMessages] = useState<Message[]>(SEED_MESSAGES);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // Hydrate from localStorage on client mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PersistedSlice;
        if (parsed.currency) setCurrencyState(parsed.currency);
        if (parsed.selectedCity) setSelectedCityState(parsed.selectedCity);
        if (parsed.theme) {
          setTheme(parsed.theme);
          document.documentElement.classList.toggle('dark', parsed.theme === 'dark');
          document.documentElement.setAttribute('data-theme', parsed.theme);
        }
        if (parsed.isLoggedIn) {
          const demo = SEED_USERS.find((u) => u.id === DEMO_CURRENT_USER_ID) || null;
          setCurrentUser(demo);
        }
        if (Array.isArray(parsed.favorites)) setFavorites(parsed.favorites);
        if (Array.isArray(parsed.savedSearches)) setSavedSearches(parsed.savedSearches);
        if (Array.isArray(parsed.customListings)) setCustomListings(parsed.customListings);
        if (parsed.listingPatches) setListingPatches(parsed.listingPatches);
        if (Array.isArray(parsed.deletedListingIds)) setDeletedListingIds(parsed.deletedListingIds);
        if (Array.isArray(parsed.conversations)) setConversations(parsed.conversations);
        if (Array.isArray(parsed.messages)) setMessages(parsed.messages);
      }
    } catch {
      // Ignore storage errors
    } finally {
      setReady(true);
    }
  }, []);

  // Persist changes
  useEffect(() => {
    if (!ready) return;
    try {
      const payload: PersistedSlice = {
        currency,
        selectedCity,
        theme,
        isLoggedIn: Boolean(currentUser),
        favorites,
        savedSearches,
        customListings,
        listingPatches,
        deletedListingIds,
        conversations,
        messages,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }, [
    ready,
    currency,
    selectedCity,
    theme,
    currentUser,
    favorites,
    savedSearches,
    customListings,
    listingPatches,
    deletedListingIds,
    conversations,
    messages,
  ]);

  const setCurrency = useCallback((c: Currency) => {
    setCurrencyState(c);
    showToast(`Afișare prețuri în ${c === 'RON' ? 'lei (RON)' : 'euro (€)'}`);
  }, [showToast]);

  const setSelectedCity = useCallback((city: string) => {
    setSelectedCityState(city);
    showToast(`Zona selectată: ${city}`);
  }, [showToast]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      document.documentElement.classList.toggle('dark', next === 'dark');
      document.documentElement.setAttribute('data-theme', next);
      return next;
    });
  }, []);

  const openAuthModal = useCallback((onSuccess?: () => void) => {
    setAuthCallback(() => onSuccess || null);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    setAuthCallback(null);
  }, []);

  const loginDemo = useCallback(
    (_method?: string, customName?: string, customPhone?: string) => {
      const base = SEED_USERS.find((u) => u.id === DEMO_CURRENT_USER_ID)!;
      const user: UserProfile = {
        ...base,
        name: customName?.trim() || base.name,
        phone: customPhone?.trim() || base.phone,
      };
      setCurrentUser(user);
      setAuthModalOpen(false);
      showToast(`Bine ai venit, ${user.name}!`);
      if (authCallback) {
        const cb = authCallback;
        setAuthCallback(null);
        setTimeout(() => cb(), 50);
      }
      return user;
    },
    [authCallback, showToast]
  );

  const logout = useCallback(() => {
    setCurrentUser(null);
    showToast('Te-ai deconectat din contul Zoona.');
  }, [showToast]);

  // Combined listings
  const listings: Listing[] = [...customListings, ...SEED_LISTINGS]
    .filter((l) => !deletedListingIds.includes(l.id))
    .map((l) => (listingPatches[l.id] ? { ...l, ...listingPatches[l.id] } : l));

  const getUserById = useCallback((id: string) => {
    if (currentUser && currentUser.id === id) return currentUser;
    return SEED_USERS.find((u) => u.id === id);
  }, [currentUser]);

  const getListingById = useCallback(
    (id: string) => listings.find((l) => l.id === id),
    [listings]
  );

  const isFavorite = useCallback((listingId: string) => favorites.includes(listingId), [favorites]);

  const toggleFavorite = useCallback(
    (listingId: string) => {
      setFavorites((prev) => {
        if (prev.includes(listingId)) {
          showToast('Anunțul a fost scos de la favorite.');
          return prev.filter((id) => id !== listingId);
        }
        showToast('Anunțul a fost adăugat la favorite.');
        return [listingId, ...prev];
      });
    },
    [showToast]
  );

  const saveSearch = useCallback(
    (search: Omit<SavedSearch, 'id' | 'user_id' | 'created_at'>) => {
      const entry: SavedSearch = {
        ...search,
        id: `ss-${Date.now()}`,
        user_id: currentUser?.id || 'guest',
        created_at: new Date().toISOString(),
      };
      setSavedSearches((prev) => [entry, ...prev]);
      showToast('Căutarea a fost salvată în Favorite.');
    },
    [currentUser, showToast]
  );

  const removeSavedSearch = useCallback(
    (id: string) => {
      setSavedSearches((prev) => prev.filter((s) => s.id !== id));
      showToast('Căutarea salvată a fost ștearsă.');
    },
    [showToast]
  );

  const addListing = useCallback(
    (
      data: Omit<Listing, 'id' | 'views_count' | 'favorites_count' | 'created_at' | 'updated_at' | 'bumped_at'>
    ): Listing => {
      const now = new Date().toISOString();
      const created: Listing = {
        ...data,
        id: `lst-${Date.now().toString().slice(-6)}`,
        views_count: 1,
        favorites_count: 0,
        bumped_at: now,
        created_at: now,
        updated_at: now,
      };
      setCustomListings((prev) => [created, ...prev]);
      return created;
    },
    []
  );

  const updateListing = useCallback(
    (id: string, patch: Partial<Listing>) => {
      setListingPatches((prev) => ({
        ...prev,
        [id]: {
          ...prev[id],
          ...patch,
          updated_at: new Date().toISOString(),
        },
      }));
      showToast('Modificările au fost salvate.');
    },
    [showToast]
  );

  const deleteListing = useCallback(
    (id: string) => {
      setDeletedListingIds((prev) => [...prev, id]);
      showToast('Anunțul a fost șters.');
    },
    [showToast]
  );

  const promoteListing = useCallback(
    (listingId: string, tier: Exclude<PromotionTier, 'none'>) => {
      const pkg = getPromotionPackage(tier);
      if (!pkg) return;
      const now = new Date();
      const until = new Date(now.getTime() + pkg.durationDays * 86400 * 1000).toISOString();
      setListingPatches((prev) => ({
        ...prev,
        [listingId]: {
          ...prev[listingId],
          promotion_tier: tier,
          promoted_until: tier === 'bump' ? null : until,
          bumped_at: now.toISOString(),
          updated_at: now.toISOString(),
        },
      }));
      showToast(`Promovare activată: ${pkg.name}!`);
    },
    [showToast]
  );

  const sendMessage = useCallback(
    (listingId: string, sellerId: string, text: string): string => {
      const senderId = currentUser?.id || DEMO_CURRENT_USER_ID;
      const existing = conversations.find(
        (c) => c.listing_id === listingId && c.buyer_id === senderId
      );
      const convId = existing?.id || `conv-${Date.now()}`;
      const now = new Date().toISOString();

      if (!existing) {
        const newConv: Conversation = {
          id: convId,
          listing_id: listingId,
          buyer_id: senderId,
          seller_id: sellerId,
          last_message_at: now,
          unread_count: 0,
        };
        setConversations((prev) => [newConv, ...prev]);
      } else {
        setConversations((prev) =>
          prev.map((c) => (c.id === convId ? { ...c, last_message_at: now } : c))
        );
      }

      const newMsg: Message = {
        id: `msg-${Date.now()}`,
        conversation_id: convId,
        sender_id: senderId,
        text: text.trim(),
        created_at: now,
        read: true,
      };
      setMessages((prev) => [...prev, newMsg]);
      showToast('Mesaj trimis vânzătorului!');
      return convId;
    },
    [conversations, currentUser, showToast]
  );

  const sendReplyInConversation = useCallback(
    (conversationId: string, text: string) => {
      const senderId = currentUser?.id || DEMO_CURRENT_USER_ID;
      const now = new Date().toISOString();
      const newMsg: Message = {
        id: `msg-${Date.now()}`,
        conversation_id: conversationId,
        sender_id: senderId,
        text: text.trim(),
        created_at: now,
        read: true,
      };
      setMessages((prev) => [...prev, newMsg]);
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId
            ? { ...c, last_message_at: now, unread_count: 0 }
            : c
        )
      );
    },
    [currentUser]
  );

  const addReport = useCallback(
    (_report: Omit<Report, 'id' | 'created_at'>) => {
      showToast('Raportarea ta a fost înregistrată. Echipa Zoona o va verifica rapid.');
    },
    [showToast]
  );

  return (
    <MarketplaceContext.Provider
      value={{
        ready,
        currency,
        setCurrency,
        selectedCity,
        setSelectedCity,
        theme,
        toggleTheme,
        currentUser,
        loginDemo,
        logout,
        authModalOpen,
        openAuthModal,
        closeAuthModal,
        listings,
        users: SEED_USERS,
        reviews: SEED_REVIEWS,
        favorites,
        savedSearches,
        conversations,
        messages,
        getUserById,
        getListingById,
        toggleFavorite,
        isFavorite,
        saveSearch,
        removeSavedSearch,
        addListing,
        updateListing,
        deleteListing,
        promoteListing,
        sendMessage,
        sendReplyInConversation,
        addReport,
        toastMessage,
        showToast,
      }}
    >
      {children}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-20 left-1/2 z-[100] -translate-x-1/2 rounded-full bg-[#0F172A] px-4 py-2.5 text-sm font-medium text-white shadow-lg transition-all"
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
