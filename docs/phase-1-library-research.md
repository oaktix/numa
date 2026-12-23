# Phase 1: WhatsApp Linked Devices Library Research & Selection

| Field | Value |
| :--- | :--- |
| **Phase** | Phase 1 — WhatsApp Library Research and Proof of Concept |
| **Date** | 2026-12-21 |
| **Provisional Selection** | **Baileys** (`baileys` v7.2.4 / `@whiskeysockets/baileys`) |
| **Status** | Provisional — Pending Live Multi-Session PoC Validation |

---

## 1. Candidate Libraries Evaluated

1. **Baileys** (`baileys` / `@whiskeysockets/baileys` v7.2.4) — Pure TypeScript/Node.js WebSocket implementation of the WhatsApp Web multi-device (Linked Devices) protocol using Protocol Buffers and Signal Protocol encryption.
2. **WPPConnect** (`@wppconnect-team/wppconnect`) — Headless Chromium / Puppeteer-based automation injecting `WA-JS` into `web.whatsapp.com`.
3. **whatsapp-web.js** (`whatsapp-web.js`) — Headless Chromium / Puppeteer-based automation controlling `web.whatsapp.com` via DOM/internal JS evaluation.

---

## 2. Evaluation Matrix (PRD Criteria)

| Criterion | Baileys (v7.2.4) | WPPConnect | whatsapp-web.js |
| :--- | :--- | :--- | :--- |
| **Maintenance Activity** | Active (v7.x monorepo, Node >= 20, active community) | Active (`WA-JS` updates) | Active, slower protocol/DOM recovery at times |
| **Multi-Session Support** | Application-managed map of independent socket instances; clean isolation | Supported via separate browser contexts/pages | Supported via separate Puppeteer instances (`LocalAuth`/`RemoteAuth`) |
| **Authentication Persistence** | Custom `AuthenticationState` (`creds` + `keys` interface) — trivially backed by PostgreSQL/Supabase | Filesystem / custom token store tied to Chromium profile | `LocalAuth` (filesystem) or `RemoteAuth` (zipped Chromium profile blobs) |
| **QR Pairing** | Native (`connection.update` emits `qr` string) | Native | Native |
| **Pairing Code Support** | Supported (`sock.requestPairingCode(phoneNumber)`) | Supported | Supported (recent versions) |
| **Inbound Events** | Native (`messages.upsert`, `messages.update`, `connection.update`) | Native | Native |
| **Outbound Messaging** | Native (`sock.sendMessage`) | Native | Native |
| **Media Support** | Native (Buffer/Stream/URL upload & download) | Native | Native |
| **Memory Consumption** | **~30–60 MB per session** (no browser) | **~200–400 MB per session** (Chromium) | **~200–500 MB per session** (Chromium) |
| **Runtime Requirements** | Node.js >= 20 only (no system browser binaries) | Node.js + Chromium + shared system libs | Node.js + Chromium + shared system libs |
| **Render Free-Tier Compatibility** | **High** — Render Free Web Service has **512 MB RAM** limit; Baileys fits multiple sessions comfortably | **Poor** — 2 sessions would exceed 512 MB RAM and OOM | **Poor** — 2 sessions would exceed 512 MB RAM and OOM |
| **Documentation Quality** | Good (`baileys.wiki`, TypeScript types, examples) | Good | Good |
| **Security Considerations** | Direct Signal keys in Node memory; easy to encrypt at rest before DB write; no browser sandbox surface | Full browser profile persistence (harder to encrypt granularly) | Full browser profile persistence (large binary blobs) |
| **Platform Terms Compatibility** | Unofficial Linked Devices protocol; requires consent-based, non-bulk usage per PRD compliance rules | Unofficial Web automation; same compliance constraints | Unofficial Web automation; same compliance constraints |

---

## 3. Selection Decision

**Provisional Winner: `Baileys` (`baileys` v7.2.4)**

### Rationale
1. **Render Free-Tier Viability (512 MB RAM):** Chromium-based libraries (`WPPConnect`, `whatsapp-web.js`) consume 200–500 MB RAM per session, making 2+ concurrent sessions impossible on a 512 MB Render Free instance. Baileys uses ~30–60 MB per session.
2. **Database-Backed Session Persistence:** Baileys' `AuthenticationState` interface (`creds` + `SignalKeyStore`) maps cleanly to encrypted rows in Supabase PostgreSQL (`wa_session_credentials` and `wa_signal_keys`) without zipping/uploading multi-megabyte Chromium user-data directories.
3. **Provider Abstraction:** Isolating Baileys behind `WhatsAppProvider` in `packages/transport` ensures we can swap libraries later without touching business logic or APIs.

### Risks & Mitigations
- **Protocol Changes:** WhatsApp Web protocol updates can break syncing; mitigated by pinning tested versions, monitoring `WhiskeySockets/Baileys` releases, and keeping the provider adapter isolated.
- **Cold Starts & Ephemeral FS on Render Free:** Mitigated by persisting every `creds.update` and `keys.set` mutation immediately to encrypted database storage and restoring on boot.
