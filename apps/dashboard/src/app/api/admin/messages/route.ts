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
    const url = new URL(request.url);
    const limit = Math.min(500, Math.max(1, Number(url.searchParams.get('limit') ?? 100)));
    const offset = Math.max(0, Number(url.searchParams.get('offset') ?? 0));
    const senderId = url.searchParams.get('sender_id') ?? undefined;

    let query = db
      .from('messages')
      .select('id, sender_id, recipient, direction, status, content, created_at')
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (senderId) {
      query = query.eq('sender_id', senderId);
    }

    const { data, error } = await query;
    if (error) throw error;

    // Restrict to regular chats and groups only; drop Channels (@newsletter) and Status (@broadcast)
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
      mediaType?: unknown;
      mediaUrl?: unknown;
      mimeType?: unknown;
      fileName?: unknown;
    };

    const senderId = typeof body.sender_id === 'string' ? body.sender_id.trim() : '';
    const to = typeof body.to === 'string' ? body.to.trim() : '';
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    const mediaType = typeof body.mediaType === 'string' ? body.mediaType : undefined;
    const mediaUrl = typeof body.mediaUrl === 'string' ? body.mediaUrl : undefined;
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType : undefined;
    const fileName = typeof body.fileName === 'string' ? body.fileName : undefined;

    if (!UUID_REGEX.test(senderId)) {
      return NextResponse.json({ error: 'sender_id must be a valid UUID' }, { status: 400 });
    }
    if (!E164_REGEX.test(to) && !JID_REGEX.test(to)) {
      return NextResponse.json(
        { error: 'Recipient must be an E.164 phone number or WhatsApp JID' },
        { status: 400 },
      );
    }

    if (isLocalDemoMode()) {
      const { sendLiveDemoMessage } = await import('@/lib/local-demo-store');
      const msg = await sendLiveDemoMessage(senderId, to, text);
      return NextResponse.json({ success: true, message: msg }, { status: 201 });
    }

    const content: Record<string, unknown> = {};
    if (text) content.text = text;
    if (mediaType) content.mediaType = mediaType;
    if (mediaUrl) content.mediaUrl = mediaUrl;
    if (mimeType) content.mimeType = mimeType;
    if (fileName) content.fileName = fileName;

    const messageType = mediaType ? mediaType : 'text';
    const db = createSupabaseAdminClient();
    const { data: enqueued, error } = await db.rpc('enqueue_outbound_message', {
      p_application_id: null,
      p_sender_id: senderId,
      p_recipient: to,
      p_message_type: messageType,
      p_content: content,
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
