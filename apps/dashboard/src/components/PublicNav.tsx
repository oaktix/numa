'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import { useSmoothScroll } from './SmoothScrollProvider';

export function PublicNav() {
  const [open, setOpen] = useState(false);
  const { stopScroll, startScroll } = useSmoothScroll();

  useEffect(() => {
    if (open) stopScroll();
    else startScroll();
  }, [open, stopScroll, startScroll]);

  return (
    <header
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 50,
        height: 56,
        background: 'rgba(7, 8, 10, 0.88)',
        backdropFilter: 'blur(12px)',
        borderBottom: '1px solid var(--hairline)',
      }}
    >
      <div
        className="rc-container"
        style={{
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            type="button"
            aria-label="Toggle navigation menu"
            onClick={() => setOpen((v) => !v)}
            className="pub-mobile-toggle"
            style={{
              background: 'transparent',
              border: '1px solid var(--hairline)',
              borderRadius: 6,
              color: 'var(--on-dark)',
              width: 36,
              height: 36,
              display: 'none',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>

          <Link
            href="/"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              fontWeight: 600,
              fontSize: 16,
              color: 'var(--on-dark)',
              letterSpacing: '-0.02em',
            }}
          >
            <span
              style={{
                width: 22,
                height: 22,
                borderRadius: 6,
                background: 'linear-gradient(135deg, #ff5757, #a1131a)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 12,
                fontWeight: 700,
                color: '#fff',
              }}
            >
              N
            </span>
            Numa
          </Link>
        </div>

        <nav
          className="pub-desktop-links"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 24,
            fontSize: 14,
            fontWeight: 500,
            color: 'var(--body)',
          }}
        >
          <Link href="/#features">Features</Link>
          <Link href="/#architecture">Architecture</Link>
          <Link href="/docs">Docs</Link>
          <Link href="/pricing">Pricing</Link>
        </nav>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Link
            href="/login"
            className="pub-signin-link"
            style={{ fontSize: 14, fontWeight: 500, color: 'var(--body)', padding: '6px 10px' }}
          >
            Sign in
          </Link>
          <Link href="/overview" className="rc-btn-primary">
            Open Console
          </Link>
        </div>
      </div>

      {open && (
        <div
          style={{
            position: 'fixed',
            inset: '56px 0 0 0',
            background: 'var(--canvas)',
            zIndex: 49,
            padding: 24,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            borderTop: '1px solid var(--hairline)',
          }}
        >
          <Link href="/#features" onClick={() => setOpen(false)} style={{ fontSize: 18, color: 'var(--ink)' }}>
            Features
          </Link>
          <Link href="/#architecture" onClick={() => setOpen(false)} style={{ fontSize: 18, color: 'var(--ink)' }}>
            Architecture
          </Link>
          <Link href="/docs" onClick={() => setOpen(false)} style={{ fontSize: 18, color: 'var(--ink)' }}>
            Docs
          </Link>
          <Link href="/pricing" onClick={() => setOpen(false)} style={{ fontSize: 18, color: 'var(--ink)' }}>
            Pricing
          </Link>
          <Link href="/login" onClick={() => setOpen(false)} style={{ fontSize: 18, color: 'var(--ink)' }}>
            Sign in
          </Link>
        </div>
      )}

      <style jsx>{`
        @media (max-width: 768px) {
          .pub-desktop-links,
          .pub-signin-link {
            display: none !important;
          }
          .pub-mobile-toggle {
            display: inline-flex !important;
          }
        }
      `}</style>
    </header>
  );
}
