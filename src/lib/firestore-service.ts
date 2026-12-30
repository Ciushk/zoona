import { isListingPubliclyVisible } from '@/lib/listing-visibility';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getDocFromServer,
  increment,
  limit,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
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

function stripUndefinedValue(val: unknown): unknown {
  if (val === null || val === undefined || typeof val !== 'object') {
    return val;
  }
  if (Array.isArray(val)) {
    return val.filter((item) => item !== undefined).map((item) => stripUndefinedValue(item));
  }
  const proto = Object.getPrototypeOf(val);
  if (proto === Object.prototype || proto === null) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) {
        out[k] = stripUndefinedValue(v);
      }
    }
    return out;
  }
  return val;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  return stripUndefinedValue(obj) as Record<string, unknown>;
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

export async function fetchUsersByIds(ids: string[]): Promise<UserProfile[]> {
  if (typeof window === 'undefined') return [];
  const uniqueIds = Array.from(
    new Set(
      ids
        .map((id) => id.trim())
        .filter((id) => Boolean(id) && id !== 'private-seller' && !id.includes('/'))
    )
  );
  if (uniqueIds.length === 0) return [];
  const results: UserProfile[] = [];
  for (let i = 0; i < uniqueIds.length; i += 30) {
    const chunk = uniqueIds.slice(i, i + 30);
    try {
      const res = await fetch(`/api/users/public?ids=${encodeURIComponent(chunk.join(','))}`);
      if (!res.ok) continue;
      const data = (await res.json()) as { users?: UserProfile[] };
      if (Array.isArray(data.users)) {
        results.push(...data.users);
      }
    } catch {
      // ignore transient network errors
    }
  }
  return results;
}

export async function fetchFirestoreUsers(): Promise<UserProfile[]> {
  return [];
}

export async function upsertUserProfile(profile: UserProfile): Promise<void> {
  if (!db) return;
  await setDoc(doc(db, 'users', profile.id), stripUndefined(profile as unknown as Record<string, unknown>), {
    merge: true,
  });
}

export async function fetchListingStatsViews(listingId: string): Promise<number> {
  if (!db || !listingId) return 0;
  try {
    const snap = await getDoc(doc(db, 'listing_stats', listingId));
    if (!snap.exists()) return 0;
    const views = snap.data()?.views_count;
    return typeof views === 'number' && Number.isFinite(views) ? views : 0;
  } catch {
    return 0;
  }
}

export async function mergeListingStats(items: Listing[]): Promise<Listing[]> {
  if (!db || items.length === 0) return items;
  try {
    const statsList = await Promise.all(items.map((item) => fetchListingStatsViews(item.id)));
    return items.map((item, idx) => {
      const extraViews = statsList[idx] || 0;
      if (extraViews <= 0) return item;
      return {
        ...item,
        views_count: (typeof item.views_count === 'number' ? item.views_count : 0) + extraViews,
      };
    });
  } catch {
    return items;
  }
}

export async function fetchUserListings(uid: string): Promise<Listing[]> {
  if (!db || !uid) return [];
  try {
    const ownQuery = query(
      collection(db, 'listings'),
      where('user_id', '==', uid),
      orderBy('created_at', 'desc'),
      limit(100)
    );
    const ownSnap = await getDocs(ownQuery);
    const items = ownSnap.docs.map((d) => d.data() as Listing);
    return mergeListingStats(items);
  } catch {
    try {
      const fallbackSnap = await getDocs(
        query(collection(db, 'listings'), where('user_id', '==', uid), limit(100))
      );
      const items = fallbackSnap.docs
        .map((d) => d.data() as Listing)
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      return mergeListingStats(items);
    } catch {
      return [];
    }
  }
}

