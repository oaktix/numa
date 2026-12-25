'use client';

import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ArrowRight, CheckCircle2, QrCode, Send, Webhook, MessageSquare } from 'lucide-react';
import { ClayIcon, type ClayTone } from './ClayIcon';

interface FlowSlide {
  id: string;
  label: string;
  tone: ClayTone;
  icon: typeof Send;
  causeTitle: string;
  causePayload: string;
  effectSteps: string[];
  effectPayload: string;
}

const SLIDES: FlowSlide[] = [
  {
    id: 'outbound',
    label: '1. Outbound API',
    tone: 'blue',
    icon: Send,
    causeTitle: 'POST /api/v1/messages (Explicit sender_id)',
    causePayload: `{
  "sender_id": "9f8c2a10-4b3e-4e1a-9a11-112233445566",
  "to": "+2348012345678",
  "type": "text",
  "text": "Your payment has been confirmed.",
  "idempotency_key": "PAY-1001"
}`,
    effectSteps: [
      'Bearer API key verified & sender_id permission checked',
      'Message + outbound_messages PGMQ job committed atomically',
      'Render worker dequeues job & sends via Baileys WebSocket',
    ],
    effectPayload: `{
  "success": true,
  "message_id": "msg_7a91c4e2",
  "status": "queued"
}`,
  },
  {
    id: 'pairing',
    label: '2. Linked Devices Pair',
    tone: 'yellow',
    icon: QrCode,
    causeTitle: 'Administrator clicks "Connect New Number"',
    causePayload: `POST /api/admin/senders
{ "name": "Support Line NG" }`,
    effectSteps: [
      'Worker acquires single-owner lease in worker_leases',
      'Baileys generates QR challenge & stores state in Supabase',
      'Creds & Signal keys encrypted (AES-256-GCM) on creds.update',
    ],
    effectPayload: `{
  "sender_id": "9f8c2a10-...",
  "connection_status": "connected",
  "persistence": "encrypted_supabase"
}`,
  },
  {
    id: 'inbound',
    label: '3. Inbound Capture',
    tone: 'green',
    icon: MessageSquare,
    causeTitle: 'Customer replies on WhatsApp',
    causePayload: `WhatsApp -> Baileys messages.upsert
from: +2348012345678
text: "Thanks, received!"`,
    effectSteps: [
      'EventListener normalizes & deduplicates by external_message_id',
      'Persists inbound row to messages & message_events',
      'Enqueues signed delivery jobs into webhook_deliveries',
    ],
    effectPayload: `{
  "event": "message.received",
  "data": {
    "sender_id": "9f8c2a10-...",
    "from": "+2348012345678",
    "text": "Thanks, received!"
  }
}`,
  },
  {
    id: 'webhook',
    label: '4. Signed Webhook',
    tone: 'red',
    icon: Webhook,
    causeTitle: 'WebhookDispatcher delivers with HMAC-SHA256',
    causePayload: `Headers:
X-Numa-Event: message.received
X-Numa-Timestamp: 1734799999
X-Numa-Signature: sha256=9c8f...`,
    effectSteps: [
      'Endpoint secret decrypted in worker memory only',
      'Delivered asynchronously without blocking WhatsApp sockets',
      'Exponential backoff retry on 5xx or manual retry in console',
    ],
    effectPayload: `HTTP/1.1 200 OK
{ "acknowledged": true }`,
  },
];

export function InteractiveGateway() {
  const [activeIdx, setActiveIdx] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);
  const slide = SLIDES[activeIdx];

  useEffect(() => {
    if (!panelRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.gateway-slide-item',
        { opacity: 0, x: 18 },
        { opacity: 1, x: 0, duration: 0.35, stagger: 0.06, ease: 'power3.out' },
      );
    }, panelRef);
    return () => ctx.revert();
  }, [activeIdx]);

  return (
    <div className="rc-card" style={{ padding: 0, overflow: 'hidden' }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 8,
          padding: '14px 18px',
          borderBottom: '1px solid var(--hairline)',
          background: 'var(--surface-elevated)',
        }}
      >
        {SLIDES.map((s, idx) => {
          const active = idx === activeIdx;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setActiveIdx(idx)}
              style={{
                padding: '6px 12px',
                borderRadius: 9999,
                border: '1px solid',
                borderColor: active ? 'var(--hairline-strong)' : 'transparent',
                background: active ? 'var(--surface-card)' : 'transparent',
                color: active ? 'var(--on-dark)' : 'var(--mute)',
                fontSize: 13,
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              {s.label}
            </button>
          );
        })}
      </div>

      <div
        ref={panelRef}
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: 20,
          padding: 24,
        }}
      >
        <div className="gateway-slide-item" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <ClayIcon icon={slide.icon} tone={slide.tone} size="md" />
            <div>
              <div style={{ fontSize: 12, color: 'var(--mute)', textTransform: 'uppercase' }}>
                Cause / Trigger
              </div>
              <div style={{ fontSize: 15, fontWeight: 500, color: 'var(--ink)' }}>
                {slide.causeTitle}
              </div>
            </div>
          </div>
          <pre
            style={{
              margin: 0,
              padding: 14,
              borderRadius: 8,
              background: 'var(--canvas)',
              border: '1px solid var(--hairline)',
              color: 'var(--charcoal)',
              fontSize: 12.5,
              overflowX: 'auto',
            }}
          >
            <code>{slide.causePayload}</code>
          </pre>
        </div>

        <div className="gateway-slide-item" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ArrowRight size={16} color="var(--mute)" />
            <span style={{ fontSize: 12, color: 'var(--mute)', textTransform: 'uppercase' }}>
              Effect / System Response
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {slide.effectSteps.map((step) => (
              <div
                key={step}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 13.5,
                  color: 'var(--body)',
                }}
              >
                <CheckCircle2 size={15} color="var(--accent-green)" style={{ flexShrink: 0 }} />
                <span>{step}</span>
              </div>
            ))}
          </div>
          <pre
            style={{
              margin: 0,
              padding: 14,
              borderRadius: 8,
              background: 'var(--canvas)',
              border: '1px solid var(--hairline)',
              color: 'var(--accent-green)',
              fontSize: 12.5,
              overflowX: 'auto',
            }}
          >
            <code>{slide.effectPayload}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}
