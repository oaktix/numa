import { createSupabaseAdminClient, deriveMasterKey } from '@numa/database';
import { BaileysProvider, SupabaseAuthStore } from '@numa/transport';
import { EventListener } from './modules/event-listener.js';
import { HealthMonitor } from './modules/health-monitor.js';
import { MessageProcessor } from './modules/message-processor.js';
import { ConnectionManager, SessionManager } from './modules/session-manager.js';
import { WebhookDispatcher } from './modules/webhook-dispatcher.js';
import { createWorkerServer } from './server.js';

// Prevent stray async socket/network errors from crashing the worker process
process.on('unhandledRejection', (reason) => {
  console.error('[Numa Worker] UnhandledRejection (isolated):', reason);
});

process.on('uncaughtException', (err) => {
  console.error('[Numa Worker] UncaughtException (isolated):', err);
});

async function main(): Promise<void> {
  const port = Number(process.env.PORT ?? 3001);
  // Use a stable default workerId for single-instance hosting so restarts immediately reclaim leases
  const workerId = process.env.WORKER_ID ?? 'numa-primary-worker';
  const encryptionSecret = process.env.NUMA_ENCRYPTION_KEY ?? '';
  const internalSecret = process.env.NUMA_INTERNAL_SECRET ?? '';

  if (!internalSecret) {
    throw new Error('NUMA_INTERNAL_SECRET is required.');
  }

  const masterKey = deriveMasterKey(encryptionSecret);
  const db = createSupabaseAdminClient();
  const authStore = new SupabaseAuthStore(db);
  const provider = new BaileysProvider({ authStore, masterKey });

  const connectionManager = new ConnectionManager(db, workerId);
  const sessionManager = new SessionManager(db, provider, connectionManager);
  const messageProcessor = new MessageProcessor(db, provider);
  const webhookDispatcher = new WebhookDispatcher(db, masterKey);
  const eventListener = new EventListener(db, provider);
  const healthMonitor = new HealthMonitor(workerId, sessionManager, connectionManager);

  eventListener.register();

  const minPollMs = Number(process.env.QUEUE_POLL_MIN_MS ?? 1000);
  const maxPollMs = Number(process.env.QUEUE_POLL_MAX_MS ?? 10_000);
  let currentPollMs = minPollMs;
  let wakeResolve: (() => void) | null = null;

  const triggerWake = () => {
    currentPollMs = minPollMs;
    wakeResolve?.();
    wakeResolve = null;
  };

  const server = createWorkerServer({
    port,
    internalSecret,
    healthMonitor,
    sessionManager,
    onWake: triggerWake,
  });

  server.listen(port, () => {
    console.log(`[Numa Worker] HTTP server listening on port ${port} (workerId=${workerId})`);
  });

  // Mark worker ready immediately and restore persisted sessions in the background
  healthMonitor.markReady();
  void sessionManager
    .restorePersistedSessions()
    .then((restored) => {
      console.log(`[Numa Worker] Restored ${restored.length} persisted session(s).`);
    })
    .catch((err) => {
      console.error('[Numa Worker] Background session restore error:', err);
    });

  const leaseTimer = setInterval(() => {
    void healthMonitor.heartbeat().catch((err) => {
      console.error('[HealthMonitor] Lease heartbeat failed:', err);
    });
  }, 20_000);

  let running = true;
  process.on('SIGTERM', () => {
    running = false;
    clearInterval(leaseTimer);
    server.close();
  });

  // Adaptive queue polling loop (minimizes Supabase queries during idle periods)
  while (running) {
    try {
      const [outboundCount, webhookCount] = await Promise.all([
        messageProcessor.processNextBatch(5),
        webhookDispatcher.processNextBatch(5),
      ]);

      if (outboundCount > 0 || webhookCount > 0) {
        currentPollMs = minPollMs;
      } else {
        currentPollMs = Math.min(maxPollMs, Math.round(currentPollMs * 1.5));
      }
    } catch (err) {
      console.error('[WorkerLoop] Error:', err);
      currentPollMs = maxPollMs;
    }

    await new Promise<void>((resolve) => {
      wakeResolve = resolve;
      setTimeout(() => {
        wakeResolve = null;
        resolve();
      }, currentPollMs);
    });
  }
}

void main();
