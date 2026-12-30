import { revalidatePublicListings } from '@/lib/revalidate-listings';
import { touchListingsMeta } from '@/lib/listings-meta-server';
import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { writeAdminAuditLog } from '@/lib/admin-audit';
import { getConfiguredAdminEmails } from '@/lib/admin-auth';
import { verifyAdminBotRequest } from '@/lib/admin-bot-auth';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

type BotUserAction = 'warn' | 'suspend' | 'ban' | 'unban';

export async function POST(
  req: Request,
  context: { params: Promise<{ uid: string }> }
) {
  const authResult = verifyAdminBotRequest(req);
  if (!authResult.ok) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  const adminAuth = getAdminAuth();
  const adminDb = getAdminDb();
  if (!adminAuth || !adminDb) {
    return NextResponse.json({ error: 'Firebase Admin unavailable.' }, { status: 500 });
  }

  const { uid } = await context.params;
  const targetUid = (uid || '').trim();
  if (!targetUid) {
    return NextResponse.json({ error: 'Missing uid.' }, { status: 400 });
  }

  let body: {
    action?: BotUserAction;
    reason?: string;
    days?: number;
    hideAllListings?: boolean;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const action = body.action;
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  if (action !== 'warn' && action !== 'suspend' && action !== 'ban' && action !== 'unban') {
    return NextResponse.json({ error: 'Invalid action.' }, { status: 400 });
  }
  if (!reason) {
    return NextResponse.json({ error: 'Reason is required.' }, { status: 400 });
  }

  const userRef = adminDb.collection('users').doc(targetUid);
  const [userSnap, authUser] = await Promise.all([
    userRef.get(),
    adminAuth.getUser(targetUid).catch(() => null),
  ]);

  if (!userSnap.exists && !authUser) {
    return NextResponse.json({ error: 'User not found.' }, { status: 404 });
  }

  const prevData = (userSnap.exists ? userSnap.data() : {}) as Record<string, unknown>;
  const targetEmail = String(prevData.email || authUser?.email || '')
    .trim()
    .toLowerCase();
  const adminEmails = getConfiguredAdminEmails();

  if (
    (action === 'suspend' || action === 'ban') &&
    (prevData.role === 'admin' || (targetEmail && adminEmails.includes(targetEmail)))
  ) {
    return NextResponse.json(
      { error: 'Cannot suspend or ban an admin account.' },
      { status: 403 }
    );
  }

  const nowIso = new Date().toISOString();
  const previousState = {
    banned: Boolean(prevData.banned),
    chatSuspended: Boolean(prevData.chatSuspended),
    suspendedUntil: prevData.suspendedUntil || null,
    warningCount: Number(prevData.warningCount || 0),
  };

  let newState: Record<string, unknown> = {};
  let hiddenListingsCount = 0;

  if (action === 'warn') {
    const nextWarningCount = Number(prevData.warningCount || 0) + 1;
    await userRef.set(
      {
        lastWarningReason: reason,
        lastWarningAt: nowIso,
        warningCount: FieldValue.increment(1),
      },
      { merge: true }
    );
    newState = {
      ...previousState,
      warningCount: nextWarningCount,
      lastWarningReason: reason,
    };
  } else if (action === 'suspend' || action === 'ban') {
    const days =
      action === 'suspend' && body.days !== undefined ? Number(body.days) : undefined;
    if (
      action === 'suspend' &&
      days !== undefined &&
      (!Number.isInteger(days) || days < 1 || days > 365)
    ) {
      return NextResponse.json(
        { error: 'days must be an integer between 1 and 365.' },
        { status: 400 }
      );
    }

    const suspendedUntil =
      action === 'suspend' && days
        ? new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
        : null;

    await userRef.set(
      {
        banned: true,
        chatSuspended: true,
        ...(action === 'ban' ? { bannedAt: nowIso } : {}),
        suspendedAt: nowIso,
        suspendedUntil,
        suspendedDays: days ?? null,
        suspendedReason: reason,
      },
      { merge: true }
    );

    await Promise.all([
      adminAuth.updateUser(targetUid, { disabled: true }).catch(() => {}),
      adminAuth.revokeRefreshTokens(targetUid).catch(() => {}),
    ]);

    if (body.hideAllListings !== false) {
      const activeListingsSnap = await adminDb
        .collection('listings')
        .where('user_id', '==', targetUid)
        .where('status', '==', 'active')
        .get();

      if (!activeListingsSnap.empty) {
        const batch = adminDb.batch();
        activeListingsSnap.docs.forEach((d) => {
          batch.update(d.ref, {
            status: 'suspended',
            moderationReason: reason,
            moderationNote: reason,
            moderatedAt: nowIso,
            moderatedBy: 'admin-bot',
            updated_at: nowIso,
          });
          hiddenListingsCount += 1;
        });
        await batch.commit();
        await touchListingsMeta(null, 'hidden');
        revalidatePublicListings();
      }
    }

    newState = {
      banned: true,
      chatSuspended: true,
      suspendedUntil,
      suspendedDays: days ?? null,
      hiddenListingsCount,
    };
  } else {
    // action === 'unban'
    await userRef.set(
      {
        banned: false,
        chatSuspended: false,
        bannedAt: null,
        suspendedAt: null,
        suspendedUntil: null,
        suspendedDays: null,
        suspendedReason: '',
        spamStrikes: 0,
      },
      { merge: true }
    );
    await adminAuth.updateUser(targetUid, { disabled: false }).catch(() => {});
    newState = {
      banned: false,
      chatSuspended: false,
      suspendedUntil: null,
    };
  }

  const auditLogId = await writeAdminAuditLog(adminDb, {
    actor: 'admin-bot',
    action: `user.${action}`,
    targetType: 'user',
    targetId: targetUid,
    reason,
    previousState,
    newState,
    createdAt: nowIso,
  });

  return NextResponse.json({
    ok: true,
    uid: targetUid,
    action,
    hiddenListingsCount,
    auditLogId,
  });
}
