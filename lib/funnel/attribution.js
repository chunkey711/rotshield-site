import { readSession, writeSession } from './session';

// UTM и fbc/fbp берём при первом входе: дальше воронка живёт на одном адресе без
// параметров, а лид создаётся только на шаге email. fbc/fbp лягут в лид, чтобы и
// списание через 7 дней после триала дошло до Conversions API.
export const ATTRIBUTION_KEY = 'rotshield.funnel.attribution';
const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
const MAX_VALUE = 300;

export function captureAttribution() {
  const saved = readSession(ATTRIBUTION_KEY) ?? {};
  const params = new URLSearchParams(window.location.search);

  const utm = {};
  for (const key of UTM_KEYS) {
    const value = params.get(key);
    if (value) utm[key] = value.slice(0, MAX_VALUE);
  }

  const next = {
    utm: Object.keys(utm).length ? utm : (saved.utm ?? null),
    fbc: fbcFor(params.get('fbclid'), readCookie('_fbc'), saved.fbc),
    fbp: readCookie('_fbp') ?? saved.fbp ?? null,
  };
  writeSession(ATTRIBUTION_KEY, next);
  return next;
}

// На шаге email куки перечитываем: пиксель мог поставить их уже после входа.
export function attributionForLead() {
  const saved = readSession(ATTRIBUTION_KEY) ?? {};
  return {
    utm: saved.utm ?? null,
    fbc: readCookie('_fbc') ?? saved.fbc ?? null,
    fbp: readCookie('_fbp') ?? saved.fbp ?? null,
  };
}

// Формат Meta: fb.<индекс поддомена>.<время в мс>.<fbclid>. Если кука или прошлый
// захват уже несут этот fbclid — берём их, чтобы не сдвигать время клика.
function fbcFor(fbclid, cookieFbc, savedFbc) {
  if (!fbclid) return cookieFbc ?? savedFbc ?? null;
  const clean = fbclid.slice(0, MAX_VALUE);
  for (const existing of [cookieFbc, savedFbc]) {
    if (existing?.endsWith(`.${clean}`)) return existing;
  }
  return `fb.1.${Date.now()}.${clean}`;
}

export function readCookie(name) {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}
