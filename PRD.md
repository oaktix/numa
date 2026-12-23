# PRD: Numa — Private Multi-Number WhatsApp Messaging Gateway

**Document version:** 1.0  
**Product:** Numa  
**Status:** Draft / Phase 1-9 roadmap  

---

## 1. Overview

Numa is a private, internal WhatsApp messaging gateway that connects multiple independent WhatsApp accounts (Linked Devices) and exposes a central REST API for authorised internal applications to send and receive messages. Numa is built around a persistent WhatsApp connection engine rather than a conventional request-response messaging API.

**Primary purpose:** Allow internal applications (e.g., Housmata, Thryvee, Merk365) to submit outbound messages and receive inbound-message webhooks through multiple connected WhatsApp numbers, with no arbitrary Numa-imposed limit on connected senders.

**Target users:** Internal application teams, system administrators managing connected WhatsApp numbers.

---

## 2. Goals & Non-Goals

### Goals
- Support multiple independent WhatsApp sender sessions without hardcoded maximums.
- Outbound and inbound messaging via Linked Devices pairing (QR / pairing code).
- Persist encrypted WhatsApp session credentials in Supabase.
- Restore valid sessions after worker restarts / service interruptions.
- Require explicit `sender_id` on every outbound message request (no silent default selection).
- API key authentication with per-key sender permissions.
- Message status tracking and message history.
- Signed webhooks (HMAC-SHA256) for inbound and outbound events.
- Administrator dashboard for managing senders, API keys, webhooks, messages, and system health.
- Recovery after service interruptions (queue persistence, session restoration).
- Minimise infrastructure consumption; deployable on free-tier prototype hosting.

### Non-Goals (Prototype)
- No media messaging (later phase).
- No hard limit on sender count, but no guarantee of always-on inbound delivery on Render Free tier.
- No Redis unless technically justified.
- No persistent WhatsApp sessions or background loops inside Vercel functions.
- No anti-detection, ban evasion, rate-limit circumvention, or unauthorised bulk messaging.
- Production authorisation of automated messaging is outside technical scope; WhatsApp consumer terms compliance must be confirmed before live application-triggered messaging.

---

## 3. User Stories

| As a | I want to | So that |
|------|-----------|---------|
| Administrator | Connect WhatsApp numbers via QR pairing | Each internal application has a dedicated sender identity |
| Administrator | View sender connection status | I can monitor which numbers are online/offline |
| Internal application | Send a message specifying `sender_id` | Messages originate from the correct connected number |
| Internal application | Receive message ID immediately after submission | I can track message lifecycle without waiting for WhatsApp delivery |
| Administrator | Create and revoke API keys with sender permissions | Applications access only authorised resources |
| Administrator | Configure webhook endpoints | Applications receive inbound and outbound events |
| Administrator | View message history and statuses | I can audit sent and received messages |
| System | Restore sessions after Render wakes from sleep | Message processing resumes without re-scanning QR codes |
| System | Retry failed webhook deliveries | No event loss when destination is temporarily unavailable |

---

## 4. Functional Requirements

### 4.1 Connection Engine (Render)
**FR-1:** Maintain multiple independent WhatsApp sessions, one per sender.
**FR-2:** Support QR-based and pairing-code Linked Devices authentication.
**FR-3:** Each sender session has its own ID, auth credentials, Signal keys, connection status, event handlers, and lifecycle/recovery process.
**FR-4:** A connection failure on one sender must not terminate other senders' sessions.
**FR-5:** Persist credentials and Signal keys in a custom database-backed store (not `useMultiFileAuthState`).
**FR-6:** Enforce sender session lifecycle states: DISCONNECTED → PAIRING_REQUIRED → PAIRING_IN_PROGRESS → CONNECTED → CONNECTION_LOST → RECONNECTING → CONNECTED; invalid auth → PAIRING_REQUIRED.
**FR-7:** Distinguish temporary network interruption from logout requiring re-pairing.
**FR-8:** Implement database-backed worker lease so only one active worker owns a sender session.
**FR-9:** Process outbound queue: read job (visibility timeout), check sender session, send via WhatsApp adapter, persist outcome, archive/acknowledge job.
**FR-10:** Support `unknown` outcome and reconciliation to avoid blind resends after crashes.
**FR-11:** Capture inbound message events, identify receiving sender, normalize payload, persist inbound message, create webhook-delivery jobs.
**FR-12:** Webhook dispatcher delivers events to subscribed applications with HMAC-SHA256 signatures and retries.
**FR-13:** Health monitor reports worker and sender health.
**FR-14:** Expose authenticated internal endpoints: `GET /health`, `GET /ready`, `POST /internal/wake`, `POST /internal/senders/connect`, `POST /internal/senders/:id/disconnect`.

