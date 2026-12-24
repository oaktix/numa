import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@numa/database';
import { NumaApiError } from '@numa/shared';
import { sendOutboundMessageSchema } from '@numa/validation';
import { apiErrorResponse, authenticateApiKey, wakeWorkerBestEffort } from '@/lib/api-auth';

export async function POST(request: Request) {
  try {
    const auth = await authenticateApiKey(request);
    const rawBody = (await request.json().catch(() => null)) as Record<string, unknown> | null;

    if (!rawBody) {
      throw new NumaApiError('invalid_payload', 400, 'Request body must be valid JSON.');
    }
    if (!rawBody.sender_id) {
      throw new NumaApiError('missing_sender_id', 400, 'sender_id is required in every outbound request.');
    }

    const parsed = sendOutboundMessageSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new NumaApiError(
        'invalid_payload',
        400,
        parsed.error.issues.map((i) => i.message).join('; '),
      );
    }

    const input = parsed.data;
    if (!auth.permittedSenderIds.includes(input.sender_id)) {
      throw new NumaApiError(
        'unauthorized_sender',
        403,
        'API key is not authorized to send via this sender_id.',
      );
    }

    const db = createSupabaseAdminClient();
    const { data: sender } = await db
      .from('senders')
      .select('id, connection_status')
      .eq('id', input.sender_id)
      .maybeSingle();

    if (!sender) {
      throw new NumaApiError('sender_not_found', 404, 'Sender not found.');
    }
    if (sender.connection_status !== 'connected') {
      throw new NumaApiError(
        'sender_disconnected',
        409,
        `Sender is not connected (status: ${sender.connection_status}).`,
      );
    }

    if (input.idempotency_key) {
      const { data: existing } = await db
        .from('messages')
        .select('id, status')
        .eq('application_id', auth.applicationId)
        .eq('idempotency_key', input.idempotency_key)
        .maybeSingle();

      if (existing) {
        return NextResponse.json({
          success: true,
          message_id: existing.id,
          status: existing.status,
          duplicate: true,
        });
      }
    }

    const contentPayload =
      input.type === 'text'
        ? { text: input.text ?? '', metadata: input.metadata ?? {} }
        : {
            text: input.caption ?? `[${input.type}]`,
            caption: input.caption ?? null,
            media_url: input.media_url,
            mime_type: input.mime_type ?? null,
            file_name: input.file_name ?? null,
            media: {
              type: input.type,
              url: input.media_url,
              mimeType: input.mime_type ?? null,
              fileName: input.file_name ?? null,
              caption: input.caption ?? null,
            },
            metadata: input.metadata ?? {},
          };

    const { data: enqueued, error } = await db.rpc('enqueue_outbound_message', {
      p_application_id: auth.applicationId,
      p_sender_id: input.sender_id,
      p_recipient: input.to,
      p_message_type: input.type,
      p_content: contentPayload,
      p_idempotency_key: input.idempotency_key ?? null,
    });

    if (error || !enqueued?.[0]) {
      throw error ?? new Error('Failed to enqueue outbound message.');
    }

    await wakeWorkerBestEffort();

    return NextResponse.json(
      {
        success: true,
        message_id: enqueued[0].message_id,
        status: enqueued[0].status,
      },
      { status: 202 },
    );
  } catch (err) {
    return apiErrorResponse(err);
  }
}

export async function GET(request: Request) {
  try {
    const auth = await authenticateApiKey(request);
    const url = new URL(request.url);
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') ?? 50)));
    const offset = Math.max(0, Number(url.searchParams.get('offset') ?? 0));

    const db = createSupabaseAdminClient();
    const { data, error } = await db
      .from('messages')
      .select('id, sender_id, recipient, direction, message_type, content, status, external_message_id, created_at, updated_at')
      .eq('application_id', auth.applicationId)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) throw error;
    return NextResponse.json({ success: true, messages: data ?? [], limit, offset });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
