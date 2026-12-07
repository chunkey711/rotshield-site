import { readCookie } from './attribution';
import { hasConsent } from './consent';

// Браузерная половина событий Meta (#67). Каждое событие уходит дважды с одним
// event_id: fbq (если пиксель не заблокирован) и сервер через /api/e/ или /api/lead/.
export const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID;
export const PIXEL_SCRIPT_URL = 'https://connect.facebook.net/en_US/fbevents.js';
const FBP_MAX_AGE_SECONDS = 90 * 24 * 60 * 60;

export const newEventId = () => crypto.randomUUID();

// _fbp ставим сами до пикселя: first-party кука, блокировщик её не режет, и она
// уйдёт в лид и CAPI, даже если пиксель не загрузится. Пиксель подхватит её сам.
export function ensureFbp() {
  if (readCookie('_fbp')) return;
  const random = Math.floor(Math.random() * 2 ** 31);
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `_fbp=fb.1.${Date.now()}.${random}; Max-Age=${FBP_MAX_AGE_SECONDS}; Path=/; SameSite=Lax${secure}`;
}

// Очередь fbq до загрузки скрипта — как в официальном сниппете Meta.
export function installPixel() {
  if (window.fbq) return;
  const fbq = function (...args) {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue.push(args);
  };
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = '2.0';
  fbq.queue = [];
  // Шаги воронки — pushState; без этого пиксель слал бы PageView на каждый шаг,
  // в том числе после ответа Under 16.
  fbq.disablePushState = true;
  window.fbq = fbq;
  window._fbq ??= fbq;
  fbq('init', META_PIXEL_ID);
  fbq('track', 'PageView');
}

export function pixelTrack(name, params, eventId) {
  window.fbq?.('track', name, params ?? {}, { eventID: eventId });
}

// Серверная копия браузерного события. keepalive — чтобы запрос пережил уход
// со страницы (чекаут Paddle открывается поверх, но мало ли).
export function relayEvent(name, eventId, extra = {}) {
  fetch('/api/e/', {
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      event_name: name,
      event_id: eventId,
      url: window.location.href.split('?')[0],
      fbc: readCookie('_fbc') ?? undefined,
      fbp: readCookie('_fbp') ?? undefined,
      consent: hasConsent(),
      ...extra,
    }),
  }).catch(() => {});
}

// Одно событие целиком: пиксель + сервер.
export function trackMeta(name, { params, leadId } = {}) {
  const eventId = newEventId();
  pixelTrack(name, params, eventId);
  relayEvent(name, eventId, leadId ? { lead_id: leadId } : {});
}
