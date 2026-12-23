# Numa — Technical Product Requirements Document (PRD)

| Field | Value |
| :--- | :--- |
| **Product Name** | Numa |
| **Version** | 1.0.0 |
| **Status** | Approved Architecture / Ready for Development |
| **Date** | 2026-12-21 |
| **Architecture Pattern** | Modular monorepo (`pnpm`) with independently deployable dashboard and worker |

---

## 1. System Architecture

Numa separates request-driven control/API logic from long-lived WhatsApp socket connections:

```text
Internal Apps ──(REST / Bearer API Key)──▶ Vercel (Next.js App Router)
                                               │
                                               ▼ (SQL / RPC / PGMQ)
                                           Supabase (PostgreSQL + Auth + Queues)
                                               ▲
                                               │ (Poll Queues / Persist Sessions)
                                           Render (Node.js + TypeScript Worker)
                                               │
                                               ▼ (Linked Devices)
                                           WhatsApp
```

### Component Responsibilities & Boundaries

| Component | Technology | Responsibilities | Strict Prohibitions |
| :--- | :--- | :--- | :--- |
| **Dashboard & API** | Next.js App Router on **Vercel** (Hobby) | Admin UI, Supabase Auth, API key management, `/api/v1/*` REST endpoints, request validation, atomic message + queue persistence, pairing UI, webhook config. | Must **not** hold persistent WhatsApp sockets, run permanent queue consumers, expose WA credentials to clients, or rely on long-running serverless tasks. |
| **Backend & Queues** | **Supabase** (PostgreSQL, Auth, PGMQ, RLS, RPC) | Store profiles, apps, hashed API keys, senders, encrypted WA credentials & Signal keys, messages, events, webhook configs/deliveries, worker leases, audit logs, and durable queues (`outbound_messages`, `webhook_deliveries`). | Must **not** store unencrypted WA credentials; avoid unnecessary Realtime subscriptions. |
| **Connection Worker** | Node.js + TypeScript on **Render** (Free Web Service, 1 instance) | Maintain WA sessions, generate pairing challenges, restore sessions on boot, process `outbound_messages`, listen for inbound events, dispatch `webhook_deliveries`, monitor health, expose authenticated internal endpoints. | Must **not** rely on local ephemeral filesystem for session persistence. |

---

## 2. Repository Structure

Monorepo managed with `pnpm` and TypeScript throughout:

```text
numa/
├── apps/
│   ├── dashboard/          # Next.js App Router dashboard & /api/v1 REST API
│   └── worker/             # Node.js WhatsApp connection & queue worker
├── packages/
│   ├── shared/             # Shared types, errors, utilities
│   ├── database/           # Supabase clients, typed queries, encryption helpers
│   ├── validation/         # Shared request/payload validation schemas
│   └── transport/          # WhatsApp provider abstraction & adapters
├── supabase/
│   └── migrations/         # PostgreSQL & PGMQ schema migrations
└── docs/                   # Technical, operational, and PRD documentation
```

---

## 3. WhatsApp Integration & Session Management

### Library Selection (Phase 1 Gate)
- **Candidates:** `Baileys` (initial preference), `WPPConnect`, `whatsapp-web.js`, or other maintained alternatives.
- **Criteria:** Maintenance activity, multi-session support, auth persistence, QR & pairing code support, inbound/outbound/media support, memory footprint, Render compatibility, documentation, security, and terms compatibility.
- **Rule:** Selection is provisional until Phase 1 Proof-of-Concept passes (2 independent sessions, DB-backed persistence, inbound/outbound test, restart restoration, isolated failure).

### Provider Abstraction (`packages/transport`)
All WhatsApp library specifics must be isolated behind a provider adapter interface:
- `createSession`
- `restoreSession`
- `disconnectSession`
- `getConnectionStatus`
- `sendTextMessage`
- `sendMediaMessage`
- `getPairingChallenge`
- `onIncomingMessage`
- `onConnectionUpdate`

