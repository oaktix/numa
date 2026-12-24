'use client';

import { useCallback, useEffect, useState } from 'react';
import { KeyRound, Plus } from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import { EmptyState, ErrorState, SkeletonTable } from '@/components/States';
import { getAdminAccessToken } from '@/lib/supabase-browser';

interface ApiKeyRow {
  id: string;
  application_id: string;
  key_prefix: string;
  permissions: { sender_ids?: string[] };
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

export default function ApiKeysPage() {
  const [keys, setKeys] = useState<ApiKeyRow[]>([]);
  const [appName, setAppName] = useState('');
  const [rawKey, setRawKey] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (t: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/api-keys', {
        headers: { Authorization: `Bearer ${t}` },
      });
      if (!res.ok) {
        const errJson = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(errJson?.error ?? `Failed to load API keys (HTTP ${res.status}).`);
        return;
      }
      const json = (await res.json()) as { apiKeys: ApiKeyRow[] };
      setKeys(json.apiKeys);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load API keys.');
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
        setError('Please sign in at /login to manage API keys.');
        setLoading(false);
      }
    }
    void init();
  }, [refresh]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !appName.trim()) return;
    const res = await fetch('/api/admin/api-keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ application_name: appName.trim(), sender_ids: [] }),
    });
    const json = (await res.json()) as { rawKey?: string };
    setRawKey(json.rawKey ?? null);
    setAppName('');
    await refresh(token);
  }

  async function handleRevoke(id: string) {
    if (!token) return;
    await fetch(`/api/admin/api-keys?id=${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    await refresh(token);
  }

  return (
    <DashboardShell>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ margin: '0 0 4px', fontSize: 24, fontWeight: 600, color: 'var(--ink)' }}>
          API Keys
        </h1>
        <p style={{ margin: 0, fontSize: 14, color: 'var(--mute)' }}>
          Issue SHA-256 hashed Bearer tokens scoped to specific internal applications.
        </p>
      </div>

      <div className="rc-card" style={{ marginBottom: 20 }}>
        <form onSubmit={handleCreate} style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <input
            className="rc-input"
            placeholder="Application name (e.g. Billing Service)"
            value={appName}
            onChange={(e) => setAppName(e.target.value)}
            style={{ flex: '1 1 220px' }}
          />
          <button type="submit" className="rc-btn-primary" disabled={!token}>
            <Plus size={15} />
            Generate API Key
          </button>
        </form>
        {rawKey && (
          <div
            style={{
              marginTop: 14,
              padding: 12,
              borderRadius: 8,
              background: 'var(--canvas)',
              border: '1px solid var(--hairline-strong)',
              fontSize: 13,
            }}
          >
            <div style={{ color: 'var(--accent-green)', marginBottom: 4 }}>
              Copy this secret key now (shown once):
            </div>
            <code style={{ color: 'var(--ink)', wordBreak: 'break-all' }}>{rawKey}</code>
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
      ) : keys.length === 0 ? (
        <EmptyState
          icon={KeyRound}
          tone="yellow"
          title="No API keys issued"
          description="Generate your first application API key above to authenticate /api/v1/messages requests."
        />
      ) : (
        <div className="rc-card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="rc-table-wrap">
            <table className="rc-table">
              <thead>
                <tr>
                  <th>Prefix</th>
                  <th>Status</th>
                  <th>Last Used</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {keys.map((k) => (
                  <tr key={k.id}>
                    <td><code style={{ color: 'var(--ink)' }}>{k.key_prefix}...</code></td>
                    <td>
                      <span className={`rc-badge ${k.revoked_at ? 'rc-badge-red' : 'rc-badge-green'}`}>
                        {k.revoked_at ? 'revoked' : 'active'}
                      </span>
                    </td>
                    <td style={{ color: 'var(--mute)' }}>
                      {k.last_used_at ? new Date(k.last_used_at).toLocaleString() : 'Never'}
                    </td>
                    <td>
                      {!k.revoked_at && (
                        <button type="button" className="rc-btn-secondary" onClick={() => handleRevoke(k.id)}>
                          Revoke
                        </button>
                      )}
                    </td>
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
