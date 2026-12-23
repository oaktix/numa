'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Lock } from 'lucide-react';
import {
  createSupabaseBrowserClient,
  DEMO_TOKEN_STORAGE_KEY,
  isSupabaseConfigured,
} from '@/lib/supabase-browser';
import { ClayIcon } from '@/components/ClayIcon';

const DEMO_EMAIL = 'admin@numa.local';
const DEMO_PASS = 'numa-admin-2026';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState(isSupabaseConfigured ? '' : DEMO_EMAIL);
  const [password, setPassword] = useState(isSupabaseConfigured ? '' : DEMO_PASS);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (!isSupabaseConfigured) {
        if (email.trim() === DEMO_EMAIL && password === DEMO_PASS) {
          window.localStorage.setItem(DEMO_TOKEN_STORAGE_KEY, 'numa-local-demo-admin');
          router.push('/overview');
          return;
        }
        setError('Invalid local demo credentials. Use admin@numa.local / numa-admin-2026.');
        return;
      }

      const supabase = createSupabaseBrowserClient();
      const { error: authErr } = await supabase.auth.signInWithPassword({ email, password });
      if (authErr) {
        setError(authErr.message);
        return;
      }
      router.push('/overview');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'var(--canvas)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}
    >
      <div className="rc-card" style={{ maxWidth: 420, width: '100%' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
          <ClayIcon icon={Lock} tone="blue" size="md" />
          <div>
            <h1 style={{ margin: 0, fontSize: 20, fontWeight: 600, color: 'var(--ink)' }}>
              Numa Admin Sign In
            </h1>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--mute)' }}>
              {isSupabaseConfigured ? 'Authenticate via Supabase Auth' : 'Local Sandbox Mode (Offline)'}
            </p>
          </div>
        </div>

        {!isSupabaseConfigured && (
          <div
            style={{
              marginBottom: 16,
              padding: 12,
              borderRadius: 8,
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline)',
              fontSize: 12.5,
              color: 'var(--body)',
            }}
          >
            <div style={{ color: 'var(--accent-green)', fontWeight: 500, marginBottom: 4 }}>
              Local Demo Admin Account
            </div>
            <div>Email: <code>{DEMO_EMAIL}</code></div>
            <div>Password: <code>{DEMO_PASS}</code></div>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <input
            className="rc-input"
            type="email"
            placeholder="Admin email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <input
            className="rc-input"
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          {error && (
            <div className="rc-badge rc-badge-red" style={{ padding: '8px 10px' }}>
              {error}
            </div>
          )}
          <button type="submit" className="rc-btn-primary" disabled={loading} style={{ width: '100%' }}>
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div style={{ marginTop: 16, textAlign: 'center', fontSize: 13, color: 'var(--mute)' }}>
          <Link href="/">← Back to Numa home</Link>
        </div>
      </div>
    </div>
  );
}
