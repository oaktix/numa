# Numa Environment Variables

## 1. Shared / Supabase
| Variable | Required By | Description |
| :--- | :--- | :--- |
| `SUPABASE_URL` | Dashboard, Worker | Supabase project URL (`https://<ref>.supabase.co`). |
| `SUPABASE_ANON_KEY` | Dashboard | Supabase anonymous/public key for browser Auth. |
| `SUPABASE_SERVICE_ROLE_KEY` | Dashboard (API), Worker | Service role key for trusted server-side DB, RLS bypass, and PGMQ RPCs. Never expose to browser clients. |

## 2. Dashboard (`apps/dashboard` on Vercel)
| Variable | Description |
| :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public Supabase URL for Supabase Auth client. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public Supabase anon key for Supabase Auth client. |
| `SUPABASE_URL` | Server-side Supabase URL. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side service role key. |
| `NUMA_WORKER_URL` | Base URL of the Render worker (e.g., `https://numa-worker.onrender.com`). |
| `NUMA_INTERNAL_SECRET` | Shared secret for authenticating internal requests to the worker (`/internal/*`). |

## 3. Worker (`apps/worker` on Render)
| Variable | Description |
| :--- | :--- |
| `PORT` | HTTP port for health/internal server (Render injects automatically; defaults to `3001`). |
| `SUPABASE_URL` | Supabase project URL. |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key. |
| `NUMA_ENCRYPTION_KEY` | Master encryption key (min 32 chars recommended) for AES-256-GCM encryption of WA credentials, Signal keys, and webhook secrets. |
| `NUMA_INTERNAL_SECRET` | Shared secret protecting `/internal/*` endpoints. |
| `WORKER_ID` | Optional unique worker identifier (defaults to `render-<hostname>-<pid>`). |
| `QUEUE_POLL_MIN_MS` | Minimum adaptive queue poll interval in ms (default `1000`). |
| `QUEUE_POLL_MAX_MS` | Maximum adaptive queue poll interval in ms (default `10000`). |
