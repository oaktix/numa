import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import type { WASocket } from 'baileys';
import { deriveMasterKey } from '@numa/database';
import { BaileysProvider, type DatabaseAuthStore } from '../src/index.js';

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
