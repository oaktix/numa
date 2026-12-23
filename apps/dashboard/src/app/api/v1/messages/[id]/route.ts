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
    const db = createSupabaseAdminClient();

    const { data, error } = await db
      .from('messages')
      .select('id, sender_id, recipient, direction, message_type, content, status, external_message_id, error_code, error_message, created_at, updated_at')
      .eq('id', id)
      .eq('application_id', auth.applicationId)
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      throw new NumaApiError('invalid_payload', 404, 'Message not found.');
    }

    return NextResponse.json({ success: true, message: data });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
