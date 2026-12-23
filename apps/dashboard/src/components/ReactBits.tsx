'use client';

import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';

export function SpotlightCard({
  children,
  className = 'rc-card',
  spotlightColor = 'rgba(255, 255, 255, 0.06)',
  style,
}: {
  children: React.ReactNode;
  className?: string;
  spotlightColor?: string;
  style?: React.CSSProperties;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [opacity, setOpacity] = useState(0);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    setPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setOpacity(1)}
      onMouseLeave={() => setOpacity(0)}
      className={className}
      style={{ position: 'relative', overflow: 'hidden', ...style }}
    >
      <div
        aria-hidden="true"
        style={{
          pointerEvents: 'none',
          position: 'absolute',
          inset: -1,
          opacity,
          transition: 'opacity 0.25s ease',
          background: `radial-gradient(360px circle at ${pos.x}px ${pos.y}px, ${spotlightColor}, transparent 70%)`,
        }}
      />
      <div style={{ position: 'relative', zIndex: 1 }}>{children}</div>
    </div>
  );
}

export function ShimmerBadge({ text }: { text: string }) {
  return (
    <span
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        overflow: 'hidden',
        borderRadius: '9999px',
        padding: '4px 12px',
        fontSize: 12,
        fontWeight: 500,
        letterSpacing: '0.2px',
        color: 'var(--ink)',
        background: 'var(--surface-elevated)',
        border: '1px solid var(--hairline-strong)',
      }}
    >
      <span style={{ position: 'relative', zIndex: 1 }}>{text}</span>
      <span
        aria-hidden="true"
        className="rc-beam"
        style={{
          position: 'absolute',
          inset: 0,
          width: '50%',
          background:
            'linear-gradient(90deg, transparent, rgba(255,255,255,0.14), transparent)',
          pointerEvents: 'none',
        }}
      />
    </span>
  );
}

export function RollingNumber({ target }: { target: number }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const obj = { val: 0 };
    const tween = gsap.to(obj, {
      val: target,
      duration: 0.9,
      ease: 'power2.out',
      onUpdate: () => {
        if (ref.current) {
          ref.current.textContent = Math.round(obj.val).toLocaleString();
        }
      },
    });
    return () => {
      tween.kill();
    };
  }, [target]);

  return (
    <span ref={ref} style={{ fontVariantNumeric: 'tabular-nums' }}>
      {target.toLocaleString()}
    </span>
  );
}

export function MagneticButton({
  children,
  className = 'rc-btn-primary',
  onClick,
  type = 'button',
  style,
}: {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  type?: 'button' | 'submit';
  style?: React.CSSProperties;
}) {
  const btnRef = useRef<HTMLButtonElement>(null);

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - (rect.left + rect.width / 2)) * 0.22;
    const y = (e.clientY - (rect.top + rect.height / 2)) * 0.22;
    gsap.to(btnRef.current, { x, y, duration: 0.25, ease: 'power2.out' });
  };

  const handleMouseLeave = () => {
    gsap.to(btnRef.current, { x: 0, y: 0, duration: 0.45, ease: 'elastic.out(1, 0.45)' });
  };

  return (
    <button
      ref={btnRef}
      type={type}
      className={className}
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={style}
    >
      {children}
    </button>
  );
}