### Session Persistence & Lifecycle
- **Database-Backed Store:** Credentials (`wa_session_credentials`) and Signal Protocol keys (`wa_signal_keys`) are encrypted at the application level using a master encryption key stored in Render secrets and persisted immediately in Supabase.
- **Single Active Owner:** `worker_leases` prevents concurrent workers from owning the same `sender_id`.
- **Failure Isolation:** One sender's disconnection or error must not crash or terminate other active sessions.
- **Connection States:** `disconnected`, `pairing_required`, `pairing_in_progress`, `connected`, `connection_lost`, `reconnecting`, `logged_out`, `error`.

---

## 4. Messaging Flows & Status Model

### Outbound Flow
1. Application calls `POST /api/v1/messages` with `sender_id`, `to`, `type` (`text` initially), and optional `idempotency_key` / `metadata`.
2. API authenticates Bearer key, verifies `sender_id` exists and is permitted for the application (no default sender fallback), validates payload and idempotency.
3. API atomically inserts into `messages` and enqueues a job in `outbound_messages` (PGMQ), returning `202`/`200` with `message_id` and status `queued`.
4. Worker (`MessageProcessor`) reads queue, checks sender availability, sends via `transport`, and persists transport outcome and delivery receipts.

### Inbound Flow
1. Worker (`EventListener`) captures incoming WhatsApp message, identifies receiving `sender_id`, normalizes payload, and deduplicates.
2. Persists record to `messages` and `message_events`.
3. Resolves authorized `webhook_endpoints` subscribed to `message.received` and enqueues jobs into `webhook_deliveries`.

### Message Statuses & Rules
- **Statuses:** `queued`, `processing`, `accepted`, `sent`, `delivered`, `read`, `failed`, `unknown`.
- **Rules:**
  - API acceptance (`queued`) ≠ WhatsApp delivery.
  - Transport acceptance (`accepted`/`sent`) must be distinguished from confirmed delivery (`delivered`/`read` only from confirmed receipts).
  - `unknown` outcomes must never automatically trigger blind duplicate sends.

---

## 5. REST API Specification (`/api/v1`)

- **Auth:** `Authorization: Bearer <api_key>` (keys are hashed before DB storage; prefix stored for display; secret never shown after creation).
- **Content-Type:** `application/json`

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `POST` | `/api/v1/messages` | Submit outbound message (`sender_id`, `to`, `type`, `text`, `metadata`). |
| `GET` | `/api/v1/messages` | Retrieve application-authorized message history (paginated). |
| `GET` | `/api/v1/messages/:id` | Retrieve single message details. |
| `GET` | `/api/v1/senders` | List senders authorized for the calling application. |
| `GET` | `/api/v1/senders/:id` | Retrieve status for an authorized sender. |
| `GET` | `/api/v1/health` | API health check. |

**Standard Error Codes:** `invalid_api_key`, `unauthorized_sender`, `sender_not_found`, `sender_disconnected`, `invalid_recipient`, `invalid_payload`, `missing_sender_id`, `duplicate_request`, `internal_error`.

---

## 6. Webhook Specification

- **Delivery Model:** Asynchronous durable queue (`webhook_deliveries`), exponential backoff retries, delivery attempt logging, and manual retry from dashboard.
- **Signing:** `HMAC-SHA256` with a separate encrypted signing secret per endpoint.
- **Headers:** `X-Numa-Event`, `X-Numa-Signature`, `X-Numa-Timestamp`, `X-Numa-Delivery-ID`.
- **Events:** `message.queued`, `message.processing`, `message.sent`, `message.delivered`, `message.read`, `message.failed`, `message.received`, `sender.connected`, `sender.disconnected`.
- **Isolation:** Webhook delivery must never block WhatsApp event processing.

---

## 7. Database Design (Supabase PostgreSQL)

All tables use UUID primary keys, foreign keys, and appropriate indexes. Row Level Security (RLS) is enabled, and session tables are restricted to trusted backend services.

