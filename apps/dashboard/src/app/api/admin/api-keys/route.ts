import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createSupabaseAdminClient, generateApiKey, writeAuditLog } from '@numa/database';
import { requireAdminUser } from '@/lib/admin-auth';
import { isLocalDemoMode } from '@/lib/demo-mode';

export async function GET(request: Request) {
  try {
    await requireAdminUser(request);

    if (isLocalDemoMode()) {
      const { getDemoStore } = await import('@/lib/local-demo-store');
      const store = getDemoStore();
      return NextResponse.json({ applications: store.applications, apiKeys: store.apiKeys });
    }

    const db = createSupabaseAdminClient();
    const [{ data: apps }, { data: keys }] = await Promise.all([
      db.from('applications').select('id, name, description, status, created_at').order('created_at', { ascending: false }),
      db.from('api_keys').select('id, application_id, key_prefix, permissions, created_at, last_used_at, revoked_at').order('created_at', { ascending: false }),
    ]);
    return NextResponse.json({ applications: apps ?? [], apiKeys: keys ?? [] });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error';
    return NextResponse.json({ error: msg }, { status: msg === 'Unauthorized' ? 401 : 500 });
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdminUser(request);
    const body = (await request.json()) as {
      application_name?: string;
      sender_ids?: string[];
    };
    if (!body.application_name?.trim()) {
      return NextResponse.json({ error: 'application_name is required' }, { status: 400 });
    }

    if (isLocalDemoMode()) {
      const { addDemoApiKey } = await import('@/lib/local-demo-store');
      const created = addDemoApiKey(body.application_name.trim(), body.sender_ids ?? []);
      return NextResponse.json(created, { status: 201 });
    }

    const db = createSupabaseAdminClient();
    const { data: app, error: appErr } = await db
      .from('applications')
      .insert({ name: body.application_name.trim() })
      .select('id, name')
      .single();
    if (appErr) throw appErr;

    const { rawKey, keyHash, keyPrefix } = generateApiKey();
    const { data: keyRow, error: keyErr } = await db
      .from('api_keys')
      .insert({
        application_id: app.id,
        key_hash: keyHash,
        key_prefix: keyPrefix,
        permissions: { sender_ids: body.sender_ids ?? [] },
      })
      .select('id, application_id, key_prefix, permissions, created_at')
      .single();
    if (keyErr) throw keyErr;

    await writeAuditLog(db, {
      actorId: admin.id,
      action: 'api_key.created',
      resourceType: 'api_key',
      resourceId: keyRow.id,
      metadata: { application_id: app.id, key_prefix: keyPrefix },
    });

    return NextResponse.json({ apiKey: keyRow, rawKey }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error';
    return NextResponse.json({ error: msg }, { status: msg === 'Unauthorized' ? 401 : 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const admin = await requireAdminUser(request);
    const url = new URL(request.url);
    const id = url.searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });

    if (isLocalDemoMode()) {
      const { getDemoStore } = await import('@/lib/local-demo-store');
      const store = getDemoStore();
      const key = store.apiKeys.find((k) => k.id === id);
      if (key) key.revoked_at = new Date().toISOString();
      store.auditLogs.unshift({ id: randomUUID(), action: 'api_key.revoked', resource_type: 'api_key', created_at: new Date().toISOString() });
      return NextResponse.json({ ok: true });
    }

    const db = createSupabaseAdminClient();
    const { error } = await db
      .from('api_keys')
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', id);
    if (error) throw error;

    await writeAuditLog(db, {
      actorId: admin.id,
      action: 'api_key.revoked',
      resourceType: 'api_key',
      resourceId: id,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error';
    return NextResponse.json({ error: msg }, { status: msg === 'Unauthorized' ? 401 : 500 });
  }
}
