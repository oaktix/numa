import { NextResponse } from 'next/server';
import { createSupabaseAdminClient, generateApiKey, writeAuditLog } from '@numa/database';
import { createSenderSchema } from '@numa/validation';
import { callWorkerInternal, requireAdminUser } from '@/lib/admin-auth';
import { isLocalDemoMode } from '@/lib/demo-mode';

export async function GET(request: Request) {
  try {
    await requireAdminUser(request);

    if (isLocalDemoMode()) {
      const { getDemoStore } = await import('@/lib/local-demo-store');
      return NextResponse.json({ senders: getDemoStore().senders });
    }

    const db = createSupabaseAdminClient();
    const { data: senders, error } = await db
      .from('senders')
      .select('id, name, phone_number, connection_status, last_connected_at, last_disconnected_at, created_at')
      .order('created_at', { ascending: false });
    if (error) throw error;

    const { data: meta } = await db
      .from('wa_session_metadata')
      .select('sender_id, session_state, last_error');

    const metaMap = new Map((meta ?? []).map((m) => [m.sender_id, m]));
    const enriched = (senders ?? []).map((s) => ({
      ...s,
      session_state: metaMap.get(s.id)?.session_state ?? null,
      last_error: metaMap.get(s.id)?.last_error ?? null,
    }));

    return NextResponse.json({ senders: enriched });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error';
    return NextResponse.json({ error: msg }, { status: msg === 'Unauthorized' ? 401 : 500 });
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdminUser(request);
    const body = await request.json();
    const parsed = createSenderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid sender name' }, { status: 400 });
    }

    if (isLocalDemoMode()) {
      const { addDemoApiKey, addDemoSender } = await import('@/lib/local-demo-store');
      const sender = await addDemoSender(parsed.data.name);
      const { apiKey, rawKey } = addDemoApiKey(`${parsed.data.name} App`, [sender.id]);
      return NextResponse.json({ sender, apiKey, rawKey }, { status: 201 });
    }

    const db = createSupabaseAdminClient();
    const { data: sender, error } = await db
      .from('senders')
      .insert({ name: parsed.data.name, connection_status: 'pairing_required' })
      .select('*')
      .single();
    if (error) throw error;

    await writeAuditLog(db, {
      actorId: admin.id,
      action: 'sender.created',
      resourceType: 'sender',
      resourceId: sender.id,
      metadata: { name: sender.name },
    });

    // Provision a scoped application API key for this sender
    const { data: app } = await db
      .from('applications')
      .insert({ name: `${sender.name} App` })
      .select('id')
      .single();

    let apiKey = null;
    let rawKey: string | null = null;
    if (app) {
      const generated = generateApiKey();
      const { data: keyRow } = await db
        .from('api_keys')
        .insert({
          application_id: app.id,
          key_hash: generated.keyHash,
          key_prefix: generated.keyPrefix,
          permissions: { sender_ids: [sender.id] },
        })
        .select('id, application_id, key_prefix, permissions, created_at')
        .single();
      apiKey = keyRow;
      rawKey = generated.rawKey;
    }

    try {
      await callWorkerInternal('/internal/senders/connect', 'POST', { sender_id: sender.id });
    } catch {
      // Worker may be waking; dashboard will show status
    }

    return NextResponse.json({ sender, apiKey, rawKey }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error';
    return NextResponse.json({ error: msg }, { status: msg === 'Unauthorized' ? 401 : 500 });
  }
}
