import { createHash } from 'node:crypto';
import { isUnder16 } from '@/lib/consent';
import { SITE_URL } from '@/lib/links';

// Conversions API (#67): один POST в Graph API, сторонние сервисы не нужны.
// Пиксель в браузере — копия; источник правды — сервер. Meta склеивает пару по
// event_name + event_id. Версия Graph API — актуальная на 12.2026.
const GRAPH_VERSION = 'v27.0';

// Meta не должна держать шаг email и вебхук Paddle: дольше — обрываем, событие теряется.
const TIMEOUT_MS = 3000;

// Отправка не должна ронять воронку: без переменных в env — тихий пропуск с
// предупреждением, ошибка Meta — в лог. Вызывающий решает, ждать ли результат.
export async function sendMetaEvent({ name, id, time = new Date(), actionSource = 'website', sourceUrl, user = {}, customData }) {
  const pixelId = process.env.NEXT_PUBLIC_META_PIXEL_ID;
  const token = process.env.META_CAPI_TOKEN;
  if (!pixelId || !token) {
    console.warn('meta capi: skipped, no NEXT_PUBLIC_META_PIXEL_ID / META_CAPI_TOKEN', { name });
    return false;
  }

  const event = {
    event_name: name,
    event_time: Math.floor(new Date(time).getTime() / 1000),
    event_id: id,
    action_source: actionSource,
    user_data: userData(user),
  };
  if (actionSource === 'website') event.event_source_url = sourceUrl || `${SITE_URL}/`;
  if (customData) event.custom_data = customData;

  const body = { data: [event] };
  if (process.env.META_TEST_EVENT_CODE) body.test_event_code = process.env.META_TEST_EVENT_CODE;

  try {
    const response = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${pixelId}/events?access_token=${encodeURIComponent(token)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    if (!response.ok) {
      console.error('meta capi: failed', { name, id, status: response.status, body: await response.text() });
      return false;
    }
    return true;
  } catch (error) {
    console.error('meta capi: network error', { name, id, error: error.message });
    return false;
  }
}

// em — sha256 от email в нижнем регистре без пробелов; остальное Meta берёт как есть.
function userData({ email, fbc, fbp, ip, userAgent }) {
  const data = {};
  if (email) data.em = [createHash('sha256').update(email.trim().toLowerCase()).digest('hex')];
  if (fbc) data.fbc = fbc;
  if (fbp) data.fbp = fbp;
  if (ip) data.client_ip_address = ip;
  if (userAgent) data.client_user_agent = userAgent;
  return data;
}

// Событие по лиду: не Under 16 и, где нужно, было согласие (ads_allowed пишет /api/lead/).
export function leadAllowsMeta(lead) {
  return Boolean(lead) && lead.ads_allowed === true && !isUnder16(lead.answers);
}
