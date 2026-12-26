import { randomBytes } from 'crypto';
import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import {
  ANTI_SPAM_LIMITS,
  analyzeChatMessage,
  computeCopyPasteHash,
} from '@/lib/anti-spam';
import {
  CHAT_PHONE_SHARED_WARNING_TEXT,
  containsPhoneNumber,
  PROFANITY_WARNING_TEXT,
  sanitizeProfanity,
} from '@/lib/content-safety';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { notifyUser } from '@/lib/notifications';
import type { Conversation, Listing, Message, SpamIncident, UserProfile } from '@/lib/types';

interface ChatHashEntry {
  hash: string;
  recipientId: string;
  ts: number;
}

interface ChatActivityDoc {
  messageTimestamps?: number[];
  newConversationTimestamps?: number[];
  recentHashes?: ChatHashEntry[];
  updatedAt?: string;
}

function isUserEmailVerified(
  decoded: { email_verified?: boolean; firebase?: { sign_in_provider?: string } },
  userRecord: { emailVerified?: boolean; providerData?: { providerId: string }[] },
  profile: UserProfile | null
): boolean {
  const provider =
    decoded.firebase?.sign_in_provider || userRecord.providerData?.[0]?.providerId || '';
  if (
    provider === 'google.com' ||
    provider === 'facebook.com' ||
    profile?.auth_provider === 'google' ||
    profile?.auth_provider === 'facebook'
  ) {
    return true;
  }
  return Boolean(decoded.email_verified || userRecord.emailVerified || profile?.email_verified);
}

