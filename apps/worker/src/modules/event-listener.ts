import type { SupabaseClient } from '@supabase/supabase-js';
import type { WhatsAppProvider } from '@numa/transport';
import { dispatchWebhookEvent } from './webhook-fanout.js';

export class EventListener {
  constructor(
    private readonly db: SupabaseClient,
    private readonly provider: WhatsAppProvider,
  ) {}

  register(): void {
    this.provider.onConnectionUpdate(async (ev) => {
      const now = new Date().toISOString();
      const updateFields: Record<string, unknown> = {
        connection_status: ev.status,
        updated_at: now,
      };
      if (ev.phoneNumber) updateFields.phone_number = ev.phoneNumber;
      if (ev.status === 'connected') updateFields.last_connected_at = now;
      if (ev.status === 'disconnected' || ev.status === 'logged_out') {
        updateFields.last_disconnected_at = now;
      }

      await this.db.from('senders').update(updateFields).eq('id', ev.senderId);

      await this.db.from('wa_session_metadata').upsert(
        {
          sender_id: ev.senderId,
          session_state: { status: ev.status, qr: ev.qr ?? null },
          last_error: ev.error ?? null,
          updated_at: now,
        },
        { onConflict: 'sender_id' },
      );

      if (ev.status === 'connected') {
        await dispatchWebhookEvent(this.db, null, 'sender.connected', {
          sender_id: ev.senderId,
          phone_number: ev.phoneNumber ?? null,
        });
      } else if (ev.status === 'disconnected' || ev.status === 'logged_out') {
        await dispatchWebhookEvent(this.db, null, 'sender.disconnected', {
          sender_id: ev.senderId,
          reason: ev.error ?? ev.status,
        });
      }
    });

    this.provider.onIncomingMessage(async (msg) => {
      const { data: inserted, error } = await this.db
        .from('messages')
        .insert({
          sender_id: msg.senderId,
          recipient: msg.from,
          direction: 'inbound',
          message_type: msg.messageType,
          content: {
            text: msg.text ?? null,
            chatName: msg.chatName ?? null,
            phoneNumber: msg.phoneNumber ?? null,
            participantName: msg.participantName ?? null,
            mediaType: msg.mediaType ?? undefined,
            mediaUrl: msg.mediaUrl ?? undefined,
            mimeType: msg.mimeType ?? undefined,
            fileName: msg.fileName ?? undefined,
            caption: msg.caption ?? undefined,
            fileSize: msg.fileSize ?? undefined,
          },
          status: 'delivered',
          external_message_id: msg.externalMessageId || null,
          created_at: msg.receivedAt,
        })
        .select('id')
        .maybeSingle();

      if (error) {
        // Unique violation = duplicate inbound event, safe to skip
        if ((error as { code?: string }).code === '23505') return;
        console.error('[EventListener] Failed to insert inbound message:', error);
        return;
      }
      if (!inserted) return;

      await this.db.from('message_events').insert({
        message_id: inserted.id,
        event_type: 'message.received',
        event_payload: {
          from: msg.from,
          chat_name: msg.chatName ?? null,
          phone_number: msg.phoneNumber ?? null,
          external_message_id: msg.externalMessageId,
          message_type: msg.messageType,
          media_type: msg.mediaType ?? null,
          media_url: msg.mediaUrl ?? null,
          file_name: msg.fileName ?? null,
          caption: msg.caption ?? null,
        },
      });

      await dispatchWebhookEvent(this.db, null, 'message.received', {
        message_id: inserted.id,
        sender_id: msg.senderId,
        from: msg.from,
        chat_name: msg.chatName ?? null,
        phone_number: msg.phoneNumber ?? null,
        participant_name: msg.participantName ?? null,
        message_type: msg.messageType,
        text: msg.text ?? null,
        media_type: msg.mediaType ?? null,
        media_url: msg.mediaUrl ?? null,
        mime_type: msg.mimeType ?? null,
        file_name: msg.fileName ?? null,
        caption: msg.caption ?? null,
        file_size: msg.fileSize ?? null,
      });
    });
  }
}
