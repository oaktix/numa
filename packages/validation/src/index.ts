import { z } from 'zod';

export const phoneE164Schema = z
  .string()
  .trim()
  .regex(/^\+?[1-9]\d{6,14}$/, 'Recipient must be a valid international phone number');

export const sendOutboundMessageSchema = z.object({
  sender_id: z.string().uuid('sender_id must be a valid UUID'),
  to: phoneE164Schema,
  type: z.literal('text'),
  text: z.string().min(1, 'text cannot be empty').max(4096, 'text exceeds 4096 characters'),
  idempotency_key: z.string().min(1).max(128).optional(),
  metadata: z.record(z.unknown()).optional(),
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
