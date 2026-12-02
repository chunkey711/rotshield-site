import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL } from '@/lib/supabase';
import { requireEnv } from './env';

let client;

// Клиент с секретным ключом: обходит RLS и умеет admin API. Только для роутов на сервере.
export function supabaseAdmin() {
  client ??= createClient(SUPABASE_URL, requireEnv('SUPABASE_SECRET_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}
