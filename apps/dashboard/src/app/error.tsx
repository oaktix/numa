'use client';

import Link from 'next/link';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { ClayIcon } from '@/components/ClayIcon';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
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
          maxWidth: 460,
          width: '100%',
          textAlign: 'center',
          padding: '40px 28px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 14,
        }}
      >
        <ClayIcon icon={AlertTriangle} tone="red" size="lg" />
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 600, color: 'var(--ink)' }}>
          Something went wrong
        </h1>
        <p style={{ margin: 0, fontSize: 14, color: 'var(--mute)' }}>
          {error.message || 'An unexpected application error occurred.'}
        </p>
        <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
          <button type="button" className="rc-btn-primary" onClick={reset}>
            <RefreshCw size={14} />
            Try Again
          </button>
          <Link href="/overview" className="rc-btn-secondary">
            Console Overview
          </Link>
        </div>
      </div>
    </div>
  );
}
