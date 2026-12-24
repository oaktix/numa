import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@numa/database';
import { extractErrorMessage, requireAdminUser } from '@/lib/admin-auth';
import { wakeWorkerBestEffort } from '@/lib/api-auth';
import { isLocalDemoMode } from '@/lib/demo-mode';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const E164_REGEX = /^\+?[1-9]\d{6,14}$/;
const JID_REGEX = /^[\d-]+@(s\.whatsapp\.net|g\.us|lid)$/;

export async function GET(request: Request) {
  try {
    await requireAdminUser(request);

    if (isLocalDemoMode()) {
      const { getDemoStore } = await import('@/lib/local-demo-store');
      return NextResponse.json({ messages: getDemoStore().messages });
    }

    const db = createSupabaseAdminClient();
    const { data, error } = await db
      .from('messages')
      .select('id, sender_id, recipient, direction, status, content, created_at')
      .order('created_at', { ascending: false })
      .limit(500);
    if (error) throw error;

    // Strictly return only 1:1 chats and groups (filter out any legacy @newsletter or status@broadcast rows)
    const filtered = (data ?? []).filter((m) => {
      const r = String(m.recipient ?? '');
      return !r.includes('@newsletter') && !r.includes('@broadcast');
    });

    return NextResponse.json({ messages: filtered });
  } catch (err) {
    const msg = extractErrorMessage(err);
    return NextResponse.json({ error: msg }, { status: msg === 'Unauthorized' ? 401 : 500 });
  }
}

export async function POST(request: Request) {
  try {
    await requireAdminUser(request);
    const body = (await request.json()) as {
      sender_id?: unknown;
      to?: unknown;
      text?: unknown;
    };

    const senderId = typeof body.sender_id === 'string' ? body.sender_id.trim() : '';
    const to = typeof body.to === 'string' ? body.to.trim() : '';
    const text = typeof body.text === 'string' ? body.text.trim() : '';

    if (!UUID_REGEX.test(senderId)) {
      return NextResponse.json({ error: 'sender_id must be a valid UUID' }, { status: 400 });
    }
    if (!E164_REGEX.test(to) && !JID_REGEX.test(to)) {
      return NextResponse.json(
        { error: 'Recipient must be an E.164 phone number or WhatsApp JID' },
        { status: 400 },
      );
    }
    if (!text || text.length > 4096) {
      return NextResponse.json(
        { error: 'Message text must be between 1 and 4096 characters' },
        { status: 400 },
      );
    }

    if (isLocalDemoMode()) {
      const { sendLiveDemoMessage } = await import('@/lib/local-demo-store');
      const msg = await sendLiveDemoMessage(senderId, to, text);
      return NextResponse.json({ success: true, message: msg }, { status: 201 });
    }

    const db = createSupabaseAdminClient();
    const { data: enqueued, error } = await db.rpc('enqueue_outbound_message', {
      p_application_id: null,
      p_sender_id: senderId,
      p_recipient: to,
      p_message_type: 'text',
      p_content: { text },
      p_idempotency_key: null,
    });
    if (error || !enqueued?.[0]) {
      throw error ?? new Error('Failed to enqueue message.');
    }
    void wakeWorkerBestEffort();

    return NextResponse.json(
      { success: true, message_id: enqueued[0].message_id, status: enqueued[0].status },
      { status: 202 },
    );
  } catch (err) {
    const msg = extractErrorMessage(err);
    return NextResponse.json({ error: msg }, { status: msg === 'Unauthorized' ? 401 : 500 });
  }
}
