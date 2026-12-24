'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, Plus, RefreshCw, Webhook } from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import { ClayIcon } from '@/components/ClayIcon';
import { EmptyState, ErrorState, SkeletonTable } from '@/components/States';
import { getAdminAccessToken } from '@/lib/supabase-browser';

interface EndpointRow {
  id: string;
  url: string;
  subscribed_events: string[];
  enabled: boolean;
}

interface DeliveryRow {
  id: string;
  event_type: string;
  status: string;
  attempt_count: number;
  response_code: number | null;
  created_at: string;
}

interface AppRow {
  id: string;
  name: string;
}

function WebhooksContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isOnboarding = searchParams.get('onboarding') === '1';

  const [apps, setApps] = useState<AppRow[]>([]);
  const [endpoints, setEndpoints] = useState<EndpointRow[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryRow[]>([]);
  const [newUrl, setNewUrl] = useState('');
  const [signingSecret, setSigningSecret] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (t: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/webhooks', {
        headers: { Authorization: `Bearer ${t}` },
      });
      if (!res.ok) {
        const errJson = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(errJson?.error ?? `Unable to load webhooks (HTTP ${res.status}).`);
        return;
      }
      const json = (await res.json()) as {
        applications?: AppRow[];
        endpoints: EndpointRow[];
        deliveries: DeliveryRow[];
      };
      setApps(json.applications ?? []);
      setEndpoints(json.endpoints);
      setDeliveries(json.deliveries);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load webhooks.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    async function init() {
      const t = await getAdminAccessToken();
      setToken(t);
      if (t) {
        await refresh(t);
      } else {
        setError('Please sign in at /login to manage webhooks.');
        setLoading(false);
      }
    }
    void init();
  }, [refresh]);

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !newUrl.trim()) return;
    const appId = apps[0]?.id ?? 'a1b2c3d4-0000-4000-8000-000000000001';
    const res = await fetch('/api/admin/webhooks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        application_id: appId,
        url: newUrl.trim(),
        subscribed_events: ['message.received', 'message.delivered', 'message.failed'],
      }),
    });
    if (res.ok) {
      const json = (await res.json()) as { signingSecret?: string };
      setSigningSecret(json.signingSecret ?? null);
      setNewUrl('');
      await refresh(token);
    }
  }

  async function retryDelivery(deliveryId: string) {
    if (!token) return;
    await fetch('/api/admin/webhooks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action: 'retry', delivery_id: deliveryId }),
    });
    await refresh(token);
  }

  return (
    <DashboardShell>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ margin: '0 0 4px', fontSize: 24, fontWeight: 600, color: 'var(--ink)' }}>
          Webhooks
        </h1>
        <p style={{ margin: 0, fontSize: 14, color: 'var(--mute)' }}>
          HMAC-SHA256 signed event subscriptions and durable delivery attempts.
        </p>
      </div>

      {/* Step 3 Onboarding Banner */}
      {isOnboarding && (
        <div
          className="rc-card-elevated"
          style={{
            marginBottom: 20,
            borderColor: 'rgba(89, 212, 153, 0.4)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <ClayIcon icon={CheckCircle2} tone="green" size="md" />
            <div>
              <span className="rc-badge rc-badge-green" style={{ marginBottom: 4 }}>
                Step 3 of 3 • Final Step
              </span>
              <div style={{ color: 'var(--ink)', fontWeight: 500, fontSize: 15 }}>
                Register your Webhook Endpoint
              </div>
              <div style={{ color: 'var(--mute)', fontSize: 13 }}>
                Add your app&apos;s URL below to receive inbound WhatsApp messages, or finish onboarding.
              </div>
            </div>
          </div>
          <button
            type="button"
            className="rc-btn-primary"
            onClick={() => router.push('/overview')}
          >
            Finish Onboarding
          </button>
        </div>
      )}

      {/* Register Endpoint Form */}
      <div className="rc-card" style={{ marginBottom: 20 }}>
        <form onSubmit={handleRegister} style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <input
            className="rc-input"
            type="url"
            placeholder="https://your-app.com/api/webhooks/numa"
            value={newUrl}
            onChange={(e) => setNewUrl(e.target.value)}
            required
            style={{ flex: '1 1 260px' }}
          />
          <button type="submit" className="rc-btn-primary" disabled={!token}>
            <Plus size={15} />
            Register Endpoint
          </button>
        </form>
        {signingSecret && (
          <div
            style={{
              marginTop: 12,
              padding: 12,
              borderRadius: 8,
              background: 'var(--canvas)',
              border: '1px solid var(--hairline-strong)',
              fontSize: 13,
            }}
          >
            <div style={{ color: 'var(--accent-green)', marginBottom: 4 }}>
              Webhook Signing Secret (HMAC-SHA256):
            </div>
            <code style={{ color: 'var(--ink)', wordBreak: 'break-all' }}>{signingSecret}</code>
          </div>
        )}
      </div>

      {error && (
        <div style={{ marginBottom: 20 }}>
          <ErrorState message={error} onRetry={token ? () => void refresh(token) : undefined} />
        </div>
      )}

      {loading ? (
        <SkeletonTable rows={4} cols={4} />
      ) : endpoints.length === 0 && deliveries.length === 0 ? (
        <EmptyState
          icon={Webhook}
          tone="red"
          title="No webhook endpoints registered"
          description="Register a webhook endpoint above to receive real-time message.received and status events."
          ctaLabel="Read Webhook Docs"
          ctaHref="/docs#webhooks"
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div className="rc-card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--hairline)' }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 500, color: 'var(--ink)' }}>
                Registered Endpoints
              </h3>
            </div>
            <div className="rc-table-wrap">
              <table className="rc-table">
                <thead>
                  <tr>
                    <th>URL</th>
                    <th>Events</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {endpoints.map((ep) => (
                    <tr key={ep.id}>
                      <td style={{ color: 'var(--ink)' }}>{ep.url}</td>
                      <td style={{ color: 'var(--mute)' }}>{ep.subscribed_events.join(', ')}</td>
                      <td>
                        <span className={`rc-badge ${ep.enabled ? 'rc-badge-green' : 'rc-badge-red'}`}>
                          {ep.enabled ? 'enabled' : 'disabled'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rc-card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--hairline)' }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 500, color: 'var(--ink)' }}>
                Recent Deliveries
              </h3>
            </div>
            <div className="rc-table-wrap">
              <table className="rc-table">
                <thead>
                  <tr>
                    <th>Event</th>
                    <th>Status</th>
                    <th>Attempts</th>
                    <th>HTTP</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {deliveries.map((d) => (
                    <tr key={d.id}>
                      <td style={{ color: 'var(--ink)' }}>{d.event_type}</td>
                      <td>
                        <span
                          className={`rc-badge ${
                            d.status === 'delivered'
                              ? 'rc-badge-green'
                              : d.status === 'failed'
                                ? 'rc-badge-red'
                                : 'rc-badge-yellow'
                          }`}
                        >
                          {d.status}
                        </span>
                      </td>
                      <td>{d.attempt_count}</td>
                      <td>{d.response_code ?? '—'}</td>
                      <td>
                        {d.status === 'failed' && (
                          <button type="button" className="rc-btn-secondary" onClick={() => retryDelivery(d.id)}>
                            <RefreshCw size={13} />
                            Retry
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}

export default function WebhooksPage() {
  return (
    <Suspense fallback={<DashboardShell><SkeletonTable rows={4} cols={4} /></DashboardShell>}>
      <WebhooksContent />
    </Suspense>
  );
}
