import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@numa/database';
import { callWorkerInternal, extractErrorMessage, requireAdminUser } from '@/lib/admin-auth';
import { isLocalDemoMode } from '@/lib/demo-mode';

export async function GET(request: Request) {
  try {
    await requireAdminUser(request);

    if (isLocalDemoMode()) {
      const { getDemoStore } = await import('@/lib/local-demo-store');
      const store = getDemoStore();
      return NextResponse.json({
        senders: store.senders.map((s) => ({ id: s.id, connection_status: s.connection_status })),
        messages: store.messages.map((m) => ({ id: m.id, direction: m.direction, status: m.status })),
        recentEvents: store.auditLogs.slice(0, 10),
        workerHealth: { status: 'ok', mode: 'local-sandbox', uptimeSeconds: Math.floor(process.uptime()) },
      });
    }

    const db = createSupabaseAdminClient();
    const [{ data: senders }, { data: messages }, { data: recentEvents }] = await Promise.all([
      db.from('senders').select('id, connection_status'),
      db.from('messages').select('id, direction, status'),
      db.from('audit_logs').select('id, action, resource_type, created_at').order('created_at', { ascending: false }).limit(10),
    ]);

    let workerHealth: Record<string, unknown> = { status: 'unreachable' };
    try {
      const res = await callWorkerInternal('/health', 'GET');
      if (res.ok) workerHealth = (await res.json()) as Record<string, unknown>;
    } catch {
      workerHealth = { status: 'sleeping_or_unreachable' };
    }

    return NextResponse.json({
      senders: senders ?? [],
      messages: messages ?? [],
      recentEvents: recentEvents ?? [],
      workerHealth,
    });
  } catch (err) {
    const msg = extractErrorMessage(err);
    return NextResponse.json({ error: msg }, { status: msg === 'Unauthorized' ? 401 : 500 });
  }
}
