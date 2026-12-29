import { createHmac } from 'crypto';

export type AdminBotWebhookEvent =
  | 'listing.created'
  | 'listing.updated'
  | 'listing.pending_review'
  | 'report.created'
  | 'business.verification_requested';

export interface AdminBotWebhookPayload {
  event: AdminBotWebhookEvent;
  id: string;
  listingId?: string;
  userId?: string;
  timestamp: string;
  // Optional context fields (additive; existing consumers can ignore them).
  status?: string;
  title?: string;
  sellerId?: string;
  moderationReasons?: string[];
  moderationNote?: string;
  source?: string;
  uid?: string;
  email?: string;
  companyName?: string;
  cui?: string;
  phone?: string;
  verificationStatus?: string;
  previousVerificationStatus?: string | null;
}

export function emitAdminBotWebhook(payload: AdminBotWebhookPayload): void {
  const url = (process.env.ZOONA_ADMIN_BOT_WEBHOOK_URL || '').trim();
  if (!url) return;

  const body = JSON.stringify(payload);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  const secret = (process.env.ZOONA_ADMIN_BOT_WEBHOOK_SECRET || '').trim();
  if (secret) {
    const signature = createHmac('sha256', secret).update(body).digest('hex');
    headers['X-Zoona-Signature'] = `sha256=${signature}`;
    headers['X-Hub-Signature-256'] = `sha256=${signature}`;
  }

  void fetch(url, {
    method: 'POST',
    headers,
    body,
    signal: AbortSignal.timeout(5000),
  }).catch((err) => {
    console.warn('[admin-bot-webhook] Delivery failed:', err);
  });
}
