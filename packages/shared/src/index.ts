export type ConnectionStatus =
  | 'disconnected'
  | 'pairing_required'
  | 'pairing_in_progress'
  | 'connected'
  | 'connection_lost'
  | 'reconnecting'
  | 'logged_out'
  | 'error';

export type MessageStatus =
  | 'queued'
  | 'processing'
  | 'accepted'
  | 'sent'
  | 'delivered'
  | 'read'
  | 'failed'
  | 'unknown';

export type MessageDirection = 'outbound' | 'inbound';
export type MessageType = 'text' | 'image' | 'document' | 'video' | 'audio' | 'unknown';

export type WebhookEventType =
  | 'message.queued'
  | 'message.processing'
  | 'message.sent'
  | 'message.delivered'
  | 'message.read'
  | 'message.failed'
  | 'message.received'
  | 'sender.connected'
  | 'sender.disconnected';

export type ApiErrorCode =
  | 'invalid_api_key'
  | 'unauthorized_sender'
  | 'sender_not_found'
  | 'sender_disconnected'
  | 'invalid_recipient'
  | 'invalid_payload'
  | 'missing_sender_id'
  | 'duplicate_request'
  | 'internal_error';

export class NumaApiError extends Error {
  constructor(
    public readonly code: ApiErrorCode,
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'NumaApiError';
  }
}

export interface WebhookEventPayload {
  event: WebhookEventType;
  event_id: string;
  created_at: string;
  data: Record<string, unknown>;
}
