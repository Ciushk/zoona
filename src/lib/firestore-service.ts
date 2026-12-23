import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import type {
  Conversation,
  Listing,
  Message,
  PromotionOrder,
  Review,
  SavedSearch,
  Transaction,
  UserProfile,
} from './types';

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch {
    return null;
  }
}

export async function fetchFirestoreUsers(): Promise<UserProfile[]> {
  if (typeof window === 'undefined') return [];
  try {
    const res = await fetch('/api/users/public');
    if (!res.ok) return [];
    const data = (await res.json()) as { users?: UserProfile[] };
    return Array.isArray(data.users) ? data.users : [];
  } catch {
    return [];
  }
}

export async function upsertUserProfile(profile: UserProfile): Promise<void> {
  if (!db) return;
  await setDoc(doc(db, 'users', profile.id), stripUndefined(profile as unknown as Record<string, unknown>), {
    merge: true,
  });
}

export async function fetchFirestoreListings(currentUid?: string): Promise<Listing[]> {
  if (!db) return [];
  const publicQuery = query(
    collection(db, 'listings'),
    where('status', 'in', ['active', 'sold', 'expired', 'paused']),
    orderBy('created_at', 'desc')
  );
  const publicSnap = await getDocs(publicQuery);
  const items = publicSnap.docs.map((d) => d.data() as Listing);

  if (currentUid) {
    try {
      const ownQuery = query(
        collection(db, 'listings'),
        where('user_id', '==', currentUid)
      );
      const ownSnap = await getDocs(ownQuery);
      const map = new Map<string, Listing>();
      for (const item of items) map.set(item.id, item);
      for (const d of ownSnap.docs) {
        const ownItem = d.data() as Listing;
        map.set(ownItem.id, ownItem);
      }
      return Array.from(map.values()).sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    } catch {
      return items;
    }
  }

  return items;
}

export async function fetchFirestoreListingById(id: string): Promise<Listing | null> {
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, 'listings', id));
    return snap.exists() ? (snap.data() as Listing) : null;
  } catch {
    return null;
  }
}

export async function createFirestoreListing(listing: Listing): Promise<void> {
  if (!db) return;
  await setDoc(doc(db, 'listings', listing.id), stripUndefined(listing as unknown as Record<string, unknown>));
}

export async function updateFirestoreListing(id: string, patch: Partial<Listing>): Promise<void> {
  if (!db) return;
  await updateDoc(doc(db, 'listings', id), stripUndefined(patch as unknown as Record<string, unknown>));
}

export async function deleteFirestoreListing(id: string): Promise<void> {
  if (!db) return;
  await deleteDoc(doc(db, 'listings', id));
}

export async function fetchUserPreferences(
  uid: string
): Promise<{ favorites: string[]; savedSearches: SavedSearch[]; currency?: 'RON' | 'EUR' } | null> {
  if (!db) return null;
  const snap = await getDoc(doc(db, 'user_preferences', uid));
  if (!snap.exists()) return null;
  const data = snap.data();
  return {
    favorites: Array.isArray(data.favorites) ? data.favorites : [],
    savedSearches: Array.isArray(data.savedSearches) ? data.savedSearches : [],
    currency: data.currency === 'EUR' ? 'EUR' : data.currency === 'RON' ? 'RON' : undefined,
  };
}

export async function saveUserPreferences(
  uid: string,
  favorites: string[],
  savedSearches: SavedSearch[],
  currency?: 'RON' | 'EUR'
): Promise<void> {
  if (!db) return;
  await setDoc(
    doc(db, 'user_preferences', uid),
    stripUndefined({
      favorites,
      savedSearches,
      currency,
      updated_at: new Date().toISOString(),
    }),
    { merge: true }
  );
}

