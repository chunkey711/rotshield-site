import { createClient } from '@supabase/supabase-js';

// Server-side Supabase client with admin privileges
// Only use in API routes, never expose to the browser
export const SUPABASE_URL = 'https://aonfaqqwmarscnmhrpfe.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_Z9tOpyZdtA86b8B23PGk5w_OD4e7SMb';

export function createAdminClient() {
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!secretKey) {
    throw new Error('SUPABASE_SECRET_KEY environment variable is not set');
  }
  return createClient(SUPABASE_URL, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
