import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { WASocket } from 'baileys';
import { decryptString, deriveMasterKey, encryptString } from '../src/crypto.js';
import { BaileysProvider } from '../src/provider/baileys-provider.js';
import { PocSessionManager, getMemorySnapshot } from '../src/session-manager.js';
import { SqliteAuthStore, useDatabaseAuthState } from '../src/store/auth-store.js';

function createTempDbPath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'numa-poc-'));
  return path.join(dir, 'test.db');
}

/**
 * Creates an in-memory mock WASocket for deterministic multi-session,
 * restart-restoration, and failure-isolation testing.
 */
function createMockSocketFactory(options?: {
  onCreate?: (senderTag: number, ev: EventEmitter) => void;
  failSendForCall?: number;
}) {
  let callCount = 0;
  const sockets: Array<{ ev: EventEmitter; sent: Array<{ jid: string; text: string }> }> = [];

  const factory = (() => {
    callCount++;
    const idx = callCount;
    const ev = new EventEmitter();
    const sent: Array<{ jid: string; text: string }> = [];
    const sock = {
      ev,
      user: { id: `234800000000${idx}:1@s.whatsapp.net` },
      sendMessage: async (jid: string, content: { text: string }) => {
        if (options?.failSendForCall === idx) {
          throw new Error(`Simulated send failure on socket #${idx}`);
        }
        sent.push({ jid, text: content.text });
        return { key: { id: `msg-${idx}-${sent.length}` } };
      },
      requestPairingCode: async (phone: string) => `PAIR-${phone.slice(-4)}`,
      end: () => {
        ev.emit('connection.update', { connection: 'close' });
      },
    } as unknown as WASocket;

    sockets.push({ ev, sent });
    options?.onCreate?.(idx, ev);
    return sock;
  }) as unknown as typeof import('baileys').default;

  return { factory, sockets };
}

