# Numa — PM Evaluation, System Design Review & Frontend/SaaS Upgrade Plan

**Date:** 2026-12-21  
**Design System:** Raycast (`skills/awesome design-md/raycast/DESIGN.md`) + Claymorphic Icons  
**Motion Stack:** `gsap` + `lenis` + React Bits (`SpotlightCard`, `ShimmerBadge`, `RollingNumber`, `MagneticButton`)

---

## 1. Product Manager Evaluation (`Product-Manager-Skills` Lens)

### What Has Been Built (Strengths)
- **Clear Core Job-to-be-Done:** Centralizes multi-number WhatsApp Linked Devices sessions behind a single REST API (`/api/v1/messages`) and HMAC-signed webhooks, eliminating duplicated WhatsApp plumbing across internal apps.
- **Clean Tenant/App Isolation Model:** `applications` → `api_keys` (with `sender_ids` scoping) → `webhook_endpoints` already models multi-application boundaries, which maps naturally to multi-tenant SaaS workspaces later.
- **Cost-Conscious Architecture:** Free-tier prototype (Vercel Hobby + Render Free + Supabase Free) with a zero-redesign upgrade path.

### Gaps Identified
1. **No Public Product Entry Point:** `/` immediately redirects to `/overview`. If Numa evolves into a SaaS, there is no landing page, pricing/tier positioning, or developer quickstart (`/pricing`, `/docs`).
2. **Activation & Onboarding Friction:** Dashboard pages lack **empty states with CTAs** (e.g., "Connect your first WhatsApp number" or "Generate your first API key"), **skeleton loading states**, and **inline error recovery**—new users see blank tables or raw error text.
3. **Cause-and-Effect Feedback:** Actions (pairing a sender, queuing a message, retrying a webhook) lack interactive visual feedback showing the end-to-end flow (`API Request → PGMQ → Worker → WhatsApp → Webhook`).
4. **Mobile Usability:** The current dashboard sidebar is fixed-width (`220px`) with no mobile drawer, and tables overflow on `320px–480px` viewports.

---

## 2. System Designer Review (`system-design`, `api-design`, `resilience-failure` Lens)

### Architecture Assessment
- **Control Plane vs. Data Plane Separation (Sound):** Vercel Next.js handles stateless HTTP/API + auth; Render Node.js worker holds stateful Baileys WebSockets; Supabase PostgreSQL + PGMQ acts as the durable bridge.
- **Idempotency & Deduplication (Sound):** Outbound `idempotency_key` unique index + inbound `(sender_id, external_message_id, direction)` unique index prevent duplicate sends/events.
- **Single-Owner Session Leases (Sound):** `worker_leases` prevents split-brain socket ownership during restarts/deploys.

### Gaps & Hardening Needed
1. **Frontend Resilience & Error Boundaries:** Missing Next.js `not-found.tsx` (404), `error.tsx` (runtime error boundary), per-view error banners with retry, and skeleton loading states during async fetches.
2. **API Key & Webhook Ergonomics:** `/webhooks` currently lists endpoints/deliveries without a creation form in the UI, and `/messages` doesn't paginate or show message detail slides/drawers.
3. **Responsive Navigation & Touch Targets:** All interactive controls must meet `36px+` touch targets, and the dashboard shell needs a mobile slide-over drawer.
4. **Motion Accessibility:** Lenis + GSAP must respect `prefers-reduced-motion` and stop/start Lenis when modals/drawers open (`lenis.stop()` / `lenis.start()`).

---

## 3. Implementation Plan & Progress Tracker

- [x] **Step 1: Dependencies & Design Tokens**
  - [x] Install `gsap`, `lenis`, and `lucide-react` in `apps/dashboard`
  - [x] Load `Inter` with `font-feature-settings: "calt", "kern", "liga", "ss03"`
  - [x] Implement Raycast dark surface ladder (`#07080a` → `#0d0d0d` → `#101111` → `#121212`), hairline borders (`#242728`), white CTA pills, and claymorphic icon styles in `globals.css`
- [x] **Step 2: Motion & Interactive UI Primitives**
  - [x] `SmoothScrollProvider` (`lenis` + `gsap` ScrollTrigger sync + `prefers-reduced-motion`)
  - [x] React Bits components: `SpotlightCard`, `ShimmerBadge`, `RollingNumber`, `MagneticButton`
  - [x] `ClayIcon` component (claymorphism icon tiles with category accents)
  - [x] `Skeleton`, `EmptyState` (with CTA), `ErrorState` (with Retry) components
- [x] **Step 3: Public-Facing SaaS Pages**
  - [x] `PublicNav` (sticky 56px, mobile hamburger drawer, white CTA pill) & `PublicFooter`
  - [x] `/` Landing Page: Raycast red diagonal-stripe hero band, interactive Command-Palette & Gateway Simulator, Cause-and-Effect interactive workflow slides (GSAP), Claymorphic feature bento, SaaS-ready pricing preview
  - [x] `/pricing` Page: 3-tier SaaS pricing (`Prototype Free`, `Pro`, `Enterprise`) + responsive comparison table
  - [x] `/docs` Page: Interactive API & Webhook quickstart with copyable snippets and live payload/response tabs
- [x] **Step 4: Dashboard Upgrade (Mobile, Skeletons, Empty/Error States, Interactive Slides)**
  - [x] Responsive `DashboardShell` with mobile slide-over drawer + `⌘K` command palette quick-switcher
  - [x] Upgrade `/overview`, `/senders`, `/messages`, `/api-keys`, `/webhooks`, `/settings`, `/login` with skeletons, empty states + CTAs, error states + retry, and GSAP slide-over detail drawers
- [x] **Step 5: Error Pages & Full Verification**
  - [x] Custom `not-found.tsx` (404) & `error.tsx` (error boundary)
  - [x] Run `pnpm --filter @numa/dashboard typecheck`, `pnpm test`, and `pnpm --filter @numa/dashboard build`
