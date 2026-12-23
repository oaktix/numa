import type { SessionManager, ConnectionManager } from './session-manager.js';

export interface WorkerHealthSnapshot {
  status: 'ok' | 'starting';
  workerId: string;
  uptimeSeconds: number;
  activeSenders: string[];
  memoryMb: {
    rss: number;
    heapUsed: number;
  };
  timestamp: string;
}

export class HealthMonitor {
  private ready = false;
  private readonly startedAt = Date.now();

  constructor(
    private readonly workerId: string,
    private readonly sessionManager: SessionManager,
    private readonly connectionManager: ConnectionManager,
  ) {}

  markReady(): void {
    this.ready = true;
  }

  isReady(): boolean {
    return this.ready;
  }

  async heartbeat(): Promise<void> {
    await this.connectionManager.renewLeases(this.sessionManager.getActiveSenderIds());
  }

  getSnapshot(): WorkerHealthSnapshot {
    const mem = process.memoryUsage();
    return {
      status: this.ready ? 'ok' : 'starting',
      workerId: this.workerId,
      uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
      activeSenders: this.sessionManager.getActiveSenderIds(),
      memoryMb: {
        rss: Math.round((mem.rss / 1024 / 1024) * 100) / 100,
        heapUsed: Math.round((mem.heapUsed / 1024 / 1024) * 100) / 100,
      },
      timestamp: new Date().toISOString(),
    };
  }
}
