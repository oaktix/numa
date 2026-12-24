import { z } from 'zod';

export const phoneE164Schema = z
  .string()
  .trim()
  .refine(
    (v) => /^\+?[1-9]\d{6,14}$/.test(v) || /^[\d-]+@(s\.whatsapp\.net|g\.us|lid)$/.test(v),
    'Recipient must be a valid international phone number or WhatsApp JID',
  );

export const sendOutboundMessageSchema = z
  .object({
    sender_id: z.string().uuid('sender_id must be a valid UUID'),
    to: phoneE164Schema,
    type: z.enum(['text', 'image', 'document', 'video', 'audio']),
    text: z.string().max(4096, 'text exceeds 4096 characters').optional(),
    media_url: z.string().url('media_url must be a valid URL').optional(),
    caption: z.string().max(1024).optional(),
    mime_type: z.string().max(128).optional(),
    file_name: z.string().max(255).optional(),
    idempotency_key: z.string().min(1).max(128).optional(),
    metadata: z.record(z.unknown()).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.type === 'text' && (!val.text || val.text.trim().length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'text is required when type is "text"',
        path: ['text'],
      });
    }
    if (val.type !== 'text' && !val.media_url) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'media_url is required for media messages',
        path: ['media_url'],
      });
    }
  });

export type SendOutboundMessageInput = z.infer<typeof sendOutboundMessageSchema>;

export const createSenderSchema = z.object({
  name: z.string().trim().min(1).max(100),
});

export const createApiKeySchema = z.object({
  application_id: z.string().uuid(),
  sender_ids: z.array(z.string().uuid()).default([]),
});

export const webhookEventsList = [
  'message.queued',
  'message.processing',
  'message.sent',
  'message.delivered',
  'message.read',
  'message.failed',
  'message.received',
  'sender.connected',
  'sender.disconnected',
] as const;

export const createWebhookEndpointSchema = z.object({
  application_id: z.string().uuid(),
  url: z.string().url(),
  subscribed_events: z.array(z.enum(webhookEventsList)).min(1),
});