describe('Numa Phase 1 PoC', () => {
  it('encrypts and decrypts credentials with AES-256-GCM', () => {
    const key = deriveMasterKey('numa-test-master-secret-12345');
    const secretJson = JSON.stringify({ registrationId: 42, noiseKey: 'abc' });
    const { ciphertext, version } = encryptString(secretJson, key);

    assert.equal(version, 1);
    assert.notEqual(ciphertext, secretJson);
    assert.equal(decryptString(ciphertext, key), secretJson);
  });

  it('persists encrypted Baileys auth state across worker restarts (no filesystem auth)', async () => {
    const dbPath = createTempDbPath();
    const key = deriveMasterKey('numa-test-master-secret-12345');

    // Worker Run 1: create two sessions and mutate creds + Signal keys
    const store1 = new SqliteAuthStore(dbPath);
    const s1 = await useDatabaseAuthState(store1, 'sender-1', key);
    const s2 = await useDatabaseAuthState(store1, 'sender-2', key);

    s1.state.creds.me = { id: '2348011111111:1@s.whatsapp.net', name: 'Sender One' };
    s2.state.creds.me = { id: '2348022222222:1@s.whatsapp.net', name: 'Sender Two' };
    await s1.saveCreds();
    await s2.saveCreds();

    await s1.state.keys.set({
      'pre-key': {
        '1': { public: Buffer.from('pub1'), private: Buffer.from('priv1') },
      },
    });
    store1.close();

    // Verify raw DB rows are encrypted (do not contain plaintext phone numbers)
    const storeCheck = new SqliteAuthStore(dbPath);
    const rawCreds = await storeCheck.getCredentials('sender-1');
    assert.ok(rawCreds);
    assert.equal(rawCreds.includes('2348011111111'), false);

    // Worker Run 2: restore both sessions from DB
    const ids = await storeCheck.listPersistedSenderIds();
    assert.deepEqual(ids.sort(), ['sender-1', 'sender-2']);

    const r1 = await useDatabaseAuthState(storeCheck, 'sender-1', key);
    const r2 = await useDatabaseAuthState(storeCheck, 'sender-2', key);

    assert.equal(r1.state.creds.me?.id, '2348011111111:1@s.whatsapp.net');
    assert.equal(r2.state.creds.me?.id, '2348022222222:1@s.whatsapp.net');

    const restoredPreKey = await r1.state.keys.get('pre-key', ['1']);
    assert.ok(restoredPreKey['1']);
    assert.equal(Buffer.from(restoredPreKey['1'].public).toString(), 'pub1');

    storeCheck.close();
  });

  it('supports two independent sessions, inbound/outbound messages, restart restore, and failure isolation', async () => {
    const dbPath = createTempDbPath();
    const key = deriveMasterKey('numa-test-master-secret-12345');
    const store1 = new SqliteAuthStore(dbPath);

    const mock1 = createMockSocketFactory();
    const provider1 = new BaileysProvider({
      authStore: store1,
      masterKey: key,
      socketFactory: mock1.factory,
    });
    const manager1 = new PocSessionManager(provider1, store1);

    const inbound: Array<{ senderId: string; text?: string }> = [];
    provider1.onIncomingMessage((ev) => {
      inbound.push({ senderId: ev.senderId, text: ev.text });
    });

    await manager1.connectSender('sender-1');
    await manager1.connectSender('sender-2');

    // Simulate both sessions authenticating & persisting creds
    mock1.sockets[0].ev.emit('creds.update', {});
    mock1.sockets[1].ev.emit('creds.update', {});
    mock1.sockets[0].ev.emit('connection.update', { connection: 'open' });
    mock1.sockets[1].ev.emit('connection.update', { connection: 'open' });

    // Wait microtasks for async creds.update
    await new Promise((r) => setTimeout(r, 30));

    assert.equal(manager1.getStatus('sender-1'), 'connected');
    assert.equal(manager1.getStatus('sender-2'), 'connected');

    // Outbound on both independent sessions
    const res1 = await manager1.sendText('sender-1', '+2348099999999', 'Hello from 1');
    const res2 = await manager1.sendText('sender-2', '+2348088888888', 'Hello from 2');
    assert.equal(res1.accepted, true);
    assert.equal(res2.accepted, true);

    // Inbound on both independent sessions
    mock1.sockets[0].ev.emit('messages.upsert', {
      type: 'notify',
      messages: [
        {
          key: { id: 'in-1', fromMe: false, remoteJid: '2348099999999@s.whatsapp.net' },
          message: { conversation: 'Reply to 1' },
        },
      ],
    });
    mock1.sockets[1].ev.emit('messages.upsert', {
      type: 'notify',
      messages: [
        {
          key: { id: 'in-2', fromMe: false, remoteJid: '2348088888888@s.whatsapp.net' },
          message: { extendedTextMessage: { text: 'Reply to 2' } },
        },
      ],
    });

    await new Promise((r) => setTimeout(r, 20));
    assert.deepEqual(inbound, [
      { senderId: 'sender-1', text: 'Reply to 1' },
      { senderId: 'sender-2', text: 'Reply to 2' },
    ]);

    // Failure isolation: logged_out on sender-1 must NOT affect sender-2
    mock1.sockets[0].ev.emit('connection.update', {
      connection: 'close',
      lastDisconnect: { error: { output: { statusCode: 401 } } },
    });
    await new Promise((r) => setTimeout(r, 20));

    assert.equal(manager1.getStatus('sender-1'), 'logged_out');
    assert.equal(manager1.getStatus('sender-2'), 'connected');

    // Simulate worker restart
    await manager1.disconnectAll();
    store1.close();

    const store2 = new SqliteAuthStore(dbPath);
    const mock2 = createMockSocketFactory();
    const provider2 = new BaileysProvider({
      authStore: store2,
      masterKey: key,
      socketFactory: mock2.factory,
    });
    const manager2 = new PocSessionManager(provider2, store2);

    const restored = await manager2.restoreAllPersistedSessions();
    assert.deepEqual(restored.sort(), ['sender-1', 'sender-2']);

    mock2.sockets[0].ev.emit('connection.update', { connection: 'open' });
    mock2.sockets[1].ev.emit('connection.update', { connection: 'open' });
    assert.equal(manager2.getStatus('sender-1'), 'connected');
    assert.equal(manager2.getStatus('sender-2'), 'connected');

    const mem = getMemorySnapshot(2);
    assert.ok(mem.rssMb > 0 && mem.rssMb < 512);

    await manager2.disconnectAll();
    store2.close();
  });
});
