import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { IncomingMessageEvent, WhatsAppProvider } from '@numa/transport';
import { EventListener } from '../src/modules/event-listener.js';
import { isAuthorizedInternalRequest } from '../src/server.js';

const LINE = 'sender-1';
const LID = '123456789012345@lid';
const GROUP = '120363000000000000@g.us';

type Row = Record<string, unknown>;

/** Runs one message through EventListener against a small in-memory stand-in for Supabase. */
async function deliver(
  event: Partial<IncomingMessageEvent>,
  keys: Array<{ application_id: string; sender_ids: string[]; revoked_at?: string }> = [
    { application_id: 'app-1', sender_ids: [LINE] },
  ],
) {
  const inserted: Record<string, Row[]> = {};
  const deliveries: Array<{ endpoint: string; data: Row }> = [];
  const tables: Record<string, Row[]> = {
    webhook_endpoints: ['app-1', 'app-2'].map((app) => ({
      id: `ep-${app}`,
      application_id: app,
      enabled: true,
      subscribed_events: ['message.received', 'message.sent'],
    })),
    api_keys: keys.map((k) => ({
      application_id: k.application_id,
      permissions: { sender_ids: k.sender_ids },
      revoked_at: k.revoked_at ?? null,
    })),
  };
  const contains = (actual: unknown, wanted: unknown): boolean =>
    Array.isArray(wanted)
      ? wanted.every((w) => (actual as unknown[]).includes(w))
      : Object.entries(wanted as Row).every(([k, v]) => contains((actual as Row)[k], v));

  const db = {
    from: (table: string) => {
      let rows = tables[table] ?? [];
      const query = {
        select: () => query,
        insert: (row: Row) => {
          (inserted[table] ??= []).push(row);
          rows = [{ id: 'msg-1' }];
          return query;
        },
        eq: (col: string, val: unknown) => {
          rows = rows.filter((r) => r[col] === val);
          return query;
        },
        is: (col: string, val: unknown) => query.eq(col, val),
        contains: (col: string, val: unknown) => {
          rows = rows.filter((r) => contains(r[col], val));
          return query;
        },
        maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
        then: (resolve: (r: unknown) => void) => resolve({ data: rows, error: null }),
      };
      return query;
    },
    rpc: async (_name: string, args: { p_endpoint_id: string; p_payload: { data: Row } }) => {
      deliveries.push({ endpoint: args.p_endpoint_id, data: args.p_payload.data });
      return { data: null, error: null };
    },
  } as unknown as SupabaseClient;

  let handler: (e: IncomingMessageEvent) => void | Promise<void> = () => {};
  new EventListener(db, {
    onConnectionUpdate: () => {},
    onIncomingMessage: (h: typeof handler) => {
      handler = h;
    },
  } as unknown as WhatsAppProvider).register();
  await handler({
    senderId: LINE,
    externalMessageId: 'wa-1',
    from: LID,
    isGroup: false,
    messageType: 'text',
    text: 'hi',
    receivedAt: new Date().toISOString(),
    ...event,
  });
  return { deliveries, inserted };
}

describe('message webhooks', () => {
  it('sends the phone number in from and keeps the raw chat ID in storage', async () => {
    const { deliveries, inserted } = await deliver({ phoneNumber: '+2348012345678', lid: LID });
    const { data } = deliveries[0];
    assert.equal(data.from, '+2348012345678');
    assert.equal(data.phone_number, '+2348012345678');
    assert.equal(data.lid, LID);
    assert.equal(data.chat_id, LID);
    assert.equal(data.is_group, false);
    assert.equal('to' in data, false);
    assert.equal(inserted.messages[0].recipient, LID);
  });

  it('sends null, never an ID, when the number is unknown', async () => {
    const { data } = (await deliver({ lid: LID })).deliveries[0];
    assert.equal(data.from, null);
    assert.equal(data.lid, LID);
    assert.equal(data.chat_id, LID);
  });

  it('uses the author in from and the group in chat_id for group messages', async () => {
    const { data } = (
      await deliver({ from: GROUP, isGroup: true, phoneNumber: '+2348012345678', lid: LID })
    ).deliveries[0];
    assert.equal(data.from, '+2348012345678');
    assert.equal(data.chat_id, GROUP);
    assert.equal(data.is_group, true);
  });

  it('adds a usable recipient to message.sent', async () => {
    const known = await deliver({ fromMe: true, externalMessageId: '', phoneNumber: '+2348012345678' });
    assert.equal(known.deliveries[0].data.to, '+2348012345678');
    const unknown = await deliver({ fromMe: true, externalMessageId: '' });
    assert.equal(unknown.deliveries[0].data.from, null);
    assert.equal(unknown.deliveries[0].data.to, LID);
    const group = await deliver({ fromMe: true, externalMessageId: '', from: GROUP, isGroup: true });
    assert.equal(group.deliveries[0].data.from, GROUP);
    assert.equal(group.deliveries[0].data.to, GROUP);
  });

  it('only reaches apps with an active key for the sender', async () => {
    const { deliveries } = await deliver({}, [
      { application_id: 'app-1', sender_ids: [LINE] },
      { application_id: 'app-2', sender_ids: ['another-line'] },
    ]);
    assert.deepEqual(deliveries.map((d) => d.endpoint), ['ep-app-1']);

    const none = await deliver({}, [
      { application_id: 'app-1', sender_ids: [] },
      { application_id: 'app-2', sender_ids: [LINE], revoked_at: '2026-01-01' },
    ]);
    assert.equal(none.deliveries.length, 0);
  });
});

describe('@numa/worker internal auth', () => {
  it('accepts valid x-numa-internal-secret or Bearer token', () => {
    assert.equal(
      isAuthorizedInternalRequest({ 'x-numa-internal-secret': 'sec-123' }, 'sec-123'),
      true,
    );
    assert.equal(
      isAuthorizedInternalRequest({ authorization: 'Bearer sec-123' }, 'sec-123'),
      true,
    );
  });

  it('rejects missing or invalid internal secret', () => {
    assert.equal(isAuthorizedInternalRequest({}, 'sec-123'), false);
    assert.equal(
      isAuthorizedInternalRequest({ 'x-numa-internal-secret': 'wrong' }, 'sec-123'),
      false,
    );
  });
});
