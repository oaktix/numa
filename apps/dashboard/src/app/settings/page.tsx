import Link from 'next/link';
import { Server, Shield } from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import { ClayIcon } from '@/components/ClayIcon';

export default function SettingsPage() {
  return (
    <DashboardShell>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ margin: '0 0 4px', fontSize: 24, fontWeight: 600, color: 'var(--ink)' }}>
          Settings
        </h1>
        <p style={{ margin: 0, fontSize: 14, color: 'var(--mute)' }}>
          Retention policies, free-tier prototype behavior, and upgrade path.
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
        <div className="rc-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
            <ClayIcon icon={Shield} tone="blue" size="md" />
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 500, color: 'var(--ink)' }}>
              Prototype Retention Defaults
            </h3>
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--mute)', fontSize: 14, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <li>Message bodies retention: <strong style={{ color: 'var(--ink)' }}>7 days</strong></li>
            <li>Message metadata retention: <strong style={{ color: 'var(--ink)' }}>30 days</strong></li>
            <li>Webhook delivery history: <strong style={{ color: 'var(--ink)' }}>14 days</strong></li>
          </ul>
        </div>

        <div className="rc-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
            <ClayIcon icon={Server} tone="yellow" size="md" />
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 500, color: 'var(--ink)' }}>
              Prototype Hosting &amp; Upgrade
            </h3>
          </div>
          <p style={{ margin: '0 0 16px', fontSize: 14, color: 'var(--mute)' }}>
            Dashboard runs on Vercel Hobby; Worker runs on Render Free (sleeps on inactivity);
            all sessions and queues persist in Supabase PostgreSQL.
          </p>
          <Link href="/pricing" className="rc-btn-secondary">
            View SaaS Upgrade Tiers →
          </Link>
        </div>
      </div>
    </DashboardShell>
  );
}
