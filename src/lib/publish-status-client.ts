import { auth } from './firebase';

export type PublishStatus =
  | { state: 'exists'; listing: { id: string; slug: string; status: string } }
  | { state: 'missing' }
  | { state: 'unknown' };

export async function checkPublishStatus(listingId: string, attempts = 2): Promise<PublishStatus> {
  for (let i = 0; i < attempts; i++) {
    try {
      const token = await auth?.currentUser?.getIdToken();
      if (!token) throw new Error('No authenticated user');
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const res = await fetch('/api/listings/publish-status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
          body: JSON.stringify({ listingId }),
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!res.ok) throw new Error('Status check failed');
        const data = await res.json();
        if (data.exists === true && data.listing?.id === listingId) {
          return { state: 'exists', listing: data.listing };
        }
        if (data.exists === false) {
          if (i === attempts - 1) return { state: 'missing' };
        } else {
          throw new Error('Invalid status response');
        }
      } finally {
        clearTimeout(timer);
      }
    } catch (error) {
      console.warn('Could not verify listing publication:', error);
    }
    if (i < attempts - 1) await new Promise((resolve) => setTimeout(resolve, 700));
  }
  return { state: 'unknown' };
}
