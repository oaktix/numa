'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import QRCode from 'qrcode';
import {
  ArrowRight,
  Check,
  Copy,
  HelpCircle,
  KeyRound,
  Plus,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import { ClayIcon } from '@/components/ClayIcon';
import { EmptyState, ErrorState, SkeletonTable } from '@/components/States';
import { useSmoothScroll } from '@/components/SmoothScrollProvider';
import { getAdminAccessToken } from '@/lib/supabase-browser';

interface SenderRow {
  id: string;
  name: string;
  phone_number: string | null;
  connection_status: string;
  session_state?: { qr?: string | null } | null;
  last_error?: string | null;
}

const TOUR_STORAGE_KEY = 'numa_onboarding_tour_dismissed';

const TOUR_STEPS = [
  {
    title: 'Step 1 of 3 — Add a WhatsApp Number',
    body: 'Enter a label below (e.g. "Support Line") and click Connect New Number. Numa will generate a Linked Devices QR code and isolate its session.',
  },
  {
    title: 'Step 2 of 3 — Copy Your Scoped API Key',
    body: 'As soon as you add a number, a pop-up shows your one-time API key and sender_id. Copy and confirm it so your apps can send messages.',
  },
  {
    title: 'Step 3 of 3 — Configure Webhooks',
    body: 'After confirming your API key, Numa redirects you to Webhooks so you can register your server URL for inbound replies and delivery receipts.',
  },
];

export default function SendersPage() {
  const router = useRouter();
  const { stopScroll, startScroll } = useSmoothScroll();

  const [senders, setSenders] = useState<SenderRow[]>([]);
  const [newName, setNewName] = useState('');
  const [qrImages, setQrImages] = useState<Record<string, string>>({});
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Guided Tour state
  const [showTour, setShowTour] = useState(false);
  const [tourStep, setTourStep] = useState(0);

  // Post-Create API Key Modal state
  const [createdModal, setCreatedModal] = useState<{
    senderId: string;
    senderName: string;
    rawKey: string;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<'key' | 'sender' | null>(null);
  const [confirmedCopied, setConfirmedCopied] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const dismissed = window.localStorage.getItem(TOUR_STORAGE_KEY);
      if (!dismissed) {
        setShowTour(true);
      }
    }
  }, []);

  useEffect(() => {
    if (createdModal) stopScroll();
    else startScroll();
  }, [createdModal, stopScroll, startScroll]);

  const refresh = useCallback(async (authToken: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/senders', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) {
        const errJson = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(errJson?.error ?? `Unable to load senders (HTTP ${res.status}).`);
        return;
      }
      const json = (await res.json()) as { senders: SenderRow[] };
      setSenders(json.senders);

      const nextQrs: Record<string, string> = {};
      for (const s of json.senders) {
        const qr = s.session_state?.qr;
        if (qr) {
          nextQrs[s.id] = await QRCode.toDataURL(qr);
        }
      }
      setQrImages(nextQrs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load senders.');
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
        setError('Please sign in at /login to manage WhatsApp senders.');
        setLoading(false);
      }
    }
    void init();
  }, [refresh]);

  // Poll every 2.5s while any sender is waiting for QR scan or reconnecting
  useEffect(() => {
    if (!token) return;
    const needsPoll = senders.some((s) =>
      ['pairing_required', 'pairing_in_progress', 'reconnecting'].includes(s.connection_status),
    );
    if (!needsPoll) return;

    const timer = setInterval(() => {
      void fetch('/api/admin/senders', {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then(async (json: { senders?: SenderRow[] } | null) => {
          if (!json?.senders) return;
          setSenders(json.senders);
          const nextQrs: Record<string, string> = {};
          for (const s of json.senders) {
            if (s.session_state?.qr) {
              nextQrs[s.id] = await QRCode.toDataURL(s.session_state.qr);
            }
          }
          setQrImages(nextQrs);
        })
        .catch(() => {});
    }, 2500);

    return () => clearInterval(timer);
  }, [token, senders]);

  function skipTour() {
    setShowTour(false);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(TOUR_STORAGE_KEY, '1');
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !newName.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/senders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ name: newName.trim() }),
      });
      if (!res.ok) {
        setError('Failed to create sender.');
        return;
      }
      const json = (await res.json()) as {
        sender: SenderRow;
        rawKey?: string | null;
      };
      setNewName('');
      await refresh(token);

      if (json.rawKey) {
        setConfirmedCopied(false);
        setCopiedField(null);
        setCreatedModal({
          senderId: json.sender.id,
          senderName: json.sender.name,
          rawKey: json.rawKey,
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function copyValue(field: 'key' | 'sender', value: string) {
    await navigator.clipboard.writeText(value);
    setCopiedField(field);
    if (field === 'key') {
      setConfirmedCopied(true);
    }
    setTimeout(() => setCopiedField(null), 1800);
  }

  async function handleAction(id: string, action: 'connect' | 'disconnect') {
    if (!token) return;
    await fetch(`/api/admin/senders/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action }),
    });
    await refresh(token);
  }

  return (
    <DashboardShell>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 20 }}>
        <div>
          <h1 style={{ margin: '0 0 4px', fontSize: 24, fontWeight: 600, color: 'var(--ink)' }}>
            Senders
          </h1>
          <p style={{ margin: 0, fontSize: 14, color: 'var(--mute)' }}>
            Connect independent WhatsApp Linked Devices sessions with encrypted database persistence.
          </p>
        </div>
        {!showTour && (
          <button
            type="button"
            className="rc-btn-tertiary"
            onClick={() => {
              setTourStep(0);
              setShowTour(true);
            }}
          >
            <HelpCircle size={15} />
            Onboarding Tour
          </button>
        )}
      </div>

      {/* Skippable Step-by-Step Onboarding Tour */}
      {showTour && (
        <div
          className="rc-card-elevated"
          style={{
            marginBottom: 20,
            borderColor: 'rgba(87, 193, 255, 0.35)',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <ClayIcon icon={Sparkles} tone="blue" size="sm" />
              <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink)' }}>
                {TOUR_STEPS[tourStep].title}
              </span>
            </div>
            <button
              type="button"
              onClick={skipTour}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--mute)',
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              Skip Tour
            </button>
          </div>

          <p style={{ margin: 0, fontSize: 14, color: 'var(--body)' }}>
            {TOUR_STEPS[tourStep].body}
          </p>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              {TOUR_STEPS.map((_, idx) => (
                <span
                  key={idx}
                  style={{
                    width: idx === tourStep ? 22 : 8,
                    height: 6,
                    borderRadius: 99,
                    background: idx === tourStep ? 'var(--accent-blue)' : 'var(--hairline-strong)',
                    transition: 'width 0.2s ease',
                  }}
                />
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              {tourStep > 0 && (
                <button
                  type="button"
                  className="rc-btn-secondary"
                  onClick={() => setTourStep((s) => s - 1)}
                >
                  Back
                </button>
              )}
              {tourStep < TOUR_STEPS.length - 1 ? (
                <button
                  type="button"
                  className="rc-btn-primary"
                  onClick={() => setTourStep((s) => s + 1)}
                >
                  Next Step <ArrowRight size={14} />
                </button>
              ) : (
                <button type="button" className="rc-btn-primary" onClick={skipTour}>
                  Got it — Add Number Below
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add New Number Form */}
      <div className="rc-card" style={{ marginBottom: 20 }}>
        <form onSubmit={handleCreate} style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <input
            className="rc-input"
            placeholder="Sender label (e.g. Support Line NG)"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            style={{ flex: '1 1 220px' }}
          />
          <button type="submit" className="rc-btn-primary" disabled={submitting || !token}>
            <Plus size={15} />
            {submitting ? 'Creating...' : 'Connect New Number'}
          </button>
        </form>
      </div>

      {error && (
        <div style={{ marginBottom: 20 }}>
          <ErrorState message={error} onRetry={token ? () => void refresh(token) : undefined} />
        </div>
      )}

      {loading ? (
        <SkeletonTable rows={4} cols={4} />
      ) : senders.length === 0 ? (
        <EmptyState
          icon={Smartphone}
          tone="green"
          title="No WhatsApp senders connected"
          description="Add your first sender above to generate a Linked Devices QR code and receive your scoped API key."
        />
      ) : (
        <div className="rc-card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="rc-table-wrap">
            <table className="rc-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>Status</th>
                  <th>QR / Actions</th>
                </tr>
              </thead>
              <tbody>
                {senders.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <div style={{ color: 'var(--ink)', fontWeight: 500 }}>{s.name}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--ash)' }}><code>{s.id}</code></div>
                    </td>
                    <td style={{ color: 'var(--mute)' }}>{s.phone_number ?? 'Pending pair'}</td>
                    <td>
                      <span
                        className={`rc-badge ${
                          s.connection_status === 'connected'
                            ? 'rc-badge-green'
                            : s.connection_status === 'error' || s.connection_status === 'logged_out'
                              ? 'rc-badge-red'
                              : 'rc-badge-yellow'
                        }`}
                      >
                        {s.connection_status}
                      </span>
                    </td>
                    <td>
                      {qrImages[s.id] && (
                        <div style={{ marginBottom: 10 }}>
                          <img
                            src={qrImages[s.id]}
                            alt={`QR for ${s.name}`}
                            width={136}
                            height={136}
                            style={{ borderRadius: 8, background: '#fff', padding: 6 }}
                          />
                        </div>
                      )}
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        <button
                          type="button"
                          className="rc-btn-tertiary"
                          onClick={() => handleAction(s.id, 'connect')}
                        >
                          Reconnect
                        </button>
                        <button
                          type="button"
                          className="rc-btn-secondary"
                          onClick={() => handleAction(s.id, 'disconnect')}
                        >
                          Disconnect
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Step 2 Pop-Up Modal: One-Time API Key + Confirm + Redirect to Webhooks */}
      {createdModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 80,
            background: 'rgba(0,0,0,0.78)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            className="rc-card"
            style={{
              maxWidth: 500,
              width: '100%',
              borderColor: 'var(--hairline-strong)',
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <ClayIcon icon={KeyRound} tone="green" size="md" />
                <div>
                  <span className="rc-badge rc-badge-green" style={{ marginBottom: 4 }}>
                    Step 2 of 3 • Save Credentials
                  </span>
                  <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, color: 'var(--ink)' }}>
                    {createdModal.senderName} Created!
                  </h2>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setCreatedModal(null)}
                style={{ background: 'transparent', border: 'none', color: 'var(--mute)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--mute)' }}>
              Copy your scoped API key below. For security, Numa hashes this key and{' '}
              <strong style={{ color: 'var(--ink)' }}>will never show it again</strong>.
            </p>

            {/* Sender ID */}
            <div>
              <div style={{ fontSize: 12, color: 'var(--mute)', marginBottom: 4 }}>Sender ID</div>
              <div style={{ display: 'flex', gap: 8 }}>
                <code
                  style={{
                    flex: 1,
                    padding: '8px 10px',
                    borderRadius: 6,
                    background: 'var(--canvas)',
                    border: '1px solid var(--hairline)',
                    fontSize: 12.5,
                    color: 'var(--charcoal)',
                    wordBreak: 'break-all',
                  }}
                >
                  {createdModal.senderId}
                </code>
                <button
                  type="button"
                  className="rc-btn-tertiary"
                  onClick={() => void copyValue('sender', createdModal.senderId)}
                >
                  {copiedField === 'sender' ? <Check size={14} /> : <Copy size={14} />}
                </button>
              </div>
            </div>

            {/* One-Time API Key */}
            <div>
              <div style={{ fontSize: 12, color: 'var(--mute)', marginBottom: 4 }}>
                API Key (Shown Once)
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <code
                  style={{
                    flex: 1,
                    padding: '8px 10px',
                    borderRadius: 6,
                    background: 'var(--canvas)',
                    border: '1px solid var(--hairline-strong)',
                    fontSize: 12.5,
                    color: 'var(--accent-green)',
                    wordBreak: 'break-all',
                  }}
                >
                  {createdModal.rawKey}
                </code>
                <button
                  type="button"
                  className="rc-btn-primary"
                  onClick={() => void copyValue('key', createdModal.rawKey)}
                >
                  {copiedField === 'key' ? <Check size={14} /> : <Copy size={14} />}
                  {copiedField === 'key' ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 13.5,
                color: 'var(--body)',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={confirmedCopied}
                onChange={(e) => setConfirmedCopied(e.target.checked)}
              />
              I have copied and safely stored my API key.
            </label>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                className="rc-btn-secondary"
                onClick={() => setCreatedModal(null)}
              >
                Stay on Senders
              </button>
              <button
                type="button"
                className="rc-btn-primary"
                disabled={!confirmedCopied}
                onClick={() => {
                  const sid = createdModal.senderId;
                  setCreatedModal(null);
                  router.push(`/webhooks?onboarding=1&sender_id=${sid}`);
                }}
              >
                Continue to Webhooks <ArrowRight size={14} />
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