### 4.2 Dashboard & REST API (Vercel / Next.js)
**FR-15:** Administrator login via Supabase Auth.
**FR-16:** Pages: `/login`, `/overview`, `/senders`, `/senders/connect`, `/senders/[id]`, `/messages`, `/messages/[id]`, `/api-keys`, `/webhooks`, `/settings`.
**FR-17:** Pairing UI: request pairing session, display QR code, poll pairing status, show Connected state; QR data short-lived, removed after pairing or expiry.
**FR-18:** REST API endpoints:
- `POST /api/v1/messages` — submit outbound message
- `GET /api/v1/messages` — list messages
- `GET /api/v1/messages/:id` — retrieve message
- `GET /api/v1/senders` — list permitted senders
- `GET /api/v1/senders/:id` — get sender status
- `GET /api/v1/health` — API health
**FR-19:** Every outbound request must include `sender_id`; missing `sender_id` returns an error (no silent default).
**FR-20:** Per-API-key permitted sender IDs as access control (not a Numa-wide limit).
**FR-21:** Atomic message acceptance: message record + outbound queue entry in the same Supabase transaction (RPC function).
**FR-22:** Application receives message ID immediately after durable acceptance; does not wait for WhatsApp delivery.

### 4.3 Data & Infrastructure (Supabase)
**FR-23:** Tables: `profiles`, `api_keys`, `senders`, `wa_session_credentials`, `wa_signal_keys`, `wa_session_metadata`, `messages`, `webhook_endpoints`, `webhook_deliveries`, `audit_logs`, `worker_leases`.
**FR-24:** Queues (PGMQ): `outbound_messages`, `webhook_deliveries`.
**FR-25:** Encrypt WhatsApp credentials before writing to Supabase; master key in Render secret environment.
**FR-26:** Supabase RLS; service-role key only on trusted servers.
**FR-27:** Hash application API keys; never log credentials or session keys.
**FR-28:** Adaptive queue polling: short interval when active, back off when idle.

### 4.4 Security & Compliance
**FR-29:** Sign outgoing webhooks with HMAC-SHA256.
**FR-30:** Record administrative actions in `audit_logs`.
**FR-31:** One application's API key cannot access another application's messages unless explicitly permitted.
**FR-32:** No anti-detection, ban evasion, rate-limit circumvention, or unauthorised bulk messaging.
**FR-33:** Document that Linked Devices pairing does not by itself authorise automated third-party messaging; confirm authorisation before live use.

---

## 5. Non-Functional Requirements

| Category | Requirement |
|----------|-------------|
| Reliability | Sessions and queue jobs survive worker restart and Render sleep; recovery on wake. |
| Isolation | Failure of one sender does not affect other senders. |
| Performance | API responses short-lived (Vercel 300s limit); no persistent sessions in Vercel. |
| Scalability | No hardcoded sender limit; multiple independent sessions supported. |
| Security | Encrypted at-rest credentials, HMAC webhooks, hashed API keys, RLS, no secret logging. |
| Observability | Dashboard health indicators, sender statuses, webhook delivery logs, audit logs. |
| Maintainability | TypeScript throughout, monorepo with shared packages, database migrations, provider abstraction (`transport` package). |

---

## 6. Architecture

- **Dashboard application:** Next.js App Router + TypeScript, on Vercel. Auth, API keys, request validation, admin controls.
- **Connection engine:** Node.js on Render. WhatsApp library, session manager, outbound processor, inbound listener, webhook dispatcher.
- **Database:** Supabase (PostgreSQL + PGMQ queues). Source of truth.
- **Repo:** Monorepo (pnpm), `apps/dashboard`, `apps/worker`, `packages/{shared,database,validation,transport,types}`, `supabase/{migrations,functions,seed.sql}`.
- **WhatsApp library:** Baileys (provisional; proof-of-concept required against WPPConnect and whatsapp-web.js before lock-in).

