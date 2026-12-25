import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import type { WASocket } from 'baileys';
import { deriveMasterKey } from '@numa/database';
import {
  BaileysProvider,
  type DatabaseAuthStore,
  type IncomingMessageEvent,
} from '../src/index.js';

function createInMemoryStore(): DatabaseAuthStore {
  const creds = new Map<string, string>();
  const keys = new Map<string, string>();
  return {
    getCredentials: async (id) => creds.get(id) ?? null,
    saveCredentials: async (id, c) => {
      creds.set(id, c);
    },
    getSignalKeys: async (id, t, ids) => {
      const out: Record<string, string> = {};
      for (const k of ids) {
        const v = keys.get(`${id}:${t}:${k}`);
        if (v) out[k] = v;
      }
      return out;
    },
    setSignalKeys: async (id, entries) => {
      for (const e of entries) {
        const key = `${id}:${e.keyType}:${e.keyId}`;
        if (e.encryptedValue === null) keys.delete(key);
        else keys.set(key, e.encryptedValue);
      }
    },
    listPersistedSenderIds: async () => Array.from(creds.keys()),
    deleteSession: async (id) => {
      creds.delete(id);
    },
  };
}

const OWN_PN = '2348000000001@s.whatsapp.net';
const OWN_LID = '900000000000001@lid';
const PN = '2348012345678@s.whatsapp.net';
const PHONE = '+2348012345678';
const LID = '123456789012345@lid';
const GROUP = '120363000000000000@g.us';

async function createInbox(getPNForLID: (lid: string) => Promise<string | null> = async () => null) {
  const ev = new EventEmitter();
  const factory = (() => ({
    ev,
    user: { id: '2348000000001:1@s.whatsapp.net', lid: '900000000000001:1@lid' },
    signalRepository: { lidMapping: { getPNForLID } },
    groupMetadata: async () => ({ subject: 'Team' }),
    end: () => {},
  })) as unknown as typeof import('baileys').default;
  const provider = new BaileysProvider({
    authStore: createInMemoryStore(),
    masterKey: deriveMasterKey('numa-transport-test-key-123'),
    socketFactory: factory,
  });
  let resolveNext: (event: IncomingMessageEvent) => void = () => {};
  provider.onIncomingMessage((event) => resolveNext(event));
  await provider.createSession('s1');

  let n = 0;
  return {
    ev,
    receive: (key: Record<string, unknown>) =>
      new Promise<IncomingMessageEvent>((resolve) => {
        resolveNext = resolve;
        ev.emit('messages.upsert', {
          type: 'notify',
          messages: [
            {
              key: { id: `m${++n}`, fromMe: false, ...key },
              message: { conversation: 'hi' },
              messageTimestamp: Math.floor(Date.now() / 1000),
            },
          ],
        });
      }),
  };
}

describe('sender phone number resolution', () => {
  it('reads the number from the chat JID and the LID from the alt JID', async () => {
    const inbox = await createInbox();
    const event = await inbox.receive({ remoteJid: PN, remoteJidAlt: LID });
    assert.equal(event.phoneNumber, PHONE);
    assert.equal(event.lid, LID);
    assert.equal(event.isGroup, false);
  });

  it('uses remoteJidAlt for LID chats, then remembers it', async () => {
    const inbox = await createInbox();
    const first = await inbox.receive({ remoteJid: LID, remoteJidAlt: PN });
    assert.equal(first.phoneNumber, PHONE);
    assert.equal(first.lid, LID);
    assert.equal(first.from, LID);
    const second = await inbox.receive({ remoteJid: LID });
    assert.equal(second.phoneNumber, PHONE);
  });

  it('falls back to the Baileys LID mapping and strips the device suffix', async () => {
    const inbox = await createInbox(async (lid) =>
      lid === LID ? '2348012345678:12@s.whatsapp.net' : null,
    );
    const event = await inbox.receive({ remoteJid: LID });
    assert.equal(event.phoneNumber, PHONE);
  });

  it('learns numbers from synced contacts', async () => {
    const inbox = await createInbox();
    inbox.ev.emit('contacts.upsert', [{ id: LID, phoneNumber: PN }]);
    assert.equal((await inbox.receive({ remoteJid: LID })).phoneNumber, PHONE);
  });

  it('still delivers the message when the number is unknown or lookup fails', async () => {
    const unknown = await (await createInbox()).receive({ remoteJid: LID });
    assert.equal(unknown.phoneNumber, undefined);
    assert.equal(unknown.lid, LID);

    const failing = await createInbox(async () => {
      throw new Error('db down');
    });
    const event = await failing.receive({ remoteJid: LID });
    assert.equal(event.phoneNumber, undefined);
    assert.equal(event.text, 'hi');
  });

  it('identifies the author of a group message', async () => {
    const inbox = await createInbox();
    const event = await inbox.receive({ remoteJid: GROUP, participant: LID, participantAlt: PN });
    assert.equal(event.from, GROUP);
    assert.equal(event.isGroup, true);
    assert.equal(event.phoneNumber, PHONE);
    assert.equal(event.lid, LID);
  });

  it('never attributes the linked line number to a contact', async () => {
    const inbox = await createInbox();
    const sent = await inbox.receive({ fromMe: true, remoteJid: LID, remoteJidAlt: OWN_PN });
    assert.equal(sent.phoneNumber, undefined);
    const reply = await inbox.receive({ remoteJid: LID });
    assert.equal(reply.phoneNumber, undefined);

    const sentToPn = await inbox.receive({ fromMe: true, remoteJid: PN, remoteJidAlt: OWN_LID });
    assert.equal(sentToPn.phoneNumber, PHONE);
    assert.equal(sentToPn.lid, undefined);
  });
});

describe('@numa/transport', () => {
  it('isolates sessions and tracks connection status', async () => {
    const store = createInMemoryStore();
    const key = deriveMasterKey('numa-transport-test-key-123');
    const sockets: EventEmitter[] = [];
    const factory = (() => {
      const ev = new EventEmitter();
      sockets.push(ev);
      return {
        ev,
        user: { id: '2348000000001:1@s.whatsapp.net' },
        sendMessage: async () => ({ key: { id: 'm1' } }),
        end: () => {},
      } as unknown as WASocket;
    }) as unknown as typeof import('baileys').default;

    const provider = new BaileysProvider({ authStore: store, masterKey: key, socketFactory: factory });
    await provider.createSession('s1');
    sockets[0].emit('connection.update', { connection: 'open' });
    assert.equal(provider.getConnectionStatus('s1'), 'connected');
    assert.equal(provider.getConnectionStatus('s2'), 'disconnected');
  });
});
