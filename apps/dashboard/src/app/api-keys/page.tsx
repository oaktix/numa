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

interface SenderRow {
  id: string;
  name: string;
  phone_number: string | null;
}

function SenderPicker({
  senders,
  selected,
  onChange,
}: {
  senders: SenderRow[];
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  if (senders.length === 0) {
    return <span style={{ fontSize: 13, color: 'var(--mute)' }}>No numbers connected yet</span>;
  }
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px' }}>
      {senders.map((s) => (
        <label key={s.id} style={{ display: 'flex', gap: 6, fontSize: 13, color: 'var(--body)' }}>
          <input
            type="checkbox"
            checked={selected.includes(s.id)}
            onChange={(e) =>
              onChange(e.target.checked ? [...selected, s.id] : selected.filter((id) => id !== s.id))
            }
          />
          {s.name}{s.phone_number ? ` (${s.phone_number})` : ''}
        </label>
      ))}
    </div>
  );
}

export default function ApiKeysPage() {
  const [senders, setSenders] = useState<SenderRow[]>([]);
  const [appNames, setAppNames] = useState<Record<string, string>>({});
  const [newSenderIds, setNewSenderIds] = useState<string[]>([]);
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
      const json = (await res.json()) as {
        apiKeys: ApiKeyRow[];
        applications?: Array<{ id: string; name: string }>;
        senders?: SenderRow[];
      };
      setKeys(json.apiKeys);
      setAppNames(Object.fromEntries((json.applications ?? []).map((a) => [a.id, a.name])));
      setSenders(json.senders ?? []);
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
      body: JSON.stringify({ application_name: appName.trim(), sender_ids: newSenderIds }),
    });
    const json = (await res.json()) as { rawKey?: string };
    setRawKey(json.rawKey ?? null);
    setAppName('');
    setNewSenderIds([]);
    await refresh(token);
  }

  async function handleSendersChange(id: string, senderIds: string[]) {
    if (!token) return;
    // Update locally first so a second quick click builds on this selection, not the old one.
    setKeys((prev) =>
      prev.map((k) => (k.id === id ? { ...k, permissions: { sender_ids: senderIds } } : k)),
    );
    const res = await fetch('/api/admin/api-keys', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ id, sender_ids: senderIds }),
    });
    if (!res.ok) {
      const errJson = (await res.json().catch(() => null)) as { error?: string } | null;
      await refresh(token);
      setError(errJson?.error ?? 'Failed to update numbers for this key.');
      return;
    }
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
          <div style={{ flex: '1 1 100%' }}>
            <div style={{ marginBottom: 6, fontSize: 13, color: 'var(--mute)' }}>
              Numbers this app can send from and receive webhooks for:
            </div>
            <SenderPicker senders={senders} selected={newSenderIds} onChange={setNewSenderIds} />
          </div>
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
                  <th>App</th>
                  <th>Prefix</th>
                  <th>Numbers</th>
                  <th>Status</th>
                  <th>Last Used</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {keys.map((k) => (
                  <tr key={k.id}>
                    <td style={{ color: 'var(--ink)' }}>{appNames[k.application_id] ?? 'Unknown'}</td>
                    <td><code style={{ color: 'var(--ink)' }}>{k.key_prefix}...</code></td>
                    <td>
                      {k.revoked_at ? (
                        '—'
                      ) : (
                        <SenderPicker
                          senders={senders}
                          selected={k.permissions?.sender_ids ?? []}
                          onChange={(ids) => void handleSendersChange(k.id, ids)}
                        />
                      )}
                    </td>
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
