import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { deriveMasterKey, generateApiKey } from '@numa/database';
import { BaileysProvider, type DatabaseAuthStore } from '@numa/transport';

export const DEMO_ADMIN_EMAIL = 'admin@numa.local';
export const DEMO_ADMIN_PASSWORD = 'numa-admin-2026';
export const DEMO_ADMIN_TOKEN = 'numa-local-demo-admin';

export function isLocalDemoMode(): boolean {
  const hasSecret = Boolean(
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
  return !process.env.SUPABASE_URL || !hasSecret;
}

export interface DemoSender {
  id: string;
  name: string;
  phone_number: string | null;
  connection_status: string;
  last_connected_at: string | null;
  last_disconnected_at: string | null;
  created_at: string;
  session_state: { qr?: string | null } | null;
  last_error: string | null;
}

export interface DemoMessage {
  id: string;
  sender_id: string;
  recipient: string;
  direction: 'outbound' | 'inbound';
  status: string;
  content: { text?: string; chatName?: string; phoneNumber?: string; participantName?: string };
  external_message_id?: string | null;
  created_at: string;
}

export interface DemoApiKey {
  id: string;
  application_id: string;
  key_prefix: string;
  permissions: { sender_ids?: string[] };
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

export interface DemoWebhookEndpoint {
  id: string;
  application_id: string;
  url: string;
  subscribed_events: string[];
  enabled: boolean;
  created_at: string;
}

export interface DemoWebhookDelivery {
  id: string;
  endpoint_id: string;
  event_id: string;
  event_type: string;
  status: string;
  attempt_count: number;
  response_code: number | null;
  created_at: string;
}

export interface DemoAuditLog {
  id: string;
  action: string;
  resource_type: string;
  created_at: string;
}

class LocalSqliteAuthStore implements DatabaseAuthStore {
  private readonly db: DatabaseSync;

  constructor(dbPath: string) {
    this.db = new DatabaseSync(dbPath);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS wa_session_credentials (
        sender_id TEXT PRIMARY KEY,
        encrypted_credentials TEXT NOT NULL,
        encryption_version INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS wa_signal_keys (
        sender_id TEXT NOT NULL,
        key_type TEXT NOT NULL,
        key_id TEXT NOT NULL,
        encrypted_value TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (sender_id, key_type, key_id)
      );
    `);
  }

  async getCredentials(senderId: string): Promise<string | null> {
    const row = this.db
      .prepare('SELECT encrypted_credentials FROM wa_session_credentials WHERE sender_id = ?')
      .get(senderId) as { encrypted_credentials: string } | undefined;
    return row ? row.encrypted_credentials : null;
  }

  async saveCredentials(senderId: string, encryptedCredentials: string, version: number): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO wa_session_credentials (sender_id, encrypted_credentials, encryption_version, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(sender_id) DO UPDATE SET
           encrypted_credentials = excluded.encrypted_credentials,
           encryption_version = excluded.encryption_version,
           updated_at = excluded.updated_at`,
      )
      .run(senderId, encryptedCredentials, version, new Date().toISOString());
  }

  async getSignalKeys(senderId: string, keyType: string, keyIds: string[]): Promise<Record<string, string>> {
    if (keyIds.length === 0) return {};
    const placeholders = keyIds.map(() => '?').join(',');
    const rows = this.db
      .prepare(
        `SELECT key_id, encrypted_value FROM wa_signal_keys
         WHERE sender_id = ? AND key_type = ? AND key_id IN (${placeholders})`,
      )
      .all(senderId, keyType, ...keyIds) as Array<{ key_id: string; encrypted_value: string }>;
    const out: Record<string, string> = {};
    for (const r of rows) out[r.key_id] = r.encrypted_value;
    return out;
  }

  async setSignalKeys(
    senderId: string,
    entries: Array<{ keyType: string; keyId: string; encryptedValue: string | null }>,
  ): Promise<void> {
    const now = new Date().toISOString();
    const upsert = this.db.prepare(
      `INSERT INTO wa_signal_keys (sender_id, key_type, key_id, encrypted_value, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(sender_id, key_type, key_id) DO UPDATE SET
         encrypted_value = excluded.encrypted_value,
         updated_at = excluded.updated_at`,
    );
    const del = this.db.prepare(
      'DELETE FROM wa_signal_keys WHERE sender_id = ? AND key_type = ? AND key_id = ?',
    );

    this.db.exec('BEGIN');
    try {
      for (const e of entries) {
        if (e.encryptedValue === null) del.run(senderId, e.keyType, e.keyId);
        else upsert.run(senderId, e.keyType, e.keyId, e.encryptedValue, now);
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  async listPersistedSenderIds(): Promise<string[]> {
    const rows = this.db
      .prepare('SELECT sender_id FROM wa_session_credentials ORDER BY updated_at ASC')
      .all() as Array<{ sender_id: string }>;
    return rows.map((r) => r.sender_id);
  }

  async deleteSession(senderId: string): Promise<void> {
    this.db.prepare('DELETE FROM wa_signal_keys WHERE sender_id = ?').run(senderId);
    this.db.prepare('DELETE FROM wa_session_credentials WHERE sender_id = ?').run(senderId);
  }
}

interface LocalDemoStore {
  senders: DemoSender[];
  messages: DemoMessage[];
  applications: Array<{ id: string; name: string; status: string; created_at: string }>;
  apiKeys: DemoApiKey[];
  endpoints: DemoWebhookEndpoint[];
  deliveries: DemoWebhookDelivery[];
  auditLogs: DemoAuditLog[];
  provider: BaileysProvider;
  authStore: LocalSqliteAuthStore;
}

const nowIso = () => new Date().toISOString();

const globalForDemo = globalThis as unknown as { __numaLocalStore?: LocalDemoStore };

function createEmptyLiveStore(): LocalDemoStore {
  const dbPath = path.resolve(process.cwd(), 'numa-local.db');
  const authStore = new LocalSqliteAuthStore(dbPath);
  const masterKey = deriveMasterKey(
    process.env.NUMA_ENCRYPTION_KEY ?? 'numa-local-master-key-change-me-32ch',
  );
  const provider = new BaileysProvider({ authStore, masterKey });

  const store: LocalDemoStore = {
    senders: [],
    messages: [],
    applications: [],
    apiKeys: [],
    endpoints: [],
    deliveries: [],
    auditLogs: [],
    provider,
    authStore,
  };

  provider.onConnectionUpdate((ev) => {
    const sender = store.senders.find((s) => s.id === ev.senderId);
    if (!sender) return;

    sender.connection_status = ev.status;
    if (ev.phoneNumber) sender.phone_number = ev.phoneNumber;
    if (ev.qr) sender.session_state = { qr: ev.qr };
    if (ev.status === 'connected') {
      sender.session_state = null;
      sender.last_connected_at = ev.timestamp;
      sender.last_error = null;
      store.auditLogs.unshift({
        id: randomUUID(),
        action: 'sender.connected',
        resource_type: 'sender',
        created_at: ev.timestamp,
      });
    } else if (ev.status === 'disconnected' || ev.status === 'logged_out') {
      sender.last_disconnected_at = ev.timestamp;
      sender.session_state = null;
    }
    if (ev.error) {
      sender.last_error = ev.error;
    }
  });

  provider.onIncomingMessage((msg) => {
    store.messages.unshift({
      id: randomUUID(),
      sender_id: msg.senderId,
      recipient: msg.from,
      direction: 'inbound',
      status: 'delivered',
      content: {
        text: msg.text ?? '',
        chatName: msg.chatName,
        phoneNumber: msg.phoneNumber,
        participantName: msg.participantName,
      },
      external_message_id: msg.externalMessageId,
      created_at: msg.receivedAt,
    });
  });

  return store;
}

export function getDemoStore(): LocalDemoStore {
  if (!globalForDemo.__numaLocalStore) {
    globalForDemo.__numaLocalStore = createEmptyLiveStore();
  }
  return globalForDemo.__numaLocalStore;
}

export async function addDemoSender(name: string): Promise<DemoSender> {
  const store = getDemoStore();
  const id = randomUUID();
  const sender: DemoSender = {
    id,
    name,
    phone_number: null,
    connection_status: 'pairing_required',
    last_connected_at: null,
    last_disconnected_at: null,
    created_at: nowIso(),
    session_state: null,
    last_error: null,
  };
  store.senders.unshift(sender);
  store.auditLogs.unshift({
    id: randomUUID(),
    action: 'sender.created',
    resource_type: 'sender',
    created_at: nowIso(),
  });

  // Start real Baileys Linked Devices session (emits live QR into sender.session_state)
  await store.provider.createSession(id);
  return sender;
}

export async function reconnectDemoSender(senderId: string): Promise<void> {
  const store = getDemoStore();
  await store.provider.createSession(senderId);
}

export async function disconnectDemoSender(senderId: string): Promise<void> {
  const store = getDemoStore();
  await store.provider.disconnectSession(senderId);
}

export async function deleteDemoSender(senderId: string): Promise<void> {
  const store = getDemoStore();
  await store.provider.disconnectSession(senderId);
  await store.authStore.deleteSession(senderId);
  store.senders = store.senders.filter((s) => s.id !== senderId);
}

export async function sendLiveDemoMessage(
  senderId: string,
  to: string,
  text: string,
): Promise<DemoMessage> {
  const store = getDemoStore();
  const res = await store.provider.sendTextMessage(senderId, to, text);
  const msg: DemoMessage = {
    id: randomUUID(),
    sender_id: senderId,
    recipient: to,
    direction: 'outbound',
    status: res.accepted ? 'sent' : 'unknown',
    content: { text },
    external_message_id: res.externalMessageId,
    created_at: res.timestamp,
  };
  store.messages.unshift(msg);
  store.auditLogs.unshift({
    id: randomUUID(),
    action: 'message.sent',
    resource_type: 'message',
    created_at: res.timestamp,
  });
  return msg;
}

export function addDemoApiKey(applicationName: string, senderIds: string[]) {
  const store = getDemoStore();
  const appId = randomUUID();
  store.applications.unshift({
    id: appId,
    name: applicationName,
    status: 'active',
    created_at: nowIso(),
  });
  const { rawKey, keyPrefix } = generateApiKey();
  const keyRow: DemoApiKey = {
    id: randomUUID(),
    application_id: appId,
    key_prefix: keyPrefix,
    permissions: { sender_ids: senderIds },
    created_at: nowIso(),
    last_used_at: null,
    revoked_at: null,
  };
  store.apiKeys.unshift(keyRow);
  store.auditLogs.unshift({
    id: randomUUID(),
    action: 'api_key.created',
    resource_type: 'api_key',
    created_at: nowIso(),
  });
  return { apiKey: keyRow, rawKey };
}
