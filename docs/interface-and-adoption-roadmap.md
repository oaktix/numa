# Numa — Interface, Extensions & Adoption Roadmap

A practical guide to making **Numa** effortless for both **non-technical beginners** and **developers**, building on the existing REST API, Dashboard, WordPress Plugin, and MCP Server.

---

## Already Implemented
- **Admin Console & WhatsApp-Style Chat Inbox** (`/overview`, `/senders`, `/messages`, `/api-keys`, `/webhooks`, `/settings`)
- **Step-by-Step Onboarding Tour** (skippable tour + auto-issued scoped API key modal + webhook redirect)
- **REST API v1** (`/api/v1/*`) with 8-language examples in `/docs`
- **WordPress & WooCommerce Plugin** (`numa-whatsapp.zip` downloadable from `/` and `/docs`)
- **MCP Server (`@numa/mcp`)** for AI agents (Antigravity, Claude Desktop, Cursor)

---

## 1. For Beginners & Non-Developers (No-Code / Low-Code)

1. **No-Code Automation Templates (Zapier, Make, n8n)**
   - Provide a pre-built **n8n community node**, **Make module**, or **Zapier integration** (plus copy-paste webhook blueprints) so anyone can connect Google Sheets, Typeform, Notion, or Calendly to WhatsApp without writing code.
2. **CSV / Google Sheets Import & Scheduled Sender (Consent-Based)**
   - Let operators upload a CSV of opted-in contacts with a simple variable template (`Hi {{name}}, your appointment is tomorrow at {{time}}`) and send safely with built-in rate throttling.
3. **Reusable Message Templates & Quick Replies in `/messages`**
   - Save common replies (e.g., *Payment Confirmed*, *Order Shipped*, *Support Greeting*) as 1-click slash commands (`/confirmed`) inside the WhatsApp-style inbox.
4. **Browser Extension (Chrome / Edge)**
   - A lightweight sidebar extension that lets support or sales staff highlight a phone number on any webpage (CRM, admin panel, spreadsheet) → right-click → **"Send via Numa"** without switching tabs.
5. **Embeddable Website Chat Widget (`<script>` tag)**
   - A 1-line `<script>` snippet site owners paste into Shopify, Webflow, or HTML sites so visitors can message them on WhatsApp and replies land straight in Numa.
6. **Additional CMS / Storefront Plugins (Shopify, Wix, Ghost, Notion)**
   - Expand beyond the WordPress/WooCommerce plugin to cover Shopify order/cart notifications and Notion-to-WhatsApp workflows.

---

## 2. For Developers & Technical Teams

1. **Official Tiny SDKs (`npm` & `PyPI`)**
   - Publish `@numa/sdk` (TypeScript/JS) and `numa-whatsapp` (Python) with built-in types, automatic `idempotency_key` generation, and 1-line HMAC-SHA256 webhook verification.
2. **Interactive API Playground ("Try It" in `/docs`)**
   - Let developers paste their `numa_live_...` key and `sender_id` directly inside `/docs` to fire a real test request and inspect the live `202` JSON response in-browser.
3. **Numa CLI (`npx numa-cli`)**
   - Terminal tool for devs (`numa send +234... "Hello"`, `numa senders`, `numa logs --tail`) plus a local webhook tunnel for testing webhooks on `localhost`.
4. **OpenAPI Spec (`/api/v1/openapi.json`) & Postman Collection**
   - Expose an OpenAPI 3.1 spec and a **"Run in Postman"** button in `/docs` so any team can import all endpoints in 1 click.
5. **Webhook Event Tester / Replay Button in `/webhooks`**
   - A **"Send Test Webhook"** button that fires a sample `message.received` payload to a developer's endpoint so they can verify their HMAC-SHA256 handler before going live.

---

## Recommended Next Priorities
| Priority | Item | Target Audience | Effort |
| :--- | :--- | :--- | :--- |
| **1** | Interactive API Playground in `/docs` + OpenAPI JSON | Developers | Low |
| **2** | Webhook "Send Test Event" button in `/webhooks` | Developers | Low |
| **3** | 1-Click Quick-Reply Templates in `/messages` | Beginners / Ops | Low–Medium |
| **4** | Embeddable Website Chat Widget (`<script>`) | Beginners / Site Owners | Medium |
| **5** | Chrome Extension ("Right-click → Send via Numa") | Beginners / Support | Medium |
