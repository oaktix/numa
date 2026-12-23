import { createClient } from '@supabase/supabase-js';

export const DEMO_TOKEN_STORAGE_KEY = 'numa_demo_token';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabasePublishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export function createSupabaseBrowserClient() {
  return createClient(
    supabaseUrl || 'http://127.0.0.1:54321',
    supabasePublishableKey || 'sb_publishable_local_preview_not_connected',
  );
}

export async function getAdminAccessToken(): Promise<string | null> {
  if (!isSupabaseConfigured && typeof window !== 'undefined') {
    const demoToken = window.localStorage.getItem(DEMO_TOKEN_STORAGE_KEY);
    if (demoToken) return demoToken;
  }

  if (isSupabaseConfigured) {
    const supabase = createSupabaseBrowserClient();
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  }

  return null;
}
