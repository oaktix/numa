import { NextResponse } from 'next/server';
import { createSupabaseAdminClient, writeAuditLog } from '@numa/database';
import { callWorkerInternal, extractErrorMessage, requireAdminUser } from '@/lib/admin-auth';
import { isLocalDemoMode } from '@/lib/demo-mode';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireAdminUser(request);
    const { id } = await context.params;
    const body = (await request.json()) as { action?: string; name?: string };

    if (isLocalDemoMode()) {
      const {
        disconnectDemoSender,
        getDemoStore,
        reconnectDemoSender,
      } = await import('@/lib/local-demo-store');
      const store = getDemoStore();
      const sender = store.senders.find((s) => s.id === id);
      if (!sender) return NextResponse.json({ error: 'Not found' }, { status: 404 });

      if (body.action === 'rename' && body.name?.trim()) {
        sender.name = body.name.trim();
      } else if (body.action === 'connect') {
        await reconnectDemoSender(id);
      } else if (body.action === 'disconnect') {
        await disconnectDemoSender(id);
      }
      return NextResponse.json({ ok: true });
    }

    const db = createSupabaseAdminClient();
    if (body.action === 'rename' && body.name?.trim()) {
      const { error } = await db
        .from('senders')
        .update({ name: body.name.trim(), updated_at: new Date().toISOString() })
        .eq('id', id);
      if (error) throw error;
    } else if (body.action === 'connect') {
      await callWorkerInternal('/internal/senders/connect', 'POST', { sender_id: id });
      await writeAuditLog(db, {
        actorId: admin.id,
        action: 'sender.connect_requested',
        resourceType: 'sender',
        resourceId: id,
      });
    } else if (body.action === 'disconnect') {
      try {
        await callWorkerInternal(`/internal/senders/${id}/disconnect`, 'POST');
      } catch {
        // Still mark disconnected in DB if worker is sleeping/unreachable
      }
      await db
        .from('senders')
        .update({
          connection_status: 'disconnected',
          last_disconnected_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', id);
      await db
        .from('wa_session_metadata')
        .upsert(
          {
            sender_id: id,
            session_state: { status: 'disconnected', qr: null },
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'sender_id' },
        );
      await writeAuditLog(db, {
        actorId: admin.id,
        action: 'sender.disconnected',
        resourceType: 'sender',
        resourceId: id,
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = extractErrorMessage(err);
    return NextResponse.json({ error: msg }, { status: msg === 'Unauthorized' ? 401 : 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireAdminUser(request);
    const { id } = await context.params;

    if (isLocalDemoMode()) {
      const { deleteDemoSender } = await import('@/lib/local-demo-store');
      await deleteDemoSender(id);
      return NextResponse.json({ ok: true });
    }

    const db = createSupabaseAdminClient();
    try {
      await callWorkerInternal(`/internal/senders/${id}/disconnect`, 'POST');
    } catch {
      // Proceed with deletion
    }
    const { error } = await db.from('senders').delete().eq('id', id);
    if (error) throw error;

    await writeAuditLog(db, {
      actorId: admin.id,
      action: 'sender.deleted',
      resourceType: 'sender',
      resourceId: id,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = extractErrorMessage(err);
    return NextResponse.json({ error: msg }, { status: msg === 'Unauthorized' ? 401 : 500 });
  }
}
