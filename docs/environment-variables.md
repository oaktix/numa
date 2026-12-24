# Numa Environment Variables

> **Supabase API Keys:** Numa uses Supabase's new **Publishable** (`sb_publishable_...`) and **Secret** (`sb_secret_...`) keys (with automatic fallback to legacy `anon` / `service_role` keys if present).

## 1. Shared / Supabase
| Variable | Required By | Description |
| :--- | :--- | :--- |
| `SUPABASE_URL` | Dashboard, Worker | Supabase project URL (`https://<ref>.supabase.co`). |
| `SUPABASE_PUBLISHABLE_KEY` | Dashboard | Supabase publishable key (`sb_publishable_...`) for browser Auth. |
| `SUPABASE_SECRET_KEY` | Dashboard (API), Worker | Supabase secret key (`sb_secret_...`) for trusted server-side DB, RLS bypass, and PGMQ RPCs. Never expose to browser clients. |

## 2. Dashboard (`apps/dashboard` on Vercel)
| Variable | Description |
| :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public Supabase URL for Supabase Auth client. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public Supabase publishable key (`sb_publishable_...`) for Supabase Auth client. |
| `SUPABASE_URL` | Server-side Supabase URL. |
| `SUPABASE_SECRET_KEY` | Server-side Supabase secret key (`sb_secret_...`). |
| `NUMA_WORKER_URL` | Base URL of the Render worker (e.g., `https://numa-worker.onrender.com`). |
| `NUMA_INTERNAL_SECRET` | Shared secret for authenticating internal requests to the worker (`/internal/*`). |

## 3. Worker (`apps/worker` on Render)
| Variable | Description |
| :--- | :--- |
| `PORT` | HTTP port for health/internal server (Render injects automatically; defaults to `3001`). |
| `SUPABASE_URL` | Supabase project URL. |
| `SUPABASE_SECRET_KEY` | Supabase secret key (`sb_secret_...`). |
| `NUMA_ENCRYPTION_KEY` | Master encryption key (min 32 chars recommended) for AES-256-GCM encryption of WA credentials, Signal keys, and webhook secrets. |
| `NUMA_INTERNAL_SECRET` | Shared secret protecting `/internal/*` endpoints. |
| `WORKER_ID` | Optional unique worker identifier (defaults to `render-<hostname>-<pid>`). |
| `QUEUE_POLL_MIN_MS` | Minimum adaptive queue poll interval in ms (default `1000`). |
| `QUEUE_POLL_MAX_MS` | Maximum adaptive queue poll interval in ms (default `10000`). |

## 4. Cloudinary Media Storage (Optional — Recommended for Free-Tier)
Set these on both **Render** and **Vercel** to store all inbound/outbound WhatsApp media on Cloudinary (including automatic `.ogg` → `.mp3` voice note transcoding) instead of using Supabase Storage quota.

| Variable | Description |
| :--- | :--- |
| `CLOUDINARY_CLOUD_NAME` | Your Cloudinary Cloud Name. |
| `CLOUDINARY_API_KEY` | Your Cloudinary API Key. |
| `CLOUDINARY_API_SECRET` | Your Cloudinary API Secret. |
