'use client';

import { AlertTriangle, RefreshCw, type LucideIcon } from 'lucide-react';
import { ClayIcon, type ClayTone } from './ClayIcon';

export function Skeleton({
  width = '100%',
  height = 16,
  borderRadius = 6,
}: {
  width?: string | number;
  height?: number;
  borderRadius?: number;
}) {
  return (
    <div
      className="rc-skeleton"
      style={{ width, height, borderRadius }}
      aria-hidden="true"
    />
  );
}

export function SkeletonTable({ rows = 5, cols = 4 }: { rows?: number; cols?: number }) {
  return (
    <div className="rc-card" aria-busy="true" aria-label="Loading data">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div
            key={rIdx}
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
              gap: 12,
            }}
          >
            {Array.from({ length: cols }).map((__, cIdx) => (
              <Skeleton key={cIdx} height={18} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  tone = 'neutral',
  title,
  description,
  ctaLabel,
  onCtaClick,
  ctaHref,
}: {
  icon: LucideIcon;
  tone?: ClayTone;
  title: string;
  description: string;
  ctaLabel?: string;
  onCtaClick?: () => void;
  ctaHref?: string;
}) {
  return (
    <div
      className="rc-card"
      style={{
        textAlign: 'center',
        padding: '48px 24px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 14,
      }}
    >
      <ClayIcon icon={icon} tone={tone} size="lg" />
      <div style={{ maxWidth: 420 }}>
        <h3 style={{ margin: '0 0 6px', color: 'var(--ink)', fontSize: 18, fontWeight: 500 }}>
          {title}
        </h3>
        <p style={{ margin: 0, color: 'var(--mute)', fontSize: 14 }}>{description}</p>
      </div>
      {ctaLabel && onCtaClick && (
        <button type="button" className="rc-btn-primary" onClick={onCtaClick}>
          {ctaLabel}
        </button>
      )}
      {ctaLabel && ctaHref && !onCtaClick && (
        <a href={ctaHref} className="rc-btn-primary">
          {ctaLabel}
        </a>
      )}
    </div>
  );
}

export function ErrorState({
  title = 'Unable to load data',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      className="rc-card"
      role="alert"
      style={{
        borderColor: 'rgba(255, 97, 97, 0.35)',
        background: 'rgba(255, 97, 97, 0.04)',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <ClayIcon icon={AlertTriangle} tone="red" size="md" />
        <div>
          <div style={{ color: 'var(--ink)', fontWeight: 500, fontSize: 15 }}>{title}</div>
          <div style={{ color: 'var(--mute)', fontSize: 13 }}>{message}</div>
        </div>
      </div>
      {onRetry && (
        <button type="button" className="rc-btn-secondary" onClick={onRetry}>
          <RefreshCw size={14} />
          Retry
        </button>
      )}
    </div>
  );
}
