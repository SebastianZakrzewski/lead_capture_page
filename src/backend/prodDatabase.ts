import { createClient, SupabaseClient } from '@supabase/supabase-js';

const PROD_SCHEMA = 'evapremium_data';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let prodAdminClient: SupabaseClient<any, any, any> | null = null;

/** True when both PROD Supabase env vars are non-empty (trimmed). */
export function isProdLeadsEnabled(): boolean {
  const url = process.env.PROD_SUPABASE_URL?.trim();
  const key = process.env.PROD_SUPABASE_SERVICE_ROLE_KEY?.trim();
  return Boolean(url && key);
}

/** Service-role client for evapremium_data.leads. Only call when {@link isProdLeadsEnabled}. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function getProdSupabaseAdmin(): SupabaseClient<any, any, any> {
  const url = process.env.PROD_SUPABASE_URL?.trim();
  const key = process.env.PROD_SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    throw new Error('PROD Supabase is not configured');
  }
  if (!prodAdminClient) {
    prodAdminClient = createClient(url, key, {
      db: { schema: PROD_SCHEMA },
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return prodAdminClient;
}

export async function checkProdConnection(): Promise<{ success: boolean; error?: string }> {
  if (!isProdLeadsEnabled()) {
    return { success: false, error: 'PROD Supabase env not configured' };
  }
  try {
    const client = getProdSupabaseAdmin();
    const { error } = await client.from('leads').select('id').limit(1);
    if (error) throw error;
    return { success: true };
  } catch {
    return { success: false, error: 'Błąd połączenia z bazą PROD Supabase' };
  }
}