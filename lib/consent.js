// Где реклама и аналитика на сайте ждут согласия (#65): EEA + Великобритания + Швейцария.
// Страну даёт Vercel заголовком x-vercel-ip-country. Нет заголовка (локально, сбой
// гео) — считаем, что согласие нужно: перестраховка дешевле штрафа.
const CONSENT_COUNTRIES = new Set([
  // ЕС
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE',
  'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',
  // остальная EEA, UK, CH
  'IS', 'LI', 'NO', 'GB', 'CH',
]);

// Решение 07.12: без согласия в этих странах глушим всё — пиксель, Conversions API
// и PostHog на сайте. Лид, аккаунт и вход в приложение от согласия не зависят:
// это исполнение договора. Слать CAPI и без согласия — заменить на false.
export const SERVER_EVENTS_NEED_CONSENT = true;

export const CONSENT_COOKIE = 'rs_consent'; // granted | denied, ставят кнопки в политике (#65)

export function consentRequired(country) {
  return !country || CONSENT_COUNTRIES.has(country.toUpperCase());
}

// Under 16 — ключ ответа из квиза приложения (features/onboarding/quiz.js).
// under16 — липкий флаг воронки: «назад» и другой возраст его не снимают.
export function isUnder16(answers) {
  return answers?.age === 'lt16' || answers?.under16 === true;
}
