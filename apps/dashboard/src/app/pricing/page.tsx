import Link from 'next/link';
import { Check } from 'lucide-react';
import { PublicNav } from '@/components/PublicNav';
import { PublicFooter } from '@/components/PublicFooter';
import { SpotlightCard } from '@/components/ReactBits';

const TIERS = [
  {
    name: 'Prototype',
    badge: 'Free Tier',
    price: '$0',
    period: '/ month',
    desc: 'Internal prototype running on Vercel Hobby, Render Free, and Supabase Free.',
    featured: false,
    cta: 'Launch Console',
    href: '/overview',
    features: [
      'Unlimited connected senders (RAM-bound)',
      'Encrypted Supabase session storage',
      'REST API v1 + idempotency keys',
      'HMAC-SHA256 signed webhooks',
      '7d body / 30d metadata retention',
    ],
  },
  {
    name: 'Pro',
    badge: 'Always-On',
    price: '$29',
    period: '/ month',
    desc: 'Dedicated always-on worker for zero cold starts and 24/7 real-time inbound events.',
    featured: true,
    cta: 'Get Pro',
    href: '/login',
    features: [
      'Everything in Prototype',
      'Always-on Render Starter+ worker',
      'Zero cold-start inbound & outbound',
      '90-day message & webhook history',
      'Priority health & lease recovery',
    ],
  },
  {
    name: 'Enterprise',
    badge: 'Multi-Tenant',
    price: 'Custom',
    period: '',
    desc: 'Horizontal multi-worker clusters with isolated VPCs and custom retention SLAs.',
    featured: false,
    cta: 'Read Docs',
    href: '/docs',
    features: [
      'Multi-worker lease orchestration',
      'Media messaging & templates',
      'Custom audit & compliance exports',
      'Dedicated Supabase & Render cluster',
      'SLA-backed uptime guarantees',
    ],
  },
];

export default function PricingPage() {
  return (
    <div style={{ minHeight: '100vh', background: 'var(--canvas)' }}>
      <PublicNav />

      <section className="rc-section">
        <div className="rc-container">
          <div style={{ maxWidth: 640, marginBottom: 48 }}>
            <span className="rc-badge rc-badge-blue" style={{ marginBottom: 12 }}>
              SaaS-Ready Tiers
            </span>
            <h1 style={{ margin: '0 0 12px', fontSize: 'clamp(32px, 5vw, 56px)', fontWeight: 500, color: 'var(--ink)', lineHeight: 1.15 }}>
              Simple, infrastructure-aligned pricing.
            </h1>
            <p style={{ margin: 0, fontSize: 18, color: 'var(--mute)' }}>
              Run Numa internally on free-tier infrastructure today, or upgrade to always-on SaaS
              tiers without changing a single line of integration code.
            </p>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
              gap: 16,
              marginBottom: 64,
            }}
          >
            {TIERS.map((tier) => (
              <SpotlightCard
                key={tier.name}
                className={tier.featured ? 'rc-card-elevated' : 'rc-card'}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                    <span style={{ fontSize: 22, fontWeight: 500, color: 'var(--ink)' }}>{tier.name}</span>
                    <span className="rc-badge">{tier.badge}</span>
                  </div>
                  <div style={{ marginBottom: 12 }}>
                    <span style={{ fontSize: 44, fontWeight: 600, color: 'var(--ink)' }}>{tier.price}</span>
                    <span style={{ fontSize: 14, color: 'var(--mute)' }}> {tier.period}</span>
                  </div>
                  <p style={{ margin: '0 0 24px', fontSize: 14, color: 'var(--mute)' }}>{tier.desc}</p>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 28 }}>
                    {tier.features.map((f) => (
                      <div key={f} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, color: 'var(--body)' }}>
                        <Check size={15} color="var(--accent-green)" style={{ flexShrink: 0 }} />
                        <span>{f}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <Link
                  href={tier.href}
                  className={tier.featured ? 'rc-btn-primary' : 'rc-btn-secondary'}
                  style={{ width: '100%' }}
                >
                  {tier.cta}
                </Link>
              </SpotlightCard>
            ))}
          </div>

          <div className="rc-card" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="rc-table-wrap">
              <table className="rc-table">
                <thead>
                  <tr>
                    <th>Capability</th>
                    <th>Prototype</th>
                    <th>Pro</th>
                    <th>Enterprise</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Independent WhatsApp Sessions</td>
                    <td>RAM-bound</td>
                    <td>RAM-bound</td>
                    <td>Clustered</td>
                  </tr>
                  <tr>
                    <td>Worker Availability</td>
                    <td>Sleeps on idle</td>
                    <td>24/7 Always-On</td>
                    <td>Multi-Region HA</td>
                  </tr>
                  <tr>
                    <td>Encryption</td>
                    <td>AES-256-GCM</td>
                    <td>AES-256-GCM</td>
                    <td>AES-256-GCM + KMS</td>
                  </tr>
                  <tr>
                    <td>Webhook Retries</td>
                    <td>5x Exponential</td>
                    <td>5x Exponential</td>
                    <td>Custom Policy</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      <PublicFooter />
    </div>
  );
}