| Table | Purpose | Key Columns |
| :--- | :--- | :--- |
| `profiles` | Admin profiles | `id`, `email`, `role`, `created_at` |
| `applications` | Registered internal apps | `id`, `name`, `description`, `status`, `created_at` |
| `api_keys` | App authentication | `id`, `application_id`, `key_hash`, `key_prefix`, `permissions`, `created_at`, `last_used_at`, `revoked_at` |
| `senders` | Connected WA accounts | `id`, `name`, `phone_number`, `connection_status`, `last_connected_at`, `last_disconnected_at`, `created_at`, `updated_at` |
| `wa_session_credentials` | Encrypted WA auth creds | `sender_id`, `encrypted_credentials`, `encryption_version`, `updated_at` |
| `wa_signal_keys` | Encrypted Signal keys | `sender_id`, `key_type`, `key_id`, `encrypted_value`, `updated_at` |
| `wa_session_metadata` | Session recovery state | `sender_id`, `session_state`, `last_restore_at`, `last_error`, `updated_at` |
| `messages` | Inbound/outbound records | `id`, `application_id`, `sender_id`, `recipient`, `direction`, `message_type`, `content`, `status`, `external_message_id`, `idempotency_key`, `created_at`, `updated_at` |
| `message_events` | Status/event history | `id`, `message_id`, `event_type`, `event_payload`, `created_at` |
| `webhook_endpoints` | App webhook configs | `id`, `application_id`, `url`, `encrypted_secret`, `subscribed_events`, `enabled`, `created_at` |
| `webhook_deliveries` | Delivery attempts | `id`, `endpoint_id`, `event_id`, `status`, `attempt_count`, `response_code`, `next_attempt_at`, `created_at` |
| `worker_leases` | Session ownership lock | `sender_id`, `worker_id`, `lease_expires_at`, `updated_at` |
| `audit_logs` | Admin audit trail | `id`, `actor_id`, `action`, `resource_type`, `resource_id`, `metadata`, `created_at` |

**PGMQ Queues:** `outbound_messages`, `webhook_deliveries`.

---

## 8. Worker Architecture (`apps/worker`)

### Core Modules
- `SessionManager`: Create, restore, persist credentials, manage session lifecycle.
- `ConnectionManager`: Track connections, enforce `worker_leases`, handle disconnections/reconnections.
- `MessageProcessor`: Poll `outbound_messages`, validate sender availability, send, persist outcomes.
- `EventListener`: Capture inbound messages & connection events, normalize, deduplicate, persist.
- `WebhookDispatcher`: Poll `webhook_deliveries`, sign payloads, deliver, retry with backoff, record attempts.
- `HealthMonitor`: Monitor worker/sender health and detect stale leases.

### Internal Endpoints (Authenticated via separate internal service credentials)
- `GET /health`
- `GET /ready`
- `POST /internal/wake`
- `POST /internal/senders/connect`
- `POST /internal/senders/:id/disconnect`

---

## 9. Free-Tier Optimization & Prototype Defaults

- **Worker:** 1 Render Free Web Service (`initial_message_concurrency = 1`), adaptive queue polling, best-effort wake requests, degraded availability indicator in UI.
- **Dashboard:** Vercel Hobby, paginated queries, no aggressive polling.
- **Database:** 1 Supabase Free project, indexed queries, compact metadata, retention cleanup:
  - Message bodies: `7 days`
  - Message metadata: `30 days`
  - Webhook delivery history: `14 days`

---

## 10. Security, Testing & Agent Execution Rules

### Security
- Application-level encryption for `wa_session_credentials`, `wa_signal_keys`, and `webhook_endpoints.encrypted_secret`.
- SHA-256/bcrypt-style hashing for `api_keys` (never stored in plaintext).
- Audit logging for API key creation/revocation, sender pairing/disconnection, and config changes (never log credentials).

### Testing Strategy
- **Unit:** API key validation, request validation, sender permissions, message normalization, HMAC signing, encryption/decryption, queue processing.
- **Integration:** Supabase connectivity, PGMQ insertion/retrieval, session persistence & restoration, API auth, webhook delivery.
- **E2E & Recovery:** Full connect → send → receive → webhook flow; worker restart, DB interruption, session disconnect, expired pairing, webhook failure, visibility timeout, ambiguous send outcome.

### Agent Execution Rules
1. Work in **phases with approval checkpoints** — do **not** build the entire app in one operation.
2. **Start with Phase 1 only:** Research & compare WhatsApp Linked Devices libraries, build a PoC demonstrating 2 independent sessions, DB-backed auth persistence, inbound events, outbound test messaging, and session restoration after worker restart.
3. Do **not** build the dashboard or full API until Phase 1 PoC passes.
4. No mock data in production code; mocks only in designated tests.
5. Every phase ends with a structured Phase Completion Report and an approval request before proceeding.
