import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import {
  createSupabaseAdminClient,
  deriveMasterKey,
  encryptString,
  generateWebhookSecret,
} from '@numa/database';
import { createWebhookEndpointSchema } from '@numa/validation';
import { extractErrorMessage, requireAdminUser } from '@/lib/admin-auth';
import { isLocalDemoMode } from '@/lib/demo-mode';

interface KeyPermissionRow {
  application_id: string;
  permissions: { sender_ids?: string[] } | null;
}

/** Marks apps with an active key for at least one sender; others receive no inbound webhooks. */
function withSenderAccess(apps: Array<{ id: string; name: string }>, keys: KeyPermissionRow[]) {
  const allowed = new Set(
    keys.filter((k) => (k.permissions?.sender_ids ?? []).length > 0).map((k) => k.application_id),
  );
  return apps.map((app) => ({ id: app.id, name: app.name, has_sender_access: allowed.has(app.id) }));
}

export async function GET(request: Request) {
  try {
    await requireAdminUser(request);

    if (isLocalDemoMode()) {
      const { getDemoStore } = await import('@/lib/local-demo-store');
      const store = getDemoStore();
      return NextResponse.json({
        applications: withSenderAccess(
          store.applications,
          store.apiKeys.filter((k) => !k.revoked_at),
        ),
        endpoints: store.endpoints,
        deliveries: store.deliveries,
      });
    }

    const db = createSupabaseAdminClient();
    const [{ data: apps }, { data: endpoints }, { data: deliveries }, { data: keys }] = await Promise.all([
      db.from('applications').select('id, name').order('created_at', { ascending: false }),
      db.from('webhook_endpoints').select('id, application_id, url, subscribed_events, enabled, created_at').order('created_at', { ascending: false }),
      db.from('webhook_deliveries').select('id, endpoint_id, event_id, event_type, status, attempt_count, response_code, created_at').order('created_at', { ascending: false }).limit(50),
      db.from('api_keys').select('application_id, permissions').is('revoked_at', null),
    ]);
    return NextResponse.json({
      applications: withSenderAccess(apps ?? [], (keys ?? []) as KeyPermissionRow[]),
      endpoints: endpoints ?? [],
      deliveries: deliveries ?? [],
    });
  } catch (err) {
    const msg = extractErrorMessage(err);
    return NextResponse.json({ error: msg }, { status: msg === 'Unauthorized' ? 401 : 500 });
  }
}

/** Moves a webhook endpoint to another application. */
export async function PATCH(request: Request) {
  try {
    await requireAdminUser(request);
    const body = (await request.json()) as { id?: string; application_id?: unknown };
    const appId = createWebhookEndpointSchema.shape.application_id.safeParse(body.application_id);
    if (!body.id || !appId.success) {
      return NextResponse.json({ error: 'id and application_id are required' }, { status: 400 });
    }

    if (isLocalDemoMode()) {
      const { getDemoStore } = await import('@/lib/local-demo-store');
      const endpoint = getDemoStore().endpoints.find((ep) => ep.id === body.id);
      if (!endpoint) return NextResponse.json({ error: 'Endpoint not found' }, { status: 404 });
      endpoint.application_id = appId.data;
      return NextResponse.json({ endpoint });
    }

    const db = createSupabaseAdminClient();
    const { data: endpoint, error } = await db
      .from('webhook_endpoints')
      .update({ application_id: appId.data })
      .eq('id', body.id)
      .select('id, application_id, url, subscribed_events, enabled, created_at')
      .maybeSingle();
    if (error) throw error;
    if (!endpoint) return NextResponse.json({ error: 'Endpoint not found' }, { status: 404 });
    return NextResponse.json({ endpoint });
  } catch (err) {
    const msg = extractErrorMessage(err);
    return NextResponse.json({ error: msg }, { status: msg === 'Unauthorized' ? 401 : 500 });
  }
}

export async function POST(request: Request) {
  try {
    await requireAdminUser(request);
    const body = (await request.json()) as {
      action?: string;
      delivery_id?: string;
      application_id?: string;
      url?: string;
      subscribed_events?: string[];
    };

    if (isLocalDemoMode()) {
      const { getDemoStore } = await import('@/lib/local-demo-store');
      const store = getDemoStore();
      if (body.action === 'retry' && body.delivery_id) {
        const del = store.deliveries.find((d) => d.id === body.delivery_id);
        if (del) {
          del.status = 'delivered';
          del.attempt_count += 1;
          del.response_code = 200;
        }
        return NextResponse.json({ retried: true });
      }
      if (body.url) {
        const endpoint = {
          id: randomUUID(),
          application_id: body.application_id ?? store.applications[0]?.id ?? randomUUID(),
          url: body.url,
          subscribed_events: body.subscribed_events ?? ['message.received', 'message.delivered'],
          enabled: true,
          created_at: new Date().toISOString(),
        };
        store.endpoints.unshift(endpoint);
        store.auditLogs.unshift({
          id: randomUUID(),
          action: 'webhook.registered',
          resource_type: 'webhook_endpoint',
          created_at: new Date().toISOString(),
        });
        return NextResponse.json(
          { endpoint, signingSecret: generateWebhookSecret() },
          { status: 201 },
        );
      }
      return NextResponse.json({ ok: true });
    }

    const db = createSupabaseAdminClient();
    if (body.action === 'retry' && body.delivery_id) {
      const { data: del } = await db
        .from('webhook_deliveries')
        .select('id, endpoint_id, event_id, event_type, payload')
        .eq('id', body.delivery_id)
        .single();
      if (!del) return NextResponse.json({ error: 'Delivery not found' }, { status: 404 });

      await db.rpc('enqueue_webhook_delivery', {
        p_endpoint_id: del.endpoint_id,
        p_event_id: del.event_id,
        p_event_type: del.event_type,
        p_payload: del.payload,
      });
      return NextResponse.json({ retried: true });
    }

    const parsed = createWebhookEndpointSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid webhook configuration' }, { status: 400 });
    }

    const secret = generateWebhookSecret();
    const masterKey = deriveMasterKey(process.env.NUMA_ENCRYPTION_KEY ?? '');
    const { ciphertext } = encryptString(secret, masterKey);

    const { data: endpoint, error } = await db
      .from('webhook_endpoints')
      .insert({
        application_id: parsed.data.application_id,
        url: parsed.data.url,
        encrypted_secret: ciphertext,
        subscribed_events: parsed.data.subscribed_events,
      })
      .select('id, application_id, url, subscribed_events, enabled, created_at')
      .single();
    if (error) throw error;

    return NextResponse.json({ endpoint, signingSecret: secret }, { status: 201 });
  } catch (err) {
    const msg = extractErrorMessage(err);
    return NextResponse.json({ error: msg }, { status: msg === 'Unauthorized' ? 401 : 500 });
  }
}
