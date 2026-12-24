import type { ItemShareInput, SessionUser } from '../types';
import { endpoint, request, requireSessionUser } from './apiClient';

/** Retries of one share must reuse its key so the API returns the first delivery. */
export async function shareItem(
  { itemId, recipientUserId, note }: ItemShareInput,
  idempotencyKey: string,
  user: SessionUser | null,
): Promise<void> {
  requireSessionUser(user);
  await request(endpoint('shares'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify({
      item_id: itemId,
      recipient_user_id: recipientUserId,
      ...(note ? { note } : {}),
    }),
  });
}
