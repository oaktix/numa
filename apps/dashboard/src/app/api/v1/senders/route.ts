import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@numa/database';
import { apiErrorResponse, authenticateApiKey } from '@/lib/api-auth';

export async function GET(request: Request) {
  try {
    const auth = await authenticateApiKey(request);
    const db = createSupabaseAdminClient();

    if (auth.permittedSenderIds.length === 0) {
      return NextResponse.json({ success: true, senders: [] });
    }

    const { data, error } = await db
      .from('senders')
      .select('id, name, phone_number, connection_status, last_connected_at, last_disconnected_at')
      .in('id', auth.permittedSenderIds)
      .order('name', { ascending: true });

    if (error) throw error;
    return NextResponse.json({ success: true, senders: data ?? [] });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
