import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export function createSupabaseAdminClient(
  url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL,
  secretKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY,
): SupabaseClient {
  if (!url || !secretKey) {
    throw new Error(
      'SUPABASE_URL and SUPABASE_SECRET_KEY (or legacy SUPABASE_SERVICE_ROLE_KEY) are required.',
    );
  }
  return createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export interface QueueMessage<T = Record<string, unknown>> {
  msg_id: number;
  read_ct: number;
  enqueued_at: string;
  vt: string;
  message: T;
}

export async function readQueue<T = Record<string, unknown>>(
  client: SupabaseClient,
  queueName: 'outbound_messages' | 'webhook_deliveries',
  vtSeconds = 30,
  qty = 1,
): Promise<Array<QueueMessage<T>>> {
  const { data, error } = await client.rpc('numa_queue_read', {
    p_queue_name: queueName,
    p_vt: vtSeconds,
    p_qty: qty,
  });
  if (error) throw error;
  return (data ?? []) as Array<QueueMessage<T>>;
}

export async function deleteQueueMessage(
  client: SupabaseClient,
  queueName: 'outbound_messages' | 'webhook_deliveries',
  msgId: number,
): Promise<void> {
  const { error } = await client.rpc('numa_queue_delete', {
    p_queue_name: queueName,
    p_msg_id: msgId,
  });
  if (error) throw error;
}

export async function writeAuditLog(
  client: SupabaseClient,
  entry: {
    actorId?: string | null;
    action: string;
    resourceType: string;
    resourceId?: string | null;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  await client.from('audit_logs').insert({
    actor_id: entry.actorId ?? null,
    action: entry.action,
    resource_type: entry.resourceType,
    resource_id: entry.resourceId ?? null,
    metadata: entry.metadata ?? {},
  });
}
