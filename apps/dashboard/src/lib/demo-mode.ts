export const DEMO_ADMIN_EMAIL = 'admin@numa.local';
export const DEMO_ADMIN_PASSWORD = 'numa-admin-2026';
export const DEMO_ADMIN_TOKEN = 'numa-local-demo-admin';

export function isLocalDemoMode(): boolean {
  const hasSecret = Boolean(
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
  return !process.env.SUPABASE_URL || !hasSecret;
}
