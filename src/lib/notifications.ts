import { sendNotification, setVapidDetails } from 'web-push';
import {
  sendSavedSearchMatchesEmail,
  sendZoonaEmail,
  type SavedSearchEmailListing,
} from './email';
import { getAdminDb } from './firebase-admin';
import { resolveNotificationPreferences } from './notification-defaults';
import type { NotificationCategory, PushSubscriptionRecord, UserProfile } from './types';

export interface NotifyUserPayload {
  category: NotificationCategory;
  title: string;
  body: string;
  url: string;
  tag?: string;
  emailSubject?: string;
  emailHeading?: string;
  emailBody?: string;
  ctaLabel?: string;
  conversationId?: string;
  bypassThrottle?: boolean;
  channelOverride?: { push?: boolean; email?: boolean };
  savedSearchEmail?: {
    listings: SavedSearchEmailListing[];
    totalCount?: number;
    searchLabel?: string;
  };
}

export interface NotifyUserResult {
  pushSent: number;
  pushTotal: number;
  pushRemoved: number;
  pushSkippedReason?: string;
  emailSent: boolean;
  emailSkippedReason?: string;
}

const CHAT_EMAIL_THROTTLE_MS = 15 * 60 * 1000;

export function isVapidConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() &&
      process.env.VAPID_PRIVATE_KEY?.trim()
  );
}

function configureWebPush(): boolean {
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const priv = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!pub || !priv) return false;
  const subject = process.env.VAPID_SUBJECT?.trim() || 'mailto:contact@pixel-webapp.ro';
  setVapidDetails(subject, pub, priv);
  return true;
}

export async function notifyUser(
  uid: string,
  payload: NotifyUserPayload
): Promise<NotifyUserResult> {
  const result: NotifyUserResult = {
    pushSent: 0,
    pushTotal: 0,
    pushRemoved: 0,
    emailSent: false,
  };

  const adminDb = getAdminDb();
  if (!adminDb) {
    result.pushSkippedReason = 'Firebase Admin indisponibil';
    result.emailSkippedReason = 'Firebase Admin indisponibil';
    return result;
  }

  try {
    const userRef = adminDb.collection('users').doc(uid);
    const userSnap = await userRef.get();
    const user = userSnap.exists ? (userSnap.data() as UserProfile) : null;

    if (!user || user.notificationsMuted) {
      result.pushSkippedReason = user ? 'Notificări oprite global' : 'Utilizator negăsit';
      result.emailSkippedReason = result.pushSkippedReason;
      return result;
    }

    // 0. Persist in-app notification for bell center regardless of push/email channel prefs
    await userRef
      .collection('notifications')
      .add({
        user_id: uid,
        category: payload.category,
        title: payload.title,
        body: payload.body,
        href: payload.url || '/',
        read: false,
        created_at: new Date().toISOString(),
      })
      .catch(() => {});

    const prefs = resolveNotificationPreferences(user.notificationPreferences);
    const catPref = prefs[payload.category];
    const shouldPush =
      payload.channelOverride?.push !== undefined ? payload.channelOverride.push : catPref.push;
    const shouldEmail =
      payload.channelOverride?.email !== undefined
        ? payload.channelOverride.email
        : user.emailNotificationsEnabled !== false && catPref.email;

    // 1. Web Push
    if (shouldPush) {
      if (!configureWebPush()) {
        result.pushSkippedReason = 'Cheile VAPID nu sunt configurate';
      } else {
        const subsSnap = await userRef.collection('pushSubscriptions').get();
        result.pushTotal = subsSnap.size;
        const pushPayload = JSON.stringify({
          title: payload.title,
          body: payload.body,
          url: payload.url,
          tag: payload.tag || `zoona-${payload.category}`,
          icon: '/icons/icon-192.png',
        });

        await Promise.all(
          subsSnap.docs.map(async (subDoc) => {
            const sub = subDoc.data() as PushSubscriptionRecord;
            if (!sub.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) return;
            try {
              await sendNotification(
                {
                  endpoint: sub.endpoint,
                  keys: {
                    p256dh: sub.keys.p256dh,
                    auth: sub.keys.auth,
                  },
                },
                pushPayload
              );
              result.pushSent += 1;
              await subDoc.ref
                .update({ lastUsedAt: new Date().toISOString() })
                .catch(() => {});
            } catch (err: unknown) {
              const statusCode =
                typeof err === 'object' && err !== null && 'statusCode' in err
                  ? Number((err as { statusCode: unknown }).statusCode)
                  : 0;
              const message = err instanceof Error ? err.message : String(err);
              console.warn('[notifications] web-push failed:', { statusCode, message });
              if (statusCode === 404 || statusCode === 410) {
                await subDoc.ref.delete().catch(() => {});
                result.pushRemoved += 1;
              }
            }
          })
        );
      }
    } else {
      result.pushSkippedReason = 'Dezactivat pentru această categorie';
    }

    // 2. Email (Resend)
    const emailEnabled = shouldEmail;
    const targetEmail = (user.notificationEmail || user.email || '').trim();
    if (!emailEnabled) {
      result.emailSkippedReason = 'Notificările pe email sunt dezactivate';
    } else if (!targetEmail) {
      result.emailSkippedReason = 'Utilizatorul nu are adresă de email setată';
    } else {
      let throttled = false;
      if (
        payload.category === 'chat' &&
        payload.conversationId &&
        !payload.bypassThrottle
      ) {
        const throttleRef = userRef
          .collection('notificationThrottles')
          .doc(`chat_${payload.conversationId}`);
        const throttleSnap = await throttleRef.get();
        if (throttleSnap.exists) {
          const lastAt = throttleSnap.data()?.lastSentAt as string | undefined;
          if (lastAt && Date.now() - new Date(lastAt).getTime() < CHAT_EMAIL_THROTTLE_MS) {
            throttled = true;
            result.emailSkippedReason = 'Throttle anti-spam chat (15 min)';
          }
        }
        if (!throttled) {
          await throttleRef
            .set({ lastSentAt: new Date().toISOString() })
            .catch(() => {});
        }
      }

      if (!throttled) {
        const emailRes =
          payload.savedSearchEmail && payload.savedSearchEmail.listings.length > 0
            ? await sendSavedSearchMatchesEmail({
                to: targetEmail,
                uid,
                listings: payload.savedSearchEmail.listings,
                totalCount: payload.savedSearchEmail.totalCount,
                searchLabel: payload.savedSearchEmail.searchLabel,
                subject: payload.emailSubject,
              })
            : await sendZoonaEmail({
                to: targetEmail,
                subject: payload.emailSubject || payload.title,
                heading: payload.emailHeading || payload.title,
                body: payload.emailBody || payload.body,
                ctaLabel: payload.ctaLabel || 'Deschide pe Zoona',
                ctaPath: payload.url,
                uid,
                category: payload.category,
              });
        result.emailSent = emailRes.sent;
        if (!emailRes.sent) {
          result.emailSkippedReason = emailRes.reason || 'Netrimis';
        }
      }
    }
  } catch (err) {
    console.warn('[Zoona Notify] Non-blocking notification error:', err);
  }

  return result;
}
