import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@numa/database';
import { extractErrorMessage, requireAdminUser } from '@/lib/admin-auth';
import { wakeWorkerBestEffort } from '@/lib/api-auth';
import { isLocalDemoMode } from '@/lib/demo-mode';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const E164_REGEX = /^\+?[1-9]\d{6,14}$/;
const JID_REGEX = /^[\d-]+@(s\.whatsapp\.net|g\.us|lid)$/;
const ALLOWED_TYPES = new Set(['text', 'image', 'video', 'audio', 'document']);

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
      .select(
        'id, sender_id, recipient, direction, message_type, status, error_code, error_message, external_message_id, content, created_at',
      )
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
      type?: unknown;
      mediaType?: unknown;
      text?: unknown;
      media_url?: unknown;
      mediaUrl?: unknown;
      mime_type?: unknown;
      mimeType?: unknown;
      file_name?: unknown;
      fileName?: unknown;
      caption?: unknown;
    };

    const senderId = typeof body.sender_id === 'string' ? body.sender_id.trim() : '';
    const to = typeof body.to === 'string' ? body.to.trim() : '';
    const rawType = typeof body.type === 'string' ? body.type : typeof body.mediaType === 'string' ? body.mediaType : 'text';
    const msgType = ALLOWED_TYPES.has(rawType) ? rawType : rawType === 'sticker' ? 'image' : 'text';
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    const rawUrl = typeof body.media_url === 'string' ? body.media_url : typeof body.mediaUrl === 'string' ? body.mediaUrl : '';
    const mediaUrl = rawUrl.trim();
    const mimeType = typeof body.mime_type === 'string' ? body.mime_type.trim() : typeof body.mimeType === 'string' ? body.mimeType.trim() : undefined;
    const fileName = typeof body.file_name === 'string' ? body.file_name.trim() : typeof body.fileName === 'string' ? body.fileName.trim() : undefined;
    const caption = typeof body.caption === 'string' ? body.caption.trim() : undefined;

    if (!UUID_REGEX.test(senderId)) {
      return NextResponse.json({ error: 'sender_id must be a valid UUID' }, { status: 400 });
    }
    if (!E164_REGEX.test(to) && !JID_REGEX.test(to)) {
      return NextResponse.json(
        { error: 'Recipient must be an E.164 phone number or WhatsApp JID' },
        { status: 400 },
      );
    }
    if (msgType === 'text' && (!text || text.length > 4096)) {
      return NextResponse.json(
        { error: 'Message text must be between 1 and 4096 characters' },
        { status: 400 },
      );
    }
    if (msgType !== 'text' && !mediaUrl) {
      return NextResponse.json(
        { error: 'media_url is required for media messages' },
        { status: 400 },
      );
    }

    if (isLocalDemoMode()) {
      const { sendLiveDemoMessage } = await import('@/lib/local-demo-store');
      const msg = await sendLiveDemoMessage(senderId, to, text || caption || `[${msgType}]`);
      return NextResponse.json({ success: true, message: msg }, { status: 201 });
    }

    const contentPayload =
      msgType === 'text'
        ? { text }
        : {
            text: caption || text || `[${msgType}]`,
            caption: caption || text || null,
            media_url: mediaUrl,
            mime_type: mimeType ?? null,
            file_name: fileName ?? null,
            media: {
              type: msgType,
              url: mediaUrl,
              mimeType: mimeType ?? null,
              fileName: fileName ?? null,
              caption: caption || text || null,
            },
          };

    const db = createSupabaseAdminClient();
    const { data: enqueued, error } = await db.rpc('enqueue_outbound_message', {
      p_application_id: null,
      p_sender_id: senderId,
      p_recipient: to,
      p_message_type: msgType,
      p_content: contentPayload,
      p_idempotency_key: null,
    });
    if (error || !enqueued?.[0]) {
      throw error ?? new Error('Failed to enqueue message.');
    }
    await wakeWorkerBestEffort();

    return NextResponse.json(
      { success: true, message_id: enqueued[0].message_id, status: enqueued[0].status },
      { status: 202 },
    );
  } catch (err) {
    const msg = extractErrorMessage(err);
    return NextResponse.json({ error: msg }, { status: msg === 'Unauthorized' ? 401 : 500 });
  }
}
