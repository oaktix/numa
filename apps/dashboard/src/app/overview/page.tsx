'use client';

import { useCallback, useEffect, useState } from 'react';
import { Activity, ArrowDownLeft, ArrowUpRight, Cpu, Smartphone } from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import { ClayIcon } from '@/components/ClayIcon';
import { RollingNumber, SpotlightCard } from '@/components/ReactBits';
import { EmptyState, ErrorState, Skeleton, SkeletonTable } from '@/components/States';
import { getAdminAccessToken } from '@/lib/supabase-browser';

interface OverviewData {
  senders: Array<{ id: string; connection_status: string }>;
  messages: Array<{ id: string; direction: string; status: string }>;
  recentEvents: Array<{ id: string; action: string; resource_type: string; created_at: string }>;
  workerHealth: { status?: string; uptimeSeconds?: number; memoryMb?: { rss?: number } };
}

export default function OverviewPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getAdminAccessToken();
      if (!token) {
        setError('Please sign in at /login to view administrator metrics.');
        return;
      }
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const errJson = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(errJson?.error ?? `Failed to load overview (HTTP ${res.status}).`);
        return;
      }
      setData((await res.json()) as OverviewData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error loading overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const totalSenders = data?.senders.length ?? 0;
  const connected = data?.senders.filter((s) => s.connection_status === 'connected').length ?? 0;
  const sentCount = data?.messages.filter((m) => m.direction === 'outbound').length ?? 0;
  const receivedCount = data?.messages.filter((m) => m.direction === 'inbound').length ?? 0;

  return (
    <DashboardShell>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ margin: '0 0 4px', fontSize: 24, fontWeight: 600, color: 'var(--ink)' }}>
          Overview
        </h1>
        <p style={{ margin: 0, fontSize: 14, color: 'var(--mute)' }}>
          Real-time sender capacity, message throughput, and worker health.
        </p>
      </div>

      {error && (
        <div style={{ marginBottom: 20 }}>
          <ErrorState message={error} onRetry={load} />
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: 14,
          marginBottom: 24,
        }}
      >
        {[
          { label: 'Total Senders', val: totalSenders, icon: Smartphone, tone: 'blue' as const },
          { label: 'Connected', val: connected, icon: Activity, tone: 'green' as const },
          { label: 'Messages Sent', val: sentCount, icon: ArrowUpRight, tone: 'yellow' as const },
          { label: 'Messages Received', val: receivedCount, icon: ArrowDownLeft, tone: 'neutral' as const },
        ].map((stat) => (
          <SpotlightCard key={stat.label} style={{ padding: 18 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <span style={{ fontSize: 12, color: 'var(--mute)', textTransform: 'uppercase' }}>
                {stat.label}
              </span>
              <ClayIcon icon={stat.icon} tone={stat.tone} size="sm" />
            </div>
            {loading ? (
              <Skeleton width={70} height={30} />
            ) : (
              <div style={{ fontSize: 28, fontWeight: 600, color: 'var(--ink)' }}>
                <RollingNumber target={stat.val} />
              </div>
            )}
          </SpotlightCard>
        ))}

        <SpotlightCard style={{ padding: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <span style={{ fontSize: 12, color: 'var(--mute)', textTransform: 'uppercase' }}>
              Worker Health
            </span>
            <ClayIcon icon={Cpu} tone={data?.workerHealth?.status === 'ok' ? 'green' : 'yellow'} size="sm" />
          </div>
          {loading ? (
            <Skeleton width={110} height={24} />
          ) : (
            <span className={`rc-badge ${data?.workerHealth?.status === 'ok' ? 'rc-badge-green' : 'rc-badge-yellow'}`}>
              {data?.workerHealth?.status ?? 'unknown'}
            </span>
          )}
        </SpotlightCard>
      </div>

      {loading ? (
        <SkeletonTable rows={4} cols={3} />
      ) : (data?.recentEvents ?? []).length === 0 ? (
        <EmptyState
          icon={Activity}
          tone="blue"
          title="No administrative activity yet"
          description="Connect a WhatsApp sender or create an application API key to start seeing audit events here."
          ctaLabel="Connect First Sender"
          ctaHref="/senders"
        />
      ) : (
        <div className="rc-card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--hairline)' }}>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 500, color: 'var(--ink)' }}>
              Recent Activity
            </h2>
          </div>
          <div className="rc-table-wrap">
            <table className="rc-table">
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Resource</th>
                  <th>Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {(data?.recentEvents ?? []).map((ev) => (
                  <tr key={ev.id}>
                    <td style={{ color: 'var(--ink)' }}>{ev.action}</td>
                    <td><span className="rc-badge">{ev.resource_type}</span></td>
                    <td style={{ color: 'var(--mute)' }}>{new Date(ev.created_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
