import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { WebhookEventType } from '@numa/shared';

export async function dispatchWebhookEvent(
  db: SupabaseClient,
  applicationId: string | null,
  eventType: WebhookEventType,
  data: Record<string, unknown>,
): Promise<void> {
  let query = db
    .from('webhook_endpoints')
    .select('id')
    .eq('enabled', true)
    .contains('subscribed_events', [eventType]);

  if (applicationId) {
    query = query.eq('application_id', applicationId);
  }

  const { data: endpoints, error } = await query;
  if (error || !endpoints || endpoints.length === 0) return;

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
