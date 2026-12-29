import { randomBytes } from 'crypto';
import type { Firestore } from 'firebase-admin/firestore';

export type AdminAuditTargetType =
  | 'listing'
  | 'user'
  | 'report'
  | 'business'
  | 'ad_campaign'
  | 'ad_promo'
  | 'ads_config';

export interface AdminAuditLogEntry {
  actor?: string;
  action: string;
  targetType: AdminAuditTargetType;
  targetId: string;
  reason: string;
  previousState: Record<string, unknown> | string | null;
  newState: Record<string, unknown> | string | null;
  internalNote?: string;
  createdAt?: string;
}

export async function writeAdminAuditLog(
  adminDb: Firestore,
  entry: AdminAuditLogEntry
): Promise<string> {
  const createdAt = entry.createdAt || new Date().toISOString();
  const id = `alog-${Date.now()}-${randomBytes(4).toString('hex')}`;
  const docData: Record<string, unknown> = {
    id,
    actor: entry.actor || 'admin-bot',
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId,
    reason: entry.reason,
    previousState: entry.previousState,
    newState: entry.newState,
    createdAt,
  };
  if (entry.internalNote) {
    docData.internalNote = entry.internalNote;
  }

  await adminDb.collection('admin_audit_logs').doc(id).set(docData);
  return id;
}