export async function fetchFirestoreListings(currentUid?: string): Promise<Listing[]> {
  if (!db) return [];
  const publicQuery = query(
    collection(db, 'listings'),
    where('status', 'in', ['active', 'sold', 'expired', 'paused']),
    orderBy('created_at', 'desc'),
    limit(150)
  );
  const publicSnap = await getDocs(publicQuery);
  const items = publicSnap.docs
    .map((d) => d.data() as Listing)
    .filter((item) => isListingPubliclyVisible(item, { allowInactive: true }));

  if (currentUid) {
    try {
      const ownItems = await fetchUserListings(currentUid);
      const map = new Map<string, Listing>();
      for (const item of items) map.set(item.id, item);
      for (const ownItem of ownItems) map.set(ownItem.id, ownItem);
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
    const [snap, statsViews] = await Promise.all([
      getDoc(doc(db, 'listings', id)),
      fetchListingStatsViews(id),
    ]);
    if (!snap.exists()) return null;
    const listing = snap.data() as Listing;
    if (statsViews > 0) {
      return {
        ...listing,
        views_count: (typeof listing.views_count === 'number' ? listing.views_count : 0) + statsViews,
      };
    }
    return listing;
  } catch {
    return null;
  }
}

type ClientListingAction = 'published' | 'edited' | 'sold' | 'deleted' | 'paused' | 'republished';

let lastListingSignalAt = 0;

function listingSignal(id: string, action: ClientListingAction) {
  lastListingSignalAt = Math.max(Date.now(), lastListingSignalAt + 1);
  return { updatedAt: lastListingSignalAt, latestListingId: id, action };
}

async function commitListingChange(
  id: string,
  action: ClientListingAction,
  addChange: (batch: ReturnType<typeof writeBatch>) => void,
  directWrite: () => Promise<void>,
  skipSignal = false
): Promise<void> {
  if (!db) return;
  if (skipSignal) {
    await directWrite();
    return;
  }
  const batch = writeBatch(db);
  addChange(batch);
  batch.set(doc(db, 'settings', 'listings_meta'), listingSignal(id, action));
  try {
    await batch.commit();
  } catch (err) {
    const code = (err as { code?: string } | null)?.code || '';
    if (code === 'permission-denied' || code === 'firestore/permission-denied') {
      // Preserve the original operation (and its own security rules) if the signal is rejected.
      await directWrite();
      return;
    }
    throw err;
  }
}

export async function createFirestoreListing(listing: Listing): Promise<Listing> {
  if (!db) return listing;
  const database = db;
  const ref = doc(database, 'listings', listing.id);
  const data = stripUndefined(listing as unknown as Record<string, unknown>);

  const createOnce = (includeSignal: boolean) =>
    runTransaction(database, async (tx) => {
      const snap = await tx.get(ref);
      if (snap.exists()) {
        const existing = snap.data() as Listing;
        if (existing.user_id !== listing.user_id) {
          throw new Error('Listing identifier belongs to another user');
        }
        return existing;
      }
      tx.set(ref, data);
      if (includeSignal) {
        tx.set(doc(database, 'settings', 'listings_meta'), listingSignal(listing.id, 'published'));
      }
      return listing;
    });

  try {
    // New listings awaiting moderation become public through publish-check, which sends the signal.
    try {
      return await createOnce(listing.status === 'active');
    } catch (err) {
      const code = (err as { code?: string } | null)?.code || '';
      if (listing.status === 'active' && (code === 'permission-denied' || code === 'firestore/permission-denied')) {
        return await createOnce(false);
      }
      throw err;
    }
  } catch (err) {
    try {
      const snap = await getDocFromServer(ref);
      if (snap.exists()) {
        const existing = snap.data() as Listing;
        if (existing.user_id === listing.user_id) return existing;
      }
    } catch {
      // Preserve the original write error.
    }
    throw err;
  }
}

export async function updateFirestoreListing(
  id: string,
  patch: Partial<Listing>,
  options?: { skipSignal?: boolean; republish?: boolean }
): Promise<void> {
  if (!db) return;
  const ref = doc(db, 'listings', id);
  const data = stripUndefined(patch as unknown as Record<string, unknown>);
  const action: ClientListingAction = options?.republish
    ? 'republished'
    : patch.status === 'sold'
      ? 'sold'
      : patch.status === 'deleted'
        ? 'deleted'
        : patch.status === 'paused'
          ? 'paused'
          : patch.status === 'active'
            ? 'republished'
            : 'edited';
  await commitListingChange(
    id,
    // Soft deletion keeps the document, so use the update signal action.
    action === 'deleted' ? 'edited' : action,
    (batch) => batch.update(ref, data),
    () => updateDoc(ref, data),
    Boolean(options?.skipSignal)
  );
}

export async function deleteFirestoreListing(id: string): Promise<void> {
  if (!db) return;
  const ref = doc(db, 'listings', id);
  await commitListingChange(
    id,
    'deleted',
    (batch) => batch.delete(ref),
    () => deleteDoc(ref)
  );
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
    query(collection(db, 'conversations'), where('buyer_id', '==', uid), limit(50))
  );
  const sellerSnap = await getDocs(
    query(collection(db, 'conversations'), where('seller_id', '==', uid), limit(50))
  );

  const convMap = new Map<string, Conversation>();
  for (const d of [...buyerSnap.docs, ...sellerSnap.docs]) {
    convMap.set(d.id, d.data() as Conversation);
  }

  const conversations = Array.from(convMap.values());
  const messageSnaps = await Promise.all(
    conversations.map((conv) =>
      getDocs(
        query(
          collection(db!, 'conversations', conv.id, 'messages'),
          orderBy('created_at', 'desc'),
          limit(50)
        )
      ).catch(() => null)
    )
  );
  const messages: Message[] = [];
  for (const msgsSnap of messageSnaps) {
    if (!msgsSnap) continue;
    msgsSnap.docs
      .slice()
      .reverse()
      .forEach((m) => messages.push(m.data() as Message));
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

export async function sendSaleCompletedSystemMessage(
  convId: string,
  systemMsg: Message
): Promise<void> {
  if (!db) return;
  await setDoc(
    doc(db, 'conversations', convId, 'messages', systemMsg.id),
    stripUndefined(systemMsg as unknown as Record<string, unknown>)
  );
  await updateDoc(
    doc(db, 'conversations', convId),
    stripUndefined({
      last_message_at: systemMsg.created_at,
      last_message_text: systemMsg.text.slice(0, 140),
      last_message_sender_id: 'system',
      unread_by_buyer: increment(1),
      updated_at: systemMsg.created_at,
    })
  );
}

export async function fetchUserTransactions(uid: string): Promise<Transaction[]> {
  if (!db) return [];
  const sellerSnap = await getDocs(
    query(collection(db, 'transactions'), where('seller_id', '==', uid), limit(100))
  );
  const buyerSnap = await getDocs(
    query(collection(db, 'transactions'), where('buyer_id', '==', uid), limit(100))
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
      where('deleted_by_author_at', '==', null),
      limit(50)
    )
  );
  return snap.docs.map((d) => d.data() as Review);
}

export async function fetchReviewsForUser(uid: string): Promise<Review[]> {
  if (!db || !uid) return [];
  const database = db;
  const map = new Map<string, Review>();

  const [asReviewee, asReviewer] = await Promise.all([
    getDocs(query(collection(database, 'reviews'), where('reviewee_id', '==', uid), limit(50))).catch(
      async () =>
        getDocs(
          query(
            collection(database, 'reviews'),
            where('reviewee_id', '==', uid),
            where('is_published', '==', true),
            where('deleted_by_author_at', '==', null),
            limit(50)
          )
        ).catch(() => null)
    ),
    getDocs(query(collection(database, 'reviews'), where('reviewer_id', '==', uid), limit(50))).catch(
      () => null
    ),
  ]);

  for (const snap of [asReviewee, asReviewer]) {
    if (!snap) continue;
    for (const d of snap.docs) {
      const r = d.data() as Review;
      map.set(r.id || d.id, r);
    }
  }

  return Array.from(map.values())
    .filter((r) => !r.deleted_by_author_at)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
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
    const q = query(
      collection(db, 'promotion_orders'),
      where('user_id', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as PromotionOrder)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  } catch {
    return [];
  }
}
