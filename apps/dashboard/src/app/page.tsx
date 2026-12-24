'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import gsap from 'gsap';
import {
  ArrowRight,
  KeyRound,
  MessageSquare,
  Smartphone,
  Webhook,
} from 'lucide-react';
import { PublicNav } from '@/components/PublicNav';
import { PublicFooter } from '@/components/PublicFooter';
import { ClayIcon } from '@/components/ClayIcon';
import { InteractiveGateway } from '@/components/InteractiveGateway';
import { MagneticButton, RollingNumber, ShimmerBadge, SpotlightCard } from '@/components/ReactBits';

export default function LandingPage() {
  const heroRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!heroRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.from('.hero-anim', {
        opacity: 0,
        y: 22,
        duration: 0.65,
        stagger: 0.09,
        ease: 'power3.out',
      });
    }, heroRef);
    return () => ctx.revert();
  }, []);

  return (
    <div style={{ minHeight: '100vh', background: 'var(--canvas)' }}>
      <PublicNav />

      {/* Signature Raycast Hero Stripe Band */}
      <section ref={heroRef} className="rc-hero-stripes" style={{ padding: '88px 0 72px' }}>
        <div className="rc-container" style={{ position: 'relative', zIndex: 1 }}>
          <div style={{ maxWidth: 760, margin: '0 auto', textAlign: 'center' }}>
            <div className="hero-anim" style={{ marginBottom: 20 }}>
              <ShimmerBadge text="Ready to Use" />
            </div>

            <h1
              className="hero-anim"
              style={{
                margin: '0 0 18px',
                fontSize: 'clamp(36px, 6vw, 64px)',
                fontWeight: 600,
                lineHeight: 1.08,
                color: 'var(--ink)',
                letterSpacing: '-0.02em',
              }}
            >
              Send and receive WhatsApp messages from your own number.
            </h1>

            <p
              className="hero-anim"
              style={{
                margin: '0 auto 28px',
                maxWidth: 600,
                fontSize: 18,
                lineHeight: 1.6,
                color: 'var(--body)',
              }}
            >
              Connect your WhatsApp number once, then send and receive messages through a simple
              API. Perfect for customer support, notifications, and chatbots — no complicated setup
              needed.
            </p>

            <div
              className="hero-anim"
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'center',
                gap: 12,
                marginBottom: 48,
              }}
            >
              <Link href="/overview">
                <MagneticButton>
                  Get Started <ArrowRight size={15} />
                </MagneticButton>
              </Link>
              <Link href="/docs" className="rc-btn-secondary">
                See How It Works
              </Link>
            </div>
          </div>

          {/* Raycast Command-Palette Mockup */}
          <div
            className="hero-anim"
            style={{
              maxWidth: 920,
              margin: '0 auto',
              background: 'var(--surface)',
              border: '1px solid var(--hairline)',
              borderRadius: 16,
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 16px',
                borderBottom: '1px solid var(--hairline)',
                background: 'var(--surface-elevated)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 10, height: 10, borderRadius: 99, background: '#ff5f57' }} />
                <span style={{ width: 10, height: 10, borderRadius: 99, background: '#febc2e' }} />
                <span style={{ width: 10, height: 10, borderRadius: 99, background: '#28c840' }} />
                <span style={{ marginLeft: 10, fontSize: 13, color: 'var(--mute)' }}>
                  numa-gateway — command palette
                </span>
              </div>
              <div style={{ display: 'flex', gap: 4 }}>
                <span className="rc-keycap">⌘</span>
                <span className="rc-keycap">K</span>
              </div>
            </div>

            <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {[
                {
                  icon: Smartphone,
                  tone: 'green' as const,
                  title: 'Connect Your WhatsApp Number',
                  meta: 'Link your phone via QR code',
                  badge: 'Connected',
                  keycap: '⏎',
                },
                {
                  icon: KeyRound,
                  tone: 'blue' as const,
                  title: 'Send Your First Message',
                  meta: 'Simple API call, works instantly',
                  badge: 'Easy',
                  keycap: '⌘ 2',
                },
                {
                  icon: Webhook,
                  tone: 'yellow' as const,
                  title: 'Receive Replies Automatically',
                  meta: 'Get notified when customers reply',
                  badge: 'Instant',
                  keycap: '⌘ 3',
                },
              ].map((row, idx) => (
                <div
                  key={row.title}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '10px 12px',
                    borderRadius: 8,
                    background: idx === 0 ? 'var(--surface-card)' : 'transparent',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                    <ClayIcon icon={row.icon} tone={row.tone} size="sm" />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--ink)' }}>
                        {row.title}
                      </div>
                      <div style={{ fontSize: 12.5, color: 'var(--mute)' }}>{row.meta}</div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="rc-badge">{row.badge}</span>
                    <span className="rc-keycap">{row.keycap}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Metrics Strip */}
      <section style={{ borderTop: '1px solid var(--hairline)', borderBottom: '1px solid var(--hairline)', padding: '32px 0' }}>
        <div
          className="rc-container"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: 20,
            textAlign: 'center',
          }}
        >
          <div>
            <div style={{ fontSize: 28, fontWeight: 600, color: 'var(--ink)' }}>
              <RollingNumber target={256} />-bit
            </div>
            <div style={{ fontSize: 13, color: 'var(--mute)' }}>Secure Encryption</div>
          </div>
          <div>
            <div style={{ fontSize: 28, fontWeight: 600, color: 'var(--ink)' }}>
              ~<RollingNumber target={45} /> MB
            </div>
            <div style={{ fontSize: 13, color: 'var(--mute)' }}>Memory Per Connection</div>
          </div>
          <div>
            <div style={{ fontSize: 28, fontWeight: 600, color: 'var(--ink)' }}>
              <RollingNumber target={0} /> Extra
            </div>
            <div style={{ fontSize: 13, color: 'var(--mute)' }}>Servers to Manage</div>
          </div>
          <div>
            <div style={{ fontSize: 28, fontWeight: 600, color: 'var(--ink)' }}>
              <RollingNumber target={100} />%
            </div>
            <div style={{ fontSize: 13, color: 'var(--mute)' }}>Your Number, Your Messages</div>
          </div>
        </div>
      </section>

      {/* Claymorphic Feature Bento */}
      <section id="features" className="rc-section">
        <div className="rc-container">
          <div style={{ maxWidth: 620, marginBottom: 40 }}>
            <h2 style={{ margin: '0 0 10px', fontSize: 'clamp(28px, 4vw, 44px)', fontWeight: 500, color: 'var(--ink)' }}>
              Everything you need to get started.
            </h2>
            <p style={{ margin: 0, color: 'var(--mute)' }}>
              Connect your WhatsApp number, send messages, and receive replies — all in one place.
            </p>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
              gap: 16,
            }}
          >
            <SpotlightCard>
              <ClayIcon icon={Smartphone} tone="blue" size="md" />
              <h3 style={{ margin: '16px 0 8px', fontSize: 18, fontWeight: 500, color: 'var(--ink)' }}>
                Multiple WhatsApp Numbers
              </h3>
              <p style={{ margin: 0, fontSize: 14, color: 'var(--mute)' }}>
                Connect as many WhatsApp numbers as you need. Each one works independently so
                messages never get mixed up.
              </p>
            </SpotlightCard>

            <SpotlightCard>
              <ClayIcon icon={KeyRound} tone="green" size="md" />
              <h3 style={{ margin: '16px 0 8px', fontSize: 18, fontWeight: 500, color: 'var(--ink)' }}>
                Secure Connections
              </h3>
              <p style={{ margin: 0, fontSize: 14, color: 'var(--mute)' }}>
                Your login details are encrypted and stored safely. They're restored automatically
                if the system restarts.
              </p>
            </SpotlightCard>

            <SpotlightCard>
              <ClayIcon icon={Webhook} tone="yellow" size="md" />
              <h3 style={{ margin: '16px 0 8px', fontSize: 18, fontWeight: 500, color: 'var(--ink)' }}>
                Reliable Message Delivery
              </h3>
              <p style={{ margin: 0, fontSize: 14, color: 'var(--mute)' }}>
                Messages are queued and delivered even if there's a temporary connection issue.
                Nothing gets lost.
              </p>
            </SpotlightCard>

            <SpotlightCard>
              <ClayIcon icon={MessageSquare} tone="red" size="md" />
              <h3 style={{ margin: '16px 0 8px', fontSize: 18, fontWeight: 500, color: 'var(--ink)' }}>
                Safe API Keys
              </h3>
              <p style={{ margin: 0, fontSize: 14, color: 'var(--mute)' }}>
                API keys are scoped to specific numbers and every webhook is verified so only your
                system receives your messages.
              </p>
            </SpotlightCard>
          </div>
        </div>
      </section>

      {/* Interactive Cause & Effect Gateway */}
      <section id="architecture" className="rc-section" style={{ paddingTop: 0 }}>
        <div className="rc-container">
          <div style={{ maxWidth: 640, marginBottom: 28 }}>
            <h2 style={{ margin: '0 0 10px', fontSize: 'clamp(26px, 4vw, 40px)', fontWeight: 500, color: 'var(--ink)' }}>
              See How It Works
            </h2>
            <p style={{ margin: 0, color: 'var(--mute)' }}>
              Click any stage below to follow a message from your app to WhatsApp and back.
            </p>
          </div>
          <InteractiveGateway />
        </div>
      </section>

      {/* SaaS-Ready CTA Band */}
      <section className="rc-section" style={{ paddingTop: 0 }}>
        <div className="rc-container">
          <div
            className="rc-card-elevated"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 24,
              padding: 32,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <ClayIcon icon={MessageSquare} tone="green" size="lg" />
              <div>
                <h3 style={{ margin: '0 0 4px', fontSize: 20, fontWeight: 500, color: 'var(--ink)' }}>
                  Start for free, grow at your own pace.
                </h3>
                <p style={{ margin: 0, fontSize: 14, color: 'var(--mute)' }}>
                  Connect your first WhatsApp number in minutes. Upgrade whenever you need more.
                </p>
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <a href="/downloads/numa-whatsapp.zip" download="numa-whatsapp.zip" className="rc-btn-secondary">
                Download WordPress Plugin
              </a>
              <Link href="/pricing" className="rc-btn-secondary">
                View Pricing
              </Link>
              <Link href="/overview" className="rc-btn-primary">
                Open Console
              </Link>
            </div>
          </div>
        </div>
      </section>

      <PublicFooter />
    </div>
  );
}
