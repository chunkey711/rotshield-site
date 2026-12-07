import { NextResponse } from 'next/server';
import { isUnder16 } from '@/lib/consent';
import { sendMetaEvent } from '@/lib/server/meta';
import { adsAllowedFor, clientContext, isForeignOrigin } from '@/lib/server/request';
import { supabaseAdmin } from '@/lib/server/supabaseAdmin';

// Ретранслятор браузерных событий в Conversions API (#67). Путь нейтральный:
// списки блокировщиков режут пути со словами meta, facebook, pixel, track.
// Принимает только два события; остальные шлёт сервер сам (лид, вебхук).
const EVENTS = new Set(['ViewContent', 'InitiateCheckout']);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_BODY_CHARS = 4_000;
const MAX_FIELD = 500;

export async function POST(request) {
  if (isForeignOrigin(request)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const raw = await request.text();
  if (raw.length > MAX_BODY_CHARS) return NextResponse.json({ error: 'too_large' }, { status: 413 });

  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  if (!EVENTS.has(body?.event_name) || !UUID_PATTERN.test(body.event_id ?? '')) {
    return NextResponse.json({ error: 'invalid_event' }, { status: 400 });
  }
  // Ответ один и тот же, отправили или нет: браузеру незачем знать.
  if (!adsAllowedFor(request, body.consent)) return ok();

  // На чекауте лид уже есть: email из базы, а не из тела запроса.
  let lead = null;
  if (UUID_PATTERN.test(body.lead_id ?? '')) {
    const { data, error } = await supabaseAdmin()
      .from('leads')
      .select('email, answers, fbc, fbp')
      .eq('id', body.lead_id)
      .maybeSingle();
    if (error) console.error('e: lead lookup failed', error);
    lead = data;
  }
  if (isUnder16(lead?.answers) || isUnder16(body.answers)) return ok();

  const { ip, userAgent } = clientContext(request);
  await sendMetaEvent({
    name: body.event_name,
    id: body.event_id,
    sourceUrl: sameSiteUrl(body.url, request),
    customData: customData(body.custom_data),
    user: {
      email: lead?.email,
      fbc: field(body.fbc) ?? lead?.fbc,
      fbp: field(body.fbp) ?? lead?.fbp,
      ip,
      userAgent,
    },
  });
  return ok();
}

// Сумма и валюта чекаута — те же, что у пикселя; остальное в custom_data не пускаем.
function customData(value) {
  if (typeof value?.value !== 'number' || !(value.value >= 0 && value.value <= 10_000)) return undefined;
  if (!/^[A-Z]{3}$/.test(value.currency ?? '')) return undefined;
  return { value: value.value, currency: value.currency };
}

// event_source_url — только адрес нашего сайта.
function sameSiteUrl(value, request) {
  try {
    const url = new URL(field(value));
    return url.host === new URL(request.url).host ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function field(value) {
  return typeof value === 'string' && value.length <= MAX_FIELD ? value : undefined;
}

function ok() {
  return NextResponse.json({ ok: true });
}
