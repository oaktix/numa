# Numa — Non-Technical Product Requirements Document (PRD)

| Field | Value |
| :--- | :--- |
| **Product Name** | Numa (Working Name) |
| **Version** | 1.0.0 |
| **Status** | Approved Architecture / Ready for Development |
| **Date** | 2026-12-21 |
| **Category** | Internal WhatsApp Messaging Infrastructure |

---

## 1. Executive Summary

**Numa** is a centralized, multi-number WhatsApp messaging gateway built for internal use. It enables authorized internal applications to send and receive WhatsApp messages through independently connected WhatsApp accounts using WhatsApp's **Linked Devices** authentication model.

Instead of each internal product implementing and maintaining its own WhatsApp connection logic, session storage, and webhook handling, Numa provides a single, manageable, secure, and cost-conscious infrastructure layer.

- **Initial Business Model:** Internal tool only. There is no public SaaS commercialization at launch.
- **Hosting Strategy:** Free-tier prototype (Vercel, Supabase, Render) designed with a clean upgrade path to always-on production hosting without architectural redesign.

---

## 2. Vision & Mission

- **Vision:** Create a reusable messaging infrastructure that eliminates the need for each internal application to independently implement WhatsApp connection management and messaging integrations.
- **Mission:** Provide a centralized, manageable, secure, and cost-conscious WhatsApp messaging infrastructure for internal products.

### Core Value Proposition
- Centralized management of multiple WhatsApp numbers.
- Reusable REST API for internal applications.
- Independent, isolated WhatsApp sessions per connected number.
- Support for both inbound and outbound messaging.
- Real-time event delivery to internal apps via webhooks.
- Reduced integration complexity across all internal products.

---

## 3. Product Goals & Non-Goals

### Primary Goals
1. Allow administrators to connect multiple WhatsApp numbers (with no arbitrary Numa-imposed sender limit).
2. Maintain independent authentication sessions for each connected number.
3. Allow authorized applications to send messages through explicitly selected numbers (`sender_id`).
4. Receive incoming WhatsApp messages and forward relevant events to subscribed applications via webhooks.
5. Provide a centralized administrative dashboard for managing senders, API keys, webhooks, and messages.
6. Persist session credentials across worker restarts so numbers do not need frequent re-pairing.
7. Minimize infrastructure expenditure during prototyping by operating on free-tier services.

### Secondary Goals
- Provide message history and delivery status tracking.
- Issue application-specific API keys with per-sender access permissions.
- Maintain webhook delivery history and manual retry controls.
- Provide sender-level health monitoring.
- Support media messaging in a future phase.
- Enable seamless migration to always-on infrastructure without redesigning the database, API, or dashboard.

### Non-Goals (Out of Scope for Initial Release)
- Public SaaS subscriptions or public customer registration.
- Billing and payment processing.
- Advanced chatbot builders or AI conversation automation.
- Campaign management or marketing automation suites.
- Contact database management or advanced CRM functionality.

---

## 4. Stakeholders & Primary Users

| Role | Description | Key Responsibilities |
| :--- | :--- | :--- |
| **Product Owner & Administrator** | Manages the Numa platform and connected WhatsApp accounts. | Connect/disconnect numbers, create/revoke API keys, configure webhooks, monitor message activity, manage settings, review system health. |
| **Internal Application Developer** | Integrates internal products with Numa. | Authenticate with API keys, submit outbound messages with `sender_id`, register webhook endpoints, handle inbound/status events. |
| **Operations Personnel** | Monitors day-to-day messaging and sender health. | Review delivery outcomes, sender status, and recent activity. |
| **AI Development Agent** | Builds and maintains the system in Antigravity. | Implement components in phases, maintain migrations, run tests, document changes, and enforce PRD compliance. |

---

## 5. Confirmed Product Decisions

- **WhatsApp Integration:** Linked Devices pairing (QR code, plus pairing code where supported). Initial library candidate is **Baileys**, provisional until Phase 1 proof-of-concept validation.
- **Messaging Direction:** Both inbound and outbound messaging are enabled. Initial outbound message type is `text` (media types deferred to a later phase).
- **Sender Selection:** Manual sender selection via `sender_id` in every outbound API request. There is no default sender fallback.
- **Sender Limit:** No arbitrary Numa-imposed maximum on connected numbers.
- **Session Isolation:** Each connected number has an independent, encrypted, database-backed session.
- **Infrastructure Stack:**
  - Dashboard & API: **Next.js (App Router)** hosted on **Vercel**
  - Database, Auth & Queues: **Supabase** (PostgreSQL, Supabase Auth, Supabase Queues / PGMQ)
  - Connection Worker: **Node.js + TypeScript** hosted on **Render**

