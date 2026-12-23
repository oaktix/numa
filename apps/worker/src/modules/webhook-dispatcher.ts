import type { SupabaseClient } from '@supabase/supabase-js';
import {
  decryptString,
  deleteQueueMessage,
  readQueue,
  signWebhookPayload,
} from '@numa/database';

interface WebhookQueueJob {
  delivery_id: string;
  endpoint_id: string;
  event_id: string;
}

export class WebhookDispatcher {
  private readonly maxAttempts = 5;

  constructor(
    private readonly db: SupabaseClient,
    private readonly masterKey: Buffer,
  ) {}

  async processNextBatch(batchSize = 5): Promise<number> {
    const jobs = await readQueue<WebhookQueueJob>(this.db, 'webhook_deliveries', 30, batchSize);
    for (const job of jobs) {
      await this.deliverJob(job.msg_id, job.message);
    }
    return jobs.length;
  }

  private async deliverJob(queueMsgId: number, job: WebhookQueueJob): Promise<void> {
    const { data: delivery } = await this.db
      .from('webhook_deliveries')
      .select('id, endpoint_id, event_id, event_type, payload, attempt_count, status')
      .eq('id', job.delivery_id)
      .maybeSingle();

    const { data: endpoint } = await this.db
      .from('webhook_endpoints')
      .select('id, url, encrypted_secret, enabled')
      .eq('id', job.endpoint_id)
      .maybeSingle();

    if (!delivery || !endpoint || !endpoint.enabled || delivery.status === 'delivered') {
      await deleteQueueMessage(this.db, 'webhook_deliveries', queueMsgId);
      return;
    }

    const attempt = (delivery.attempt_count ?? 0) + 1;
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const payloadJson = JSON.stringify(delivery.payload);
    const secret = decryptString(endpoint.encrypted_secret, this.masterKey);
    const signature = signWebhookPayload(payloadJson, timestamp, secret);

    let responseCode: number | null = null;
    let responseBody = '';
    let succeeded = false;

    try {
      const res = await fetch(endpoint.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Numa-Event': delivery.event_type,
          'X-Numa-Signature': signature,
          'X-Numa-Timestamp': timestamp,
          'X-Numa-Delivery-ID': delivery.id,
        },
        body: payloadJson,
        signal: AbortSignal.timeout(10_000),
      });
      responseCode = res.status;
      responseBody = (await res.text()).slice(0, 500);
      succeeded = res.ok;
    } catch (err) {
      responseBody = err instanceof Error ? err.message : String(err);
    }

    if (succeeded) {
      await this.db
        .from('webhook_deliveries')
        .update({
          status: 'delivered',
          attempt_count: attempt,
          response_code: responseCode,
          response_body: responseBody,
          updated_at: new Date().toISOString(),
        })
        .eq('id', delivery.id);
      await deleteQueueMessage(this.db, 'webhook_deliveries', queueMsgId);
      return;
    }

    const isExhausted = attempt >= this.maxAttempts;
    const backoffSeconds = Math.pow(2, attempt) * 15;
    const nextAttemptAt = new Date(Date.now() + backoffSeconds * 1000).toISOString();

    await this.db
      .from('webhook_deliveries')
      .update({
        status: isExhausted ? 'failed' : 'pending',
        attempt_count: attempt,
        response_code: responseCode,
        response_body: responseBody,
        next_attempt_at: isExhausted ? null : nextAttemptAt,
        updated_at: new Date().toISOString(),
      })
      .eq('id', delivery.id);

    if (isExhausted) {
      await deleteQueueMessage(this.db, 'webhook_deliveries', queueMsgId);
    }
  }
}
