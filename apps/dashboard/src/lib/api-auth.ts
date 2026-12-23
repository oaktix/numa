import { NextResponse } from 'next/server';
import { createSupabaseAdminClient, hashApiKey } from '@numa/database';
import { NumaApiError } from '@numa/shared';

export interface AuthenticatedApp {
  apiKeyId: string;
  applicationId: string;
  permittedSenderIds: string[];
}

export async function authenticateApiKey(request: Request): Promise<AuthenticatedApp> {
  const authHeader = request.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new NumaApiError('invalid_api_key', 401, 'Missing or malformed Bearer API key.');
  }

  const rawKey = authHeader.slice('Bearer '.length).trim();
  if (!rawKey) {
    throw new NumaApiError('invalid_api_key', 401, 'Empty Bearer API key.');
  }

  const keyHash = hashApiKey(rawKey);
  const db = createSupabaseAdminClient();

  const { data: apiKey, error } = await db
    .from('api_keys')
    .select('id, application_id, permissions, revoked_at')
    .eq('key_hash', keyHash)
    .maybeSingle();

  if (error || !apiKey || apiKey.revoked_at) {
    throw new NumaApiError('invalid_api_key', 401, 'Invalid or revoked API key.');
  }

  void db
    .from('api_keys')
    .update({ last_used_at: new Date().toISOString() })
    .eq('id', apiKey.id);

  const permissions = (apiKey.permissions as { sender_ids?: string[] } | null) ?? {};
  return {
    apiKeyId: apiKey.id,
    applicationId: apiKey.application_id,
    permittedSenderIds: Array.isArray(permissions.sender_ids) ? permissions.sender_ids : [],
  };
}

export function apiErrorResponse(err: unknown): NextResponse {
  if (err instanceof NumaApiError) {
    return NextResponse.json(
      { success: false, error: err.code, message: err.message },
      { status: err.statusCode },
    );
  }
  const message = err instanceof Error ? err.message : 'Internal server error';
  return NextResponse.json(
    { success: false, error: 'internal_error', message },
    { status: 500 },
  );
}

export async function wakeWorkerBestEffort(): Promise<void> {
  const workerUrl = process.env.NUMA_WORKER_URL;
  const secret = process.env.NUMA_INTERNAL_SECRET;
  if (!workerUrl || !secret) return;

  try {
    await fetch(`${workerUrl.replace(/\/$/, '')}/internal/wake`, {
      method: 'POST',
      headers: { 'x-numa-internal-secret': secret },
      signal: AbortSignal.timeout(2000),
    });
  } catch {
    // Best-effort wake; durable PGMQ ensures delivery even if worker is cold-starting
  }
}
