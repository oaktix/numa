import { createSupabaseAdminClient } from '@numa/database';
import { DEMO_ADMIN_EMAIL, DEMO_ADMIN_TOKEN, isLocalDemoMode } from './demo-mode';

export async function requireAdminUser(request: Request): Promise<{ id: string; email: string }> {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    throw new Error('Unauthorized');
  }

  if (isLocalDemoMode() && token === DEMO_ADMIN_TOKEN) {
    return { id: 'demo-admin-id', email: DEMO_ADMIN_EMAIL };
  }

  const db = createSupabaseAdminClient();
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) {
    throw new Error('Unauthorized');
  }
  return { id: data.user.id, email: data.user.email ?? 'admin' };
}

export function extractErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'object' && err !== null && 'message' in err) {
    return String((err as { message: unknown }).message);
  }
  return String(err);
}

export async function callWorkerInternal(
  path: string,
  method: 'GET' | 'POST' = 'POST',
  body?: Record<string, unknown>,
): Promise<Response> {
  const workerUrl = process.env.NUMA_WORKER_URL;
  const secret = process.env.NUMA_INTERNAL_SECRET;
  if (!workerUrl || !secret) {
    throw new Error('Worker URL or internal secret is not configured.');
  }
  return fetch(`${workerUrl.replace(/\/$/, '')}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'x-numa-internal-secret': secret,
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
}
