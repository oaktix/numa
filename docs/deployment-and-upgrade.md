# Numa Prototype Deployment & Production Upgrade Guide

## 1. Prototype Deployment (Free Tier)

### Step 1: Supabase
1. Create a single Supabase Free project.
2. Apply [20261221000001_initial_schema.sql](../supabase/migrations/20261221000001_initial_schema.sql) via the Supabase SQL Editor or CLI.
3. Create an administrator user in Supabase Auth.

### Step 2: Render Worker (`apps/worker`)
1. Connect the repository to Render using [render.yaml](../render.yaml).
2. Set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `NUMA_ENCRYPTION_KEY`, and `NUMA_INTERNAL_SECRET`.
3. Note: `/health` and `/ready` require `x-numa-internal-secret`.

### Step 3: Vercel Dashboard (`apps/dashboard`)
1. Import the repository in Vercel with Root Directory set to `apps/dashboard` (or monorepo root with `pnpm --filter @numa/dashboard build`).
2. Configure environment variables from `apps/dashboard/.env.example`.

## 2. Known Free-Tier Limitations
- Render Free Web Service sleeps after ~15 minutes of inactivity.
- Cold starts delay outbound queue processing and temporary wake requests.
- Inbound WhatsApp real-time availability is not guaranteed while the worker is asleep.
- Local filesystem is ephemeral; all session credentials and Signal keys are persisted in Supabase.

## 3. Production Upgrade Path
1. Upgrade the Render worker from `free` to an always-on instance (`starter` or higher).
2. Keep the exact same Supabase PostgreSQL schema, PGMQ queues, `/api/v1` REST contract, and Vercel dashboard.
3. Schedule `SELECT public.run_retention_cleanup();` via `pg_cron` or a daily job.
