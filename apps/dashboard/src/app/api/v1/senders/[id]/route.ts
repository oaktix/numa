import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@numa/database';
import { NumaApiError } from '@numa/shared';
import { apiErrorResponse, authenticateApiKey } from '@/lib/api-auth';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await authenticateApiKey(request);
    const { id } = await context.params;

    if (!auth.permittedSenderIds.includes(id)) {
      throw new NumaApiError('unauthorized_sender', 403, 'API key is not authorized for this sender.');
    }

    const db = createSupabaseAdminClient();
    const { data, error } = await db
      .from('senders')
      .select('id, name, phone_number, connection_status, last_connected_at, last_disconnected_at')
      .eq('id', id)
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      throw new NumaApiError('sender_not_found', 404, 'Sender not found.');
    }

    return NextResponse.json({ success: true, sender: data });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