---

## 7. Database Schema (Key Tables)

| Table | Purpose |
|-------|---------|
| `profiles` | Administrator profiles |
| `api_keys` | Application authentication |
| `senders` | Connected WhatsApp number records |
| `wa_session_credentials` | Encrypted auth credentials per sender |
| `wa_signal_keys` | Encrypted Signal key records |
| `wa_session_metadata` | Connection and recovery state |
| `messages` | Incoming and outgoing message records |
| `webhook_endpoints` | Application webhook configs |
| `webhook_deliveries` | Webhook attempts and outcomes |
| `audit_logs` | Administrative activity |
| `worker_leases` | Active session ownership |

Queues: `outbound_messages`, `webhook_deliveries`.

---

## 8. API Spec

**POST /api/v1/messages**
```json
{
  "sender_id": "sender_uuid",
  "to": "+2348012345678",
  "type": "text",
  "text": "Your payment has been confirmed."
}
```
Returns message ID after durable acceptance. Missing `sender_id` → error.

**GET /api/v1/senders/:id** — returns sender connection status.

Internal Render endpoints (authenticated): pairing, disconnect, wake, health, ready.

---

## 9. Implementation Roadmap

| Phase | Focus | Exit Condition |
|-------|-------|----------------|
| 1 | WhatsApp library research + two-session PoC | Two independent sessions survive process restart without re-scan |
| 2 | Monorepo, Supabase, Vercel, Render setup | Dashboard and worker run independently with Supabase |
| 3 | Encrypted session persistence + connection manager | Multiple senders manageable from backend |
| 4 | Sender dashboard (pairing, status, disconnect/reconnect) | Admin manages connections without server access |
| 5 | API key management (hash, permissions, revocation) | App authenticates with own key, accesses authorised resources only |
| 6 | Outbound messaging API + queue + statuses | Authorised app submits message, dashboard displays result |
| 7 | Inbound messages + event persistence + dedup | Inbound messages recorded against correct number |
| 8 | Webhooks + HMAC + retries + delivery logs | Apps receive signed updates and inbound events |
| 9 | Hardening, recovery tests, security review, prototype deployment | Demonstrable prototype with documented limitations |

---

## 10. Acceptance Tests (MVP)

1. Connect first number → authenticated and registered.
2. Connect second number → independent second session created.
3. Restart worker → both valid sessions restored.
4. Disconnect one sender → other senders unaffected.
5. Revoke API key → requests rejected.
6. Send using Sender A / Sender B → correct sender used.
7. Omit sender ID → request rejected.
8. Submit duplicate request → no unintended duplicate.
9. Receive WhatsApp message → Numa records inbound event.
10. Deliver webhook → receiving app gets signed event.
11. Webhook endpoint unavailable → delivery retried within policy.
12. Worker stops during processing → job recovered or reconciled.
13. Render sleeps → jobs remain persisted in Supabase.
14. Render wakes → sessions and jobs resume.

**Critical:** Two-number test must pass before investing in dashboard polish.

---

## 11. Risks & Open Questions

- **WhatsApp Terms:** Linked Devices is unofficial; consumer terms restrict automated/non-personal use. Confirm authorisation basis before live messaging.
- **Render Free tier:** Service sleeps after 15 min inactivity; inbound real-time delivery not guaranteed during sleep. Document as prototype limitation.
- **Library choice:** Baileys is provisional; PoC must validate multi-session, DB-backed persistence, and restart recovery.
- **Session persistence:** Signal key updates must be reliably persisted; concurrent key updates, reconnection, and recovery must be tested.

---

## 12. Success Metrics

- Two independent WhatsApp sessions connect and survive restart.
- Outbound message accepted and message ID returned within API timeout.
- Inbound message persisted and webhook delivered with valid HMAC signature.
- Zero cross-sender session interference.
- Zero credential exposure in logs.
- Prototype deployable on free-tier Vercel + Supabase + Render.
