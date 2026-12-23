'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import gsap from 'gsap';
import {
  Activity,
  BookOpen,
  KeyRound,
  Menu,
  MessageSquare,
  Search,
  Settings,
  Smartphone,
  Webhook,
  X,
} from 'lucide-react';
import { useSmoothScroll } from './SmoothScrollProvider';

const NAV_ITEMS = [
  { href: '/overview', label: 'Overview', icon: Activity },
  { href: '/senders', label: 'Senders', icon: Smartphone },
  { href: '/messages', label: 'Messages', icon: MessageSquare },
  { href: '/api-keys', label: 'API Keys', icon: KeyRound },
  { href: '/webhooks', label: 'Webhooks', icon: Webhook },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [query, setQuery] = useState('');
  const mainRef = useRef<HTMLElement>(null);
  const { stopScroll, startScroll } = useSmoothScroll();

  useEffect(() => {
    if (mobileOpen || cmdOpen) stopScroll();
    else startScroll();
  }, [mobileOpen, cmdOpen, stopScroll, startScroll]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!mainRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        mainRef.current,
        { opacity: 0, y: 10 },
        { opacity: 1, y: 0, duration: 0.3, ease: 'power2.out' },
      );
    });
    return () => ctx.revert();
  }, [pathname]);

  const cmdItems = [
    ...NAV_ITEMS.map((n) => ({ ...n, group: 'Console' })),
    { href: '/docs', label: 'API Docs', icon: BookOpen, group: 'Public' },
    { href: '/', label: 'Public Landing', icon: Activity, group: 'Public' },
  ].filter((item) => item.label.toLowerCase().includes(query.toLowerCase()));

  const renderNavLinks = (onClick?: () => void) =>
    NAV_ITEMS.map((item) => {
      const Icon = item.icon;
      const active = pathname === item.href;
      return (
        <Link
          key={item.href}
          href={item.href}
          onClick={onClick}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '8px 10px',
            borderRadius: 8,
            fontSize: 14,
            fontWeight: active ? 500 : 400,
            color: active ? 'var(--on-dark)' : 'var(--mute)',
            background: active ? 'var(--surface-card)' : 'transparent',
            border: '1px solid',
            borderColor: active ? 'var(--hairline)' : 'transparent',
          }}
        >
          <Icon size={16} />
          <span>{item.label}</span>
        </Link>
      );
    });

  return (
    <div className="dash-shell">
      {/* Mobile Header */}
      <header className="dash-mobile-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setMobileOpen(true)}
            style={{
              width: 36,
              height: 36,
              borderRadius: 6,
              border: '1px solid var(--hairline)',
              background: 'transparent',
              color: 'var(--on-dark)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <Menu size={18} />
          </button>
          <Link href="/" style={{ fontWeight: 600, color: 'var(--on-dark)' }}>
            Numa
          </Link>
        </div>
        <button
          type="button"
          className="rc-btn-tertiary"
          onClick={() => setCmdOpen(true)}
          style={{ height: 32, padding: '0 10px', fontSize: 12 }}
        >
          <Search size={13} />
          <span className="rc-keycap">⌘K</span>
        </button>
      </header>

      {/* Desktop Sidebar */}
      <aside className="dash-sidebar">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '4px 8px 16px',
          }}
        >
          <Link
            href="/"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              fontWeight: 600,
              fontSize: 16,
              color: 'var(--on-dark)',
            }}
          >
            <span
              style={{
                width: 20,
                height: 20,
                borderRadius: 5,
                background: 'linear-gradient(135deg, #ff5757, #a1131a)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 11,
                fontWeight: 700,
                color: '#fff',
              }}
            >
              N
            </span>
            Numa
          </Link>
          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            title="Command Palette (⌘K)"
            style={{
              background: 'transparent',
              border: 'none',
              padding: 0,
              cursor: 'pointer',
            }}
          >
            <span className="rc-keycap">⌘K</span>
          </button>
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
          {renderNavLinks()}
        </nav>

        <div style={{ borderTop: '1px solid var(--hairline)', paddingTop: 12, fontSize: 12, color: 'var(--ash)' }}>
          <Link href="/docs" style={{ display: 'block', padding: '4px 8px', color: 'var(--mute)' }}>
            API Documentation →
          </Link>
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 60,
            background: 'rgba(0,0,0,0.7)',
            display: 'flex',
          }}
          onClick={() => setMobileOpen(false)}
        >
          <div
            style={{
              width: 260,
              background: 'var(--surface)',
              borderRight: '1px solid var(--hairline)',
              padding: 18,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <span style={{ fontWeight: 600, color: 'var(--ink)' }}>Numa Console</span>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMobileOpen(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--mute)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>
            {renderNavLinks(() => setMobileOpen(false))}
          </div>
        </div>
      )}

      {/* Raycast ⌘K Command Palette Modal */}
      {cmdOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 70,
            background: 'rgba(0,0,0,0.72)',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'center',
            padding: '12vh 16px 0',
          }}
          onClick={() => setCmdOpen(false)}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 520,
              background: 'var(--surface)',
              border: '1px solid var(--hairline-strong)',
              borderRadius: 12,
              overflow: 'hidden',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ padding: 12, borderBottom: '1px solid var(--hairline)', display: 'flex', alignItems: 'center', gap: 10 }}>
              <Search size={16} color="var(--mute)" />
              <input
                autoFocus
                placeholder="Jump to page..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                style={{
                  flex: 1,
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--on-dark)',
                  outline: 'none',
                  fontSize: 14,
                }}
              />
              <span className="rc-keycap">Esc</span>
            </div>
            <div style={{ padding: 8, maxHeight: 300, overflowY: 'auto' }} data-lenis-prevent>
              {cmdItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.href}
                    type="button"
                    onClick={() => {
                      setCmdOpen(false);
                      setQuery('');
                      router.push(item.href);
                    }}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 10px',
                      borderRadius: 6,
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--on-dark)',
                      cursor: 'pointer',
                      fontSize: 14,
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <Icon size={15} color="var(--mute)" />
                      {item.label}
                    </span>
                    <span className="rc-badge">{item.group}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <main ref={mainRef} className="dash-main">
        <div style={{ maxWidth: 1080, margin: '0 auto' }}>{children}</div>
      </main>
    </div>
  );
}
