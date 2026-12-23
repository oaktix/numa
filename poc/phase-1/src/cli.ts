import readline from 'node:readline';
import path from 'node:path';
import qrcode from 'qrcode-terminal';
import { deriveMasterKey } from './crypto.js';
import { BaileysProvider } from './provider/baileys-provider.js';
import { PocSessionManager, getMemorySnapshot } from './session-manager.js';
import { SqliteAuthStore, SupabaseAuthStore, type DatabaseAuthStore } from './store/auth-store.js';

function createAuthStore(): { store: DatabaseAuthStore; kind: string } {
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (supabaseUrl && supabaseKey) {
    return {
      store: new SupabaseAuthStore(supabaseUrl, supabaseKey),
      kind: 'Supabase PostgreSQL',
    };
  }

  const dbPath = path.resolve(process.cwd(), 'numa-poc.db');
  return {
    store: new SqliteAuthStore(dbPath),
    kind: `SQLite (${dbPath})`,
  };
}

async function main(): Promise<void> {
  const secret = process.env.NUMA_ENCRYPTION_KEY ?? 'numa-phase1-dev-master-key-change-me';
  const masterKey = deriveMasterKey(secret);
  const { store, kind } = createAuthStore();

  console.log(`[Numa PoC] Baseline memory:`, getMemorySnapshot(0));
  console.log(`[Numa PoC] Using encrypted auth store: ${kind}`);

  const provider = new BaileysProvider({ authStore: store, masterKey });
  const manager = new PocSessionManager(provider, store);

  provider.onConnectionUpdate((ev) => {
    console.log(
      `[ConnectionUpdate] sender=${ev.senderId} status=${ev.status}` +
        (ev.phoneNumber ? ` phone=${ev.phoneNumber}` : '') +
        (ev.error ? ` error="${ev.error}"` : ''),
    );
    if (ev.qr) {
      console.log(`\n=== QR Code for "${ev.senderId}" (scan with WhatsApp -> Linked Devices) ===`);
      qrcode.generate(ev.qr, { small: true });
    }
  });

  provider.onIncomingMessage((msg) => {
    console.log(
      `[InboundMessage] sender=${msg.senderId} from=${msg.from} id=${msg.externalMessageId} text=${JSON.stringify(msg.text)}`,
    );
  });

  const restored = await manager.restoreAllPersistedSessions();
  if (restored.length > 0) {
    console.log(`[Numa PoC] Restored persisted sessions: ${restored.join(', ')}`);
  } else {
    console.log('[Numa PoC] No persisted sessions found. Use "connect sender-1" and "connect sender-2".');
  }

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  console.log(
    '\nCommands:\n' +
      '  connect <senderId>              Start/pair a session (e.g. connect sender-1)\n' +
      '  paircode <senderId> <phone>     Request pairing code (e.g. paircode sender-1 2348012345678)\n' +
      '  send <senderId> <to> <text>     Send a test text message\n' +
      '  status <senderId>               Check sender status\n' +
      '  mem                             Print memory usage\n' +
      '  disconnect <senderId>           Disconnect a single sender\n' +
      '  quit                            Gracefully shut down worker\n',
  );

  rl.on('line', async (line) => {
    const [cmd, ...args] = line.trim().split(/\s+/);
    try {
      if (cmd === 'connect' && args[0]) {
        await manager.connectSender(args[0]);
      } else if (cmd === 'paircode' && args[0] && args[1]) {
        const challenge = await provider.getPairingChallenge(args[0], args[1]);
        console.log('[PairingCode]', challenge);
      } else if (cmd === 'send' && args[0] && args[1] && args.length >= 3) {
        const text = args.slice(2).join(' ');
        const res = await manager.sendText(args[0], args[1], text);
        console.log('[OutboundResult]', res);
      } else if (cmd === 'status' && args[0]) {
        console.log(`[Status] ${args[0]}: ${manager.getStatus(args[0])}`);
      } else if (cmd === 'mem') {
        console.log('[Memory]', manager.getMemoryReport());
      } else if (cmd === 'disconnect' && args[0]) {
        await manager.disconnectSender(args[0]);
      } else if (cmd === 'quit') {
        await manager.disconnectAll();
        store.close?.();
        rl.close();
        process.exit(0);
      } else if (cmd) {
        console.log('Unknown or incomplete command.');
      }
    } catch (err) {
      console.error('[CommandError]', err instanceof Error ? err.message : err);
    }
  });
}

void main();
