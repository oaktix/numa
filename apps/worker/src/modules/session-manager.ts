import type { SupabaseClient } from '@supabase/supabase-js';
import type { WhatsAppProvider } from '@numa/transport';

export class ConnectionManager {
  private readonly leaseDurationMs = 60_000;

  constructor(
    private readonly db: SupabaseClient,
    private readonly workerId: string,
  ) {}

  async acquireLease(senderId: string): Promise<boolean> {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.leaseDurationMs).toISOString();

    const { data: existing } = await this.db
      .from('worker_leases')
      .select('worker_id, lease_expires_at')
      .eq('sender_id', senderId)
      .maybeSingle();

    if (existing && existing.worker_id !== this.workerId) {
      if (new Date(existing.lease_expires_at).getTime() > now.getTime()) {
        return false;
      }
    }

    const { error } = await this.db.from('worker_leases').upsert(
      {
        sender_id: senderId,
        worker_id: this.workerId,
        lease_expires_at: expiresAt,
        updated_at: now.toISOString(),
      },
      { onConflict: 'sender_id' },
    );
    return !error;
  }

  async renewLeases(senderIds: string[]): Promise<void> {
    if (senderIds.length === 0) return;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.leaseDurationMs).toISOString();
    await this.db
      .from('worker_leases')
      .update({ lease_expires_at: expiresAt, updated_at: now.toISOString() })
      .eq('worker_id', this.workerId)
      .in('sender_id', senderIds);
  }

  async releaseLease(senderId: string): Promise<void> {
    await this.db
      .from('worker_leases')
      .delete()
      .eq('sender_id', senderId)
      .eq('worker_id', this.workerId);
  }
}

export class SessionManager {
  private readonly activeSenders = new Set<string>();

  constructor(
    private readonly db: SupabaseClient,
    private readonly provider: WhatsAppProvider,
    private readonly connectionManager: ConnectionManager,
  ) {}

  getActiveSenderIds(): string[] {
    return Array.from(this.activeSenders);
  }

  async connectSender(senderId: string): Promise<void> {
    const acquired = await this.connectionManager.acquireLease(senderId);
    if (!acquired) {
      throw new Error(`Sender ${senderId} is currently leased by another active worker.`);
    }

    // If DB says this sender was logged_out, clear stale credentials so Baileys emits a fresh QR
    const { data: senderRow } = await this.db
      .from('senders')
      .select('connection_status')
      .eq('id', senderId)
      .maybeSingle();

    if (senderRow?.connection_status === 'logged_out') {
      await this.db.from('wa_signal_keys').delete().eq('sender_id', senderId);
      await this.db.from('wa_session_credentials').delete().eq('sender_id', senderId);
    }

    this.activeSenders.add(senderId);
    await this.provider.createSession(senderId);
  }

  async disconnectSender(senderId: string): Promise<void> {
    await this.provider.disconnectSession(senderId);
    this.activeSenders.delete(senderId);
    await this.connectionManager.releaseLease(senderId);
    await this.db
      .from('senders')
      .update({
        connection_status: 'disconnected',
        last_disconnected_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', senderId);
    await this.db.from('wa_session_metadata').upsert(
      {
        sender_id: senderId,
        session_state: { status: 'disconnected', qr: null },
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'sender_id' },
    );
  }

  async restorePersistedSessions(): Promise<string[]> {
    const { data, error } = await this.db
      .from('wa_session_credentials')
      .select('sender_id');
    if (error || !data) return [];

    const restored: string[] = [];
    for (const row of data) {
      const senderId = row.sender_id as string;
      try {
        const acquired = await this.connectionManager.acquireLease(senderId);
        if (!acquired) continue;
        this.activeSenders.add(senderId);
        await this.provider.restoreSession(senderId);
        await this.db.from('wa_session_metadata').upsert(
          {
            sender_id: senderId,
            last_restore_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'sender_id' },
        );
        restored.push(senderId);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        await this.db.from('wa_session_metadata').upsert(
          {
            sender_id: senderId,
            last_error: msg,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'sender_id' },
        );
      }
    }
    return restored;
  }
}
