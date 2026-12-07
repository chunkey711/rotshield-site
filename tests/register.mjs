// Загрузчик для `npm test`: алиас @/ → корень репо и заглушки для сети и SDK.
// Роуты тестируются как есть, без Next: next/server, Supabase, Paddle и Resend подменены.
import { register } from 'node:module';
register('./hooks.mjs', import.meta.url);
