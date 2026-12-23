import Link from 'next/link';

export function PublicFooter() {
  return (
    <footer
      style={{
        background: 'var(--canvas)',
        borderTop: '1px solid var(--hairline)',
        padding: '64px 0',
        position: 'relative',
      }}
    >
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 2,
          background: 'linear-gradient(90deg, transparent, #ff5757, #a1131a, transparent)',
          opacity: 0.45,
        }}
      />
      <div className="rc-container">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: 32,
            marginBottom: 48,
          }}
        >
          <div>
            <div style={{ color: 'var(--on-dark)', fontWeight: 600, marginBottom: 12 }}>Numa</div>
            <p style={{ fontSize: 13, color: 'var(--mute)', margin: 0 }}>
              Multi-number WhatsApp Linked Devices gateway for internal products &amp; SaaS scale.
            </p>
          </div>
          <div>
            <div style={{ color: 'var(--on-dark)', fontSize: 13, fontWeight: 500, marginBottom: 10 }}>
              Product
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, color: 'var(--mute)' }}>
              <Link href="/#features">Features</Link>
              <Link href="/#architecture">Architecture</Link>
              <Link href="/pricing">Pricing</Link>
            </div>
          </div>
          <div>
            <div style={{ color: 'var(--on-dark)', fontSize: 13, fontWeight: 500, marginBottom: 10 }}>
              Developers
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, color: 'var(--mute)' }}>
              <Link href="/docs">REST API v1</Link>
              <Link href="/docs#webhooks">Signed Webhooks</Link>
              <Link href="/docs#wordpress">WordPress Plugin</Link>
              <Link href="/api/v1/health">Health Endpoint</Link>
            </div>
          </div>
          <div>
            <div style={{ color: 'var(--on-dark)', fontSize: 13, fontWeight: 500, marginBottom: 10 }}>
              Console
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, color: 'var(--mute)' }}>
              <Link href="/overview">Overview</Link>
              <Link href="/senders">Senders</Link>
              <Link href="/api-keys">API Keys</Link>
              <Link href="/login">Admin Sign In</Link>
            </div>
          </div>
        </div>
        <div
          style={{
            borderTop: '1px solid var(--hairline)',
            paddingTop: 20,
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            gap: 12,
            fontSize: 12,
            color: 'var(--ash)',
          }}
        >
          <span>© 2026 Numa Messaging Infrastructure.</span>
          <span>Raycast-inspired Dark Surface Architecture</span>
        </div>
      </div>
    </footer>
  );
}
