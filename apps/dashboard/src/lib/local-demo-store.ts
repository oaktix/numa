import { randomUUID } from 'node:crypto';
import { generateApiKey } from '@numa/database';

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

interface LocalDemoStore {
  senders: DemoSender[];
  messages: DemoMessage[];
  applications: Array<{ id: string; name: string; status: string; created_at: string }>;
  apiKeys: DemoApiKey[];
  endpoints: DemoWebhookEndpoint[];
  deliveries: DemoWebhookDelivery[];
  auditLogs: DemoAuditLog[];
}

const nowIso = () => new Date().toISOString();
const globalForDemo = globalThis as unknown as { __numaLocalStore?: LocalDemoStore };

function createEmptyStore(): LocalDemoStore {
  return {
    senders: [],
    messages: [],
    applications: [],
    apiKeys: [],
    endpoints: [],
    deliveries: [],
    auditLogs: [],
  };
}

export function getDemoStore(): LocalDemoStore {
  if (!globalForDemo.__numaLocalStore) {
    globalForDemo.__numaLocalStore = createEmptyStore();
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
    session_state: { qr: `numa-sandbox-qr:${id}:${Date.now()}` },
    last_error: null,
  };
  store.senders.unshift(sender);
  store.auditLogs.unshift({
    id: randomUUID(),
    action: 'sender.created',
    resource_type: 'sender',
    created_at: nowIso(),
  });
  return sender;
}

export async function reconnectDemoSender(senderId: string): Promise<void> {
  const store = getDemoStore();
  const sender = store.senders.find((s) => s.id === senderId);
  if (!sender) return;
  sender.connection_status = 'connected';
  sender.phone_number = sender.phone_number ?? '+2348000000000';
  sender.session_state = null;
  sender.last_connected_at = nowIso();
}

export async function disconnectDemoSender(senderId: string): Promise<void> {
  const store = getDemoStore();
  const sender = store.senders.find((s) => s.id === senderId);
  if (!sender) return;
  sender.connection_status = 'disconnected';
  sender.last_disconnected_at = nowIso();
}

export async function deleteDemoSender(senderId: string): Promise<void> {
  const store = getDemoStore();
  store.senders = store.senders.filter((s) => s.id !== senderId);
}

export async function sendLiveDemoMessage(
  senderId: string,
  to: string,
  text: string,
): Promise<DemoMessage> {
  const store = getDemoStore();
  const msg: DemoMessage = {
    id: randomUUID(),
    sender_id: senderId,
    recipient: to,
    direction: 'outbound',
    status: 'sent',
    content: { text },
    external_message_id: `sandbox-${randomUUID().slice(0, 8)}`,
    created_at: nowIso(),
  };
  store.messages.unshift(msg);
  store.auditLogs.unshift({
    id: randomUUID(),
    action: 'message.sent',
    resource_type: 'message',
    created_at: nowIso(),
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