export async function fetchUserConversations(
  uid: string
): Promise<{ conversations: Conversation[]; messages: Message[] }> {
  if (!db) return { conversations: [], messages: [] };

  const buyerSnap = await getDocs(
    query(collection(db, 'conversations'), where('buyer_id', '==', uid))
  );
  const sellerSnap = await getDocs(
    query(collection(db, 'conversations'), where('seller_id', '==', uid))
  );

  const convMap = new Map<string, Conversation>();
  for (const d of [...buyerSnap.docs, ...sellerSnap.docs]) {
    convMap.set(d.id, d.data() as Conversation);
  }

  const conversations = Array.from(convMap.values());
  const messageSnaps = await Promise.all(
    conversations.map((conv) =>
      getDocs(
        query(collection(db!, 'conversations', conv.id, 'messages'), orderBy('created_at', 'asc'))
      ).catch(() => null)
    )
  );
  const messages: Message[] = [];
  for (const msgsSnap of messageSnaps) {
    if (!msgsSnap) continue;
    msgsSnap.forEach((m) => messages.push(m.data() as Message));
  }

  return { conversations, messages };
}

export async function createFirestoreConversation(
  conv: Conversation,
  firstMessage: Message
): Promise<void> {
  if (!db) return;
  await setDoc(doc(db, 'conversations', conv.id), stripUndefined(conv as unknown as Record<string, unknown>));
  await setDoc(
    doc(db, 'conversations', conv.id, 'messages', firstMessage.id),
    stripUndefined(firstMessage as unknown as Record<string, unknown>)
  );
}

export async function addFirestoreMessage(
  convId: string,
  msg: Message,
  convPatch?: Partial<Conversation>
): Promise<void> {
  if (!db) return;
  await setDoc(
    doc(db, 'conversations', convId, 'messages', msg.id),
    stripUndefined(msg as unknown as Record<string, unknown>)
  );
  await updateDoc(
    doc(db, 'conversations', convId),
    stripUndefined({
      last_message_at: msg.created_at,
      unread_count: 0,
      ...(convPatch || {}),
    })
  );
}

export async function revealFirestoreConversationProfile(
  convId: string,
  systemMsg: Message
): Promise<void> {
  if (!db) return;
  await updateDoc(doc(db, 'conversations', convId), {
    sellerProfileRevealed: true,
    last_message_at: systemMsg.created_at,
  });
  await setDoc(
    doc(db, 'conversations', convId, 'messages', systemMsg.id),
    stripUndefined(systemMsg as unknown as Record<string, unknown>)
  );
}

export async function fetchUserTransactions(uid: string): Promise<Transaction[]> {
  if (!db) return [];
  const sellerSnap = await getDocs(
    query(collection(db, 'transactions'), where('seller_id', '==', uid))
  );
  const buyerSnap = await getDocs(
    query(collection(db, 'transactions'), where('buyer_id', '==', uid))
  );
  const map = new Map<string, Transaction>();
  for (const d of [...sellerSnap.docs, ...buyerSnap.docs]) {
    map.set(d.id, d.data() as Transaction);
  }
  return Array.from(map.values());
}

export async function upsertFirestoreTransaction(tx: Transaction): Promise<void> {
  if (!db) return;
  await setDoc(doc(db, 'transactions', tx.id), stripUndefined(tx as unknown as Record<string, unknown>), {
    merge: true,
  });
}

export async function fetchPublishedReviews(): Promise<Review[]> {
  if (!db) return [];
  const snap = await getDocs(
    query(
      collection(db, 'reviews'),
      where('is_published', '==', true),
      where('deleted_by_author_at', '==', null)
    )
  );
  return snap.docs.map((d) => d.data() as Review);
}

export async function createFirestoreReview(review: Review): Promise<void> {
  if (!db) return;
  await setDoc(doc(db, 'reviews', review.id), stripUndefined(review as unknown as Record<string, unknown>));
}

export async function updateFirestoreReview(id: string, patch: Partial<Review>): Promise<void> {
  if (!db) return;
  await updateDoc(doc(db, 'reviews', id), stripUndefined(patch as unknown as Record<string, unknown>));
}

export async function fetchUserPromotionOrders(uid: string): Promise<PromotionOrder[]> {
  if (!db) return [];
  try {
    const q = query(collection(db, 'promotion_orders'), where('user_id', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as PromotionOrder)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  } catch {
    return [];
  }
}
