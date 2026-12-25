import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { WebhookEventType } from '@numa/shared';

/**
 * Queues an event for subscribed webhook endpoints.
 *
 * With an `applicationId`, only that app's endpoints receive it. Otherwise the event goes to apps
 * holding an active API key permitted to use `data.sender_id`. This matches the REST API, where a
 * key with no assigned senders has no access.
 */
export async function dispatchWebhookEvent(
  db: SupabaseClient,
  applicationId: string | null,
  eventType: WebhookEventType,
  data: Record<string, unknown> & { sender_id: string },
): Promise<void> {
  const { data: subscribed, error } = await db
    .from('webhook_endpoints')
    .select('id, application_id')
    .eq('enabled', true)
    .contains('subscribed_events', [eventType]);
  if (error) {
    console.error('[WebhookFanout] Endpoint lookup failed:', error.message);
    return;
  }
  if (!subscribed || subscribed.length === 0) return;

  let allowedApps: Set<string>;
  if (applicationId) {
    allowedApps = new Set([applicationId]);
  } else {
    const { data: keys, error: keysError } = await db
      .from('api_keys')
      .select('application_id')
      .is('revoked_at', null)
      .contains('permissions', { sender_ids: [data.sender_id] });
    if (keysError) {
      console.error('[WebhookFanout] API key lookup failed:', keysError.message);
      return;
    }
    allowedApps = new Set((keys ?? []).map((k) => k.application_id as string));
    if (!subscribed.some((ep) => allowedApps.has(ep.application_id))) {
      console.warn(
        `[WebhookFanout] ${eventType} not delivered: no subscribed webhook belongs to an app with an active API key for sender ${data.sender_id}.`,
      );
    }
  }

  const endpoints = subscribed.filter((ep) => allowedApps.has(ep.application_id));
  if (endpoints.length === 0) return;

  const eventId = randomUUID();
  const payload = {
    event: eventType,
    event_id: eventId,
    created_at: new Date().toISOString(),
    data,
  };

  for (const ep of endpoints) {
    await db.rpc('enqueue_webhook_delivery', {
      p_endpoint_id: ep.id,
      p_event_id: eventId,
      p_event_type: eventType,
      p_payload: payload,
    });
  }
}
