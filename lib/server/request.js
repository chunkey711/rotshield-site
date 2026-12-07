import { SERVER_EVENTS_NEED_CONSENT, consentRequired } from '@/lib/consent';

// Данные запроса для Conversions API. За Vercel x-forwarded-for начинается с адреса клиента.
export function clientContext(request) {
  const forwarded = request.headers.get('x-forwarded-for');
  return {
    ip: forwarded?.split(',')[0].trim() || request.headers.get('x-real-ip') || null,
    userAgent: request.headers.get('user-agent')?.slice(0, 500) || null,
    country: request.headers.get('x-vercel-ip-country') || null,
  };
}

// consent — значение куки rs_consent как есть: 'granted' | 'denied' | null.
// Явный отказ сильнее географии: отказался в EU, потом зашёл через VPN из US —
// всё равно нельзя. Без выбора решает страна запроса.
export function adsAllowedFor(request, consent) {
  if (consent === 'denied') return false;
  if (!SERVER_EVENTS_NEED_CONSENT || consent === 'granted') return true;
  return !consentRequired(clientContext(request).country);
}

// Роуты воронки зовёт только наша страница. Браузер шлёт Origin на POST из fetch;
// чужой Origin — не наш сайт (или накрутка событий Meta). Без Origin пропускаем:
// его режут некоторые встроенные браузеры.
// Сравниваем с заголовком Host, а не с request.url: вне Vercel (next start, туннель,
// телефон в локальной сети) Next собирает request.url из своего localhost.
export function isForeignOrigin(request) {
  const origin = request.headers.get('origin');
  if (!origin || origin === 'null') return false;
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? new URL(request.url).host;
  try {
    return new URL(origin).host !== host;
  } catch {
    return true;
  }
}