---

## 6. User Workflows

### Administrator Workflow
1. Administrator opens Numa and signs in via Supabase Auth.
2. Administrator reviews the system overview (connected senders, message counts, worker health).
3. Administrator navigates to **Senders** and initiates a new WhatsApp connection.
4. Numa generates a QR code (or supported pairing challenge).
5. Administrator scans/completes Linked Devices pairing in WhatsApp.
6. Numa encrypts and persists the session credentials.
7. The sender transitions to `connected` and becomes available for authorized applications.
8. Administrator monitors sender health, API key usage, and messaging activity.

### Developer Workflow
1. Administrator creates an application record and generates an API key, assigning permitted `sender_id`s.
2. Developer receives the API key securely (shown once at creation).
3. Developer integrates Numa's REST API (`/api/v1/messages`) and specifies `sender_id` in each outbound request.
4. Numa validates the request, stores the message, queues it durably, and returns a `message_id` with status `queued`.
5. The worker sends the message and updates transport/delivery statuses.
6. The application receives real-time status updates and inbound messages via signed webhooks.

---

## 7. Dashboard & UX Requirements

### Design Direction
- **Style:** Minimal, functional, modern administrative dashboard.
- **Principles:** Clarity, consistency, low visual complexity, responsive design, clear status indicators, accessible controls.
- **Avoid:** Unnecessary animations, decorative gradients, overloaded dashboards, unnecessary charts, or fake statistics.

### Navigation & Pages
| Page | Route | Key Capabilities |
| :--- | :--- | :--- |
| **Overview** | `/overview` | Total/connected/disconnected senders, messages sent/received, delivery outcomes, recent activity, worker health. |
| **Senders** | `/senders` | List connected numbers, connect new number (QR pairing), view status (`disconnected`, `pairing_required`, `pairing_in_progress`, `connected`, `connection_lost`, `reconnecting`, `logged_out`, `error`), rename, disconnect, reconnect, delete, view activity. |
| **Messages** | `/messages` | Outgoing and incoming message history; filter by sender, application, status; search by recipient; view message details. |
| **API Keys** | `/api-keys` | Generate API keys, view key prefix, assign application name and permitted senders, revoke keys, view last usage. |
| **Webhooks** | `/webhooks` | Register endpoints, configure event subscriptions, generate signing secrets, view delivery history, retry failed deliveries, enable/disable endpoints. |
| **Settings** | `/settings` | Administrator profile, system configuration, retention settings, worker status, environment information. |

---

## 8. Compliance & Responsible Use

- Numa uses a Linked Devices integration, which is unofficial unless explicitly authorized by WhatsApp.
- Users and administrators must:
  - Review applicable WhatsApp terms of service.
  - Ensure appropriate permission and consent for automated messaging.
  - Respect applicable account and platform restrictions.
- Numa must **not** implement anti-detection mechanisms, enforcement-evasion tactics, or unauthorized bulk messaging features.

---

## 9. Prototype Limitations & Upgrade Path

Because the initial prototype runs on free-tier hosting:
- **Render Free Web Service** sleeps after periods of inactivity and has an ephemeral local filesystem.
- Cold starts introduce processing delays.
- Continuous 24/7 inbound real-time availability cannot be guaranteed while the worker is asleep.

**Upgrade Path:** Move the Render worker to an always-on hosting plan while keeping the exact same Supabase database, REST API contract, and Vercel dashboard.

---

## 10. Phased Delivery Roadmap & Definition of Done

1. **Phase 1 (Critical):** WhatsApp Library Research & Proof of Concept (two independent sessions, QR auth, DB persistence, restart restoration).
2. **Phase 2:** Repository & Infrastructure Foundation.
3. **Phase 3 (Critical):** Session & Connection Infrastructure.
4. **Phase 4:** Administrator Dashboard.
5. **Phase 5:** Application API Key Management.
6. **Phase 6 (Critical):** Outbound Messaging.
7. **Phase 7 (Critical):** Inbound Messaging.
8. **Phase 8:** Webhook Infrastructure.
9. **Phase 9:** Monitoring & Hardening.
10. **Phase 10:** Prototype Deployment.

### Definition of Done
- Multiple independent WhatsApp Linked Devices sessions are managed and survive worker restarts.
- Administrators can manage senders, API keys, and webhooks via the dashboard.
- Internal applications authenticate with API keys, specify `sender_id` on every outbound request, and receive signed webhook events.
- Security, access controls, and automated tests pass.
- Prototype is deployed across Vercel, Render, and Supabase with limitations and upgrade path documented.
