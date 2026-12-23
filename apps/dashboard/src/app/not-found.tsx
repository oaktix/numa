import Link from 'next/link';
import { FileQuestion } from 'lucide-react';
import { ClayIcon } from '@/components/ClayIcon';

export default function NotFoundPage() {
  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'var(--canvas)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
      }}
    >
      <div
        className="rc-card"
        style={{
          maxWidth: 440,
          width: '100%',
          textAlign: 'center',
          padding: '40px 28px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 14,
        }}
      >
        <ClayIcon icon={FileQuestion} tone="yellow" size="lg" />
        <span className="rc-badge">404 • Route Not Found</span>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600, color: 'var(--ink)' }}>
          This page does not exist.
        </h1>
        <p style={{ margin: 0, fontSize: 14, color: 'var(--mute)' }}>
          The route you requested could not be found in Numa. Return to the console or public home.
        </p>
        <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
          <Link href="/" className="rc-btn-secondary">
            Home
          </Link>
          <Link href="/overview" className="rc-btn-primary">
            Open Console
          </Link>
        </div>
      </div>
    </div>
  );
}
