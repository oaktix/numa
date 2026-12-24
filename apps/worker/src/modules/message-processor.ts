import type { SupabaseClient } from '@supabase/supabase-js';
import { deleteQueueMessage, readQueue } from '@numa/database';
import type { WhatsAppProvider } from '@numa/transport';
import { dispatchWebhookEvent } from './webhook-fanout.js';

interface OutboundQueueJob {
  message_id: string;
  sender_id: string;
  application_id: string | null;
}

export class MessageProcessor {
  constructor(
    private readonly db: SupabaseClient,
    private readonly provider: WhatsAppProvider,
  ) {}

  async processNextBatch(batchSize = 5): Promise<number> {
    const jobs = await readQueue<OutboundQueueJob>(this.db, 'outbound_messages', 30, batchSize);
    for (const job of jobs) {
      await this.handleJob(job.msg_id, job.message);
    }
    return jobs.length;
  }

  private async handleJob(queueMsgId: number, payload: OutboundQueueJob): Promise<void> {
    const { message_id, sender_id, application_id } = payload;

    const { data: msg } = await this.db
      .from('messages')
      .select('id, recipient, message_type, content, status')
      .eq('id', message_id)
      .maybeSingle();

    if (!msg || msg.status !== 'queued') {
      await deleteQueueMessage(this.db, 'outbound_messages', queueMsgId);
      return;
    }

    await this.db
      .from('messages')
      .update({ status: 'processing', updated_at: new Date().toISOString() })
      .eq('id', message_id);

    try {
      const content = (msg.content ?? {}) as {
        text?: string;
        caption?: string;
        media_url?: string;
        mime_type?: string;
        file_name?: string;
        media?: { url?: string; mimeType?: string; fileName?: string; caption?: string };
      };

      const msgType = msg.message_type as 'text' | 'image' | 'video' | 'audio' | 'document';
      let result;

      if (msgType === 'text') {
        result = await this.provider.sendTextMessage(sender_id, msg.recipient, content.text ?? '');
      } else {
        const mediaUrl = content.media_url ?? content.media?.url;
        if (!mediaUrl) {
          throw new Error(`Missing media_url for outbound ${msgType} message.`);
        }
        result = await this.provider.sendMediaMessage(sender_id, msg.recipient, {
          type: msgType,
          urlOrBuffer: mediaUrl,
          mimetype: content.mime_type ?? content.media?.mimeType,
          caption: content.caption ?? content.media?.caption ?? content.text,
          fileName: content.file_name ?? content.media?.fileName,
        });
      }

      const nextStatus = result.accepted ? 'sent' : 'unknown';
      console.log(
        `[MessageProcessor] Outbound ${message_id} (${msgType}) -> ${msg.recipient}: status=${nextStatus} extId=${result.externalMessageId}`,
      );
      await this.db
        .from('messages')
        .update({
          status: nextStatus,
          external_message_id: result.externalMessageId || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', message_id);

      await this.db.from('message_events').insert({
        message_id,
        event_type: nextStatus === 'sent' ? 'message.sent' : 'message.unknown',
        event_payload: { external_message_id: result.externalMessageId },
      });

      if (nextStatus === 'sent') {
        await dispatchWebhookEvent(this.db, application_id, 'message.sent', {
          message_id,
          sender_id,
          to: msg.recipient,
          message_type: msgType,
          external_message_id: result.externalMessageId,
        });
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      console.error(`[MessageProcessor] Outbound ${message_id} failed:`, errMsg);
      await this.db
        .from('messages')
        .update({
          status: 'failed',
          error_code: 'send_failed',
          error_message: errMsg,
          updated_at: new Date().toISOString(),
        })
        .eq('id', message_id);

      await this.db.from('message_events').insert({
        message_id,
        event_type: 'message.failed',
        event_payload: { error: errMsg },
      });

      await dispatchWebhookEvent(this.db, application_id, 'message.failed', {
        message_id,
        sender_id,
        error: errMsg,
      });
    } finally {
      await deleteQueueMessage(this.db, 'outbound_messages', queueMsgId);
    }
  }
}
