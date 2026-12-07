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
