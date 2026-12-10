import { NextResponse, after } from 'next/server';
import { isUnder16 } from '@/lib/consent';
import { sendMetaEvent } from '@/lib/server/meta';
import { adsAllowedFor, clientContext, isForeignOrigin } from '@/lib/server/request';
import { supabaseAdmin } from '@/lib/server/supabaseAdmin';

// Шаг email в квизе. id лида дальше уходит в чекаут Paddle как customData.rc_app_user_id
// и становится App User ID в RevenueCat.
const MAX_BODY_CHARS = 20_000;
const MAX_TRACKING_CHARS = 500;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request) {
  if (isForeignOrigin(request)) return fail('forbidden', 403);
  const raw = await request.text();
  if (raw.length > MAX_BODY_CHARS) return fail('too_large', 413);

  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail('invalid_json');
  }

  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (email.length > 320 || !EMAIL_PATTERN.test(email)) return fail('invalid_email');

  const answers = isPlainObject(body.answers) ? body.answers : {};
  const fbc = trackingString(body.fbc);
  const fbp = trackingString(body.fbp);
  // IP и user agent первой страницы нужны событиям из вебхука (#67), когда браузера уже нет.
  // Без права на события не храним ни их, ни fbc/fbp.
  const adsAllowed = adsAllowedFor(request, body.consent) && !isUnder16(answers);
  const { ip, userAgent } = clientContext(request);

  const { data, error } = await supabaseAdmin()
    .from('leads')
    .insert({
      email,
      answers,
      fbc: adsAllowed ? fbc : null,
      fbp: adsAllowed ? fbp : null,
      utm: isPlainObject(body.utm) ? body.utm : null,
      ads_allowed: adsAllowed,
      client_ip: adsAllowed ? ip : null,
      client_user_agent: adsAllowed ? userAgent : null,
      pixel_loaded: typeof body.pixel_loaded === 'boolean' ? body.pixel_loaded : null,
    })
    .select('id')
    .single();

  if (error) {
    console.error('lead insert failed', error);
    return fail('server_error', 500);
  }

  // event_id — из браузера: тот же ушёл в fbq, Meta склеит пару. after — после
  // ответа: человек на шаге email не ждёт Meta.
  if (adsAllowed && UUID_PATTERN.test(body.event_id ?? '')) {
    after(() => sendMetaEvent({
      name: 'CompleteRegistration',
      id: body.event_id,
      sourceUrl: trackingString(body.url),
      user: { email, fbc, fbp, ip, userAgent },
    }));
  }
  return NextResponse.json({ id: data.id });
}

function fail(code, status = 400) {
  return NextResponse.json({ error: code }, { status });
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function trackingString(value) {
  return typeof value === 'string' && value.length <= MAX_TRACKING_CHARS ? value : null;
}
