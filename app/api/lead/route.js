import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/server/supabaseAdmin';

// Шаг email в квизе. id лида дальше уходит в чекаут Paddle как customData.rc_app_user_id
// и становится App User ID в RevenueCat.
const MAX_BODY_CHARS = 20_000;
const MAX_TRACKING_CHARS = 500;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request) {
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

  const { data, error } = await supabaseAdmin()
    .from('leads')
    .insert({
      email,
      answers: isPlainObject(body.answers) ? body.answers : {},
      fbc: trackingString(body.fbc),
      fbp: trackingString(body.fbp),
      utm: isPlainObject(body.utm) ? body.utm : null,
    })
    .select('id')
    .single();

  if (error) {
    console.error('lead insert failed', error);
    return fail('server_error', 500);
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
