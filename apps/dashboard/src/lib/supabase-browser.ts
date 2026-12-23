import { createClient } from '@supabase/supabase-js';

export const DEMO_TOKEN_STORAGE_KEY = 'numa_demo_token';

export const isSupabaseConfigured = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);

export function createSupabaseBrowserClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://127.0.0.1:54321';
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'local-preview-anon-key-not-connected';
  return createClient(url, anonKey);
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
