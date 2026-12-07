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

// Согласие браузер присылает сам, но страну сервер проверяет по своему заголовку:
// вне EEA/UK/CH согласие не нужно, внутри — только явное true.
export function adsAllowedFor(request, consent) {
  if (!SERVER_EVENTS_NEED_CONSENT) return true;
  return !consentRequired(clientContext(request).country) || consent === true;
}

// Роуты воронки зовёт только наша страница. Браузер шлёт Origin на POST из fetch;
// чужой Origin — не наш сайт (или накрутка событий Meta). Без Origin пропускаем:
// его режут некоторые встроенные браузеры.
export function isForeignOrigin(request) {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    return new URL(origin).host !== new URL(request.url).host;
  } catch {
    return true;
  }
}