export async function POST(req: Request) {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken) {
    return NextResponse.json({ error: 'Autentificare necesară.' }, { status: 401 });
  }

  const adminAuth = getAdminAuth();
  const adminDb = getAdminDb();
  if (!adminAuth || !adminDb) {
    return NextResponse.json({ error: 'Firebase Admin indisponibil.' }, { status: 500 });
  }

  let uid: string;
  let decodedToken: Awaited<ReturnType<typeof adminAuth.verifyIdToken>>;
  try {
    decodedToken = await adminAuth.verifyIdToken(idToken);
    uid = decodedToken.uid;
  } catch {
    return NextResponse.json({ error: 'Sesiune invalidă sau expirată.' }, { status: 401 });
  }

  let body: {
    conversationId?: string;
    listingId?: string;
    sellerId?: string;
    text?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Payload invalid.' }, { status: 400 });
  }

  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (!text) {
    return NextResponse.json({ error: 'Mesajul nu poate fi gol.' }, { status: 400 });
  }
  if (text.length > 2000) {
    return NextResponse.json(
      { error: 'Mesajul poate avea maxim 2000 de caractere.' },
      { status: 400 }
    );
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  // 1. Load sender profile & Firebase Auth user
  const senderRef = adminDb.collection('users').doc(uid);
  const [senderSnap, senderAuth] = await Promise.all([
    senderRef.get(),
    adminAuth.getUser(uid).catch(() => null),
  ]);
  let senderProfile = senderSnap.exists ? (senderSnap.data() as UserProfile) : null;

  if (
    senderProfile?.suspendedUntil &&
    new Date(senderProfile.suspendedUntil).getTime() <= nowMs
  ) {
    await senderRef
      .set(
        {
          banned: false,
          chatSuspended: false,
          suspendedUntil: null,
          suspendedDays: null,
          suspendedReason: '',
        },
        { merge: true }
      )
      .catch(() => {});
    senderProfile = {
      ...senderProfile,
      banned: false,
      chatSuspended: false,
      suspendedUntil: null,
      suspendedDays: null,
      suspendedReason: '',
    };
  }

  if (senderProfile?.banned === true || senderProfile?.chatSuspended === true || senderAuth?.disabled) {
    return NextResponse.json(
      {
        error: 'Contul tău are trimiterea de mesaje restricționată pentru verificări de securitate.',
        code: 'chat_suspended',
      },
      { status: 403 }
    );
  }

  // 2. Resolve conversation & recipient
  const requestedConvId =
    typeof body.conversationId === 'string' ? body.conversationId.trim() : '';
  let existingConv: Conversation | null = null;
  let targetListing: Listing | null = null;
  let isNewConversation = false;

  if (requestedConvId) {
    const convSnap = await adminDb.collection('conversations').doc(requestedConvId).get();
    if (!convSnap.exists) {
      return NextResponse.json({ error: 'Conversația nu a fost găsită.' }, { status: 404 });
    }
    existingConv = convSnap.data() as Conversation;
    if (existingConv.buyer_id !== uid && existingConv.seller_id !== uid) {
      return NextResponse.json({ error: 'Nu ai acces la această conversație.' }, { status: 403 });
    }
  } else {
    const listingId = typeof body.listingId === 'string' ? body.listingId.trim() : '';
    if (!listingId) {
      return NextResponse.json({ error: 'Anunțul este obligatoriu pentru inițierea conversației.' }, { status: 400 });
    }

    const listingSnap = await adminDb.collection('listings').doc(listingId).get();
    if (!listingSnap.exists) {
      return NextResponse.json({ error: 'Anunțul nu a fost găsit.' }, { status: 404 });
    }
    targetListing = listingSnap.data() as Listing;
    const rawRequestedOtherId =
      typeof body.sellerId === 'string' ? body.sellerId.trim() : '';
    const requestedOtherId =
      rawRequestedOtherId === 'private-seller' ? '' : rawRequestedOtherId;
    const isOwnerMessagingApplicant =
      targetListing.user_id === uid && Boolean(requestedOtherId) && requestedOtherId !== uid;
    const buyerIdToQuery = isOwnerMessagingApplicant ? requestedOtherId : uid;
    const sellerIdToUse = isOwnerMessagingApplicant ? uid : targetListing.user_id;

    if (!sellerIdToUse || (!isOwnerMessagingApplicant && sellerIdToUse === uid)) {
      return NextResponse.json(
        { error: 'Nu îți poți trimite mesaje singur.' },
        { status: 400 }
      );
    }

    // Check if conversation already exists between this buyer/applicant and listing
    const existingSnap = await adminDb
      .collection('conversations')
      .where('listing_id', '==', listingId)
      .where('buyer_id', '==', buyerIdToQuery)
      .limit(1)
      .get();

    if (!existingSnap.empty) {
      existingConv = existingSnap.docs[0].data() as Conversation;
    } else {
      isNewConversation = true;
    }
  }

  // 3. Require verified email to initiate new conversations
  const emailVerified = isUserEmailVerified(
    decodedToken,
    senderAuth || {},
    senderProfile
  );
  if (isNewConversation && !emailVerified) {
    return NextResponse.json(
      {
        error:
          'Pentru siguranța comunității, trebuie să îți confirmi adresa de email înainte de a iniția conversații noi. Poți retrimite emailul de confirmare din Contul meu.',
        code: 'email_unverified',
      },
      { status: 403 }
    );
  }

  const rawOtherId =
    typeof body.sellerId === 'string' ? body.sellerId.trim() : '';
  const requestedOtherId = rawOtherId === 'private-seller' ? '' : rawOtherId;
  const isOwnerInitiating =
    Boolean(targetListing) &&
    targetListing!.user_id === uid &&
    Boolean(requestedOtherId) &&
    requestedOtherId !== uid;

  const recipientId = existingConv
    ? existingConv.seller_id === uid
      ? existingConv.buyer_id
      : existingConv.seller_id
    : isOwnerInitiating
    ? requestedOtherId
    : targetListing!.user_id;

  const listingIdForLog = existingConv?.listing_id || targetListing?.id || null;

  // 4. Check recipient / sender block list
  const recipientSnap = await adminDb.collection('users').doc(recipientId).get();
  const recipientProfile = recipientSnap.exists ? (recipientSnap.data() as UserProfile) : null;

  if (Array.isArray(recipientProfile?.blockedUsers) && recipientProfile.blockedUsers.includes(uid)) {
    return NextResponse.json(
      {
        error: 'Nu poți trimite mesaje acestui utilizator.',
        code: 'blocked_by_recipient',
      },
      { status: 403 }
    );
  }

  if (Array.isArray(senderProfile?.blockedUsers) && senderProfile.blockedUsers.includes(recipientId)) {
    return NextResponse.json(
      {
        error: 'Ai blocat acest utilizator. Deblochează-l din meniul conversației pentru a trimite mesaje.',
        code: 'blocked_by_sender',
      },
      { status: 403 }
    );
  }

  // 5. Deterministic Anti-Scam / Phishing Analysis
  const analysis = analyzeChatMessage(text);
  if (analysis.blocked) {
    const incidentId = `inc-${nowMs}-${randomBytes(4).toString('hex')}`;
    const incident: SpamIncident = {
      id: incidentId,
      userId: uid,
      userName: senderProfile?.name || senderAuth?.displayName || 'Utilizator Zoona',
      userEmail: senderProfile?.email || senderAuth?.email || '',
      reason: analysis.reason || 'Link sau formulare suspectă blocată',
      reasonCode: analysis.reasonCode || 'phishing_link',
      messageSnippet: text.slice(0, 260),
      listingId: listingIdForLog,
      conversationId: existingConv?.id || null,
      status: 'open',
      createdAt: nowIso,
    };

    const nextStrikes = (senderProfile?.spamStrikes || 0) + 1;
    const shouldSuspend = nextStrikes >= ANTI_SPAM_LIMITS.SPAM_STRIKES_SUSPEND_THRESHOLD;

    await Promise.all([
      adminDb.collection('spamIncidents').doc(incidentId).set(incident),
      senderRef.set(
        {
          spamStrikes: nextStrikes,
          ...(shouldSuspend
            ? {
                chatSuspended: true,
                suspendedReason: `Auto-suspendat: ${nextStrikes} tentative de phishing / linkuri blocate`,
                suspendedAt: nowIso,
              }
            : {}),
        },
        { merge: true }
      ),
    ]);

    return NextResponse.json(
      {
        error: shouldSuspend
          ? 'Mesajul a fost blocat și contul tău a fost restricționat automat pentru verificări de securitate (tentative repetate de phishing/linkuri interzise).'
          : 'Mesajul nu a fost trimis: Zoona nu permite linkuri scurtate, linkuri false de curierat/plată sau solicitări ale datelor cardului.',
        code: shouldSuspend ? 'chat_suspended' : 'spam_blocked',
        suspended: shouldSuspend,
      },
      { status: 403 }
    );
  }

  // 6. Rate-limiting anti-bot & Copy-Paste bot detection (rolling 60 min window)
  const activityRef = adminDb.collection('chatActivity').doc(uid);
  const activitySnap = await activityRef.get();
  const activityData = activitySnap.exists ? (activitySnap.data() as ChatActivityDoc) : {};

  const windowCutoff = nowMs - ANTI_SPAM_LIMITS.RATE_WINDOW_MS;
  const recentMsgTs = (activityData.messageTimestamps || []).filter((ts) => ts >= windowCutoff);
  const recentNewConvTs = (activityData.newConversationTimestamps || []).filter(
    (ts) => ts >= windowCutoff
  );
  const recentHashes = (activityData.recentHashes || []).filter((h) => h.ts >= windowCutoff);

  const accountCreatedStr =
    senderProfile?.created_at || senderAuth?.metadata?.creationTime || nowIso;
  const accountAgeMs = Math.max(0, nowMs - new Date(accountCreatedStr).getTime());
  const isNewAccount = accountAgeMs < ANTI_SPAM_LIMITS.NEW_ACCOUNT_AGE_MS;

  const maxConvsPerHour = isNewAccount
    ? ANTI_SPAM_LIMITS.NEW_ACCOUNT_MAX_CONVS_PER_HOUR
    : ANTI_SPAM_LIMITS.OLD_ACCOUNT_MAX_CONVS_PER_HOUR;

  if (isNewConversation && recentNewConvTs.length >= maxConvsPerHour) {
    return NextResponse.json(
      {
        error: `Ai atins limita de ${maxConvsPerHour} conversații noi pe oră. Încearcă din nou puțin mai târziu.`,
        code: 'rate_limit_conversations',
      },
      { status: 429 }
    );
  }

  if (isNewAccount && recentMsgTs.length >= ANTI_SPAM_LIMITS.NEW_ACCOUNT_MAX_MSGS_PER_HOUR) {
    return NextResponse.json(
      {
        error: `Conturile noi pot trimite maxim ${ANTI_SPAM_LIMITS.NEW_ACCOUNT_MAX_MSGS_PER_HOUR} mesaje pe oră. Încearcă din nou peste câteva minute.`,
        code: 'rate_limit_messages',
      },
      { status: 429 }
    );
  }

  const copyHash = computeCopyPasteHash(text);
  if (copyHash) {
    const distinctRecipients = new Set<string>(
      recentHashes.filter((h) => h.hash === copyHash).map((h) => h.recipientId)
    );
    distinctRecipients.add(recipientId);

    if (distinctRecipients.size >= ANTI_SPAM_LIMITS.COPY_PASTE_DISTINCT_SELLERS_THRESHOLD) {
      const incidentId = `inc-${nowMs}-${randomBytes(4).toString('hex')}`;
      const incident: SpamIncident = {
        id: incidentId,
        userId: uid,
        userName: senderProfile?.name || senderAuth?.displayName || 'Utilizator Zoona',
        userEmail: senderProfile?.email || senderAuth?.email || '',
        reason: 'copy_paste_bot',
        reasonCode: 'copy_paste_bot',
        messageSnippet: text.slice(0, 260),
        listingId: listingIdForLog,
        conversationId: existingConv?.id || null,
        status: 'open',
        createdAt: nowIso,
      };

      await Promise.all([
        adminDb.collection('spamIncidents').doc(incidentId).set(incident),
        senderRef.set(
          {
            chatSuspended: true,
            suspendedReason: 'Auto-suspendat: bot copy-paste (același mesaj la ≥ 3 vânzători în 60 min)',
            suspendedAt: nowIso,
            spamStrikes: (senderProfile?.spamStrikes || 0) + 1,
          },
          { merge: true }
        ),
      ]);

      return NextResponse.json(
        {
          error: 'Contul tău are trimiterea de mesaje restricționată pentru verificări de securitate.',
          code: 'copy_paste_bot',
          suspended: true,
        },
        { status: 403 }
      );
    }
  }

  // 7. Sanitize profanity & check for phone numbers, then persist conversation & message
  const profanityRes = sanitizeProfanity(text);
  const sanitizedText = profanityRes.sanitized;
  const hasPhoneInText = containsPhoneNumber(sanitizedText);

  const convId = existingConv?.id || `conv-${nowMs}-${randomBytes(3).toString('hex')}`;
  const msgId = `msg-${nowMs}-${randomBytes(3).toString('hex')}`;
  const newMsg: Message = {
    id: msgId,
    conversation_id: convId,
    sender_id: uid,
    text: sanitizedText,
    created_at: nowIso,
    read: true,
    ...(analysis.safetyWarning ? { safetyWarning: true } : {}),
  };

  let savedConv: Conversation;
  let systemMsg: Message | null = null;

  const profileName = (profile: UserProfile | null, authName?: string | null): string => {
    const business =
      profile?.accountType === 'business' ? profile.businessProfile?.companyName?.trim() : '';
    for (const candidate of [business, profile?.name, authName]) {
      if (typeof candidate === 'string' && candidate.trim() && candidate.trim() !== 'Utilizator Zoona') {
        return candidate.trim();
      }
    }
    return '';
  };
  const senderChatName = profileName(senderProfile, senderAuth?.displayName);
  let recipientChatName = profileName(recipientProfile);
  if (!recipientChatName) {
    const recipientAuth = await adminAuth.getUser(recipientId).catch(() => null);
    recipientChatName = profileName(null, recipientAuth?.displayName);
  }
  const buildParticipantNames = (
    buyerId: string,
    sellerId: string,
    revealed: boolean,
    previous?: Record<string, string>
  ): Record<string, string> => {
    const names: Record<string, string> = { ...(previous || {}) };
    for (const [id, name] of [
      [uid, senderChatName],
      [recipientId, recipientChatName],
    ]) {
      if ((id === buyerId || id === sellerId) && name) names[id] = name;
    }
    if (!revealed) delete names[sellerId];
    return names;
  };
  let phoneWarningSystemMessage: Message | null = null;
  let alreadyHasRecentPhoneWarning = false;
  const convRef = adminDb.collection('conversations').doc(convId);

  if (isNewConversation) {
    const buyerId = isOwnerInitiating ? recipientId : uid;
    const sellerId = isOwnerInitiating ? uid : recipientId;
    const isSenderBuyer = uid === buyerId;

    savedConv = {
      id: convId,
      listing_id: targetListing!.id,
      buyer_id: buyerId,
      seller_id: sellerId,
      sellerProfileRevealed: isOwnerInitiating
        ? true
        : targetListing?.hideSellerProfile
        ? false
        : true,
      participant_names: buildParticipantNames(
        buyerId,
        sellerId,
        isOwnerInitiating || !targetListing?.hideSellerProfile
      ),
      updated_at: nowIso,
      last_message_at: nowIso,
      last_message_text: sanitizedText.slice(0, 140),
      last_message_sender_id: uid,
      unread_count: 1,
      unread_by_seller: isSenderBuyer ? 1 : 0,
      unread_by_buyer: isSenderBuyer ? 0 : 1,
    };
    await convRef.set(savedConv);
    await convRef.collection('messages').doc(msgId).set(newMsg);
  } else {
    const shouldReveal =
      existingConv!.seller_id === uid && existingConv!.sellerProfileRevealed === false;
    const isSenderBuyer = existingConv!.buyer_id === uid;
    const participantNames = buildParticipantNames(
      existingConv!.buyer_id,
      existingConv!.seller_id,
      existingConv!.sellerProfileRevealed !== false || shouldReveal,
      existingConv!.participant_names
    );

    savedConv = {
      ...existingConv!,
      participant_names: participantNames,
      updated_at: nowIso,
      last_message_at: nowIso,
      last_message_text: sanitizedText.slice(0, 140),
      last_message_sender_id: uid,
      unread_count: 0,
      unread_by_seller: isSenderBuyer ? (existingConv!.unread_by_seller ?? 0) + 1 : 0,
      unread_by_buyer: isSenderBuyer ? 0 : (existingConv!.unread_by_buyer ?? 0) + 1,
      ...(shouldReveal ? { sellerProfileRevealed: true } : {}),
    };

    // Calculate real response time if uid is replying to recipientId's message(s)
    let responseDeltaMinutes: number | null = null;
    try {
      const recentSnap = await convRef
        .collection('messages')
        .orderBy('created_at', 'desc')
        .limit(20)
        .get();

      const recentTen = recentSnap.docs.slice(0, 10);
      for (const mDoc of recentTen) {
        const m = mDoc.data() as Message;
        if (m.sender_id === 'system' && m.text === CHAT_PHONE_SHARED_WARNING_TEXT) {
          alreadyHasRecentPhoneWarning = true;
          break;
        }
      }

      let burstStartMs: number | null = null;
      for (const mDoc of recentSnap.docs) {
        const m = mDoc.data() as Message;
        if (m.sender_id === 'system') continue;
        if (m.sender_id === uid) {
          // Stopped at uid's own previous message; if we haven't seen recipientId yet, this is a follow-up, not a reply
          break;
        }
        if (m.sender_id === recipientId) {
          const ts = new Date(m.created_at).getTime();
          if (Number.isFinite(ts)) {
            burstStartMs = ts;
          }
        }
      }

      if (burstStartMs !== null && nowMs >= burstStartMs) {
        const rawMinutes = Math.round((nowMs - burstStartMs) / 60000);
        // Ignore stale replies older than 7 days to avoid skewing normal responsiveness, minimum 1 min
        if (rawMinutes <= 7 * 24 * 60) {
          responseDeltaMinutes = Math.max(1, rawMinutes);
        }
      }
    } catch {
      // Non-blocking
    }

    await convRef.collection('messages').doc(msgId).set(newMsg);
    await convRef.update({
      participant_names: participantNames,
      updated_at: nowIso,
      last_message_at: nowIso,
      last_message_text: sanitizedText.slice(0, 140),
      last_message_sender_id: uid,
      unread_count: 0,
      ...(isSenderBuyer
        ? { unread_by_seller: FieldValue.increment(1), unread_by_buyer: 0 }
        : { unread_by_buyer: FieldValue.increment(1), unread_by_seller: 0 }),
      ...(shouldReveal ? { sellerProfileRevealed: true } : {}),
    });

    if (responseDeltaMinutes !== null) {
      const prevCount = Number(senderProfile?.response_sample_count ?? 0);
      const prevAvg = Number(senderProfile?.avg_response_minutes ?? 0);
      const nextCount = prevCount > 0 ? prevCount + 1 : 1;
      const windowWeight = prevCount > 0 && prevAvg > 0 ? Math.min(prevCount, 20) : 0;
      const nextAvg =
        windowWeight > 0
          ? Math.max(
              1,
              Math.round((prevAvg * windowWeight + responseDeltaMinutes) / (windowWeight + 1))
            )
          : responseDeltaMinutes;

      await adminDb
        .collection('users')
        .doc(uid)
        .update({
          avg_response_minutes: nextAvg,
          response_sample_count: nextCount,
        })
        .catch(() => {});
    }

    if (shouldReveal) {
      const sysIso = new Date(nowMs + 1).toISOString();
      systemMsg = {
        id: `msg-sys-${nowMs + 1}`,
        conversation_id: convId,
        sender_id: 'system',
        text: 'Profilul vânzătorului este acum vizibil în această conversație.',
        created_at: sysIso,
        read: true,
      };
      await convRef.collection('messages').doc(systemMsg.id).set(systemMsg);
      await convRef.update({ last_message_at: sysIso, updated_at: sysIso });
      savedConv.last_message_at = sysIso;
    }
  }

  if (hasPhoneInText && !alreadyHasRecentPhoneWarning) {
    const phoneWarnIso = new Date(nowMs + 2).toISOString();
    phoneWarningSystemMessage = {
      id: `msg-sys-phone-${nowMs + 2}`,
      conversation_id: convId,
      sender_id: 'system',
      text: CHAT_PHONE_SHARED_WARNING_TEXT,
      created_at: phoneWarnIso,
      read: true,
    };
    await convRef.collection('messages').doc(phoneWarningSystemMessage.id).set(phoneWarningSystemMessage);
    await convRef.update({ last_message_at: phoneWarnIso, updated_at: phoneWarnIso });
    savedConv.last_message_at = phoneWarnIso;
  }

  // 8. Update chatActivity rolling counters
  const updatedHashes = copyHash
    ? [...recentHashes, { hash: copyHash, recipientId, ts: nowMs }].slice(-120)
    : recentHashes;

  await activityRef
    .set({
      messageTimestamps: [...recentMsgTs, nowMs].slice(-200),
      newConversationTimestamps: isNewConversation
        ? [...recentNewConvTs, nowMs].slice(-100)
        : recentNewConvTs,
      recentHashes: updatedHashes,
      updatedAt: nowIso,
    })
    .catch(() => {});

  // 9. Trigger Push + Email notification to recipient (awaited with 6s safety timeout for Cloud Run)
  if (recipientId && recipientId !== uid) {
    const senderDisplay =
      savedConv.seller_id === uid && savedConv.sellerProfileRevealed === false
        ? 'Vânzător privat'
        : senderProfile?.name || senderAuth?.displayName || 'Un utilizator Zoona';

    try {
      const notifyPromise = notifyUser(recipientId, {
        category: 'chat',
        title: `Mesaj nou de la ${senderDisplay}`,
        body: sanitizedText.slice(0, 120),
        url: `/mesaje?conv=${encodeURIComponent(convId)}`,
        tag: `chat-${convId}`,
        conversationId: convId,
        emailSubject: `Mesaj nou pe Zoona de la ${senderDisplay}`,
        ctaLabel: 'Răspunde în chat',
      });
      const timeoutPromise = new Promise<'timeout'>((resolve) =>
        setTimeout(() => resolve('timeout'), 6000)
      );
      const notifyRes = await Promise.race([notifyPromise, timeoutPromise]);
      if (notifyRes === 'timeout') {
        console.warn('[chat/send] notifyUser timed out after 6000ms', {
          convId,
          recipientId,
        });
      } else if (notifyRes.pushTotal > 0 && notifyRes.pushSent === 0) {
        console.warn('[chat/send] pushSent === 0 despite subscriptions', {
          convId,
          recipientId,
          pushTotal: notifyRes.pushTotal,
          pushRemoved: notifyRes.pushRemoved,
          pushSkippedReason: notifyRes.pushSkippedReason,
        });
      }
    } catch (notifyErr) {
      console.warn('[chat/send] notifyUser failed:', notifyErr);
    }
  }

  return NextResponse.json({
    ok: true,
    conversation: savedConv,
    message: newMsg,
    systemMessage: systemMsg,
    phoneWarningSystemMessage,
    safetyWarning: analysis.safetyWarning,
    profanityWarning: profanityRes.hadProfanity ? PROFANITY_WARNING_TEXT : undefined,
  });
}
