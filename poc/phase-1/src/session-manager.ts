import type { DatabaseAuthStore } from './store/auth-store.js';
import type { ConnectionStatus, OutboundMessageResult, WhatsAppProvider } from './provider/types.js';

export interface MemorySnapshot {
  rssMb: number;
  heapUsedMb: number;
  heapTotalMb: number;
  externalMb: number;
  activeSenders: number;
}

export function getMemorySnapshot(activeSenders: number): MemorySnapshot {
  const mem = process.memoryUsage();
  const toMb = (bytes: number) => Math.round((bytes / 1024 / 1024) * 100) / 100;
  return {
    rssMb: toMb(mem.rss),
    heapUsedMb: toMb(mem.heapUsed),
    heapTotalMb: toMb(mem.heapTotal),
    externalMb: toMb(mem.external),
    activeSenders,
  };
}

/**
 * Coordinates multiple independent WhatsApp sender sessions through WhatsAppProvider.
 */
export class PocSessionManager {
  private readonly managedSenders = new Set<string>();

  constructor(
    private readonly provider: WhatsAppProvider,
    private readonly authStore: DatabaseAuthStore,
  ) {}

  async connectSender(senderId: string): Promise<void> {
    this.managedSenders.add(senderId);
    await this.provider.createSession(senderId);
  }

  async restoreAllPersistedSessions(): Promise<string[]> {
    const senderIds = await this.authStore.listPersistedSenderIds();
    const restored: string[] = [];

    for (const senderId of senderIds) {
      try {
        this.managedSenders.add(senderId);
        await this.provider.restoreSession(senderId);
        restored.push(senderId);
      } catch (err) {
        console.error(`[SessionManager] Failed to restore sender "${senderId}":`, err);
      }
    }

    return restored;
  }

  async disconnectSender(senderId: string): Promise<void> {
    await this.provider.disconnectSession(senderId);
  }

  async disconnectAll(): Promise<void> {
    for (const senderId of this.managedSenders) {
      await this.provider.disconnectSession(senderId);
    }
  }

  getStatus(senderId: string): ConnectionStatus {
    return this.provider.getConnectionStatus(senderId);
  }

  async sendText(senderId: string, to: string, text: string): Promise<OutboundMessageResult> {
    return this.provider.sendTextMessage(senderId, to, text);
  }

  getMemoryReport(): MemorySnapshot {
    let connectedCount = 0;
    for (const senderId of this.managedSenders) {
      if (this.provider.getConnectionStatus(senderId) === 'connected') {
        connectedCount++;
      }
    }
    return getMemorySnapshot(connectedCount);
  }
}
