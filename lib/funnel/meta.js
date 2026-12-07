import { attributionForLead, readCookie } from './attribution';
import { consentChoice } from './consent';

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
  // Без автособытий: иначе пиксель шлёт текст каждой нажатой кнопки — ответы
  // квиза, включая «Under 16», раньше, чем мы успеем сделать revoke.
  fbq('set', 'autoConfig', false, META_PIXEL_ID);
  fbq('init', META_PIXEL_ID);
  fbq('track', 'PageView');
}

// Отзыв согласия или Under 16: куки Meta больше не нужны. Пиксель ставит их на
// домен второго уровня, мы — на текущий хост; стираем оба варианта.
export function clearMetaCookies() {
  const domain = window.location.hostname.split('.').slice(-2).join('.');
  for (const name of ['_fbp', '_fbc']) {
    document.cookie = `${name}=; Max-Age=0; Path=/`;
    document.cookie = `${name}=; Max-Age=0; Path=/; Domain=.${domain}`;
  }
}

export function pixelTrack(name, params, eventId) {
  window.fbq?.('track', name, params ?? {}, { eventID: eventId });
}

// Серверная копия браузерного события. keepalive — чтобы запрос пережил уход
// со страницы (чекаут Paddle открывается поверх, но мало ли). fbc/fbp — из
// сохранённой атрибуции: при заблокированном пикселе куки _fbc нет, а fbclid есть.
export function relayEvent(name, eventId, extra = {}) {
  const { fbc, fbp } = attributionForLead();
  fetch('/api/e/', {
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      event_name: name,
      event_id: eventId,
      url: window.location.href.split('?')[0],
      fbc: fbc ?? undefined,
      fbp: fbp ?? undefined,
      consent: consentChoice(),
      ...extra,
    }),
  }).catch(() => {});
}

// Одно событие целиком: пиксель + сервер.
export function trackMeta(name, { params, leadId } = {}) {
  const eventId = newEventId();
  pixelTrack(name, params, eventId);
  relayEvent(name, eventId, { ...(leadId ? { lead_id: leadId } : {}), ...(params ? { custom_data: params } : {}) });
}
