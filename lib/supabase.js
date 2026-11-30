import { createClient } from '@supabase/supabase-js';

// Публичные значения: publishable-ключ создан для браузера, права режет RLS.
// Секретный ключ сюда не класть — он только в env на сервере.
export const SUPABASE_URL = 'https://aonfaqqwmarscnmhrpfe.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_Z9tOpyZdtA86b8B23PGk5w_OD4e7SMb';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
