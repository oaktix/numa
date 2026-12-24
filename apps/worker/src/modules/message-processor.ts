import type { SupabaseClient } from '@supabase/supabase-js';
import { deleteQueueMessage, readQueue } from '@numa/database';
import type { MediaPayload, WhatsAppProvider } from '@numa/transport';
import { dispatchWebhookEvent } from './webhook-fanout.js';

interface OutboundQueueJob {
  message_id: string;
  sender_id: string;
  application_id: string | null;
}

const MAX_RETRIES = 2;

interface MessageContent {
  text?: string;
  mediaType?: 'image' | 'video' | 'audio' | 'document';
  mediaUrl?: string;
  mimeType?: string;
  fileName?: string;
  caption?: string;
  fileSize?: number;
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
      .select('id, recipient, content, status, error_message')
      .eq('id', message_id)
      .maybeSingle();

    if (!msg || msg.status !== 'queued') {
      await deleteQueueMessage(this.db, 'outbound_messages', queueMsgId);
      return;
    }

    const currentAttempt = Number(msg.error_message?.match(/attempt (\d+)/)?.[1] ?? 0) + 1;

    await this.db
      .from('messages')
      .update({
        status: 'processing',
        updated_at: new Date().toISOString(),
      })
      .eq('id', message_id);

    try {
      const content = (msg.content as MessageContent) ?? {};
      const result = content.mediaType && content.mediaUrl
        ? await this.sendMedia(sender_id, msg.recipient, content)
        : await this.provider.sendTextMessage(sender_id, msg.recipient, content.text ?? '');

      const nextStatus = result.accepted ? 'sent' : 'unknown';
      await this.db
        .from('messages')
        .update({
          status: nextStatus,
          external_message_id: result.externalMessageId || null,
          error_message: null,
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
          external_message_id: result.externalMessageId,
        });
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);

      if (currentAttempt <= MAX_RETRIES) {
        await this.db
          .from('messages')
          .update({
            status: 'queued',
            error_message: `${errMsg} (attempt ${currentAttempt})`,
            updated_at: new Date().toISOString(),
          })
          .eq('id', message_id);
        return;
      }

      await this.db
        .from('messages')
        .update({
          status: 'failed',
          error_code: 'send_failed',
          error_message: `${errMsg} (attempt ${currentAttempt})`,
          updated_at: new Date().toISOString(),
        })
        .eq('id', message_id);

      await this.db.from('message_events').insert({
        message_id,
        event_type: 'message.failed',
        event_payload: { error: errMsg, attempts: currentAttempt },
      });

      await dispatchWebhookEvent(this.db, application_id, 'message.failed', {
        message_id,
        sender_id,
        error: errMsg,
        attempts: currentAttempt,
      });
    } finally {
      await deleteQueueMessage(this.db, 'outbound_messages', queueMsgId);
    }
  }

  private async sendMedia(
    senderId: string,
    to: string,
    content: MessageContent,
  ): Promise<{ externalMessageId: string; accepted: boolean }> {
    const media: MediaPayload = {
      type: content.mediaType as 'image' | 'video' | 'audio' | 'document',
      urlOrBuffer: content.mediaUrl ?? '',
      mimetype: content.mimeType,
      fileName: content.fileName,
      caption: content.caption,
    };
    const result = await this.provider.sendMediaMessage(senderId, to, media);
    return { externalMessageId: result.externalMessageId, accepted: result.accepted };
  }
}
