#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { NumaMcpClient } from './client.js';

const baseUrl = process.env.NUMA_BASE_URL ?? 'http://localhost:3000';
const apiKey = process.env.NUMA_API_KEY ?? '';

const client = new NumaMcpClient({ baseUrl, apiKey });

const server = new McpServer({
  name: 'numa-whatsapp',
  version: '1.0.0',
});

function okJson(data: unknown) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
  };
}

server.tool(
  'numa_health',
  'Check whether the Numa WhatsApp Gateway API is online and reachable.',
  {},
  async () => okJson(await client.health()),
);

server.tool(
  'numa_list_senders',
  'List all WhatsApp sender numbers authorized for the configured Numa API key.',
  {},
  async () => okJson(await client.listSenders()),
);

server.tool(
  'numa_get_sender',
  'Check the live connection status (connected, disconnected, pairing_required, etc.) of a specific WhatsApp sender.',
  {
    sender_id: z.string().uuid().describe('UUID of the WhatsApp sender'),
  },
  async ({ sender_id }) => okJson(await client.getSender(sender_id)),
);

server.tool(
  'numa_send_message',
  'Send an outbound WhatsApp text or media message through a specific Numa sender_id.',
  {
    sender_id: z.string().uuid().describe('UUID of the connected WhatsApp sender to send from'),
    to: z
      .string()
      .min(3)
      .describe('Recipient phone in E.164 format (e.g. +2348012345678) or WhatsApp group JID'),
    type: z
      .enum(['text', 'image', 'video', 'audio', 'document'])
      .default('text')
      .describe('Message type (text or media)'),
    text: z.string().max(4096).optional().describe('Text message body (required for type="text")'),
    media_url: z.string().url().optional().describe('Public/signed URL of media (required for media types)'),
    caption: z.string().max(1024).optional().describe('Optional caption for image/video/document'),
    file_name: z.string().max(255).optional().describe('Optional file name for document'),
    idempotency_key: z
      .string()
      .optional()
      .describe('Optional unique key to prevent duplicate sends on retry'),
  },
  async ({ sender_id, to, type, text, media_url, caption, file_name, idempotency_key }) =>
    okJson(
      await client.sendMessage({
        sender_id,
        to,
        type,
        text,
        media_url,
        caption,
        file_name,
        idempotency_key,
      }),
    ),
);

server.tool(
  'numa_list_messages',
  'Retrieve recent inbound and outbound WhatsApp messages for this application.',
  {
    limit: z.number().int().min(1).max(100).default(20).describe('Max messages to return'),
    offset: z.number().int().min(0).default(0).describe('Pagination offset'),
  },
  async ({ limit, offset }) => okJson(await client.listMessages(limit, offset)),
);

server.tool(
  'numa_get_message',
  'Retrieve status and delivery details for a single WhatsApp message by ID.',
  {
    message_id: z.string().uuid().describe('UUID of the message'),
  },
  async ({ message_id }) => okJson(await client.getMessage(message_id)),
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('[numa-mcp] Fatal error:', err);
  process.exit(1);
});
